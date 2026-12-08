import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { slugifyTr } from "../src/lib/slugify";

const LINK_CHECK_TIMEOUT_MS = 8_000;
const HF_API_TIMEOUT_MS = 12_000;
const HF_README_TIMEOUT_MS = 7_000;
const GEMINI_CARD_TIMEOUT_MS = 25_000;
const MAX_CONSECUTIVE_TOOL_FAILURES = 3;
const MAX_NEW_HF_MODELS_PER_RUN = 18; // Koşu başına 15–20 yeni model hedefi
const PER_CATEGORY_FETCH_LIMIT = 18;
const MAX_PER_CATEGORY_QUOTA = 4;

type HfPipelineCategory =
  | "text-generation"
  | "image-text-to-text"
  | "text-to-image"
  | "text-to-video"
  | "text-to-speech";

interface CategoryConfig {
  pipelineTag: HfPipelineCategory;
  primaryCategory: "Sohbet" | "Kod" | "Görsel" | "Ses & Video" | "Üretkenlik";
  defaultCategories: Array<"Sohbet" | "Kod" | "Görsel" | "Ses & Video" | "Üretkenlik">;
  minLikes: number;
  minDownloads: number;
  turkishLabel: string;
}

const HF_CATEGORY_CONFIGS: CategoryConfig[] = [
  {
    pipelineTag: "text-generation",
    primaryCategory: "Sohbet",
    defaultCategories: ["Sohbet", "Kod"],
    minLikes: 70,
    minDownloads: 2_500,
    turkishLabel: "Metin & Kod Üretimi",
  },
  {
    pipelineTag: "image-text-to-text",
    primaryCategory: "Sohbet",
    defaultCategories: ["Sohbet", "Görsel"],
    minLikes: 50,
    minDownloads: 1_500,
    turkishLabel: "Görsel + Metin (VLM)",
  },
  {
    pipelineTag: "text-to-image",
    primaryCategory: "Görsel",
    defaultCategories: ["Görsel"],
    minLikes: 60,
    minDownloads: 2_000,
    turkishLabel: "Metinden Görsel Üretimi",
  },
  {
    pipelineTag: "text-to-video",
    primaryCategory: "Ses & Video",
    defaultCategories: ["Ses & Video", "Görsel"],
    minLikes: 50,
    minDownloads: 1_000,
    turkishLabel: "Metinden Video Üretimi",
  },
  {
    pipelineTag: "text-to-speech",
    primaryCategory: "Ses & Video",
    defaultCategories: ["Ses & Video"],
    minLikes: 45,
    minDownloads: 1_000,
    turkishLabel: "Metinden Ses Üretimi (TTS)",
  },
];

const TRUSTED_OPEN_WEIGHT_ORGS = new Set([
  // LLM & VLM liderleri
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
  "thudm",
  "openai",
  "apple",
  "moonshotai",
  "minimaxai",
  "xai-org",
  "internlm",
  "openbmb",
  "01-ai",
  "baai",
  // Görsel & Video liderleri
  "black-forest-labs",
  "stabilityai",
  "wan-ai",
  "tencent",
  "bytedance",
  "lightricks",
  "genmo",
  "rhymes-ai",
  "kwaivgi",
  "hidream-ai",
  "briaai",
  "playgroundai",
  "stepfun-ai",
  "fal",
  "huggingface",
  // Ses & TTS liderleri
  "hexgrad",
  "nari-labs",
  "sesame",
  "fishaudio",
  "coqui",
  "kyutai",
  "resembleai",
  "suno",
  "canopylabs",
  "zyphra",
  "myshell-ai",
  "sparkaudio",
  "f5-tts",
  "swivid",
]);

const SPAM_OR_FORK_REPO_REGEX =
  /(fp8|fp4|int8|int4|awq|gptq|bnb|mlx|exl2|imatrix|gguf-quant|abliterated|uncensored|lora|dora|finetune|fine-tune|merged|frankenmerge|test-model|mirror|reupload|backup|-base$)/i;

interface DbToolRow {
  id: string;
  slug: string;
  name: string;
  url: string | null;
  hf_download_url?: string | null;
  status?: string | null;
  consecutive_failures?: number | null;
  min_vram_gb?: number | null;
  min_ram_gb?: number | null;
  parameters_label?: string | null;
}

interface HfApiModel {
  id?: string;
  modelId?: string;
  likes?: number;
  downloads?: number;
  pipeline_tag?: string;
  tags?: string[];
  gated?: boolean | string;
  lastModified?: string;
  cardData?: {
    license?: string;
    license_name?: string;
    language?: string | string[];
  };
  safetensors?: {
    total?: number;
  };
}

const TurkishModelCardSchema = z.object({
  tagline: z.string().min(10).max(160),
  description: z.string().min(30).max(520),
  best_for: z.string().min(8).max(200),
  turkish_note: z.string().min(12).max(240),
  turkish_score: z.number().min(1).max(10).nullable().optional(),
  pricing_detail: z.string().min(8).max(180).optional(),
  parameters_label: z.string().min(1).max(24).nullable().optional(),
  min_vram_gb: z.number().int().min(2).max(1024),
  min_ram_gb: z.number().int().min(4).max(1024),
  ollama_cmd: z.string().min(6).max(80).nullable().optional(),
});

type TurkishModelCard = z.infer<typeof TurkishModelCardSchema>;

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
  skipStatsRefresh: boolean;
  maxNew: number;
  help: boolean;
} {
  let dryRun =
    String(process.env.DRY_RUN ?? "").toLowerCase() === "true" ||
    String(process.env.DRY_RUN ?? "") === "1";
  let skipReaper = false;
  let skipHfSync = false;
  let skipStatsRefresh = false;
  let maxNew = MAX_NEW_HF_MODELS_PER_RUN;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") help = true;
    else if (arg === "--dry-run" || arg === "--dry_run") dryRun = true;
    else if (arg === "--skip-reaper") skipReaper = true;
    else if (arg === "--skip-hf") skipHfSync = true;
    else if (arg === "--skip-stats") skipStatsRefresh = true;
    else if (arg === "--max-new" && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 25) {
        maxNew = Math.round(parsed);
      }
    }
  }

  return { dryRun, skipReaper, skipHfSync, skipStatsRefresh, maxNew, help };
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

function extractHfRepoId(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const match = rawUrl
    .trim()
    .match(/^https?:\/\/(?:www\.)?huggingface\.co\/([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)/i);
  return match?.[1] ?? null;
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
      "Mozilla/5.0 (compatible; SuperZekaClubDizinReaper/2.1; +https://superzeka.club)",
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

  const getRetry = await runProbe("GET");
  if (getRetry.ok) {
    if (getRetry.status < 400 || getRetry.status === 403 || getRetry.status === 429) {
      return { alive: true, status: getRetry.status, reason: `GET ${getRetry.status}` };
    }
    return { alive: false, status: getRetry.status, reason: `GET ${getRetry.status}` };
  }

  return { alive: false, status: null, reason: getRetry.error };
}

async function fetchHfModelDetails(repoId: string): Promise<HfApiModel | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HF_API_TIMEOUT_MS);
  try {
    const res = await fetch(`https://huggingface.co/api/models/${repoId}`, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent": "SuperZekaClubDizinSync/2.1 (+https://superzeka.club)",
        Accept: "application/json",
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as HfApiModel;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchHfReadmeExcerpt(repoId: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HF_README_TIMEOUT_MS);
  try {
    const res = await fetch(`https://huggingface.co/${repoId}/raw/main/README.md`, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent": "SuperZekaClubDizinSync/2.1 (+https://superzeka.club)",
        Accept: "text/plain,text/markdown,*/*;q=0.8",
      },
    });
    if (!res.ok) return "";
    const text = await res.text();
    // YAML frontmatter'ı temizleyip ilk ~3200 karakter özeti döndür
    const withoutFrontmatter = text.replace(/^---[\s\S]*?---\s*/, "").trim();
    return withoutFrontmatter.replace(/\s+/g, " ").slice(0, 3200);
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

function parseParameterInfo(
  repoName: string,
  safetensorsTotal?: number
): { label: string; billions: number } | null {
  if (typeof safetensorsTotal === "number" && safetensorsTotal > 10_000_000) {
    if (safetensorsTotal >= 1_000_000_000) {
      const b = Math.round((safetensorsTotal / 1_000_000_000) * 10) / 10;
      const label = Number.isInteger(b) ? `${b}B` : `${b}B`;
      return { label, billions: b };
    }
    const m = Math.round(safetensorsTotal / 1_000_000);
    return { label: `${m}M`, billions: Math.max(0.1, m / 1000) };
  }

  const bMatch = repoName.match(/(?:^|[-_.\s])(\d+(?:\.\d+)?)\s*[bB](?:$|[-_.\s])/);
  if (bMatch?.[1]) {
    const billions = Number(bMatch[1]);
    if (Number.isFinite(billions) && billions >= 0.3 && billions <= 700) {
      return { label: `${billions}B`, billions };
    }
  }

  const mMatch = repoName.match(/(?:^|[-_.\s])(\d+(?:\.\d+)?)\s*[mM](?:$|[-_.\s])/);
  if (mMatch?.[1]) {
    const millions = Number(mMatch[1]);
    if (Number.isFinite(millions) && millions >= 20 && millions <= 999) {
      return { label: `${Math.round(millions)}M`, billions: millions / 1000 };
    }
  }

  return null;
}

function estimateVramAndRamGb(
  billions: number | null,
  pipelineTag: HfPipelineCategory
): { minVramGb: number; minRamGb: number } {
  if (pipelineTag === "text-to-speech") {
    const vram = billions && billions > 2 ? Math.max(4, Math.ceil(billions * 1.4)) : 4;
    return { minVramGb: Math.min(16, vram), minRamGb: vram <= 4 ? 8 : 16 };
  }
  if (pipelineTag === "text-to-image") {
    const vram = billions ? Math.max(6, Math.ceil(billions * 1.15)) : 8;
    return { minVramGb: Math.min(24, vram), minRamGb: vram <= 8 ? 16 : 24 };
  }
  if (pipelineTag === "text-to-video") {
    const vram = billions ? Math.max(8, Math.ceil(billions * 1.35)) : 12;
    return { minVramGb: Math.min(48, vram), minRamGb: vram <= 12 ? 16 : 32 };
  }
  // text-generation & image-text-to-text (Q4_K_M + KV cache)
  const b = billions ?? 8;
  const extraVision = pipelineTag === "image-text-to-text" ? 1 : 0;
  const minVramGb = Math.max(3, Math.ceil(b * 0.65) + 1 + extraVision);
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

function inferOllamaCmd(
  repoId: string,
  paramLabel: string | null,
  pipelineTag: HfPipelineCategory
): string | null {
  if (pipelineTag !== "text-generation" && pipelineTag !== "image-text-to-text") {
    return null;
  }
  const lower = repoId.toLowerCase();
  const size = paramLabel ? paramLabel.toLowerCase() : "";
  if (lower.includes("qwen3") && size) return `ollama run qwen3:${size}`;
  if (lower.includes("qwen2.5-vl") && size) return `ollama run qwen2.5vl:${size}`;
  if (lower.includes("qwen2.5-coder") && size) return `ollama run qwen2.5-coder:${size}`;
  if (lower.includes("qwen2.5") && size) return `ollama run qwen2.5:${size}`;
  if ((lower.includes("gemma-3") || lower.includes("gemma3")) && size) {
    return `ollama run gemma3:${size}`;
  }
  if (lower.includes("deepseek-r1") && size) return `ollama run deepseek-r1:${size}`;
  if (lower.includes("llama-3.3") && size) return `ollama run llama3.3:${size}`;
  if (lower.includes("llama-3.2") && size) return `ollama run llama3.2:${size}`;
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
    thudm: "Zhipu AI (THUDM)",
    "black-forest-labs": "Black Forest Labs",
    stabilityai: "Stability AI",
    "wan-ai": "Alibaba Wan",
    tencent: "Tencent",
    bytedance: "ByteDance",
    lightricks: "Lightricks",
    "stepfun-ai": "StepFun",
    hexgrad: "Hexgrad (Kokoro)",
    "nari-labs": "Nari Labs",
    sesame: "Sesame AI",
    fishaudio: "Fish Audio",
    kyutai: "Kyutai",
    resembleai: "Resemble AI",
    canopylabs: "Canopy Labs",
    huggingface: "Hugging Face",
    openai: "OpenAI",
    apple: "Apple",
  };
  return map[org.toLowerCase()] ?? org;
}

function extractLicenseLabel(model: HfApiModel): string {
  const fromCard = model.cardData?.license_name || model.cardData?.license;
  if (typeof fromCard === "string" && fromCard.trim()) {
    return fromCard.trim().toUpperCase();
  }
  const licenseTag = (model.tags ?? []).find((t) => t.startsWith("license:"));
  if (licenseTag) {
    return licenseTag.slice("license:".length).trim().toUpperCase();
  }
  return "Açık Ağırlık";
}

function stripJsonFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

const BANNED_INTERNAL_COPY_REGEX =
  /(otonom motor|aday olarak eklendi|editör incelemesi bekliyor|türkçe metinlerle de etkili sonuçlar verebilir)/i;

const RESTRICTED_LICENSE_REGEX =
  /(non-?commercial|cc-by-nc|nc-?\d|research[- ]?only|academic[- ]?only|commercial\s+license\s+required|proprietary|closed|other|custom|bfl-?non-?commercial)/i;

const PERMISSIVE_LICENSE_REGEX =
  /(apache|mit|bsd|mpl|cc-by-4|cc0|unlicense|openrail|gemma|qwen|qwen-research-free)/i;

function resolvePricingForModel(params: {
  license: string;
  gated?: boolean | string;
  readmeExcerpt: string;
  minVramGb: number;
}): {
  pricing: "Ücretsiz" | "Freemium" | "API / Kısıtlı Lisans";
  pricingDetail: string;
  isServerOnly: boolean;
} {
  const isServerOnly = params.minVramGb > 48;
  const licenseText = params.license.trim();
  const hasRestrictedLicense =
    RESTRICTED_LICENSE_REGEX.test(licenseText) ||
    RESTRICTED_LICENSE_REGEX.test(params.readmeExcerpt.slice(0, 1200)) ||
    params.gated === true ||
    params.gated === "manual" ||
    (!PERMISSIVE_LICENSE_REGEX.test(licenseText) &&
      licenseText.toUpperCase() !== "AÇIK AĞIRLIK" &&
      /(license|custom|terms|restricted)/i.test(licenseText));

  if (isServerOnly) {
    return {
      pricing: "API / Kısıtlı Lisans",
      pricingDetail: `${licenseText} • Sunucu / Bulut (48+ GB VRAM) — Çoklu GPU kümesi veya API gerektirir`,
      isServerOnly: true,
    };
  }

  if (hasRestrictedLicense) {
    return {
      pricing: "API / Kısıtlı Lisans",
      pricingDetail: `${licenseText} • Ticari/yerel kullanım kısıtlı lisans (lisans koşullarını inceleyin)`,
      isServerOnly: false,
    };
  }

  if (/(api\s+key|subscription|paid\s+tier|credits|freemium)/i.test(params.readmeExcerpt.slice(0, 1200))) {
    return {
      pricing: "Freemium",
      pricingDetail: `${licenseText} • Ücretsiz ağırlıklar + bulut API katmanı`,
      isServerOnly: false,
    };
  }

  return {
    pricing: "Ücretsiz",
    pricingDetail: `${licenseText} • Kendi bilgisayarında ücretsiz yerel kurulum`,
    isServerOnly: false,
  };
}

function sanitizeCardField(raw: string, fallback: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned || BANNED_INTERNAL_COPY_REGEX.test(cleaned)) {
    return fallback;
  }
  return cleaned;
}

/**
 * Yeni keşfedilen açık ağırlıklı model için `gemini-3.5-flash-lite` (yedek OpenRouter)
 * ile sıfır çeviri kokusu, temiz Türkçe Dizin kartı üretir.
 * Henüz test edilmemiş yeni modellerde sabit 8–9 puan basılmaz (`turkish_score: null`).
 */
async function generateTurkishModelCardWithGemini(params: {
  repoId: string;
  displayName: string;
  maker: string;
  category: CategoryConfig;
  license: string;
  pricingInfo: {
    pricing: "Ücretsiz" | "Freemium" | "API / Kısıtlı Lisans";
    pricingDetail: string;
    isServerOnly: boolean;
  };
  tags: string[];
  likes: number;
  downloads: number;
  readmeExcerpt: string;
  fallbackParamLabel: string | null;
  fallbackVramGb: number;
  fallbackRamGb: number;
  fallbackOllamaCmd: string | null;
}): Promise<TurkishModelCard> {
  const isServerOnly = params.pricingInfo.isServerOnly || params.fallbackVramGb > 48;
  const fallbackCard: TurkishModelCard = {
    tagline: isServerOnly
      ? `${params.displayName} — ${params.category.turkishLabel} için sunucu/bulut sınıfı model`
      : `${params.displayName} — ${params.category.turkishLabel} için açık ağırlıklı model`,
    description: isServerOnly
      ? `${params.maker} tarafından ${params.license} lisansıyla yayımlanan${
          params.fallbackParamLabel ? ` ${params.fallbackParamLabel} parametreli` : ""
        } yüksek kapasiteli ${params.category.turkishLabel.toLocaleLowerCase("tr-TR")} modeli. ${
          params.fallbackVramGb
        } GB VRAM gereksinimi nedeniyle kurumsal GPU kümesi veya bulut API üzerinden çalıştırılır.`
      : `${params.maker} tarafından ${params.license} lisansıyla yayımlanan${
          params.fallbackParamLabel ? ` ${params.fallbackParamLabel} parametreli` : ""
        } açık ağırlıklı ${params.category.turkishLabel.toLocaleLowerCase("tr-TR")} modeli. Yaklaşık ${
          params.fallbackVramGb
        } GB VRAM ile yerel donanımda çalıştırılabilir.`,
    best_for: isServerOnly
      ? `${params.category.turkishLabel}, sunucu/küme ölçekli çıkarım (${params.fallbackVramGb} GB+ VRAM)`
      : `${params.category.turkishLabel}, yerel üretim (${params.fallbackVramGb} GB+ VRAM)`,
    turkish_note:
      params.category.pipelineTag === "text-generation" ||
      params.category.pipelineTag === "image-text-to-text"
        ? "Çok dilli temel destek sunar; kapsamlı SüperZeka Türkçe benchmark testi henüz tamamlanmadı (Ön Değerlendirme)."
        : "İstem dili ve çıktı tutarlılığı için editoryal Türkçe testi sırada (Ön Değerlendirme).",
    turkish_score: null,
    pricing_detail: params.pricingInfo.pricingDetail,
    parameters_label: params.fallbackParamLabel,
    min_vram_gb: params.fallbackVramGb,
    min_ram_gb: params.fallbackRamGb,
    ollama_cmd: isServerOnly ? null : params.fallbackOllamaCmd,
  };

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openrouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!geminiKey && !openrouterKey) {
    return fallbackCard;
  }

  const systemPrompt =
    "Sen Tarık, SüperZeka.club Dizin Masası Analistisin. Türkiye'deki kullanıcılar için sıfır çeviri kokulu, klişesiz ve dürüst Türkçe model kartları üretirsin. Sadece geçerli JSON döndür.";

  const prompt = [
    "Aşağıdaki Hugging Face modelini incele ve Türkiye'deki kullanıcılar için temiz, doğal, sıfır çeviri kokulu Türkçe Dizin kartı üret.",
    "KESİN YASAKLAR:",
    "- 'devrim niteliğinde', 'oyun değiştirici', 'çığır açan', 'hızla değişen dünyada' gibi klişeler YASAK.",
    "- 'otonom motor tarafından aday olarak eklendi', 'editör incelemesi bekliyor', 'Türkçe metinlerle de etkili sonuçlar verebilir' gibi iç sistem veya şablon cümleleri KESİNLİKLE YASAK.",
    isServerOnly
      ? "- BU MODEL 48 GB ÜSTÜ VRAM GEREKTİREN SUNUCU/BULUT SINIFIDIR: Asla 'kendi bilgisayarında ücretsiz çalıştır' yazma; Sunucu / Bulut (48+ GB VRAM) sınıfı olduğunu açıkça belirt."
      : "- Lisans ticari veya yerel kısıt içeriyorsa asla '%100 ücretsiz' yazma; lisans durumunu dürüstçe belirt.",
    "- Henüz editoryal Türkçe testinden geçmediği için `turkish_score` alanını her zaman `null` bırak.",
    "",
    `MODEL REPO: ${params.repoId}`,
    `GÖRÜNEN AD: ${params.displayName}`,
    `ÜRETİCİ: ${params.maker}`,
    `KATEGORİ: ${params.category.pipelineTag} (${params.category.turkishLabel})`,
    `LİSANS: ${params.license}`,
    `FİYAT / ERİŞİM SINIFI: ${params.pricingInfo.pricing} (${params.pricingInfo.pricingDetail})`,
    `BEĞENİ / İNDİRME: ${params.likes} beğeni / ${params.downloads} indirme`,
    `TAHMİNİ PARAMETRE: ${params.fallbackParamLabel ?? "Bilinmiyor"}`,
    `TAHMİNİ VRAM / RAM: ${params.fallbackVramGb} GB VRAM / ${params.fallbackRamGb} GB RAM`,
    `TAHMİNİ OLLAMA KOMUTU: ${isServerOnly ? "yok (sunucu sınıfı — null bırak)" : (params.fallbackOllamaCmd ?? "yok (null bırak)")}`,
    `ETİKETLER: ${params.tags.slice(0, 14).join(", ") || "yok"}`,
    `README ÖZETİ: ${params.readmeExcerpt || "(README alınamadı, repo bilgilerine dayan)"}`,
    "",
    "YALNIZCA aşağıdaki JSON şemasını döndür:",
    JSON.stringify(
      {
        tagline: "En fazla 100 karakterlik net, vurucu tek satır Türkçe özet",
        description: "2-3 cümlelik akıcı, somut Türkçe açıklama (ne yapar, hangi farkı yaratır)",
        best_for: "Virgülle ayrılmış 2-3 somut kullanım senaryosu (Türkçe)",
        turkish_note:
          "Modelin Türkçe desteği / Türkiye'deki kullanıcı için dürüst pratik gözlemi (1 cümle, şablon yok)",
        turkish_score: null,
        pricing_detail: params.pricingInfo.pricingDetail,
        parameters_label: "Varsa '8B', '14B', '82M' gibi kısa etiket, yoksa null",
        min_vram_gb: params.fallbackVramGb,
        min_ram_gb: params.fallbackRamGb,
        ollama_cmd: isServerOnly
          ? null
          : "Yalnızca resmi Ollama kütüphanesinde bulunan bir masaüstü LLM/VLM ise 'ollama run ...', değilse null",
      },
      null,
      2
    ),
  ].join("\n");

  const parseValidatedCard = (rawText: string): TurkishModelCard | null => {
    try {
      const parsedJson = JSON.parse(stripJsonFences(rawText)) as unknown;
      const validated = TurkishModelCardSchema.safeParse(parsedJson);
      if (!validated.success) return null;
      const d = validated.data;
      const resolvedVram = Math.round(d.min_vram_gb);
      const resolvedServerOnly = resolvedVram > 48 || isServerOnly;
      const sanitizedOllama =
        !resolvedServerOnly &&
        d.ollama_cmd &&
        /^ollama\s+run\s+[a-z0-9._:/-]+$/i.test(d.ollama_cmd.trim())
          ? d.ollama_cmd.trim()
          : resolvedServerOnly
            ? null
            : params.fallbackOllamaCmd;

      return {
        tagline: sanitizeCardField(d.tagline, fallbackCard.tagline),
        description: sanitizeCardField(d.description, fallbackCard.description),
        best_for: sanitizeCardField(d.best_for, fallbackCard.best_for),
        turkish_note: sanitizeCardField(d.turkish_note, fallbackCard.turkish_note),
        turkish_score: null, // Yeni keşfedilen modeller sabit puan almaz → Ön Değerlendirme
        pricing_detail: params.pricingInfo.pricingDetail,
        parameters_label: d.parameters_label?.trim() || params.fallbackParamLabel,
        min_vram_gb: resolvedVram,
        min_ram_gb: Math.round(d.min_ram_gb),
        ollama_cmd: sanitizedOllama,
      };
    } catch {
      return null;
    }
  };

  // 1) Birincil: Gemini Direct (`gemini-3.5-flash-lite`, x-goog-api-key formatı)
  if (geminiKey) {
    const geminiModels = ["gemini-3.5-flash-lite"];
    for (const modelName of geminiModels) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), GEMINI_CARD_TIMEOUT_MS);
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          modelName
        )}:generateContent`;
        const res = await fetch(endpoint, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": geminiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemPrompt }],
            },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 1024,
              responseMimeType: "application/json",
            },
          }),
        });

        if (!res.ok) {
          console.warn(
            `[sync-dizin/gemini] ${modelName} HTTP ${res.status} (${params.repoId}) — yedek deneniyor.`
          );
          continue;
        }

        const body = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string; thought?: boolean }> };
          }>;
        };
        const parts = body.candidates?.[0]?.content?.parts ?? [];
        const rawText =
          parts
            .filter((p) => !p.thought && typeof p.text === "string")
            .map((p) => p.text)
            .join("")
            .trim() ||
          parts
            .map((p) => p.text ?? "")
            .join("")
            .trim();

        if (rawText) {
          const card = parseValidatedCard(rawText);
          if (card) return card;
        }
      } catch (err) {
        console.warn(
          `[sync-dizin/gemini] ${modelName} hatası (${params.repoId}):`,
          err instanceof Error ? err.message : err
        );
      } finally {
        clearTimeout(timer);
      }
    }
  }

  // 2) Yedek: OpenRouter (`openai/gpt-4o-mini`)
  if (openrouterKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GEMINI_CARD_TIMEOUT_MS);
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${openrouterKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://superzeka.club",
          "X-Title": "SuperZeka.club Living Dizin",
        },
        body: JSON.stringify({
          model: "openai/gpt-4o-mini",
          temperature: 0.3,
          max_tokens: 1024,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: prompt },
          ],
        }),
      });

      if (res.ok) {
        const body = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const rawText = (body.choices?.[0]?.message?.content ?? "").trim();
        if (rawText) {
          const card = parseValidatedCard(rawText);
          if (card) return card;
        }
      } else {
        console.warn(
          `[sync-dizin/openrouter] openai/gpt-4o-mini HTTP ${res.status} (${params.repoId}) — kurallı yedek kart kullanıldı.`
        );
      }
    } catch (err) {
      console.warn(
        `[sync-dizin/openrouter] Kart üretim hatası (${params.repoId}):`,
        err instanceof Error ? err.message : err
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return fallbackCard;
}

/**
 * 1) Ölü Araç Temizleyici (Dead-Link Reaper) + Mevcut HF Modelleri Canlı İstatistik Tazeleyici:
 * - Tüm `status = 'published'` araçların URL'sini doğrular.
 * - HF reposuna bağlı mevcut modellerin canlı beğeni/indirme ve erişim durumunu tazeler.
 * - 404/410/ulaşılamaz olanlarda `consecutive_failures` artırır; >= 3 olunca `status = 'archived'` yapar.
 */
async function runDeadLinkReaperAndStatsRefresh(
  supabase: SupabaseClient,
  options: { dryRun: boolean; skipReaper: boolean; skipStatsRefresh: boolean }
): Promise<{
  checked: number;
  healthy: number;
  failed: number;
  hfRefreshed: number;
  archived: string[];
}> {
  const { data, error } = await supabase
    .from("tools")
    .select(
      "id, slug, name, url, hf_download_url, status, consecutive_failures, min_vram_gb, min_ram_gb, parameters_label"
    )
    .eq("status", "published")
    .limit(250);

  if (error) {
    throw new Error(`tools okunamadı: ${error.message}`);
  }

  const rows = (data ?? []) as DbToolRow[];
  let healthy = 0;
  let failed = 0;
  let hfRefreshed = 0;
  const archived: string[] = [];
  const checkedAtIso = new Date().toISOString();

  for (const row of rows) {
    const cleanUrl = normalizeUrlForCheck(row.url);
    const hfRepoId = extractHfRepoId(row.hf_download_url) ?? extractHfRepoId(row.url);
    const prevFailures =
      typeof row.consecutive_failures === "number" && Number.isFinite(row.consecutive_failures)
        ? row.consecutive_failures
        : 0;

    let alive = true;
    let failureReason = "";
    const extraUpdates: Record<string, unknown> = {};

    // HF reposu olan araçlarda canlı istatistik + canlılık kontrolü
    if (hfRepoId && !options.skipStatsRefresh) {
      const hfDetails = await fetchHfModelDetails(hfRepoId);
      if (hfDetails) {
        hfRefreshed += 1;
        const paramInfo = parseParameterInfo(
          hfRepoId.split("/")[1] ?? row.name,
          hfDetails.safetensors?.total
        );
        if (!row.parameters_label && paramInfo?.label) {
          extraUpdates.parameters_label = paramInfo.label;
        }
        if ((!row.min_vram_gb || !row.min_ram_gb) && paramInfo) {
          const est = estimateVramAndRamGb(
            paramInfo.billions,
            (hfDetails.pipeline_tag as HfPipelineCategory) || "text-generation"
          );
          if (!row.min_vram_gb) extraUpdates.min_vram_gb = est.minVramGb;
          if (!row.min_ram_gb) extraUpdates.min_ram_gb = est.minRamGb;
        }
      }
    }

    if (!options.skipReaper && cleanUrl) {
      const probe = await probeToolUrl(cleanUrl);
      alive = probe.alive;
      failureReason = probe.reason;
    }

    if (alive) {
      healthy += 1;
      if (!options.dryRun) {
        await supabase
          .from("tools")
          .update({
            consecutive_failures: 0,
            last_checked_at: checkedAtIso,
            ...extraUpdates,
          })
          .eq("id", row.id);
      }
      continue;
    }

    failed += 1;
    const nextFailures = prevFailures + 1;
    const shouldArchive = nextFailures >= MAX_CONSECUTIVE_TOOL_FAILURES;

    console.warn(
      `[sync-dizin/reaper] ${row.name} (${cleanUrl}) -> HATA (${failureReason}) | ardışık hata: ${nextFailures}/${MAX_CONSECUTIVE_TOOL_FAILURES}${
        shouldArchive ? " -> ARCHIVED" : ""
      }`
    );

    if (shouldArchive) {
      archived.push(`${row.name} (${row.slug})`);
    }

    if (!options.dryRun) {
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

  return { checked: rows.length, healthy, failed, hfRefreshed, archived };
}

async function fetchCategoryTrendingModels(cfg: CategoryConfig): Promise<HfApiModel[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HF_API_TIMEOUT_MS);
  try {
    const endpoint = `https://huggingface.co/api/models?pipeline_tag=${encodeURIComponent(
      cfg.pipelineTag
    )}&sort=trendingScore&direction=-1&limit=${PER_CATEGORY_FETCH_LIMIT}&full=true`;
    const res = await fetch(endpoint, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent": "SuperZekaClubDizinSync/2.1 (+https://superzeka.club)",
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      console.warn(`[sync-dizin/hf] ${cfg.pipelineTag} HTTP ${res.status} — kategori atlandı.`);
      return [];
    }
    const parsed = (await res.json()) as unknown;
    return Array.isArray(parsed) ? (parsed as HfApiModel[]) : [];
  } catch (err) {
    console.warn(
      `[sync-dizin/hf] ${cfg.pipelineTag} erişim hatası:`,
      err instanceof Error ? err.message : err
    );
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function isQualifiedCandidateModel(model: HfApiModel, cfg: CategoryConfig): boolean {
  const repoId = (model.id ?? model.modelId ?? "").trim();
  if (!repoId || !repoId.includes("/")) return false;
  if (model.gated === "manual") return false;

  const [org, rawRepoName] = repoId.split("/", 2);
  if (!org || !rawRepoName) return false;
  if (SPAM_OR_FORK_REPO_REGEX.test(rawRepoName)) return false;

  const likes = model.likes ?? 0;
  const downloads = model.downloads ?? 0;
  const isTrustedOrg = TRUSTED_OPEN_WEIGHT_ORGS.has(org.toLowerCase());

  if (isTrustedOrg) {
    return likes >= cfg.minLikes || (likes >= Math.floor(cfg.minLikes * 0.6) && downloads >= cfg.minDownloads * 2);
  }

  // Bilinen kurumlar dışından yalnızca çok yüksek organik beğeni + indirme almış orijinal modelleri kabul et
  return likes >= Math.max(250, cfg.minLikes * 4) && downloads >= Math.max(15_000, cfg.minDownloads * 6);
}

/**
 * 2) 5 Kategoriden Geniş Hugging Face Taraması + Gemini 2.5 Flash Türkçe Kart + Direkt Yayın (`status: 'published'`)
 */
async function runFiveCategoryHuggingFaceSync(
  supabase: SupabaseClient,
  options: { dryRun: boolean; maxNew: number }
): Promise<{
  scannedTotal: number;
  byCategory: Record<string, number>;
  added: string[];
}> {
  const { data: existingRows } = await supabase
    .from("tools")
    .select("slug, name, url, hf_download_url")
    .limit(600);

  const existingSlugs = new Set<string>();
  const existingUrls = new Set<string>();
  for (const row of (existingRows ?? []) as DbToolRow[]) {
    if (row.slug) existingSlugs.add(row.slug.toLowerCase());
    if (row.url) existingUrls.add(row.url.replace(/\/+$/, "").toLowerCase());
    if (row.hf_download_url) {
      existingUrls.add(row.hf_download_url.replace(/\/+$/, "").toLowerCase());
    }
  }

  // 5 kategoriyi paralel tara
  const categoryResults = await Promise.all(
    HF_CATEGORY_CONFIGS.map(async (cfg) => ({
      cfg,
      models: await fetchCategoryTrendingModels(cfg),
    }))
  );

  let scannedTotal = 0;
  const candidatePool: Array<{ cfg: CategoryConfig; model: HfApiModel }> = [];
  const seenRepos = new Set<string>();

  // Önce her kategoriden dengeli kota (MAX_PER_CATEGORY_QUOTA), ardından kalan popüler adayları havuza ekle
  for (const { cfg, models } of categoryResults) {
    scannedTotal += models.length;
    let catAccepted = 0;
    for (const model of models) {
      if (catAccepted >= MAX_PER_CATEGORY_QUOTA + 2) break;
      const repoId = (model.id ?? model.modelId ?? "").trim();
      const repoKey = repoId.toLowerCase();
      if (!repoId || seenRepos.has(repoKey)) continue;
      if (!isQualifiedCandidateModel(model, cfg)) continue;
      seenRepos.add(repoKey);
      candidatePool.push({ cfg, model });
      catAccepted += 1;
    }
  }

  const byCategory: Record<string, number> = {};
  const added: string[] = [];

  for (const { cfg, model } of candidatePool) {
    if (added.length >= options.maxNew) break;
    if ((byCategory[cfg.pipelineTag] ?? 0) >= MAX_PER_CATEGORY_QUOTA + 1) continue;

    const repoId = (model.id ?? model.modelId ?? "").trim();
    const [org, rawRepoName] = repoId.split("/", 2);
    const cleanDisplayName = rawRepoName
      .replace(/[-_](Instruct|IT|GGUF|Chat|Preview|HF|Diffusers|25\d{2})$/gi, "")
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

    const [detail, readmeExcerpt] = await Promise.all([
      fetchHfModelDetails(repoId),
      fetchHfReadmeExcerpt(repoId),
    ]);

    const mergedModel: HfApiModel = { ...model, ...(detail ?? {}) };
    const paramInfo = parseParameterInfo(rawRepoName, mergedModel.safetensors?.total);
    const { minVramGb, minRamGb } = estimateVramAndRamGb(
      paramInfo?.billions ?? null,
      cfg.pipelineTag
    );
    const ollamaCmd = inferOllamaCmd(repoId, paramInfo?.label ?? null, cfg.pipelineTag);
    const maker = formatMakerName(org);
    const license = extractLicenseLabel(mergedModel);
    const tags = Array.isArray(mergedModel.tags) ? mergedModel.tags : [];
    const pricingInfo = resolvePricingForModel({
      license,
      gated: mergedModel.gated,
      readmeExcerpt,
      minVramGb,
    });

    const card = await generateTurkishModelCardWithGemini({
      repoId,
      displayName: cleanDisplayName,
      maker,
      category: cfg,
      license,
      pricingInfo,
      tags,
      likes: mergedModel.likes ?? 0,
      downloads: mergedModel.downloads ?? 0,
      readmeExcerpt,
      fallbackParamLabel: paramInfo?.label ?? null,
      fallbackVramGb: minVramGb,
      fallbackRamGb: minRamGb,
      fallbackOllamaCmd: pricingInfo.isServerOnly ? null : ollamaCmd,
    });

    const finalPricingInfo =
      card.min_vram_gb > 48 && !pricingInfo.isServerOnly
        ? resolvePricingForModel({
            license,
            gated: mergedModel.gated,
            readmeExcerpt,
            minVramGb: card.min_vram_gb,
          })
        : pricingInfo;

    const isCodeFocused = /coder|code|r1|reasoning|math/i.test(rawRepoName);
    const categories =
      cfg.pipelineTag === "text-generation"
        ? isCodeFocused
          ? ["Sohbet", "Kod"]
          : ["Sohbet"]
        : [...cfg.defaultCategories];

    const nowIso = new Date().toISOString();
    const payload = {
      slug,
      name: cleanDisplayName,
      maker,
      tagline: card.tagline,
      description: card.description,
      category: cfg.primaryCategory,
      categories,
      pricing: finalPricingInfo.pricing,
      pricing_detail: finalPricingInfo.pricingDetail,
      turkish_score: null as number | null,
      turkish_note: card.turkish_note,
      best_for: card.best_for,
      url: hfUrl,
      featured_on_home: false,
      is_open_weights: true,
      status: "published", // Tarık otonom yayın: doğrudan canlı Dizin'e düşer
      min_vram_gb: card.min_vram_gb,
      min_ram_gb: card.min_ram_gb,
      parameters_label: card.parameters_label ?? paramInfo?.label ?? null,
      ollama_cmd: card.min_vram_gb > 48 ? null : (card.ollama_cmd ?? ollamaCmd),
      hf_download_url: hfUrl,
      consecutive_failures: 0,
      last_checked_at: nowIso,
      updated_at: nowIso,
    };

    if (!options.dryRun) {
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
    byCategory[cfg.pipelineTag] = (byCategory[cfg.pipelineTag] ?? 0) + 1;
    added.push(
      `[${cfg.pipelineTag}] ${cleanDisplayName} (${payload.parameters_label ?? "N/A"}, ${
        payload.min_vram_gb
      } GB VRAM, ${payload.pricing}, TR:Ön Değerlendirme)`
    );
  }

  return { scannedTotal, byCategory, added };
}

async function main() {
  loadLocalEnvIfPresent();
  const { dryRun, skipReaper, skipHfSync, skipStatsRefresh, maxNew, help } = parseCliArgs(
    process.argv.slice(2)
  );

  if (help) {
    console.log(
      "Kullanım: npm run newsroom:sync-dizin -- [--dry-run] [--skip-reaper] [--skip-hf] [--skip-stats] [--max-new 18]"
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
    `[Tarık / sync-dizin] Başlatılıyor (mode=${
      dryRun ? "DRY_RUN" : "LIVE"
    }, reaper=${!skipReaper}, stats=${!skipStatsRefresh}, hf5Cat=${!skipHfSync}, maxNew=${maxNew})`
  );

  if (!skipReaper || !skipStatsRefresh) {
    const reaperStats = await runDeadLinkReaperAndStatsRefresh(supabase, {
      dryRun,
      skipReaper,
      skipStatsRefresh,
    });
    console.log(
      `[sync-dizin/reaper] Kontrol: ${reaperStats.checked} | Sağlıklı: ${reaperStats.healthy} | HF Tazeleme: ${reaperStats.hfRefreshed} | Hatalı: ${reaperStats.failed} | Arşivlenen: ${reaperStats.archived.length}`
    );
    if (reaperStats.archived.length > 0) {
      console.log(`[sync-dizin/reaper] Arşivlenenler: ${reaperStats.archived.join(", ")}`);
    }
  }

  if (!skipHfSync) {
    const hfStats = await runFiveCategoryHuggingFaceSync(supabase, { dryRun, maxNew });
    console.log(
      `[sync-dizin/hf] 5 kategoride taranan: ${hfStats.scannedTotal} | Doğrudan yayınlanan (published): ${hfStats.added.length}`
    );
    if (Object.keys(hfStats.byCategory).length > 0) {
      console.log(`[sync-dizin/hf] Kategori dağılımı:`, hfStats.byCategory);
    }
    for (const item of hfStats.added) {
      console.log(`  + ${item}`);
    }
  }

  console.log("[Tarık / sync-dizin] Tamamlandı.");
}

main().catch((err) => {
  console.error("[Tarık / sync-dizin] Kritik hata:", err instanceof Error ? err.message : err);
  process.exit(1);
});
