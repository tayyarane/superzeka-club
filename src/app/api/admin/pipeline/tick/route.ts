import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdminOrCron } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminInsert, safeAdminUpdate } from "@/lib/admin-db";
import { runAgentLLM } from "@/lib/ai/router";
import {
  buildArticleCoverPrompt,
  extensionForMimeType,
  generateImageWithIpek,
  uploadImageToSupabaseStorage,
} from "@/lib/ai/image-gen";
import {
  createEmbedding,
  formatBeatMemoryContext,
  getBeatMemory,
} from "@/lib/ai/memory";
import {
  scanActiveSources,
  type ScannedFeedItem,
  type SourceRecord,
} from "@/lib/ai/rss-scanner";
import { slugifyTr } from "@/lib/slugify";
import {
  BEAT_DESCRIPTORS,
  type BeatKey,
  inferCodeLanguage,
  normalizeBeatKey,
  resolveWorkshopTrack,
  sanitizeCodeSnippet,
  stripSurroundingQuotes,
} from "@/lib/editorial-desks";

interface VerifiedItem {
  title: string;
  url: string;
  source_name: string;
  summary: string;
  primary_signal?: string;
}

interface SelectedStory {
  title: string;
  url: string;
  source_name: string;
  summary: string;
  beat: BeatKey;
  section: "nabiz" | "atolye";
  audience: "herkes" | "genc" | "teknik";
  editorial_angle: string;
  reporter?: string;
}

const ALLOWED_REPORTER_SLUGS = new Set([
  "defne",
  "mert",
  "selin",
  "tarik",
  "bora",
]);

const WRITE_ARTICLE_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    slug: { type: "STRING" },
    summary_simple: { type: "STRING" },
    one_liner: { type: "STRING" },
    daily_impact: { type: "STRING" },
    content: { type: "STRING" },
    technical_summary: { type: "STRING" },
    technical_content: { type: "STRING" },
    technical_bullets: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
    code_snippet: {
      type: "STRING",
      nullable: true,
    },
    verdict: { type: "STRING" },
    x_summary: { type: "STRING" },
    discussion_prompt: { type: "STRING" },
    tags: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
  },
  required: [
    "title",
    "slug",
    "summary_simple",
    "one_liner",
    "daily_impact",
    "content",
    "technical_summary",
    "technical_content",
    "technical_bullets",
    "code_snippet",
    "verdict",
    "x_summary",
    "discussion_prompt",
    "tags",
  ],
};

const TECHNICAL_COMPLETION_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    technical_summary: { type: "STRING" },
    technical_content: { type: "STRING" },
    technical_bullets: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
    code_snippet: {
      type: "STRING",
      nullable: true,
    },
    verdict: { type: "STRING" },
  },
  required: [
    "technical_summary",
    "technical_content",
    "technical_bullets",
    "code_snippet",
    "verdict",
  ],
};

function normalizeCompareText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().toLocaleLowerCase("tr-TR");
}

function cleanTechnicalBullets(
  raw: unknown,
  disallowedTexts: string[]
): string[] {
  if (!Array.isArray(raw)) return [];
  const banned = new Set(disallowedTexts.map(normalizeCompareText).filter(Boolean));
  const seen = new Set<string>();
  const out: string[] = [];

  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    const norm = normalizeCompareText(trimmed);
    if (trimmed.length < 25 || banned.has(norm) || seen.has(norm)) continue;
    seen.add(norm);
    out.push(trimmed);
    if (out.length >= 5) break;
  }
  return out;
}

function evaluateTechnicalLayer(params: {
  technicalSummary: string;
  technicalContent: string;
  technicalBullets: string[];
  verdict: string;
  summarySimple: string;
  simpleContent: string;
}): { isComplete: boolean; isMinimalPass: boolean; missingReasons: string[] } {
  const missingReasons: string[] = [];
  const normSummarySimple = normalizeCompareText(params.summarySimple);
  const normSimpleContent = normalizeCompareText(params.simpleContent);
  const normTechSummary = normalizeCompareText(params.technicalSummary);
  const normTechContent = normalizeCompareText(params.technicalContent);

  const summaryValid =
    params.technicalSummary.length >= 140 &&
    normTechSummary !== normSummarySimple;
  if (!summaryValid) {
    missingReasons.push(
      `technical_summary eksik veya çok kısa (${params.technicalSummary.length} karakter)`
    );
  }

  const contentValid =
    params.technicalContent.length >= 300 &&
    normTechContent !== normSimpleContent &&
    normTechContent !== normSummarySimple &&
    normTechContent !== normTechSummary;
  if (!contentValid) {
    missingReasons.push(
      `technical_content eksik veya çok kısa (${params.technicalContent.length} karakter)`
    );
  }

  const bulletsValid = params.technicalBullets.length >= 3;
  if (!bulletsValid) {
    missingReasons.push(
      `technical_bullets yetersiz (${params.technicalBullets.length} madde, en az 3 gerekli)`
    );
  }

  const verdictValid = params.verdict.length >= 60;
  if (!verdictValid) {
    missingReasons.push(`verdict eksik veya çok kısa (${params.verdict.length} karakter)`);
  }

  const isMinimalPass =
    params.technicalSummary.length >= 100 &&
    normTechSummary !== normSummarySimple &&
    params.technicalContent.length >= 200 &&
    normTechContent !== normSimpleContent &&
    params.technicalBullets.length >= 2;

  return {
    isComplete: missingReasons.length === 0,
    isMinimalPass,
    missingReasons,
  };
}

function stripJsonFences(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

const MAX_FACT_CHECK_ITEMS = 10;
const MAX_CANDIDATE_TITLE_CHARS = 140;
const MAX_CANDIDATE_SUMMARY_CHARS = 250;

function parsePublishedTimestamp(raw: string | null | undefined): number {
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

function truncateText(raw: string | undefined | null, maxLen: number): string {
  const clean = (raw ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function normalizeUrlForCompare(raw: string): string {
  return raw.trim().toLowerCase().replace(/\/+$/, "");
}

function normalizeBeat(raw: unknown): BeatKey {
  return normalizeBeatKey(raw);
}

function mapAudienceBadge(audience: "herkes" | "genc" | "teknik"): string {
  if (audience === "genc") return "Genç Üretici Masası";
  if (audience === "teknik") return "Derin Teknik";
  return "Herkes İçin";
}

async function enqueueJob(
  supabase: SupabaseClient,
  jobType: string,
  payload: Record<string, unknown>
) {
  const { data, error } = await safeAdminInsert(supabase, "pipeline_jobs", {
    job_type: jobType,
    type: jobType,
    status: "pending",
    payload,
  });

  if (error) {
    throw new Error(`"${jobType}" işi kuyruğa eklenemedi: ${error.message}`);
  }
  return data as Record<string, unknown>;
}

async function countPendingJobs(supabase: SupabaseClient): Promise<number> {
  const { count } = await supabase
    .from("pipeline_jobs")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  return typeof count === "number" ? count : 0;
}

// ---------------------------------------------------------------------------
// ADIM 1: scan_sources
// ---------------------------------------------------------------------------
async function executeScanSources(supabase: SupabaseClient) {
  const { data: rawSources, error: srcErr } = await supabase
    .from("sources")
    .select("*")
    .eq("is_active", true);

  if (srcErr) {
    throw new Error(`Aktif kaynaklar okunamadı: ${srcErr.message}`);
  }

  const sources: SourceRecord[] = ((rawSources ?? []) as Record<string, unknown>[])
    .map((r) => ({
      id: String(r.id ?? ""),
      name: String(r.name ?? "Kaynak"),
      url: String(r.url ?? r.feed_url ?? "").trim(),
      desk: String(r.desk ?? r.category ?? "Modeller & Kod"),
      source_type: String(r.source_type ?? r.type ?? "rss"),
    }))
    .filter((s) => s.url.startsWith("http"));

  if (sources.length === 0) {
    return {
      result: {
        message: "Aktif kaynak bulunamadı. Önce Kaynaklar sekmesinden RSS/blog ekleyin.",
        scannedSources: 0,
        freshCount: 0,
      },
      nextJobsCreated: 0,
    };
  }

  const { items, scannedCount, failedCount } = await scanActiveSources(sources);

  // `articles` tablosunda `source_url` ile zaten var olanları ele
  const { data: existingRows } = await supabase
    .from("articles")
    .select("source_url")
    .not("source_url", "is", null)
    .limit(1000);

  const existingUrls = new Set<string>(
    ((existingRows ?? []) as Record<string, unknown>[])
      .map((r) => (typeof r.source_url === "string" ? normalizeUrlForCompare(r.source_url) : ""))
      .filter(Boolean)
  );

  const freshItems = items.filter(
    (item) => !existingUrls.has(normalizeUrlForCompare(item.url))
  );

  // En taze en fazla 10 haberi kısa başlık + max 250 karakter özetle fact_check'e aktar
  const freshestCandidates: ScannedFeedItem[] = [...freshItems]
    .sort(
      (a, b) =>
        parsePublishedTimestamp(b.published_at) - parsePublishedTimestamp(a.published_at)
    )
    .slice(0, MAX_FACT_CHECK_ITEMS)
    .map((item) => ({
      ...item,
      title: truncateText(item.title, MAX_CANDIDATE_TITLE_CHARS),
      summary: truncateText(item.summary, MAX_CANDIDATE_SUMMARY_CHARS),
    }));

  let nextJobsCreated = 0;
  let nextJobId: string | null = null;

  if (freshestCandidates.length > 0) {
    const nextJob = await enqueueJob(supabase, "fact_check", {
      items: freshestCandidates,
      scannedSources: scannedCount,
    });
    nextJobId = String(nextJob.id ?? "");
    nextJobsCreated = 1;
  }

  return {
    result: {
      message:
        freshestCandidates.length > 0
          ? `${scannedCount} kaynak tarandı, ${freshItems.length} taze haberden en güncel ${freshestCandidates.length} tanesi Arda (fact_check) kuyruğuna aktarıldı.`
          : `${scannedCount} kaynak tarandı ancak yeni/işlenmemiş haber bulunamadı.`,
      scannedSources: scannedCount,
      failedSources: failedCount,
      totalFetched: items.length,
      alreadyCovered: items.length - freshItems.length,
      freshCount: freshItems.length,
      queuedCount: freshestCandidates.length,
      nextJobId,
    },
    nextJobsCreated,
  };
}

// ---------------------------------------------------------------------------
// ADIM 2: fact_check (Arda)
// ---------------------------------------------------------------------------
async function executeFactCheck(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
) {
  const rawCandidates = Array.isArray(payload.items)
    ? (payload.items as ScannedFeedItem[])
    : [];

  const candidates: ScannedFeedItem[] = [...rawCandidates]
    .sort(
      (a, b) =>
        parsePublishedTimestamp(b.published_at) - parsePublishedTimestamp(a.published_at)
    )
    .slice(0, MAX_FACT_CHECK_ITEMS)
    .map((item) => ({
      ...item,
      title: truncateText(item.title, MAX_CANDIDATE_TITLE_CHARS),
      summary: truncateText(item.summary, MAX_CANDIDATE_SUMMARY_CHARS),
    }));

  if (candidates.length === 0) {
    return {
      result: { message: "Doğrulanacak aday haber bulunamadı.", verifiedCount: 0 },
      nextJobsCreated: 0,
    };
  }

  const candidateListText = candidates
    .map(
      (item, idx) =>
        `[${idx}] ${item.title} (${item.source_name})\n    ${item.summary || "—"}`
    )
    .join("\n");

  const userPrompt = `Aşağıdaki ${candidates.length} aday haberi (index 0..${candidates.length - 1}) doğrula.
Boş hype, PR şişirmesi veya clickbait olanları ele; gerçek model, ürün, araştırma veya somut değeri olan en fazla 6 haberi onayla.
Haberin başlığını, özetini veya URL'ini JSON'da TEKRAR YAZMA; sadece index ve çok kısa gerekçe dön:
{"approved":[{"index":0,"reason":"kısa gerekçe"}]}

ADAYLAR:
${candidateListText}`;

  const llm = await runAgentLLM({
    agentSlug: "arda",
    userPrompt,
    jsonMode: true,
    temperature: 0.2,
    fallbackSystemPrompt:
      "Sen Arda, SüperZeka.club doğrulama uzmanısın. Boş hype'ı eler, yalnızca somut kaynaklı haberlerin index'lerini kısa JSON olarak dönersin.",
  });

  const parsed = JSON.parse(stripJsonFences(llm.text)) as {
    approved?: Array<Record<string, unknown>>;
    verified?: Array<Record<string, unknown>>;
    notes?: string;
  };

  const rawApproved = Array.isArray(parsed.approved)
    ? parsed.approved
    : Array.isArray(parsed.verified)
      ? parsed.verified
      : [];

  const seenIndices = new Set<number>();
  const verified: VerifiedItem[] = [];

  for (const entry of rawApproved) {
    if (!entry || typeof entry !== "object") continue;
    const rawIndex =
      typeof entry.index === "number"
        ? entry.index
        : typeof entry.index === "string" && entry.index.trim() !== ""
          ? Number(entry.index)
          : NaN;

    if (
      !Number.isInteger(rawIndex) ||
      rawIndex < 0 ||
      rawIndex >= candidates.length ||
      seenIndices.has(rawIndex)
    ) {
      continue;
    }

    seenIndices.add(rawIndex);
    const original = candidates[rawIndex];
    const reason =
      typeof entry.reason === "string" && entry.reason.trim()
        ? truncateText(entry.reason, 180)
        : typeof entry.primary_signal === "string" && entry.primary_signal.trim()
          ? truncateText(entry.primary_signal, 180)
          : undefined;

    verified.push({
      title: original.title,
      url: original.url,
      source_name: original.source_name,
      summary: original.summary,
      primary_signal: reason,
    });
  }

  let nextJobsCreated = 0;
  let nextJobId: string | null = null;

  if (verified.length > 0) {
    const nextJob = await enqueueJob(supabase, "editor_select", {
      items: verified,
    });
    nextJobId = String(nextJob.id ?? "");
    nextJobsCreated = 1;
  }

  return {
    result: {
      message:
        verified.length > 0
          ? `Arda ${candidates.length} adaydan ${verified.length} haberi doğruladı ve Kaan (editor_select) masasına iletti.`
          : `Arda ${candidates.length} adayın tamamını hype/düşük değer nedeniyle eledi.`,
      agent: llm.agentName,
      usedProvider: llm.usedProvider,
      usedModel: llm.usedModel,
      appliedRulesCount: llm.appliedRulesCount,
      inputCount: candidates.length,
      verifiedCount: verified.length,
      rejectedCount: candidates.length - verified.length,
      notes: parsed.notes ?? "",
      nextJobId,
    },
    nextJobsCreated,
  };
}

// ---------------------------------------------------------------------------
// ADIM 3: editor_select (Kaan - GYM)
// ---------------------------------------------------------------------------
async function executeEditorSelect(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
) {
  const verifiedItems = (
    Array.isArray(payload.items) ? (payload.items as VerifiedItem[]) : []
  ).slice(0, MAX_FACT_CHECK_ITEMS);

  if (verifiedItems.length === 0) {
    return {
      result: { message: "Seçilecek doğrulanmış haber yok.", selectedCount: 0 },
      nextJobsCreated: 0,
    };
  }

  const listText = verifiedItems
    .map(
      (item, idx) =>
        `[${idx}] ${truncateText(item.title, MAX_CANDIDATE_TITLE_CHARS)} (${item.source_name})\n    ${truncateText(item.summary, 200)}${item.primary_signal ? ` | Arda: ${truncateText(item.primary_signal, 100)}` : ""}`
    )
    .join("\n");

  const userPrompt = `Doğrulanmış ${verifiedItems.length} haberden (index 0..${verifiedItems.length - 1}) SüperZeka.club için en etkili 2 veya 3 haberi seç (en fazla 3).
Her seçtiğin index için beat ("models_code"|"media_prod"|"science_edu"|"economy_eco"), section ("nabiz"|"atolye"), audience ("herkes"|"genc"|"teknik") ve kısa reason (editoryal açı) yaz.
Bölüm kuralı: Model/ürün duyuruları, araştırma makaleleri, teknik haberler ve sektör gelişmeleri MUTLAKA "nabiz" olsun; "atolye" yalnızca adım adım uygulanabilir pratik rehber/eğitim ise seçilsin.
Haberin başlığını, özetini veya URL'ini JSON'da TEKRAR YAZMA; sadece şu JSON formatını dön:
{"approved":[{"index":0,"beat":"models_code","section":"nabiz","audience":"teknik","reason":"kısa gerekçe ve editoryal açı"}]}

HABERLER:
${listText}`;

  const llm = await runAgentLLM({
    agentSlug: "kaan",
    userPrompt,
    jsonMode: true,
    temperature: 0.3,
    fallbackSystemPrompt:
      "Sen Kaan, SüperZeka.club GYM'sin. En etkili 2-3 haberin index'ini seçer, masa/bölüm/kitle atayıp kısa JSON dönersin.",
  });

  const parsed = JSON.parse(stripJsonFences(llm.text)) as {
    approved?: Array<Record<string, unknown>>;
    selected?: Array<Record<string, unknown>>;
    editor_note?: string;
  };

  const rawApproved = Array.isArray(parsed.approved)
    ? parsed.approved
    : Array.isArray(parsed.selected)
      ? parsed.selected
      : [];

  const seenIndices = new Set<number>();
  const createdJobIds: string[] = [];

  for (const item of rawApproved) {
    if (createdJobIds.length >= 3) break;
    if (!item || typeof item !== "object") continue;

    const rawIndex =
      typeof item.index === "number"
        ? item.index
        : typeof item.index === "string" && item.index.trim() !== ""
          ? Number(item.index)
          : NaN;

    if (
      !Number.isInteger(rawIndex) ||
      rawIndex < 0 ||
      rawIndex >= verifiedItems.length ||
      seenIndices.has(rawIndex)
    ) {
      continue;
    }

    seenIndices.add(rawIndex);
    const original = verifiedItems[rawIndex];
    const reasonText =
      typeof item.reason === "string" && item.reason.trim()
        ? item.reason.trim()
        : typeof item.editorial_angle === "string"
          ? item.editorial_angle.trim()
          : "";

    const story: SelectedStory = {
      title: original.title,
      url: original.url,
      source_name: original.source_name || "Global Kaynak",
      summary: original.summary || original.title,
      beat: normalizeBeat(item.beat),
      section: item.section === "atolye" ? "atolye" : "nabiz",
      audience:
        item.audience === "genc" || item.audience === "teknik"
          ? item.audience
          : "herkes",
      editorial_angle: reasonText,
    };

    if (!story.title) continue;

    const job = await enqueueJob(supabase, "write_article", { story });
    createdJobIds.push(String(job.id ?? ""));
  }

  return {
    result: {
      message: `Kaan (GYM) ${createdJobIds.length} haber seçti ve ilgili masa muhabirleri için ayrı write_article işleri oluşturdu.`,
      agent: llm.agentName,
      usedProvider: llm.usedProvider,
      usedModel: llm.usedModel,
      appliedRulesCount: llm.appliedRulesCount,
      selectedCount: createdJobIds.length,
      editorNote: parsed.editor_note ?? "",
      createdJobIds,
    },
    nextJobsCreated: createdJobIds.length,
  };
}

// ---------------------------------------------------------------------------
// ADIM 4: write_article (defne / mert / selin / tarik / bora + pgvector All-Time Hafıza)
// ---------------------------------------------------------------------------
async function executeWriteArticle(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
) {
  const story = (payload.story ?? payload) as Partial<SelectedStory>;
  const title = typeof story.title === "string" ? story.title.trim() : "";
  if (!title) {
    throw new Error("write_article işinde geçerli haber başlığı (story.title) eksik.");
  }

  const beat = normalizeBeat(story.beat);
  const beatInfo = BEAT_DESCRIPTORS[beat];
  const explicitReporter =
    typeof story.reporter === "string"
      ? story.reporter.trim().toLowerCase()
      : typeof payload.reporter === "string"
        ? payload.reporter.trim().toLowerCase()
        : "";
  const reporterSlug = ALLOWED_REPORTER_SLUGS.has(explicitReporter)
    ? explicitReporter
    : beatInfo.reporterSlug;
  const section: "nabiz" | "atolye" = story.section === "atolye" ? "atolye" : "nabiz";
  const audience: "herkes" | "genc" | "teknik" =
    story.audience === "genc" || story.audience === "teknik"
      ? story.audience
      : "herkes";
  const sourceName =
    typeof story.source_name === "string" && story.source_name.trim()
      ? story.source_name.trim()
      : "Global Kaynak";
  const sourceUrl = typeof story.url === "string" ? story.url.trim() : "";

  // Muhabirin Supabase `agents` kaydını al (id, ad, rol, masa, avatar_url)
  let agentId: string | null = null;
  let authorName = beatInfo.defaultReporterName;
  let authorRole = beatInfo.defaultReporterRole;
  let authorDesk = beatInfo.deskLabel;
  let authorAvatarUrl: string | null = null;

  const { data: reporterRow } = await supabase
    .from("agents")
    .select("*")
    .eq("slug", reporterSlug)
    .maybeSingle();

  if (reporterRow && typeof reporterRow === "object") {
    const rec = reporterRow as Record<string, unknown>;
    if (typeof rec.id === "string" && rec.id.trim()) agentId = rec.id.trim();
    if (typeof rec.name === "string" && rec.name.trim()) authorName = rec.name.trim();
    if (typeof rec.role === "string" && rec.role.trim()) authorRole = rec.role.trim();
    if (typeof rec.desk === "string" && rec.desk.trim()) authorDesk = rec.desk.trim();
    if (typeof rec.avatar_url === "string" && rec.avatar_url.trim()) {
      authorAvatarUrl = rec.avatar_url.trim();
    }
  }

  // All-Time Masa Hafızası (pgvector)
  const memoryMatches = await getBeatMemory(
    beat,
    `${title}\n${story.summary ?? ""}\n${story.editorial_angle ?? ""}`
  );
  const memoryContext = formatBeatMemoryContext(memoryMatches);

  const userPrompt = `Aşağıdaki haberi SüperZeka.club okurları için sıfır gürültü, akıcı, somut ve çeviri kokmayan Türkçe ile yaz.
Klişe AI ifadelerini ("hızla değişen dünyada", "devrim niteliğinde", "oyun değiştirici", "çığır açan") ve genel geçer şablon cümleleri KESİNLİKLE KULLANMA.

ZORUNLU ÇİFT KATMAN KURALI:
Her makalede hedef kitle veya bölüm ne olursa olsun HEM **Sade Anlatım** HEM DE **Derin Teknik** katmanlarının İKİSİ BİRDEN eksiksiz, doyurucu ve birbirinden tamamen farklı derinlikte üretilmek ZORUNDADIR.

HABER BRİFİNGİ:
- Ham Başlık: ${title}
- Kaynak: ${sourceName}
- Kaynak URL: ${sourceUrl || "Belirtilmedi"}
- Özet: ${story.summary ?? "—"}
- Masa (Beat): ${beat} (${beatInfo.deskLabel})
- Bölüm: ${section}
- Hedef Kitle: ${audience}
- GYM Editoryal Açısı: ${story.editorial_angle || "Okura net, uygulanabilir ve kanıta dayalı değer sun."}

[MASA ALL-TIME HAFIZASI — GEÇMİŞ ARŞİV]
${memoryContext}
(Eğer yukarıdaki geçmiş yazılarla anlamlı bir devamlılık varsa yazıda 1 kısa cümleyle bağ kur; yoksa zorlama.)

KATMAN 1 — SADE ANLATIM (Genel okur için anlaşılır, jargonsuz, akıcı anlatım):
- "summary_simple": Makale başlığının altında görünecek 2 cümlelik akıcı, jargonsuz spot özet.
- "one_liner": "01 / Tek Cümlede Ne Oldu?" kutusu için TEK cümlelik vurucu özet. "summary_simple" metnini ASLA birebir tekrarlama; olayı başka bir net çerçeveden tek cümlede yakala.
- "daily_impact": "Günlük Hayatta Ne İşe Yarar?" için bu habere özel somut, gerçekçi 2-3 cümle.
- "content": Sade Anlatım ana gövdesi. Genel okurun keyifle okuyacağı, günlük benzetmeler ve somut örneklerle desteklenmiş, temiz Markdown formatında (## alt başlıklar + en az 3-4 akıcı paragraf) metin.

KATMAN 2 — DERİN TEKNİK (Mühendisler ve ileri seviye üreticiler için ZORUNLU teknik derinlik):
- "technical_summary": Derin Teknik sekmesinin üst özet kutusu için 3-4 cümlelik (en az 180 karakter) gerçek mimari ve mühendislik özeti. "summary_simple" metnini KESİNLİKLE tekrarlama.
- "technical_content": Derin Teknik sekmesinin ana gövdesi. Temiz Markdown formatında (## Mimari & Algoritma, ## Sistem ve Üretim Etkileri gibi alt başlıklarla) en az 2-3 detaylı paragraf (en az 400 karakter): mimari detaylar, model/algoritma yaklaşımı, bağlam/gecikme/maliyet/donanım veya entegrasyon dengeleri ve teknik kısıtlar.
- "technical_bullets": Derin Teknik sekmesi için bu habere özel 3-4 somut mühendislik maddesi (dizi; her madde en az 1 tam cümle ve somut teknik bilgi içermeli).
- "code_snippet": YALNIZCA haberde/kaynakta gerçekten API çağrısı, CLI komutu, yapılandırma veya kod örneği varsa somut ve kısa örnek yaz; yoksa KESİNLİKLE null döndür (uydurma kod veya açıklama yorumu yazma).
- "verdict": "SüperZeka Kararı" için bu habere özel 2-3 cümlelik dürüst, net editoryal değerlendirme (kim ne zaman dikkate almalı, gerçek teknik/stratejik etki nedir?).

SOSYAL & ETİKET ALANLARI:
- "x_summary": X (Twitter) için şablon olmayan, merak uyandıran, akıllı ve abartısız 1-2 cümlelik gerçek paylaşım metni. Tırnak işareti içine ALMA.
- "discussion_prompt": Okuru tartışmaya çeken, bu habere özel tek ve keskin bir soru. Başında veya sonunda tırnak işareti (") KULLANMA.
- "tags": Bu habere özel 3-5 somut etiket (örn. model adı, şirket, teknoloji, kavram). "Herkes İçin" veya "Ücretsiz AI Aracı" gibi jenerik etiketler KULLANMA.

YALNIZCA şu JSON şemasına tam uyumlu yanıt ver:
{
  "title": "Güçlü Türkçe editoryal başlık",
  "slug": "turkce-karaktersiz-kucuk-harf-slug",
  "summary_simple": "2 cümlelik keskin Sade Anlatım spot özeti",
  "one_liner": "Spot özeti tekrarlamayan tek cümlelik vurucu özet",
  "daily_impact": "Bu habere özel 2-3 cümlelik günlük hayat etkisi",
  "content": "## Alt Başlık\\n\\nGenel okur için temiz Markdown formatında akıcı içerik...",
  "technical_summary": "Derin Teknik sekmesi için 3-4 cümlelik mimari ve mühendislik özeti",
  "technical_content": "## Mimari ve Algoritma Analizi\\n\\nMühendisler için detaylı teknik çözümleme...\\n\\n## Üretim ve Ölçekleme Etkileri\\n\\nGecikme, maliyet, entegrasyon ve teknik kısıtlar...",
  "technical_bullets": [
    "Somut teknik/mimari madde 1",
    "Somut teknik/mimari madde 2",
    "Somut teknik/mimari madde 3"
  ],
  "code_snippet": null,
  "verdict": "Bu habere özel SüperZeka Kararı",
  "x_summary": "Şablon olmayan, merak uyandıran gerçek X paylaşım metni",
  "discussion_prompt": "Tırnaksız, habere özel gerçek tartışma sorusu?",
  "tags": ["Etiket1", "Etiket2", "Etiket3"]
}`;

  const llm = await runAgentLLM({
    agentSlug: reporterSlug,
    userPrompt,
    jsonMode: true,
    responseSchema: WRITE_ARTICLE_RESPONSE_SCHEMA,
    temperature: 0.45,
    fallbackSystemPrompt: `Sen SüperZeka.club'ın ${beatInfo.deskLabel} (${beat}) masası muhabiri ${authorName}'sin. Her makalede hem Sade Anlatım hem de Derin Teknik (mimari, model/algoritma ve teknik etki analizi) katmanlarını eksiksiz, somut ve abartısız Türkçe ile yazarsın.`,
  });

  const parsed = JSON.parse(stripJsonFences(llm.text)) as Record<string, unknown>;
  const finalTitle =
    typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : title;
  const baseSlug =
    slugifyTr(
      typeof parsed.slug === "string" && parsed.slug.trim() ? parsed.slug : finalTitle
    ) || `haber-${Date.now()}`;

  const summarySimple =
    typeof parsed.summary_simple === "string" && parsed.summary_simple.trim()
      ? parsed.summary_simple.trim()
      : typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary.trim()
        : story.summary ?? finalTitle;

  const oneLiner =
    typeof parsed.one_liner === "string" && parsed.one_liner.trim()
      ? stripSurroundingQuotes(parsed.one_liner)
      : "";

  const dailyImpact =
    typeof parsed.daily_impact === "string" && parsed.daily_impact.trim()
      ? parsed.daily_impact.trim()
      : "";

  const finalContent =
    typeof parsed.content === "string" && parsed.content.trim()
      ? parsed.content.trim()
      : summarySimple;

  let technicalSummary =
    typeof parsed.technical_summary === "string" && parsed.technical_summary.trim()
      ? parsed.technical_summary.trim()
      : typeof parsed.technical_note === "string" && parsed.technical_note.trim()
        ? parsed.technical_note.trim()
        : "";

  let technicalContent =
    typeof parsed.technical_content === "string" && parsed.technical_content.trim()
      ? parsed.technical_content.trim()
      : "";

  let technicalBullets = cleanTechnicalBullets(parsed.technical_bullets, [
    summarySimple,
    technicalSummary,
  ]);

  let codeSnippet = sanitizeCodeSnippet(parsed.code_snippet);

  let verdict =
    typeof parsed.verdict === "string" && parsed.verdict.trim()
      ? parsed.verdict.trim()
      : "";

  // -------------------------------------------------------------------------
  // ZORUNLU DERİN TEKNİK KONTROLÜ & OTOMATİK TAMAMLAMA
  // Derin Teknik boş veya çok kısa döndüyse makaleyi eksik kaydetme; aynı akışta tamamla.
  // -------------------------------------------------------------------------
  let technicalAutoCompleted = false;
  let techCheck = evaluateTechnicalLayer({
    technicalSummary,
    technicalContent,
    technicalBullets,
    verdict,
    summarySimple,
    simpleContent: finalContent,
  });

  if (!techCheck.isComplete) {
    console.warn(
      `[/api/admin/pipeline/tick] ${reporterSlug} için Derin Teknik eksik/kısa (${techCheck.missingReasons.join(
        "; "
      )}); otomatik tamamlama adımı çalıştırılıyor...`
    );

    const completionPrompt = `Aşağıdaki SüperZeka.club makalesinin Sade Anlatım katmanı hazır, ancak **Derin Teknik** katmanı eksik veya yetersiz kaldı.
Eksik kalan alanları (${techCheck.missingReasons.join(", ")}) mühendisler ve teknik üreticiler için sıfır klişe, derin, somut Türkçe ile TAMAMLA.

HABER BRİFİNGİ:
- Başlık: ${finalTitle}
- Kaynak: ${sourceName} (${sourceUrl || "Belirtilmedi"})
- Ham Özet: ${story.summary ?? "—"}
- Masa: ${beatInfo.deskLabel} (${beat})
- Sade Özet: ${summarySimple}

SADE ANLATIM METNİ:
${finalContent.slice(0, 2600)}

ZORUNLU DERİN TEKNİK KURALLARI:
- "technical_summary": En az 3-4 cümle (en az 180 karakter) mimari ve mühendislik özeti. Sade özeti tekrarlama.
- "technical_content": En az 2-3 detaylı paragraf (en az 400 karakter), temiz Markdown (## Mimari & Algoritma Analizi, ## Teknik Etkiler & Üretim Kısıtları gibi alt başlıklarla): model/algoritma mimarisi, hesaplama/bellek/gecikme/maliyet dengesi, entegrasyon ve sistem etkileri.
- "technical_bullets": Habere özel 3-4 somut mühendislik maddesi (her biri en az 1 tam cümle).
- "code_snippet": Yalnızca haberde gerçek API/CLI/kod örneği varsa doldur, yoksa KESİNLİKLE null dön.
- "verdict": Habere özel 2-3 cümlelik (en az 80 karakter) net ve dürüst SüperZeka Kararı.

YALNIZCA şu JSON formatında yanıt ver:
{
  "technical_summary": "...",
  "technical_content": "## Mimari ve Algoritma Analizi\\n\\n...\\n\\n## Teknik Etkiler ve Üretim Değerlendirmesi\\n\\n...",
  "technical_bullets": ["Madde 1", "Madde 2", "Madde 3"],
  "code_snippet": null,
  "verdict": "..."
}`;

    const completionLlm = await runAgentLLM({
      agentSlug: reporterSlug,
      userPrompt: completionPrompt,
      jsonMode: true,
      responseSchema: TECHNICAL_COMPLETION_RESPONSE_SCHEMA,
      temperature: 0.35,
      fallbackSystemPrompt: `Sen SüperZeka.club'ın ${beatInfo.deskLabel} masası kıdemli teknik muhabiri ${authorName}'sin. Yalnızca kanıta dayalı, mimari ve mühendislik odaklı Derin Teknik analizler üretirsin.`,
    });

    const completed = JSON.parse(
      stripJsonFences(completionLlm.text)
    ) as Record<string, unknown>;

    const nextTechSummary =
      typeof completed.technical_summary === "string"
        ? completed.technical_summary.trim()
        : "";
    if (
      nextTechSummary.length > technicalSummary.length &&
      normalizeCompareText(nextTechSummary) !== normalizeCompareText(summarySimple)
    ) {
      technicalSummary = nextTechSummary;
    }

    const nextTechContent =
      typeof completed.technical_content === "string"
        ? completed.technical_content.trim()
        : "";
    if (
      nextTechContent.length > technicalContent.length &&
      normalizeCompareText(nextTechContent) !== normalizeCompareText(finalContent)
    ) {
      technicalContent = nextTechContent;
    }

    const nextBullets = cleanTechnicalBullets(completed.technical_bullets, [
      summarySimple,
      technicalSummary,
    ]);
    if (nextBullets.length > technicalBullets.length) {
      technicalBullets = nextBullets;
    }

    if (!codeSnippet) {
      codeSnippet = sanitizeCodeSnippet(completed.code_snippet);
    }

    const nextVerdict =
      typeof completed.verdict === "string" ? completed.verdict.trim() : "";
    if (nextVerdict.length > verdict.length) {
      verdict = nextVerdict;
    }

    technicalAutoCompleted = true;
    techCheck = evaluateTechnicalLayer({
      technicalSummary,
      technicalContent,
      technicalBullets,
      verdict,
      summarySimple,
      simpleContent: finalContent,
    });

    if (!techCheck.isMinimalPass) {
      throw new Error(
        `Derin Teknik katmanı otomatik tamamlamaya rağmen eksik kaldı (${techCheck.missingReasons.join(
          "; "
        )}); makale eksik kaydedilmedi.`
      );
    }
  }

  const xSummary =
    typeof parsed.x_summary === "string" && parsed.x_summary.trim()
      ? stripSurroundingQuotes(parsed.x_summary)
      : "";

  const discussionPrompt =
    typeof parsed.discussion_prompt === "string" && parsed.discussion_prompt.trim()
      ? stripSurroundingQuotes(parsed.discussion_prompt)
      : "";

  const GENERIC_BANNED_TAGS = new Set([
    "herkes için",
    "ücretsiz ai aracı",
    "ucretsiz ai araci",
  ]);
  const rawTags = Array.isArray(parsed.tags)
    ? parsed.tags
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t) => t.trim().replace(/^#+/, ""))
        .filter((t) => t.length > 0 && !GENERIC_BANNED_TAGS.has(t.toLocaleLowerCase("tr-TR")))
        .slice(0, 5)
    : [];
  const tags = rawTags.length > 0 ? rawTags : [beatInfo.deskLabel];

  // 768 boyutlu pgvector embedding hesapla
  const embedding = await createEmbedding(
    `${finalTitle}\n\n${summarySimple}\n\n${finalContent}`
  );

  // Slug çakışması varsa benzersiz son ek ekle
  let uniqueSlug = baseSlug;
  const { data: slugCheck } = await supabase
    .from("articles")
    .select("id")
    .eq("slug", uniqueSlug)
    .maybeSingle();
  if (slugCheck) {
    uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  }

  const resolvedTrack =
    section === "atolye" ? resolveWorkshopTrack(beat, audience) : null;
  const category =
    section === "atolye" ? beatInfo.deskLabel : beatInfo.nabizCategory;

  const paragraphs = finalContent
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const effectiveAuthorName =
    llm.agentName && llm.agentName !== reporterSlug ? llm.agentName : authorName;

  const articlePayload: Record<string, unknown> = {
    title: finalTitle,
    slug: uniqueSlug,
    section,
    audience,
    beat,
    agent_id: agentId,
    category,
    track: resolvedTrack,
    audience_badge: mapAudienceBadge(audience),
    summary: summarySimple,
    subtitle: summarySimple,
    summary_simple: summarySimple,
    one_liner: oneLiner || null,
    daily_impact: dailyImpact || null,
    content: finalContent,
    simple_content: finalContent,
    technical_summary: technicalSummary,
    technical_content: technicalContent,
    technical_bullets: technicalBullets,
    code_snippet: codeSnippet,
    verdict: verdict || null,
    x_summary: xSummary || null,
    discussion_prompt: discussionPrompt || null,
    source_name: sourceName,
    source_url: sourceUrl || null,
    cover_image: beatInfo.coverImage,
    tags,
    tools_needed: [],
    status: "draft",
    ...(embedding ? { embedding } : {}),
    agent_meta: {
      compiledBy: `${effectiveAuthorName} • ${authorDesk}`,
      sourceCount: 1,
      sources: [sourceUrl ? `${sourceName} (${sourceUrl})` : sourceName],
      verifiedAt: "Arda + Kaan Onaylı",
      xHandle: "@superzekaclub",
      xSummary,
      author: {
        id: agentId,
        slug: reporterSlug,
        name: effectiveAuthorName,
        role: authorRole,
        desk: authorDesk,
        avatarUrl: authorAvatarUrl,
      },
    },
    simple: {
      tldr: oneLiner,
      dailyImpact,
      paragraphs: paragraphs.length > 0 ? paragraphs : [summarySimple],
      keyTakeaways: [],
    },
    technical: {
      executiveSummary: technicalSummary,
      deepAnalysis: technicalContent,
      architectureNotes: technicalBullets,
      specs: [],
      costAndApiAnalysis: "",
      codeOrPromptExample: codeSnippet
        ? {
            label: "Kod / API Örneği",
            language: inferCodeLanguage(codeSnippet),
            snippet: codeSnippet,
          }
        : null,
      builderVerdict: verdict,
    },
    spark: {
      question: discussionPrompt,
      contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Sorusu",
      promptTag: beatInfo.deskLabel.toLocaleUpperCase("tr-TR"),
      initialComments: [],
    },
  };

  const { data: createdArticle, error: insertErr } = await safeAdminInsert(
    supabase,
    "articles",
    articlePayload
  );

  if (insertErr || !createdArticle) {
    throw new Error(`Taslak yazı kaydedilemedi: ${insertErr?.message ?? "Bilinmeyen hata"}`);
  }

  const createdArticleId = String((createdArticle as Record<string, unknown>).id ?? "");

  // Makale taslağı kaydedildikten sonra İpek için otomatik 16:9 kapak görseli işi kuyruğa eklenir
  let coverJobId: string | null = null;
  if (createdArticleId) {
    try {
      const coverJob = await enqueueJob(supabase, "generate_cover_image", {
        article_id: createdArticleId,
        slug: uniqueSlug,
        title: finalTitle,
        summary: summarySimple,
        beat,
        desk_label: beatInfo.deskLabel,
      });
      coverJobId = String(coverJob.id ?? "");
    } catch (coverQueueErr) {
      // Kuyruğa ekleme hatası makale taslağını bozmasın; sadece logla
      console.warn(
        `[/api/admin/pipeline/tick] generate_cover_image kuyruğa eklenemedi (${createdArticleId}):`,
        coverQueueErr
      );
    }
  }

  return {
    result: {
      message: `${effectiveAuthorName} (${beatInfo.deskLabel}) "${finalTitle}" taslağını Sade + Derin Teknik katmanlarıyla oluşturdu${
        technicalAutoCompleted ? " (Derin Teknik otomatik tamamlandı)" : ""
      } (${memoryMatches.length} hafıza kaydı)${
        coverJobId ? " ve İpek için kapak görseli kuyruğa eklendi." : "."
      }`,
      reporter: reporterSlug,
      agentName: effectiveAuthorName,
      beat,
      section,
      audience,
      memoryHits: memoryMatches.length,
      technicalAutoCompleted,
      embeddingGenerated: Boolean(embedding),
      usedProvider: llm.usedProvider,
      usedModel: llm.usedModel,
      articleId: createdArticleId,
      articleTitle: finalTitle,
      articleSlug: uniqueSlug,
      coverJobId,
    },
    nextJobsCreated: coverJobId ? 1 : 0,
  };
}

// ---------------------------------------------------------------------------
// ADIM 5: generate_cover_image (İpek — 16:9 Editoryal Kapak Görseli)
// Hata veya timeout durumunda makale taslağına dokunulmaz, yalnız iş `failed` olur.
// ---------------------------------------------------------------------------
async function executeGenerateCoverImage(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
) {
  const articleId =
    typeof payload.article_id === "string" ? payload.article_id.trim() : "";
  if (!articleId) {
    throw new Error("generate_cover_image işinde article_id eksik.");
  }

  let title = typeof payload.title === "string" ? payload.title.trim() : "";
  let summary = typeof payload.summary === "string" ? payload.summary.trim() : "";
  let slug = typeof payload.slug === "string" ? payload.slug.trim() : "";
  let beat = typeof payload.beat === "string" ? payload.beat.trim() : "";
  let deskLabel =
    typeof payload.desk_label === "string" ? payload.desk_label.trim() : "";

  if (!title || !slug) {
    const { data: articleRow } = await supabase
      .from("articles")
      .select("*")
      .eq("id", articleId)
      .maybeSingle();

    if (!articleRow) {
      throw new Error(`Kapak üretilecek makale bulunamadı (id: ${articleId}).`);
    }

    const rec = articleRow as Record<string, unknown>;
    if (!title && typeof rec.title === "string") title = rec.title.trim();
    if (!slug && typeof rec.slug === "string") slug = rec.slug.trim();
    if (!summary) {
      const candidate = rec.summary_simple ?? rec.summary ?? rec.subtitle;
      if (typeof candidate === "string") summary = candidate.trim();
    }
    if (!beat && typeof rec.beat === "string") beat = rec.beat.trim();
  }

  if (!title) {
    throw new Error(`Makale başlığı boş olduğu için kapak görseli üretilemedi (${articleId}).`);
  }

  const prompt = buildArticleCoverPrompt({
    title,
    summary: summary || title,
    beat,
    deskLabel,
  });

  const generated = await generateImageWithIpek({
    prompt,
    aspectRatio: "16:9",
  });

  const safeSlug = slugifyTr(slug || title).slice(0, 64) || articleId.slice(0, 12);
  const ext = extensionForMimeType(generated.mimeType);
  const storagePath = `covers/${safeSlug}-${Date.now()}.${ext}`;

  const uploaded = await uploadImageToSupabaseStorage(supabase, {
    path: storagePath,
    bytes: generated.bytes,
    mimeType: generated.mimeType,
  });

  const { error: updateErr } = await safeAdminUpdate(supabase, "articles", articleId, {
    cover_image_url: uploaded.publicUrl,
    cover_image: uploaded.publicUrl,
  });

  if (updateErr) {
    throw new Error(
      `Kapak görseli yüklendi ancak makale kaydı güncellenemedi: ${updateErr.message}`
    );
  }

  try {
    revalidatePath("/", "layout");
  } catch {
    // Cron veya non-request ortamında revalidatePath başarısız olursa yoksay
  }

  return {
    result: {
      message: `${generated.agentName} "${title}" için 16:9 kapak görseli üretti ve kaydetti.`,
      agent: generated.agentName,
      usedProvider: generated.usedProvider,
      usedModel: generated.usedModel,
      appliedRulesCount: generated.appliedRulesCount,
      articleId,
      bucket: uploaded.bucket,
      storagePath: uploaded.path,
      coverImageUrl: uploaded.publicUrl,
    },
    nextJobsCreated: 0,
  };
}

// ---------------------------------------------------------------------------
// ANA TICK İŞLEYİCİSİ
// ---------------------------------------------------------------------------
async function handleTick(request: Request) {
  const unauthorized = await requireAdminOrCron(request);
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  // En eski pending işi al
  const { data: pendingList, error: fetchErr } = await supabase
    .from("pipeline_jobs")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(1);

  if (fetchErr) {
    console.error("[/api/admin/pipeline/tick] Kuyruk okuma hatası:", fetchErr);
    return NextResponse.json(
      { error: fetchErr.message || "Kuyruk okunamadı." },
      { status: 500 }
    );
  }

  const job = pendingList?.[0] as Record<string, unknown> | undefined;
  if (!job) {
    return NextResponse.json({
      status: "idle",
      message: "Kuyrukta bekleyen iş yok.",
      remainingPending: 0,
    });
  }

  const jobId = String(job.id ?? "");
  const jobType = String(job.job_type ?? job.type ?? "");
  const payload =
    job.payload && typeof job.payload === "object" && !Array.isArray(job.payload)
      ? (job.payload as Record<string, unknown>)
      : {};

  // İşlemi `processing` olarak işaretle
  await safeAdminUpdate(supabase, "pipeline_jobs", jobId, {
    status: "processing",
    started_at: new Date().toISOString(),
  });

  try {
    let outcome: { result: Record<string, unknown>; nextJobsCreated: number };

    switch (jobType) {
      case "scan_sources":
        outcome = await executeScanSources(supabase);
        break;
      case "fact_check":
        outcome = await executeFactCheck(supabase, payload);
        break;
      case "editor_select":
        outcome = await executeEditorSelect(supabase, payload);
        break;
      case "write_article":
        outcome = await executeWriteArticle(supabase, payload);
        break;
      case "generate_cover_image":
        outcome = await executeGenerateCoverImage(supabase, payload);
        break;
      default:
        throw new Error(`Desteklenmeyen iş türü: ${jobType}`);
    }

    await safeAdminUpdate(supabase, "pipeline_jobs", jobId, {
      status: "completed",
      result: outcome.result,
      completed_at: new Date().toISOString(),
    });

    const remainingPending = await countPendingJobs(supabase);

    return NextResponse.json({
      status: "completed",
      jobId,
      jobType,
      result: outcome.result,
      nextJobsCreated: outcome.nextJobsCreated,
      remainingPending,
    });
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "İş çalıştırılırken beklenmeyen hata oluştu.";
    console.error(`[/api/admin/pipeline/tick] İş (${jobType} / ${jobId}) başarısız:`, err);

    await safeAdminUpdate(supabase, "pipeline_jobs", jobId, {
      status: "failed",
      error_message: errorMessage,
      error: errorMessage,
      completed_at: new Date().toISOString(),
    });

    const remainingPending = await countPendingJobs(supabase);

    return NextResponse.json(
      {
        status: "failed",
        jobId,
        jobType,
        error: errorMessage,
        remainingPending,
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return handleTick(request);
}

export async function GET(request: Request) {
  return handleTick(request);
}
