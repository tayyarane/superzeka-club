import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { slugifyTr } from "../src/lib/slugify";

const LINK_CHECK_TIMEOUT_MS = 8_000;
const HF_SYNC_TIMEOUT_MS = 12_000;
const MAX_CONSECUTIVE_TOOL_FAILURES = 3;
const MAX_NEW_HF_MODELS_PER_RUN = 5;

const TRUSTED_OPEN_WEIGHT_ORGS = new Set([
  "qwen",
  "google",
  "meta-llama",
  "deepseek-ai",
  "mistralai",
  "microsoft",
  "nvidia",
  "allenai",
  "ibm-granite",
  "coherelabs",
  "liquidai",
  "zai-org",
]);

interface DbToolRow {
  id: string;
  slug: string;
  name: string;
  url: string | null;
  hf_download_url?: string | null;
  status?: string | null;
  consecutive_failures?: number | null;
}

interface HfApiModel {
  id?: string;
  modelId?: string;
  likes?: number;
  downloads?: number;
  pipeline_tag?: string;
  tags?: string[];
  gated?: boolean | string;
}

function loadLocalEnvIfPresent(): void {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function parseCliArgs(argv: string[]): {
  dryRun: boolean;
  skipReaper: boolean;
  skipHfSync: boolean;
  help: boolean;
} {
  let dryRun =
    String(process.env.DRY_RUN ?? "").toLowerCase() === "true" ||
    String(process.env.DRY_RUN ?? "") === "1";
  let skipReaper = false;
  let skipHfSync = false;
  let help = false;

  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") help = true;
    else if (arg === "--dry-run" || arg === "--dry_run") dryRun = true;
    else if (arg === "--skip-reaper") skipReaper = true;
    else if (arg === "--skip-hf") skipHfSync = true;
  }

  return { dryRun, skipReaper, skipHfSync, help };
}

function normalizeUrlForCheck(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    return new URL(trimmed).toString();
  } catch {
    return null;
  }
}

/**
 * Tek bir aracın URL'sini hafif HEAD (gerekirse GET fallback, 8 sn timeout) ile doğrular.
 * - HTTP 200-399 ve bot-korumalı canlı 403/429 yanıtları: sağlıklı (`alive: true`).
 * - HTTP 404, 410 veya ağ/DNS/timeout erişim hatası: ölü (`alive: false`).
 */
async function probeToolUrl(url: string): Promise<{
  alive: boolean;
  status: number | null;
  reason: string;
}> {
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (compatible; SuperZekaClubDizinReaper/2.0; +https://superzeka.club)",
    Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
  };

  const runProbe = async (method: "HEAD" | "GET") => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LINK_CHECK_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method,
        redirect: "follow",
        signal: controller.signal,
        headers,
      });
      // GET gövdesini indirip belleği şişirmeden hemen iptal et
      if (method === "GET") {
        await res.body?.cancel().catch(() => undefined);
      }
      return { ok: true as const, status: res.status };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const head = await runProbe("HEAD");
  if (head.ok) {
    if (head.status < 400) {
      return { alive: true, status: head.status, reason: `HEAD ${head.status}` };
    }
    if (head.status === 404 || head.status === 410) {
      // Bazı sunucular HEAD için 404 dönüp GET'te 200 dönebildiğinden GET ile son kez doğrula
      const getVerify = await runProbe("GET");
      if (getVerify.ok && getVerify.status < 400) {
        return { alive: true, status: getVerify.status, reason: `GET ${getVerify.status}` };
      }
      return {
        alive: false,
        status: getVerify.ok ? getVerify.status : head.status,
        reason: getVerify.ok ? `GET ${getVerify.status}` : `HEAD ${head.status}`,
      };
    }
    // 403 / 405 / 501 gibi HEAD kısıtlarında GET ile kontrol et
    const getFallback = await runProbe("GET");
    if (getFallback.ok) {
      if (getFallback.status === 404 || getFallback.status === 410) {
        return { alive: false, status: getFallback.status, reason: `GET ${getFallback.status}` };
      }
      if (getFallback.status < 400 || getFallback.status === 403 || getFallback.status === 429) {
        return {
          alive: true,
          status: getFallback.status,
          reason: `GET ${getFallback.status}${getFallback.status === 403 ? " (bot-korumalı canlı)" : ""}`,
        };
      }
      return { alive: false, status: getFallback.status, reason: `GET ${getFallback.status}` };
    }
    return { alive: false, status: null, reason: getFallback.error };
  }

  // HEAD ağ/timeout hatası verdiyse GET ile tek yedek dene
  const getRetry = await runProbe("GET");
  if (getRetry.ok) {
    if (getRetry.status < 400 || getRetry.status === 403 || getRetry.status === 429) {
      return { alive: true, status: getRetry.status, reason: `GET ${getRetry.status}` };
    }
    return { alive: false, status: getRetry.status, reason: `GET ${getRetry.status}` };
  }

  return { alive: false, status: null, reason: getRetry.error };
}

async function runDeadLinkReaper(
  supabase: SupabaseClient,
  dryRun: boolean
): Promise<{
  checked: number;
  healthy: number;
  failed: number;
  archived: string[];
}> {
  const { data, error } = await supabase
    .from("tools")
    .select("id, slug, name, url, status, consecutive_failures")
    .eq("status", "published")
    .limit(200);

  if (error) {
    throw new Error(`tools okunamadı: ${error.message}`);
  }

  const rows = (data ?? []) as DbToolRow[];
  let healthy = 0;
  let failed = 0;
  const archived: string[] = [];
  const checkedAtIso = new Date().toISOString();

  for (const row of rows) {
    const cleanUrl = normalizeUrlForCheck(row.url);
    if (!cleanUrl) continue;

    const probe = await probeToolUrl(cleanUrl);
    const prevFailures =
      typeof row.consecutive_failures === "number" && Number.isFinite(row.consecutive_failures)
        ? row.consecutive_failures
        : 0;

    if (probe.alive) {
      healthy += 1;
      if (!dryRun) {
        await supabase
          .from("tools")
          .update({
            consecutive_failures: 0,
            last_checked_at: checkedAtIso,
          })
          .eq("id", row.id);
      }
      continue;
    }

    failed += 1;
    const nextFailures = prevFailures + 1;
    const shouldArchive = nextFailures >= MAX_CONSECUTIVE_TOOL_FAILURES;

    console.warn(
      `[sync-dizin/reaper] ${row.name} (${cleanUrl}) -> HATA (${probe.reason}) | ardışık hata: ${nextFailures}/${MAX_CONSECUTIVE_TOOL_FAILURES}${
        shouldArchive ? " -> ARCHIVED" : ""
      }`
    );

    if (shouldArchive) {
      archived.push(`${row.name} (${row.slug})`);
    }

    if (!dryRun) {
      await supabase
        .from("tools")
        .update({
          consecutive_failures: nextFailures,
          last_checked_at: checkedAtIso,
          ...(shouldArchive ? { status: "archived", updated_at: checkedAtIso } : {}),
        })
        .eq("id", row.id);
    }
  }

  return { checked: rows.length, healthy, failed, archived };
}

function parseParameterCountB(repoName: string): { label: string; billions: number } | null {
  const match = repoName.match(/(?:^|[-_.\s])(\d+(?:\.\d+)?)\s*[bB](?:$|[-_.\s])/);
  if (!match?.[1]) return null;
  const billions = Number(match[1]);
  if (!Number.isFinite(billions) || billions < 0.5 || billions > 405) return null;
  const formatted = Number.isInteger(billions) ? `${billions}B` : `${billions}B`;
  return { label: formatted, billions };
}

function estimateVramAndRamGb(billions: number): { minVramGb: number; minRamGb: number } {
  // Q4_K_M + KV cache güvenlik payı
  const minVramGb = Math.max(3, Math.ceil(billions * 0.65) + 1);
  const minRamGb =
    minVramGb <= 4
      ? 8
      : minVramGb <= 8
        ? 12
        : minVramGb <= 14
          ? 16
          : minVramGb <= 20
            ? 24
            : minVramGb <= 32
              ? 32
              : 64;
  return { minVramGb, minRamGb };
}

function inferOllamaCmd(repoId: string, paramLabel: string): string | null {
  const lower = repoId.toLowerCase();
  const size = paramLabel.toLowerCase();
  if (lower.includes("qwen3")) return `ollama run qwen3:${size}`;
  if (lower.includes("qwen2.5-coder")) return `ollama run qwen2.5-coder:${size}`;
  if (lower.includes("qwen2.5")) return `ollama run qwen2.5:${size}`;
  if (lower.includes("gemma-3") || lower.includes("gemma3")) return `ollama run gemma3:${size}`;
  if (lower.includes("deepseek-r1")) return `ollama run deepseek-r1:${size}`;
  if (lower.includes("llama-3.3")) return `ollama run llama3.3:${size}`;
  if (lower.includes("llama-3.2")) return `ollama run llama3.2:${size}`;
  if (lower.includes("mistral-small-3.1")) return "ollama run mistral-small3.1";
  if (lower.includes("phi-4-mini")) return "ollama run phi4-mini";
  if (lower.includes("phi-4")) return "ollama run phi4";
  return null;
}

function formatMakerName(org: string): string {
  const map: Record<string, string> = {
    qwen: "Alibaba Qwen",
    google: "Google",
    "meta-llama": "Meta",
    "deepseek-ai": "DeepSeek",
    mistralai: "Mistral AI",
    microsoft: "Microsoft",
    nvidia: "NVIDIA",
    allenai: "AllenAI",
    "ibm-granite": "IBM Granite",
    coherelabs: "Cohere Labs",
    liquidai: "Liquid AI",
    "zai-org": "Z.ai",
  };
  return map[org.toLowerCase()] ?? org;
}

async function runHuggingFaceTrendingSync(
  supabase: SupabaseClient,
  dryRun: boolean
): Promise<{ fetched: number; added: string[] }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HF_SYNC_TIMEOUT_MS);

  let models: HfApiModel[] = [];
  try {
    const res = await fetch(
      "https://huggingface.co/api/models?pipeline_tag=text-generation&sort=trendingScore&direction=-1&limit=30",
      {
        method: "GET",
        signal: controller.signal,
        headers: {
          "User-Agent": "SuperZekaClubDizinSync/2.0 (+https://superzeka.club)",
          Accept: "application/json",
        },
      }
    );

    if (!res.ok) {
      console.warn(`[sync-dizin/hf] Hugging Face API HTTP ${res.status} — senkronizasyon atlandı.`);
      return { fetched: 0, added: [] };
    }

    const parsed = (await res.json()) as unknown;
    models = Array.isArray(parsed) ? (parsed as HfApiModel[]) : [];
  } catch (err) {
    console.warn(
      "[sync-dizin/hf] Hugging Face API erişim hatası:",
      err instanceof Error ? err.message : err
    );
    return { fetched: 0, added: [] };
  } finally {
    clearTimeout(timer);
  }

  const { data: existingRows } = await supabase
    .from("tools")
    .select("slug, name, url, hf_download_url")
    .limit(500);

  const existingSlugs = new Set<string>();
  const existingUrls = new Set<string>();
  for (const row of (existingRows ?? []) as DbToolRow[]) {
    if (row.slug) existingSlugs.add(row.slug.toLowerCase());
    if (row.url) existingUrls.add(row.url.replace(/\/+$/, "").toLowerCase());
    if (row.hf_download_url) {
      existingUrls.add(row.hf_download_url.replace(/\/+$/, "").toLowerCase());
    }
  }

  const added: string[] = [];

  for (const model of models) {
    if (added.length >= MAX_NEW_HF_MODELS_PER_RUN) break;

    const repoId = (model.id ?? model.modelId ?? "").trim();
    if (!repoId || !repoId.includes("/")) continue;

    const [org, rawRepoName] = repoId.split("/", 2);
    if (!TRUSTED_OPEN_WEIGHT_ORGS.has(org.toLowerCase())) continue;
    if ((model.likes ?? 0) < 80) continue;
    // Yalnızca temel/instruct/GGUF açık modelleri al; fp8/awq/quant klonlarını atla
    if (/(fp8|fp4|awq|gptq|bnb|mlx|exl2|base$)/i.test(rawRepoName)) continue;

    const paramInfo = parseParameterCountB(rawRepoName);
    if (!paramInfo) continue;

    const cleanDisplayName = rawRepoName
      .replace(/[-_](Instruct|IT|GGUF|Chat|Preview|25\d{2})$/gi, "")
      .replace(/[-_]+/g, " ")
      .trim();
    const slug = slugifyTr(cleanDisplayName);
    const hfUrl = `https://huggingface.co/${repoId}`;

    if (
      !slug ||
      existingSlugs.has(slug) ||
      existingUrls.has(hfUrl.toLowerCase()) ||
      existingUrls.has(`${hfUrl.toLowerCase()}-gguf`)
    ) {
      continue;
    }

    const { minVramGb, minRamGb } = estimateVramAndRamGb(paramInfo.billions);
    const ollamaCmd = inferOllamaCmd(repoId, paramInfo.label);
    const maker = formatMakerName(org);
    const isCodeFocused = /coder|code|r1|reasoning/i.test(rawRepoName);
    const categories = isCodeFocused ? ["Sohbet", "Kod"] : ["Sohbet"];

    const payload = {
      slug,
      name: cleanDisplayName,
      maker,
      tagline: `${paramInfo.label} açık ağırlıklı yerel model — Hugging Face trendlerinden otomatik indekslendi`,
      description: `${maker} tarafından yayımlanan ${paramInfo.label} parametreli açık ağırlıklı model. Yerel bilgisayarında yaklaşık ${minVramGb} GB VRAM (${minRamGb} GB RAM) ile aboneliksiz çalıştırılabilir.`,
      category: "Sohbet",
      categories,
      pricing: "Ücretsiz",
      pricing_detail: "Açık ağırlıklı • Kendi bilgisayarında %100 ücretsiz",
      turkish_score: 8.5,
      turkish_note: "Çok dilli açık ağırlıklı model (otomatik indeksleme — editoryal puan güncellenebilir).",
      best_for: isCodeFocused
        ? `Yerel kodlama, muhakeme ve ${minVramGb} GB+ VRAM sistemler`
        : `Çevrimdışı yerel sohbet, özetleme ve ${minVramGb} GB+ VRAM sistemler`,
      url: hfUrl,
      featured_on_home: false,
      is_open_weights: true,
      status: "published",
      min_vram_gb: minVramGb,
      min_ram_gb: minRamGb,
      parameters_label: paramInfo.label,
      ollama_cmd: ollamaCmd,
      hf_download_url: hfUrl,
      consecutive_failures: 0,
      last_checked_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (!dryRun) {
      const { error: insertErr } = await supabase
        .from("tools")
        .upsert(payload, { onConflict: "slug", ignoreDuplicates: true });

      if (insertErr) {
        console.warn(`[sync-dizin/hf] ${slug} eklenemedi:`, insertErr.message);
        continue;
      }
    }

    existingSlugs.add(slug);
    existingUrls.add(hfUrl.toLowerCase());
    added.push(`${cleanDisplayName} (${paramInfo.label}, ${minVramGb} GB VRAM)`);
  }

  return { fetched: models.length, added };
}

async function main() {
  loadLocalEnvIfPresent();
  const { dryRun, skipReaper, skipHfSync, help } = parseCliArgs(process.argv.slice(2));

  if (help) {
    console.log(
      "Kullanım: npm run newsroom:sync-dizin -- [--dry-run] [--skip-reaper] [--skip-hf]"
    );
    return;
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim() || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!supabaseUrl || !serviceKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortam değişkenleri gereklidir."
    );
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log(
    `[sync-dizin] Başlatılıyor (mode=${dryRun ? "DRY_RUN" : "LIVE"}, reaper=${!skipReaper}, hfSync=${!skipHfSync})`
  );

  if (!skipReaper) {
    const reaperStats = await runDeadLinkReaper(supabase, dryRun);
    console.log(
      `[sync-dizin/reaper] Kontrol: ${reaperStats.checked} | Sağlıklı: ${reaperStats.healthy} | Hatalı: ${reaperStats.failed} | Arşivlenen: ${reaperStats.archived.length}`
    );
    if (reaperStats.archived.length > 0) {
      console.log(`[sync-dizin/reaper] Arşivlenenler: ${reaperStats.archived.join(", ")}`);
    }
  }

  if (!skipHfSync) {
    const hfStats = await runHuggingFaceTrendingSync(supabase, dryRun);
    console.log(
      `[sync-dizin/hf] Taranan trend model: ${hfStats.fetched} | Yeni eklenen: ${hfStats.added.length}`
    );
    if (hfStats.added.length > 0) {
      console.log(`[sync-dizin/hf] Eklenenler: ${hfStats.added.join(", ")}`);
    }
  }

  console.log("[sync-dizin] Tamamlandı.");
}

main().catch((err) => {
  console.error("[sync-dizin] Kritik hata:", err instanceof Error ? err.message : err);
  process.exit(1);
});
