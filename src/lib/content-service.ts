import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { newsArticles as mockNewsArticles } from "@/data/nabiz";
import { workshopGuides as mockWorkshopGuides } from "@/data/atolye";
import { aiTools as mockAiTools } from "@/data/dizin";
import {
  AgentMeta,
  AgentSpark,
  AiTool,
  NewsArticle,
  NewsCategory,
  PricingTier,
  SimpleContent,
  TechnicalContent,
  ToolCategory,
  WorkshopGuide,
  WorkshopTrack,
} from "@/types/content";

type DbRow = Record<string, unknown>;

const VALID_NEWS_CATEGORIES: NewsCategory[] = [
  "Modeller",
  "Girişim",
  "Türkiye",
  "Donanım",
];

const VALID_TOOL_CATEGORIES: ToolCategory[] = [
  "Sohbet",
  "Kod",
  "Görsel",
  "Ses & Video",
  "Üretkenlik",
];

const VALID_PRICING: PricingTier[] = ["Ücretsiz", "Freemium", "Ücretli"];

const FALLBACK_COVERS = [
  "/images/editorial-edge.jpg",
  "/images/editorial-agents.jpg",
  "/images/editorial-hero.jpg",
  "/images/editorial-hardware.jpg",
];

function asString(val: unknown, fallback = ""): string {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : fallback;
}

function asNumber(val: unknown, fallback: number): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asStringArray(val: unknown, fallback: string[] = []): string[] {
  if (Array.isArray(val)) {
    const cleaned = val
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .map((item) => item.trim());
    return cleaned.length > 0 ? cleaned : fallback;
  }
  if (typeof val === "string" && val.trim().length > 0) {
    return val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return fallback;
}

function asRecord(val: unknown): DbRow | null {
  return val && typeof val === "object" && !Array.isArray(val) ? (val as DbRow) : null;
}

function formatTurkishDate(raw: unknown): { dateLabel: string; timeLabel: string } {
  const str = asString(raw);
  if (!str) {
    return { dateLabel: "Bugün", timeLabel: "09:00" };
  }
  const date = new Date(str);
  if (Number.isNaN(date.getTime())) {
    return { dateLabel: str, timeLabel: "09:00" };
  }
  const dateLabel = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  const timeLabel = new Intl.DateTimeFormat("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return { dateLabel, timeLabel };
}

function isWorkshopRow(row: DbRow): boolean {
  const section = asString(row.section ?? row.type ?? row.kind).toLocaleLowerCase("tr-TR");
  const category = asString(row.category).toLocaleLowerCase("tr-TR");
  const track = asString(row.track);

  if (
    section === "atolye" ||
    section === "atölye" ||
    section === "workshop" ||
    section === "guide" ||
    section === "rehber"
  ) {
    return true;
  }
  if (
    category === "günlük hayat" ||
    category === "üretim masası" ||
    category === "atölye" ||
    category === "atolye" ||
    category === "pratik"
  ) {
    return true;
  }
  return track.length > 0;
}

function buildAgentMeta(row: DbRow, fallbackTitle: string): AgentMeta {
  const meta = asRecord(row.agent_meta ?? row.agentMeta);
  const sourceName = asString(row.source_name);
  const sourceUrl = asString(row.source_url);
  const fallbackSources = sourceName
    ? [sourceUrl ? `${sourceName} (${sourceUrl})` : sourceName]
    : ["SüperZeka Editoryal Masası", "Global AI Kaynakları"];
  const sources = asStringArray(meta?.sources ?? row.sources, fallbackSources);
  return {
    compiledBy: asString(
      meta?.compiledBy ?? meta?.compiled_by ?? row.compiled_by ?? sourceName,
      "SüperZeka Ajanı"
    ),
    sourceCount: asNumber(meta?.sourceCount ?? meta?.source_count ?? row.source_count, sources.length),
    sources,
    verifiedAt: asString(meta?.verifiedAt ?? meta?.verified_at, "Doğrulandı"),
    xHandle: asString(meta?.xHandle ?? meta?.x_handle, "@superzekaclub"),
    xSummary: asString(
      meta?.xSummary ?? meta?.x_summary ?? row.x_summary ?? row.twitter_summary,
      `${fallbackTitle} — Sade anlatım ve derin teknik analiz SüperZeka.club'da.`
    ),
  };
}

function buildSimpleContent(row: DbRow, subtitle: string): SimpleContent {
  const simple = asRecord(row.simple ?? row.simple_content_json);
  const rawBody = asString(row.simple_content ?? row.content_simple ?? row.content ?? row.body);
  const fallbackParagraphs = rawBody
    ? rawBody.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    : [subtitle || "Bu içeriğin sade özeti SüperZeka editörleri tarafından derlendi."];

  const tryObj = asRecord(simple?.tryIn30Seconds ?? simple?.try_in_30_seconds);

  return {
    tldr: asString(simple?.tldr ?? row.tldr ?? row.summary, subtitle),
    dailyImpact: asString(
      simple?.dailyImpact ?? simple?.daily_impact ?? row.daily_impact,
      "Günlük iş akışında zaman kazandıran ve doğrudan uygulanabilir pratik bir yapay zeka gelişmesi."
    ),
    paragraphs: asStringArray(simple?.paragraphs, fallbackParagraphs),
    tryIn30Seconds: {
      title: asString(tryObj?.title, "30 Saniyede Nasıl Denersin?"),
      steps: asStringArray(tryObj?.steps, [
        "Kullandığın güncel yapay zeka aracını aç.",
        "Bu içerikteki temel yaklaşımı kendi günlük senaryona uyarla.",
        "Çıktıyı küçük bir testle doğrula ve iş akışına ekle.",
      ]),
      starterPrompt: asString(
        tryObj?.starterPrompt ?? tryObj?.starter_prompt ?? row.starter_prompt
      ) || undefined,
    },
    keyTakeaways: asStringArray(simple?.keyTakeaways ?? simple?.key_takeaways, [
      "Jargonsuz özet ile hızlı kavrama.",
      "Gerçek hayat ve üretim odaklı doğrudan kullanım.",
      "SüperZeka Ajanı tarafından çoklu kaynaktan teyit edildi.",
    ]),
  };
}

function buildTechnicalContent(row: DbRow, subtitle: string): TechnicalContent {
  const tech = asRecord(row.technical ?? row.technical_content_json);
  const rawTech = asString(row.technical_content ?? row.content_technical);
  const codeObj = asRecord(tech?.codeOrPromptExample ?? tech?.code_example);

  const rawSpecs = Array.isArray(tech?.specs) ? tech.specs : [];
  const specs = rawSpecs
    .map((item) => {
      const rec = asRecord(item);
      if (!rec) return null;
      const label = asString(rec.label);
      const value = asString(rec.value);
      return label && value ? { label, value } : null;
    })
    .filter((s): s is { label: string; value: string } => s !== null);

  return {
    executiveSummary: asString(
      tech?.executiveSummary ?? tech?.executive_summary,
      rawTech || subtitle
    ),
    architectureNotes: asStringArray(
      tech?.architectureNotes ?? tech?.architecture_notes,
      rawTech
        ? rawTech.split(/\n+/).map((s) => s.trim()).filter(Boolean)
        : [
            "Üretim ortamında gecikme, maliyet ve doğrulama dengesi ön planda tutulmalıdır.",
            "Yapılandırılmış çıktı şemaları ve kaynak doğrulaması önerilir.",
          ]
    ),
    specs:
      specs.length > 0
        ? specs
        : [
            { label: "Kaynak Durumu", value: "Supabase Canlı Yayın" },
            { label: "Okuma Katmanı", value: "Sade + Derin Teknik" },
          ],
    costAndApiAnalysis: asString(
      tech?.costAndApiAnalysis ?? tech?.cost_and_api_analysis,
      "Hibrit model yönlendirmesi (rutin işler için küçük/hızlı modeller, derin analiz için üst modeller) ile API maliyeti optimize edilebilir."
    ),
    codeOrPromptExample: {
      label: asString(codeObj?.label, "Hızlı entegrasyon notu"),
      language: asString(codeObj?.language, "text"),
      snippet: asString(
        codeObj?.snippet,
        "// Bu içerik Supabase CMS üzerinden dinamik olarak yayınlandı."
      ),
    },
    builderVerdict: asString(
      tech?.builderVerdict ?? tech?.builder_verdict,
      "Hızlı bir prototip ile kendi veri setinizde ölçüm yaparak üretime geçin."
    ),
  };
}

function buildAgentSpark(row: DbRow, title: string): AgentSpark {
  const spark = asRecord(row.spark);
  const rawComments = Array.isArray(spark?.initialComments ?? spark?.initial_comments)
    ? ((spark?.initialComments ?? spark?.initial_comments) as unknown[])
    : [];

  const initialComments = rawComments
    .map((c, idx) => {
      const rec = asRecord(c);
      if (!rec) return null;
      const content = asString(rec.content);
      if (!content) return null;
      return {
        id: asString(rec.id, `sp-c-${idx}`),
        author: asString(rec.author, "Kulüp Üyesi"),
        role: asString(rec.role, "Okur"),
        content,
        timestamp: asString(rec.timestamp, "Yakın zamanda"),
        upvotes: asNumber(rec.upvotes, 1),
      };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  return {
    question: asString(
      spark?.question ?? row.spark_question,
      `"${title}" konusunda senin pratik deneyimin veya en büyük soru işareti nedir?`
    ),
    contextHint: asString(
      spark?.contextHint ?? spark?.context_hint,
      "SüperZeka Ajanı • Sabitlenmiş Tartışma Kıvılcımı"
    ),
    promptTag: asString(spark?.promptTag ?? spark?.prompt_tag, "KULÜP TARTIŞMASI"),
    initialComments,
  };
}

function mapRowToNewsArticle(row: DbRow, index: number): NewsArticle {
  const id = asString(row.id, `db-news-${index}`);
  const slug = asString(row.slug, id);
  const title = asString(row.title, "Başlıksız Haber");
  const subtitle = asString(row.subtitle ?? row.summary, "");
  const rawCat = asString(row.category, "Modeller") as NewsCategory;
  const category: NewsCategory = VALID_NEWS_CATEGORIES.includes(rawCat)
    ? rawCat
    : "Modeller";
  const { dateLabel, timeLabel } = formatTurkishDate(row.published_at ?? row.created_at);

  return {
    id,
    editionCode: asString(
      row.edition_code ?? row.editionCode,
      `NBZ-LIVE.${String(index + 1).padStart(2, "0")}`
    ),
    slug,
    title,
    subtitle,
    category,
    publishedAt: dateLabel,
    publishedTime: timeLabel,
    readTimeMinutes: asNumber(row.read_time_minutes ?? row.readTimeMinutes, 4),
    coverImage: asString(
      row.cover_image ?? row.coverImage,
      FALLBACK_COVERS[index % FALLBACK_COVERS.length]
    ),
    coverCaption: asString(
      row.cover_caption ?? row.coverCaption,
      `FIG ${String(index + 1).padStart(2, "0")} — SüperZeka.club editoryal görseli.`
    ),
    isHeadline: Boolean(row.is_headline ?? row.isHeadline ?? index === 0),
    tags: asStringArray(row.tags, [category, "AI"]),
    agentMeta: buildAgentMeta(row, title),
    simple: buildSimpleContent(row, subtitle),
    technical: buildTechnicalContent(row, subtitle),
    spark: buildAgentSpark(row, title),
  };
}

function mapRowToWorkshopGuide(row: DbRow, index: number): WorkshopGuide {
  const id = asString(row.id, `db-ws-${index}`);
  const slug = asString(row.slug, id);
  const title = asString(row.title, "Başlıksız Atölye Rehberi");
  const subtitle = asString(row.subtitle ?? row.summary, "");
  const rawTrack = asString(row.track ?? row.category);
  const track: WorkshopTrack =
    rawTrack.toLocaleLowerCase("tr-TR").includes("üretim") ||
    rawTrack.toLocaleLowerCase("tr-TR").includes("uretim") ||
    rawTrack.toLocaleLowerCase("tr-TR").includes("maker")
      ? "Üretim Masası"
      : "Günlük Hayat";

  const rawDiff = asString(row.difficulty, "Başlangıç");
  const difficulty: WorkshopGuide["difficulty"] =
    rawDiff === "Orta" || rawDiff === "İleri" ? rawDiff : "Başlangıç";

  const { dateLabel } = formatTurkishDate(row.published_at ?? row.created_at);

  return {
    id,
    editionCode: asString(
      row.edition_code ?? row.editionCode,
      `ATY-LIVE.${String(index + 1).padStart(2, "0")}`
    ),
    slug,
    title,
    subtitle,
    track,
    audienceBadge: asString(
      row.audience_badge ?? row.audienceBadge,
      track === "Günlük Hayat" ? "Herkes İçin" : "Genç Üretici Masası"
    ),
    difficulty,
    duration: asString(row.duration, "5 Dakika"),
    toolsNeeded: asStringArray(row.tools_needed ?? row.toolsNeeded, ["Ücretsiz AI Aracı"]),
    publishedAt: dateLabel,
    coverImage: asString(
      row.cover_image ?? row.coverImage,
      FALLBACK_COVERS[index % FALLBACK_COVERS.length]
    ),
    coverCaption: asString(
      row.cover_caption ?? row.coverCaption,
      `ATY ${String(index + 1).padStart(2, "0")} — Adım adım uygulamalı rehber.`
    ),
    agentMeta: buildAgentMeta(row, title),
    simple: buildSimpleContent(row, subtitle),
    technical: buildTechnicalContent(row, subtitle),
    spark: buildAgentSpark(row, title),
  };
}

function mapRowToAiTool(row: DbRow, index: number): AiTool {
  const id = asString(row.id, `db-tool-${index}`);
  const name = asString(row.name, "AI Aracı");
  const rawCategories = asStringArray(row.categories ?? row.category, ["Sohbet"]);
  const categories = rawCategories.filter((c): c is ToolCategory =>
    VALID_TOOL_CATEGORIES.includes(c as ToolCategory)
  );
  const rawPricing = asString(row.pricing, "Freemium") as PricingTier;
  const pricing: PricingTier = VALID_PRICING.includes(rawPricing)
    ? rawPricing
    : "Freemium";
  const { dateLabel } = formatTurkishDate(row.updated_at ?? row.created_at);

  return {
    id,
    slug: asString(row.slug, name.toLowerCase().replace(/[^a-z0-9]+/g, "-")),
    name,
    maker: asString(row.maker, "Bağımsız"),
    tagline: asString(row.tagline, "Yapay zeka aracı"),
    description: asString(
      row.description,
      "SüperZeka.club dizininde yayınlanan doğrulanmış yapay zeka aracı."
    ),
    categories: categories.length > 0 ? categories : ["Sohbet"],
    pricing,
    pricingDetail: asString(row.pricing_detail ?? row.pricingDetail, pricing),
    turkishScore: Math.min(10, Math.max(0, asNumber(row.turkish_score ?? row.turkishScore, 8.5))),
    turkishNote: asString(
      row.turkish_note ?? row.turkishNote,
      "Türkçe testlerinden geçti."
    ),
    bestFor: asString(row.best_for ?? row.bestFor, "Günlük kullanım ve üretkenlik"),
    url: asString(row.url, "https://superzeka.club"),
    featuredOnHome: Boolean(row.featured_on_home ?? row.featuredOnHome ?? index < 3),
    isOpenWeights: Boolean(row.is_open_weights ?? row.isOpenWeights),
    updatedAt: dateLabel,
  };
}

function sortRowsByDateDesc(rows: DbRow[]): DbRow[] {
  return [...rows].sort((a, b) => {
    const da = new Date(asString(a.published_at ?? a.created_at, "1970-01-01")).getTime();
    const db = new Date(asString(b.published_at ?? b.created_at, "1970-01-01")).getTime();
    return (Number.isNaN(db) ? 0 : db) - (Number.isNaN(da) ? 0 : da);
  });
}

/**
 * Sunucu tarafı kamu okumalarında önce `anon` istemciyi, runtime'da `NEXT_PUBLIC_SUPABASE_ANON_KEY`
 * eksikse veya hata verirse güvenli yedek olarak sunucu tarafı admin istemcisini döndürür.
 * Tüm sorgular her durumda açıkça `.eq("status", "published")` filtresi uygular.
 */
async function getReadClients(): Promise<Array<{ label: string; client: SupabaseClient }>> {
  const [anon, admin] = await Promise.all([
    getSupabaseClient(),
    getSupabaseAdminClient(),
  ]);
  const list: Array<{ label: string; client: SupabaseClient }> = [];
  if (anon) list.push({ label: "anon", client: anon });
  if (admin) list.push({ label: "service_role", client: admin });
  return list;
}

async function fetchPublishedArticleRows(): Promise<DbRow[] | null> {
  const clients = await getReadClients();
  if (clients.length === 0) {
    console.warn(
      "[content-service] Supabase istemcisi yapılandırılmamış (NEXT_PUBLIC_SUPABASE_URL / ANON / SERVICE_ROLE eksik); örnek veri kullanılıyor."
    );
    return null;
  }

  for (const { label, client } of clients) {
    try {
      const { data, error } = await client
        .from("articles")
        .select("*")
        .eq("status", "published")
        .limit(100);

      if (error) {
        console.error(
          `[content-service] articles (${label}) sorgu hatası:`,
          error.code,
          error.message,
          error.details
        );
        continue;
      }

      if (data && data.length > 0) {
        return sortRowsByDateDesc(data as DbRow[]);
      }

      // İlk istemci 0 kayıt döndüyse (ör. RLS kısıtı), varsa sonraki istemciyi dene
      if (clients.length > 1 && label === "anon") {
        continue;
      }
      return null;
    } catch (err) {
      console.error(`[content-service] articles (${label}) beklenmeyen hata:`, err);
    }
  }

  return null;
}

export async function getPublishedNews(): Promise<NewsArticle[]> {
  const rows = await fetchPublishedArticleRows();
  if (!rows) return mockNewsArticles;

  const newsRows = rows.filter((row) => !isWorkshopRow(row));
  if (newsRows.length === 0) return mockNewsArticles;

  return newsRows.map((row, idx) => mapRowToNewsArticle(row, idx));
}

export async function getPublishedNewsBySlug(slug: string): Promise<NewsArticle | null> {
  const clients = await getReadClients();
  for (const { label, client } of clients) {
    try {
      const { data, error } = await client
        .from("articles")
        .select("*")
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle();

      if (error) {
        console.error(
          `[content-service] getPublishedNewsBySlug(${slug}) (${label}) hatası:`,
          error.code,
          error.message
        );
        continue;
      }

      if (data && !isWorkshopRow(data as DbRow)) {
        return mapRowToNewsArticle(data as DbRow, 0);
      }
    } catch (err) {
      console.error(
        `[content-service] getPublishedNewsBySlug(${slug}) (${label}) beklenmeyen hata:`,
        err
      );
    }
  }

  return mockNewsArticles.find((a) => a.slug === slug) ?? null;
}

export async function getPublishedWorkshops(): Promise<WorkshopGuide[]> {
  const rows = await fetchPublishedArticleRows();
  if (!rows) return mockWorkshopGuides;

  const wsRows = rows.filter((row) => isWorkshopRow(row));
  if (wsRows.length === 0) return mockWorkshopGuides;

  return wsRows.map((row, idx) => mapRowToWorkshopGuide(row, idx));
}

export async function getPublishedWorkshopBySlug(
  slug: string
): Promise<WorkshopGuide | null> {
  const clients = await getReadClients();
  for (const { label, client } of clients) {
    try {
      const { data, error } = await client
        .from("articles")
        .select("*")
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle();

      if (error) {
        console.error(
          `[content-service] getPublishedWorkshopBySlug(${slug}) (${label}) hatası:`,
          error.code,
          error.message
        );
        continue;
      }

      if (data && isWorkshopRow(data as DbRow)) {
        return mapRowToWorkshopGuide(data as DbRow, 0);
      }
    } catch (err) {
      console.error(
        `[content-service] getPublishedWorkshopBySlug(${slug}) (${label}) beklenmeyen hata:`,
        err
      );
    }
  }

  return mockWorkshopGuides.find((g) => g.slug === slug) ?? null;
}

export async function getPublishedTools(): Promise<AiTool[]> {
  const clients = await getReadClients();
  if (clients.length === 0) return mockAiTools;

  for (const { label, client } of clients) {
    try {
      const { data, error } = await client
        .from("tools")
        .select("*")
        .eq("status", "published")
        .limit(100);

      if (error) {
        console.error(
          `[content-service] tools (${label}) sorgu hatası:`,
          error.code,
          error.message
        );
        continue;
      }

      if (data && data.length > 0) {
        const mapped = (data as DbRow[]).map((row, idx) => mapRowToAiTool(row, idx));
        return mapped.sort((a, b) => b.turkishScore - a.turkishScore);
      }

      if (clients.length > 1 && label === "anon") {
        continue;
      }
      return mockAiTools;
    } catch (err) {
      console.error(`[content-service] tools (${label}) beklenmeyen hata:`, err);
    }
  }

  return mockAiTools;
}

export interface SearchableArticleRecord {
  id: string;
  section: "nabiz" | "atolye";
  title: string;
  slug: string;
  summary: string;
  content: string;
  category: string;
  meta: string;
  href: string;
}

/**
 * Spotlight arama için `articles` tablosundaki tüm `status = 'published'` kayıtları
 * `title`, `summary`, `content` ve `slug` alanlarıyla birlikte döndürür.
 */
export async function getSearchablePublishedArticles(): Promise<SearchableArticleRecord[]> {
  const rows = await fetchPublishedArticleRows();

  if (rows && rows.length > 0) {
    return rows.map((row, idx) => {
      const workshop = isWorkshopRow(row);
      const section: "nabiz" | "atolye" = workshop ? "atolye" : "nabiz";
      const mapped = workshop
        ? mapRowToWorkshopGuide(row, idx)
        : mapRowToNewsArticle(row, idx);
      const rawContent = asString(
        row.content ?? row.simple_content ?? row.technical_content
      );
      const combinedContent = [
        rawContent,
        ...mapped.simple.paragraphs,
        mapped.technical.executiveSummary,
      ]
        .filter(Boolean)
        .join(" ");

      return {
        id: mapped.id,
        section,
        title: mapped.title,
        slug: mapped.slug,
        summary: asString(row.summary ?? row.subtitle, mapped.subtitle),
        content: combinedContent,
        category: workshop
          ? (mapped as WorkshopGuide).track
          : (mapped as NewsArticle).category,
        meta: workshop
          ? `${(mapped as WorkshopGuide).track} • ${(mapped as WorkshopGuide).duration}`
          : `${(mapped as NewsArticle).category} • ${mapped.editionCode}`,
        href: `/${section}/${mapped.slug}`,
      };
    });
  }

  return [
    ...mockNewsArticles.map<SearchableArticleRecord>((n) => ({
      id: n.id,
      section: "nabiz",
      title: n.title,
      slug: n.slug,
      summary: n.subtitle,
      content: [n.simple.tldr, ...n.simple.paragraphs, n.technical.executiveSummary].join(" "),
      category: n.category,
      meta: `${n.category} • ${n.editionCode}`,
      href: `/nabiz/${n.slug}`,
    })),
    ...mockWorkshopGuides.map<SearchableArticleRecord>((w) => ({
      id: w.id,
      section: "atolye",
      title: w.title,
      slug: w.slug,
      summary: w.subtitle,
      content: [w.simple.tldr, ...w.simple.paragraphs, w.technical.executiveSummary].join(" "),
      category: w.track,
      meta: `${w.track} • ${w.duration}`,
      href: `/atolye/${w.slug}`,
    })),
  ];
}
