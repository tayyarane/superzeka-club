import type { SupabaseClient } from "@supabase/supabase-js";
import { safeAdminUpdate } from "@/lib/admin-db";

export const MAX_CONSECUTIVE_SOURCE_FAILURES = 7;

export interface ScannedFeedItem {
  title: string;
  url: string;
  summary: string;
  source_name: string;
  source_id?: string;
  desk: string;
  tier: number;
  weight: number;
  source_type: string;
  published_at: string | null;
  points?: number;
}

export interface SourceRecord {
  id: string;
  name: string;
  url: string;
  desk: string;
  source_type: string;
  tier?: number;
  weight?: number;
  keyword_filter?: boolean;
  consecutive_failures?: number;
}

export interface SourceHealthUpdate {
  id: string;
  name?: string;
  url?: string;
  ok: boolean;
  consecutive_failures: number;
  should_deactivate: boolean;
}

const SOURCE_TIMEOUT_MS = 8_000;
const PARALLEL_BATCH_SIZE = 15;
const FRESH_WINDOW_HOURS = 18;

const AI_KEYWORD_REGEX =
  /\b(ai|a\.i\.|artificial intelligence|yapay zeka|llm|llms|gpt-?\d|chatgpt|claude|gemini|openai|anthropic|deepmind|mistral|llama|deepseek|qwen|hugging\s?face|nvidia|cuda|blackwell|rubin|gpu|tpu|npu|inference|transformer|diffusion|sora|veo|midjourney|flux|runway|elevenlabs|copilot|cursor|windsurf|agentic|ai agent|otonom ajan|yapay zeka ajan|machine learning|makine öğrenmesi|derin öğrenme|deep learning|neural net|sinir ağı|rag|fine-?tun|quantiz|kuantiz|benchmark|veri merkezi|data center|ai chip|yapay zeka çip|robotics|robotik|humanoid|perplexity|grok|xai|meta ai|apple intelligence|mcp|model context protocol|open weights|açık ağırlık|vllm|ollama|reasoning model|muhakeme modeli|multimodal|token|context window|bağlam penceresi|embedding|vektör veritabanı|agi|alignment|synthetic data)\b/i;

export function passesAiKeywordFilter(text: string): boolean {
  return AI_KEYWORD_REGEX.test(text);
}

function decodeEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = block.match(regex);
  return match?.[1] ? decodeEntities(match[1]) : "";
}

function extractAtomLink(block: string): string {
  const altMatch = block.match(
    /<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i
  );
  if (altMatch?.[1]) return altMatch[1].trim();

  const hrefMatch = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (hrefMatch?.[1]) return hrefMatch[1].trim();

  return extractTag(block, "link");
}

function normalizeUrl(raw: string, baseUrl: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    resolved.hash = "";
    // İzleme parametrelerini temizle
    for (const key of Array.from(resolved.searchParams.keys())) {
      if (/^(utm_|fbclid|gclid|ref|source)/i.test(key)) {
        resolved.searchParams.delete(key);
      }
    }
    return resolved.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function isWithinFreshWindow(pubDate: string | null, windowHours = FRESH_WINDOW_HOURS): boolean {
  if (!pubDate) return true; // Tarihi parse edilemeyen laboratuvar akışlarını eleme
  const ts = Date.parse(pubDate);
  if (!Number.isFinite(ts)) return true;
  const ageMs = Date.now() - ts;
  // Gelecek tarih sapmalarına (+12 saat) tolerans tanı, 18 saatten eski olanları ele
  return ageMs <= windowHours * 60 * 60 * 1000 && ageMs >= -12 * 60 * 60 * 1000;
}

function defaultWeightForTier(tier: number): number {
  switch (tier) {
    case 1:
      return 3.0;
    case 3:
      return 2.5;
    case 2:
      return 2.0;
    case 4:
      return 1.8;
    default:
      return 1.5;
  }
}

function parseXmlFeed(xml: string, source: SourceRecord): ScannedFeedItem[] {
  const items: ScannedFeedItem[] = [];
  const tier = source.tier ?? 2;
  const weight = source.weight ?? defaultWeightForTier(tier);
  const sourceType = source.source_type || "rss";

  // RSS 2.0 <item>
  const rssItems = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const block of rssItems.slice(0, 12)) {
    const title = extractTag(block, "title");
    const rawLink = extractTag(block, "link") || extractTag(block, "guid");
    const url = normalizeUrl(rawLink, source.url);
    const summary = (
      extractTag(block, "description") || extractTag(block, "content:encoded")
    ).slice(0, 500);
    const pubDate =
      extractTag(block, "pubDate") ||
      extractTag(block, "dc:date") ||
      extractTag(block, "published") ||
      null;

    if (!title || !url) continue;
    if (!isWithinFreshWindow(pubDate)) continue;
    if (source.keyword_filter && !passesAiKeywordFilter(`${title} ${summary}`)) continue;

    items.push({
      title,
      url,
      summary,
      source_name: source.name,
      source_id: source.id,
      desk: source.desk,
      tier,
      weight,
      source_type: sourceType,
      published_at: pubDate,
    });
  }

  if (items.length > 0) return items;

  // Atom <entry> (Reddit RSS dahil)
  const atomEntries = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  for (const block of atomEntries.slice(0, 12)) {
    const title = extractTag(block, "title");
    const rawLink = extractAtomLink(block);
    const url = normalizeUrl(rawLink, source.url);
    const summary = (extractTag(block, "summary") || extractTag(block, "content")).slice(
      0,
      500
    );
    const pubDate =
      extractTag(block, "published") || extractTag(block, "updated") || null;

    if (!title || !url) continue;
    if (!isWithinFreshWindow(pubDate)) continue;
    if (source.keyword_filter && !passesAiKeywordFilter(`${title} ${summary}`)) continue;

    items.push({
      title,
      url,
      summary,
      source_name: source.name,
      source_id: source.id,
      desk: source.desk,
      tier,
      weight,
      source_type: sourceType,
      published_at: pubDate,
    });
  }

  return items;
}

function parseHtmlBlogFallback(html: string, source: SourceRecord): ScannedFeedItem[] {
  const items: ScannedFeedItem[] = [];
  const tier = source.tier ?? 2;
  const weight = source.weight ?? defaultWeightForTier(tier);
  const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  const seen = new Set<string>();

  while ((match = anchorRegex.exec(html)) !== null && items.length < 6) {
    const rawHref = match[1];
    const title = decodeEntities(match[2]);
    if (title.length < 24 || title.length > 180) continue;
    if (source.keyword_filter && !passesAiKeywordFilter(title)) continue;

    const url = normalizeUrl(rawHref, source.url);
    if (!url || seen.has(url) || url === source.url.replace(/\/+$/, "")) continue;
    seen.add(url);

    items.push({
      title,
      url,
      summary: `${source.name} resmi sayfasından yakalanan güncel başlık.`,
      source_name: source.name,
      source_id: source.id,
      desk: source.desk,
      tier,
      weight,
      source_type: source.source_type || "rss",
      published_at: null,
    });
  }

  return items;
}

async function fetchHackerNewsApi(
  source: SourceRecord,
  signal: AbortSignal
): Promise<ScannedFeedItem[]> {
  const cutoffEpochSec = Math.floor((Date.now() - FRESH_WINDOW_HOURS * 3600 * 1000) / 1000);
  const apiUrl = new URL(
    source.url.includes("hn.algolia.com")
      ? source.url
      : "https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points>120"
  );
  const existingFilters = apiUrl.searchParams.get("numericFilters") || "points>120";
  if (!existingFilters.includes("created_at_i")) {
    apiUrl.searchParams.set(
      "numericFilters",
      `${existingFilters},created_at_i>${cutoffEpochSec}`
    );
  }
  apiUrl.searchParams.set("hitsPerPage", "40");

  const res = await fetch(apiUrl.toString(), {
    method: "GET",
    signal,
    headers: {
      "User-Agent": "SuperZekaClubNewsroom/2.0 (+https://superzeka.club)",
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`HN Algolia HTTP ${res.status}`);
  }

  const payload = (await res.json()) as {
    hits?: Array<{
      objectID?: string;
      title?: string;
      url?: string | null;
      points?: number;
      num_comments?: number;
      created_at?: string;
    }>;
  };

  const tier = source.tier ?? 4;
  const weight = source.weight ?? 1.8;
  const out: ScannedFeedItem[] = [];

  for (const hit of payload.hits ?? []) {
    const title = (hit.title ?? "").trim();
    if (!title) continue;
    if (!passesAiKeywordFilter(title)) continue;

    const rawUrl =
      hit.url && hit.url.startsWith("http")
        ? hit.url
        : hit.objectID
          ? `https://news.ycombinator.com/item?id=${hit.objectID}`
          : "";
    const url = normalizeUrl(rawUrl, "https://news.ycombinator.com");
    if (!url) continue;

    const pts = typeof hit.points === "number" ? hit.points : 120;
    const comments = typeof hit.num_comments === "number" ? hit.num_comments : 0;

    out.push({
      title,
      url,
      summary: `Hacker News gündeminde ${pts} puan ve ${comments} yorum alan tartışma/duyuru.`,
      source_name: source.name,
      source_id: source.id,
      desk: source.desk,
      tier,
      weight,
      source_type: "hn_api",
      published_at: hit.created_at ?? null,
      points: pts,
    });
  }

  return out;
}

async function fetchHuggingFaceDailyPapers(
  source: SourceRecord,
  signal: AbortSignal
): Promise<ScannedFeedItem[]> {
  const res = await fetch(source.url || "https://huggingface.co/api/daily_papers", {
    method: "GET",
    signal,
    headers: {
      "User-Agent": "SuperZekaClubNewsroom/2.0 (+https://superzeka.club)",
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`HF Daily Papers HTTP ${res.status}`);
  }

  const rows = (await res.json()) as Array<{
    title?: string;
    summary?: string;
    publishedAt?: string;
    paper?: {
      id?: string;
      title?: string;
      summary?: string;
      upvotes?: number;
      publishedAt?: string;
    };
  }>;

  if (!Array.isArray(rows)) return [];

  const tier = source.tier ?? 4;
  const weight = source.weight ?? 1.8;

  const sorted = [...rows]
    .sort((a, b) => (b.paper?.upvotes ?? 0) - (a.paper?.upvotes ?? 0))
    .slice(0, 10);

  const out: ScannedFeedItem[] = [];
  for (const row of sorted) {
    const id = row.paper?.id?.trim();
    const title = (row.title ?? row.paper?.title ?? "").replace(/\s+/g, " ").trim();
    if (!id || !title) continue;

    const upvotes = row.paper?.upvotes ?? 0;
    const summaryRaw = (row.summary ?? row.paper?.summary ?? "").replace(/\s+/g, " ").trim();
    const summary = summaryRaw
      ? `[HF Daily Papers • ${upvotes} oy] ${summaryRaw.slice(0, 440)}`
      : `Hugging Face Daily Papers listesinde ${upvotes} oyla öne çıkan araştırma makalesi.`;

    out.push({
      title,
      url: `https://huggingface.co/papers/${id}`,
      summary,
      source_name: source.name,
      source_id: source.id,
      desk: source.desk,
      tier,
      weight,
      source_type: "hf_papers",
      published_at: row.publishedAt ?? row.paper?.publishedAt ?? new Date().toISOString(),
      points: upvotes,
    });
  }

  return out;
}

async function fetchSingleSource(
  source: SourceRecord
): Promise<{ items: ScannedFeedItem[]; ok: boolean }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SOURCE_TIMEOUT_MS);

  try {
    const type = (source.source_type || "rss").toLowerCase();

    if (type === "hn_api") {
      const items = await fetchHackerNewsApi(source, controller.signal);
      return { items, ok: true };
    }

    if (type === "hf_papers") {
      const items = await fetchHuggingFaceDailyPapers(source, controller.signal);
      return { items, ok: true };
    }

    const userAgent =
      type === "reddit_rss"
        ? "node:superzeka-club-newsroom:v2.0 (by /u/superzekaclub; https://superzeka.club)"
        : "SuperZekaClubNewsroom/2.0 (+https://superzeka.club)";

    const res = await fetch(source.url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent": userAgent,
        Accept:
          "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8",
      },
    });

    if (!res.ok) {
      console.warn(`[radar] ${source.name} (${source.url}) HTTP ${res.status}`);
      return { items: [], ok: false };
    }

    const text = await res.text();
    const xmlItems = parseXmlFeed(text, source);
    if (xmlItems.length > 0) return { items: xmlItems, ok: true };

    // RSS/Atom boşsa (örn. son 18 saatte yeni yazı yoksa) HTML fallback yalnızca RSS olmayan sayfalarda
    const looksLikeXml =
      text.includes("<rss") || text.includes("<feed") || text.includes("<channel");
    if (looksLikeXml) {
      return { items: [], ok: true };
    }

    return { items: parseHtmlBlogFallback(text, source), ok: true };
  } catch (err) {
    console.warn(
      `[radar] ${source.name} tarama hatası:`,
      err instanceof Error ? err.message : err
    );
    return { items: [], ok: false };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * 70+ kaynağı 15'erli paralel gruplar halinde (kaynak başı 8 sn timeout) tarar.
 * Tek bir kaynağın başarısız olması diğerlerini asla durdurmaz.
 */
export async function scanActiveSources(sources: SourceRecord[]): Promise<{
  items: ScannedFeedItem[];
  scannedCount: number;
  failedCount: number;
  healthUpdates: SourceHealthUpdate[];
}> {
  const seenUrls = new Set<string>();
  const allItems: ScannedFeedItem[] = [];
  const healthUpdates: SourceHealthUpdate[] = [];
  let failedCount = 0;

  for (let i = 0; i < sources.length; i += PARALLEL_BATCH_SIZE) {
    const batch = sources.slice(i, i + PARALLEL_BATCH_SIZE);
    const settled = await Promise.allSettled(
      batch.map(async (source) => {
        const res = await fetchSingleSource(source);
        return { source, ...res };
      })
    );

    for (const outcome of settled) {
      if (outcome.status === "rejected") {
        failedCount += 1;
        continue;
      }

      const { source, items, ok } = outcome.value;
      if (!ok) failedCount += 1;

      if (source.id) {
        const nextFailures = ok ? 0 : (source.consecutive_failures ?? 0) + 1;
        const shouldDeactivate = !ok && nextFailures >= MAX_CONSECUTIVE_SOURCE_FAILURES;
        if (shouldDeactivate) {
          console.warn(
            `[radar] Ölü/zombi RSS kaynağı otomatik pasifleştiriliyor (${nextFailures} ardışık hata): ${source.name} (${source.url})`
          );
        }
        healthUpdates.push({
          id: source.id,
          name: source.name,
          url: source.url,
          ok,
          consecutive_failures: nextFailures,
          should_deactivate: shouldDeactivate,
        });
      }

      for (const item of items) {
        const key = item.url.toLowerCase();
        if (seenUrls.has(key)) continue;
        seenUrls.add(key);
        allItems.push(item);
      }
    }
  }

  return {
    items: allItems,
    scannedCount: sources.length,
    failedCount,
    healthUpdates,
  };
}

/**
 * Kaynak sağlık sayaçlarını (`last_scanned_at`, `consecutive_failures`) günceller.
 * Üst üste `>= MAX_CONSECUTIVE_SOURCE_FAILURES` (7) kez hata veren ölü/zombi RSS kaynaklarını
 * otomatik olarak `is_active: false` yaparak tarama yükünden düşer.
 */
export async function applySourceHealthUpdates(
  supabase: SupabaseClient,
  healthUpdates: SourceHealthUpdate[],
  scannedAtIso = new Date().toISOString()
): Promise<{
  updatedCount: number;
  deactivatedCount: number;
  deactivatedNames: string[];
}> {
  if (healthUpdates.length === 0) {
    return { updatedCount: 0, deactivatedCount: 0, deactivatedNames: [] };
  }

  const deactivatedNames: string[] = [];

  await Promise.allSettled(
    healthUpdates.map((upd) => {
      const autoDeactivate =
        upd.should_deactivate ||
        (!upd.ok && upd.consecutive_failures >= MAX_CONSECUTIVE_SOURCE_FAILURES);

      if (autoDeactivate) {
        deactivatedNames.push(upd.name || upd.url || upd.id);
      }

      return safeAdminUpdate(supabase, "sources", upd.id, {
        last_scanned_at: scannedAtIso,
        consecutive_failures: upd.consecutive_failures,
        ...(autoDeactivate ? { is_active: false } : {}),
      });
    })
  );

  return {
    updatedCount: healthUpdates.length,
    deactivatedCount: deactivatedNames.length,
    deactivatedNames,
  };
}
