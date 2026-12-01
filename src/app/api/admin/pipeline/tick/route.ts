import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdminOrCron } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminInsert, safeAdminUpdate } from "@/lib/admin-db";
import { runAgentLLM } from "@/lib/ai/router";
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

type BeatKey = "models_code" | "media_prod" | "science_edu" | "econ_tools";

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
}

const BEAT_TO_REPORTER: Record<BeatKey, string> = {
  models_code: "defne",
  media_prod: "mert",
  science_edu: "selin",
  econ_tools: "tarik",
};

const BEAT_TO_CATEGORY: Record<BeatKey, string> = {
  models_code: "Modeller",
  media_prod: "Girişim",
  science_edu: "Modeller",
  econ_tools: "Girişim",
};

const BEAT_TO_COVER: Record<BeatKey, string> = {
  models_code: "/images/editorial-edge.jpg",
  media_prod: "/images/editorial-agents.jpg",
  science_edu: "/images/editorial-hero.jpg",
  econ_tools: "/images/editorial-hardware.jpg",
};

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
  const val = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (
    val === "models_code" ||
    val === "media_prod" ||
    val === "science_edu" ||
    val === "econ_tools"
  ) {
    return val;
  }
  if (val.includes("medya") || val.includes("media")) return "media_prod";
  if (val.includes("bilim") || val.includes("science") || val.includes("edu")) {
    return "science_edu";
  }
  if (val.includes("ekonomi") || val.includes("econ") || val.includes("dizin")) {
    return "econ_tools";
  }
  return "models_code";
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
    disableThinking: true,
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
Her seçtiğin index için beat ("models_code"|"media_prod"|"science_edu"|"econ_tools"), section ("nabiz"|"atolye"), audience ("herkes"|"genc"|"teknik") ve kısa reason (editoryal açı) yaz.
Haberin başlığını, özetini veya URL'ini JSON'da TEKRAR YAZMA; sadece şu JSON formatını dön:
{"approved":[{"index":0,"beat":"models_code","section":"nabiz","audience":"teknik","reason":"kısa gerekçe ve editoryal açı"}]}

HABERLER:
${listText}`;

  const llm = await runAgentLLM({
    agentSlug: "kaan",
    userPrompt,
    jsonMode: true,
    temperature: 0.3,
    disableThinking: true,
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
// ADIM 4: write_article (defne / mert / selin / tarik + pgvector All-Time Hafıza)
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
  const reporterSlug = BEAT_TO_REPORTER[beat];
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

  // Muhabirin Supabase `agents.id` kaydını al
  let agentId: string | null = null;
  const { data: reporterRow } = await supabase
    .from("agents")
    .select("id")
    .eq("slug", reporterSlug)
    .maybeSingle();
  if (reporterRow && typeof (reporterRow as Record<string, unknown>).id === "string") {
    agentId = (reporterRow as Record<string, unknown>).id as string;
  }

  // All-Time Masa Hafızası (pgvector)
  const memoryMatches = await getBeatMemory(
    beat,
    `${title}\n${story.summary ?? ""}\n${story.editorial_angle ?? ""}`
  );
  const memoryContext = formatBeatMemoryContext(memoryMatches);

  const userPrompt = `Aşağıdaki haberi SüperZeka.club okurları için sıfır gürültü, akıcı, somut ve çeviri kokmayan Türkçe ile yaz.
Klişe AI ifadelerini ("hızla değişen dünyada", "devrim niteliğinde", "oyun değiştirici") KESİNLİKLE KULLANMA.

HABER BRİFİNGİ:
- Ham Başlık: ${title}
- Kaynak: ${sourceName}
- Kaynak URL: ${sourceUrl || "Belirtilmedi"}
- Özet: ${story.summary ?? "—"}
- Masa (Beat): ${beat}
- Bölüm: ${section}
- Hedef Kitle: ${audience}
- GYM Editoryal Açısı: ${story.editorial_angle || "Okura net, uygulanabilir ve kanıta dayalı değer sun."}

[MASA ALL-TIME HAFIZASI — GEÇMİŞ ARŞİV]
${memoryContext}
(Eğer yukarıdaki geçmiş yazılarla anlamlı bir devamlılık varsa yazıda 1 kısa cümleyle bağ kur; yoksa zorlama.)

YALNIZCA şu JSON formatında yanıt ver:
{
  "title": "Güçlü Türkçe editoryal başlık",
  "slug": "turkce-karaktersiz-kucuk-harf-slug",
  "summary": "2 cümlelik keskin özet",
  "content": "## Alt Başlık\\n\\nTemiz Markdown formatında akıcı içerik...",
  "technical_note": "Geliştirici/üretici için 2-3 cümlelik teknik özet",
  "x_summary": "X (Twitter) için 1-2 cümlelik zeki, abartısız paylaşım notu",
  "tags": ["Etiket1", "Etiket2", "Etiket3"]
}`;

  const llm = await runAgentLLM({
    agentSlug: reporterSlug,
    userPrompt,
    jsonMode: true,
    temperature: 0.45,
    fallbackSystemPrompt: `Sen SüperZeka.club'ın ${beat} masası muhabiri ${reporterSlug}'sin. Akıcı, somut ve abartısız Türkçe teknoloji/yapay zeka haberleri ve rehberleri yazarsın.`,
  });

  const parsed = JSON.parse(stripJsonFences(llm.text)) as Record<string, unknown>;
  const finalTitle =
    typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : title;
  const baseSlug =
    slugifyTr(
      typeof parsed.slug === "string" && parsed.slug.trim() ? parsed.slug : finalTitle
    ) || `haber-${Date.now()}`;
  const finalSummary =
    typeof parsed.summary === "string" && parsed.summary.trim()
      ? parsed.summary.trim()
      : story.summary ?? finalTitle;
  const finalContent =
    typeof parsed.content === "string" && parsed.content.trim()
      ? parsed.content.trim()
      : finalSummary;
  const technicalNote =
    typeof parsed.technical_note === "string" ? parsed.technical_note.trim() : "";
  const xSummary =
    typeof parsed.x_summary === "string" && parsed.x_summary.trim()
      ? parsed.x_summary.trim()
      : finalSummary;
  const tags = Array.isArray(parsed.tags)
    ? parsed.tags
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .slice(0, 5)
    : [BEAT_TO_CATEGORY[beat], "AI"];

  // 768 boyutlu pgvector embedding hesapla
  const embedding = await createEmbedding(
    `${finalTitle}\n\n${finalSummary}\n\n${finalContent}`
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

  const category =
    section === "atolye"
      ? audience === "herkes"
        ? "Günlük Hayat"
        : "Üretim Masası"
      : BEAT_TO_CATEGORY[beat];

  const paragraphs = finalContent
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const articlePayload: Record<string, unknown> = {
    title: finalTitle,
    slug: uniqueSlug,
    section,
    audience,
    beat,
    agent_id: agentId,
    category,
    track: section === "atolye" ? category : null,
    audience_badge: mapAudienceBadge(audience),
    summary: finalSummary,
    subtitle: finalSummary,
    content: finalContent,
    simple_content: finalContent,
    technical_content: technicalNote || null,
    source_name: sourceName,
    source_url: sourceUrl || null,
    cover_image: BEAT_TO_COVER[beat],
    tags,
    status: "draft",
    ...(embedding ? { embedding } : {}),
    agent_meta: {
      compiledBy: `${llm.agentName} (Otonom Masa)`,
      sourceCount: 1,
      sources: [sourceUrl ? `${sourceName} (${sourceUrl})` : sourceName],
      verifiedAt: "Arda + Kaan Onaylı",
      xHandle: "@superzekaclub",
      xSummary,
    },
    simple: {
      tldr: finalSummary,
      dailyImpact: finalSummary,
      paragraphs: paragraphs.length > 0 ? paragraphs : [finalSummary],
      tryIn30Seconds: {
        title: "30 Saniyede Nasıl Denersin?",
        steps: [
          "İlgili duyuru veya aracı aç.",
          "Yazıdaki temel yaklaşımı kendi iş akışında test et.",
          "Etkisini ekibinle veya Kulüp'te paylaş.",
        ],
      },
      keyTakeaways: [finalSummary, `Masa: ${beat} • Muhabir: ${llm.agentName}`],
    },
    technical: {
      executiveSummary: technicalNote || finalSummary,
      architectureNotes: [technicalNote || finalSummary],
      specs: [
        { label: "Masa", value: beat },
        { label: "Muhabir", value: llm.agentName },
        { label: "Üreten Model", value: `${llm.usedProvider}/${llm.usedModel}` },
      ],
      costAndApiAnalysis: "Kaynak bağlantısından güncel fiyat ve limitleri doğrulayın.",
      codeOrPromptExample: {
        label: sourceUrl ? `Birincil Kaynak (${sourceName})` : "Editör Notu",
        language: "text",
        snippet: sourceUrl || finalSummary,
      },
      builderVerdict: "Önce dar kapsamlı bir testle doğrulayıp ardından üretime alın.",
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

  return {
    result: {
      message: `${llm.agentName} (${beat}) "${finalTitle}" taslağını oluşturdu (${memoryMatches.length} hafıza kaydı kullanıldı).`,
      reporter: reporterSlug,
      agentName: llm.agentName,
      beat,
      section,
      audience,
      memoryHits: memoryMatches.length,
      embeddingGenerated: Boolean(embedding),
      usedProvider: llm.usedProvider,
      usedModel: llm.usedModel,
      articleId: String((createdArticle as Record<string, unknown>).id ?? ""),
      articleTitle: finalTitle,
      articleSlug: uniqueSlug,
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
