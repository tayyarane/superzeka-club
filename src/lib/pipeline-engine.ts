import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { safeAdminInsert, safeAdminUpdate } from "@/lib/admin-db";
import { runTaskLLM } from "@/lib/ai-router";
import {
  buildArticleCoverPrompt,
  extensionForMimeType,
  generateImageWithIpek,
  mirrorOfficialImageToSupabaseStorage,
  uploadImageToSupabaseStorage,
} from "@/lib/ai/image-gen";
import {
  createEmbedding,
  formatBeatMemoryContext,
  getBeatMemory,
  getInternalLinkCandidates,
} from "@/lib/ai/memory";
import {
  scanActiveSources,
  type SourceRecord,
} from "@/lib/ai/rss-scanner";
import {
  clusterAndScoreCandidates,
  type StoryCluster,
} from "@/lib/ai/clustering";
import { fetchReadableSourceText } from "@/lib/ai/readability";
import {
  isPrimaryMediaAllowedPage,
  researchTopic,
  type DiscoveredToolCandidate,
  type PrimaryMediaAsset,
  type ResearchDossier,
} from "@/lib/researcher";
import { publishArticleToX } from "@/lib/x-client";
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

// ----------------------------------------------------------------------------
// Sabitler & Zombi Koruma Ayarları
// ----------------------------------------------------------------------------
const MAX_FACT_CHECK_CLUSTERS = 20;
const MAX_STORIES_PER_CYCLE = 4;
const MIN_KAAN_IMPACT_SCORE = 7.5;
const MIN_KAAN_REVIEW_SCORE = 80;
const MAX_EDITOR_REVISIONS = 1;
const LOCK_DURATION_MS = 8 * 60 * 1000; // 8 dakika iş kilidi

// ----------------------------------------------------------------------------
// Masa Bazlı Belirgin Muhabir Sesleri (Tekdüze Üslubu Kırma Kuralı)
// ----------------------------------------------------------------------------
const DESK_VOICE_PROFILES: Record<BeatKey, { persona: string; checklist: string }> = {
  models_code: {
    persona:
      "Defne — Kıdemli, şüpheci bir makine öğrenmesi (ML) mühendisi ve yazılım gazetecisi. Pazarlama broşürlerine kanmaz; mimari farkı, benchmark geçerliliğini (veri kirliliği / eval overfitting riski dahil), açık kaynak ağırlık ve lisans koşullarını, VRAM/çıkarım gecikmesini ve geliştirici token maliyetini soğukkanlıca didikler.",
    checklist:
      "Mimari yenilik gerçek mi yoksa ölçekleme mi? Benchmark karşılaştırması hangi testlerde (SWE-bench, GPQA, AIME, MMMU vb.) anlamlı? Ağırlıklar açık mı, geliştirici API/donanım maliyeti ne?",
  },
  economy_eco: {
    persona:
      "Tarık — Keskin bir teknoloji ekonomisi, girişim ve strateji analisti. Birim ekonomi (unit economics), dağıtım kanalı üstünlüğü, rekabet hendeği (moat), fiyatlama gücü, kurumsal geçiş maliyeti ve regülasyonun bilançoya etkisine odaklanır.",
    checklist:
      "Bu hamlenin birim ekonomisi nasıl çalışıyor? Gerçek bir rekabet hendeği (veri, dağıtım, ekosistem kilidi) var mı? Hangi rakibin pazar payı veya fiyatlama gücü doğrudan tehdit altında?",
  },
  science_edu: {
    persona:
      "Selin — Titiz bir bilim ve akademik araştırma muhabiri. Hakemli kanıt ile ön-baskı (preprint) ayrımını net kurar; deney tasarımını, örneklem/kontrol grubunu, tekrarlanabilirlik durumunu ve klinik/akademik/eğitim sınırlılıklarını açıkça vurgular.",
    checklist:
      "Çalışma hakemli mi yoksa arXiv ön-baskısı mı? Deney tasarımı, veri seti ve kontrol grubu ne kadar sağlam? Tekrarlanabilirlik ve gerçek dünya sınırlılıkları neler?",
  },
  media_prod: {
    persona:
      "Mert — Üretim pratiğinin içinden gelen yaratıcı medya ve stüdyo teknolojileri muhabiri. Gerçek yaratıcı iş akışını, render/üretim hızını, tutarlılık kontrolünü, telif/ticari kullanım haklarını ve ajans/stüdyo maliyetine etkisini değerlendirir.",
    checklist:
      "Yaratıcı iş akışında gerçekten kaç saat/adım kazandırıyor? Karakter/stil tutarlılığı ve ince ayar kontrolü yeterli mi? Telif ve ticari hak riskleri ne durumda?",
  },
};
const STALE_PROCESSING_MS = 10 * 60 * 1000; // 10 dk+ zombi reaper eşiği
const RETRY_BACKOFF_MS = 5 * 60 * 1000; // 5 dk geçici hata retry beklemesi

const ALLOWED_REPORTER_SLUGS = new Set([
  "defne",
  "mert",
  "selin",
  "tarik",
  "bora",
]);

// ----------------------------------------------------------------------------
// Zorunlu Doğal Türkçe Editoryal Kalite Kalkanı (Muhabirler & Ece)
// ----------------------------------------------------------------------------
const NATURAL_TURKISH_QUALITY_SHIELD = `ZORUNLU EDİTORYAL KALİTE KALKANI:
1. DOĞRUDAN KAYNAĞA DAYANMA: Verilen tam metin ve kaynak özetlerindeki gerçek rakamları, benchmark skorlarını, fiyat/maliyet verilerini ve somut teknik detayları kullan. Kaynakta geçmeyen hiçbir rakamı, özelliği veya iddiayı ASLA uydurma.
2. SIFIR ÇEVİRİ TÜRKÇESİ — KESİN YASAKLI KALIPLAR: İngilizce Silikon Vadisi jargonunu birebir Türkçeye çevirme. Şu ifadeleri HİÇBİR YERDE kullanma: "form faktörü", "dağıtım gücü", "oyun değiştirici", "devrim niteliğinde", "paradigma kayması", "yeni bir çağ başlatıyor", "yapay zeka dünyasında heyecan verici", "hızla değişen dünyada", "çığır açan", "sonuç olarak", "özetlemek gerekirse".
3. BAŞLIK KLİŞE KALKANI (KESİN YASAK): Makale başlığında ("title") şu boş kalıpları ASLA kullanma: "Yeni Bir Dönem", "... Dönemi", "Dönem Başlıyor", "Çığır Açan". Başlık somut gelişmeyi, gerçek sayıyı, ürün/model adını veya tekniği doğrudan söylesin.
4. DOĞAL VE KESKİN RİTİM: Kısa, net, tek nefeste okunan modern Türkçe kur. Dolgu giriş cümlelerini at; hem Sade Anlatım'da hem Derin Analiz'de ilk cümleden doğrudan olaya, kanıta ve gerçek etkisine gir.`;

// ----------------------------------------------------------------------------
// Zod Doğrulama Şemaları (AI Router v2)
// ----------------------------------------------------------------------------
const FactCheckSchema = z.object({
  approved: z
    .array(
      z.object({
        index: z.coerce.number().int().min(0),
        reason: z.string().optional(),
      })
    )
    .optional(),
  verified: z
    .array(
      z.object({
        index: z.coerce.number().int().min(0),
        reason: z.string().optional(),
        primary_signal: z.string().optional(),
      })
    )
    .optional(),
  notes: z.string().optional(),
});

const EditorSelectSchema = z.object({
  approved: z
    .array(
      z.object({
        index: z.coerce.number().int().min(0),
        impact_score: z.coerce.number().min(0).max(10).optional(),
        beat: z.string().optional(),
        section: z.string().optional(),
        audience: z.string().optional(),
        reason: z.string().optional(),
        editorial_angle: z.string().optional(),
      })
    )
    .optional(),
  selected: z
    .array(
      z.object({
        index: z.coerce.number().int().min(0),
        impact_score: z.coerce.number().min(0).max(10).optional(),
        beat: z.string().optional(),
        section: z.string().optional(),
        audience: z.string().optional(),
        reason: z.string().optional(),
        editorial_angle: z.string().optional(),
      })
    )
    .optional(),
  editor_note: z.string().optional(),
});

const WriteArticleZodSchema = z.object({
  title: z.string().min(6),
  slug: z.string().optional(),
  summary_simple: z.string().min(20),
  one_liner: z.string().optional(),
  daily_impact: z.string().optional(),
  content: z.string().min(120),
  technical_summary: z.string().optional(),
  technical_content: z.string().optional(),
  technical_bullets: z.array(z.string()).optional(),
  code_snippet: z.string().nullable().optional(),
  verdict: z.string().optional(),
  x_summary: z.string().optional(),
  discussion_prompt: z.string().optional(),
  tags: z.array(z.string()).optional(),
  discovered_tool: z
    .object({
      name: z.string().min(2),
      maker: z.string().optional(),
      url: z.string().url().optional(),
      tagline: z.string().optional(),
      category: z.string().optional(),
      pricing: z.string().optional(),
      is_open_weights: z.boolean().optional(),
    })
    .nullable()
    .optional(),
});

const EditorReviewZodSchema = z.object({
  score: z.coerce.number().min(0).max(100),
  verdict_summary: z.string().min(10),
  critique_points: z.array(z.string()).default([]),
  breakdown: z
    .object({
      data_accuracy: z.coerce.number().min(0).max(25).optional(),
      layer_separation: z.coerce.number().min(0).max(25).optional(),
      natural_turkish: z.coerce.number().min(0).max(25).optional(),
      seo_structure: z.coerce.number().min(0).max(25).optional(),
    })
    .optional(),
});

const TechnicalCompletionZodSchema = z.object({
  technical_summary: z.string().min(40),
  technical_content: z.string().min(100),
  technical_bullets: z.array(z.string()).min(2),
  code_snippet: z.string().nullable().optional(),
  verdict: z.string().min(20),
});

const EceDistributionZodSchema = z.object({
  x_hook: z.string().optional(),
  x_thread: z.array(z.string()).min(1),
  linkedin_post: z.string().min(20),
  newsletter_spot: z.string().min(20),
});

const WRITE_ARTICLE_GEMINI_SCHEMA: Record<string, unknown> = {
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
    technical_bullets: { type: "ARRAY", items: { type: "STRING" } },
    code_snippet: { type: "STRING", nullable: true },
    verdict: { type: "STRING" },
    x_summary: { type: "STRING" },
    discussion_prompt: { type: "STRING" },
    tags: { type: "ARRAY", items: { type: "STRING" } },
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

const TECHNICAL_COMPLETION_GEMINI_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    technical_summary: { type: "STRING" },
    technical_content: { type: "STRING" },
    technical_bullets: { type: "ARRAY", items: { type: "STRING" } },
    code_snippet: { type: "STRING", nullable: true },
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

const ECE_DISTRIBUTION_GEMINI_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    x_hook: { type: "STRING" },
    x_thread: { type: "ARRAY", items: { type: "STRING" } },
    linkedin_post: { type: "STRING" },
    newsletter_spot: { type: "STRING" },
  },
  required: ["x_hook", "x_thread", "linkedin_post", "newsletter_spot"],
};

// ----------------------------------------------------------------------------
// Tipler
// ----------------------------------------------------------------------------
interface VerifiedClusterItem {
  title: string;
  url: string;
  source_name: string;
  summary: string;
  desk?: string;
  tier?: number;
  score?: number;
  source_count?: number;
  source_names?: string[];
  related_urls?: string[];
  combined_summaries?: string[];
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
  tier?: number;
  impact_score?: number;
  source_names?: string[];
  related_urls?: string[];
  combined_summaries?: string[];
  reporter?: string;
}

interface StepOutcome {
  result: Record<string, unknown>;
  nextJobsCreated: number;
  modelUsed?: string;
}

export interface ProcessJobOutcome {
  status: "idle" | "completed" | "retrying" | "failed";
  jobId?: string;
  jobType?: string;
  modelUsed?: string | null;
  durationMs?: number;
  result?: Record<string, unknown>;
  error?: string;
  nextJobsCreated?: number;
  remainingPending: number;
}

// ----------------------------------------------------------------------------
// Yardımcı Fonksiyonlar
// ----------------------------------------------------------------------------
function normalizeCompareText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().toLocaleLowerCase("tr-TR");
}

function normalizeUrlForCompare(raw: string): string {
  return raw.trim().toLowerCase().replace(/\/+$/, "");
}

function normalizeTitleForSimilarity(raw: string): string {
  return raw
    .toLocaleLowerCase("tr-TR")
    .replace(/[^a-z0-9çğıöşü\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function diceBigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i += 1) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
  }
  let matches = 0;
  for (let i = 0; i < b.length - 1; i += 1) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) ?? 0;
    if (count > 0) {
      bigramsA.set(bg, count - 1);
      matches += 1;
    }
  }
  return (2 * matches) / (a.length - 1 + (b.length - 1));
}

function tokenJaccardSimilarity(a: string, b: string): number {
  const tokA = new Set(a.split(" ").filter((t) => t.length >= 2));
  const tokB = new Set(b.split(" ").filter((t) => t.length >= 2));
  if (tokA.size === 0 || tokB.size === 0) return 0;
  let inter = 0;
  for (const t of tokA) {
    if (tokB.has(t)) inter += 1;
  }
  const union = tokA.size + tokB.size - inter;
  return union === 0 ? 0 : inter / union;
}

function computeNormalizedTitleSimilarity(titleA: string, titleB: string): number {
  const normA = normalizeTitleForSimilarity(titleA);
  const normB = normalizeTitleForSimilarity(titleB);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  return Math.max(
    diceBigramSimilarity(normA, normB),
    tokenJaccardSimilarity(normA, normB)
  );
}

async function findDuplicateArticleInDb(
  supabase: SupabaseClient,
  params: { sourceUrl?: string; candidateTitle: string; candidateSlug?: string }
): Promise<{ id: string; slug: string; title: string; reason: string } | null> {
  const normUrl = params.sourceUrl ? normalizeUrlForCompare(params.sourceUrl) : "";

  // 1) Aynı `source_url` kontrolü (son 500 makale içinde)
  if (normUrl) {
    const { data: urlRows } = await supabase
      .from("articles")
      .select("id, slug, title, source_url")
      .not("source_url", "is", null)
      .order("created_at", { ascending: false })
      .limit(500);

    for (const row of (urlRows ?? []) as Record<string, unknown>[]) {
      const existingUrl =
        typeof row.source_url === "string"
          ? normalizeUrlForCompare(row.source_url)
          : "";
      if (existingUrl && existingUrl === normUrl) {
        return {
          id: String(row.id ?? ""),
          slug: String(row.slug ?? ""),
          title: String(row.title ?? ""),
          reason: `aynı source_url (${params.sourceUrl})`,
        };
      }
    }
  }

  // 2) Son 24 saat içinde normalize edilmiş başlık benzerliği >= %80 veya aynı baz slug
  const since24hIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: recentRows } = await supabase
    .from("articles")
    .select("id, slug, title, created_at")
    .gte("created_at", since24hIso)
    .order("created_at", { ascending: false })
    .limit(150);

  for (const row of (recentRows ?? []) as Record<string, unknown>[]) {
    const existingTitle = typeof row.title === "string" ? row.title : "";
    const existingSlug = typeof row.slug === "string" ? row.slug : "";
    const sim = computeNormalizedTitleSimilarity(params.candidateTitle, existingTitle);

    if (sim >= 0.8) {
      return {
        id: String(row.id ?? ""),
        slug: existingSlug,
        title: existingTitle,
        reason: `son 24 saatte %${Math.round(sim * 100)} başlık benzerliği ("${existingTitle}")`,
      };
    }

    if (
      params.candidateSlug &&
      existingSlug &&
      existingSlug === params.candidateSlug
    ) {
      return {
        id: String(row.id ?? ""),
        slug: existingSlug,
        title: existingTitle,
        reason: `son 24 saatte aynı slug (${existingSlug})`,
      };
    }
  }

  return null;
}

function truncateText(raw: string | undefined | null, maxLen: number): string {
  const clean = (raw ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function sanitizeXHook(raw: string): string {
  return stripSurroundingQuotes(raw)
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\bsuperzeka\.club\S*/gi, "")
    .replace(/#[\p{L}\p{N}_]+/gu, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\uFE0F/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 220);
}

function isTransientJobError(errMsg: string): boolean {
  const lower = errMsg.toLowerCase();
  return (
    lower.includes("429") ||
    lower.includes("500") ||
    lower.includes("502") ||
    lower.includes("503") ||
    lower.includes("504") ||
    lower.includes("529") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("rate limit") ||
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("zaman aşımı") ||
    lower.includes("fetch failed") ||
    lower.includes("network") ||
    lower.includes("econnreset") ||
    lower.includes("etimedout") ||
    lower.includes("unavailable")
  );
}

function getDeepAnalysisDirective(beat: BeatKey): {
  modeLabel: string;
  guidance: string;
} {
  if (beat === "economy_eco") {
    return {
      modeLabel: "Pazar, Rekabet ve Strateji Derin Analizi",
      guidance:
        "Bu bir Ekonomi / Girişim / Politika / Ekosistem haberidir. Derin Analiz katmanında mutlaka pazar etkisi, rekabet dengesi, iş modeli/fiyatlama dinamikleri, yatırım/değerleme veya regülasyon arka planı ve orta-uzun vadeli stratejik sonuçları somut verilerle çözümle.",
    };
  }
  return {
    modeLabel: "Mimari ve Teknik Derin Analiz",
    guidance:
      "Bu bir Model / Donanım / Bilim / Üretim Altyapısı haberidir. Derin Analiz katmanında mutlaka mimari detaylar, model/algoritma yaklaşımı, eğitim/çıkarım mekanizması, gecikme/bellek/maliyet/donanım kısıtları ve geliştirici/üretim ortamına somut teknik etkileri derinlemesine çözümle.",
  };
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

  if (params.technicalSummary.length < 140 || normTechSummary === normSummarySimple) {
    missingReasons.push(
      `technical_summary eksik veya kısa (${params.technicalSummary.length} karakter)`
    );
  }
  if (
    params.technicalContent.length < 300 ||
    normTechContent === normSimpleContent ||
    normTechContent === normSummarySimple ||
    normTechContent === normTechSummary
  ) {
    missingReasons.push(
      `technical_content eksik veya kısa (${params.technicalContent.length} karakter)`
    );
  }
  if (params.technicalBullets.length < 3) {
    missingReasons.push(
      `technical_bullets yetersiz (${params.technicalBullets.length} madde)`
    );
  }
  if (params.verdict.length < 60) {
    missingReasons.push(`verdict eksik veya kısa (${params.verdict.length} karakter)`);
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

function mapAudienceBadge(audience: "herkes" | "genc" | "teknik"): string {
  if (audience === "genc") return "Genç Üretici Masası";
  if (audience === "teknik") return "Derin Teknik";
  return "Herkes İçin";
}

export async function enqueueJob(
  supabase: SupabaseClient,
  jobType: string,
  payload: Record<string, unknown>,
  maxAttempts = 3
) {
  const { data, error } = await safeAdminInsert(supabase, "pipeline_jobs", {
    job_type: jobType,
    type: jobType,
    status: "pending",
    attempts: 0,
    max_attempts: maxAttempts,
    payload,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    throw new Error(`"${jobType}" işi kuyruğa eklenemedi: ${error.message}`);
  }
  return data as Record<string, unknown>;
}

export async function countReadyPendingJobs(supabase: SupabaseClient): Promise<number> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("pipeline_jobs")
    .select("id, next_retry_at")
    .eq("status", "pending")
    .limit(100);

  if (error || !Array.isArray(data)) {
    const { count } = await supabase
      .from("pipeline_jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");
    return typeof count === "number" ? count : 0;
  }

  return (data as Array<{ next_retry_at?: string | null }>).filter((row) => {
    if (!row.next_retry_at) return true;
    return row.next_retry_at <= nowIso;
  }).length;
}

/**
 * Sıfır Zombi Reaper:
 * `status = 'processing'` olup `locked_until < now()` veya 10 dk+'dır güncellenmemiş
 * tüm zombi işleri otomatik kurtarır (`attempts < max_attempts` -> `pending`, değilse `failed`).
 */
export async function reapZombieJobs(
  supabase: SupabaseClient
): Promise<{ recoveredToPending: number; markedFailed: number }> {
  const { data, error } = await supabase
    .from("pipeline_jobs")
    .select("*")
    .eq("status", "processing")
    .limit(100);

  if (error || !Array.isArray(data) || data.length === 0) {
    return { recoveredToPending: 0, markedFailed: 0 };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let recoveredToPending = 0;
  let markedFailed = 0;

  for (const raw of data as Record<string, unknown>[]) {
    const id = String(raw.id ?? "");
    if (!id) continue;

    const lockedUntilMs =
      typeof raw.locked_until === "string" ? Date.parse(raw.locked_until) : NaN;
    const updatedOrStarted =
      (typeof raw.updated_at === "string" && raw.updated_at) ||
      (typeof raw.started_at === "string" && raw.started_at) ||
      (typeof raw.created_at === "string" && raw.created_at) ||
      "";
    const lastTouchMs = updatedOrStarted ? Date.parse(updatedOrStarted) : 0;

    const lockExpired = Number.isFinite(lockedUntilMs) && lockedUntilMs < nowMs;
    const staleByTime =
      !Number.isFinite(lockedUntilMs) &&
      (!Number.isFinite(lastTouchMs) || nowMs - lastTouchMs > STALE_PROCESSING_MS);

    if (!lockExpired && !staleByTime) continue;

    const attempts = typeof raw.attempts === "number" ? raw.attempts : 1;
    const maxAttempts = typeof raw.max_attempts === "number" ? raw.max_attempts : 3;

    if (attempts < maxAttempts) {
      await safeAdminUpdate(supabase, "pipeline_jobs", id, {
        status: "pending",
        locked_until: null,
        locked_by: null,
        next_retry_at: nowIso,
        last_error: "Zombi iş kurtarıldı (kilit/zaman aşımı nedeniyle yeniden kuyruğa alındı).",
        updated_at: nowIso,
      });
      recoveredToPending += 1;
    } else {
      await safeAdminUpdate(supabase, "pipeline_jobs", id, {
        status: "failed",
        locked_until: null,
        locked_by: null,
        last_error: `Zombi iş maksimum deneme sınırına (${attempts}/${maxAttempts}) ulaştı.`,
        error_message: `Zombi iş maksimum deneme sınırına (${attempts}/${maxAttempts}) ulaştı.`,
        completed_at: nowIso,
        updated_at: nowIso,
      });
      markedFailed += 1;
    }
  }

  if (recoveredToPending > 0 || markedFailed > 0) {
    console.log(
      `[reaper] Zombi temizliği tamamlandı: ${recoveredToPending} iş pending'e kurtarıldı, ${markedFailed} iş failed işaretlendi.`
    );
  }

  return { recoveredToPending, markedFailed };
}

// ----------------------------------------------------------------------------
// ADIM 1: scan_sources (70+ Kaynak, 5 Katman, 18 Saatlik Pencere, Kümeleme, pgvector Dedup)
// ----------------------------------------------------------------------------
async function executeScanSources(supabase: SupabaseClient): Promise<StepOutcome> {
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
      tier: typeof r.tier === "number" ? r.tier : 2,
      weight:
        typeof r.weight === "number"
          ? r.weight
          : typeof r.weight === "string" && Number.isFinite(Number(r.weight))
            ? Number(r.weight)
            : 1.5,
      keyword_filter: Boolean(r.keyword_filter),
      consecutive_failures:
        typeof r.consecutive_failures === "number" ? r.consecutive_failures : 0,
    }))
    .filter((s) => s.url.startsWith("http"));

  if (sources.length === 0) {
    return {
      result: {
        message: "Aktif kaynak bulunamadı. Önce Kaynaklar sekmesinden kaynak ekleyin.",
        scannedSources: 0,
        freshCount: 0,
      },
      nextJobsCreated: 0,
    };
  }

  const { items, scannedCount, failedCount, healthUpdates } =
    await scanActiveSources(sources);

  // Kaynak sağlık sayaçlarını (last_scanned_at, consecutive_failures) non-blocking güncelle
  const scannedAtIso = new Date().toISOString();
  await Promise.allSettled(
    healthUpdates.map((upd) =>
      safeAdminUpdate(supabase, "sources", upd.id, {
        last_scanned_at: scannedAtIso,
        consecutive_failures: upd.consecutive_failures,
      })
    )
  );

  // Mevcut `articles` tablosundaki URL ve başlıklarla mükerrer kontrolü
  const { data: existingRows } = await supabase
    .from("articles")
    .select("source_url, title")
    .order("created_at", { ascending: false })
    .limit(1000);

  const existingUrls = new Set<string>(
    ((existingRows ?? []) as Record<string, unknown>[])
      .map((r) =>
        typeof r.source_url === "string" ? normalizeUrlForCompare(r.source_url) : ""
      )
      .filter(Boolean)
  );

  const freshItems = items.filter(
    (item) => !existingUrls.has(normalizeUrlForCompare(item.url))
  );

  // Akıllı olay kümeleme + çoklu kaynak (+1.5/kaynak) skorlama
  const rawClusters = clusterAndScoreCandidates(freshItems, 28);

  // pgvector benzerlik kontrolü: son makalelerle >= 0.87 benzerliği olan kümeleri ele
  const dedupedClusters: StoryCluster[] = [];
  let semanticDuplicatesDropped = 0;

  for (const cluster of rawClusters) {
    if (dedupedClusters.length >= MAX_FACT_CHECK_CLUSTERS) break;

    let isSemanticDuplicate = false;
    try {
      const emb = await createEmbedding(`${cluster.title}\n${cluster.summary.slice(0, 260)}`);
      if (emb) {
        const { data: nearRows } = await supabase.rpc("match_articles_by_beat", {
          query_embedding: emb,
          target_beat: normalizeBeatKey(cluster.desk),
          match_count: 1,
          match_threshold: 0.87,
        });
        if (Array.isArray(nearRows) && nearRows.length > 0) {
          isSemanticDuplicate = true;
          semanticDuplicatesDropped += 1;
        }
      }
    } catch {
      // pgvector / embedding geçici hatası taramayı durdurmasın
    }

    if (!isSemanticDuplicate) {
      dedupedClusters.push(cluster);
    }
  }

  let nextJobsCreated = 0;
  let nextJobId: string | null = null;

  if (dedupedClusters.length > 0) {
    const nextJob = await enqueueJob(supabase, "fact_check", {
      items: dedupedClusters,
      scannedSources: scannedCount,
    });
    nextJobId = String(nextJob.id ?? "");
    nextJobsCreated = 1;
  }

  return {
    result: {
      message:
        dedupedClusters.length > 0
          ? `${scannedCount} kaynak tarandı (${failedCount} erişim hatası), ${freshItems.length} taze başlık ${rawClusters.length} olay kümesine indirildi; en yüksek skorlu ${dedupedClusters.length} küme Arda'ya (fact_check) aktarıldı.`
          : `${scannedCount} kaynak tarandı ancak yeni/işlenmemiş haber kümesi bulunamadı.`,
      scannedSources: scannedCount,
      failedSources: failedCount,
      totalFetched: items.length,
      freshCount: freshItems.length,
      clusteredCount: rawClusters.length,
      semanticDuplicatesDropped,
      queuedClusters: dedupedClusters.length,
      nextJobId,
    },
    nextJobsCreated,
  };
}

// ----------------------------------------------------------------------------
// ADIM 2: fact_check (Arda — Hızlı AI Katmanı + Zod)
// ----------------------------------------------------------------------------
async function executeFactCheck(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
): Promise<StepOutcome> {
  const rawItems = Array.isArray(payload.items)
    ? (payload.items as Record<string, unknown>[])
    : [];

  const clusters: VerifiedClusterItem[] = rawItems
    .slice(0, MAX_FACT_CHECK_CLUSTERS)
    .map((item) => ({
      title: truncateText(String(item.title ?? ""), 150),
      url: String(item.url ?? "").trim(),
      source_name: String(item.source_name ?? "Kaynak").trim(),
      summary: truncateText(String(item.summary ?? ""), 280),
      desk: typeof item.desk === "string" ? item.desk : undefined,
      tier: typeof item.tier === "number" ? item.tier : 2,
      score: typeof item.score === "number" ? item.score : undefined,
      source_count: typeof item.source_count === "number" ? item.source_count : 1,
      source_names: Array.isArray(item.source_names)
        ? item.source_names.filter((s): s is string => typeof s === "string")
        : undefined,
      related_urls: Array.isArray(item.related_urls)
        ? item.related_urls.filter((u): u is string => typeof u === "string")
        : undefined,
      combined_summaries: Array.isArray(item.combined_summaries)
        ? item.combined_summaries.filter((s): s is string => typeof s === "string")
        : undefined,
    }))
    .filter((c) => c.title.length > 0 && c.url.length > 0);

  if (clusters.length === 0) {
    return {
      result: { message: "Doğrulanacak haber kümesi bulunamadı.", verifiedCount: 0 },
      nextJobsCreated: 0,
    };
  }

  const candidateListText = clusters
    .map((item, idx) => {
      const metaParts = [
        `Tier ${item.tier ?? 2}`,
        item.score ? `Skor ${item.score}` : null,
        item.source_count && item.source_count > 1
          ? `${item.source_count} bağımsız kaynak: ${(item.source_names ?? []).join(", ")}`
          : item.source_name,
      ]
        .filter(Boolean)
        .join(" | ");
      return `[${idx}] ${item.title} (${metaParts})\n    ${item.summary || "—"}`;
    })
    .join("\n");

  const userPrompt = `Aşağıdaki ${clusters.length} olay kümesini (index 0..${clusters.length - 1}) doğrula.
Boş PR şişirmesi, klik tuzağı, yapay zeka ile alakasız genel teknoloji haberi veya doğrulanmamış söylentileri ELE.
Gerçek model lansmanı, araştırma bulgusu, açık kaynak araç, donanım/çip gelişmesi, stratejik yatırım veya regülasyon taşıyan en güçlü en fazla 10 kümeyi onayla.
Başlık veya URL'leri TEKRAR YAZMA; yalnızca JSON dön:
{"approved":[{"index":0,"reason":"kısa doğrulama gerekçesi"}]}

OLAY KÜMELERİ:
${candidateListText}`;

  const llm = await runTaskLLM({
    tier: "fast",
    agentSlug: "arda",
    userPrompt,
    jsonMode: true,
    temperature: 0.2,
    schema: FactCheckSchema,
    fallbackSystemPrompt:
      "Sen Arda, SüperZeka.club doğrulama uzmanısın. Boş hype ve yapay zeka dışı gürültüyü eler, yalnızca somut kaynaklı haber kümelerinin index'lerini kısa JSON olarak dönersin.",
  });

  const parsed = llm.data!;
  const rawApproved = parsed.approved ?? parsed.verified ?? [];

  const seenIndices = new Set<number>();
  const verified: VerifiedClusterItem[] = [];

  for (const entry of rawApproved) {
    const idx = entry.index;
    if (idx < 0 || idx >= clusters.length || seenIndices.has(idx)) continue;
    seenIndices.add(idx);

    const orig = clusters[idx];
    const reason =
      "reason" in entry && typeof entry.reason === "string" && entry.reason.trim()
        ? truncateText(entry.reason, 180)
        : "primary_signal" in entry &&
            typeof entry.primary_signal === "string" &&
            entry.primary_signal.trim()
          ? truncateText(entry.primary_signal, 180)
          : undefined;

    verified.push({
      ...orig,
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
    modelUsed: `${llm.usedProvider}/${llm.usedModel}`,
    result: {
      message:
        verified.length > 0
          ? `Arda ${clusters.length} kümeden ${verified.length} olayı doğruladı ve Kaan (editor_select) masasına iletti.`
          : `Arda ${clusters.length} kümenin tamamını gürültü/düşük sinyal nedeniyle eledi.`,
      agent: llm.agentName,
      usedProvider: llm.usedProvider,
      usedModel: llm.usedModel,
      appliedRulesCount: llm.appliedRulesCount,
      inputCount: clusters.length,
      verifiedCount: verified.length,
      rejectedCount: clusters.length - verified.length,
      nextJobId,
    },
    nextJobsCreated,
  };
}

// ----------------------------------------------------------------------------
// ADIM 3: editor_select (Kaan GYM — Hızlı AI Katmanı + 7.5/10 Kalite Eşiği, 0-4 Haber)
// ----------------------------------------------------------------------------
async function executeEditorSelect(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
): Promise<StepOutcome> {
  const verifiedItems = (
    Array.isArray(payload.items) ? (payload.items as VerifiedClusterItem[]) : []
  ).slice(0, MAX_FACT_CHECK_CLUSTERS);

  if (verifiedItems.length === 0) {
    return {
      result: { message: "Seçilecek doğrulanmış haber kümesi yok.", selectedCount: 0 },
      nextJobsCreated: 0,
    };
  }

  const listText = verifiedItems
    .map((item, idx) => {
      const clusterMeta =
        item.source_count && item.source_count > 1
          ? `${item.source_count} kaynak (${(item.source_names ?? []).join(", ")})`
          : item.source_name;
      return `[${idx}] ${truncateText(item.title, 150)} (${clusterMeta} | Radar Skor: ${
        item.score ?? "—"
      })\n    ${truncateText(item.summary, 220)}${
        item.primary_signal ? ` | Arda: ${truncateText(item.primary_signal, 110)}` : ""
      }`;
    })
    .join("\n");

  const userPrompt = `Doğrulanmış ${verifiedItems.length} haber kümesinden (index 0..${
    verifiedItems.length - 1
  }) SüperZeka.club gündem seçkisini yap.

SEÇİM VE KALİTE EŞİĞİ KURALLARI:
- Sabit sayıda haber seçmek ZORUNDA DEĞİLSİN.
- Her adayı 10 üzerinden gerçek gündem değeri ("impact_score", örn. 8.4) ile puanla.
- YALNIZCA **7.5 ve üzeri** puan alan **0 ila 4 arası** (en fazla 4) haberi seç.
- Sakin bir saatte 7.5 üstü gerçek haber yoksa dolgu haber ÜRETME, boş dizi ("approved": []) dön. Büyük lansman gününde 4 habere kadar çıkabilirsin.
- Her seçtiğin index için beat ("models_code"|"media_prod"|"science_edu"|"economy_eco"), section ("nabiz"|"atolye"), audience ("herkes"|"genc"|"teknik"), impact_score (7.5-10.0) ve kısa reason (editoryal açı) yaz.
- Bölüm kuralı: Model/ürün duyuruları, araştırma makaleleri, teknik haberler ve sektör gelişmeleri MUTLAKA "nabiz" olsun; "atolye" yalnızca adım adım pratik rehberse seçilsin.

YALNIZCA şu JSON formatını dön:
{"approved":[{"index":0,"impact_score":8.6,"beat":"models_code","section":"nabiz","audience":"teknik","reason":"kısa gerekçe ve editoryal açı"}],"editor_note":"kısa yayın notu"}

HABER KÜMELERİ:
${listText}`;

  const llm = await runTaskLLM({
    tier: "fast",
    agentSlug: "kaan",
    userPrompt,
    jsonMode: true,
    temperature: 0.25,
    schema: EditorSelectSchema,
    fallbackSystemPrompt:
      "Sen Kaan, SüperZeka.club Genel Yayın Yönetmenisin. Dolgu habere izin vermezsin; yalnızca 7.5/10 üstü gerçek gündem değeri taşıyan 0-4 haberi seçip kısa JSON dönersin.",
  });

  const parsed = llm.data!;
  const rawApproved = parsed.approved ?? parsed.selected ?? [];

  const seenIndices = new Set<number>();
  const createdJobIds: string[] = [];

  for (const item of rawApproved) {
    if (createdJobIds.length >= MAX_STORIES_PER_CYCLE) break;
    const idx = item.index;
    if (idx < 0 || idx >= verifiedItems.length || seenIndices.has(idx)) continue;

    const score = typeof item.impact_score === "number" ? item.impact_score : 8.0;
    if (score < MIN_KAAN_IMPACT_SCORE) continue;

    seenIndices.add(idx);
    const orig = verifiedItems[idx];
    const reasonText =
      (typeof item.reason === "string" && item.reason.trim()) ||
      (typeof item.editorial_angle === "string" && item.editorial_angle.trim()) ||
      "";

    const story: SelectedStory = {
      title: orig.title,
      url: orig.url,
      source_name: orig.source_name || "Global Kaynak",
      summary: orig.summary || orig.title,
      beat: normalizeBeatKey(item.beat ?? orig.desk),
      section: item.section === "atolye" ? "atolye" : "nabiz",
      audience:
        item.audience === "genc" || item.audience === "teknik"
          ? item.audience
          : "herkes",
      editorial_angle: reasonText,
      tier: typeof orig.tier === "number" ? orig.tier : 2,
      impact_score: score,
      source_names: orig.source_names,
      related_urls: orig.related_urls,
      combined_summaries: orig.combined_summaries,
    };

    const job = await enqueueJob(supabase, "research_topic", { story });
    createdJobIds.push(String(job.id ?? ""));
  }

  return {
    modelUsed: `${llm.usedProvider}/${llm.usedModel}`,
    result: {
      message:
        createdJobIds.length > 0
          ? `Kaan (GYM) 7.5+ eşiğinden geçen ${createdJobIds.length} haber seçti ve Araştırma Masasına (research_topic) aktardı.`
          : "Kaan (GYM) bu turda 7.5/10 eşiğini aşan gündem değeri bulamadı; dolgu haber üretilmedi.",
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

// ----------------------------------------------------------------------------
// ADIM 4: research_topic (Araştırma Masası — 1-Adım Birincil Kaynak + Gemini Grounding + Resmi Medya)
// ----------------------------------------------------------------------------
async function executeResearchTopic(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
): Promise<StepOutcome> {
  const story = (payload.story ?? payload) as Partial<SelectedStory>;
  const title = typeof story.title === "string" ? story.title.trim() : "";
  if (!title) {
    throw new Error("research_topic işinde geçerli haber başlığı (story.title) eksik.");
  }

  const dossier = await researchTopic({
    title,
    url: typeof story.url === "string" ? story.url.trim() : "",
    source_name:
      typeof story.source_name === "string" && story.source_name.trim()
        ? story.source_name.trim()
        : "Global Kaynak",
    summary: typeof story.summary === "string" ? story.summary : "",
    beat: typeof story.beat === "string" ? story.beat : undefined,
    tier: typeof story.tier === "number" ? story.tier : undefined,
    related_urls: Array.isArray(story.related_urls) ? story.related_urls : undefined,
    combined_summaries: Array.isArray(story.combined_summaries)
      ? story.combined_summaries
      : undefined,
    editorial_angle:
      typeof story.editorial_angle === "string" ? story.editorial_angle : undefined,
  });

  const nextJob = await enqueueJob(supabase, "write_article", {
    story,
    research_dossier: dossier,
    revision_count: 0,
  });
  const writeJobId = String(nextJob.id ?? "");

  return {
    modelUsed: dossier.groundingModel ? `gemini/${dossier.groundingModel}` : "researcher/1-hop",
    result: {
      message: `Araştırma Masası "${truncateText(title, 80)}" dosyasını derledi (${
        dossier.fetchedPrimaryUrls.length
      } kaynak okundu, ${dossier.primaryLinks.length} birincil link, ${
        dossier.officialMedia.length
      } resmi görsel, grounding=${dossier.groundingUsed ? "aktif" : "fallback"}) ve muhabire (write_article) pasladı.`,
      fetchedPrimaryCount: dossier.fetchedPrimaryUrls.length,
      primaryLinkCount: dossier.primaryLinks.length,
      officialMediaCount: dossier.officialMedia.length,
      youtubeDemoUrl: dossier.youtubeDemoUrl,
      groundingUsed: dossier.groundingUsed,
      groundingModel: dossier.groundingModel,
      groundingError: dossier.groundingError,
      hasCandidateTool: Boolean(dossier.candidateTool),
      writeJobId,
    },
    nextJobsCreated: writeJobId ? 1 : 0,
  };
}

function formatResearchDossierForPrompt(dossier: ResearchDossier | null): string {
  if (!dossier) return "";
  const lines: string[] = [];

  if (dossier.groundingSummary) {
    lines.push(`CANLI ARAŞTIRMA ÖZETİ:\n${dossier.groundingSummary}`);
  }
  if (dossier.benchmarksAndNumbers.length > 0) {
    lines.push(
      `BENCHMARK VE SOMUT SAYILAR:\n${dossier.benchmarksAndNumbers
        .map((b) => `- ${b}`)
        .join("\n")}`
    );
  }
  if (dossier.technicalMethodology.length > 0) {
    lines.push(
      `TEKNİK METODOLOJİ / MİMARİ:\n${dossier.technicalMethodology
        .map((m) => `- ${m}`)
        .join("\n")}`
    );
  }
  if (dossier.limitationsAndRisks.length > 0) {
    lines.push(
      `SINIRLILIKLAR, RİSKLER VE MALİYET:\n${dossier.limitationsAndRisks
        .map((l) => `- ${l}`)
        .join("\n")}`
    );
  }
  if (dossier.primaryLinks.length > 0) {
    lines.push(
      `BİRİNCİL PROJE / MAKALE / DEPO LİNKLERİ:\n${dossier.primaryLinks
        .map((l) => `- [${l.kind.toUpperCase()}] ${l.label}: ${l.url}`)
        .join("\n")}`
    );
  }
  if (dossier.youtubeDemoUrl) {
    lines.push(`RESMİ YOUTUBE DEMO: ${dossier.youtubeDemoUrl}`);
  }
  if (dossier.officialMedia.length > 0) {
    lines.push(
      `BİRİNCİL KAYNAK RESMİ GÖRSEL/GRAFİKLERİ (Yalnızca Derin Analiz'de uygun yere Markdown görsel + *Kaynak: ...* atfıyla ekleyebilirsin):\n${dossier.officialMedia
        .map(
          (m, idx) =>
            `${idx + 1}) URL: ${m.imageUrl} | Açıklama: ${m.caption} | Kaynak: ${m.sourceName}`
        )
        .join("\n")}`
    );
  }
  return lines.join("\n\n");
}

function normalizeToolCategoryForDb(
  raw: string | undefined
): "Sohbet" | "Kod" | "Görsel" | "Ses & Video" | "Üretkenlik" {
  const lower = (raw ?? "").toLocaleLowerCase("tr-TR");
  if (lower.includes("kod") || lower.includes("code") || lower.includes("dev")) return "Kod";
  if (lower.includes("görsel") || lower.includes("image") || lower.includes("design")) return "Görsel";
  if (lower.includes("ses") || lower.includes("video") || lower.includes("audio")) return "Ses & Video";
  if (lower.includes("üretken") || lower.includes("agent") || lower.includes("workflow")) return "Üretkenlik";
  return "Sohbet";
}

function normalizeToolPricingForDb(
  raw: string | undefined
): "Ücretsiz" | "Freemium" | "Ücretli" {
  const lower = (raw ?? "").toLocaleLowerCase("tr-TR");
  if (lower.includes("ücretsiz") || lower.includes("free") || lower.includes("open")) return "Ücretsiz";
  if (lower.includes("ücretli") || lower.includes("paid")) return "Ücretli";
  return "Freemium";
}

/**
 * Otonom Dizin Adayı: Haberde somut yeni bir AI aracı/modeli/platformu tanıtılıyorsa
 * `tools` tablosuna duplicate kontrolüyle `status: 'draft'` (onaysız aday) olarak bırakır.
 * Hata durumunda pipeline'ı asla durdurmaz.
 */
async function maybeUpsertDraftToolCandidate(
  supabase: SupabaseClient,
  candidate: DiscoveredToolCandidate | null,
  fallbackUrl: string
): Promise<{ created: boolean; slug?: string; reason?: string }> {
  if (!candidate || !candidate.name || candidate.name.trim().length < 2) {
    return { created: false, reason: "aday yok" };
  }

  const name = candidate.name.trim().slice(0, 80);
  const slug = slugifyTr(name);
  if (!slug || slug.length < 2) {
    return { created: false, reason: "geçersiz slug" };
  }

  const toolUrl =
    candidate.url && /^https?:\/\//i.test(candidate.url.trim())
      ? candidate.url.trim()
      : fallbackUrl && /^https?:\/\//i.test(fallbackUrl)
        ? fallbackUrl
        : "https://superzeka.club/dizin";

  try {
    const { data: existing } = await supabase
      .from("tools")
      .select("id, slug, name, url")
      .or(`slug.eq.${slug},name.ilike.${name}`)
      .limit(3);

    if (Array.isArray(existing) && existing.length > 0) {
      return { created: false, slug, reason: "zaten mevcut" };
    }

    const category = normalizeToolCategoryForDb(candidate.category);
    const pricing = normalizeToolPricingForDb(candidate.pricing);
    const tagline = (candidate.tagline || `${name} yapay zeka aracı`).trim().slice(0, 180);

    const { error } = await safeAdminInsert(supabase, "tools", {
      slug,
      name,
      maker: (candidate.maker || "Bağımsız").trim().slice(0, 80),
      tagline,
      description: tagline,
      categories: [category],
      pricing,
      pricing_detail: pricing,
      turkish_score: 8.0,
      turkish_note: "Otonom haber motoru tarafından aday kart olarak eklendi; editör incelemesi bekliyor.",
      best_for: category,
      url: toolUrl,
      featured_on_home: false,
      is_open_weights: Boolean(candidate.isOpenWeights),
      status: "draft",
      updated_at: new Date().toISOString(),
    });

    if (error) {
      console.warn(`[pipeline-engine] Dizin aday aracı (${name}) eklenemedi:`, error.message);
      return { created: false, slug, reason: error.message };
    }

    console.log(`[pipeline-engine] Otonom Dizin aday kartı (draft) eklendi: ${name} (${slug})`);
    return { created: true, slug };
  } catch (err) {
    console.warn("[pipeline-engine] maybeUpsertDraftToolCandidate uyarısı:", err);
    return { created: false, reason: "istisna" };
  }
}

// ----------------------------------------------------------------------------
// ADIM 5: write_article (Masa Muhabirleri — Ayrı Ses + Sade/Derin + ResearchDossier + İç Link + Revizyon)
// ----------------------------------------------------------------------------
async function executeWriteArticle(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
): Promise<StepOutcome> {
  const story = (payload.story ?? payload) as Partial<SelectedStory>;
  const title = typeof story.title === "string" ? story.title.trim() : "";
  if (!title) {
    throw new Error("write_article işinde geçerli haber başlığı (story.title) eksik.");
  }

  const revisionCount =
    typeof payload.revision_count === "number" && Number.isFinite(payload.revision_count)
      ? payload.revision_count
      : 0;
  const revisionArticleId =
    typeof payload.revision_article_id === "string" && payload.revision_article_id.trim()
      ? payload.revision_article_id.trim()
      : null;
  const kaanFeedback = Array.isArray(payload.kaan_feedback)
    ? payload.kaan_feedback.filter((f): f is string => typeof f === "string" && f.trim().length > 0)
    : [];
  const kaanPrevScore =
    typeof payload.kaan_previous_score === "number" ? payload.kaan_previous_score : null;

  const researchDossier =
    payload.research_dossier &&
    typeof payload.research_dossier === "object" &&
    !Array.isArray(payload.research_dossier)
      ? (payload.research_dossier as ResearchDossier)
      : null;

  const beat = normalizeBeatKey(story.beat);
  const beatInfo = BEAT_DESCRIPTORS[beat];
  const voiceProfile = DESK_VOICE_PROFILES[beat];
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
    story.audience === "genc" || story.audience === "teknik" ? story.audience : "herkes";
  const sourceName =
    typeof story.source_name === "string" && story.source_name.trim()
      ? story.source_name.trim()
      : "Global Kaynak";
  const sourceUrl = typeof story.url === "string" ? story.url.trim() : "";

  // Çift makale koruması (yalnızca ilk yazım turunda; Kaan revizyon turunda mevcut taslak güncellenir)
  if (!revisionArticleId) {
    const preDup = await findDuplicateArticleInDb(supabase, {
      sourceUrl,
      candidateTitle: title,
    });
    if (preDup) {
      console.log(
        `[pipeline-engine] Çift makale engellendi (pre-check): "${title}" -> ${preDup.reason} (mevcut: ${preDup.slug})`
      );
      return {
        result: {
          message: `Mükerrer makale atlandı (duplicate skipped): ${preDup.reason}.`,
          skipped: true,
          duplicateOfId: preDup.id,
          duplicateOfSlug: preDup.slug,
          duplicateOfTitle: preDup.title,
        },
        nextJobsCreated: 0,
      };
    }
  }

  // 1) ResearchDossier varsa birincil metin ondan alınır; yoksa geriye dönük Readability yedeği çalışır
  const candidateUrls = [
    ...(sourceUrl ? [sourceUrl] : []),
    ...(Array.isArray(story.related_urls) ? story.related_urls : []),
  ];
  const fallbackSummaries = [
    ...(story.summary ? [`${sourceName}: ${story.summary}`] : []),
    ...(Array.isArray(story.combined_summaries) ? story.combined_summaries : []),
  ];

  const queryForMemory = `${title}\n${story.summary ?? ""}\n${
    researchDossier?.groundingSummary ?? story.editorial_angle ?? ""
  }`;

  const [fallbackReadable, reporterRes, memoryMatches, internalLinkCandidates] =
    await Promise.all([
      researchDossier && researchDossier.primarySourceExcerpt.length >= 300
        ? Promise.resolve({
            text: researchDossier.primarySourceExcerpt,
            fetchedUrls: researchDossier.fetchedPrimaryUrls,
            usedFallbackOnly: false,
          })
        : fetchReadableSourceText(candidateUrls, fallbackSummaries, {
            maxSources: 2,
            maxChars: 8_000,
            timeoutMs: 10_000,
          }),
      supabase.from("agents").select("*").eq("slug", reporterSlug).maybeSingle(),
      getBeatMemory(beat, queryForMemory),
      getInternalLinkCandidates(beat, queryForMemory, revisionArticleId ?? undefined),
    ]);

  let agentId: string | null = null;
  let authorName = beatInfo.defaultReporterName;
  let authorRole = beatInfo.defaultReporterRole;
  let authorDesk = beatInfo.deskLabel;
  let authorAvatarUrl: string | null = null;

  if (reporterRes.data && typeof reporterRes.data === "object") {
    const rec = reporterRes.data as Record<string, unknown>;
    if (typeof rec.id === "string" && rec.id.trim()) agentId = rec.id.trim();
    if (typeof rec.name === "string" && rec.name.trim()) authorName = rec.name.trim();
    if (typeof rec.role === "string" && rec.role.trim()) authorRole = rec.role.trim();
    if (typeof rec.desk === "string" && rec.desk.trim()) authorDesk = rec.desk.trim();
    if (typeof rec.avatar_url === "string" && rec.avatar_url.trim()) {
      authorAvatarUrl = rec.avatar_url.trim();
    }
  }

  const memoryContext = formatBeatMemoryContext(memoryMatches);
  const deepDirective = getDeepAnalysisDirective(beat);
  const dossierPromptBlock = formatResearchDossierForPrompt(researchDossier);
  const sourceNamesList =
    Array.isArray(story.source_names) && story.source_names.length > 0
      ? story.source_names
      : [sourceName];

  const internalLinksPromptBlock =
    internalLinkCandidates.length > 0
      ? internalLinkCandidates
          .map(
            (item, idx) =>
              `${idx + 1}) [${item.title}](/nabiz/${item.slug}) (benzerlik: ${item.similarity}) — ${truncateText(
                item.summary,
                140
              )}`
          )
          .join("\n")
      : "Uygun (0.55–0.84 bandında) yayındaki iç link adayı yok; uydurma iç link verme.";

  const revisionDirectiveBlock =
    revisionArticleId && kaanFeedback.length > 0
      ? `\n\n[KAAN (GYY) REVİZYON TALİMATI — ÖNCEKİ PUAN: ${kaanPrevScore ?? "?"}/100]\nBu makale ilk editoryal kontrolde 80 puan barajının altında kaldı. Aşağıdaki somut eleştirilerin TAMAMINI bu revizyon turunda kesinlikle gider:\n${kaanFeedback
          .map((c, i) => `${i + 1}. ${c}`)
          .join("\n")}\n`
      : "";

  const userPrompt = `Aşağıdaki haberi SüperZeka.club okurları için kendi masa muhabiri sesinle, doğal, keskin ve çeviri kokmayan Türkçe ile yaz.
${revisionDirectiveBlock}
${NATURAL_TURKISH_QUALITY_SHIELD}

MASA MUHABİRİ SESİN VE BAKIŞ AÇIN (ORTAK TEKDÜZE ÜSLUBU KIR):
- Kimliğin: ${voiceProfile.persona}
- Masanın Kritik Kontrol Soruları: ${voiceProfile.checklist}

HABER BRİFİNGİ:
- Ham Başlık: ${title}
- Birincil Kaynak: ${sourceName} (${sourceUrl || "Belirtilmedi"})
- Kümedeki Kaynaklar (${sourceNamesList.length}): ${sourceNamesList.join(", ")}
- Masa (Beat): ${beat} (${beatInfo.deskLabel})
- Bölüm: ${section} | Hedef Kitle: ${audience}
- GYY Editoryal Açısı: ${story.editorial_angle || "Okura net, somut ve kanıta dayalı değer sun."}

${dossierPromptBlock ? `[ARAŞTIRMA DOSYASI — BİRİNCİL VERİLER, BENCHMARK & LİNKLER]\n${dossierPromptBlock}\n` : ""}
[ORİJİNAL & BİRİNCİL KAYNAK TAM METNİ]
${fallbackReadable.text || story.summary || title}

[OTOMATİK İÇ LİNK ADAYLARI — SÜPERZEKA.CLUB ARŞİVİ (0.55–0.84 BENZERLİK)]
${internalLinksPromptBlock}
(Aday varsa Derin Analiz içinde en az 1–2 doğal Markdown iç linki \`[Başlık](/nabiz/slug)\` biçiminde bağlama yedir.)

[MASA ALL-TIME HAFIZASI]
${memoryContext}

ZORUNLU YAPISAL AYRIM — KATMAN 1 VE KATMAN 2 ASLA BİRBİRİNİ TEKRAR ETMEZ:

KATMAN 1 — SADE ANLATIM (250–350 kelime):
- "summary_simple": Makale başlığının altında ve SEO meta açıklamasında kullanılacak 2 cümlelik akıcı, jargonsuz spot özet (130–165 karakter bandı ideal).
- "one_liner": "01 / Tek Cümlede Ne Oldu?" kutusu için TEK cümlelik vurucu özet ("summary_simple" tekrarlanmasın).
- "daily_impact": "Günlük Hayatta Ne İşine Yarar?" için bu habere özel somut 2–3 cümle.
- "content": Kesinlikle **250–350 kelime** bandında, sıfır gereksiz teknik jargon ("deterministik", "stokastik", "kuantizasyon", "tensör", "latency", "inference" gibi terimleri burada kullanma).
  - İlk cümleden doğrudan olaya gir.
  - Günlük hayattan **1 somut benzetme** kur.
  - Sonunda mutlaka \`## Özetle Ne Değişti?\` alt başlığı altında **tam 3 maddelik** net özet listesi (\`- ...\`) koy.

KATMAN 2 — DERİN ANALİZ (${deepDirective.modeLabel} — 550–900 kelime — ZORUNLU):
- Sade Anlatım'daki cümleleri ve girişleri **ASLA tekrar etme**; okurun haberi zaten bildiğini varsayıp doğrudan derinliğe in.
- Kategori Yönergesi: ${deepDirective.guidance}
- "technical_summary": 3–4 cümlelik (≥180 karakter) yoğun analitik özet ("summary_simple" tekrarlanmasın).
- "technical_content": **550–900 kelime** bandında temiz Markdown. Zorunlu yapı sırası:
  1. Araştırma Dosyası veya kaynak metinde sayısal veri, benchmark, liderlik tablosu, fiyat veya model karşılaştırması varsa temiz bir **Markdown tablo** (\`| Özellik / Model | Değer | Not |\`) kur.
  2. \`## İşin Mutfağı (Teknik Mekanizma)\`: Araştırma Dosyası'ndaki somut yöntem, mimari detay, bulgu, deney tasarımı veya doğrulama/hile mekanizmalarını masanın kendi sesiyle çözümle.
  3. \`## Eksik / Risk / Maliyet\`: Donanım/VRAM ihtiyacı, API veya birim maliyet, veri/telif/güvenlik kısıtları veya tartışmalı noktaları dürüstçe yaz.
  4. Araştırma Dosyası'nda birincil kaynaktan resmi görsel/grafik varsa uygun yere Markdown görsel (\`![Kısa Açıklama](URL)\` ve hemen altında \`*Kaynak: ...*\`) ekle (3. parti basın görseli ASLA koyma).
  5. Varsa \`[Başlık](/nabiz/slug)\` formatında 1–2 doğal SüperZeka.club iç linki ver.
  6. \`## Birincil Kaynaklar\`: Araştırma Dosyası'ndaki GitHub, arXiv/alphaXiv, Hugging Face, resmi proje sitesi ve varsa YouTube demo linklerini temiz Markdown liste olarak ekle.
- "technical_bullets": Habere özel 3–4 somut bulgu maddesi (her biri en az 1 tam cümle).
- "code_snippet": YALNIZCA kaynakta gerçekten API çağrısı, CLI komutu veya kod örneği varsa somut ve kısa örnek yaz; yoksa KESİNLİKLE null dön.
- "verdict": "SüperZeka Kararı" için 2–3 cümlelik dürüst, keskin editoryal yargı.

OTONOM DİZİN ADAYI ("discovered_tool"):
- Eğer bu haberde somut, yeni bir yapay zeka aracı, açık/kapalı model veya geliştirici platformu tanıtılıyorsa \`discovered_tool\` nesnesini doldur; genel sektör/regülasyon/araştırma haberiyse KESİNLİKLE \`null\` dön.

SOSYAL & ETİKET ALANLARI:
- "x_summary": Maksimum 220 karakter, sıfır emoji, sıfır hashtag, link içermeyen soğukkanlı ve zeki tek vuruşluk X gözlemi.
- "discussion_prompt": Tırnak işaretsiz, bu habere özel tek ve keskin tartışma sorusu.
- "tags": 3–5 somut etiket (model, şirket, kavram).

YALNIZCA geçerli JSON nesnesi döndür:
{
  "title": "...",
  "slug": "...",
  "summary_simple": "...",
  "one_liner": "...",
  "daily_impact": "...",
  "content": "...\\n\\n## Özetle Ne Değişti?\\n\\n- ...\\n- ...\\n- ...",
  "technical_summary": "...",
  "technical_content": "| ... | ... |\\n| --- | --- |\\n...\\n\\n## İşin Mutfağı (Teknik Mekanizma)\\n\\n...\\n\\n## Eksik / Risk / Maliyet\\n\\n...\\n\\n## Birincil Kaynaklar\\n\\n- ...",
  "technical_bullets": ["...", "...", "..."],
  "code_snippet": null,
  "verdict": "...",
  "x_summary": "...",
  "discussion_prompt": "...",
  "tags": ["...", "...", "..."],
  "discovered_tool": null
}`;

  const llm = await runTaskLLM({
    tier: "writer",
    agentSlug: reporterSlug,
    userPrompt,
    jsonMode: true,
    responseSchema: WRITE_ARTICLE_GEMINI_SCHEMA,
    schema: WriteArticleZodSchema,
    temperature: revisionArticleId ? 0.35 : 0.42,
    fallbackSystemPrompt: `Sen SüperZeka.club'ın ${beatInfo.deskLabel} masası muhabiri ${authorName}'sin. ${voiceProfile.persona}\n\n${NATURAL_TURKISH_QUALITY_SHIELD}`,
  });

  const parsed = llm.data!;
  const finalTitle = parsed.title.trim() || title;
  const baseSlug =
    slugifyTr(parsed.slug?.trim() ? parsed.slug : finalTitle) || `haber-${Date.now()}`;
  const summarySimple = parsed.summary_simple.trim() || story.summary || finalTitle;
  const oneLiner = parsed.one_liner ? stripSurroundingQuotes(parsed.one_liner) : "";
  const dailyImpact = parsed.daily_impact?.trim() ?? "";
  const finalContent = parsed.content.trim() || summarySimple;

  let technicalSummary = parsed.technical_summary?.trim() ?? "";
  let technicalContent = parsed.technical_content?.trim() ?? "";
  let technicalBullets = cleanTechnicalBullets(parsed.technical_bullets, [
    summarySimple,
    technicalSummary,
  ]);
  let codeSnippet = sanitizeCodeSnippet(parsed.code_snippet);
  let verdict = parsed.verdict?.trim() ?? "";

  // Derin Analiz eksik kaldıysa aynı akışta otomatik tamamla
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
      `[pipeline-engine] ${reporterSlug} için Derin Analiz eksik (${techCheck.missingReasons.join(
        "; "
      )}); tamamlanıyor...`
    );

    const completionPrompt = `Aşağıdaki makale için Derin Analiz (${deepDirective.modeLabel}) katmanını 550–900 kelime bandında, Sade Anlatım'ı tekrar etmeden tamamla.
${NATURAL_TURKISH_QUALITY_SHIELD}
MASA SESİ: ${voiceProfile.persona}

BAŞLIK: ${finalTitle}
ARAŞTIRMA DOSYASI: ${dossierPromptBlock.slice(0, 2200) || "—"}
KAYNAK TAM METİN ÖZÜ: ${(fallbackReadable.text || story.summary || "").slice(0, 3000)}
SADE ÖZET: ${summarySimple}
İÇ LİNK ADAYLARI: ${internalLinksPromptBlock}

ZORUNLU:
- technical_summary: ≥180 karakter yoğun analiz özeti
- technical_content: 550–900 kelime temiz Markdown (sayısal veri varsa Markdown tablo, \`## İşin Mutfağı (Teknik Mekanizma)\`, \`## Eksik / Risk / Maliyet\`, \`## Birincil Kaynaklar\`)
- technical_bullets: 3-4 somut analiz maddesi
- code_snippet: yalnızca kaynakta gerçek kod/API/CLI varsa doldur, yoksa null
- verdict: ≥80 karakter keskin SüperZeka Kararı

YALNIZCA geçerli JSON döndür.`;

    const completionLlm = await runTaskLLM({
      tier: "writer",
      agentSlug: reporterSlug,
      userPrompt: completionPrompt,
      jsonMode: true,
      responseSchema: TECHNICAL_COMPLETION_GEMINI_SCHEMA,
      schema: TechnicalCompletionZodSchema,
      temperature: 0.35,
      fallbackSystemPrompt: `Sen SüperZeka.club'ın ${beatInfo.deskLabel} masası kıdemli analisti ${authorName}'sin. ${voiceProfile.persona}\n\n${NATURAL_TURKISH_QUALITY_SHIELD}`,
    });

    const completed = completionLlm.data!;
    if (
      completed.technical_summary.trim().length > technicalSummary.length &&
      normalizeCompareText(completed.technical_summary) !==
        normalizeCompareText(summarySimple)
    ) {
      technicalSummary = completed.technical_summary.trim();
    }
    if (
      completed.technical_content.trim().length > technicalContent.length &&
      normalizeCompareText(completed.technical_content) !==
        normalizeCompareText(finalContent)
    ) {
      technicalContent = completed.technical_content.trim();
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
    if (completed.verdict.trim().length > verdict.length) {
      verdict = completed.verdict.trim();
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
  }

  if (!techCheck.isMinimalPass) {
    throw new Error(
      `Derin Analiz katmanı tamamlanamadı; eksik makale kaydedilmedi (${techCheck.missingReasons.join(
        "; "
      )}).`
    );
  }

  const xSummary = parsed.x_summary ? sanitizeXHook(parsed.x_summary) : "";
  const discussionPrompt = parsed.discussion_prompt
    ? stripSurroundingQuotes(parsed.discussion_prompt)
    : "";

  const tags = Array.isArray(parsed.tags)
    ? Array.from(
        new Set(
          parsed.tags
            .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
            .map((t) => t.trim().replace(/^#+/, ""))
            .filter((t) => {
              const lower = normalizeCompareText(t);
              return lower !== "herkes için" && lower !== "ücretsiz ai aracı";
            })
        )
      ).slice(0, 5)
    : [beatInfo.deskLabel];

  // Kayıt öncesi ikinci çift makale kontrolü (yalnızca yeni makale oluştururken)
  if (!revisionArticleId) {
    const postDup = await findDuplicateArticleInDb(supabase, {
      sourceUrl,
      candidateTitle: finalTitle,
      candidateSlug: baseSlug,
    });
    if (postDup) {
      console.log(
        `[pipeline-engine] Çift makale engellendi (post-check): "${finalTitle}" -> ${postDup.reason} (mevcut: ${postDup.slug})`
      );
      return {
        modelUsed: `${llm.usedProvider}/${llm.usedModel}`,
        result: {
          message: `Mükerrer makale atlandı (duplicate skipped): ${postDup.reason}.`,
          skipped: true,
          duplicateOfId: postDup.id,
          duplicateOfSlug: postDup.slug,
          duplicateOfTitle: postDup.title,
        },
        nextJobsCreated: 0,
      };
    }
  }

  const embedding = await createEmbedding(
    `${finalTitle}\n${summarySimple}\n${finalContent.slice(0, 2200)}`
  );

  const paragraphs = finalContent
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const resolvedTrack =
    section === "atolye" ? resolveWorkshopTrack(beat, audience) : null;

  const sourcesForMeta = Array.from(
    new Set([
      ...(sourceUrl ? [`${sourceName} (${sourceUrl})`] : [sourceName]),
      ...(researchDossier?.primaryLinks.map((l) => `${l.label} (${l.url})`) ?? []),
      ...fallbackReadable.fetchedUrls
        .filter((u) => u !== sourceUrl)
        .map((u) => `${u}`),
    ])
  ).slice(0, 8);

  const researchSummaryMeta = researchDossier
    ? {
        fetchedPrimaryCount: researchDossier.fetchedPrimaryUrls.length,
        groundingUsed: researchDossier.groundingUsed,
        groundingModel: researchDossier.groundingModel,
        primaryLinks: researchDossier.primaryLinks,
        youtubeDemoUrl: researchDossier.youtubeDemoUrl,
        officialMedia: researchDossier.officialMedia,
        isOriginalTier1Primary: researchDossier.isOriginalTier1Primary,
      }
    : null;

  const commonArticleFields: Record<string, unknown> = {
    edition_code: `${section === "atolye" ? "ATY" : "NBZ"}-${new Date()
      .toISOString()
      .slice(5, 10)
      .replace("-", "")}`,
    section,
    audience,
    beat,
    agent_id: agentId,
    category: section === "atolye" ? resolvedTrack : beatInfo.nabizCategory,
    ...(resolvedTrack ? { track: resolvedTrack } : {}),
    audience_badge: mapAudienceBadge(audience),
    title: finalTitle,
    subtitle: summarySimple,
    summary: summarySimple,
    summary_simple: summarySimple,
    one_liner: oneLiner || null,
    daily_impact: dailyImpact || null,
    content: finalContent,
    simple_content: finalContent,
    technical_summary: technicalSummary || null,
    technical_content: technicalContent || null,
    technical_bullets: technicalBullets,
    code_snippet: codeSnippet,
    verdict: verdict || null,
    x_summary: xSummary || null,
    discussion_prompt: discussionPrompt || null,
    source_name: sourceName,
    source_url: sourceUrl || null,
    tags,
    tools_needed: [],
    status: "draft",
    ...(embedding ? { embedding } : {}),
    agent_meta: {
      compiledBy: `${authorName} • ${authorDesk}`,
      sourceCount: Math.max(1, sourceNamesList.length, sourcesForMeta.length),
      sources: sourcesForMeta,
      verifiedAt: revisionCount > 0 ? "Arda + Kaan Revizyonu" : "Arda + Araştırma Masası",
      xHandle: "@superzekaclub",
      xSummary,
      revisionCount,
      internalLinksCount: internalLinkCandidates.length,
      ...(researchSummaryMeta ? { researchSummary: researchSummaryMeta } : {}),
      author: {
        id: agentId,
        slug: reporterSlug,
        name: authorName,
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

  let targetArticleId = revisionArticleId ?? "";
  let uniqueSlug = baseSlug;

  if (revisionArticleId) {
    // Revizyon turu: mevcut taslak makaleyi yerinde güncelle (slug'ı koru)
    const { data: existingRevRow } = await supabase
      .from("articles")
      .select("id, slug")
      .eq("id", revisionArticleId)
      .maybeSingle();

    if (existingRevRow && typeof (existingRevRow as Record<string, unknown>).slug === "string") {
      uniqueSlug = String((existingRevRow as Record<string, unknown>).slug);
    }

    const { error: revUpdateErr } = await safeAdminUpdate(
      supabase,
      "articles",
      revisionArticleId,
      commonArticleFields
    );
    if (revUpdateErr) {
      throw new Error(`Revize edilen taslak güncellenemedi: ${revUpdateErr.message}`);
    }
  } else {
    const { data: existingSlug } = await supabase
      .from("articles")
      .select("id")
      .eq("slug", uniqueSlug)
      .maybeSingle();
    if (existingSlug) {
      uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
    }

    const { data: createdArticle, error: insertErr } = await safeAdminInsert(
      supabase,
      "articles",
      {
        slug: uniqueSlug,
        cover_image: beatInfo.coverImage,
        ...commonArticleFields,
      }
    );

    if (insertErr || !createdArticle) {
      throw new Error(`Taslak yazı kaydedilemedi: ${insertErr?.message ?? "Bilinmeyen hata"}`);
    }

    targetArticleId = String((createdArticle as Record<string, unknown>).id ?? "");
  }

  // Otonom Dizin Adayı: Haberde somut yeni bir araç/model/platform tanıtılıyorsa `tools` tablosuna draft ekle (non-blocking)
  let toolCandidateOutcome: { created: boolean; slug?: string; reason?: string } = {
    created: false,
  };
  const mergedToolCandidate: DiscoveredToolCandidate | null =
    parsed.discovered_tool && parsed.discovered_tool.name
      ? {
          name: parsed.discovered_tool.name,
          maker: parsed.discovered_tool.maker || sourceName,
          url: parsed.discovered_tool.url || sourceUrl,
          tagline: parsed.discovered_tool.tagline || summarySimple,
          category: normalizeToolCategoryForDb(parsed.discovered_tool.category),
          pricing: normalizeToolPricingForDb(parsed.discovered_tool.pricing),
          isOpenWeights: Boolean(parsed.discovered_tool.is_open_weights),
        }
      : researchDossier?.candidateTool ?? null;

  if (mergedToolCandidate && !revisionArticleId) {
    toolCandidateOutcome = await maybeUpsertDraftToolCandidate(
      supabase,
      mergedToolCandidate,
      researchDossier?.primaryLinks[0]?.url || sourceUrl
    );
  }

  // Sonraki adım: Kaan GYY Son Onay Kapısı (`editor_review`)
  let reviewJobId: string | null = null;
  if (targetArticleId) {
    try {
      const reviewJob = await enqueueJob(supabase, "editor_review", {
        article_id: targetArticleId,
        slug: uniqueSlug,
        title: finalTitle,
        story,
        research_dossier: researchDossier,
        revision_count: revisionCount,
      });
      reviewJobId = String(reviewJob.id ?? "");
    } catch (revQueueErr) {
      console.warn(
        `[pipeline-engine] editor_review kuyruğa eklenemedi (${targetArticleId}):`,
        revQueueErr
      );
    }
  }

  return {
    modelUsed: `${llm.usedProvider}/${llm.usedModel}`,
    result: {
      message: `${authorName} (${beatInfo.deskLabel}) "${finalTitle}" ${
        revisionCount > 0 ? "revizyonunu tamamladı" : "taslağını oluşturdu"
      } (birincil kaynak: ${fallbackReadable.fetchedUrls.length}, iç link: ${
        internalLinkCandidates.length
      }${toolCandidateOutcome.created ? `, dizin adayı: ${toolCandidateOutcome.slug}` : ""}${
        technicalAutoCompleted ? ", Derin Analiz tamamlandı" : ""
      }) ve Kaan (editor_review) onayına gönderdi.`,
      reporter: reporterSlug,
      agentName: authorName,
      beat,
      section,
      audience,
      revisionCount,
      readabilitySources: fallbackReadable.fetchedUrls.length,
      memoryHits: memoryMatches.length,
      internalLinkCount: internalLinkCandidates.length,
      toolCandidateCreated: toolCandidateOutcome.created,
      toolCandidateSlug: toolCandidateOutcome.slug ?? null,
      technicalAutoCompleted,
      usedProvider: llm.usedProvider,
      usedModel: llm.usedModel,
      articleId: targetArticleId,
      articleTitle: finalTitle,
      articleSlug: uniqueSlug,
      reviewJobId,
    },
    nextJobsCreated: reviewJobId ? 1 : 0,
  };
}

// ----------------------------------------------------------------------------
// ADIM 6: editor_review (Kaan GYY Son Onay Kapısı — 0–100 Puan + Maks 1 Otomatik Revizyon)
// ----------------------------------------------------------------------------
async function executeEditorReview(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
): Promise<StepOutcome> {
  const articleId =
    typeof payload.article_id === "string"
      ? payload.article_id.trim()
      : typeof payload.articleId === "string"
        ? payload.articleId.trim()
        : "";

  if (!articleId) {
    throw new Error("editor_review işinde `article_id` eksik.");
  }

  const revisionCount =
    typeof payload.revision_count === "number" && Number.isFinite(payload.revision_count)
      ? payload.revision_count
      : 0;
  const researchDossier =
    payload.research_dossier &&
    typeof payload.research_dossier === "object" &&
    !Array.isArray(payload.research_dossier)
      ? (payload.research_dossier as ResearchDossier)
      : null;

  const { data: articleRow, error: artErr } = await supabase
    .from("articles")
    .select("*")
    .eq("id", articleId)
    .maybeSingle();

  if (artErr || !articleRow) {
    throw new Error(
      `GYY incelemesi yapılacak makale bulunamadı (${articleId}): ${artErr?.message ?? "Kayıt yok"}`
    );
  }

  const rec = articleRow as Record<string, unknown>;
  const title = String(rec.title ?? payload.title ?? "").trim();
  const slug = String(rec.slug ?? payload.slug ?? "").trim();
  const beat = normalizeBeatKey(rec.beat);
  const beatInfo = BEAT_DESCRIPTORS[beat];
  const summarySimple = String(rec.summary_simple ?? rec.summary ?? "").trim();
  const simpleBody = String(rec.simple_content ?? rec.content ?? "").trim();
  const techSummary = String(rec.technical_summary ?? "").trim();
  const techBody = String(rec.technical_content ?? "").trim();
  const verdict = String(rec.verdict ?? "").trim();

  const dossierBrief = formatResearchDossierForPrompt(researchDossier).slice(0, 2800);

  const userPrompt = `Sen Kaan, SüperZeka.club Genel Yayın Yönetmenisin. Aşağıdaki bitmiş makaleyi Araştırma Dosyası ile karşılaştırıp TIME dergisi disiplininde 0–100 arası puanla.

DEĞERLENDİRME KRİTERLERİ (Toplam 100 Puan):
1. data_accuracy (0–25): Araştırma Dosyası'ndaki gerçek rakamlar, benchmark'lar, tablolar ve birincil linkler doğru ve somut kullanılmış mı? Uydurma veya yüzeysel genelleme var mı?
2. layer_separation (0–25): Sade Anlatım (250–350 kelime, jargonsuz + günlük hayattan benzetme + 3 maddelik "Özetle Ne Değişti?") ile Derin Analiz (550–900 kelime, tekrar yok, İşin Mutfağı + Eksik/Risk/Maliyet + Birincil Kaynaklar) gerçekten yapısal olarak ayrışmış mı?
3. natural_turkish (0–25): Masa muhabirinin sesi belirgin mi? Sıfır çeviri kokusu ve sıfır başlık/gövde klişesi ("Yeni Bir Dönem", "Çığır Açan", "oyun değiştirici", "form faktörü") var mı?
4. seo_structure (0–25): Başlık net ve somut mu, alt başlık (##) hiyerarşisi temiz mi, spot özet güçlü mü?

REVİZYON TURU: ${revisionCount}/${MAX_EDITOR_REVISIONS}
BARAJ: 80 puan ve üzeri ONAY; 80 puan altı RED/REVİZYON.

[ARAŞTIRMA DOSYASI REFERANSI]
${dossierBrief || "Araştırma dosyası özeti yok; makalenin iç tutarlılığı ve somutluğuna göre değerlendir."}

[İNCELENECEK MAKALE]
- Başlık: ${title}
- Masa: ${beatInfo.deskLabel}
- Spot Özet: ${summarySimple}

--- SADE ANLATIM (${simpleBody.split(/\s+/).filter(Boolean).length} kelime) ---
${simpleBody.slice(0, 2800)}

--- DERİN ANALİZ ÖZETİ ---
${techSummary}

--- DERİN ANALİZ GÖVDESİ (${techBody.split(/\s+/).filter(Boolean).length} kelime) ---
${techBody.slice(0, 4800)}

--- SÜPERZEKA KARARI ---
${verdict}

YALNIZCA şu JSON formatında yanıt ver:
{
  "score": 85,
  "breakdown": {
    "data_accuracy": 22,
    "layer_separation": 21,
    "natural_turkish": 22,
    "seo_structure": 20
  },
  "verdict_summary": "1-2 cümlelik GYY karar özeti",
  "critique_points": ["Somut düzeltme/eleştiri maddesi 1", "Somut düzeltme/eleştiri maddesi 2"]
}`;

  const llm = await runTaskLLM({
    tier: "fast",
    agentSlug: "kaan",
    userPrompt,
    jsonMode: true,
    temperature: 0.2,
    schema: EditorReviewZodSchema,
    fallbackSystemPrompt:
      "Sen Kaan, SüperZeka.club Genel Yayın Yönetmenisin. Kalite kapısı olarak her makaleyi tarafsızca 0–100 puanlar, 80 altı makaleler için 2–3 somut düzeltme maddesi yazarsın.",
  });

  const review = llm.data!;
  const score = Math.max(0, Math.min(100, Math.round(review.score)));
  const critiquePoints = review.critique_points
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 4);
  const approved = score >= MIN_KAAN_REVIEW_SCORE;

  const existingMeta =
    rec.agent_meta && typeof rec.agent_meta === "object" && !Array.isArray(rec.agent_meta)
      ? (rec.agent_meta as Record<string, unknown>)
      : {};

  const editorialReviewRecord = {
    score,
    approved,
    breakdown: review.breakdown ?? null,
    verdictSummary: review.verdict_summary.trim(),
    critiquePoints,
    revisionCount,
    heldAsDraft: !approved && revisionCount >= MAX_EDITOR_REVISIONS,
    reviewedBy: llm.agentName || "Kaan",
    reviewedAt: new Date().toISOString(),
  };

  // Karar 1: 80 ve üzeri -> Onayla ve İpek'e (generate_cover_image) geçir
  if (approved) {
    await safeAdminUpdate(supabase, "articles", articleId, {
      agent_meta: {
        ...existingMeta,
        verifiedAt: `Arda + Kaan Onaylı (${score}/100)`,
        editorialReview: editorialReviewRecord,
      },
    });

    const coverJob = await enqueueJob(supabase, "generate_cover_image", {
      article_id: articleId,
      slug,
      title,
      summary: summarySimple,
      beat,
      desk_label: beatInfo.deskLabel,
      official_media: researchDossier?.officialMedia ?? [],
      is_tier1_primary: researchDossier?.isOriginalTier1Primary ?? false,
    });
    const coverJobId = String(coverJob.id ?? "");

    return {
      modelUsed: `${llm.usedProvider}/${llm.usedModel}`,
      result: {
        message: `Kaan (GYY) "${title}" makalesini ${score}/100 ile ONAYLADI ve İpek'e (generate_cover_image) aktardı.`,
        decision: "approved",
        score,
        revisionCount,
        verdictSummary: review.verdict_summary,
        articleId,
        coverJobId,
      },
      nextJobsCreated: coverJobId ? 1 : 0,
    };
  }

  // Karar 2: 80 altı (ilk deneme) -> Kaan'ın 2-3 maddelik eleştirisiyle 1 otomatik revizyon turu
  if (revisionCount < MAX_EDITOR_REVISIONS) {
    await safeAdminUpdate(supabase, "articles", articleId, {
      status: "draft",
      agent_meta: {
        ...existingMeta,
        verifiedAt: `Kaan Revizyon İstedi (${score}/100)`,
        editorialReview: editorialReviewRecord,
      },
    });

    const feedbackList =
      critiquePoints.length > 0
        ? critiquePoints
        : [review.verdict_summary.trim()];

    const revJob = await enqueueJob(supabase, "write_article", {
      story: payload.story ?? {
        title,
        url: typeof rec.source_url === "string" ? rec.source_url : "",
        source_name: typeof rec.source_name === "string" ? rec.source_name : "Kaynak",
        summary: summarySimple,
        beat,
        section: rec.section === "atolye" ? "atolye" : "nabiz",
        audience:
          rec.audience === "genc" || rec.audience === "teknik" ? rec.audience : "herkes",
        editorial_angle: review.verdict_summary.trim(),
      },
      research_dossier: researchDossier,
      revision_count: revisionCount + 1,
      revision_article_id: articleId,
      kaan_previous_score: score,
      kaan_feedback: feedbackList,
    });
    const revJobId = String(revJob.id ?? "");

    return {
      modelUsed: `${llm.usedProvider}/${llm.usedModel}`,
      result: {
        message: `Kaan (GYY) "${title}" makalesine ${score}/100 verdi (<80); ${feedbackList.length} eleştiri notuyla otomatik revizyon turuna (revision_count=${
          revisionCount + 1
        }) gönderildi.`,
        decision: "revision_requested",
        score,
        revisionCount: revisionCount + 1,
        critiquePoints: feedbackList,
        articleId,
        revisionJobId: revJobId,
      },
      nextJobsCreated: revJobId ? 1 : 0,
    };
  }

  // Karar 3: Revizyon sonrası hâlâ 80 altı -> Siteyi kirletme, draft bırak ve dağıtıma gönderme
  await safeAdminUpdate(supabase, "articles", articleId, {
    status: "draft",
    agent_meta: {
      ...existingMeta,
      verifiedAt: `Kaan Taslakta Tuttu (${score}/100)`,
      editorialReview: editorialReviewRecord,
    },
  });

  return {
    modelUsed: `${llm.usedProvider}/${llm.usedModel}`,
    result: {
      message: `Kaan (GYY) revizyon sonrası "${title}" makalesine ${score}/100 verdi (<80); makale taslakta (draft) tutuldu ve dağıtıma gönderilmedi.`,
      decision: "held_as_draft",
      score,
      revisionCount,
      critiquePoints,
      verdictSummary: review.verdict_summary,
      articleId,
    },
    nextJobsCreated: 0,
  };
}

// ----------------------------------------------------------------------------
// ADIM 7: generate_cover_image (İpek Hibrit Medya — Birincil Resmi Görsel Aynalama veya Sıcak 16:9)
// ----------------------------------------------------------------------------
async function executeGenerateCoverImage(
  supabase: SupabaseClient,
  payload: Record<string, unknown>,
  jobMeta: { attempts: number; maxAttempts: number }
): Promise<StepOutcome> {
  const articleId =
    typeof payload.article_id === "string"
      ? payload.article_id.trim()
      : typeof payload.articleId === "string"
        ? payload.articleId.trim()
        : "";

  if (!articleId) {
    throw new Error("generate_cover_image işinde `article_id` eksik.");
  }

  const { data: articleRow, error: artErr } = await supabase
    .from("articles")
    .select("id, slug, title, summary, summary_simple, subtitle, beat, cover_image, agent_meta")
    .eq("id", articleId)
    .maybeSingle();

  if (artErr || !articleRow) {
    throw new Error(
      `Kapak görseli üretilecek makale bulunamadı (${articleId}): ${artErr?.message ?? "Kayıt yok"}`
    );
  }

  const rec = articleRow as Record<string, unknown>;
  const existingCover =
    typeof rec.cover_image === "string" ? rec.cover_image.trim() : "";
  const isFallbackOrEmptyCover =
    !existingCover || existingCover.startsWith("/images/");
  const title =
    (typeof rec.title === "string" && rec.title.trim()) ||
    (typeof payload.title === "string" && payload.title.trim()) ||
    "SüperZeka.club Editoryal Dosyası";
  const summary =
    (typeof rec.summary_simple === "string" && rec.summary_simple.trim()) ||
    (typeof rec.summary === "string" && rec.summary.trim()) ||
    (typeof rec.subtitle === "string" && rec.subtitle.trim()) ||
    (typeof payload.summary === "string" && payload.summary.trim()) ||
    title;
  const slug =
    (typeof rec.slug === "string" && rec.slug.trim()) ||
    (typeof payload.slug === "string" && payload.slug.trim()) ||
    slugifyTr(title) ||
    articleId;
  const beat =
    (typeof rec.beat === "string" && rec.beat.trim()) ||
    (typeof payload.beat === "string" && payload.beat.trim()) ||
    "models_code";

  // Hibrit Kapak Kuralı: Birincil kaynaktan (3. parti basın ASLA değil) doğrulanmış resmi görsel varsa önce onu Supabase Storage'a aynala
  const existingMeta =
    rec.agent_meta && typeof rec.agent_meta === "object" && !Array.isArray(rec.agent_meta)
      ? (rec.agent_meta as Record<string, unknown>)
      : {};
  const metaResearch =
    existingMeta.researchSummary &&
    typeof existingMeta.researchSummary === "object" &&
    !Array.isArray(existingMeta.researchSummary)
      ? (existingMeta.researchSummary as Record<string, unknown>)
      : null;

  const rawOfficialMedia = Array.isArray(payload.official_media)
    ? (payload.official_media as PrimaryMediaAsset[])
    : Array.isArray(metaResearch?.officialMedia)
      ? (metaResearch?.officialMedia as PrimaryMediaAsset[])
      : [];

  const validOfficialCandidates = rawOfficialMedia.filter(
    (m) =>
      m &&
      typeof m.imageUrl === "string" &&
      typeof m.sourceUrl === "string" &&
      isPrimaryMediaAllowedPage(m.sourceUrl, m.imageUrl)
  );

  try {
    for (const candidate of validOfficialCandidates.slice(0, 2)) {
      const mirrored = await mirrorOfficialImageToSupabaseStorage(supabase, {
        imageUrl: candidate.imageUrl,
        slug,
      });

      if (mirrored) {
        const coverCaption = `Resmi görsel — Kaynak: ${candidate.sourceName}`;
        const { error: updateErr } = await safeAdminUpdate(supabase, "articles", articleId, {
          cover_image: mirrored.publicUrl,
          cover_caption: coverCaption,
        });

        if (updateErr) {
          throw new Error(
            `Resmi birincil görsel aynalandı ancak makale cover_image kolonu güncellenemedi: ${updateErr.message}`
          );
        }

        let distributionJobId: string | null = null;
        try {
          const distJob = await enqueueJob(supabase, "generate_distribution", {
            article_id: articleId,
            slug,
            title,
          });
          distributionJobId = String(distJob.id ?? "");
        } catch (distErr) {
          console.warn(
            `[pipeline-engine] generate_distribution kuyruğa eklenemedi (${articleId}):`,
            distErr
          );
        }

        return {
          modelUsed: "official-primary/mirrored",
          result: {
            message: `İpek (Hibrit Medya) "${title}" için birincil kaynaktan (${candidate.sourceName}) resmi görseli doğrulayıp Storage'a aynaladı${
              distributionJobId ? " ve Ece'ye (generate_distribution) pasladı." : "."
            }`,
            agent: "İpek (Hibrit Medya)",
            usedProvider: "official-primary",
            usedModel: "mirrored-primary-asset",
            sourceAttribution: coverCaption,
            originalAssetUrl: candidate.imageUrl,
            articleId,
            coverImage: mirrored.publicUrl,
            replacedFallback: isFallbackOrEmptyCover,
            bucket: mirrored.bucket,
            storagePath: mirrored.path,
            distributionJobId,
          },
          nextJobsCreated: distributionJobId ? 1 : 0,
        };
      }
    }

    // Birincil görsel yoksa veya erişilemediyse: İpek sıcak editoryal 16:9 kapağını üretir
    const prompt = buildArticleCoverPrompt({
      title,
      summary,
      beat,
      deskLabel: typeof payload.desk_label === "string" ? payload.desk_label : undefined,
    });

    const generated = await generateImageWithIpek({
      prompt,
      aspectRatio: "16:9",
    });

    const ext = extensionForMimeType(generated.mimeType);
    const storagePath = `covers/${slug}-${Date.now()}.${ext}`;

    const uploaded = await uploadImageToSupabaseStorage(supabase, {
      path: storagePath,
      bytes: generated.bytes,
      mimeType: generated.mimeType,
    });

    // Gerçek kolon adı `cover_image` — null veya varsayılan `/images/...` kapağın üzerine yazar
    const { error: updateErr } = await safeAdminUpdate(supabase, "articles", articleId, {
      cover_image: uploaded.publicUrl,
      cover_caption: "SüperZeka.club Görsel Masası (İpek) editoryal illüstrasyonu",
    });

    if (updateErr) {
      throw new Error(
        `Görsel yüklendi ancak makale cover_image kolonu güncellenemedi: ${updateErr.message}`
      );
    }

    let distributionJobId: string | null = null;
    try {
      const distJob = await enqueueJob(supabase, "generate_distribution", {
        article_id: articleId,
        slug,
        title,
      });
      distributionJobId = String(distJob.id ?? "");
    } catch (distErr) {
      console.warn(
        `[pipeline-engine] generate_distribution kuyruğa eklenemedi (${articleId}):`,
        distErr
      );
    }

    const imageModelTag = `${generated.usedProvider}/${generated.usedModel}`;

    return {
      modelUsed: imageModelTag,
      result: {
        message: `${generated.agentName} [${imageModelTag}] "${title}" için 16:9 sıcak editoryal kapak görselini üretti (${
          isFallbackOrEmptyCover ? "varsayılan kapak yenilendi" : "kapak güncellendi"
        })${distributionJobId ? " ve Ece'ye (generate_distribution) pasladı." : "."}`,
        agent: generated.agentName,
        usedProvider: generated.usedProvider,
        usedModel: generated.usedModel,
        articleId,
        coverImage: uploaded.publicUrl,
        replacedFallback: isFallbackOrEmptyCover,
        bucket: uploaded.bucket,
        storagePath: uploaded.path,
        distributionJobId,
      },
      nextJobsCreated: distributionJobId ? 1 : 0,
    };
  } catch (err) {
    // Son denemede dahi başarısız olduysa makale taslağı bozulmasın ve Ece dağıtımı yine kuyruğa alınsın
    if (jobMeta.attempts >= jobMeta.maxAttempts) {
      try {
        await enqueueJob(supabase, "generate_distribution", {
          article_id: articleId,
          slug,
          title,
        });
      } catch {
        // ignore secondary queue error
      }
    }
    throw err;
  }
}

// ----------------------------------------------------------------------------
// ADIM 6: generate_distribution (Ece — Amiral Gemisi + 220 Karakter Kanca + Non-blocking X)
// ----------------------------------------------------------------------------
async function executeGenerateDistribution(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
): Promise<StepOutcome> {
  const articleId =
    typeof payload.article_id === "string"
      ? payload.article_id.trim()
      : typeof payload.articleId === "string"
        ? payload.articleId.trim()
        : "";

  if (!articleId) {
    throw new Error("generate_distribution işinde `article_id` eksik.");
  }

  const { data: articleRow, error: artErr } = await supabase
    .from("articles")
    .select("*")
    .eq("id", articleId)
    .maybeSingle();

  if (artErr || !articleRow) {
    throw new Error(
      `Dağıtım metni üretilecek makale bulunamadı (${articleId}): ${artErr?.message ?? "Kayıt yok"}`
    );
  }

  const rec = articleRow as Record<string, unknown>;
  const title =
    (typeof rec.title === "string" && rec.title.trim()) ||
    (typeof payload.title === "string" && payload.title.trim()) ||
    "";
  const slug =
    (typeof rec.slug === "string" && rec.slug.trim()) ||
    (typeof payload.slug === "string" && payload.slug.trim()) ||
    "";
  const section = rec.section === "atolye" ? "atolye" : "nabiz";
  const articleUrl = slug
    ? `https://superzeka.club/${section}/${slug}`
    : "https://superzeka.club";
  const summarySimple = String(
    rec.summary_simple ?? rec.summary ?? rec.subtitle ?? title
  ).trim();
  const simpleBody = String(rec.simple_content ?? rec.content ?? "").trim();
  const deepSummary = String(
    rec.technical_summary ?? rec.technical_content ?? ""
  ).trim();
  const verdict = String(rec.verdict ?? "").trim();

  const userPrompt = `Aşağıdaki SüperZeka.club makalesi için çok kanallı dağıtım paketini üret.

${NATURAL_TURKISH_QUALITY_SHIELD}

MAKALE BİLGİLERİ:
- Başlık: ${title}
- Bağlantı: ${articleUrl}
- Sade Özet: ${summarySimple}
- Sade Metin Özü: ${simpleBody.slice(0, 1800)}
- Derin Analiz Özeti: ${deepSummary.slice(0, 900) || "—"}
- SüperZeka Kararı: ${verdict || "—"}

ÜRETİLECEK 4 ÇIKTI (TAMAMI DOĞAL TÜRKÇE):
1. "x_hook": X ana tweeti. KESİN KURALLAR:
   - Maksimum **220 karakter**.
   - **SIFIR emoji**, **SIFIR hashtag**, **LİNK YOK**.
   - Soğukkanlı, zeki, tıklama ve yer imi (bookmark) isteği uyandıran tek vuruşluk bir gözlem yaz.
2. "x_thread": 3 veya 4 tweet'lik X akışı (string dizisi). 1. tweet "x_hook" ile aynı olsun; 2-3. tweetlerde somut veri ve etki; son tweet'te keskin kapanış + "${articleUrl}".
3. "linkedin_post": Profesyonel, akıcı, dolgusuz ve içgörü odaklı 1 LinkedIn paylaşım metni (sonunda "${articleUrl}").
4. "newsletter_spot": Haftalık Z Raporu bülteni için TAM 2 cümlelik keskin, okuma isteği uyandıran bülten spotu.

YALNIZCA geçerli JSON döndür:
{
  "x_hook": "Maks 220 karakter, sıfır emoji/hashtag/link soğukkanlı kanca",
  "x_thread": ["...", "...", "..."],
  "linkedin_post": "...",
  "newsletter_spot": "Cümle 1. Cümle 2."
}`;

  const llm = await runTaskLLM({
    tier: "writer",
    agentSlug: "ece",
    userPrompt,
    jsonMode: true,
    responseSchema: ECE_DISTRIBUTION_GEMINI_SCHEMA,
    schema: EceDistributionZodSchema,
    temperature: 0.45,
    fallbackSystemPrompt: `Sen Ece, SüperZeka.club Dağıtım ve Sosyal Medya Editörüsün.\n\n${NATURAL_TURKISH_QUALITY_SHIELD}`,
  });

  const parsed = llm.data!;
  const xHook = sanitizeXHook(parsed.x_hook || parsed.x_thread[0] || title);
  const xThread = parsed.x_thread
    .map((t) => stripSurroundingQuotes(t))
    .filter(Boolean)
    .slice(0, 5);
  if (xHook && xThread.length > 0) {
    xThread[0] = xHook;
  } else if (xHook) {
    xThread.push(xHook);
  }

  const linkedinPost = stripSurroundingQuotes(parsed.linkedin_post);
  const newsletterSpot = stripSurroundingQuotes(parsed.newsletter_spot);

  const distributionPayload = {
    x_hook: xHook,
    x_thread: xThread,
    linkedin_post: linkedinPost,
    newsletter_spot: newsletterSpot,
    generated_by: llm.agentName || "Ece",
    generated_at: new Date().toISOString(),
    used_model: `${llm.usedProvider}/${llm.usedModel}`,
  };

  const existingMeta =
    rec.agent_meta && typeof rec.agent_meta === "object" && !Array.isArray(rec.agent_meta)
      ? (rec.agent_meta as Record<string, unknown>)
      : {};

  const { error: updateErr } = await safeAdminUpdate(supabase, "articles", articleId, {
    distribution: distributionPayload,
    ...(xHook ? { x_summary: xHook } : {}),
    agent_meta: {
      ...existingMeta,
      ...(xHook ? { xSummary: xHook } : {}),
      distribution: distributionPayload,
    },
  });

  if (updateErr) {
    throw new Error(`Ece dağıtım paketi kaydedilemedi: ${updateErr.message}`);
  }

  // Non-blocking: Makale yayındaysa Ece otomatik X paylaşımını dene (günde max 3, hata olursa boru hattını bozma)
  let xPostSummary: Record<string, unknown> | null = null;
  if (rec.status === "published") {
    try {
      const xRes = await publishArticleToX(supabase, articleId, { mode: "auto" });
      xPostSummary = xRes.ok
        ? {
            posted: true,
            tweetId: xRes.tweetId,
            replyTweetId: xRes.replyTweetId ?? null,
            mediaUploaded: Boolean(xRes.mediaUploaded),
            tweetUrl: xRes.tweetUrl ?? null,
          }
        : {
            posted: false,
            skipped: Boolean(xRes.skipped),
            reason: xRes.reason || xRes.error || "Atlandı",
          };
    } catch (xErr) {
      console.warn(`[pipeline-engine] Ece X paylaşımı istisnası (${articleId}):`, xErr);
      xPostSummary = {
        posted: false,
        reason: xErr instanceof Error ? xErr.message : "Beklenmeyen X hatası",
      };
    }
  }

  return {
    modelUsed: `${llm.usedProvider}/${llm.usedModel}`,
    result: {
      message: `${llm.agentName || "Ece"} "${title}" için X kancası (${xHook.length} krk), LinkedIn metni ve bülten spotu hazırladı${
        xPostSummary?.posted ? " ve X'te paylaştı." : "."
      }`,
      agent: llm.agentName || "Ece",
      usedProvider: llm.usedProvider,
      usedModel: llm.usedModel,
      appliedRulesCount: llm.appliedRulesCount,
      articleId,
      tweetCount: xThread.length,
      ...(xPostSummary ? { xPost: xPostSummary } : {}),
    },
    nextJobsCreated: 0,
  };
}

// ----------------------------------------------------------------------------
// ANA İŞ YÜRÜTÜCÜ (Sıfır Zombi Kilitleme + Retry + Duration + Model Loglama)
// ----------------------------------------------------------------------------
export async function processNextPipelineJob(
  supabase: SupabaseClient,
  options?: { lockedBy?: string; skipReap?: boolean }
): Promise<ProcessJobOutcome> {
  const lockedBy = options?.lockedBy ?? "newsroom-v2";

  if (!options?.skipReap) {
    await reapZombieJobs(supabase);
  }

  // Uygun en eski pending işi bul (`next_retry_at` null veya <= now)
  const { data: pendingRows, error: fetchErr } = await supabase
    .from("pipeline_jobs")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(20);

  if (fetchErr) {
    throw new Error(`Kuyruk okunamadı: ${fetchErr.message}`);
  }

  const nowIso = new Date().toISOString();
  const job = ((pendingRows ?? []) as Record<string, unknown>[]).find((row) => {
    const retryAt = typeof row.next_retry_at === "string" ? row.next_retry_at : null;
    return !retryAt || retryAt <= nowIso;
  });

  if (!job) {
    return {
      status: "idle",
      remainingPending: 0,
    };
  }

  const jobId = String(job.id ?? "");
  const jobType = String(job.job_type ?? job.type ?? "");
  const payload =
    job.payload && typeof job.payload === "object" && !Array.isArray(job.payload)
      ? (job.payload as Record<string, unknown>)
      : {};
  const prevAttempts = typeof job.attempts === "number" ? job.attempts : 0;
  const maxAttempts = typeof job.max_attempts === "number" ? job.max_attempts : 3;
  const currentAttempts = prevAttempts + 1;

  const startedAtMs = Date.now();
  const startedAtIso = new Date(startedAtMs).toISOString();
  const lockedUntilIso = new Date(startedAtMs + LOCK_DURATION_MS).toISOString();

  await safeAdminUpdate(supabase, "pipeline_jobs", jobId, {
    status: "processing",
    attempts: currentAttempts,
    locked_by: lockedBy,
    locked_until: lockedUntilIso,
    next_retry_at: null,
    started_at: startedAtIso,
    updated_at: startedAtIso,
  });

  let finalized = false;

  try {
    let outcome: StepOutcome;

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
      case "research_topic":
        outcome = await executeResearchTopic(supabase, payload);
        break;
      case "write_article":
        outcome = await executeWriteArticle(supabase, payload);
        break;
      case "editor_review":
        outcome = await executeEditorReview(supabase, payload);
        break;
      case "generate_cover_image":
        outcome = await executeGenerateCoverImage(supabase, payload, {
          attempts: currentAttempts,
          maxAttempts,
        });
        break;
      case "generate_distribution":
        outcome = await executeGenerateDistribution(supabase, payload);
        break;
      default:
        throw new Error(`Desteklenmeyen iş türü: ${jobType}`);
    }

    const durationMs = Date.now() - startedAtMs;
    const completedIso = new Date().toISOString();

    await safeAdminUpdate(supabase, "pipeline_jobs", jobId, {
      status: "completed",
      result: outcome.result,
      model_used: outcome.modelUsed ?? null,
      duration_ms: durationMs,
      locked_until: null,
      locked_by: null,
      last_error: null,
      completed_at: completedIso,
      updated_at: completedIso,
    });
    finalized = true;

    const remainingPending = await countReadyPendingJobs(supabase);

    return {
      status: "completed",
      jobId,
      jobType,
      modelUsed: outcome.modelUsed ?? null,
      durationMs,
      result: outcome.result,
      nextJobsCreated: outcome.nextJobsCreated,
      remainingPending,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAtMs;
    const errorMessage =
      err instanceof Error ? err.message : "İş çalıştırılırken beklenmeyen hata oluştu.";
    const nowDoneIso = new Date().toISOString();
    const canRetry =
      currentAttempts < maxAttempts &&
      (isTransientJobError(errorMessage) || jobType === "generate_cover_image");

    if (canRetry) {
      const nextRetryIso = new Date(Date.now() + RETRY_BACKOFF_MS).toISOString();
      console.warn(
        `[pipeline-engine] İş geçici hatayla ertelendi (${jobType} / ${jobId}, deneme ${currentAttempts}/${maxAttempts}, sonraki: ${nextRetryIso}): ${errorMessage}`
      );
      await safeAdminUpdate(supabase, "pipeline_jobs", jobId, {
        status: "pending",
        attempts: currentAttempts,
        next_retry_at: nextRetryIso,
        locked_until: null,
        locked_by: null,
        last_error: errorMessage,
        error_message: errorMessage,
        duration_ms: durationMs,
        updated_at: nowDoneIso,
      });
      finalized = true;

      const remainingPending = await countReadyPendingJobs(supabase);
      return {
        status: "retrying",
        jobId,
        jobType,
        durationMs,
        error: errorMessage,
        remainingPending,
      };
    }

    console.error(`[pipeline-engine] İş kalıcı başarısız (${jobType} / ${jobId}):`, err);
    await safeAdminUpdate(supabase, "pipeline_jobs", jobId, {
      status: "failed",
      attempts: currentAttempts,
      locked_until: null,
      locked_by: null,
      last_error: errorMessage,
      error_message: errorMessage,
      error: errorMessage,
      duration_ms: durationMs,
      completed_at: nowDoneIso,
      updated_at: nowDoneIso,
    });
    finalized = true;

    const remainingPending = await countReadyPendingJobs(supabase);
    return {
      status: "failed",
      jobId,
      jobType,
      durationMs,
      error: errorMessage,
      remainingPending,
    };
  } finally {
    // Güvenlik ağı: herhangi bir beklenmeyen kesintide iş asla `processing` durumunda kalmasın
    if (!finalized) {
      await safeAdminUpdate(supabase, "pipeline_jobs", jobId, {
        status: "pending",
        locked_until: null,
        locked_by: null,
        next_retry_at: new Date(Date.now() + RETRY_BACKOFF_MS).toISOString(),
        last_error: "Beklenmeyen sonlanma nedeniyle iş yeniden kuyruğa bırakıldı.",
        updated_at: new Date().toISOString(),
      }).catch(() => {});
    }
  }
}
