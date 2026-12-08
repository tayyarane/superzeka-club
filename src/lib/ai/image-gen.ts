import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getCloudflareAiBinding, getEnv } from "@/lib/env";
import { getBeatDescriptor, type BeatKey } from "@/lib/editorial-desks";

export const DEFAULT_STORAGE_BUCKET = "article-covers";
export const DEFAULT_CLOUDFLARE_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
export const DEFAULT_OPENROUTER_IMAGE_MODEL = "google/gemini-2.5-flash-image";
export const DEFAULT_OPENROUTER_IMAGE_FALLBACK = "black-forest-labs/flux.2-pro";
export const DEFAULT_GOOGLE_IMAGE_MODEL = "gemini-3.1-flash-lite-image";
export const DEFAULT_GOOGLE_IMAGEN_FALLBACK = "gemini-2.5-flash-image";

const CLOUDFLARE_MAX_PROMPT_CHARS = 1950;
const PRIMARY_IMAGE_TIMEOUT_MS = 90_000; // 90 sn
const FALLBACK_IMAGE_TIMEOUT_MS = 90_000; // 90 sn
const TOTAL_IMAGE_BUDGET_MS = 220_000;
const IMAGE_BACKOFF_DELAYS_MS = [8_000, 20_000] as const; // 2 kez exponential backoff: 8 sn -> 20 sn

export type ImageProvider = "cloudflare" | "openrouter" | "google";
export type ImageAspectRatio = "16:9" | "1:1";

export interface GeneratedImageResult {
  bytes: Uint8Array;
  mimeType: string;
  usedProvider: ImageProvider;
  usedModel: string;
  agentName: string;
  appliedRulesCount: number;
}

interface IpekConfig {
  id: string;
  slug: string;
  name: string;
  provider: ImageProvider;
  model_id: string;
  fallback_model_id: string | null;
  system_prompt: string;
  is_active: boolean;
  rules: string[];
}

interface OpenRouterImageResponse {
  model?: string;
  choices?: Array<{
    message?: {
      content?:
        | string
        | Array<{
            type?: string;
            text?: string;
            image_url?: { url?: string };
            url?: string;
            b64_json?: string;
          }>;
      images?: Array<
        | string
        | {
            type?: string;
            image_url?: { url?: string };
            imageUrl?: { url?: string };
            url?: string;
            b64_json?: string;
            data?: string;
          }
      >;
    };
  }>;
  error?: {
    message?: string;
    code?: number | string;
  };
}

interface CloudflareRestAiResponse {
  success?: boolean;
  result?: {
    image?: string;
  };
  image?: string;
  errors?: Array<{ code?: number; message?: string }>;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message?: unknown }).message ?? "");
  }
  return String(err ?? "");
}

function isTimeoutError(err: unknown): boolean {
  const name =
    err && typeof err === "object" && "name" in err
      ? String((err as { name?: unknown }).name ?? "")
      : "";
  const lower = getErrorMessage(err).toLowerCase();
  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("aborted")
  );
}

/**
 * Edge/Cloudflare Workers uyumlu base64 -> Uint8Array çözücü.
 */
function decodeBase64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Görsel baytlarının sihirli başlığından (magic bytes) gerçek MIME tipini algılar.
 */
function detectMimeTypeFromBytes(bytes: Uint8Array, fallback = "image/jpeg"): string {
  if (bytes.length >= 4) {
    // PNG: 89 50 4E 47
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      return "image/png";
    }
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return "image/jpeg";
    }
    // WEBP: RIFF....WEBP
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return "image/webp";
    }
  }
  return fallback;
}

function parseDataUrl(dataUrl: string): { bytes: Uint8Array; mimeType: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!match) return null;
  const bytes = decodeBase64ToBytes(match[2]);
  return {
    mimeType: detectMimeTypeFromBytes(bytes, match[1].toLowerCase()),
    bytes,
  };
}

export function extensionForMimeType(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  if (lower.includes("webp")) return "webp";
  return "png";
}

function isCloudflareModelId(model: string): boolean {
  const lower = model.trim().toLowerCase();
  return lower.startsWith("@cf/") || lower.startsWith("@hf/");
}

function isLegacyGeminiModelId(model: string): boolean {
  const lower = model.trim().toLowerCase();
  return (
    !lower.includes("/") &&
    (lower.includes("gemini") || lower.includes("imagen"))
  );
}

async function readStreamToBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      totalLength += value.byteLength;
    }
  }

  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function extractCloudflareOutputBytes(
  raw: unknown
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  if (!raw) return null;

  if (raw instanceof Uint8Array) {
    return { bytes: raw, mimeType: detectMimeTypeFromBytes(raw) };
  }

  if (raw instanceof ArrayBuffer) {
    const bytes = new Uint8Array(raw);
    return { bytes, mimeType: detectMimeTypeFromBytes(bytes) };
  }

  if (typeof Response !== "undefined" && raw instanceof Response) {
    const buf = await raw.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const headerMime = raw.headers.get("content-type")?.split(";")[0]?.trim();
    return { bytes, mimeType: detectMimeTypeFromBytes(bytes, headerMime || "image/jpeg") };
  }

  if (
    typeof ReadableStream !== "undefined" &&
    raw instanceof ReadableStream
  ) {
    const bytes = await readStreamToBytes(raw as ReadableStream<Uint8Array>);
    return { bytes, mimeType: detectMimeTypeFromBytes(bytes) };
  }

  if (typeof raw === "object") {
    const rec = raw as Record<string, unknown>;
    const imgField =
      typeof rec.image === "string"
        ? rec.image
        : rec.result &&
            typeof rec.result === "object" &&
            typeof (rec.result as Record<string, unknown>).image === "string"
          ? ((rec.result as Record<string, unknown>).image as string)
          : null;

    if (imgField && imgField.trim()) {
      const asDataUrl = parseDataUrl(imgField.trim());
      if (asDataUrl) return asDataUrl;
      const bytes = decodeBase64ToBytes(imgField);
      return { bytes, mimeType: detectMimeTypeFromBytes(bytes, "image/jpeg") };
    }
  }

  return null;
}

function buildCloudflareModelInput(
  model: string,
  prompt: string,
  aspectRatio: ImageAspectRatio
): Record<string, unknown> {
  const safePrompt = prompt.trim().slice(0, CLOUDFLARE_MAX_PROMPT_CHARS);
  const lower = model.toLowerCase();

  // `@cf/black-forest-labs/flux-1-schnell` resmi şeması: { prompt, steps (1..8) }
  if (lower.includes("flux-1-schnell")) {
    return {
      prompt: safePrompt,
      steps: 6,
    };
  }

  // SDXL / diğer Workers AI görsel modelleri
  const dimensions =
    aspectRatio === "16:9"
      ? { width: 1024, height: 576 }
      : { width: 1024, height: 1024 };

  return {
    prompt: safePrompt,
    num_steps: lower.includes("lightning") ? 6 : 20,
    ...dimensions,
  };
}

/**
 * Cloudflare Workers AI üzerinden görsel üretir.
 * 1) Önce Worker `AI` binding'ini (`env.AI.run(...)`) dener.
 * 2) Binding yoksa (lokal dev / harici ortam) `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`
 *    ile Workers AI REST API'sine düşer.
 */
async function callCloudflareWorkersAiImage(params: {
  model: string;
  prompt: string;
  aspectRatio: ImageAspectRatio;
  timeoutMs: number;
}): Promise<
  | { ok: true; bytes: Uint8Array; mimeType: string; usedModel: string }
  | { ok: false; error: string }
> {
  const model = isCloudflareModelId(params.model)
    ? params.model.trim()
    : DEFAULT_CLOUDFLARE_IMAGE_MODEL;
  const input = buildCloudflareModelInput(model, params.prompt, params.aspectRatio);

  // 1) Cloudflare Worker AI Binding
  const aiBinding = await getCloudflareAiBinding();
  if (aiBinding) {
    try {
      const raw = await aiBinding.run(model, input);
      const extracted = await extractCloudflareOutputBytes(raw);
      if (extracted && extracted.bytes.byteLength > 0) {
        return {
          ok: true,
          bytes: extracted.bytes,
          mimeType: extracted.mimeType,
          usedModel: model,
        };
      }
      console.warn(
        `[ai/image-gen] Cloudflare AI binding (${model}) geçerli görsel döndürmedi; REST fallback kontrol ediliyor.`
      );
    } catch (err) {
      const msg = getErrorMessage(err) || "Cloudflare AI binding hatası";
      console.warn(
        `[ai/image-gen] Cloudflare AI binding (${model}) başarısız: ${msg}`
      );
      // Binding hatasında REST kimlik bilgileri varsa aşağıda REST API denenecek
    }
  }

  // 2) Cloudflare Workers AI REST API Fallback
  const [accountId, apiToken] = await Promise.all([
    getEnv("CLOUDFLARE_ACCOUNT_ID"),
    getEnv("CLOUDFLARE_API_TOKEN"),
  ]);

  if (!accountId || !apiToken) {
    return {
      ok: false,
      error: aiBinding
        ? `Cloudflare Workers AI (${model}) görsel üretemedi ve REST yedek anahtarları tanımlı değil.`
        : "Cloudflare Workers AI `AI` binding'i aktif değil ve CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN tanımlı değil.",
    };
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    accountId
  )}/ai/run/${model}`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(params.timeoutMs),
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });

    const contentType = res.headers.get("content-type")?.toLowerCase() ?? "";

    if (!res.ok) {
      const errPayload = (await res.json().catch(() => ({}))) as CloudflareRestAiResponse;
      const errMsg =
        errPayload.errors?.[0]?.message ||
        `Cloudflare Workers AI REST hatası (${model}, HTTP ${res.status}).`;
      return { ok: false, error: errMsg };
    }

    // Doğrudan binary görsel dönen modeller (image/png, image/jpeg)
    if (contentType.startsWith("image/")) {
      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);
      if (bytes.byteLength === 0) {
        return { ok: false, error: `Cloudflare AI (${model}) boş görsel döndürdü.` };
      }
      return {
        ok: true,
        bytes,
        mimeType: detectMimeTypeFromBytes(bytes, contentType.split(";")[0].trim()),
        usedModel: model,
      };
    }

    // JSON `{ result: { image: "<base64>" } }` dönen modeller (flux-1-schnell)
    const payload = (await res.json().catch(() => ({}))) as CloudflareRestAiResponse;
    if (payload.success === false) {
      return {
        ok: false,
        error:
          payload.errors?.[0]?.message ||
          `Cloudflare AI (${model}) başarısız yanıt döndürdü.`,
      };
    }

    const extracted = await extractCloudflareOutputBytes(payload);
    if (extracted && extracted.bytes.byteLength > 0) {
      return {
        ok: true,
        bytes: extracted.bytes,
        mimeType: extracted.mimeType,
        usedModel: model,
      };
    }

    return {
      ok: false,
      error: `Cloudflare Workers AI (${model}) yanıtında görsel verisi bulunamadı.`,
    };
  } catch (err) {
    const sec = Math.round(params.timeoutMs / 1000);
    return {
      ok: false,
      error: isTimeoutError(err)
        ? `Cloudflare Workers AI (${model}) ${sec} sn zaman aşımına uğradı.`
        : getErrorMessage(err) || "Cloudflare Workers AI ağ hatası",
    };
  }
}

async function resolveImageUrlToBytes(
  rawUrl: string,
  timeoutMs: number
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const dataParsed = parseDataUrl(rawUrl);
  if (dataParsed) return dataParsed;

  if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
    const res = await fetch(rawUrl, {
      method: "GET",
      signal: AbortSignal.timeout(Math.min(15_000, timeoutMs)),
    });
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    const headerMime = res.headers.get("content-type")?.split(";")[0]?.trim() || "image/png";
    return {
      bytes,
      mimeType: detectMimeTypeFromBytes(bytes, headerMime),
    };
  }

  return null;
}

async function callOpenRouterImage(params: {
  apiKey: string;
  model: string;
  prompt: string;
  aspectRatio: ImageAspectRatio;
  timeoutMs: number;
  includeImageConfig?: boolean;
  modalities?: string[];
}): Promise<
  | { ok: true; bytes: Uint8Array; mimeType: string; usedModel: string }
  | { ok: false; error: string }
> {
  const includeImageConfig = params.includeImageConfig !== false;
  const modalities = params.modalities ?? ["image", "text"];
  const bodyObj: Record<string, unknown> = {
    model: params.model,
    modalities,
    messages: [{ role: "user", content: params.prompt }],
  };
  if (includeImageConfig) {
    bodyObj.image_config = { aspect_ratio: params.aspectRatio };
  }

  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(params.timeoutMs),
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://superzeka.club",
        "X-Title": "SuperZeka.club Ipek Visual Studio",
      },
      body: JSON.stringify(bodyObj),
    });

    const payload = (await res.json().catch(() => ({}))) as OpenRouterImageResponse;
    const errMsg =
      payload.error?.message ||
      `OpenRouter görsel hatası (${params.model}, HTTP ${res.status}).`;

    if (
      !res.ok &&
      res.status === 400 &&
      modalities.length > 1 &&
      errMsg.toLowerCase().includes("modalit")
    ) {
      return callOpenRouterImage({ ...params, modalities: ["image"] });
    }

    if (
      !res.ok &&
      res.status === 400 &&
      includeImageConfig &&
      errMsg.toLowerCase().includes("image_config")
    ) {
      return callOpenRouterImage({ ...params, includeImageConfig: false });
    }

    if (!res.ok || payload.error) {
      return { ok: false, error: errMsg };
    }

    const msg = payload.choices?.[0]?.message;
    const usedModel = payload.model || params.model;

    if (Array.isArray(msg?.images)) {
      for (const img of msg.images) {
        if (typeof img === "string" && img.trim()) {
          const resolved = await resolveImageUrlToBytes(img.trim(), params.timeoutMs);
          if (resolved) return { ok: true, ...resolved, usedModel };
          continue;
        }
        if (img && typeof img === "object") {
          const b64 = img.b64_json ?? img.data;
          if (typeof b64 === "string" && b64.trim()) {
            const asDataUrl = parseDataUrl(b64.trim());
            if (asDataUrl) return { ok: true, ...asDataUrl, usedModel };
            const bytes = decodeBase64ToBytes(b64);
            return {
              ok: true,
              bytes,
              mimeType: detectMimeTypeFromBytes(bytes, "image/png"),
              usedModel,
            };
          }
          const candidateUrl = img.image_url?.url ?? img.imageUrl?.url ?? img.url;
          if (typeof candidateUrl === "string" && candidateUrl.trim()) {
            const resolved = await resolveImageUrlToBytes(
              candidateUrl.trim(),
              params.timeoutMs
            );
            if (resolved) {
              return { ok: true, ...resolved, usedModel };
            }
          }
        }
      }
    }

    if (Array.isArray(msg?.content)) {
      for (const part of msg.content) {
        if (part.b64_json) {
          const bytes = decodeBase64ToBytes(part.b64_json);
          return {
            ok: true,
            bytes,
            mimeType: detectMimeTypeFromBytes(bytes, "image/png"),
            usedModel,
          };
        }
        const candidateUrl = part.image_url?.url ?? part.url;
        if (typeof candidateUrl === "string" && candidateUrl.trim()) {
          const resolved = await resolveImageUrlToBytes(candidateUrl.trim(), params.timeoutMs);
          if (resolved) {
            return { ok: true, ...resolved, usedModel };
          }
        }
      }
    }

    if (typeof msg?.content === "string") {
      const dataMatch = msg.content.match(
        /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+/
      );
      if (dataMatch?.[0]) {
        const parsed = parseDataUrl(dataMatch[0]);
        if (parsed) return { ok: true, ...parsed, usedModel };
      }
      const mdUrlMatch = msg.content.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/);
      if (mdUrlMatch?.[1]) {
        const resolved = await resolveImageUrlToBytes(mdUrlMatch[1], params.timeoutMs);
        if (resolved) return { ok: true, ...resolved, usedModel };
      }
    }

    return {
      ok: false,
      error: `OpenRouter (${params.model}) yanıtında görsel verisi bulunamadı.`,
    };
  } catch (err) {
    const sec = Math.round(params.timeoutMs / 1000);
    return {
      ok: false,
      error: isTimeoutError(err)
        ? `OpenRouter Image (${params.model}) ${sec} sn zaman aşımına uğradı.`
        : getErrorMessage(err) || "OpenRouter Image ağ hatası",
    };
  }
}

async function loadIpekConfig(): Promise<IpekConfig> {
  const fallback: IpekConfig = {
    id: "",
    slug: "ipek",
    name: "İpek",
    provider: "cloudflare",
    model_id: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
    fallback_model_id: null,
    system_prompt: "",
    is_active: true,
    rules: [],
  };

  const supabase = await getSupabaseAdminClient();
  if (!supabase) return fallback;

  try {
    const { data: row } = await supabase
      .from("agents")
      .select("*")
      .eq("slug", "ipek")
      .maybeSingle();

    if (!row || typeof row !== "object") return fallback;

    const rec = row as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id : "";
    const rawProvider = typeof rec.provider === "string" ? rec.provider.trim().toLowerCase() : "";
    const rawModelId =
      (typeof rec.primary_model === "string" && rec.primary_model.trim()) ||
      (typeof rec.model_id === "string" ? rec.model_id.trim() : "");

    // Admin API sözleşmesiyle birebir uyum: `gemini` (`google`), `openrouter` veya `cloudflare`.
    // DB'de `provider === "gemini"` kayıtlıysa asla sessizce `"cloudflare"` olarak ezilmez!
    let provider: ImageProvider;
    let model_id: string;
    if (rawProvider === "openrouter" && rawModelId.includes("/") && !isCloudflareModelId(rawModelId)) {
      provider = "openrouter";
      model_id = rawModelId || DEFAULT_OPENROUTER_IMAGE_MODEL;
    } else if (rawProvider === "cloudflare" && isCloudflareModelId(rawModelId)) {
      provider = "cloudflare";
      model_id = rawModelId || DEFAULT_CLOUDFLARE_IMAGE_MODEL;
    } else if (
      rawProvider === "gemini" ||
      rawProvider === "google" ||
      (!rawProvider && isLegacyGeminiModelId(rawModelId))
    ) {
      provider = "google";
      model_id =
        rawModelId && !isCloudflareModelId(rawModelId) && !rawModelId.includes("/")
          ? rawModelId
          : DEFAULT_GOOGLE_IMAGE_MODEL;
    } else if (rawProvider === "openrouter") {
      provider = "openrouter";
      model_id = DEFAULT_OPENROUTER_IMAGE_MODEL;
    } else if (rawProvider === "cloudflare") {
      provider = "cloudflare";
      model_id = DEFAULT_CLOUDFLARE_IMAGE_MODEL;
    } else {
      provider = "google";
      model_id = DEFAULT_GOOGLE_IMAGE_MODEL;
    }

    const rawFallback =
      (typeof rec.fallback_model === "string" && rec.fallback_model.trim()) ||
      (typeof rec.fallback_model_id === "string" ? rec.fallback_model_id.trim() : "");
    const fallback_model_id = rawFallback || DEFAULT_OPENROUTER_IMAGE_MODEL;

    const config: IpekConfig = {
      id,
      slug: typeof rec.slug === "string" ? rec.slug : "ipek",
      name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : "İpek",
      provider,
      model_id,
      fallback_model_id,
      system_prompt:
        typeof rec.system_prompt === "string" ? rec.system_prompt.trim() : "",
      is_active: rec.is_active !== false,
      rules: [],
    };

    if (id) {
      const { data: ruleRows } = await supabase
        .from("agent_rules")
        .select("*")
        .eq("agent_id", id)
        .eq("is_active", true)
        .order("created_at", { ascending: true });

      config.rules = ((ruleRows ?? []) as Record<string, unknown>[])
        .map((r) => {
          const txt = r.rule_text ?? r.content ?? r.rule;
          return typeof txt === "string" ? txt.trim() : "";
        })
        .filter(Boolean);
    }

    return config;
  } catch (err) {
    console.warn("[ai/image-gen] İpek ayarları okunamadı:", err);
    return fallback;
  }
}

/**
 * Görsel modellerinin hex renk kodlarını sahneye metin olarak basmasını önlemek için
 * herhangi bir `#XXXXXX` veya `#XXX` kodunu prompttan tamamen temizler.
 */
function stripHexCodesFromPrompt(prompt: string): string {
  return prompt
    .replace(/\(\s*#[0-9a-fA-F]{3,8}(?:\s*,\s*#[0-9a-fA-F]{3,8})*\s*\)/g, "")
    .replace(/#[0-9a-fA-F]{3,8}\b/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const LEGACY_DARK_COVER_RULE_PATTERN =
  /(?:obsidian|siyah\s*taş|siyah\s*küp|kırmızı\s*lazer|black\s*stone|black\s*cube|dark\s*cube|red\s*laser|neon|cyberpunk|karanlık\s*arka\s*plan|dark\s*black)/i;

function appendActiveIpekRules(basePrompt: string, rules: string[]): string {
  const cleanBase = stripHexCodesFromPrompt(basePrompt);
  if (rules.length === 0) return cleanBase;
  // Eski koyu siyah taş / siyah küp / kırmızı lazer / dark obsidian DB kurallarını sıcak İsviçre dergi estetiğini ezmemesi için ele
  const filteredRules = rules.filter((r) => !LEGACY_DARK_COVER_RULE_PATTERN.test(r));
  if (filteredRules.length === 0) return cleanBase;
  const compactRules = stripHexCodesFromPrompt(
    filteredRules.slice(0, 4).join("; ").slice(0, 260)
  );
  if (!compactRules) return cleanBase;
  return `${cleanBase} Additional editorial rules: ${compactRules}.`;
}

/**
 * İpek görsel üretim motoru:
 * - Varsayılan olarak ücretsiz Cloudflare Workers AI (`@cf/black-forest-labs/flux-1-schnell`)
 *   kullanır (`AI` binding -> yoksa REST API fallback).
 * - İpek OpenRouter görsel modeline ayarlıysa OpenRouter üzerinden üretir, hata alırsa
 *   Cloudflare Workers AI'ye düşer.
 * - Gemini Direct görsel çağrıları tamamen devre dışıdır.
 */
function isTransientImageError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("503") ||
    lower.includes("429") ||
    lower.includes("500") ||
    lower.includes("502") ||
    lower.includes("529") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("rate limit") ||
    lower.includes("resource exhausted") ||
    lower.includes("zaman aşımı") ||
    lower.includes("timeout") ||
    lower.includes("fetch failed") ||
    lower.includes("temporarily")
  );
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGoogleDirectImage(params: {
  apiKey: string;
  model: string;
  prompt: string;
  aspectRatio: ImageAspectRatio;
  timeoutMs: number;
}): Promise<
  | { ok: true; bytes: Uint8Array; mimeType: string; usedModel: string }
  | { ok: false; error: string }
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  const timeoutSec = Math.round(params.timeoutMs / 1000);
  const isImagen = params.model.toLowerCase().includes("imagen");

  try {
    if (isImagen) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        params.model
      )}:predict`;
      const res = await fetch(endpoint, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": params.apiKey,
        },
        body: JSON.stringify({
          instances: [{ prompt: params.prompt }],
          parameters: {
            sampleCount: 1,
            aspectRatio: params.aspectRatio,
            personGeneration: "allow_adult",
          },
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        predictions?: Array<{
          bytesBase64Encoded?: string;
          mimeType?: string;
        }>;
        error?: { message?: string };
      };

      if (!res.ok || payload.error) {
        return {
          ok: false,
          error:
            payload.error?.message || `Google Imagen API hatası (HTTP ${res.status})`,
        };
      }

      const first = payload.predictions?.[0];
      if (first?.bytesBase64Encoded && first.bytesBase64Encoded.length > 100) {
        const bytes = decodeBase64ToBytes(first.bytesBase64Encoded);
        return {
          ok: true,
          bytes,
          mimeType: detectMimeTypeFromBytes(bytes, first.mimeType || "image/png"),
          usedModel: params.model,
        };
      }

      return {
        ok: false,
        error: `Google Imagen API (${params.model}) yanıtında görsel verisi bulunamadı.`,
      };
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      params.model
    )}:generateContent`;

    const res = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": params.apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: params.prompt }],
          },
        ],
        generationConfig: {
          responseModalities: ["IMAGE", "TEXT"],
          imageConfig: {
            aspectRatio: params.aspectRatio,
          },
        },
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { mimeType?: string; data?: string };
            inline_data?: { mime_type?: string; data?: string };
          }>;
        };
      }>;
      error?: { message?: string };
    };

    if (!res.ok || payload.error) {
      return {
        ok: false,
        error:
          payload.error?.message || `Google görsel API hatası (HTTP ${res.status})`,
      };
    }

    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      const b64 = part.inlineData?.data ?? part.inline_data?.data;
      const mime = part.inlineData?.mimeType ?? part.inline_data?.mime_type;
      if (typeof b64 === "string" && b64.length > 100) {
        const bytes = decodeBase64ToBytes(b64);
        return {
          ok: true,
          bytes,
          mimeType: detectMimeTypeFromBytes(bytes, mime || "image/png"),
          usedModel: params.model,
        };
      }
    }

    return {
      ok: false,
      error: `Google görsel API (${params.model}) yanıtında görsel verisi bulunamadı.`,
    };
  } catch (err) {
    return {
      ok: false,
      error: isTimeoutError(err)
        ? `Google görsel API (${params.model}) ${timeoutSec} sn zaman aşımına uğradı.`
        : getErrorMessage(err) || "Google görsel API bağlantı hatası",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function generateImageWithIpek(params: {
  prompt: string;
  aspectRatio: ImageAspectRatio;
}): Promise<GeneratedImageResult> {
  const startedAt = Date.now();
  const ipek = await loadIpekConfig();

  if (!ipek.is_active) {
    throw new Error(`"${ipek.name}" görsel üretim ajanı şu anda pasif durumda.`);
  }

  const [
    openrouterKey,
    geminiKey,
    customGoogleImageModel,
    cfBinding,
    cfAccountId,
    cfApiToken,
  ] = await Promise.all([
    getEnv("OPENROUTER_API_KEY"),
    getEnv("GEMINI_API_KEY"),
    getEnv("AI_IMAGE_MODEL"),
    getCloudflareAiBinding(),
    getEnv("CLOUDFLARE_ACCOUNT_ID"),
    getEnv("CLOUDFLARE_API_TOKEN"),
  ]);

  const hasCloudflareAi = Boolean(cfBinding || (cfAccountId && cfApiToken));
  const fullPrompt = appendActiveIpekRules(params.prompt, ipek.rules);

  let lastError = "Görsel üretilemedi.";
  const triedCloudflare = new Set<string>();
  const triedOpenRouter = new Set<string>();
  const triedGoogle = new Set<string>();

  const runWithBackoff = async (
    label: string,
    fn: (timeoutMs: number) => Promise<
      | { ok: true; bytes: Uint8Array; mimeType: string; usedModel: string }
      | { ok: false; error: string }
    >,
    baseTimeoutMs: number
  ): Promise<
    | { ok: true; bytes: Uint8Array; mimeType: string; usedModel: string }
    | { ok: false; error: string }
  > => {
    let lastOutcome: { ok: false; error: string } = {
      ok: false,
      error: `${label} yanıt vermedi.`,
    };

    for (let attempt = 0; attempt <= IMAGE_BACKOFF_DELAYS_MS.length; attempt += 1) {
      const remaining = TOTAL_IMAGE_BUDGET_MS - (Date.now() - startedAt);
      if (remaining < 10_000) break;

      if (attempt > 0) {
        const delayMs = IMAGE_BACKOFF_DELAYS_MS[attempt - 1];
        if (remaining - delayMs < 10_000) break;
        console.warn(
          `[ai/image-gen] ${label} geçici hata (${lastOutcome.error}); ${Math.round(
            delayMs / 1000
          )} sn bekleyip tekrar deneniyor (${attempt}/${IMAGE_BACKOFF_DELAYS_MS.length})...`
        );
        await sleepMs(delayMs);
      }

      const timeoutMs = Math.min(
        baseTimeoutMs,
        Math.max(10_000, TOTAL_IMAGE_BUDGET_MS - (Date.now() - startedAt))
      );
      const outcome = await fn(timeoutMs);
      if (outcome.ok) return outcome;

      lastOutcome = outcome;
      if (!isTransientImageError(outcome.error)) {
        break;
      }
    }

    return lastOutcome;
  };

  const attemptModel = async (
    provider: ImageProvider,
    model: string,
    baseTimeoutMs: number
  ): Promise<GeneratedImageResult | null> => {
    const remaining = TOTAL_IMAGE_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < 10_000) return null;

    if (provider === "cloudflare") {
      if (!hasCloudflareAi) return null;
      const cfModel = isCloudflareModelId(model) ? model : DEFAULT_CLOUDFLARE_IMAGE_MODEL;
      if (triedCloudflare.has(cfModel)) return null;
      triedCloudflare.add(cfModel);

      const outcome = await runWithBackoff(
        `Cloudflare AI (${cfModel})`,
        (timeoutMs) =>
          callCloudflareWorkersAiImage({
            model: cfModel,
            prompt: fullPrompt,
            aspectRatio: params.aspectRatio,
            timeoutMs,
          }),
        baseTimeoutMs
      );

      if (outcome.ok) {
        console.log(`[ai/image-gen] İpek görsel üretti -> cloudflare/${outcome.usedModel}`);
        return {
          bytes: outcome.bytes,
          mimeType: outcome.mimeType,
          usedProvider: "cloudflare",
          usedModel: outcome.usedModel,
          agentName: ipek.name,
          appliedRulesCount: ipek.rules.length,
        };
      }
      lastError = outcome.error;
      console.warn(`[ai/image-gen] Cloudflare AI (${cfModel}) başarısız: ${outcome.error}`);
      return null;
    }

    if (provider === "google") {
      if (!geminiKey || !model || triedGoogle.has(model)) return null;
      triedGoogle.add(model);

      const outcome = await runWithBackoff(
        `Google Image (${model})`,
        (timeoutMs) =>
          callGoogleDirectImage({
            apiKey: geminiKey,
            model,
            prompt: fullPrompt,
            aspectRatio: params.aspectRatio,
            timeoutMs,
          }),
        baseTimeoutMs
      );

      if (outcome.ok) {
        console.log(`[ai/image-gen] İpek görsel üretti -> google/${outcome.usedModel}`);
        return {
          bytes: outcome.bytes,
          mimeType: outcome.mimeType,
          usedProvider: "google",
          usedModel: outcome.usedModel,
          agentName: ipek.name,
          appliedRulesCount: ipek.rules.length,
        };
      }
      lastError = outcome.error;
      console.warn(`[ai/image-gen] Google Image (${model}) başarısız: ${outcome.error}`);
      return null;
    }

    if (!openrouterKey || !model || triedOpenRouter.has(model)) return null;
    triedOpenRouter.add(model);

    const outcome = await runWithBackoff(
      `OpenRouter (${model})`,
      (timeoutMs) =>
        callOpenRouterImage({
          apiKey: openrouterKey,
          model,
          prompt: fullPrompt,
          aspectRatio: params.aspectRatio,
          timeoutMs,
        }),
      baseTimeoutMs
    );

    if (outcome.ok) {
      console.log(`[ai/image-gen] İpek görsel üretti -> openrouter/${outcome.usedModel}`);
      return {
        bytes: outcome.bytes,
        mimeType: outcome.mimeType,
        usedProvider: "openrouter",
        usedModel: outcome.usedModel,
        agentName: ipek.name,
        appliedRulesCount: ipek.rules.length,
      };
    }
    lastError = outcome.error;
    console.warn(`[ai/image-gen] OpenRouter (${model}) başarısız: ${outcome.error}`);
    return null;
  };

  // GitHub Actions (Cloudflare binding/token yok): Birincil = GEMINI_API_KEY (Google 16:9 görsel),
  // Yedek = OPENROUTER_API_KEY (google/gemini-2.5-flash-image -> flux.2-pro).
  // Cloudflare ortamında da Google/OpenRouter otomatik yedek olarak çalışır.
  const googlePrimary = customGoogleImageModel?.trim() || DEFAULT_GOOGLE_IMAGE_MODEL;

  if (!hasCloudflareAi) {
    // 1) Birincil: Google Direct (`GEMINI_API_KEY`) — gemini-2.5-flash-image -> imagen-3.0-generate-002
    if (geminiKey) {
      const g1 = await attemptModel("google", googlePrimary, PRIMARY_IMAGE_TIMEOUT_MS);
      if (g1) return g1;

      if (googlePrimary !== DEFAULT_GOOGLE_IMAGEN_FALLBACK) {
        const g2 = await attemptModel(
          "google",
          DEFAULT_GOOGLE_IMAGEN_FALLBACK,
          FALLBACK_IMAGE_TIMEOUT_MS
        );
        if (g2) return g2;
      }
    }

    // 2) Yedek: OpenRouter (`OPENROUTER_API_KEY`) — google/gemini-2.5-flash-image -> black-forest-labs/flux.2-pro
    if (openrouterKey) {
      const orPrimary =
        ipek.provider === "openrouter" && ipek.model_id
          ? ipek.model_id
          : DEFAULT_OPENROUTER_IMAGE_MODEL;
      const or1 = await attemptModel("openrouter", orPrimary, FALLBACK_IMAGE_TIMEOUT_MS);
      if (or1) return or1;

      const or2 = await attemptModel(
        "openrouter",
        DEFAULT_OPENROUTER_IMAGE_FALLBACK,
        FALLBACK_IMAGE_TIMEOUT_MS
      );
      if (or2) return or2;
    }

    throw new Error(lastError);
  }

  // Cloudflare ortamı: İpek'in seçili sağlayıcısı -> Google Direct -> OpenRouter
  const primaryHit = await attemptModel(
    ipek.provider,
    ipek.model_id,
    PRIMARY_IMAGE_TIMEOUT_MS
  );
  if (primaryHit) return primaryHit;

  if (ipek.fallback_model_id && ipek.fallback_model_id !== ipek.model_id) {
    const fbProvider: ImageProvider = isCloudflareModelId(ipek.fallback_model_id)
      ? "cloudflare"
      : ipek.fallback_model_id.includes("/")
        ? "openrouter"
        : "google";
    const fbHit = await attemptModel(
      fbProvider,
      ipek.fallback_model_id,
      FALLBACK_IMAGE_TIMEOUT_MS
    );
    if (fbHit) return fbHit;
  }

  if (geminiKey) {
    const g1 = await attemptModel("google", googlePrimary, FALLBACK_IMAGE_TIMEOUT_MS);
    if (g1) return g1;
    const g2 = await attemptModel(
      "google",
      DEFAULT_GOOGLE_IMAGEN_FALLBACK,
      FALLBACK_IMAGE_TIMEOUT_MS
    );
    if (g2) return g2;
  }

  if (openrouterKey) {
    const or1 = await attemptModel(
      "openrouter",
      DEFAULT_OPENROUTER_IMAGE_MODEL,
      FALLBACK_IMAGE_TIMEOUT_MS
    );
    if (or1) return or1;
    const or2 = await attemptModel(
      "openrouter",
      DEFAULT_OPENROUTER_IMAGE_FALLBACK,
      FALLBACK_IMAGE_TIMEOUT_MS
    );
    if (or2) return or2;
  }

  throw new Error(lastError);
}

/**
 * Görseli Supabase Storage public bucket'ına yükler ve public URL döner.
 * Bucket yoksa otomatik oluşturmayı dener.
 */
export async function uploadImageToSupabaseStorage(
  supabase: SupabaseClient,
  params: {
    path: string;
    bytes: Uint8Array;
    mimeType: string;
  }
): Promise<{ publicUrl: string; bucket: string; path: string }> {
  const bucket =
    (await getEnv("SUPABASE_STORAGE_BUCKET"))?.trim() || DEFAULT_STORAGE_BUCKET;

  const tryUpload = () =>
    supabase.storage.from(bucket).upload(params.path, params.bytes, {
      contentType: params.mimeType,
      cacheControl: "31536000",
      upsert: true,
    });

  let { error } = await tryUpload();

  if (error) {
    const msgLower = error.message.toLowerCase();
    if (msgLower.includes("not found") || msgLower.includes("bucket")) {
      const createRes = await supabase.storage.createBucket(bucket, {
        public: true,
        fileSizeLimit: 10 * 1024 * 1024,
        allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
      });
      if (
        !createRes.error ||
        createRes.error.message.toLowerCase().includes("already exists")
      ) {
        const retry = await tryUpload();
        error = retry.error;
      }
    }
  }

  if (error) {
    throw new Error(
      `Supabase Storage (${bucket}/${params.path}) yükleme hatası: ${error.message}`
    );
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(params.path);
  if (!data?.publicUrl) {
    throw new Error(`Supabase Storage public URL üretilemedi (${bucket}/${params.path}).`);
  }

  return {
    publicUrl: data.publicUrl,
    bucket,
    path: params.path,
  };
}

/**
 * Birincil kaynaktan (Tier 1 laboratuvar veya resmi proje ana sayfası) gelen yüksek kaliteli
 * resmi lansman/grafik görselini indirir, boyut/MIME doğrulaması yapar ve Supabase Storage'a aynalar.
 * Erişim/boyut/format sorununda null döner (İpek zarifçe kendi sıcak 16:9 kapağını üretir).
 */
export async function mirrorOfficialImageToSupabaseStorage(
  supabase: SupabaseClient,
  params: {
    imageUrl: string;
    slug: string;
    timeoutMs?: number;
  }
): Promise<{ publicUrl: string; bucket: string; path: string; mimeType: string; bytesLength: number } | null> {
  const rawUrl = params.imageUrl.trim();
  if (!/^https?:\/\//i.test(rawUrl)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 20_000);

  try {
    const res = await fetch(rawUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; SuperZekaClubMedia/2.1; +https://superzeka.club)",
        Accept: "image/webp,image/png,image/jpeg,image/*;q=0.8",
      },
    });

    if (!res.ok) return null;

    const headerMime = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (
      headerMime &&
      !headerMime.startsWith("image/") &&
      headerMime !== "application/octet-stream"
    ) {
      return null;
    }
    if (headerMime.includes("svg") || headerMime.includes("gif") || headerMime.includes("icon")) {
      return null;
    }

    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    // Çok küçük ikon/thumbnail'leri (<18 KB) veya 10 MB üstünü reddet
    if (bytes.byteLength < 18_000 || bytes.byteLength > 10 * 1024 * 1024) {
      return null;
    }

    const detectedMime = detectMimeTypeFromBytes(bytes, headerMime || "image/jpeg");
    if (
      detectedMime !== "image/jpeg" &&
      detectedMime !== "image/png" &&
      detectedMime !== "image/webp"
    ) {
      return null;
    }

    const ext = extensionForMimeType(detectedMime);
    const storagePath = `covers/official-${params.slug}-${Date.now()}.${ext}`;
    const uploaded = await uploadImageToSupabaseStorage(supabase, {
      path: storagePath,
      bytes,
      mimeType: detectedMime,
    });

    return {
      publicUrl: uploaded.publicUrl,
      bucket: uploaded.bucket,
      path: uploaded.path,
      mimeType: detectedMime,
      bytesLength: bytes.byteLength,
    };
  } catch (err) {
    console.warn(
      `[ai/image-gen] Resmi birincil görsel aynalanamadı (${rawUrl}):`,
      err instanceof Error ? err.message : err
    );
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// İPEK SICAK İSVİÇRE DERGİ KAPAĞI STİLİ (16:9 KAPAK & 1:1 AVATAR)
// Palet: Sıcak Doğal Gün Işığı, Keten Krem, Traverten Taş, Pişmiş Toprak (Terakota),
// Yanık Turuncu Vurgular & Antrasit İnce Gölgeler.
// KESİN KURAL: Karanlık siyah/neon/lazer yasak; sıfır harf/yazı/sayı/hex kodu.
// ---------------------------------------------------------------------------

const DESK_VISUAL_MOTIFS: Record<BeatKey, string> = {
  models_code:
    "Swiss architectural editorial 3D still life inspired directly by the story concept: sunlit travertine stone arches, fluted linen-cream porcelain columns, warm brushed brass and translucent amber glass prisms casting crisp fine anthracite shadows",
  media_prod:
    "warm Swiss editorial magazine still life inspired directly by the story concept: sculpted linen-cream plaster cinema forms, sunlit warm amber optical glass lenses, folded archival cotton paper and terracotta geometric studio pieces",
  science_edu:
    "museum-grade warm daylight editorial still life inspired directly by the story concept: handcrafted travertine ceramic laboratory vessels, sunlit warm amber glass spheres, delicate brass astronomical rings and warm linen paper layers",
  economy_eco:
    "sunlit Swiss architectural editorial artwork inspired directly by the story concept: stepped travertine stone pavilions, warm limestone terraces, terracotta and burnt orange sculptural planes casting crisp thin anthracite shadows",
  hardware_robotics:
    "tactile sunlit industrial editorial still life inspired directly by the story concept: warm sandblasted champagne aluminum fins, sculpted travertine ceramic joints, precision brushed brass gears and terracotta copper curved shells in bright daylight",
  policy_society:
    "refined sunlit Swiss architectural editorial composition inspired directly by the story concept: balanced travertine stone colonnades, cantilevered limestone civic plazas, folded linen-cream paper planes and burnt orange architectural accents",
};

export function buildArticleCoverPrompt(params: {
  title: string;
  summary: string;
  beat?: string;
  deskLabel?: string;
}): string {
  const beatInfo = getBeatDescriptor(params.beat);
  const motif = beatInfo
    ? DESK_VISUAL_MOTIFS[beatInfo.key]
    : DESK_VISUAL_MOTIFS.models_code;

  const cleanTitle = stripHexCodesFromPrompt(
    params.title.replace(/\s+/g, " ").trim().slice(0, 140)
  );
  const cleanSummary = stripHexCodesFromPrompt(
    params.summary.replace(/\s+/g, " ").trim().slice(0, 220)
  );

  return [
    "High-craft warm Swiss architectural and editorial magazine cover artwork, wide 16:9 horizontal composition.",
    `Unique conceptual visual metaphor representing this story: "${cleanTitle}". Context: ${cleanSummary}.`,
    `Tactile materials and sculptural forms: ${motif}.`,
    "Color palette: sunlit linen cream, warm travertine stone textures, terracotta and restrained burnt orange accents, balanced with crisp fine anthracite shadows.",
    "Lighting and atmosphere: bright warm natural daylight streaming across architectural surfaces, museum-grade print editorial elegance, generous clean breathing space, tactile ceramic, stone and linen paper depth.",
    "STRICT RULES: Bright sunlit warm editorial scene only (never gloomy, never nocturnal, never sci-fi). ABSOLUTELY ZERO TEXT, ZERO LETTERS, ZERO WORDS, ZERO NUMBERS, ZERO HEX CODES, ZERO BRAND NAMES, ZERO LOGOS, ZERO LABELS, ZERO WATERMARKS anywhere on any surface.",
  ].join(" ");
}

// ---------------------------------------------------------------------------
// TEK STÜDYO, TEK IŞIK, TEK ÇERÇEVE — 12 AJAN EDİTORYAL PORTRE STANDARDI
// Tüm 12 ajan aynı gün, aynı stüdyoda, aynı 85mm lens, aynı 45° sol ışık ve
// aynı mat sıcak traverten-krem fon önünde çekilmiş tutarlı bir seri olarak üretilir.
// ---------------------------------------------------------------------------

const SOLO_PORTRAIT_LOCK =
  "EXACTLY ONE single person centered in frame, solo portrait, never multiple faces, never clones, never collage, never split screen.";

const LOCKED_STUDIO_AVATAR_STANDARD = [
  "Square 1:1 Swiss editorial magazine studio portrait photograph, part of a single unified 12-person masthead series shot on the exact same day in the exact same studio.",
  `SOLO SUBJECT LOCK: ${SOLO_PORTRAIT_LOCK}`,
  "LOCKED FRAMING & COMPOSITION: Identical straight-on eye-level head-and-shoulders framing; one single face and eyes centered horizontally on the upper-third line, head occupying the upper third, shoulders cleanly squared and centered in the lower third, with identical generous headroom and balanced left-right margin.",
  "LOCKED STUDIO BACKDROP: Identical seamless solid matte warm travertine-cream studio paper background, completely plain, smooth and uncluttered with subtle natural studio light falloff.",
  "LOCKED CAMERA & LIGHTING: Photographed on an 85mm medium-format editorial portrait lens at f/4 with crisp natural focus on the eyes; single soft diffused studio key light positioned at 45 degrees to camera-left creating gentle sculptural cheek-and-jaw modeling and soft shadow falloff to camera-right, balanced by subtle warm studio fill light; realistic natural skin texture and consistent understated editorial color grading.",
  "LOCKED WARDROBE RULE: Strictly monochrome minimalist dark anthracite charcoal or matte black structured studio attire only — solid fabric, clean neckline, zero patterns, zero bright shirts, zero lapel pins, zero badges, zero visible logos or accessories.",
  "STRICT PROHIBITIONS: Real editorial studio photography ONLY (never cartoon, never anime, never 3D render, never CGI, never painterly illustration, never neon, never sci-fi). ABSOLUTELY ZERO TEXT, ZERO LETTERS, ZERO WORDS, ZERO NUMBERS, ZERO BADGES, ZERO LAPEL PINS, ZERO EMBLEMS, ZERO LOGOS, ZERO BORDERS, ZERO FRAMES, ZERO WATERMARKS anywhere in the image.",
].join(" ");

const AGENT_PORTRAIT_BRIEFS: Record<string, string> = {
  kaan: "GENDER LOCK: Turkish male (man). Editor-in-chief in his late 30s, neat short salt-and-pepper dark hair, minimalist thin dark rectangular glasses, clean-shaven strong jaw, calm authoritative editorial composure, wearing a monochrome matte black mock-neck sweater under a tailored dark anthracite jacket",
  kerem: "GENDER LOCK: Turkish male (man). Investigative research chief in his early 30s, focused deep-set hazel eyes, neatly trimmed short full beard, wavy dark brown hair, calm methodical documentary presence, wearing a monochrome dark anthracite structured overshirt over a matte black crew-neck tee",
  arda: "GENDER LOCK: Turkish male (man). Investigative fact-checker in his mid 30s, crisp short dark buzzed-sides hair, no glasses, clean light stubble, sharp analytical composed gaze, wearing a monochrome matte dark anthracite minimalist collared overshirt",
  defne: "GENDER LOCK: Turkish female (woman). AI and software journalist in her late 20s, sleek straight shoulder-length dark hair tucked cleanly behind ears, sharp dark eyes, poised intelligent expression, wearing a monochrome minimalist matte black mock-neck knit",
  mert: "GENDER LOCK: Turkish male (man). Creative media reporter in his late 20s, medium-short textured dark hair with slight natural wave, clean-shaven warm creative confidence, wearing a monochrome matte dark anthracite structured minimalist jacket over matte black knit",
  selin: "GENDER LOCK: Turkish female (woman). Science and research correspondent in her early 30s, chestnut-dark wavy hair pulled back into a neat low bun, thin gold-rimmed minimalist round glasses, warm intellectual composure, wearing a monochrome tailored matte dark anthracite blazer over a matte black top",
  tarik: "GENDER LOCK: Turkish male (man). Tech economy analyst in his mid 30s, clean side-parted dark hair, clean-shaven refined angular face, sharp journalistic focus, wearing a monochrome dark anthracite minimalist shirt and structured matte black coat",
  emre: "GENDER LOCK: Turkish male (man). Hardware and robotics correspondent in his early 30s, crisp architectural short dark hair, square jaw with very short neat beard, grounded engineering realism, wearing a monochrome matte black technical minimalist mock-neck jacket",
  zeynep: "GENDER LOCK: Turkish female (woman). AI policy and security correspondent in her mid 30s, sleek dark hair parted smoothly to the side, composed poised expression, calm civic authority, wearing a monochrome tailored matte black blazer over a dark anthracite top",
  ipek: "GENDER LOCK: Turkish female (woman). Visual art director in her late 20s, chic architectural chin-length dark bob haircut, expressive eyes, refined serene artistic presence, wearing a monochrome sculptural matte black high-neck minimalist studio top",
  ece: "GENDER LOCK: Turkish female (woman). Community and distribution editor in her mid 20s, natural soft dark brown shoulder-length hair, bright warm intelligent editorial expression, wearing a monochrome minimalist matte dark anthracite crewneck sweater",
  bora: "GENDER LOCK: Turkish male (man). Growth and analytics director in his late 20s, clean short tapered dark hair, clean-shaven energetic analytical expression, wearing a monochrome minimalist matte black fine-knit crewneck",
};

export function buildAgentAvatarPrompt(agent: {
  slug: string;
  name: string;
  role?: string;
  desk?: string;
  seasonTheme?: string;
}): string {
  const key = agent.slug
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");

  const brief =
    AGENT_PORTRAIT_BRIEFS[key] ??
    `Turkish modern editorial technology journalist (${agent.role || agent.desk || "editorial specialist"}), calm poised expression, wearing monochrome minimalist matte dark anthracite studio attire`;

  const cleanSeasonTheme = agent.seasonTheme
    ? stripHexCodesFromPrompt(agent.seasonTheme.replace(/\s+/g, " ").trim().slice(0, 240))
    : "";

  if (!cleanSeasonTheme) {
    return `${LOCKED_STUDIO_AVATAR_STANDARD} Subject: ${brief}. ${SOLO_PORTRAIT_LOCK}`;
  }

  return [
    LOCKED_STUDIO_AVATAR_STANDARD,
    `SEASONAL STUDIO THEME DIRECTION (apply uniformly across all 12 portraits in this single studio session while keeping identical straight-on eye-level framing, 85mm lens, clean uncluttered backdrop, zero text, and zero badges): ${cleanSeasonTheme}.`,
    `Subject: ${brief}.`,
    SOLO_PORTRAIT_LOCK,
  ].join(" ");
}
