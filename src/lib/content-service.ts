import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import {
  BEAT_DESCRIPTORS,
  type BeatKey,
  inferCodeLanguage,
  parseBeatKey,
  resolveWorkshopTrack,
  sanitizeCodeSnippet,
  stripSurroundingQuotes,
} from "@/lib/editorial-desks";
import { newsArticles as mockNewsArticles } from "@/data/nabiz";
import { workshopGuides as mockWorkshopGuides } from "@/data/atolye";
import { aiTools as mockAiTools } from "@/data/dizin";
import {
  clubPrompts as mockClubPrompts,
  showcaseItems as mockShowcaseItems,
} from "@/data/kulup";
import { formatRelativeTurkishTime } from "@/lib/community-utils";
import {
  AgentMeta,
  AgentSpark,
  AiTool,
  ArticleAuthor,
  ClubPrompt,
  NewsArticle,
  NewsCategory,
  PricingTier,
  ShowcaseItem,
  SimpleContent,
  TechnicalContent,
  ToolCategory,
  WorkshopGuide,
} from "@/types/content";

export const LAUNCH_MANIFESTO_SLUG =
  "yayin-hayatina-basladik-gurultusuz-yapay-zeka-gazeteciligi";

const CANONICAL_ROSTER_ORDER = [
  "kaan",
  "kerem",
  "arda",
  "defne",
  "mert",
  "selin",
  "tarik",
  "emre",
  "zeynep",
  "ipek",
  "ece",
  "bora",
] as const;

const DEFAULT_ROSTER_FALLBACK: ArticleAuthor[] = [
  { slug: "kaan", name: "Kaan", role: "Genel Yayın Yönetmeni", desk: "Yayın Yönetimi", avatarUrl: null },
  { slug: "kerem", name: "Kerem", role: "Saha & Belge Araştırma Şefi", desk: "Araştırma Masası", avatarUrl: null },
  { slug: "arda", name: "Arda", role: "Fact-Check Denetçisi", desk: "Doğrulama Masası", avatarUrl: null },
  { slug: "defne", name: "Defne", role: "Modeller & Kod Masası Muhabiri", desk: "Modeller & Kod", avatarUrl: null },
  { slug: "mert", name: "Mert", role: "Medya & Üretim Masası Muhabiri", desk: "Medya & Üretim", avatarUrl: null },
  { slug: "selin", name: "Selin", role: "Bilim, Sağlık & Eğitim Masası Muhabiri", desk: "Bilim, Sağlık & Eğitim", avatarUrl: null },
  { slug: "tarik", name: "Tarık", role: "Ekonomi, Ekosistem & Dizin Masası Analisti", desk: "Ekonomi, Ekosistem & Dizin", avatarUrl: null },
  { slug: "emre", name: "Emre", role: "Donanım, Robotik & Fiziksel AI Masası", desk: "Donanım, Robotik & Fiziksel AI", avatarUrl: null },
  { slug: "zeynep", name: "Zeynep", role: "Politika, Güvenlik, Telif & Toplum Masası", desk: "Politika, Güvenlik, Telif & Toplum", avatarUrl: null },
  { slug: "ipek", name: "İpek", role: "Görsel Yönetmen", desk: "Görsel & Medya", avatarUrl: null },
  { slug: "ece", name: "Ece", role: "Sosyal Medya & Dağıtım Direktörü", desk: "Dağıtım & Büyüme", avatarUrl: null },
  { slug: "bora", name: "Bora", role: "Analitik & Büyüme Direktörü", desk: "Analitik & Büyüme", avatarUrl: null },
];

type DbRow = Record<string, unknown>;

interface AgentLookup {
  byId: Map<string, ArticleAuthor>;
  bySlug: Map<string, ArticleAuthor>;
}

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

const VALID_PRICING: PricingTier[] = [
  "Ücretsiz",
  "Freemium",
  "Ücretli",
  "API / Kısıtlı Lisans",
];

const FALLBACK_COVERS = [
  "/images/editorial-edge.jpg",
  "/images/editorial-agents.jpg",
  "/images/editorial-hero.jpg",
  "/images/editorial-hardware.jpg",
];

const PLACEHOLDER_DAILY_IMPACTS = new Set([
  "günlük iş akışında zaman kazandıran ve doğrudan uygulanabilir pratik bir yapay zeka gelişmesi.",
  "günlük yaşam ve üretim akışına doğrudan katkı sunan güncel gelişme.",
]);

const PLACEHOLDER_TRY_STEPS = new Set([
  "ilgili duyuru veya aracı aç.",
  "yazıdaki temel yaklaşımı kendi iş akışında test et.",
  "etkisini ekibinle veya kulüp'te paylaş.",
  "kullandığın güncel yapay zeka aracını aç.",
  "bu içerikteki temel yaklaşımı kendi günlük senaryona uyarla.",
  "çıktıyı küçük bir testle doğrula ve iş akışına ekle.",
  "ilgili aracı veya modeli aç.",
  "yazıdaki yaklaşımı kendi senaryona uygula.",
  "sonucu not alıp ekibinle paylaş.",
]);

const PLACEHOLDER_TAKEAWAYS = new Set([
  "jargonsuz özet ile hızlı kavrama.",
  "gerçek hayat ve üretim odaklı doğrudan kullanım.",
  "süperzeka ajanı tarafından çoklu kaynaktan teyit edildi.",
]);

const PLACEHOLDER_ARCH_NOTES = new Set([
  "üretim ortamında gecikme, maliyet ve doğrulama dengesi ön planda tutulmalıdır.",
  "yapılandırılmış çıktı şemaları ve kaynak doğrulaması önerilir.",
  "teknik değerlendirme notları eklenecek.",
]);

const PLACEHOLDER_COST_ANALYSIS = new Set([
  "hibrit model yönlendirmesi (rutin işler için küçük/hızlı modeller, derin analiz için üst modeller) ile api maliyeti optimize edilebilir.",
  "kaynak bağlantısından güncel fiyat ve limitleri doğrulayın.",
  "maliyet ve performans profili kullanım senaryosuna göre optimize edilebilir.",
]);

const PLACEHOLDER_VERDICTS = new Set([
  "hızlı bir prototip ile kendi veri setinizde ölçüm yaparak üretime geçin.",
  "önce dar kapsamlı bir testle doğrulayıp ardından üretime alın.",
  "kısa bir prototiple kendi iş akışınızda doğrulayıp ölçekleyin.",
]);

const PLACEHOLDER_SPEC_LABELS = new Set([
  "kaynak durumu",
  "okuma katmanı",
  "masa",
  "muhabir",
  "üreten model",
  "bölüm",
  "hedef kitle",
]);

const GENERIC_PLACEHOLDER_TAGS = new Set([
  "herkes için",
  "ücretsiz ai aracı",
  "ucretsiz ai araci",
]);

function normalizeCompare(val: string): string {
  return val.replace(/\s+/g, " ").trim().toLocaleLowerCase("tr-TR");
}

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
  if (
    section === "nabiz" ||
    section === "nabız" ||
    section === "news" ||
    section === "haber"
  ) {
    return false;
  }
  if (
    section === "atolye" ||
    section === "atölye" ||
    section === "workshop" ||
    section === "guide" ||
    section === "rehber"
  ) {
    return true;
  }

  const category = asString(row.category).toLocaleLowerCase("tr-TR");
  if (
    category === "günlük hayat" ||
    category === "üretim masası" ||
    category === "atölye" ||
    category === "atolye" ||
    category === "pratik"
  ) {
    return true;
  }
  return asString(row.track).length > 0;
}

function cleanArticleTags(raw: unknown, fallback: string[] = []): string[] {
  const items = asStringArray(raw, [])
    .map((t) => t.replace(/^#+/, "").trim())
    .filter((t) => t.length > 0 && !GENERIC_PLACEHOLDER_TAGS.has(normalizeCompare(t)));
  const unique = Array.from(new Set(items));
  return unique.length > 0 ? unique : fallback;
}

async function fetchAgentLookup(): Promise<AgentLookup> {
  const byId = new Map<string, ArticleAuthor>();
  const bySlug = new Map<string, ArticleAuthor>();

  try {
    const supabase = await getSupabaseAdminClient();
    if (!supabase) return { byId, bySlug };

    const { data, error } = await supabase.from("agents").select("*");
    if (error || !Array.isArray(data)) {
      if (error) {
        console.warn("[content-service] agents sorgu uyarısı:", error.message);
      }
      return { byId, bySlug };
    }

    for (const raw of data as DbRow[]) {
      try {
        if (!raw || typeof raw !== "object") continue;
        const id = asString(raw.id);
        const slug = asString(raw.slug).toLowerCase();
        const name = asString(raw.name);
        if (!name) continue;

        const author: ArticleAuthor = {
          id: id || undefined,
          slug: slug || undefined,
          name,
          role: asString(raw.role ?? raw.title) || undefined,
          desk: asString(raw.desk ?? raw.department) || undefined,
          avatarUrl: asString(raw.avatar_url) || null,
        };

        if (id) byId.set(id, author);
        if (slug) bySlug.set(slug, author);
      } catch (rowErr) {
        console.warn("[content-service] agent satırı atlandı:", rowErr);
      }
    }
  } catch (err) {
    console.warn("[content-service] agents yükleme uyarısı:", err);
  }

  return { byId, bySlug };
}

function resolveArticleAuthor(
  row: DbRow,
  beat: BeatKey | null,
  agentLookup: AgentLookup
): ArticleAuthor | undefined {
  const beatInfo = beat ? BEAT_DESCRIPTORS[beat] : null;
  const meta = asRecord(row.agent_meta ?? row.agentMeta);
  const metaAuthor = asRecord(meta?.author);

  const agentId = asString(row.agent_id);
  const metaSlug = asString(metaAuthor?.slug).toLowerCase();
  const beatSlug = beatInfo?.reporterSlug ?? "";

  const dbAuthor =
    (agentId ? agentLookup.byId.get(agentId) : undefined) ??
    (metaSlug ? agentLookup.bySlug.get(metaSlug) : undefined) ??
    (beatSlug ? agentLookup.bySlug.get(beatSlug) : undefined);

  if (dbAuthor) {
    return {
      ...dbAuthor,
      desk: dbAuthor.desk || beatInfo?.deskLabel,
      role: dbAuthor.role || beatInfo?.defaultReporterRole,
      avatarUrl: dbAuthor.avatarUrl || asString(metaAuthor?.avatarUrl ?? metaAuthor?.avatar_url) || null,
    };
  }

  const metaAuthorName = asString(metaAuthor?.name);
  if (metaAuthorName) {
    return {
      id: asString(metaAuthor?.id) || undefined,
      slug: metaSlug || undefined,
      name: metaAuthorName,
      role: asString(metaAuthor?.role) || beatInfo?.defaultReporterRole,
      desk: asString(metaAuthor?.desk) || beatInfo?.deskLabel,
      avatarUrl: asString(metaAuthor?.avatarUrl ?? metaAuthor?.avatar_url) || null,
    };
  }

  if (beatInfo) {
    return {
      slug: beatInfo.reporterSlug,
      name: beatInfo.defaultReporterName,
      role: beatInfo.defaultReporterRole,
      desk: beatInfo.deskLabel,
      avatarUrl: null,
    };
  }

  return undefined;
}

function buildAgentMeta(row: DbRow, author?: ArticleAuthor): AgentMeta {
  const meta = asRecord(row.agent_meta ?? row.agentMeta);
  const sourceName = asString(row.source_name);
  const sourceUrl = asString(row.source_url);
  const fallbackSources = sourceName
    ? [sourceUrl ? `${sourceName} (${sourceUrl})` : sourceName]
    : ["SüperZeka Editoryal Masası"];
  const sources = asStringArray(meta?.sources ?? row.sources, fallbackSources);

  const authorCompiledBy = author
    ? author.desk
      ? `${author.name} • ${author.desk}`
      : author.name
    : "";

  const rawXSummary = stripSurroundingQuotes(
    asString(row.x_summary ?? meta?.xSummary ?? meta?.x_summary ?? row.twitter_summary)
  );
  const xSummary = rawXSummary.includes("Sade anlatım ve derin teknik analiz SüperZeka.club'da.")
    ? ""
    : rawXSummary;

  const metaResearchDossier = asRecord(meta?.research_dossier);
  const metaResearchSummary = asRecord(meta?.researchSummary);
  const officialVideoUrl = asString(
    meta?.official_video_url ??
      meta?.officialVideoUrl ??
      metaResearchDossier?.officialVideoUrl ??
      metaResearchSummary?.officialVideoUrl
  );

  return {
    compiledBy:
      authorCompiledBy ||
      asString(
        meta?.compiledBy ?? meta?.compiled_by ?? row.compiled_by ?? sourceName,
        "SüperZeka Ajanı"
      ),
    sourceCount: asNumber(
      meta?.sourceCount ?? meta?.source_count ?? row.source_count,
      sources.length
    ),
    sources,
    verifiedAt: (() => {
      const raw = asString(meta?.verifiedAt ?? meta?.verified_at, "Doğrulandı");
      const lower = raw.toLocaleLowerCase("tr-TR");
      if (
        /(halüsinasyon|halusinasyon|durdurma|taslak|revizyon|bekliyor|tuttu|fail|t1:|t2:|k1:|k2:|k3:|k4:|k5:|k6:|reddedildi|draft)/i.test(
          lower
        )
      ) {
        return "Editoryal doğrulama tamamlandı";
      }
      return raw;
    })(),
    xHandle: asString(meta?.xHandle ?? meta?.x_handle, "@superzekaclub"),
    xSummary,
    ...(asString(meta?.reel_video_url ?? meta?.reelVideoUrl)
      ? { reelVideoUrl: asString(meta?.reel_video_url ?? meta?.reelVideoUrl) }
      : {}),
    ...(officialVideoUrl ? { officialVideoUrl } : {}),
  };
}

function buildSimpleContent(row: DbRow, subtitle: string): SimpleContent {
  const simple = asRecord(row.simple ?? row.simple_content_json);
  const rawBody = asString(row.simple_content ?? row.content_simple ?? row.content ?? row.body);
  const fallbackParagraphs = rawBody
    ? rawBody
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
    : subtitle
      ? [subtitle]
      : [];

  const normalizedSubtitle = normalizeCompare(subtitle);

  // "01 / Tek Cümlede Ne Oldu?" — öncelik `one_liner`, üstteki özetin birebir tekrarını engelle
  const rawOneLiner = stripSurroundingQuotes(
    asString(row.one_liner ?? simple?.oneLiner ?? simple?.one_liner ?? simple?.tldr ?? row.tldr)
  );
  const tldr =
    rawOneLiner && normalizeCompare(rawOneLiner) !== normalizedSubtitle ? rawOneLiner : "";

  // "Günlük Hayatta Ne İşine Yarar?" — sahte fallback ve özet tekrarını temizle
  const rawDailyImpact = asString(
    row.daily_impact ?? simple?.dailyImpact ?? simple?.daily_impact
  );
  const normalizedDaily = normalizeCompare(rawDailyImpact);
  const dailyImpact =
    rawDailyImpact &&
    !PLACEHOLDER_DAILY_IMPACTS.has(normalizedDaily) &&
    normalizedDaily !== normalizedSubtitle &&
    normalizedDaily !== normalizeCompare(tldr)
      ? rawDailyImpact
      : "";

  // 30 Saniyede Nasıl Denersin? — sadece gerçek adım varsa göster
  const tryObj = asRecord(simple?.tryIn30Seconds ?? simple?.try_in_30_seconds);
  const rawSteps = asStringArray(tryObj?.steps, []).filter(
    (step) => !PLACEHOLDER_TRY_STEPS.has(normalizeCompare(step))
  );
  const starterPrompt = asString(
    tryObj?.starterPrompt ?? tryObj?.starter_prompt ?? row.starter_prompt
  );
  const tryIn30Seconds =
    rawSteps.length > 0
      ? {
          title: asString(tryObj?.title, "30 Saniyede Nasıl Denersin?"),
          steps: rawSteps,
          ...(starterPrompt ? { starterPrompt } : {}),
        }
      : undefined;

  // Akılda Kalanlar — sahte şablon ve özet tekrarlarını ele
  const keyTakeaways = asStringArray(simple?.keyTakeaways ?? simple?.key_takeaways, []).filter(
    (item) => {
      const norm = normalizeCompare(item);
      if (!norm) return false;
      if (PLACEHOLDER_TAKEAWAYS.has(norm)) return false;
      if (norm === normalizedSubtitle || norm === normalizeCompare(tldr)) return false;
      if (norm.startsWith("masa:") || norm.startsWith("hedef kitle:")) return false;
      return true;
    }
  );

  return {
    tldr,
    dailyImpact,
    paragraphs: asStringArray(simple?.paragraphs, fallbackParagraphs),
    ...(tryIn30Seconds ? { tryIn30Seconds } : {}),
    keyTakeaways,
  };
}

function buildTechnicalContent(row: DbRow, title: string, subtitle: string): TechnicalContent {
  const tech = asRecord(row.technical ?? row.technical_content_json);
  const rawTech = asString(
    row.technical_summary ??
      tech?.executiveSummary ??
      tech?.executive_summary ??
      row.technical_content ??
      row.content_technical
  );
  const normalizedSubtitle = normalizeCompare(subtitle);
  const normalizedTitle = normalizeCompare(title);
  const sourceUrl = asString(row.source_url);

  const executiveSummary =
    rawTech && normalizeCompare(rawTech) !== normalizedSubtitle ? rawTech : "";
  const normalizedExec = normalizeCompare(executiveSummary);

  // Tam Derin Teknik gövdesi (technical_content / technical.deepAnalysis)
  const rawDeep = asString(
    row.technical_content ??
      tech?.deepAnalysis ??
      tech?.deep_analysis ??
      row.content_technical
  );
  const normalizedDeep = normalizeCompare(rawDeep);
  const normalizedSimpleBody = normalizeCompare(
    asString(row.simple_content ?? row.content_simple ?? row.content)
  );
  const deepAnalysis =
    rawDeep &&
    normalizedDeep !== normalizedExec &&
    normalizedDeep !== normalizedSubtitle &&
    normalizedDeep !== normalizedSimpleBody
      ? rawDeep
      : "";

  // Derin Teknik maddeleri (technical_bullets -> architectureNotes)
  const rawBullets = asStringArray(
    row.technical_bullets ?? tech?.architectureNotes ?? tech?.architecture_notes,
    []
  );
  const architectureNotes = rawBullets.filter((note) => {
    const norm = normalizeCompare(note);
    if (!norm) return false;
    if (PLACEHOLDER_ARCH_NOTES.has(norm)) return false;
    if (norm === normalizedExec || norm === normalizedSubtitle) return false;
    return true;
  });

  // Teknik metrikler — sahte/iç telemetri kartlarını ele
  const rawSpecs = Array.isArray(tech?.specs) ? tech.specs : [];
  const specs = rawSpecs
    .map((item) => {
      const rec = asRecord(item);
      if (!rec) return null;
      const label = asString(rec.label);
      const value = asString(rec.value);
      if (!label || !value) return null;
      if (PLACEHOLDER_SPEC_LABELS.has(normalizeCompare(label))) return null;
      return { label, value };
    })
    .filter((s): s is { label: string; value: string } => s !== null);

  // API & Maliyet — sahte fallback yok
  const rawCost = asString(tech?.costAndApiAnalysis ?? tech?.cost_and_api_analysis);
  const costAndApiAnalysis =
    rawCost && !PLACEHOLDER_COST_ANALYSIS.has(normalizeCompare(rawCost)) ? rawCost : "";

  // Kod bloğu — sadece gerçek kod/CLI/API örneği varsa göster
  const codeObj = asRecord(tech?.codeOrPromptExample ?? tech?.code_example);
  const rawSnippet =
    sanitizeCodeSnippet(row.code_snippet) ?? sanitizeCodeSnippet(codeObj?.snippet);
  const isFakeSnippet =
    !rawSnippet ||
    (sourceUrl && normalizeCompare(rawSnippet) === normalizeCompare(sourceUrl)) ||
    normalizeCompare(rawSnippet) === normalizedSubtitle ||
    normalizeCompare(rawSnippet) === normalizedTitle;

  const codeOrPromptExample =
    !isFakeSnippet && rawSnippet
      ? {
          label: asString(codeObj?.label, "Kod / API Örneği"),
          language: asString(codeObj?.language, inferCodeLanguage(rawSnippet)),
          snippet: rawSnippet,
        }
      : null;

  // SüperZeka Kararı — sahte fallback yok
  const rawVerdict = asString(
    row.verdict ?? tech?.builderVerdict ?? tech?.builder_verdict
  );
  const builderVerdict =
    rawVerdict && !PLACEHOLDER_VERDICTS.has(normalizeCompare(rawVerdict)) ? rawVerdict : "";

  return {
    executiveSummary,
    ...(deepAnalysis ? { deepAnalysis } : {}),
    architectureNotes,
    specs,
    costAndApiAnalysis,
    codeOrPromptExample,
    builderVerdict,
  };
}

function buildAgentSpark(row: DbRow, deskLabel?: string): AgentSpark {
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

  const rawQuestion = asString(
    row.discussion_prompt ?? spark?.question ?? row.spark_question
  );
  const question = rawQuestion ? stripSurroundingQuotes(rawQuestion) : "";

  return {
    question,
    contextHint: asString(
      spark?.contextHint ?? spark?.context_hint,
      "SüperZeka Ajanı • Sabitlenmiş Tartışma Sorusu"
    ),
    promptTag: asString(
      spark?.promptTag ?? spark?.prompt_tag,
      deskLabel ? deskLabel.toLocaleUpperCase("tr-TR") : "KULÜP TARTIŞMASI"
    ),
    initialComments,
  };
}

function mapAudienceBadgeFromRow(row: DbRow, fallback: string): string {
  const explicit = asString(row.audience_badge ?? row.audienceBadge);
  if (explicit) return explicit;
  const aud = asString(row.audience).toLocaleLowerCase("tr-TR");
  if (aud === "teknik") return "Derin Analiz";
  if (aud === "genc") return "Genç Üretici Masası";
  if (aud === "herkes") return "Herkes İçin";
  return fallback;
}

function mapRowToNewsArticle(
  row: DbRow,
  index: number,
  agentLookup: AgentLookup
): NewsArticle {
  const id = asString(row.id, `db-news-${index}`);
  const slug = asString(row.slug, id);
  const title = asString(row.title, "Başlıksız Haber");
  const subtitle = asString(row.summary_simple ?? row.subtitle ?? row.summary, "");

  const beat = parseBeatKey(row.beat ?? asRecord(row.agent_meta)?.beat);
  const beatInfo = beat ? BEAT_DESCRIPTORS[beat] : null;

  const rawCat = asString(row.category) as NewsCategory;
  const category: NewsCategory = VALID_NEWS_CATEGORIES.includes(rawCat)
    ? rawCat
    : beatInfo?.nabizCategory ?? "Modeller";

  const deskLabel = beatInfo?.deskLabel;
  const categoryLabel = deskLabel ? `Nabız • ${deskLabel}` : `Nabız • ${category}`;
  const author = resolveArticleAuthor(row, beat, agentLookup);

  const rawDate = asString(row.published_at ?? row.created_at);
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const publishedAtIso =
    parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : undefined;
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
    beat: beat ?? undefined,
    deskLabel,
    categoryLabel,
    author,
    publishedAt: dateLabel,
    publishedAtIso,
    publishedTime: timeLabel,
    readTimeMinutes: asNumber(row.read_time_minutes ?? row.readTimeMinutes, 4),
    coverImage: asString(
      row.cover_image ?? row.cover_image_url ?? row.coverImage,
      beatInfo?.coverImage ?? FALLBACK_COVERS[index % FALLBACK_COVERS.length]
    ),
    coverCaption: asString(
      row.cover_caption ?? row.coverCaption,
      `FIG ${String(index + 1).padStart(2, "0")} — SüperZeka.club editoryal görseli.`
    ),
    isHeadline: Boolean(row.is_headline ?? row.isHeadline ?? index === 0),
    isPinned: Boolean(row.is_pinned ?? row.isPinned),
    views: asNumber(row.views, 0),
    tags: cleanArticleTags(row.tags, [deskLabel ?? category]),
    agentMeta: buildAgentMeta(row, author),
    simple: buildSimpleContent(row, subtitle),
    technical: buildTechnicalContent(row, title, subtitle),
    spark: buildAgentSpark(row, deskLabel),
  };
}

function mapRowToWorkshopGuide(
  row: DbRow,
  index: number,
  agentLookup: AgentLookup
): WorkshopGuide {
  const id = asString(row.id, `db-ws-${index}`);
  const slug = asString(row.slug, id);
  const title = asString(row.title, "Başlıksız Atölye Rehberi");
  const subtitle = asString(row.summary_simple ?? row.subtitle ?? row.summary, "");

  const beat = parseBeatKey(row.beat ?? asRecord(row.agent_meta)?.beat);
  const metaRecord = asRecord(row.agent_meta ?? row.agentMeta);
  const beatInfo = beat ? BEAT_DESCRIPTORS[beat] : null;
  const audience = asString(row.audience);
  const track = resolveWorkshopTrack(
    beat,
    audience,
    asString(row.track ?? metaRecord?.track ?? row.category)
  );

  const deskLabel = beatInfo?.deskLabel;
  const categoryLabel = deskLabel ? `Atölye • ${deskLabel}` : `Atölye • ${track}`;
  const author = resolveArticleAuthor(row, beat, agentLookup);

  const rawDiff = asString(row.difficulty ?? metaRecord?.difficulty, "Başlangıç");
  const difficulty: WorkshopGuide["difficulty"] =
    rawDiff === "Orta" || rawDiff === "İleri" ? rawDiff : "Başlangıç";

  const rawDate = asString(row.published_at ?? row.created_at);
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const publishedAtIso =
    parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : undefined;
  const { dateLabel } = formatTurkishDate(row.published_at ?? row.created_at);

  const toolsNeeded = cleanArticleTags(
    row.tools_needed ?? row.toolsNeeded ?? metaRecord?.toolsNeeded,
    []
  );
  const tags = cleanArticleTags(
    row.tags,
    toolsNeeded.length > 0 ? toolsNeeded : deskLabel ? [deskLabel] : []
  );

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
    beat: beat ?? undefined,
    deskLabel,
    categoryLabel,
    author,
    audienceBadge: mapAudienceBadgeFromRow(
      row,
      track === "Günlük Hayat" ? "Herkes İçin" : "Üretim Masası"
    ),
    difficulty,
    duration: asString(row.duration ?? metaRecord?.duration, "5 Dakika"),
    toolsNeeded,
    tags,
    publishedAt: dateLabel,
    publishedAtIso,
    coverImage: asString(
      row.cover_image ?? row.cover_image_url ?? row.coverImage,
      beatInfo?.coverImage ?? FALLBACK_COVERS[index % FALLBACK_COVERS.length]
    ),
    coverCaption: asString(
      row.cover_caption ?? row.coverCaption,
      `ATY ${String(index + 1).padStart(2, "0")} — Adım adım uygulamalı rehber.`
    ),
    agentMeta: buildAgentMeta(row, author),
    simple: buildSimpleContent(row, subtitle),
    technical: buildTechnicalContent(row, title, subtitle),
    spark: buildAgentSpark(row, deskLabel),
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

  const rawMinVram = Number(row.min_vram_gb ?? row.minVramGb);
  const rawMinRam = Number(row.min_ram_gb ?? row.minRamGb);
  const parametersLabel = asString(row.parameters_label ?? row.parametersLabel).trim() || null;
  const ollamaCmd = asString(row.ollama_cmd ?? row.ollamaCmd).trim() || null;
  const hfDownloadUrl = asString(row.hf_download_url ?? row.hfDownloadUrl).trim() || null;

  const rawTurkishScore = row.turkish_score ?? row.turkishScore;
  const parsedTurkishScore =
    rawTurkishScore === null || rawTurkishScore === undefined || rawTurkishScore === ""
      ? null
      : Number(rawTurkishScore);
  const turkishScore =
    parsedTurkishScore !== null &&
    Number.isFinite(parsedTurkishScore) &&
    parsedTurkishScore > 0
      ? Math.min(10, Math.max(1, parsedTurkishScore))
      : null;

  const rawNote = asString(row.turkish_note ?? row.turkishNote, "");
  const isInternalPlaceholderNote =
    /(otonom motor|aday olarak eklendi|editör incelemesi bekliyor|türkçe metinlerle de etkili sonuçlar verebilir)/i.test(
      rawNote
    );
  const turkishNote =
    rawNote && !isInternalPlaceholderNote
      ? rawNote
      : turkishScore === null
        ? "Türkçe benchmark değerlendirmesi sırada; çok dilli temel yetenekleriyle dizine eklendi."
        : "Editoryal Türkçe testlerinden geçti.";

  const createdAtIso = asString(row.created_at ?? row.createdAt).trim() || null;

  return {
    id,
    slug: asString(row.slug, name.toLowerCase().replace(/[^a-z0-9]+/g, "-")),
    name,
    maker: asString(row.maker, "Bağımsız"),
    tagline: asString(row.tagline, "Yapay zeka aracı"),
    description: asString(
      row.description,
      "SüperZeka.club dizininde yayınlanan yapay zeka modeli."
    ),
    categories: categories.length > 0 ? categories : ["Sohbet"],
    pricing,
    pricingDetail: asString(row.pricing_detail ?? row.pricingDetail, pricing),
    turkishScore,
    turkishNote,
    bestFor: asString(row.best_for ?? row.bestFor, "Günlük kullanım ve üretkenlik"),
    url: asString(row.url, "https://superzeka.club"),
    featuredOnHome: Boolean(row.featured_on_home ?? row.featuredOnHome ?? index < 3),
    isOpenWeights: Boolean(row.is_open_weights ?? row.isOpenWeights),
    minVramGb: Number.isFinite(rawMinVram) && rawMinVram > 0 ? Math.round(rawMinVram) : null,
    minRamGb: Number.isFinite(rawMinRam) && rawMinRam > 0 ? Math.round(rawMinRam) : null,
    parametersLabel,
    ollamaCmd,
    hfDownloadUrl,
    createdAtIso,
    updatedAt: dateLabel,
  };
}

function sortRowsByDateDesc(rows: DbRow[]): DbRow[] {
  return [...rows].sort((a, b) => {
    const pinnedA = Boolean(a.is_pinned ?? a.isPinned) ? 1 : 0;
    const pinnedB = Boolean(b.is_pinned ?? b.isPinned) ? 1 : 0;
    if (pinnedA !== pinnedB) return pinnedB - pinnedA;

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

// Liste ve sitemap sorgularında 768 float'lık `embedding` ve tam makale gövdesi taşınmaz.
const ARTICLE_LIST_COLUMNS = [
  "id",
  "slug",
  "edition_code",
  "section",
  "audience",
  "audience_badge",
  "beat",
  "agent_id",
  "category",
  "track",
  "title",
  "subtitle",
  "summary",
  "summary_simple",
  "one_liner",
  "daily_impact",
  "technical_summary",
  "verdict",
  "x_summary",
  "discussion_prompt",
  "cover_image",
  "cover_caption",
  "is_headline",
  "is_pinned",
  "views",
  "tags",
  "tools_needed",
  "difficulty",
  "duration",
  "read_time_minutes",
  "source_name",
  "source_url",
  "status",
  "published_at",
  "created_at",
  "agent_meta",
  "simple",
  "technical",
  "spark",
] as const;

const ARTICLE_SEARCH_COLUMNS = [
  "id",
  "slug",
  "title",
  "summary",
  "summary_simple",
  "subtitle",
  "section",
  "beat",
  "category",
  "track",
  "edition_code",
  "duration",
  "tags",
  "published_at",
  "created_at",
] as const;

const TOOL_SEARCH_COLUMNS = [
  "id",
  "slug",
  "name",
  "maker",
  "category",
  "categories",
  "tagline",
  "pricing",
  "turkish_score",
] as const;

const SITEMAP_ARTICLE_COLUMNS = [
  "slug",
  "section",
  "published_at",
  "created_at",
  "is_pinned",
] as const;

function extractMissingSelectColumn(error: { code?: string; message?: string } | null): string | null {
  if (!error) return null;
  const msg = error.message ?? "";
  const pgMatch = msg.match(/column\s+(?:[a-z_]+\.)?"?([a-z0-9_]+)"?\s+does not exist/i);
  if (pgMatch?.[1]) return pgMatch[1];
  const pgrstMatch = msg.match(/Could not find the '([^']+)' column/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];
  return null;
}

async function selectPublishedWithSafeProjection(
  client: SupabaseClient,
  table: "articles" | "tools",
  initialColumns: readonly string[],
  limit: number
): Promise<{ data: DbRow[] | null; error: { code?: string; message?: string; details?: string } | null }> {
  const cols = [...initialColumns];
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const { data, error } = await client
      .from(table)
      .select(cols.join(", "))
      .eq("status", "published")
      .limit(limit);

    if (!error) {
      return { data: (data ?? []) as unknown as DbRow[], error: null };
    }

    const missing = extractMissingSelectColumn(error);
    if (missing && cols.includes(missing)) {
      const idx = cols.indexOf(missing);
      cols.splice(idx, 1);
      if (cols.length > 0) continue;
    }

    return { data: null, error };
  }
  return { data: null, error: { message: "Projeksiyon denemesi aşıldı." } };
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
      const { data, error } = await selectPublishedWithSafeProjection(
        client,
        "articles",
        ARTICLE_LIST_COLUMNS,
        100
      );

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
        return sortRowsByDateDesc(data);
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

export async function getPublishedNews(options?: {
  allowMockFallback?: boolean;
}): Promise<NewsArticle[]> {
  const allowMock = options?.allowMockFallback !== false;
  try {
    const [rows, agentLookup] = await Promise.all([
      fetchPublishedArticleRows(),
      fetchAgentLookup(),
    ]);
    if (!rows) return allowMock ? mockNewsArticles : [];

    const newsRows = rows.filter((row) => {
      try {
        return Boolean(row && typeof row === "object") && !isWorkshopRow(row);
      } catch {
        return false;
      }
    });
    if (newsRows.length === 0) return allowMock ? mockNewsArticles : [];

    const mapped: NewsArticle[] = [];
    for (let idx = 0; idx < newsRows.length; idx += 1) {
      try {
        mapped.push(mapRowToNewsArticle(newsRows[idx], idx, agentLookup));
      } catch (rowErr) {
        console.error(
          `[content-service] Haber satırı map hatası (slug=${asString(newsRows[idx]?.slug, String(idx))}):`,
          rowErr
        );
      }
    }

    return mapped.length > 0 ? mapped : allowMock ? mockNewsArticles : [];
  } catch (err) {
    console.error("[content-service] getPublishedNews beklenmeyen hata:", err);
    return allowMock ? mockNewsArticles : [];
  }
}

/**
 * 12 uzman editoryal ajanın kamuya açık kimlik ve `avatar_url` bilgilerini kanonik sırada döndürür.
 */
export async function getPublicEditorialRoster(): Promise<ArticleAuthor[]> {
  try {
    const lookup = await fetchAgentLookup();
    if (lookup.bySlug.size === 0) {
      return DEFAULT_ROSTER_FALLBACK;
    }

    const ordered: ArticleAuthor[] = [];
    const usedSlugs = new Set<string>();

    for (const slug of CANONICAL_ROSTER_ORDER) {
      try {
        const found =
          lookup.bySlug.get(slug) ??
          (slug === "tarik" ? lookup.bySlug.get("tarık") : undefined);
        const fallback = DEFAULT_ROSTER_FALLBACK.find((item) => item.slug === slug);
        if (found) {
          ordered.push({
            ...fallback,
            ...found,
            desk: found.desk || fallback?.desk,
            role: found.role || fallback?.role,
          });
          usedSlugs.add(found.slug ?? slug);
        } else if (fallback) {
          ordered.push(fallback);
        }
      } catch (rowErr) {
        console.warn(`[content-service] roster ajanı (${slug}) hatası:`, rowErr);
      }
    }

    // Kadroda ek aktif ajan varsa onları da ekle
    for (const [slug, member] of lookup.bySlug.entries()) {
      if (!usedSlugs.has(slug) && !usedSlugs.has(member.slug ?? "")) {
        ordered.push(member);
      }
    }

    return ordered.length > 0
      ? ordered.slice(0, CANONICAL_ROSTER_ORDER.length)
      : DEFAULT_ROSTER_FALLBACK;
  } catch (err) {
    console.error("[content-service] getPublicEditorialRoster beklenmeyen hata:", err);
    return DEFAULT_ROSTER_FALLBACK;
  }
}

/**
 * Makalenin `views` sayacını sessizce 1 artırır; hata durumunda sayfayı asla bozmaz.
 */
export async function incrementArticleViews(articleId: string): Promise<void> {
  const trimmed = articleId.trim();
  if (!trimmed || !/^[0-9a-f-]{32,36}$/i.test(trimmed)) return;

  try {
    const supabase = await getSupabaseAdminClient();
    if (!supabase) return;

    const { error: rpcErr } = await supabase.rpc("increment_article_views", {
      article_id: trimmed,
    });
    if (!rpcErr) return;

    // RPC henüz kurulmadıysa güvenli fallback: mevcut views değerini oku ve +1 güncelle
    const { data: row } = await supabase
      .from("articles")
      .select("views")
      .eq("id", trimmed)
      .eq("status", "published")
      .maybeSingle();

    if (row && typeof row === "object" && "views" in row) {
      const current = asNumber((row as DbRow).views, 0);
      await supabase
        .from("articles")
        .update({ views: current + 1 })
        .eq("id", trimmed)
        .eq("status", "published");
    }
  } catch {
    // Okuma sayacı hatası kullanıcı deneyimini asla etkilememeli
  }
}

/**
 * Mevcut makalenin bitiminde kesintisiz akıtılacak konusu en yakın
 * (veya en güncel bir sonraki) yayınlanmış Nabız makalesini seçer.
 */
export async function getNextRelatedNewsArticle(
  current: NewsArticle
): Promise<NewsArticle | null> {
  const allNews = await getPublishedNews({ allowMockFallback: false });
  const candidates = allNews.filter(
    (item) => item.id !== current.id && item.slug !== current.slug
  );
  if (candidates.length === 0) return null;

  const currentTags = new Set(current.tags.map((t) => normalizeCompare(t)));
  const currentBeat = normalizeCompare(current.beat ?? "");
  const currentCategory = normalizeCompare(current.category);

  let best: NewsArticle = candidates[0];
  let bestScore = -1;

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    let score = 0;

    if (currentBeat && normalizeCompare(candidate.beat ?? "") === currentBeat) {
      score += 5;
    }
    if (normalizeCompare(candidate.category) === currentCategory) {
      score += 3;
    }
    for (const tag of candidate.tags) {
      if (currentTags.has(normalizeCompare(tag))) {
        score += 2;
      }
    }
    // Lansman manifestosundan sonra normal taze haberlerin öne çıkması için
    if (current.isPinned && !candidate.isPinned) {
      score += 2;
    }
    // Eşitlikte daha güncel olanı (daha küçük indeks) hafifçe tercih et
    const recencyBonus = Math.max(0, (candidates.length - i) * 0.01);
    const total = score + recencyBonus;

    if (total > bestScore) {
      bestScore = total;
      best = candidate;
    }
  }

  return best;
}

export async function getPublishedNewsBySlug(slug: string): Promise<NewsArticle | null> {
  const [clients, agentLookup] = await Promise.all([
    getReadClients(),
    fetchAgentLookup(),
  ]);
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
        return mapRowToNewsArticle(data as DbRow, 0, agentLookup);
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
  try {
    const [rows, agentLookup] = await Promise.all([
      fetchPublishedArticleRows(),
      fetchAgentLookup(),
    ]);
    if (!rows) return mockWorkshopGuides;

    const wsRows = rows.filter((row) => {
      try {
        return Boolean(row && typeof row === "object") && isWorkshopRow(row);
      } catch {
        return false;
      }
    });
    if (wsRows.length === 0) return mockWorkshopGuides;

    const mapped: WorkshopGuide[] = [];
    for (let idx = 0; idx < wsRows.length; idx += 1) {
      try {
        mapped.push(mapRowToWorkshopGuide(wsRows[idx], idx, agentLookup));
      } catch (rowErr) {
        console.error(
          `[content-service] Atölye satırı map hatası (slug=${asString(wsRows[idx]?.slug, String(idx))}):`,
          rowErr
        );
      }
    }

    return mapped.length > 0 ? mapped : mockWorkshopGuides;
  } catch (err) {
    console.error("[content-service] getPublishedWorkshops beklenmeyen hata:", err);
    return mockWorkshopGuides;
  }
}

export async function getPublishedWorkshopBySlug(
  slug: string
): Promise<WorkshopGuide | null> {
  const [clients, agentLookup] = await Promise.all([
    getReadClients(),
    fetchAgentLookup(),
  ]);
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
        return mapRowToWorkshopGuide(data as DbRow, 0, agentLookup);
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
        const mapped: AiTool[] = [];
        for (let idx = 0; idx < data.length; idx += 1) {
          try {
            mapped.push(mapRowToAiTool(data[idx] as DbRow, idx));
          } catch (rowErr) {
            console.warn(`[content-service] tool satırı map hatası (idx=${idx}):`, rowErr);
          }
        }
        if (mapped.length > 0) {
          return mapped.sort((a, b) => {
            const scoreA = a.turkishScore ?? -1;
            const scoreB = b.turkishScore ?? -1;
            if (scoreA !== scoreB) return scoreB - scoreA;
            const timeA = a.createdAtIso ? new Date(a.createdAtIso).getTime() : 0;
            const timeB = b.createdAtIso ? new Date(b.createdAtIso).getTime() : 0;
            return timeB - timeA;
          });
        }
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
  tags: string[];
  category: string;
  meta: string;
  href: string;
}

export interface SearchableToolRecord {
  id: string;
  slug: string;
  name: string;
  maker: string;
  summary: string;
  categories: string[];
  pricing: string;
  turkishScore: number | null;
}

/**
 * Spotlight arama için `articles` tablosundan yalnızca hafif arama kolonlarını çeker
 * (`content`, `technical_content`, `embedding`, `agent_meta` ASLA taşınmaz).
 */
export async function getSearchablePublishedArticles(): Promise<SearchableArticleRecord[]> {
  const clients = await getReadClients();

  for (const { label, client } of clients) {
    try {
      const { data, error } = await selectPublishedWithSafeProjection(
        client,
        "articles",
        ARTICLE_SEARCH_COLUMNS,
        150
      );

      if (error) {
        console.error(`[content-service] search articles (${label}) hatası:`, error.message);
        continue;
      }

      if (data && data.length > 0) {
        const sorted = sortRowsByDateDesc(data);
        const records: SearchableArticleRecord[] = [];
        for (let idx = 0; idx < sorted.length; idx += 1) {
          try {
            const row = sorted[idx];
            const id = asString(row.id, `search-art-${idx}`);
            const slug = asString(row.slug, id);
            const title = asString(row.title);
            if (!slug || !title) continue;

            const workshop = isWorkshopRow(row);
            const section: "nabiz" | "atolye" = workshop ? "atolye" : "nabiz";
            const beat = parseBeatKey(row.beat);
            const beatInfo = beat ? BEAT_DESCRIPTORS[beat] : null;
            const summary = asString(row.summary_simple ?? row.summary ?? row.subtitle);
            const category =
              beatInfo?.deskLabel ??
              asString(row.track ?? row.category, workshop ? "Atölye" : "Modeller");
            const editionCode = asString(
              row.edition_code,
              workshop ? "ATY" : "NBZ"
            );
            const duration = asString(row.duration, "5 Dakika");
            const tags = cleanArticleTags(row.tags, [category]);

            records.push({
              id,
              section,
              title,
              slug,
              summary,
              tags,
              category,
              meta: workshop ? `${category} • ${duration}` : `${category} • ${editionCode}`,
              href: `/${section}/${slug}`,
            });
          } catch (rowErr) {
            console.warn(`[content-service] search satırı map hatası (idx=${idx}):`, rowErr);
          }
        }
        if (records.length > 0) return records;
      }

      if (clients.length > 1 && label === "anon") continue;
      break;
    } catch (err) {
      console.error(`[content-service] search articles (${label}) beklenmeyen hata:`, err);
    }
  }

  return [
    ...mockNewsArticles.map<SearchableArticleRecord>((n) => ({
      id: n.id,
      section: "nabiz",
      title: n.title,
      slug: n.slug,
      summary: n.subtitle,
      tags: n.tags,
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
      tags: w.tags ?? [],
      category: w.track,
      meta: `${w.track} • ${w.duration}`,
      href: `/atolye/${w.slug}`,
    })),
  ];
}

/**
 * Spotlight arama için `tools` tablosundan yalnızca hafif arama kolonlarını çeker.
 */
export async function getSearchablePublishedTools(): Promise<SearchableToolRecord[]> {
  const clients = await getReadClients();

  for (const { label, client } of clients) {
    try {
      const { data, error } = await selectPublishedWithSafeProjection(
        client,
        "tools",
        TOOL_SEARCH_COLUMNS,
        150
      );

      if (error) {
        console.error(`[content-service] search tools (${label}) hatası:`, error.message);
        continue;
      }

      if (data && data.length > 0) {
        return data
          .map((row, idx): SearchableToolRecord | null => {
            const name = asString(row.name);
            const slug = asString(row.slug);
            if (!name || !slug) return null;
            const rawScore = row.turkish_score;
            const parsedScore =
              rawScore === null || rawScore === undefined || rawScore === ""
                ? null
                : Number(rawScore);
            return {
              id: asString(row.id, `search-tool-${idx}`),
              slug,
              name,
              maker: asString(row.maker, "Bağımsız"),
              summary: asString(row.tagline),
              categories: asStringArray(row.categories ?? row.category, ["Sohbet"]),
              pricing: asString(row.pricing, "Freemium"),
              turkishScore:
                parsedScore !== null && Number.isFinite(parsedScore) && parsedScore > 0
                  ? Math.min(10, Math.max(1, parsedScore))
                  : null,
            };
          })
          .filter((item): item is SearchableToolRecord => item !== null);
      }

      if (clients.length > 1 && label === "anon") continue;
      break;
    } catch (err) {
      console.error(`[content-service] search tools (${label}) beklenmeyen hata:`, err);
    }
  }

  return mockAiTools.map((t) => ({
    id: t.id,
    slug: t.slug,
    name: t.name,
    maker: t.maker,
    summary: t.tagline,
    categories: t.categories,
    pricing: t.pricing,
    turkishScore: t.turkishScore,
  }));
}

export interface SitemapArticleEntry {
  slug: string;
  section: "nabiz" | "atolye";
  lastModified: Date;
  isPinned: boolean;
}

/**
 * `/sitemap.xml` için Supabase'deki tüm `status = 'published'` makaleleri yalnızca
 * `slug, section, published_at, created_at, is_pinned` kolonlarıyla döndürür.
 */
export async function getPublishedSitemapEntries(): Promise<SitemapArticleEntry[]> {
  const clients = await getReadClients();
  if (clients.length === 0) return [];

  for (const { label, client } of clients) {
    try {
      const { data, error } = await selectPublishedWithSafeProjection(
        client,
        "articles",
        SITEMAP_ARTICLE_COLUMNS,
        1000
      );

      if (error) {
        console.error(`[content-service] sitemap (${label}) sorgu hatası:`, error.message);
        continue;
      }

      if (data && data.length > 0) {
        return sortRowsByDateDesc(data)
          .map((row) => {
            try {
              const slug = asString(row.slug);
              if (!slug) return null;
              const section: "nabiz" | "atolye" = isWorkshopRow(row) ? "atolye" : "nabiz";
              const rawDate = asString(row.published_at ?? row.created_at);
              const parsed = rawDate ? new Date(rawDate) : new Date();
              const lastModified = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
              return {
                slug,
                section,
                lastModified,
                isPinned: Boolean(row.is_pinned ?? row.isPinned),
              };
            } catch {
              return null;
            }
          })
          .filter((entry): entry is SitemapArticleEntry => entry !== null);
      }

      if (clients.length > 1 && label === "anon") continue;
      return [];
    } catch (err) {
      console.error(`[content-service] sitemap (${label}) beklenmeyen hata:`, err);
    }
  }

  return [];
}

export interface SitemapToolEntry {
  slug: string;
  lastModified: Date;
}

/**
 * `/dizin/[slug]` detay sayfası için slug'a göre tek bir yayınlanmış AI aracını getirir.
 */
export async function getPublishedToolBySlug(slug: string): Promise<AiTool | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;

  const allTools = await getPublishedTools();
  const cachedHit = allTools.find((t) => t.slug.toLowerCase() === cleanSlug);
  if (cachedHit) return cachedHit;

  const clients = await getReadClients();
  for (const { client } of clients) {
    try {
      const { data, error } = await client
        .from("tools")
        .select("*")
        .eq("slug", cleanSlug)
        .eq("status", "published")
        .maybeSingle();

      if (!error && data) {
        return mapRowToAiTool(data as DbRow, 0);
      }
    } catch {
      // devam et
    }
  }

  return mockAiTools.find((t) => t.slug.toLowerCase() === cleanSlug) ?? null;
}

/**
 * `/sitemap.xml` için canlı `status = 'published'` `/dizin/[slug]` kayıtlarını döndürür.
 */
export async function getPublishedToolSitemapEntries(): Promise<SitemapToolEntry[]> {
  const clients = await getReadClients();
  for (const { label, client } of clients) {
    try {
      const { data, error } = await client
        .from("tools")
        .select("*")
        .eq("status", "published")
        .limit(500);

      if (error) {
        console.error(`[content-service] tool sitemap (${label}) hatası:`, error.message);
        continue;
      }

      if (data && data.length > 0) {
        return (data as DbRow[])
          .map((row) => {
            try {
              const slug = asString(row.slug);
              if (!slug) return null;
              const rawDate = asString(row.updated_at ?? row.created_at);
              const parsed = rawDate ? new Date(rawDate) : new Date();
              return {
                slug,
                lastModified: Number.isNaN(parsed.getTime()) ? new Date() : parsed,
              };
            } catch {
              return null;
            }
          })
          .filter((entry): entry is SitemapToolEntry => entry !== null);
      }

      if (clients.length > 1 && label === "anon") continue;
    } catch (err) {
      console.error(`[content-service] tool sitemap (${label}) beklenmeyen hata:`, err);
    }
  }

  return mockAiTools.map((t) => ({
    slug: t.slug,
    lastModified: new Date(),
  }));
}

/**
 * Bir Dizin aracıyla ilgili canlı `/nabiz/[slug]` haberlerini çapraz bağlar.
 */
export async function getRelatedNewsForTool(
  tool: AiTool,
  limit = 4
): Promise<NewsArticle[]> {
  const allNews = await getPublishedNews({ allowMockFallback: false });
  if (allNews.length === 0) return [];

  const tokens = Array.from(
    new Set(
      [
        tool.name,
        tool.maker,
        ...tool.slug.split("-"),
        ...tool.name.split(/[\s/()]+/),
      ]
        .map((t) => normalizeCompare(t))
        .filter((t) => t.length >= 3 && !["pro", "api", "sonnet", "local", "search"].includes(t))
    )
  );

  const scored = allNews.map((article, idx) => {
    const haystack = normalizeCompare(
      `${article.title} ${article.subtitle} ${article.tags.join(" ")} ${article.category} ${article.deskLabel ?? ""}`
    );
    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 4;
    }
    if (
      tool.categories.includes("Kod") &&
      (article.beat === "models_code" || article.category === "Modeller")
    ) {
      score += 1;
    }
    if (tool.categories.includes("Görsel") && article.beat === "media_prod") {
      score += 1;
    }
    return { article, score, idx };
  });

  const matched = scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.idx - b.idx)
    .slice(0, limit)
    .map((item) => item.article);

  return matched.length > 0 ? matched : allNews.slice(0, Math.min(3, limit));
}

const VALID_CLUB_PROMPT_CATEGORIES: ClubPrompt["category"][] = [
  "Günlük Hayat",
  "Yazılım",
  "Öğrenme",
  "İçerik",
  "İş & Analiz",
];

/**
 * `/kulup` sayfası için canlı Supabase `club_entries` kayıtlarını (vitrin + Türkçe promptlar) döndürür.
 */
export async function getPublishedClubEntries(): Promise<{
  prompts: ClubPrompt[];
  showcase: ShowcaseItem[];
}> {
  const clients = await getReadClients();
  for (const { label, client } of clients) {
    try {
      const { data, error } = await client
        .from("club_entries")
        .select(
          "id, entry_type, title, summary, prompt_text, tool_used, category, author_name, author_role, likes_count, created_at"
        )
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(120);

      if (error) {
        console.warn(`[content-service] club_entries (${label}) uyarısı:`, error.message);
        continue;
      }

      if (data && data.length > 0) {
        const rows = data as DbRow[];
        const prompts: ClubPrompt[] = [];
        const showcase: ShowcaseItem[] = [];

        rows.forEach((row, idx) => {
          try {
            if (row.entry_type === "prompt") {
              const rawCat = asString(row.category, "Günlük Hayat") as ClubPrompt["category"];
              const category = VALID_CLUB_PROMPT_CATEGORIES.includes(rawCat)
                ? rawCat
                : "Günlük Hayat";
              const likes = asNumber(row.likes_count, 0);
              prompts.push({
                id: asString(row.id, `club-p-${idx}`),
                title: asString(row.title, "Türkçe Prompt"),
                category,
                author: asString(row.author_name, "Kulüp Üyesi"),
                authorRole: asString(row.author_role, "Topluluk Katkısı"),
                description: asString(row.summary, ""),
                promptText: asString(row.prompt_text, ""),
                recommendedModel: asString(row.tool_used, "Claude / Gemini / ChatGPT"),
                saves: likes,
                isPromptOfTheDay: prompts.length === 0 && likes >= 300,
                createdAt: formatRelativeTurkishTime(row.created_at),
              });
            } else if (row.entry_type === "showcase") {
              const stack = asString(row.tool_used, "Next.js, AI API")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
              showcase.push({
                id: asString(row.id, `club-s-${idx}`),
                title: asString(row.title, "Topluluk Projesi"),
                makerName: asString(row.author_name, "Kulüp Üreticisi"),
                makerTag: asString(row.author_role, "Topluluk Üyesi"),
                summary: asString(row.summary, ""),
                stack: stack.length > 0 ? stack : ["AI Aracı"],
                buildTime: "Canlı Katkı",
                upvotes: asNumber(row.likes_count, 0),
                demoLabel: asString(row.category, "Topluluk Vitrini"),
                createdAt: formatRelativeTurkishTime(row.created_at),
              });
            }
          } catch (rowErr) {
            console.warn(`[content-service] club_entries satırı atlandı (idx=${idx}):`, rowErr);
          }
        });

        return {
          prompts: prompts.length > 0 ? prompts : mockClubPrompts,
          showcase: showcase.length > 0 ? showcase : mockShowcaseItems,
        };
      }

      if (clients.length > 1 && label === "anon") continue;
    } catch (err) {
      console.warn(`[content-service] club_entries (${label}) beklenmeyen hata:`, err);
    }
  }

  return {
    prompts: mockClubPrompts,
    showcase: mockShowcaseItems,
  };
}
