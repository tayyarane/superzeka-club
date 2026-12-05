import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { cleanJsonPayload } from "@/lib/ai-router";
import { getEnv } from "@/lib/env";

export type PrimaryLinkKind =
  | "github"
  | "arxiv"
  | "alphaxiv"
  | "huggingface"
  | "official_site"
  | "youtube"
  | "docs"
  | "other";

export interface PrimaryLink {
  label: string;
  url: string;
  kind: PrimaryLinkKind;
}

export interface PrimaryMediaAsset {
  imageUrl: string;
  caption: string;
  sourceName: string;
  sourceUrl: string;
  isOfficialHero: boolean;
}

export interface DiscoveredToolCandidate {
  name: string;
  maker: string;
  url: string;
  tagline: string;
  category: "Sohbet" | "Kod" | "Görsel" | "Ses & Video" | "Üretkenlik";
  pricing: "Ücretsiz" | "Freemium" | "Ücretli";
  isOpenWeights: boolean;
}

export interface ResearchDossier {
  topicTitle: string;
  originalUrl: string;
  originalSourceName: string;
  isOriginalTier1Primary: boolean;
  fetchedPrimaryUrls: string[];
  primaryLinks: PrimaryLink[];
  youtubeDemoUrl: string | null;
  officialMedia: PrimaryMediaAsset[];
  primarySourceExcerpt: string;
  groundingUsed: boolean;
  groundingModel: string | null;
  groundingError: string | null;
  groundingSummary: string;
  benchmarksAndNumbers: string[];
  technicalMethodology: string[];
  limitationsAndRisks: string[];
  officialAnnouncementUrls: string[];
  candidateTool: DiscoveredToolCandidate | null;
  researchedAt: string;
}

export interface ResearchTopicInput {
  title: string;
  url: string;
  source_name: string;
  summary?: string;
  beat?: string;
  tier?: number;
  related_urls?: string[];
  combined_summaries?: string[];
  editorial_angle?: string;
}

const FETCH_TIMEOUT_MS = 12_000;
const GROUNDING_TIMEOUT_MS = 45_000;
const MAX_HTML_BYTES = 1_500_000;
const MAX_PRIMARY_EXCERPT_CHARS = 6_500;

/**
 * Üçüncü parti haber/basın/toplayıcı alan adları — TELİF KURALI GEREĞİ bu alan adlarından
 * ASLA görsel alınmaz ve birincil proje sitesi sayılmaz.
 */
const THIRD_PARTY_PRESS_DOMAINS = [
  "techcrunch.com",
  "theverge.com",
  "wired.com",
  "arstechnica.com",
  "venturebeat.com",
  "zdnet.com",
  "cnet.com",
  "engadget.com",
  "bloomberg.com",
  "reuters.com",
  "ft.com",
  "wsj.com",
  "nytimes.com",
  "theguardian.com",
  "forbes.com",
  "businessinsider.com",
  "cnbc.com",
  "bbc.com",
  "bbc.co.uk",
  "cnn.com",
  "axios.com",
  "semafor.com",
  "theinformation.com",
  "mashable.com",
  "gizmodo.com",
  "thenextweb.com",
  "siliconangle.com",
  "theregister.com",
  "tomshardware.com",
  "9to5mac.com",
  "9to5google.com",
  "macrumors.com",
  "the-decoder.com",
  "marktechpost.com",
  "infoq.com",
  "futurism.com",
  "technologyreview.com",
  "spectrum.ieee.org",
  "sciencedaily.com",
  "nature.com",
  "webrazzi.com",
  "swipeline.co",
  "egirisim.com",
  "shiftdelete.net",
  "donanimhaber.com",
  "webtekno.com",
  "bthaber.com",
  "girisimler.net",
  "news.ycombinator.com",
  "reddit.com",
  "redd.it",
  "medium.com",
  "substack.com",
  "producthunt.com",
  "x.com",
  "twitter.com",
  "t.co",
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "tiktok.com",
  "discord.gg",
  "discord.com",
  "patreon.com",
  "apple.news",
  "news.google.com",
  "yahoo.com",
  "msn.com",
];

/**
 * Tier 1 resmi yapay zeka laboratuvarları, araştırma kurumları ve açık kaynak barındırıcıları.
 */
const TIER1_PRIMARY_DOMAINS = [
  "openai.com",
  "anthropic.com",
  "deepmind.google",
  "blog.google",
  "ai.google.dev",
  "research.google",
  "developers.googleblog.com",
  "ai.meta.com",
  "engineering.fb.com",
  "about.fb.com",
  "llama.com",
  "nvidia.com",
  "developer.nvidia.com",
  "blogs.nvidia.com",
  "nvidianews.nvidia.com",
  "microsoft.com",
  "blogs.microsoft.com",
  "azure.microsoft.com",
  "apple.com",
  "machinelearning.apple.com",
  "aws.amazon.com",
  "aboutamazon.com",
  "deepseek.com",
  "mistral.ai",
  "x.ai",
  "cohere.com",
  "perplexity.ai",
  "cursor.com",
  "vercel.com",
  "cloudflare.com",
  "blog.cloudflare.com",
  "huggingface.co",
  "github.com",
  "github.blog",
  "github.io",
  "arxiv.org",
  "alphaxiv.org",
  "openreview.net",
  "stability.ai",
  "bfl.ai",
  "blackforestlabs.ai",
  "runwayml.com",
  "elevenlabs.io",
  "midjourney.com",
  "replicate.com",
  "comfy.org",
  "qwen.ai",
  "qwenlm.github.io",
  "langchain.com",
  "blog.langchain.dev",
  "ollama.com",
  "vllm.ai",
  "pytorch.org",
  "stanford.edu",
  "mit.edu",
  "berkeley.edu",
  "cmu.edu",
];

const NON_CONTENT_PATH_PATTERNS = [
  /\/(login|signin|sign-in|signup|sign-up|register|subscribe|pricing|privacy|terms|cookie|contact|about|careers|jobs|advertise|newsletter|author|tag|category|search)\b/i,
  /\.(css|js|ico|svg|woff2?|ttf|eot|xml|json|rss|atom|zip|tar|gz|dmg|exe)(\?|$)/i,
];

const BAD_IMAGE_URL_PATTERNS = [
  /\.svg(\?|$)/i,
  /\.ico(\?|$)/i,
  /^data:/i,
  /favicon/i,
  /apple-touch-icon/i,
  /sprite/i,
  /avatar/i,
  /gravatar/i,
  /shields\.io/i,
  /badge/i,
  /pixel/i,
  /tracker/i,
  /analytics/i,
  /doubleclick/i,
  /googlesyndication/i,
  /1x1/i,
  /spacer/i,
  /blank\./i,
  /logo[-_.]?(small|icon|mini|mark)/i,
];

function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function hostMatchesList(host: string, list: string[]): boolean {
  if (!host) return false;
  return list.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function isThirdPartyPressUrl(rawUrl: string): boolean {
  const host = extractHostname(rawUrl);
  if (!host) return true;
  return hostMatchesList(host, THIRD_PARTY_PRESS_DOMAINS);
}

export function isTier1PrimaryUrl(rawUrl: string): boolean {
  const host = extractHostname(rawUrl);
  if (!host) return false;
  return hostMatchesList(host, TIER1_PRIMARY_DOMAINS);
}

/**
 * Telif kuralı: Birincil kaynak (Tier 1 laboratuvar, arXiv, HF, GitHub veya 3. parti basın olmayan
 * resmi proje ana sayfası) dışındaki hiçbir siteden görsel alınmaz.
 */
export function isPrimaryMediaAllowedPage(pageUrl: string, imageUrl: string): boolean {
  if (!pageUrl || !imageUrl) return false;
  if (isThirdPartyPressUrl(pageUrl)) return false;
  if (isThirdPartyPressUrl(imageUrl)) return false;
  if (BAD_IMAGE_URL_PATTERNS.some((re) => re.test(imageUrl))) return false;
  return /^https?:\/\//i.test(imageUrl);
}

function resolveAbsoluteUrl(href: string, baseUrl: string): string | null {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("#") || /^(mailto:|javascript:|tel:)/i.test(trimmed)) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    resolved.hash = "";
    // Tracking parametrelerini temizle
    for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "fbclid", "gclid"]) {
      resolved.searchParams.delete(key);
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function classifyPrimaryLink(url: string): { kind: PrimaryLinkKind; priority: number } | null {
  const host = extractHostname(url);
  if (!host) return null;
  if (NON_CONTENT_PATH_PATTERNS.some((re) => re.test(url))) return null;

  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be") {
    if (/(\/watch\?v=|youtu\.be\/|\/shorts\/|\/live\/)/i.test(url)) {
      return { kind: "youtube", priority: 65 };
    }
    return null;
  }

  if (isThirdPartyPressUrl(url)) return null;

  if (host === "github.com") {
    const pathname = new URL(url).pathname.replace(/^\/+|\/+$/g, "");
    const segs = pathname.split("/").filter(Boolean);
    // En az org/repo formatı olsun (örn. github.com/owner/repo)
    if (segs.length >= 2 && !["topics", "explore", "features", "pricing", "login", "sponsors", "orgs"].includes(segs[0])) {
      return { kind: "github", priority: 100 };
    }
    return null;
  }

  if (host === "arxiv.org" || host.endsWith(".arxiv.org")) {
    if (/\/(abs|html|pdf)\/\d{4}\.\d+/i.test(url)) {
      return { kind: "arxiv", priority: 98 };
    }
    return null;
  }

  if (host === "alphaxiv.org" || host.endsWith(".alphaxiv.org")) {
    return { kind: "alphaxiv", priority: 96 };
  }

  if (host === "huggingface.co") {
    const pathname = new URL(url).pathname.replace(/^\/+|\/+$/g, "");
    if (pathname && !["login", "join", "pricing", "docs"].includes(pathname.split("/")[0])) {
      return { kind: "huggingface", priority: 95 };
    }
    return null;
  }

  if (isTier1PrimaryUrl(url)) {
    return { kind: "official_site", priority: 90 };
  }

  if (/(\/docs\/|docs\.|paper|research|blog|release|model|bench|demo|project)/i.test(url)) {
    return { kind: "docs", priority: 75 };
  }

  return { kind: "official_site", priority: 55 };
}

function cleanText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

interface ParsedPageResult {
  url: string;
  finalUrl: string;
  title: string;
  text: string;
  links: Array<PrimaryLink & { priority: number }>;
  media: PrimaryMediaAsset[];
}

async function fetchAndParsePage(
  rawUrl: string,
  sourceLabelHint?: string
): Promise<ParsedPageResult | null> {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return null;
  // PDF yerine arXiv abs/html sayfasına yönlendir
  let targetUrl = rawUrl.trim();
  const arxivPdfMatch = targetUrl.match(/^https?:\/\/arxiv\.org\/pdf\/(\d{4}\.\d+(?:v\d+)?)(?:\.pdf)?/i);
  if (arxivPdfMatch) {
    targetUrl = `https://arxiv.org/abs/${arxivPdfMatch[1]}`;
  }
  if (/\.(pdf|zip|png|jpg|jpeg|webp|gif|mp4|webm)(\?|$)/i.test(targetUrl)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(targetUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; SuperZekaClubResearcher/2.1; +https://superzeka.club)",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        "Accept-Language": "en-US,en;q=0.9,tr;q=0.8",
      },
    });

    if (!res.ok) return null;
    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return null;
    }

    const finalUrl = res.url || targetUrl;
    const html = (await res.text()).slice(0, MAX_HTML_BYTES);
    if (html.length < 250) return null;

    const { document } = parseHTML(html);
    const pageHost = extractHostname(finalUrl);
    const sourceName = sourceLabelHint?.trim() || pageHost || "Resmi Kaynak";

    // 1) Birincil proje linklerini çıkar (Readability DOM'u değiştirmeden önce)
    const linkMap = new Map<string, PrimaryLink & { priority: number }>();
    const anchors = Array.from(document.querySelectorAll("a[href]"));

    for (const anchor of anchors) {
      const href = anchor.getAttribute("href") ?? "";
      const absUrl = resolveAbsoluteUrl(href, finalUrl);
      if (!absUrl || absUrl === finalUrl) continue;

      const absHost = extractHostname(absUrl);
      // Aynı üçüncü parti sitenin kendi iç navigasyon linklerini alma
      if (absHost === pageHost && isThirdPartyPressUrl(finalUrl)) continue;

      const classified = classifyPrimaryLink(absUrl);
      if (!classified) continue;

      const anchorText = (anchor.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 90);
      const bonus =
        /(github|repo|code|paper|arxiv|hugging\s*face|demo|official|announcement|blog|benchmark|weights|docs)/i.test(
          anchorText
        )
          ? 12
          : 0;

      const prev = linkMap.get(absUrl);
      const priority = classified.priority + bonus;
      if (!prev || priority > prev.priority) {
        linkMap.set(absUrl, {
          label: anchorText || absHost,
          url: absUrl,
          kind: classified.kind,
          priority,
        });
      }
    }

    // 2) Resmi medya çıkarımı — YALNIZCA birincil kaynak sayfalarından (3. parti basın kesinlikle yasak!)
    const media: PrimaryMediaAsset[] = [];
    const seenImgUrls = new Set<string>();

    if (!isThirdPartyPressUrl(finalUrl)) {
      const addMediaCandidate = (
        rawImg: string | null | undefined,
        caption: string,
        isOfficialHero: boolean
      ) => {
        if (!rawImg) return;
        const absImg = resolveAbsoluteUrl(rawImg, finalUrl);
        if (!absImg || seenImgUrls.has(absImg)) return;
        if (!isPrimaryMediaAllowedPage(finalUrl, absImg)) return;
        // GitHub repo'larında otomatik opengraph avatar kartlarını yalnızca alternatif yoksa kullan
        seenImgUrls.add(absImg);
        media.push({
          imageUrl: absImg,
          caption: caption.replace(/\s+/g, " ").trim().slice(0, 180) || `${sourceName} resmi görseli`,
          sourceName,
          sourceUrl: finalUrl,
          isOfficialHero,
        });
      };

      // og:image / twitter:image
      const ogImage =
        document.querySelector('meta[property="og:image"]')?.getAttribute("content") ??
        document.querySelector('meta[name="twitter:image"]')?.getAttribute("content") ??
        document.querySelector('meta[property="og:image:secure_url"]')?.getAttribute("content");
      const ogTitle =
        document.querySelector('meta[property="og:title"]')?.getAttribute("content") ??
        document.querySelector("title")?.textContent ??
        sourceName;

      // arXiv/GitHub avatar gibi jenerik og:image'ları filtrele; resmi blog/proje hero'ları koru
      if (
        ogImage &&
        !/opengraph\.githubassets\.com/i.test(ogImage) &&
        !/arxiv\.org\/static/i.test(ogImage)
      ) {
        addMediaCandidate(ogImage, `${ogTitle} — Resmi Lansman Görseli`, true);
      }

      // <figure> ve ana içerik <img> etiketleri (grafik/diyagram/benchmark)
      const imgNodes = Array.from(
        document.querySelectorAll("article img, main img, figure img, .markdown-body img")
      ).slice(0, 25);

      for (const img of imgNodes) {
        if (media.length >= 4) break;
        const src =
          img.getAttribute("src") ??
          img.getAttribute("data-src") ??
          img.getAttribute("data-original");
        if (!src) continue;

        const w = Number(img.getAttribute("width") ?? 0);
        const h = Number(img.getAttribute("height") ?? 0);
        if ((w > 0 && w < 380) || (h > 0 && h < 200)) continue;

        const figure = img.closest("figure");
        const figCaption =
          figure?.querySelector("figcaption")?.textContent ??
          img.getAttribute("alt") ??
          "";
        addMediaCandidate(
          src,
          figCaption || `${sourceName} teknik grafik / görsel`,
          media.length === 0
        );
      }
    }

    // 3) Readability ile temiz ana metin çıkar
    const reader = new Readability(document as unknown as Document);
    const article = reader.parse();
    const extractedTitle = (
      article?.title ||
      document.querySelector("title")?.textContent ||
      ""
    ).trim();
    const bodyText = cleanText(article?.textContent ?? "");

    return {
      url: targetUrl,
      finalUrl,
      title: extractedTitle,
      text: bodyText,
      links: Array.from(linkMap.values()).sort((a, b) => b.priority - a.priority),
      media,
    };
  } catch (err) {
    console.warn(
      `[researcher] Sayfa okunamadı (${targetUrl}): ${
        err instanceof Error ? err.message : "hata"
      }`
    );
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface GeminiGroundingApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
    };
  }>;
  error?: { code?: number; message?: string };
}

interface GroundingParsedPayload {
  summary?: string;
  benchmarks_and_numbers?: string[];
  technical_methodology?: string[];
  limitations_and_risks?: string[];
  official_urls?: string[];
  youtube_demo_url?: string | null;
  candidate_tool?: {
    name?: string;
    maker?: string;
    url?: string;
    tagline?: string;
    category?: string;
    pricing?: string;
    is_open_weights?: boolean;
  } | null;
}

function normalizeToolCategory(
  raw: string | undefined
): DiscoveredToolCandidate["category"] {
  const lower = (raw ?? "").toLocaleLowerCase("tr-TR");
  if (lower.includes("kod") || lower.includes("code") || lower.includes("dev")) return "Kod";
  if (lower.includes("görsel") || lower.includes("image") || lower.includes("design")) return "Görsel";
  if (lower.includes("ses") || lower.includes("video") || lower.includes("audio")) return "Ses & Video";
  if (lower.includes("üretken") || lower.includes("agent") || lower.includes("workflow")) return "Üretkenlik";
  return "Sohbet";
}

function normalizeToolPricing(
  raw: string | undefined
): DiscoveredToolCandidate["pricing"] {
  const lower = (raw ?? "").toLocaleLowerCase("tr-TR");
  if (lower.includes("ücretsiz") || lower.includes("free") || lower.includes("open")) return "Ücretsiz";
  if (lower.includes("ücretli") || lower.includes("paid")) return "Ücretli";
  return "Freemium";
}

/**
 * Mevcut GEMINI_API_KEY ile Gemini Google Search Grounding (`tools: [{ google_search: {} }]`)
 * çalıştırır. Kota/model/ağ hatasında ASLA pipeline'ı kırmaz; null + hata notu döner.
 */
async function runGeminiWebGrounding(params: {
  topicTitle: string;
  sourceName: string;
  originalUrl: string;
  existingSummary: string;
  knownLinks: string[];
}): Promise<{
  ok: boolean;
  model: string | null;
  error: string | null;
  summary: string;
  benchmarksAndNumbers: string[];
  technicalMethodology: string[];
  limitationsAndRisks: string[];
  officialAnnouncementUrls: string[];
  youtubeDemoUrl: string | null;
  candidateTool: DiscoveredToolCandidate | null;
}> {
  const apiKey = await getEnv("GEMINI_API_KEY");
  if (!apiKey) {
    return {
      ok: false,
      model: null,
      error: "GEMINI_API_KEY tanımlı değil; grounding atlandı.",
      summary: "",
      benchmarksAndNumbers: [],
      technicalMethodology: [],
      limitationsAndRisks: [],
      officialAnnouncementUrls: [],
      youtubeDemoUrl: null,
      candidateTool: null,
    };
  }

  const customGroundingModel = await getEnv("AI_GROUNDING_MODEL");
  const modelCandidates = Array.from(
    new Set(
      [
        customGroundingModel?.trim() || "",
        "gemini-2.5-flash",
        "gemini-3.5-flash",
        "gemini-3.5-flash-lite",
      ].filter(Boolean)
    )
  );

  const prompt = `Sen SüperZeka.club'ın teknik araştırma uzmanısın. Google Search kullanarak aşağıdaki yapay zeka/teknoloji haberinin BİRİNCİL verilerini doğrula ve eksiklerini tamamla.

HABER BAŞLIĞI: ${params.topicTitle}
KAYNAK: ${params.sourceName} (${params.originalUrl})
MEVCUT ÖZET: ${params.existingSummary.slice(0, 700)}
BİLİNEN LİNKLER: ${params.knownLinks.slice(0, 5).join(", ") || "Yok"}

ARAŞTIRMA GÖREVİ:
1. Projenin resmi web sitesi, resmi duyuru blogu, GitHub deposu, arXiv/alphaXiv makalesi veya Hugging Face sayfasını bul.
2. Somut benchmark skorlarını, liderlik tablosu karşılaştırmalarını, parametre/bağlam uzunluğu/fiyat/hız gibi gerçek sayıları çıkar (uydurma yok!).
3. Teknik metodoloji / mimari çalışma prensibini ve bilinen kısıtları, donanım gereksinimlerini veya tartışmalı yönleri özetle.
4. Varsa resmi YouTube demo videosunu bul.
5. Haberde somut, yeni bir AI aracı/modeli/platformu tanıtılıyorsa "candidate_tool" alanını doldur, yoksa null bırak.

YALNIZCA aşağıdaki JSON formatında yanıt ver (başka açıklama yazma):
{
  "summary": "Türkçe 3-4 cümlelik somut araştırma özeti",
  "benchmarks_and_numbers": ["Somut sayı/benchmark 1", "Somut sayı/benchmark 2"],
  "technical_methodology": ["Mimari/yöntem bulgusu 1", "Mimari/yöntem bulgusu 2"],
  "limitations_and_risks": ["Kısıt/risk/maliyet bulgusu 1", "Kısıt/risk/maliyet bulgusu 2"],
  "official_urls": ["https://..."],
  "youtube_demo_url": null,
  "candidate_tool": null
}`;

  let lastError = "Grounding başarısız.";

  for (const model of modelCandidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GROUNDING_TIMEOUT_MS);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 2048,
          },
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as GeminiGroundingApiResponse;
      if (!res.ok || payload.error) {
        lastError = payload.error?.message || `HTTP ${res.status} (${model})`;
        console.warn(`[researcher] Gemini Grounding (${model}) başarısız: ${lastError}`);
        continue;
      }

      const candidate = payload.candidates?.[0];
      const parts = candidate?.content?.parts ?? [];
      const rawText =
        parts
          .filter((p) => !p.thought && typeof p.text === "string")
          .map((p) => p.text)
          .join("")
          .trim() ||
        parts
          .map((p) => p.text ?? "")
          .join("")
          .trim();

      // Grounding chunk'larından gerçek web URL'lerini topla
      const chunkUrls = (candidate?.groundingMetadata?.groundingChunks ?? [])
        .map((c) => c.web?.uri?.trim() ?? "")
        .filter((u) => /^https?:\/\//i.test(u) && !u.includes("vertexaisearch.cloud.google.com"));

      if (!rawText) {
        lastError = `Gemini Grounding (${model}) boş yanıt döndürdü.`;
        continue;
      }

      let parsed: GroundingParsedPayload = {};
      try {
        parsed = JSON.parse(cleanJsonPayload(rawText)) as GroundingParsedPayload;
      } catch {
        // JSON formatına tam uymasa bile düz metni özet olarak kurtar
        parsed = {
          summary: rawText.slice(0, 1200),
          official_urls: chunkUrls,
        };
      }

      const toStrList = (arr: unknown): string[] =>
        Array.isArray(arr)
          ? arr
              .filter((x): x is string => typeof x === "string" && x.trim().length > 4)
              .map((x) => x.trim().slice(0, 260))
              .slice(0, 8)
          : [];

      const officialUrls = Array.from(
        new Set([
          ...toStrList(parsed.official_urls).filter((u) => /^https?:\/\//i.test(u)),
          ...chunkUrls,
        ])
      )
        .filter((u) => !isThirdPartyPressUrl(u))
        .slice(0, 6);

      const ytCandidate =
        typeof parsed.youtube_demo_url === "string" &&
        /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(parsed.youtube_demo_url.trim())
          ? parsed.youtube_demo_url.trim()
          : null;

      let candidateTool: DiscoveredToolCandidate | null = null;
      if (
        parsed.candidate_tool &&
        typeof parsed.candidate_tool === "object" &&
        typeof parsed.candidate_tool.name === "string" &&
        parsed.candidate_tool.name.trim().length >= 2 &&
        typeof parsed.candidate_tool.url === "string" &&
        /^https?:\/\//i.test(parsed.candidate_tool.url.trim())
      ) {
        candidateTool = {
          name: parsed.candidate_tool.name.trim().slice(0, 80),
          maker: (parsed.candidate_tool.maker?.trim() || params.sourceName).slice(0, 80),
          url: parsed.candidate_tool.url.trim(),
          tagline: (parsed.candidate_tool.tagline?.trim() || params.topicTitle).slice(0, 180),
          category: normalizeToolCategory(parsed.candidate_tool.category),
          pricing: normalizeToolPricing(parsed.candidate_tool.pricing),
          isOpenWeights: Boolean(parsed.candidate_tool.is_open_weights),
        };
      }

      console.log(
        `[researcher] Gemini Grounding başarılı (${model}) — ${officialUrls.length} resmi URL, ${
          toStrList(parsed.benchmarks_and_numbers).length
        } sayısal bulgu.`
      );

      return {
        ok: true,
        model,
        error: null,
        summary: typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 1400) : "",
        benchmarksAndNumbers: toStrList(parsed.benchmarks_and_numbers),
        technicalMethodology: toStrList(parsed.technical_methodology),
        limitationsAndRisks: toStrList(parsed.limitations_and_risks),
        officialAnnouncementUrls: officialUrls,
        youtubeDemoUrl: ytCandidate,
        candidateTool,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Grounding ağ/timeout hatası";
      console.warn(`[researcher] Gemini Grounding (${model}) istisnası: ${lastError}`);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    model: null,
    error: lastError,
    summary: "",
    benchmarksAndNumbers: [],
    technicalMethodology: [],
    limitationsAndRisks: [],
    officialAnnouncementUrls: [],
    youtubeDemoUrl: null,
    candidateTool: null,
  };
}

function hasStrongNumericSignals(text: string): boolean {
  const matches = text.match(/\b(\d+(?:[.,]\d+)?\s*(%|ms|gb|tb|mb|b|m|k|x|fps|tok\/s|tokens?|\$))/gi);
  return (matches?.length ?? 0) >= 4;
}

/**
 * Web Taramalı Araştırma Ajanı (`research_topic` motoru):
 * 1) Kaynak HTML'i okuyup birincil proje linklerini (GitHub, arXiv, alphaXiv, HF, resmi site, YouTube) çıkarır.
 * 2) En alakalı 2 birincil sayfayı 1-adım takip ederek Readability ile okur.
 * 3) Tier 1 resmi duyuru değilse veya benchmark/sayısal veri zayıfsa mevcut GEMINI_API_KEY ile
 *    Gemini Google Search Grounding çalıştırır (hata durumunda zarifçe link takibiyle devam eder).
 * 4) Yalnızca birincil kaynaklardan (3. parti basın ASLA değil) resmi medya URL'lerini toplar.
 */
export async function researchTopic(
  input: ResearchTopicInput
): Promise<ResearchDossier> {
  const originalUrl = (input.url ?? "").trim();
  const originalSourceName = (input.source_name ?? "Kaynak").trim() || "Kaynak";
  const isOriginalTier1Primary =
    isTier1PrimaryUrl(originalUrl) || (input.tier === 1 && !isThirdPartyPressUrl(originalUrl));

  const fetchedPrimaryUrls: string[] = [];
  const excerptBlocks: string[] = [];
  const primaryLinkMap = new Map<string, PrimaryLink & { priority: number }>();
  const officialMediaMap = new Map<string, PrimaryMediaAsset>();
  let youtubeDemoUrl: string | null = null;

  const mergeLinks = (links: Array<PrimaryLink & { priority: number }>) => {
    for (const link of links) {
      if (link.kind === "youtube") {
        if (!youtubeDemoUrl) youtubeDemoUrl = link.url;
      }
      const prev = primaryLinkMap.get(link.url);
      if (!prev || link.priority > prev.priority) {
        primaryLinkMap.set(link.url, link);
      }
    }
  };

  const mergeMedia = (assets: PrimaryMediaAsset[]) => {
    for (const asset of assets) {
      if (!officialMediaMap.has(asset.imageUrl) && officialMediaMap.size < 4) {
        officialMediaMap.set(asset.imageUrl, asset);
      }
    }
  };

  // A) Orijinal haber sayfasını (+ varsa kümedeki en yüksek öncelikli 1 ek kaynağı) parse et
  const seedUrls = Array.from(
    new Set([
      ...(originalUrl ? [originalUrl] : []),
      ...(Array.isArray(input.related_urls) ? input.related_urls : []),
    ])
  )
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, 2);

  const seedPages = await Promise.all(
    seedUrls.map((u, idx) =>
      fetchAndParsePage(u, idx === 0 ? originalSourceName : undefined)
    )
  );

  for (const page of seedPages) {
    if (!page) continue;
    fetchedPrimaryUrls.push(page.finalUrl);
    mergeLinks(page.links);
    mergeMedia(page.media);

    if (page.text.length >= 160) {
      excerptBlocks.push(
        `[KAYNAK SAYFA: ${page.finalUrl}]\n${page.title ? `Başlık: ${page.title}\n` : ""}${page.text.slice(0, 2400)}`
      );
    }
  }

  // B) 1-Adım Birincil Kaynak Takibi: En alakalı 2 birincil proje sayfasını doğrudan oku
  const alreadyFetched = new Set(
    [...seedUrls, ...fetchedPrimaryUrls].map((u) => u.replace(/\/+$/, "").toLowerCase())
  );

  const hopCandidates = Array.from(primaryLinkMap.values())
    .filter((l) => l.kind !== "youtube")
    .filter((l) => !alreadyFetched.has(l.url.replace(/\/+$/, "").toLowerCase()))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 4);

  let hopsRead = 0;
  for (const candidate of hopCandidates) {
    if (hopsRead >= 2) break;
    const hopped = await fetchAndParsePage(candidate.url, candidate.label);
    if (!hopped) continue;

    hopsRead += 1;
    fetchedPrimaryUrls.push(hopped.finalUrl);
    mergeMedia(hopped.media);

    // Birincil sayfadaki YouTube demo / GitHub / arXiv linklerini de ekle
    mergeLinks(
      hopped.links.filter((l) =>
        ["github", "arxiv", "alphaxiv", "huggingface", "youtube"].includes(l.kind)
      )
    );

    if (hopped.text.length >= 140) {
      excerptBlocks.push(
        `[BİRİNCİL KAYNAK TAKİBİ (${candidate.kind.toUpperCase()}): ${hopped.finalUrl}]\n${
          hopped.title ? `Başlık: ${hopped.title}\n` : ""
        }${hopped.text.slice(0, 2600)}`
      );
    }
  }

  let combinedExcerpt = excerptBlocks.join("\n\n---\n\n");
  if (!combinedExcerpt.trim()) {
    const fallbackSummaries = [
      ...(input.summary ? [`${originalSourceName}: ${input.summary}`] : []),
      ...(Array.isArray(input.combined_summaries) ? input.combined_summaries : []),
    ];
    combinedExcerpt = fallbackSummaries.join("\n\n");
  }

  // C) Canlı Web Taraması (Gemini Google Search Grounding)
  // Kaynak Tier 1 resmi duyuru değilse VEYA elde edilen birincil metin/sayısal veri zayıfsa çalıştır.
  const shouldRunGrounding =
    !isOriginalTier1Primary ||
    combinedExcerpt.length < 2200 ||
    !hasStrongNumericSignals(combinedExcerpt);

  let groundingUsed = false;
  let groundingModel: string | null = null;
  let groundingError: string | null = null;
  let groundingSummary = "";
  let benchmarksAndNumbers: string[] = [];
  let technicalMethodology: string[] = [];
  let limitationsAndRisks: string[] = [];
  let officialAnnouncementUrls: string[] = [];
  let candidateTool: DiscoveredToolCandidate | null = null;

  if (shouldRunGrounding) {
    const grounding = await runGeminiWebGrounding({
      topicTitle: input.title,
      sourceName: originalSourceName,
      originalUrl,
      existingSummary: `${input.summary ?? ""}\n${combinedExcerpt.slice(0, 900)}`,
      knownLinks: Array.from(primaryLinkMap.keys()),
    });

    groundingUsed = grounding.ok;
    groundingModel = grounding.model;
    groundingError = grounding.error;
    groundingSummary = grounding.summary;
    benchmarksAndNumbers = grounding.benchmarksAndNumbers;
    technicalMethodology = grounding.technicalMethodology;
    limitationsAndRisks = grounding.limitationsAndRisks;
    officialAnnouncementUrls = grounding.officialAnnouncementUrls;
    candidateTool = grounding.candidateTool;

    if (!youtubeDemoUrl && grounding.youtubeDemoUrl) {
      youtubeDemoUrl = grounding.youtubeDemoUrl;
    }

    // Grounding'in bulduğu yeni resmi URL'leri primaryLinks'e ekle ve henüz medya yoksa ilk resmi sayfadan medya dene
    for (const gUrl of grounding.officialAnnouncementUrls) {
      const classified = classifyPrimaryLink(gUrl);
      if (classified && !primaryLinkMap.has(gUrl)) {
        primaryLinkMap.set(gUrl, {
          label: extractHostname(gUrl),
          url: gUrl,
          kind: classified.kind,
          priority: classified.priority,
        });
      }
    }

    if (officialMediaMap.size === 0 && grounding.officialAnnouncementUrls.length > 0) {
      const firstOfficial = grounding.officialAnnouncementUrls.find(
        (u) => !alreadyFetched.has(u.replace(/\/+$/, "").toLowerCase())
      );
      if (firstOfficial) {
        const officialPage = await fetchAndParsePage(firstOfficial);
        if (officialPage) {
          fetchedPrimaryUrls.push(officialPage.finalUrl);
          mergeMedia(officialPage.media);
          if (officialPage.text.length >= 160 && combinedExcerpt.length < MAX_PRIMARY_EXCERPT_CHARS) {
            combinedExcerpt = `${combinedExcerpt}\n\n---\n\n[GROUNDING RESMİ SAYFA: ${officialPage.finalUrl}]\n${officialPage.text.slice(0, 2000)}`;
          }
        }
      }
    }
  }

  const finalPrimaryLinks: PrimaryLink[] = Array.from(primaryLinkMap.values())
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 6)
    .map(({ label, url, kind }) => ({ label, url, kind }));

  const finalOfficialMedia = Array.from(officialMediaMap.values()).slice(0, 3);

  return {
    topicTitle: input.title,
    originalUrl,
    originalSourceName,
    isOriginalTier1Primary,
    fetchedPrimaryUrls: Array.from(new Set(fetchedPrimaryUrls)).slice(0, 6),
    primaryLinks: finalPrimaryLinks,
    youtubeDemoUrl,
    officialMedia: finalOfficialMedia,
    primarySourceExcerpt: combinedExcerpt.slice(0, MAX_PRIMARY_EXCERPT_CHARS),
    groundingUsed,
    groundingModel,
    groundingError,
    groundingSummary,
    benchmarksAndNumbers,
    technicalMethodology,
    limitationsAndRisks,
    officialAnnouncementUrls,
    candidateTool,
    researchedAt: new Date().toISOString(),
  };
}
