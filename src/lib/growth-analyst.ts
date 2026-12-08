import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ALL_BEAT_KEYS,
  BEAT_DESCRIPTORS,
  type BeatKey,
  normalizeBeatKey,
} from "@/lib/editorial-desks";

const BORA_BRIEF_SETTINGS_KEY = "bora_latest_brief";
const BRIEF_FRESHNESS_MS = 12 * 60 * 60 * 1000; // 12 saat

export interface DeskBalanceStat {
  beat: BeatKey;
  deskLabel: string;
  reporter: string;
  articles7d: number;
  articles48h: number;
  views7d: number;
  xPosted7d: number;
}

export interface BoraBalanceBrief {
  generatedAt: string;
  windowDays: number;
  totalArticles7d: number;
  totalArticles48h: number;
  totalViews7d: number;
  deskStats: Record<BeatKey, DeskBalanceStat>;
  underrepresentedDesks48h: BeatKey[];
  dominantDesks48h: BeatKey[];
  topPerformingTopics: Array<{
    title: string;
    beat: BeatKey;
    deskLabel: string;
    views: number;
  }>;
  briefTextForKaan: string;
}

/**
 * Bora — 6 Masa Analitik & Büyüme Denge Motoru:
 * Son 7 günün ve son 48 saatin makale dağılımını 6 ihtisas masasına göre analiz eder,
 * okunma (views) ve X paylaşım performansını çıkarır, `site_settings` (`bora_latest_brief`)
 * içine yazar ve Kaan'ın Sabah Masası için net öncelik brifingi üretir.
 */
export async function runBoraGrowthBrief(
  supabase: SupabaseClient,
  options?: { force?: boolean }
): Promise<BoraBalanceBrief> {
  const nowMs = Date.now();

  // Taze brifing varsa gereksiz DB yükü yaratmadan mevcut brifingi dön
  if (!options?.force) {
    try {
      const { data: cachedRow } = await supabase
        .from("site_settings")
        .select("value, updated_at")
        .eq("key", BORA_BRIEF_SETTINGS_KEY)
        .maybeSingle();

      if (cachedRow && typeof (cachedRow as Record<string, unknown>).value === "object") {
        const val = (cachedRow as Record<string, unknown>).value as Partial<BoraBalanceBrief>;
        const genMs = val.generatedAt ? Date.parse(val.generatedAt) : NaN;
        if (
          Number.isFinite(genMs) &&
          nowMs - genMs < BRIEF_FRESHNESS_MS &&
          typeof val.briefTextForKaan === "string" &&
          val.briefTextForKaan.length > 40
        ) {
          return val as BoraBalanceBrief;
        }
      }
    } catch {
      // Cache okunamazsa yeniden hesapla
    }
  }

  const since7dIso = new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString();
  const since48hMs = nowMs - 48 * 60 * 60 * 1000;

  const deskStats = {} as Record<BeatKey, DeskBalanceStat>;
  for (const key of ALL_BEAT_KEYS) {
    deskStats[key] = {
      beat: key,
      deskLabel: BEAT_DESCRIPTORS[key].deskLabel,
      reporter: BEAT_DESCRIPTORS[key].defaultReporterName,
      articles7d: 0,
      articles48h: 0,
      views7d: 0,
      xPosted7d: 0,
    };
  }

  const { data: rows } = await supabase
    .from("articles")
    .select("id, title, beat, views, x_posted_at, status, created_at")
    .gte("created_at", since7dIso)
    .order("created_at", { ascending: false })
    .limit(300);

  const list = (rows ?? []) as Record<string, unknown>[];
  let totalArticles7d = 0;
  let totalArticles48h = 0;
  let totalViews7d = 0;

  const topPool: Array<{ title: string; beat: BeatKey; deskLabel: string; views: number }> = [];

  for (const r of list) {
    const beat = normalizeBeatKey(r.beat);
    const views = typeof r.views === "number" && Number.isFinite(r.views) ? r.views : 0;
    const createdMs = typeof r.created_at === "string" ? Date.parse(r.created_at) : 0;
    const in48h = Number.isFinite(createdMs) && createdMs >= since48hMs;
    const xPosted = Boolean(r.x_posted_at);

    totalArticles7d += 1;
    totalViews7d += views;
    deskStats[beat].articles7d += 1;
    deskStats[beat].views7d += views;
    if (xPosted) deskStats[beat].xPosted7d += 1;
    if (in48h) {
      totalArticles48h += 1;
      deskStats[beat].articles48h += 1;
    }

    if (r.status === "published" && typeof r.title === "string" && r.title.trim()) {
      topPool.push({
        title: r.title.trim(),
        beat,
        deskLabel: BEAT_DESCRIPTORS[beat].deskLabel,
        views,
      });
    }
  }

  const underrepresentedDesks48h = ALL_BEAT_KEYS.filter(
    (k) => deskStats[k].articles48h === 0
  );

  const dominantDesks48h = ALL_BEAT_KEYS.filter((k) => {
    const count = deskStats[k].articles48h;
    return count >= 3 || (totalArticles48h >= 4 && count / totalArticles48h >= 0.45);
  });

  const topPerformingTopics = topPool
    .sort((a, b) => b.views - a.views)
    .slice(0, 3);

  const statsLines = ALL_BEAT_KEYS.map((k) => {
    const s = deskStats[k];
    return `- ${s.deskLabel} (${s.reporter} / beat=${k}): son 48s=${s.articles48h}, son 7g=${s.articles7d}, okunma=${s.views7d}, X=${s.xPosted7d}`;
  }).join("\n");

  const priorityLine =
    underrepresentedDesks48h.length > 0
      ? `POZİTİF DİKKAT — BOŞ KALAN MASALAR (son 48 saatte 0 haber): ${underrepresentedDesks48h
          .map((k) => `${BEAT_DESCRIPTORS[k].deskLabel} (${BEAT_DESCRIPTORS[k].defaultReporterName})`)
          .join(", ")}. Bu masalarda gözden kaçabilecek kaliteli (7.5+) haberleri özellikle incele.`
      : "Son 48 saatte tüm 6 masadan en az 1 haber üretildi; güçlü tüm gündemleri değerlendir.";

  const newsValueSupremacyNote =
    "BORA & KAAN SÖZLEŞMESİ: Haber değeri mutlak üstündür — bu brifing hiçbir masayı ASLA frenlemez. Aynı gün tek masadan 5 adet 7.5+ kırılma haberi çıkarsa 5'i de seçilir; bu rapor yalnızca boş masalarda gözden kaçabilecek kaliteli haberlere pozitif dikkat çeker.";

  const topLine =
    topPerformingTopics.length > 0
      ? `OKUR İLGİSİ EN YÜKSEK SON DOSYALAR: ${topPerformingTopics
          .map((t) => `"${t.title}" (${t.deskLabel}, ${t.views} okunma)`)
          .join(" | ")}`
      : "";

  const briefTextForKaan = [
    `[BORA — 6 MASA ANALİTİK & POZİTİF DİKKAT BRİFİNGİ (Son 7 Gün: ${totalArticles7d} dosya, ${totalViews7d} okunma)]`,
    statsLines,
    priorityLine,
    newsValueSupremacyNote,
    topLine,
  ]
    .filter(Boolean)
    .join("\n");

  const brief: BoraBalanceBrief = {
    generatedAt: new Date(nowMs).toISOString(),
    windowDays: 7,
    totalArticles7d,
    totalArticles48h,
    totalViews7d,
    deskStats,
    underrepresentedDesks48h,
    dominantDesks48h,
    topPerformingTopics,
    briefTextForKaan,
  };

  try {
    await supabase.from("site_settings").upsert(
      {
        key: BORA_BRIEF_SETTINGS_KEY,
        value: brief,
        updated_at: brief.generatedAt,
      },
      { onConflict: "key" }
    );
  } catch (err) {
    console.warn("[bora/growth-analyst] site_settings kayıt uyarısı:", err);
  }

  return brief;
}

/**
 * Kaan'ın Sabah Masası için son kayıtlı Bora brifingini okur; yoksa veya bayatsa üretir.
 */
export async function getLatestBoraBrief(
  supabase: SupabaseClient
): Promise<BoraBalanceBrief> {
  return runBoraGrowthBrief(supabase, { force: false });
}
