import type { Metadata } from "next";
import { BRAND_NAME } from "@/lib/brand-constants";
import { getSiteUrl, toAbsoluteUrl } from "@/lib/site-url";

interface SubpageMetadataInput {
  path: string;
  title: string;
  description: string;
}

export function getBrandIconAbsoluteUrl(): string {
  return toAbsoluteUrl("/icon.png");
}

/**
 * Alt sayfalar için ortak OpenGraph + Twitter + Canonical üretici.
 * Next.js App Router child `openGraph`/`twitter` nesnelerini yüzeysel (shallow)
 * birleştirdiği için siteName, locale, card ve default OG görselini korur.
 */
export function buildSubpageMetadata({
  path,
  title,
  description,
}: SubpageMetadataInput): Metadata {
  const siteUrl = getSiteUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const pageUrl = `${siteUrl}${normalizedPath}`;
  const fullTitle = `${title} • ${BRAND_NAME}`;
  const defaultOgImage = toAbsoluteUrl("/images/editorial-hero.jpg");

  return {
    title,
    description,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      type: "website",
      locale: "tr_TR",
      siteName: BRAND_NAME,
      url: pageUrl,
      title: fullTitle,
      description,
      images: [
        {
          url: defaultOgImage,
          width: 1200,
          height: 675,
          alt: fullTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@superzekaclub",
      creator: "@superzekaclub",
      title: fullTitle,
      description,
      images: [defaultOgImage],
    },
  };
}
