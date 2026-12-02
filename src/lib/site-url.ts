const DEFAULT_SITE_URL = "https://superzeka.club";

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Fallback to default canonical domain
    }
  }
  return DEFAULT_SITE_URL;
}

export function toAbsoluteUrl(pathOrUrl: string | null | undefined, fallback = "/images/editorial-hero.jpg"): string {
  const value = (pathOrUrl ?? "").trim();
  if (!value) {
    return `${getSiteUrl()}${fallback.startsWith("/") ? fallback : `/${fallback}`}`;
  }
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  const normalizedPath = value.startsWith("/") ? value : `/${value}`;
  return `${getSiteUrl()}${normalizedPath}`;
}
