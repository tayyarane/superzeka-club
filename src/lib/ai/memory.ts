import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getEnv } from "@/lib/env";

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

/**
 * 768 boyutlu Matryoshka embedding vektörünü birim uzunluğa (L2 norm = 1) normalize eder.
 * `gemini-embedding-001` ile `outputDimensionality < 3072` kullanıldığında kosinüs benzerliği
 * doğruluğu için L2 normalizasyonu zorunludur.
 */
export function l2NormalizeVector(values: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm === 0) {
    return values;
  }
  return values.map((v) => v / norm);
}

/**
 * Gemini `gemini-embedding-001` (`outputDimensionality: 768`) ile metin vektörü üretir
 * ve dönen 768 boyutlu vektörü L2 normalize ederek döndürür.
 */
export async function createEmbedding(text: string): Promise<number[] | null> {
  const apiKey = await getEnv("GEMINI_API_KEY");
  const cleaned = text.trim().slice(0, 8000);
  if (!apiKey || !cleaned) return null;

  const model = "gemini-embedding-001";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(40_000),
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
      return null;
    }

    const values = payload.embedding?.values;
    if (Array.isArray(values) && values.length > 0) {
      return l2NormalizeVector(values);
    }
  } catch (err) {
    console.warn(`[ai/memory] Embedding (${model}) ağ hatası:`, err);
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
  const supabase = await getSupabaseAdminClient();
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

/**
 * Otomatik İç Linkleme (`pgvector` + SQL Fallback):
 * 1) Önce `pgvector` benzerlik aramasıyla 0.45–0.85 aralığındaki (kopya olmayan ama ilgili)
 *    yayındaki (`published`) en alakalı 1–2 SüperZeka.club makalesini çeker.
 * 2) pgvector 0 sonuç dönerse (ör. yeni masa veya az arşiv), aynı masadan (yoksa tüm siteden)
 *    en güncel 2 `published` makaleyi SQL fallback ile aday olarak döndürür.
 */
export async function getInternalLinkCandidates(
  beat: string,
  queryText: string,
  excludeArticleId?: string
): Promise<BeatMemoryMatch[]> {
  const supabase = await getSupabaseAdminClient();
  if (!supabase || !beat.trim() || !queryText.trim()) return [];

  const toMatches = (rows: Record<string, unknown>[], fallbackSim: number): BeatMemoryMatch[] =>
    rows
      .map((row) => ({
        id: String(row.id ?? ""),
        title: String(row.title ?? "").trim(),
        slug: String(row.slug ?? "").trim(),
        summary: String(row.summary ?? row.subtitle ?? "").trim(),
        published_at:
          typeof row.published_at === "string"
            ? row.published_at
            : typeof row.created_at === "string"
              ? row.created_at
              : null,
        similarity:
          typeof row.similarity === "number"
            ? Number(row.similarity.toFixed(3))
            : fallbackSim,
      }))
      .filter((m) => m.id && m.title && m.slug && m.id !== excludeArticleId);

  // 1) pgvector araması (0.45–0.85 bandı)
  try {
    const embedding = await createEmbedding(queryText);
    if (embedding) {
      const { data, error } = await supabase.rpc("match_articles_by_beat", {
        query_embedding: embedding,
        target_beat: beat,
        match_count: 8,
        match_threshold: 0.45,
      });

      if (!error && Array.isArray(data) && data.length > 0) {
        const bandMatches = toMatches(data as Record<string, unknown>[], 0.5).filter(
          (m) => m.similarity >= 0.45 && m.similarity <= 0.85
        );

        if (bandMatches.length > 0) {
          const ids = bandMatches.map((m) => m.id);
          const { data: pubRows } = await supabase
            .from("articles")
            .select("id, section")
            .in("id", ids)
            .eq("status", "published");

          const publishedIds = new Set(
            ((pubRows ?? []) as Record<string, unknown>[])
              .filter((r) => r.section !== "atolye")
              .map((r) => String(r.id ?? ""))
          );

          const verified = bandMatches.filter((m) => publishedIds.has(m.id)).slice(0, 2);
          if (verified.length > 0) {
            return verified;
          }
        }
      }
    }
  } catch (err) {
    console.warn("[ai/memory] getInternalLinkCandidates pgvector uyarısı:", err);
  }

  // 2) SQL Fallback: Aynı masadan en güncel 2 yayındaki makale
  try {
    const { data: sameBeatRows } = await supabase
      .from("articles")
      .select("id, title, slug, summary, subtitle, published_at, created_at")
      .eq("status", "published")
      .eq("section", "nabiz")
      .eq("beat", beat)
      .order("published_at", { ascending: false })
      .limit(4);

    const sameBeat = toMatches((sameBeatRows ?? []) as Record<string, unknown>[], 0.46).slice(
      0,
      2
    );
    if (sameBeat.length >= 2) {
      return sameBeat;
    }

    // 3) Site geneli SQL Fallback: Eksik kalanı tüm siteden en güncel yayındaki makalelerle tamamla
    const { data: globalRows } = await supabase
      .from("articles")
      .select("id, title, slug, summary, subtitle, published_at, created_at")
      .eq("status", "published")
      .eq("section", "nabiz")
      .order("published_at", { ascending: false })
      .limit(6);

    const seen = new Set(sameBeat.map((m) => m.id));
    const merged = [...sameBeat];
    for (const item of toMatches((globalRows ?? []) as Record<string, unknown>[], 0.45)) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
      if (merged.length >= 2) break;
    }
    return merged;
  } catch (err) {
    console.warn("[ai/memory] getInternalLinkCandidates SQL fallback uyarısı:", err);
    return [];
  }
}
