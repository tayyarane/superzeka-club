export interface ScannedFeedItem {
  title: string;
  url: string;
  summary: string;
  source_name: string;
  desk: string;
  published_at: string | null;
}

export interface SourceRecord {
  id: string;
  name: string;
  url: string;
  desk: string;
  source_type: string;
}

function decodeEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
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
    return resolved.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function parseXmlFeed(xml: string, source: SourceRecord): ScannedFeedItem[] {
  const items: ScannedFeedItem[] = [];

  // RSS 2.0 <item>
  const rssItems = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const block of rssItems.slice(0, 6)) {
    const title = extractTag(block, "title");
    const rawLink = extractTag(block, "link") || extractTag(block, "guid");
    const url = normalizeUrl(rawLink, source.url);
    const summary = (
      extractTag(block, "description") || extractTag(block, "content:encoded")
    ).slice(0, 420);
    const pubDate = extractTag(block, "pubDate") || extractTag(block, "dc:date") || null;

    if (title && url) {
      items.push({
        title,
        url,
        summary,
        source_name: source.name,
        desk: source.desk,
        published_at: pubDate,
      });
    }
  }

  if (items.length > 0) return items;

  // Atom <entry>
  const atomEntries = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  for (const block of atomEntries.slice(0, 6)) {
    const title = extractTag(block, "title");
    const rawLink = extractAtomLink(block);
    const url = normalizeUrl(rawLink, source.url);
    const summary = (extractTag(block, "summary") || extractTag(block, "content")).slice(
      0,
      420
    );
    const pubDate = extractTag(block, "published") || extractTag(block, "updated") || null;

    if (title && url) {
      items.push({
        title,
        url,
        summary,
        source_name: source.name,
        desk: source.desk,
        published_at: pubDate,
      });
    }
  }

  return items;
}

function parseHtmlBlogFallback(html: string, source: SourceRecord): ScannedFeedItem[] {
  const items: ScannedFeedItem[] = [];
  const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  const seen = new Set<string>();

  while ((match = anchorRegex.exec(html)) !== null && items.length < 5) {
    const rawHref = match[1];
    const title = decodeEntities(match[2]);
    if (title.length < 24 || title.length > 180) continue;

    const url = normalizeUrl(rawHref, source.url);
    if (!url || seen.has(url) || url === source.url.replace(/\/+$/, "")) continue;
    seen.add(url);

    items.push({
      title,
      url,
      summary: `${source.name} resmi blog sayfasından yakalanan güncel başlık.`,
      source_name: source.name,
      desk: source.desk,
      published_at: null,
    });
  }

  return items;
}

async function fetchSingleSource(source: SourceRecord): Promise<ScannedFeedItem[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(source.url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent": "SuperZekaClubBot/2.0 (+https://superzeka.club)",
        Accept:
          "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8",
      },
    });

    if (!res.ok) {
      console.warn(`[rss-scanner] ${source.name} (${source.url}) HTTP ${res.status}`);
      return [];
    }

    const text = await res.text();
    const xmlItems = parseXmlFeed(text, source);
    if (xmlItems.length > 0) return xmlItems;

    return parseHtmlBlogFallback(text, source);
  } catch (err) {
    console.warn(
      `[rss-scanner] ${source.name} tarama hatası:`,
      err instanceof Error ? err.message : err
    );
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function scanActiveSources(
  sources: SourceRecord[]
): Promise<{ items: ScannedFeedItem[]; scannedCount: number; failedCount: number }> {
  const settled = await Promise.allSettled(sources.map((s) => fetchSingleSource(s)));

  const seenUrls = new Set<string>();
  const allItems: ScannedFeedItem[] = [];
  let failedCount = 0;

  for (const res of settled) {
    if (res.status === "rejected") {
      failedCount += 1;
      continue;
    }
    for (const item of res.value) {
      const key = item.url.toLowerCase();
      if (seenUrls.has(key)) continue;
      seenUrls.add(key);
      allItems.push(item);
    }
  }

  return {
    items: allItems.slice(0, 24),
    scannedCount: sources.length,
    failedCount,
  };
}
