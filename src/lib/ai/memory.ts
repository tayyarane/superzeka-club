import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export interface BeatMemoryMatch {
  id: string;
  title: string;
  slug: string;
  summary: string;
  published_at: string | null;
  similarity: number;
}

interface GeminiEmbedResponse {
  embedding?: {
    values?: number[];
  };
  error?: {
    code?: number;
    message?: string;
  };
}

function readRuntimeEnv(key: string): string | undefined {
  const env = process.env as Record<string, string | undefined>;
  const val = env[key];
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}

/**
 * Gemini `text-embedding-004` (768 boyut) ile metin vektörü üretir.
 * Eğer `text-embedding-004` 404 dönerse otomatik `gemini-embedding-001` (outputDimensionality: 768) dener.
 */
export async function createEmbedding(text: string): Promise<number[] | null> {
  const apiKey = readRuntimeEnv("GEMINI_API_KEY");
  const cleaned = text.trim().slice(0, 8000);
  if (!apiKey || !cleaned) return null;

  const models = ["text-embedding-004", "gemini-embedding-001"];

  for (let i = 0; i < models.length; i += 1) {
    const model = models[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent`;

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          model: `models/${model}`,
          content: {
            parts: [{ text: cleaned }],
          },
          outputDimensionality: 768,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as GeminiEmbedResponse;

      if (!res.ok || payload.error) {
        const msg = payload.error?.message || `HTTP ${res.status}`;
        console.warn(`[ai/memory] Embedding (${model}) hatası: ${msg}`);
        if (res.status === 404 && i < models.length - 1) {
          continue;
        }
        return null;
      }

      const values = payload.embedding?.values;
      if (Array.isArray(values) && values.length > 0) {
        return values;
      }
    } catch (err) {
      console.warn(`[ai/memory] Embedding (${model}) ağ hatası:`, err);
      if (i < models.length - 1) continue;
    }
  }

  return null;
}

/**
 * Verilen masa (`beat`) ve sorgu metni için embedding üretir ve
 * Supabase `match_articles_by_beat` pgvector RPC'si ile geçmiş arşivden en alakalı 3 yazıyı döner.
 */
export async function getBeatMemory(
  beat: string,
  queryText: string
): Promise<BeatMemoryMatch[]> {
  const supabase = getSupabaseAdminClient();
  if (!supabase || !beat.trim() || !queryText.trim()) {
    return [];
  }

  const embedding = await createEmbedding(queryText);
  if (!embedding) return [];

  // Farklı RPC parametre adlandırmalarına karşı dayanıklı çağrı
  const paramVariants: Record<string, unknown>[] = [
    {
      query_embedding: embedding,
      target_beat: beat,
      match_count: 3,
      match_threshold: 0.3,
    },
    {
      query_embedding: embedding,
      filter_beat: beat,
      match_count: 3,
      match_threshold: 0.3,
    },
    {
      query_embedding: embedding,
      beat_filter: beat,
      match_count: 3,
    },
    {
      query_embedding: embedding,
      target_beat: beat,
      match_count: 3,
    },
  ];

  for (const params of paramVariants) {
    try {
      const { data, error } = await supabase.rpc("match_articles_by_beat", params);
      if (error) {
        // Parametre imzası uymuyorsa (PGRST202) sıradaki varyantı dene
        if (error.code === "PGRST202") {
          continue;
        }
        console.warn("[ai/memory] match_articles_by_beat RPC hatası:", error.message);
        return [];
      }

      if (!Array.isArray(data)) return [];

      return (data as Record<string, unknown>[])
        .slice(0, 3)
        .map((row) => ({
          id: String(row.id ?? ""),
          title: String(row.title ?? ""),
          slug: String(row.slug ?? ""),
          summary: String(row.summary ?? row.subtitle ?? ""),
          published_at:
            typeof row.published_at === "string"
              ? row.published_at
              : typeof row.created_at === "string"
                ? row.created_at
                : null,
          similarity:
            typeof row.similarity === "number" ? Number(row.similarity.toFixed(3)) : 0,
        }))
        .filter((item) => item.title.length > 0);
    } catch (err) {
      console.warn("[ai/memory] getBeatMemory beklenmeyen hata:", err);
      return [];
    }
  }

  return [];
}

export function formatBeatMemoryContext(matches: BeatMemoryMatch[]): string {
  if (matches.length === 0) {
    return "Bu masada henüz eşleşen geçmiş arşiv yazısı yok; konuyu temiz bir başlangıç olarak ele al.";
  }

  return matches
    .map(
      (m, idx) =>
        `${idx + 1}) "${m.title}" (/nabiz/${m.slug})${
          m.summary ? ` — Özet: ${m.summary}` : ""
        }`
    )
    .join("\n");
}
