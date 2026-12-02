export interface LiveGeminiModel {
  id: string;
  displayName: string;
}

export const DEFAULT_GEMINI_PRIMARY_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.5-flash";

interface RawGeminiModel {
  name?: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
}

interface GeminiModelsApiResponse {
  models?: RawGeminiModel[];
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

const MODELS_CACHE_TTL_MS = 60_000;
let cachedModels: { apiKey: string; fetchedAt: number; models: LiveGeminiModel[] } | null =
  null;
let cachedImageModels: {
  apiKey: string;
  fetchedAt: number;
  models: LiveGeminiModel[];
} | null = null;

const NON_TEXT_SPECIALIST_REGEX =
  /(tts|audio|image|imagen|veo|live|robotics|computer-use|embedding|aqa|bisociative)/i;

const UNSTABLE_OR_PREVIEW_REGEX =
  /(3\.8|-(preview|exp)\b)/i;

export function isDisallowedPreviewModel(id: string): boolean {
  const lower = id.trim().toLowerCase();
  if (lower === "gemini-3.5-flash-lite" || lower === "gemini-3.5-flash") {
    return false;
  }
  return UNSTABLE_OR_PREVIEW_REGEX.test(lower);
}

function parseModelRank(id: string): {
  major: number;
  minor: number;
  isGeneralText: number;
  tierWeight: number;
  isStable: number;
} {
  const lower = id.toLowerCase();
  const verMatch = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
  const major = verMatch ? Number(verMatch[1]) : 0;
  const minor = verMatch && verMatch[2] ? Number(verMatch[2]) : 0;

  const isGeneralText = NON_TEXT_SPECIALIST_REGEX.test(lower) ? 0 : 1;

  // Aynı sürümde: flash > pro > flash-lite > diğer
  let tierWeight = 1;
  if (lower.includes("flash") && !lower.includes("lite")) {
    tierWeight = 4;
  } else if (lower.includes("pro")) {
    tierWeight = 3;
  } else if (lower.includes("flash-lite") || lower.includes("lite")) {
    tierWeight = 2;
  }

  const isSnapshotOrExp = /-(exp|preview|001|002|latest|\d{2}-\d{2}|\d{4})/i.test(lower);
  const isStable = isSnapshotOrExp ? 0 : 1;

  return { major, minor, isGeneralText, tierWeight, isStable };
}

export function sortGeminiModelsNewestFirst(models: LiveGeminiModel[]): LiveGeminiModel[] {
  return [...models].sort((a, b) => {
    const ra = parseModelRank(a.id);
    const rb = parseModelRank(b.id);

    if (ra.isGeneralText !== rb.isGeneralText) return rb.isGeneralText - ra.isGeneralText;
    if (ra.isStable !== rb.isStable) return rb.isStable - ra.isStable;
    if (ra.major !== rb.major) return rb.major - ra.major;
    if (ra.minor !== rb.minor) return rb.minor - ra.minor;
    if (ra.tierWeight !== rb.tierWeight) return rb.tierWeight - ra.tierWeight;

    return a.id.localeCompare(b.id);
  });
}

export function pickDefaultFlashModel(models: LiveGeminiModel[]): string {
  const exactDefault = models.find(
    (m) => m.id.toLowerCase() === DEFAULT_GEMINI_PRIMARY_MODEL
  );
  if (exactDefault) return exactDefault.id;

  const stableModels = models.filter((m) => !isDisallowedPreviewModel(m.id));
  const standardFlash = stableModels.find(
    (m) =>
      m.id.toLowerCase().includes("flash") &&
      !m.id.toLowerCase().includes("lite") &&
      !NON_TEXT_SPECIALIST_REGEX.test(m.id)
  );
  if (standardFlash) return standardFlash.id;

  const anyFlash = stableModels.find(
    (m) =>
      m.id.toLowerCase().includes("flash") && !NON_TEXT_SPECIALIST_REGEX.test(m.id)
  );
  if (anyFlash) return anyFlash.id;

  return DEFAULT_GEMINI_PRIMARY_MODEL;
}

export async function fetchLiveGeminiModels(
  apiKey: string,
  options?: { forceRefresh?: boolean }
): Promise<{ models: LiveGeminiModel[]; error?: string; status?: number }> {
  const now = Date.now();
  if (
    !options?.forceRefresh &&
    cachedModels &&
    cachedModels.apiKey === apiKey &&
    now - cachedModels.fetchedAt < MODELS_CACHE_TTL_MS
  ) {
    return { models: cachedModels.models };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
    apiKey
  )}&pageSize=200`;

  try {
    const res = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(15_000),
    });

    const payload = (await res.json().catch(() => ({}))) as GeminiModelsApiResponse;

    if (!res.ok || payload.error) {
      return {
        models: [],
        error:
          payload.error?.message ||
          `Gemini modelleri alınamadı (HTTP ${res.status}).`,
        status: res.status,
      };
    }

    const filtered: LiveGeminiModel[] = (payload.models ?? [])
      .filter((m) => {
        const methods = m.supportedGenerationMethods ?? [];
        const rawName = (m.name ?? "").replace(/^models\//, "").trim();
        return (
          methods.includes("generateContent") &&
          rawName.toLowerCase().includes("gemini") &&
          !isDisallowedPreviewModel(rawName)
        );
      })
      .map((m) => {
        const id = (m.name ?? "").replace(/^models\//, "").trim();
        const displayName = (m.displayName ?? id).trim();
        return { id, displayName };
      })
      .filter((m) => m.id.length > 0);

    const uniqueMap = new Map<string, LiveGeminiModel>();
    for (const item of filtered) {
      if (!uniqueMap.has(item.id)) uniqueMap.set(item.id, item);
    }

    const sorted = sortGeminiModelsNewestFirst(Array.from(uniqueMap.values()));
    cachedModels = { apiKey, fetchedAt: now, models: sorted };
    return { models: sorted };
  } catch (err) {
    return {
      models: [],
      error:
        err instanceof Error
          ? err.message
          : "Gemini model listesine bağlanılırken ağ hatası oluştu.",
      status: 502,
    };
  }
}

/**
 * Sabit ve öngörülebilir 2 adımlı yedekleme zinciri döndürür:
 * [requestedModel || gemini-2.5-flash, gemini-2.5-flash-lite]
 * Preview veya deneysel modelleri asla zincire eklemez.
 */
export async function buildLiveFallbackChain(
  _apiKey: string,
  requestedModel?: string
): Promise<string[]> {
  const cleanedRequested =
    typeof requestedModel === "string" ? requestedModel.trim() : "";
  const primary = cleanedRequested || DEFAULT_GEMINI_PRIMARY_MODEL;
  const fallback =
    primary === DEFAULT_GEMINI_FALLBACK_MODEL
      ? DEFAULT_GEMINI_PRIMARY_MODEL
      : DEFAULT_GEMINI_FALLBACK_MODEL;

  return Array.from(new Set([primary, fallback]));
}

/**
 * Gemini API üzerindeki stabil görsel üretim modellerini listeler.
 */
export async function fetchLiveGeminiImageModels(
  apiKey: string,
  options?: { forceRefresh?: boolean }
): Promise<{ models: LiveGeminiModel[]; error?: string }> {
  const now = Date.now();
  if (
    !options?.forceRefresh &&
    cachedImageModels &&
    cachedImageModels.apiKey === apiKey &&
    now - cachedImageModels.fetchedAt < MODELS_CACHE_TTL_MS
  ) {
    return { models: cachedImageModels.models };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
    apiKey
  )}&pageSize=200`;

  try {
    const res = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(15_000),
    });

    const payload = (await res.json().catch(() => ({}))) as GeminiModelsApiResponse;
    if (!res.ok || payload.error) {
      return {
        models: [],
        error:
          payload.error?.message ||
          `Gemini görsel modelleri alınamadı (HTTP ${res.status}).`,
      };
    }

    const filtered: LiveGeminiModel[] = (payload.models ?? [])
      .filter((m) => {
        const methods = m.supportedGenerationMethods ?? [];
        const rawName = (m.name ?? "").replace(/^models\//, "").toLowerCase();
        if (isDisallowedPreviewModel(rawName)) return false;
        const isGeminiImage =
          rawName.includes("gemini") &&
          rawName.includes("image") &&
          methods.includes("generateContent");
        const isImagen =
          rawName.includes("imagen") &&
          (methods.includes("predict") || methods.includes("generateImages"));
        return isGeminiImage || isImagen;
      })
      .map((m) => {
        const id = (m.name ?? "").replace(/^models\//, "").trim();
        const displayName = (m.displayName ?? id).trim();
        return { id, displayName };
      })
      .filter((m) => m.id.length > 0);

    const uniqueMap = new Map<string, LiveGeminiModel>();
    for (const item of filtered) {
      if (!uniqueMap.has(item.id)) uniqueMap.set(item.id, item);
    }

    const sorted = Array.from(uniqueMap.values()).sort((a, b) => {
      const aGem = a.id.toLowerCase().includes("gemini") ? 1 : 0;
      const bGem = b.id.toLowerCase().includes("gemini") ? 1 : 0;
      if (aGem !== bGem) return bGem - aGem;
      return b.id.localeCompare(a.id);
    });

    cachedImageModels = { apiKey, fetchedAt: now, models: sorted };
    return { models: sorted };
  } catch (err) {
    return {
      models: [],
      error:
        err instanceof Error
          ? err.message
          : "Gemini görsel model listesine bağlanılırken hata oluştu.",
    };
  }
}
