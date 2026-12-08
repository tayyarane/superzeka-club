import type { SupabaseClient } from "@supabase/supabase-js";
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

export interface CorporateArchiveMatch {
  id: string;
  title: string;
  slug: string;
  publishedAtLabel: string;
  verdict: string;
  summary: string;
  score: number;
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
  queryText: string,
  precomputedEmbedding?: number[] | null
): Promise<BeatMemoryMatch[]> {
  const supabase = await getSupabaseAdminClient();
  if (!supabase || !beat.trim() || !queryText.trim()) {
    return [];
  }

  const embedding =
    precomputedEmbedding !== undefined
      ? precomputedEmbedding
      : await createEmbedding(queryText);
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
  excludeArticleId?: string,
  precomputedEmbedding?: number[] | null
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
    const embedding =
      precomputedEmbedding !== undefined
        ? precomputedEmbedding
        : await createEmbedding(queryText);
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

// ----------------------------------------------------------------------------
// ÇİFT KATMANLI HAFIZA: 72 SAAT TEKRAR KALKANI & ALL-TIME KURUMSAL BELLEK
// ----------------------------------------------------------------------------

const MEMORY_STOPWORDS = new Set([
  // Türkçe genel dolgu kelimeleri
  "bir", "ve", "ile", "icin", "için", "daha", "çok", "cok", "yeni", "nasıl", "nasil",
  "neden", "nedir", "gibi", "olan", "olarak", "kadar", "sonra", "önce", "once", "ama",
  "fakat", "ancak", "veya", "hem", "ise", "göre", "gore", "tüm", "tum", "her", "kendi",
  "büyük", "buyuk", "küçük", "kucuk", "artık", "artik", "şimdi", "simdi", "bugün", "bugun",
  "yapay", "zeka", "model", "modeli", "modelleri", "sistem", "sistemi", "duyurdu", "açıkladı",
  "acikladi", "yayınladı", "yayinladi", "tanıttı", "tanitti", "haber", "haberi", "gelişme",
  // İngilizce genel dolgu kelimeleri
  "the", "and", "for", "with", "from", "that", "this", "into", "over", "after", "before",
  "new", "how", "why", "what", "when", "where", "about", "more", "most", "using", "uses",
  "announces", "announced", "launches", "launched", "releases", "released", "introduces",
  "model", "models", "system", "systems", "artificial", "intelligence",
]);

const SHORT_TECH_KEEP = new Set([
  "xai", "gpt", "llm", "api", "gpu", "tpu", "npu", "mcp", "rag", "cli", "ide", "sdk",
  "r1", "r2", "v3", "v4", "o3", "o4", "4o", "b200", "gb200", "h100", "h200",
]);

function normalizeToken(raw: string): string {
  return raw
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9.-]/g, "")
    .replace(/^[.-]+|[.-]+$/g, "");
}

/**
 * Başlık veya konu metninden özel isim, marka, model adı ve anlamlı teknik anahtar kelimeleri çıkarır.
 * Embedding API (429/timeout) çalışmasa bile deterministik tekrar ve kurumsal arşiv eşleşmesi sağlar.
 */
export function extractMeaningfulKeywords(text: string): string[] {
  const rawTokens = text
    .replace(/["""''()\[\]{}:;,!?/\\|—–]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const out: string[] = [];
  const seen = new Set<string>();

  for (const tok of rawTokens) {
    const norm = normalizeToken(tok);
    if (!norm) continue;
    if (norm.length < 3 && !SHORT_TECH_KEEP.has(norm)) continue;
    if (MEMORY_STOPWORDS.has(norm)) continue;
    if (/^\d+$/.test(norm) && norm.length < 4) continue;
    if (!seen.has(norm)) {
      seen.add(norm);
      out.push(norm);
    }
  }
  return out;
}

export function computeKeywordOverlapStats(
  titleA: string,
  titleB: string
): { sharedKeywords: string[]; jaccard: number } {
  const setA = new Set(extractMeaningfulKeywords(titleA));
  const setB = new Set(extractMeaningfulKeywords(titleB));
  if (setA.size === 0 || setB.size === 0) {
    return { sharedKeywords: [], jaccard: 0 };
  }

  const sharedKeywords: string[] = [];
  for (const kw of setA) {
    if (setB.has(kw)) sharedKeywords.push(kw);
  }
  const unionSize = setA.size + setB.size - sharedKeywords.length;
  const jaccard = unionSize > 0 ? sharedKeywords.length / unionSize : 0;
  return { sharedKeywords, jaccard };
}

function extractProperEntityTokens(text: string): Set<string> {
  const entities = new Set<string>();
  const matches = text.match(/\b[A-ZÇĞİÖŞÜ][A-Za-zÇĞİÖŞÜçğıöşü0-9.-]{1,}\b/g) ?? [];
  for (const m of matches) {
    const norm = normalizeToken(m);
    if (norm.length >= 2 && !MEMORY_STOPWORDS.has(norm)) {
      entities.add(norm);
    }
  }
  return entities;
}

/**
 * Uzun Hafıza (All-Time Kurumsal Bellek):
 * PostgreSQL üzerinden TÜM ZAMANLARIN `published` arşivinden aynı şirket, model veya konuyla ilgili
 * en alakalı 3 eski SüperZeka.club dosyasını (yayın tarihi + başlık + /nabiz/slug + önceki verdict) döner.
 */
export async function getAllTimeCorporateArchive(
  supabase: SupabaseClient,
  queryText: string,
  excludeArticleId?: string,
  limit = 3
): Promise<CorporateArchiveMatch[]> {
  if (!queryText.trim()) return [];

  const queryKeywords = new Set(extractMeaningfulKeywords(queryText));
  const queryEntities = extractProperEntityTokens(queryText);
  if (queryKeywords.size === 0 && queryEntities.size === 0) return [];

  try {
    const { data, error } = await supabase
      .from("articles")
      .select("id, title, slug, summary_simple, summary, subtitle, verdict, tags, published_at, created_at")
      .eq("status", "published")
      .eq("section", "nabiz")
      .order("published_at", { ascending: false })
      .limit(350);

    if (error || !Array.isArray(data)) {
      return [];
    }

    const scored: CorporateArchiveMatch[] = [];

    for (const raw of data as Record<string, unknown>[]) {
      const id = String(raw.id ?? "");
      const title = String(raw.title ?? "").trim();
      const slug = String(raw.slug ?? "").trim();
      if (!id || !title || !slug || id === excludeArticleId) continue;

      const summary = String(raw.summary_simple ?? raw.summary ?? raw.subtitle ?? "").trim();
      const verdict = String(raw.verdict ?? "").trim();
      const tags = Array.isArray(raw.tags)
        ? raw.tags.filter((t): t is string => typeof t === "string").join(" ")
        : "";

      const candidateText = `${title} ${tags} ${summary.slice(0, 220)}`;
      const candKeywords = new Set(extractMeaningfulKeywords(candidateText));
      const candTitleKeywords = new Set(extractMeaningfulKeywords(title));

      let score = 0;
      let sharedEntityHits = 0;
      let sharedKeywordHits = 0;

      for (const kw of queryKeywords) {
        if (candTitleKeywords.has(kw)) {
          score += 2.5;
          sharedKeywordHits += 1;
        } else if (candKeywords.has(kw)) {
          score += 1.2;
          sharedKeywordHits += 1;
        }
      }

      for (const ent of queryEntities) {
        if (candTitleKeywords.has(ent)) {
          score += 3.5;
          sharedEntityHits += 1;
        } else if (candKeywords.has(ent)) {
          score += 1.8;
          sharedEntityHits += 1;
        }
      }

      // En az 1 güçlü özel isim + 1 ek örtüşme veya >= 2 anlamlı anahtar kelime eşleşmesi şart
      if (score < 3.5 || (sharedEntityHits === 0 && sharedKeywordHits < 2)) {
        continue;
      }

      const rawDate =
        (typeof raw.published_at === "string" && raw.published_at) ||
        (typeof raw.created_at === "string" && raw.created_at) ||
        "";
      const publishedAtLabel = rawDate ? rawDate.slice(0, 10) : "Arşiv";

      scored.push({
        id,
        title,
        slug,
        publishedAtLabel,
        verdict: verdict.slice(0, 240),
        summary: summary.slice(0, 180),
        score: Number(score.toFixed(2)),
      });
    }

    return scored.sort((a, b) => b.score - a.score).slice(0, limit);
  } catch (err) {
    console.warn("[ai/memory] getAllTimeCorporateArchive uyarısı:", err);
    return [];
  }
}

export function formatCorporateArchiveForWriter(matches: CorporateArchiveMatch[]): string {
  if (matches.length === 0) {
    return "Bu şirket/model/konu hakkında tüm zamanlar arşivimizde doğrudan eşleşen önceki dosya yok; konuyu temiz bir ilk inceleme olarak kur.";
  }

  const lines = matches.map((m, idx) => {
    const verdictNote = m.verdict
      ? ` | Önceki SüperZeka Kararı: "${m.verdict}"`
      : m.summary
        ? ` | Özet: ${m.summary}`
        : "";
    return `${idx + 1}) [${m.publishedAtLabel}] "${m.title}" (/nabiz/${m.slug})${verdictNote}`;
  });

  return `${lines.join(
    "\n"
  )}\nKURAL: Bu haberdeki yeni gelişmeyi uygun olan 1–2 önceki dosyamızla doğal kurumsal süreklilikle bağla (örn. "Daha önceki [Başlık](/nabiz/slug) incelememizde..." şeklinde doğrudan tıklanabilir iç link ver).`;
}
