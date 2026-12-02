import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { fetchLiveGeminiImageModels } from "@/lib/gemini-models";
import { getEnv } from "@/lib/env";
import { getBeatDescriptor, type BeatKey } from "@/lib/editorial-desks";
import type { AiProvider } from "@/lib/ai/router";

export const DEFAULT_STORAGE_BUCKET = "article-covers";
export const DEFAULT_OPENROUTER_IMAGE_MODEL = "google/gemini-2.5-flash-image-preview";
export const OPENROUTER_IMAGE_FALLBACK_MODELS = [
  "google/gemini-2.5-flash-image-preview",
  "google/gemini-2.5-flash-image",
  "black-forest-labs/flux.2-pro",
  "openai/gpt-image-1",
] as const;

const PRIMARY_IMAGE_TIMEOUT_MS = 35_000;
const FALLBACK_IMAGE_TIMEOUT_MS = 35_000;
const TOTAL_IMAGE_BUDGET_MS = 80_000;

export type ImageAspectRatio = "16:9" | "1:1";

export interface GeneratedImageResult {
  bytes: Uint8Array;
  mimeType: string;
  usedProvider: AiProvider;
  usedModel: string;
  agentName: string;
  appliedRulesCount: number;
}

interface IpekConfig {
  id: string;
  slug: string;
  name: string;
  provider: AiProvider;
  model_id: string;
  fallback_model_id: string | null;
  system_prompt: string;
  is_active: boolean;
  rules: string[];
}

interface GeminiImagePart {
  text?: string;
  inlineData?: { mimeType?: string; data?: string };
  inline_data?: { mime_type?: string; data?: string };
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiImagePart[];
    };
  }>;
  error?: {
    code?: number;
    message?: string;
  };
}

interface GeminiImagenPredictResponse {
  predictions?: Array<{
    bytesBase64Encoded?: string;
    mimeType?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
  };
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

function isQuotaOrRateLimitError(httpStatus: number | undefined, message: string): boolean {
  if (httpStatus === 429) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes("resource_exhausted") ||
    lower.includes("resource exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("billing") ||
    lower.includes("limit: 0")
  );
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

function parseDataUrl(dataUrl: string): { bytes: Uint8Array; mimeType: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase(),
    bytes: decodeBase64ToBytes(match[2]),
  };
}

export function extensionForMimeType(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  if (lower.includes("webp")) return "webp";
  return "png";
}

async function loadIpekConfig(): Promise<IpekConfig> {
  const fallback: IpekConfig = {
    id: "",
    slug: "ipek",
    name: "İpek",
    provider: "openrouter",
    model_id: DEFAULT_OPENROUTER_IMAGE_MODEL,
    fallback_model_id: "black-forest-labs/flux.2-pro",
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
    const config: IpekConfig = {
      id,
      slug: typeof rec.slug === "string" ? rec.slug : "ipek",
      name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : "İpek",
      provider: rec.provider === "openrouter" ? "openrouter" : "gemini",
      model_id: typeof rec.model_id === "string" ? rec.model_id.trim() : "",
      fallback_model_id:
        typeof rec.fallback_model_id === "string" && rec.fallback_model_id.trim()
          ? rec.fallback_model_id.trim()
          : null,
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

async function callGeminiImagenPredict(params: {
  apiKey: string;
  model: string;
  prompt: string;
  aspectRatio: ImageAspectRatio;
  timeoutMs: number;
}): Promise<
  | { ok: true; bytes: Uint8Array; mimeType: string; usedModel: string }
  | { ok: false; error: string; isQuota?: boolean }
> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:predict`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(params.timeoutMs),
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": params.apiKey,
      },
      body: JSON.stringify({
        instances: [{ prompt: params.prompt }],
        parameters: {
          sampleCount: 1,
          aspectRatio: params.aspectRatio,
          outputMimeType: "image/jpeg",
        },
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as GeminiImagenPredictResponse;
    if (!res.ok || payload.error) {
      const errMsg =
        payload.error?.message ||
        `Imagen (${params.model}) hatası (HTTP ${res.status}).`;
      return {
        ok: false,
        error: errMsg,
        isQuota: isQuotaOrRateLimitError(res.status, errMsg),
      };
    }

    const first = payload.predictions?.[0];
    if (!first?.bytesBase64Encoded) {
      return {
        ok: false,
        error: `Imagen (${params.model}) görsel verisi döndürmedi.`,
      };
    }

    return {
      ok: true,
      bytes: decodeBase64ToBytes(first.bytesBase64Encoded),
      mimeType: first.mimeType || "image/jpeg",
      usedModel: params.model,
    };
  } catch (err) {
    const sec = Math.round(params.timeoutMs / 1000);
    return {
      ok: false,
      error: isTimeoutError(err)
        ? `Imagen (${params.model}) ${sec} sn zaman aşımına uğradı.`
        : getErrorMessage(err) || "Imagen ağ hatası",
    };
  }
}

async function callGeminiNativeImage(params: {
  apiKey: string;
  model: string;
  prompt: string;
  aspectRatio: ImageAspectRatio;
  timeoutMs: number;
  includeImageConfig?: boolean;
}): Promise<
  | { ok: true; bytes: Uint8Array; mimeType: string; usedModel: string }
  | { ok: false; error: string; isQuota?: boolean }
> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent`;

  const includeImageConfig = params.includeImageConfig !== false;
  const generationConfig: Record<string, unknown> = {
    responseModalities: ["TEXT", "IMAGE"],
  };
  if (includeImageConfig) {
    generationConfig.imageConfig = {
      aspectRatio: params.aspectRatio,
    };
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(params.timeoutMs),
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
        generationConfig,
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as GeminiGenerateContentResponse;
    const errMsg =
      payload.error?.message ||
      `Gemini Image (${params.model}) hatası (HTTP ${res.status}).`;

    // Bazı eski Gemini image modelleri `imageConfig` alanını kabul etmez; parametresiz tekrar dene
    if (
      !res.ok &&
      res.status === 400 &&
      includeImageConfig &&
      errMsg.toLowerCase().includes("imageconfig")
    ) {
      return callGeminiNativeImage({ ...params, includeImageConfig: false });
    }

    if (!res.ok || payload.error) {
      return {
        ok: false,
        error: errMsg,
        isQuota: isQuotaOrRateLimitError(res.status, errMsg),
      };
    }

    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      const data = part.inlineData?.data ?? part.inline_data?.data;
      const mimeType =
        part.inlineData?.mimeType ?? part.inline_data?.mime_type ?? "image/png";
      if (typeof data === "string" && data.length > 0) {
        return {
          ok: true,
          bytes: decodeBase64ToBytes(data),
          mimeType,
          usedModel: params.model,
        };
      }
    }

    return {
      ok: false,
      error: `Gemini (${params.model}) yanıtında görsel verisi bulunamadı.`,
    };
  } catch (err) {
    const sec = Math.round(params.timeoutMs / 1000);
    return {
      ok: false,
      error: isTimeoutError(err)
        ? `Gemini Image (${params.model}) ${sec} sn zaman aşımına uğradı.`
        : getErrorMessage(err) || "Gemini Image ağ hatası",
    };
  }
}

async function callSingleGeminiImageModel(params: {
  apiKey: string;
  model: string;
  prompt: string;
  aspectRatio: ImageAspectRatio;
  timeoutMs: number;
}): Promise<
  | { ok: true; bytes: Uint8Array; mimeType: string; usedModel: string }
  | { ok: false; error: string; isQuota?: boolean }
> {
  if (params.model.toLowerCase().includes("imagen")) {
    return callGeminiImagenPredict(params);
  }
  return callGeminiNativeImage(params);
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
    const mimeType = res.headers.get("content-type")?.split(";")[0]?.trim() || "image/png";
    return {
      bytes: new Uint8Array(arrayBuf),
      mimeType,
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

    // Pure image-only modeller (örn. FLUX.2) "text" modalitesini reddederse ["image"] ile yeniden dene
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

    // 1) OpenRouter `choices[0].message.images` dizisi (data URL veya doğrudan görsel URL'si)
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
            return {
              ok: true,
              bytes: decodeBase64ToBytes(b64),
              mimeType: "image/png",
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

    // 2) `message.content` dizi formatı
    if (Array.isArray(msg?.content)) {
      for (const part of msg.content) {
        if (part.b64_json) {
          return {
            ok: true,
            bytes: decodeBase64ToBytes(part.b64_json),
            mimeType: "image/png",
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

    // 3) `message.content` string içinde data URL veya görsel bağlantısı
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
      const trimmed = msg.content.trim();
      if (/^https?:\/\/\S+$/i.test(trimmed)) {
        const resolved = await resolveImageUrlToBytes(trimmed, params.timeoutMs);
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

function formatIpekGuidance(config: IpekConfig): string {
  const sections: string[] = [];
  if (config.system_prompt) {
    sections.push(`Art Director Style Notes: ${config.system_prompt.slice(0, 600)}`);
  }
  if (config.rules.length > 0) {
    sections.push(
      `Editorial Visual Rules:\n${config.rules.map((r) => `- ${r}`).join("\n")}`
    );
  }
  return sections.join("\n");
}

/**
 * İpek ajanının Ajan Kadrosu'ndaki seçili görsel modeliyle görsel üretir.
 * Cloudflare Workers 100 sn sınırına takılmamak için sıkı timeout + fallback bütçesi uygular.
 */
export async function generateImageWithIpek(params: {
  prompt: string;
  aspectRatio: ImageAspectRatio;
}): Promise<GeneratedImageResult> {
  const startedAt = Date.now();
  const ipek = await loadIpekConfig();

  if (!ipek.is_active) {
    throw new Error(`"${ipek.name}" görsel üretim ajanı şu anda pasif durumda.`);
  }

  const [openrouterKey, geminiKey] = await Promise.all([
    getEnv("OPENROUTER_API_KEY"),
    getEnv("GEMINI_API_KEY"),
  ]);

  if (!openrouterKey && !geminiKey) {
    throw new Error(
      "Görsel üretimi için GEMINI_API_KEY veya OPENROUTER_API_KEY tanımlı olmalıdır."
    );
  }

  const guidance = formatIpekGuidance(ipek);
  const fullPrompt = guidance ? `${params.prompt}\n\n${guidance}` : params.prompt;

  let lastError = "Görsel üretilemedi.";
  let geminiHitQuota = false;
  const triedGemini = new Set<string>();
  const triedOpenRouter = new Set<string>();

  const attemptModel = async (
    provider: AiProvider,
    model: string,
    baseTimeoutMs: number
  ): Promise<GeneratedImageResult | null> => {
    const remaining = TOTAL_IMAGE_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < 8_000) return null;
    const timeoutMs = Math.min(baseTimeoutMs, remaining);

    if (provider === "openrouter") {
      if (!openrouterKey || !model || triedOpenRouter.has(model)) return null;
      triedOpenRouter.add(model);
      const outcome = await callOpenRouterImage({
        apiKey: openrouterKey,
        model,
        prompt: fullPrompt,
        aspectRatio: params.aspectRatio,
        timeoutMs,
      });
      if (outcome.ok) {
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
    }

    if (!geminiKey || !model || triedGemini.has(model)) return null;
    triedGemini.add(model);
    const outcome = await callSingleGeminiImageModel({
      apiKey: geminiKey,
      model,
      prompt: fullPrompt,
      aspectRatio: params.aspectRatio,
      timeoutMs,
    });
    if (outcome.ok) {
      return {
        bytes: outcome.bytes,
        mimeType: outcome.mimeType,
        usedProvider: "gemini",
        usedModel: outcome.usedModel,
        agentName: ipek.name,
        appliedRulesCount: ipek.rules.length,
      };
    }
    if (outcome.isQuota) {
      geminiHitQuota = true;
    }
    lastError = outcome.error;
    console.warn(`[ai/image-gen] Gemini (${model}) başarısız: ${outcome.error}`);
    return null;
  };

  // 1) İpek'in Ajan Kadrosu'ndaki birincil seçili modeli (OpenRouter veya Gemini Direct)
  const resolvedPrimaryModel =
    ipek.model_id || (openrouterKey ? DEFAULT_OPENROUTER_IMAGE_MODEL : "");

  if (resolvedPrimaryModel) {
    const primaryProvider: AiProvider =
      ipek.provider === "openrouter" || resolvedPrimaryModel.includes("/")
        ? "openrouter"
        : "gemini";
    const primaryHit = await attemptModel(
      primaryProvider,
      resolvedPrimaryModel,
      PRIMARY_IMAGE_TIMEOUT_MS
    );
    if (primaryHit) return primaryHit;
  }

  // 2) Gemini Direct kota (429 / RESOURCE_EXHAUSTED) hatası aldıysa anında OpenRouter'a düş
  if (geminiHitQuota && openrouterKey) {
    console.warn(
      "[ai/image-gen] Gemini Direct kota/429 hatası verdi; otomatik olarak OpenRouter görsel modeline geçiliyor."
    );
    const openrouterCandidates = Array.from(
      new Set([
        ...(ipek.fallback_model_id && ipek.fallback_model_id.includes("/")
          ? [ipek.fallback_model_id]
          : []),
        ...OPENROUTER_IMAGE_FALLBACK_MODELS,
      ])
    ).filter((id) => !triedOpenRouter.has(id));

    for (const candidate of openrouterCandidates.slice(0, 2)) {
      const hit = await attemptModel("openrouter", candidate, FALLBACK_IMAGE_TIMEOUT_MS);
      if (hit) return hit;
    }
  }

  // 3) İpek'in tanımlı yedek modeli (fallback_model_id)
  if (ipek.fallback_model_id && ipek.fallback_model_id !== resolvedPrimaryModel) {
    const fallbackProvider: AiProvider = ipek.fallback_model_id.includes("/")
      ? "openrouter"
      : "gemini";
    if (!(fallbackProvider === "gemini" && geminiHitQuota)) {
      const fallbackHit = await attemptModel(
        fallbackProvider,
        ipek.fallback_model_id,
        FALLBACK_IMAGE_TIMEOUT_MS
      );
      if (fallbackHit) return fallbackHit;
    }
  }

  // 4) OpenRouter varsayılan görsel yedek zinciri (OPENROUTER_API_KEY tanımlıysa)
  if (openrouterKey && Date.now() - startedAt < TOTAL_IMAGE_BUDGET_MS - 10_000) {
    const orCandidates = OPENROUTER_IMAGE_FALLBACK_MODELS.filter(
      (id) => !triedOpenRouter.has(id)
    );
    for (const candidate of orCandidates.slice(0, 2)) {
      const hit = await attemptModel("openrouter", candidate, FALLBACK_IMAGE_TIMEOUT_MS);
      if (hit) return hit;
    }
  }

  // 5) Son çare: Gemini Direct canlı görsel modelleri (kota hatası alınmadıysa)
  if (
    geminiKey &&
    !geminiHitQuota &&
    Date.now() - startedAt < TOTAL_IMAGE_BUDGET_MS - 10_000
  ) {
    const { models: liveImageModels } = await fetchLiveGeminiImageModels(geminiKey);
    const fallbackCandidates = Array.from(
      new Set([
        ...liveImageModels.map((m) => m.id),
        "gemini-2.5-flash-image",
        "imagen-4.0-fast-generate-001",
        "imagen-3.0-generate-002",
      ])
    ).filter((id) => !triedGemini.has(id));

    for (const candidate of fallbackCandidates.slice(0, 2)) {
      const hit = await attemptModel("gemini", candidate, FALLBACK_IMAGE_TIMEOUT_MS);
      if (hit) return hit;
      if (geminiHitQuota) break;
    }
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
      if (!createRes.error || createRes.error.message.toLowerCase().includes("already exists")) {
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

// ---------------------------------------------------------------------------
// EDİTORYAL PROMPT ŞABLONLARI (KAPAK GÖRSELİ & EKİP AVATARLARI)
// ---------------------------------------------------------------------------

const DESK_VISUAL_MOTIFS: Record<BeatKey, string> = {
  models_code:
    "precision architectural glass prisms, dark brushed anodized aluminum geometry, subtle luminous optical fiber threads representing neural reasoning and code structure",
  media_prod:
    "cinematic volumetric light beam passing through sculptural dark studio lenses and translucent matte acrylic forms representing generative media and creative studio craft",
  science_edu:
    "sculptural scientific glass spheres, fine brass-and-obsidian optical instruments, crisp geometric light refraction representing scientific discovery and deep learning",
  economy_eco:
    "monolithic matte charcoal architectural blocks, warm sculptural copper-orange light lines on minimalist obsidian surfaces representing modern AI infrastructure and tech economy",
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

  const cleanTitle = params.title.replace(/\s+/g, " ").trim().slice(0, 180);
  const cleanSummary = params.summary.replace(/\s+/g, " ").trim().slice(0, 320);

  return [
    "Create a widescreen 16:9 minimalist Swiss-editorial technology magazine cover photograph / 3D architectural studio artwork for SuperZeka.club.",
    `Editorial subject to translate into a subtle, concrete visual metaphor (do NOT render any text): "${cleanTitle}". Context: "${cleanSummary}".`,
    `Visual language: ${motif}.`,
    "Aesthetic direction: deep obsidian and matte charcoal studio environment (#09090C), tactile frosted glass, brushed dark titanium, clean architectural shadows, and a restrained warm vermilion-orange (#FF4500) rim-light accent. Museum-grade industrial design photography, ultra-clean composition, shallow depth of field, high editorial restraint, zero cyberpunk clichés, zero neon clutter.",
    "STRICT NEGATIVE CONSTRAINTS: ABSOLUTELY NO TEXT, NO LETTERS, NO WORDS, NO NUMBERS, NO TYPOGRAPHY, NO LOGOS, NO WATERMARKS, NO UI SCREENSHOTS, NO LABELS, NO SIGNATURES anywhere in the image.",
  ].join("\n");
}

const AGENT_PORTRAIT_BRIEFS: Record<string, string> = {
  kaan: "confident Turkish male editor-in-chief in his late 30s, sharp minimalist dark charcoal turtleneck and tailored blazer, thoughtful editorial composure, clean glasses",
  arda: "focused Turkish male fact-checker and investigative analyst in his early 30s, neat short dark hair, crisp dark slate overshirt, calm analytical expression",
  defne: "sharp Turkish female AI & software engineering journalist in her late 20s, dark minimalist knitwear, poised intelligent gaze, modern understated elegance",
  mert: "creative Turkish male generative media & visual tech reporter in his late 20s, contemporary matte black structured jacket, subtle creative confidence",
  selin: "composed Turkish female science & research correspondent in her early 30s, refined dark monochrome blazer, warm intellectual presence",
  tarik: "seasoned Turkish male tech economy & AI ecosystem analyst in his mid 30s, clean dark collared shirt and minimalist jacket, sharp journalistic focus",
  ipek: "artistic Turkish female visual art director in her late 20s, sleek minimalist dark studio attire, subtle avant-garde sculptural silhouette, refined creative aura",
  ece: "bright Turkish female community & club editor in her mid 20s, approachable modern dark knit sweater, friendly sharp editorial expression",
  bora: "clever Turkish male social media & real-time pulse editor in his mid 20s, clean minimalist dark crewneck, alert energetic editorial gaze",
};

export function buildAgentAvatarPrompt(agent: {
  slug: string;
  name: string;
  role?: string;
  desk?: string;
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
    `modern Turkish editorial technology journalist (${agent.role || agent.desk || "AI editorial specialist"}), wearing sleek dark minimalist studio attire, composed intelligent expression`;

  return [
    "Create a square 1:1 modern editorial studio portrait avatar for a flagship technology publication team (SuperZeka.club).",
    `Subject: ${brief}.`,
    "Unified series style: refined semi-stylized contemporary editorial portrait illustration with crisp painterly realism (Monocle / Wired / New Yorker digital magazine portrait aesthetic), centered head-and-shoulders framing ideal for circular avatar cropping, clean matte deep charcoal-obsidian studio backdrop (#101116), soft sculptural key lighting with a subtle warm vermilion-orange (#FF4500) rim light along one shoulder/cheek edge.",
    "STRICT NEGATIVE CONSTRAINTS: ABSOLUTELY NO TEXT, NO LETTERS, NO WORDS, NO NUMBERS, NO BADGES, NO LOGOS, NO WATERMARKS, NO BORDERS anywhere in the image.",
  ].join("\n");
}
