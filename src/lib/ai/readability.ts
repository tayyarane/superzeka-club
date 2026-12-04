import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";

export interface ExtractedFullText {
  text: string;
  fetchedUrls: string[];
  usedFallbackOnly: boolean;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_CHARS = 8_000;
const MAX_HTML_BYTES = 1_500_000; // 1.5 MB güvenlik sınırı

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

async function fetchSingleReadableUrl(
  url: string,
  timeoutMs: number
): Promise<{ title: string; text: string } | null> {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  // Reddit/HN yorum sayfaları veya PDF'lerde HTML Readability atla
  if (/\.(pdf|zip|png|jpg|jpeg|webp|mp4)(\?|$)/i.test(url)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; SuperZekaClubNewsroom/2.0; +https://superzeka.club)",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        "Accept-Language": "en-US,en;q=0.9,tr;q=0.8",
      },
    });

    if (!res.ok) {
      console.warn(`[readability] ${url} HTTP ${res.status} — RSS özetine düşülüyor.`);
      return null;
    }

    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return null;
    }

    const html = (await res.text()).slice(0, MAX_HTML_BYTES);
    if (html.length < 250) return null;

    const { document } = parseHTML(html);
    const reader = new Readability(document as unknown as Document);
    const article = reader.parse();

    const body = cleanExtractedText(article?.textContent ?? "");
    if (body.length < 180) {
      return null;
    }

    return {
      title: (article?.title ?? "").trim(),
      text: body,
    };
  } catch (err) {
    console.warn(
      `[readability] ${url} okunamadı (${err instanceof Error ? err.message : "hata"}) — özet ile devam.`
    );
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Kaan'ın seçtiği haberin orijinal URL'sini (kümede birden fazla kaynak varsa en zengin 2 kaynağı)
 * 10 sn timeout ile çeker, Readability ile temiz ana gövde metnini (maks. 8.000 karakter) çıkarır.
 * Paywall / 403 / timeout olursa hata fırlatmaz, zarifçe özetlere düşer.
 */
export async function fetchReadableSourceText(
  candidateUrls: string[],
  fallbackSummaries: string[] = [],
  options?: { maxSources?: number; maxChars?: number; timeoutMs?: number }
): Promise<ExtractedFullText> {
  const maxSources = options?.maxSources ?? 2;
  const maxChars = options?.maxChars ?? DEFAULT_MAX_CHARS;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const uniqueUrls = Array.from(
    new Set(
      candidateUrls
        .map((u) => u.trim())
        .filter((u) => /^https?:\/\//i.test(u))
    )
  ).slice(0, Math.max(maxSources + 1, 3));

  const chunks: string[] = [];
  const fetchedUrls: string[] = [];

  for (const url of uniqueUrls) {
    if (fetchedUrls.length >= maxSources) break;
    const extracted = await fetchSingleReadableUrl(url, timeoutMs);
    if (!extracted) continue;

    fetchedUrls.push(url);
    const perSourceBudget = Math.floor(maxChars / Math.max(1, maxSources));
    const snippet = extracted.text.slice(0, perSourceBudget);
    chunks.push(
      `[TAM METİN KAYNAK ${fetchedUrls.length}: ${url}]\n${
        extracted.title ? `Başlık: ${extracted.title}\n` : ""
      }${snippet}`
    );
  }

  if (chunks.length > 0) {
    return {
      text: chunks.join("\n\n---\n\n").slice(0, maxChars),
      fetchedUrls,
      usedFallbackOnly: false,
    };
  }

  const fallbackText = fallbackSummaries
    .filter((s) => s.trim().length > 0)
    .join("\n\n")
    .slice(0, maxChars);

  return {
    text: fallbackText,
    fetchedUrls: [],
    usedFallbackOnly: true,
  };
}
