/**
 * Canlı yorum ve `/kulup` kantini için ortak HTML temizleme, spam kontrolü ve tarih biçimleyici.
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

/**
 * HTML etiketlerini, script bloklarını ve kontrol karakterlerini temizler.
 */
export function sanitizeCommunityText(
  raw: unknown,
  maxLength: number,
  preserveNewlines = false
): string {
  if (typeof raw !== "string") return "";

  let cleaned = raw
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");

  if (preserveNewlines) {
    cleaned = cleaned
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  } else {
    cleaned = cleaned.replace(/\s+/g, " ").trim();
  }

  return cleaned.slice(0, maxLength);
}

/**
 * Basit ama etkili spam sinyali kontrolü (link seli, aşırı tekrar, yasak kalıp).
 */
export function detectCommunitySpam(text: string): string | null {
  const urlMatches = text.match(/https?:\/\/|www\./gi) ?? [];
  if (urlMatches.length > 2) {
    return "İçerikte en fazla 2 bağlantı yer alabilir.";
  }

  if (/(.)\1{9,}/.test(text)) {
    return "Lütfen anlamsız karakter tekrarı olmadan yazın.";
  }

  if (/\b(casino|viagra|cialis|porn|escort|betting|kumarhane|slot\s+bonus)\b/i.test(text)) {
    return "İçerik topluluk kurallarına uygun değil.";
  }

  return null;
}

/**
 * Honeypot alanı doldurulmuşsa bot isteği kabul edilir.
 */
export function isHoneypotTriggered(raw: unknown): boolean {
  return typeof raw === "string" && raw.trim().length > 0;
}

/**
 * ISO tarih bilgisini okunaklı Türkçe göreli/kısa tarihe çevirir.
 */
export function formatRelativeTurkishTime(raw: unknown): string {
  if (typeof raw !== "string" || !raw.trim()) return "Az önce";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "Az önce";

  const diffMs = Date.now() - parsed.getTime();
  if (diffMs < 60_000) return "Az önce";

  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 60) return `${diffMins} dk önce`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} sa önce`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Dün";
  if (diffDays < 7) return `${diffDays} gün önce`;

  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}
