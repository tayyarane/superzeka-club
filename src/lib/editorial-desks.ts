import type { NewsCategory, WorkshopTrack } from "@/types/content";

export type BeatKey =
  | "models_code"
  | "media_prod"
  | "science_edu"
  | "economy_eco"
  | "hardware_robotics"
  | "policy_society";

export const ALL_BEAT_KEYS: readonly BeatKey[] = [
  "models_code",
  "media_prod",
  "science_edu",
  "economy_eco",
  "hardware_robotics",
  "policy_society",
] as const;

export interface BeatDescriptor {
  key: BeatKey;
  deskLabel: string;
  reporterSlug: string;
  defaultReporterName: string;
  defaultReporterRole: string;
  nabizCategory: NewsCategory;
  defaultAtolyeTrack: WorkshopTrack;
  coverImage: string;
}

export const BEAT_DESCRIPTORS: Record<BeatKey, BeatDescriptor> = {
  models_code: {
    key: "models_code",
    deskLabel: "Modeller & Kod",
    reporterSlug: "defne",
    defaultReporterName: "Defne",
    defaultReporterRole: "Modeller & Kod Masası Muhabiri",
    nabizCategory: "Modeller",
    defaultAtolyeTrack: "Üretim Masası",
    coverImage: "/images/editorial-edge.jpg",
  },
  media_prod: {
    key: "media_prod",
    deskLabel: "Medya & Üretim",
    reporterSlug: "mert",
    defaultReporterName: "Mert",
    defaultReporterRole: "Medya & Üretim Masası Muhabiri",
    nabizCategory: "Girişim",
    defaultAtolyeTrack: "Üretim Masası",
    coverImage: "/images/editorial-agents.jpg",
  },
  science_edu: {
    key: "science_edu",
    deskLabel: "Bilim, Sağlık & Eğitim",
    reporterSlug: "selin",
    defaultReporterName: "Selin",
    defaultReporterRole: "Bilim, Sağlık & Eğitim Masası Muhabiri",
    nabizCategory: "Modeller",
    defaultAtolyeTrack: "Günlük Hayat",
    coverImage: "/images/editorial-hero.jpg",
  },
  economy_eco: {
    key: "economy_eco",
    deskLabel: "Ekonomi, Ekosistem & Dizin",
    reporterSlug: "tarik",
    defaultReporterName: "Tarık",
    defaultReporterRole: "Ekonomi, Ekosistem & Dizin Masası Analisti",
    nabizCategory: "Girişim",
    defaultAtolyeTrack: "Günlük Hayat",
    coverImage: "/images/editorial-hardware.jpg",
  },
  hardware_robotics: {
    key: "hardware_robotics",
    deskLabel: "Donanım, Robotik & Fiziksel AI",
    reporterSlug: "emre",
    defaultReporterName: "Emre",
    defaultReporterRole: "Donanım, Robotik & Fiziksel AI Masası Muhabiri",
    nabizCategory: "Donanım",
    defaultAtolyeTrack: "Üretim Masası",
    coverImage: "/images/editorial-hardware.jpg",
  },
  policy_society: {
    key: "policy_society",
    deskLabel: "Politika, Güvenlik, Telif & Toplum",
    reporterSlug: "zeynep",
    defaultReporterName: "Zeynep",
    defaultReporterRole: "Politika, Güvenlik, Telif & Toplum Masası Muhabiri",
    nabizCategory: "Girişim",
    defaultAtolyeTrack: "Günlük Hayat",
    coverImage: "/images/editorial-hero.jpg",
  },
};

export const ALL_DESK_LABELS: readonly string[] = ALL_BEAT_KEYS.map(
  (k) => BEAT_DESCRIPTORS[k].deskLabel
);

/**
 * Gelen ham beat/masa değerini kanonik 6 BeatKey'den birine dönüştürür.
 * Eşleşmezse null döner (varsayılan zorlaması çağıran tarafa bırakılır).
 */
export function parseBeatKey(raw: unknown): BeatKey | null {
  if (typeof raw !== "string") return null;
  const val = raw.trim().toLocaleLowerCase("tr-TR");
  if (!val) return null;

  if (
    val === "hardware_robotics" ||
    val.includes("donanım") ||
    val.includes("donanim") ||
    val.includes("robotik") ||
    val.includes("robot") ||
    val.includes("fiziksel") ||
    val.includes("hardware") ||
    val.includes("çip") ||
    val.includes("chip") ||
    val.includes("gpu") ||
    val.includes("asic")
  ) {
    return "hardware_robotics";
  }
  if (
    val === "policy_society" ||
    val.includes("politika") ||
    val.includes("güvenlik") ||
    val.includes("guvenlik") ||
    val.includes("telif") ||
    val.includes("toplum") ||
    val.includes("hukuk") ||
    val.includes("regülasyon") ||
    val.includes("regulasyon") ||
    val.includes("policy") ||
    val.includes("safety") ||
    val.includes("security") ||
    val.includes("society") ||
    val.includes("alignment")
  ) {
    return "policy_society";
  }
  if (
    val === "models_code" ||
    val.includes("modeller") ||
    val.includes("model") ||
    val.includes("kod") ||
    val.includes("code")
  ) {
    return "models_code";
  }
  if (
    val === "media_prod" ||
    val.includes("medya") ||
    val.includes("media") ||
    val.includes("üretim") ||
    val.includes("uretim") ||
    val.includes("tasarım") ||
    val.includes("tasarim")
  ) {
    return "media_prod";
  }
  if (
    val === "science_edu" ||
    val.includes("bilim") ||
    val.includes("sağlık") ||
    val.includes("saglik") ||
    val.includes("science") ||
    val.includes("eğitim") ||
    val.includes("egitim") ||
    val.includes("edu") ||
    val.includes("health")
  ) {
    return "science_edu";
  }
  if (
    val === "economy_eco" ||
    val === "econ_tools" ||
    val.includes("ekonomi") ||
    val.includes("ekosistem") ||
    val.includes("economy") ||
    val.includes("econ") ||
    val.includes("dizin") ||
    val.includes("girişim") ||
    val.includes("girisim")
  ) {
    return "economy_eco";
  }

  return null;
}

export function normalizeBeatKey(raw: unknown): BeatKey {
  return parseBeatKey(raw) ?? "models_code";
}

export function getBeatDescriptor(raw: unknown): BeatDescriptor | null {
  const key = parseBeatKey(raw);
  return key ? BEAT_DESCRIPTORS[key] : null;
}

export function resolveWorkshopTrack(
  beat: BeatKey | null,
  audience: string,
  explicitTrack?: string
): WorkshopTrack {
  const trackLower = (explicitTrack ?? "").toLocaleLowerCase("tr-TR");
  if (
    trackLower.includes("üretim") ||
    trackLower.includes("uretim") ||
    trackLower.includes("maker") ||
    trackLower.includes("teknik")
  ) {
    return "Üretim Masası";
  }
  if (trackLower.includes("günlük") || trackLower.includes("gunluk")) {
    return "Günlük Hayat";
  }
  const audLower = audience.toLocaleLowerCase("tr-TR");
  if (audLower === "teknik" || audLower === "genc") {
    return "Üretim Masası";
  }
  if (beat === "models_code" || beat === "media_prod") {
    return "Üretim Masası";
  }
  return "Günlük Hayat";
}

/**
 * Başta ve sondaki tekrarlı düz veya süslü tırnak işaretlerini temizler.
 */
export function stripSurroundingQuotes(raw: string): string {
  let s = raw.trim();
  let prev = "";
  while (s !== prev && s.length >= 2) {
    prev = s;
    s = s
      .replace(/^["'“”‘’«»]+/, "")
      .replace(/["'“”‘’«»]+$/, "")
      .trim();
  }
  return s;
}

/**
 * Kod örneği alanını temizler; boş, "null" veya eski CMS placeholder'ı ise null döner.
 */
export function sanitizeCodeSnippet(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower === "null" ||
    lower === "none" ||
    lower === "yok" ||
    lower === "n/a" ||
    lower === "-" ||
    trimmed.includes("Bu içerik Supabase CMS üzerinden dinamik olarak yayınlandı")
  ) {
    return null;
  }
  return trimmed;
}

/**
 * Kod örneğinin dilini basit sezgisel kurallarla belirler.
 */
export function inferCodeLanguage(snippet: string): string {
  const s = snippet.trim();
  if (s.startsWith("{") || s.startsWith("[")) return "json";
  if (/^(curl|npm|npx|pnpm|pip|uv|python|git|docker|ollama|claude|gemini)\b/m.test(s)) {
    return "bash";
  }
  if (/\b(def |import |from .+ import |async def )\b/.test(s)) return "python";
  if (/\b(const |let |interface |type |await fetch|export )\b/.test(s)) return "typescript";
  if (/^(SELECT|CREATE|ALTER|INSERT|UPDATE)\b/im.test(s)) return "sql";
  return "code";
}
