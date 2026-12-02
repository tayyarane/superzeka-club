export interface LiveGeminiModel {
  id: string;
  displayName: string;
}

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

  // Metin/JSON üretimi için genel amaçlı modeller üstte, özelleşmiş ses/görsel varyantlar altta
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

  // Aynı sürüm ve sınıfta stabil/alias isimler tarihli preview/exp anlık görüntülerinden üstte
  const isSnapshotOrExp = /-(exp|preview|001|002|latest|\d{2}-\d{2}|\d{4})/i.test(lower);
  const isStable = isSnapshotOrExp ? 0 : 1;

  return { major, minor, isGeneralText, tierWeight, isStable };
}

export function sortGeminiModelsNewestFirst(models: LiveGeminiModel[]): LiveGeminiModel[] {
  return [...models].sort((a, b) => {
    const ra = parseModelRank(a.id);
    const rb = parseModelRank(b.id);

    if (ra.isGeneralText !== rb.isGeneralText) return rb.isGeneralText - ra.isGeneralText;
    if (ra.major !== rb.major) return rb.major - ra.major;
    if (ra.minor !== rb.minor) return rb.minor - ra.minor;
    if (ra.tierWeight !== rb.tierWeight) return rb.tierWeight - ra.tierWeight;
    if (ra.isStable !== rb.isStable) return rb.isStable - ra.isStable;

    return a.id.localeCompare(b.id);
  });
}

export function pickDefaultFlashModel(models: LiveGeminiModel[]): string | null {
  if (models.length === 0) return null;

  // 1) En güncel genel amaçlı flash (lite olmayan)
  const standardFlash = models.find(
    (m) =>
      m.id.toLowerCase().includes("flash") &&
      !m.id.toLowerCase().includes("lite") &&
      !NON_TEXT_SPECIALIST_REGEX.test(m.id)
  );
  if (standardFlash) return standardFlash.id;

  // 2) Herhangi bir genel amaçlı flash (flash-lite dahil)
  const anyFlash = models.find(
    (m) =>
      m.id.toLowerCase().includes("flash") && !NON_TEXT_SPECIALIST_REGEX.test(m.id)
  );
  if (anyFlash) return anyFlash.id;

  // 3) Listedeki ilk model
  return models[0].id;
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
      signal: AbortSignal.timeout(10_000),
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
        const rawName = (m.name ?? "").replace(/^models\//, "");
        return (
          methods.includes("generateContent") &&
          rawName.toLowerCase().includes("gemini")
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
 * Seçilen model + canlı `/v1beta/models` listesindeki aktif `flash` / `pro`
 * modellerinden tekilleştirilmiş yedekleme zinciri oluşturur.
 */
export async function buildLiveFallbackChain(
  apiKey: string,
  requestedModel?: string
): Promise<string[]> {
  const cleanedRequested =
    typeof requestedModel === "string" ? requestedModel.trim() : "";

  const { models } = await fetchLiveGeminiModels(apiKey);

  const activeFlashAndPro = models
    .filter((m) => {
      const lower = m.id.toLowerCase();
      return (
        !NON_TEXT_SPECIALIST_REGEX.test(lower) &&
        (lower.includes("flash") || lower.includes("pro"))
      );
    })
    .map((m) => m.id);

  const combined = cleanedRequested
    ? [cleanedRequested, ...activeFlashAndPro]
    : activeFlashAndPro;

  const deduped = Array.from(new Set(combined));

  // Tek istekte makul sayıda (en fazla 6) güncel modeli sırayla dene
  if (deduped.length > 0) {
    return deduped.slice(0, 6);
  }

  return cleanedRequested ? [cleanedRequested] : [];
}

/**
 * Gemini API üzerindeki aktif görsel üretim modellerini (`gemini-*-image*` ve `imagen-*`)
 * canlı olarak listeler (İpek ajanı için).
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
      signal: AbortSignal.timeout(10_000),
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
