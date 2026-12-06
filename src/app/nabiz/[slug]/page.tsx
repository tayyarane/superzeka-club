import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getNextRelatedNewsArticle,
  getPublicEditorialRoster,
  getPublishedNewsBySlug,
  incrementArticleViews,
  LAUNCH_MANIFESTO_SLUG,
} from "@/lib/content-service";
import { SeamlessArticleStream } from "@/components/SeamlessArticleStream";
import { getSiteUrl, toAbsoluteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ card?: string }>;
}

function buildCleanMetaDescription(raw: string): string {
  const clean = raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= 160) return clean;
  const sliced = clean.slice(0, 159);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 110 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const resolvedSearch = searchParams ? await searchParams : undefined;
  const isCompactXCard = resolvedSearch?.card === "compact";
  const article = await getPublishedNewsBySlug(slug);
  if (!article) return { title: "Haber Bulunamadı" };

  const siteUrl = getSiteUrl();
  const articleUrl = `${siteUrl}/nabiz/${article.slug}`;
  const coverImageUrl = toAbsoluteUrl(article.coverImage);
  const rawDescription =
    article.subtitle?.trim() ||
    article.simple.tldr?.trim() ||
    "6 ihtisas masasından çapraz doğrulanmış yapay zeka gelişmesi.";
  const description = buildCleanMetaDescription(rawDescription);

  return {
    title: article.title,
    description,
    alternates: {
      canonical: articleUrl,
    },
    openGraph: {
      type: "article",
      url: articleUrl,
      siteName: "SüperZeka.club",
      locale: "tr_TR",
      title: article.title,
      description,
      publishedTime: article.publishedAtIso,
      authors: article.author?.name ? [article.author.name] : ["SüperZeka.club"],
      tags: article.tags,
      images: isCompactXCard
        ? []
        : [
            {
              url: coverImageUrl,
              width: 1200,
              height: 675,
              alt: article.title,
            },
          ],
    },
    twitter: {
      card: isCompactXCard ? "summary" : "summary_large_image",
      site: "@superzekaclub",
      creator: "@superzekaclub",
      title: article.title,
      description,
      ...(isCompactXCard ? {} : { images: [coverImageUrl] }),
    },
  };
}

export default async function NabizDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const article = await getPublishedNewsBySlug(slug);

  if (!article) {
    notFound();
  }

  const isManifesto =
    article.slug === LAUNCH_MANIFESTO_SLUG ||
    (Boolean(article.isPinned) && article.editionCode === "MANİFESTO");

  // Okuma sayacını sessizce 1 artır, aynı anda sıradaki dosyayı ve (gerekirse) kadroyu getir
  const [, nextArticle, roster] = await Promise.all([
    incrementArticleViews(article.id),
    getNextRelatedNewsArticle(article),
    isManifesto ? getPublicEditorialRoster() : Promise.resolve([]),
  ]);

  const siteUrl = getSiteUrl();
  const articleUrl = `${siteUrl}/nabiz/${article.slug}`;
  const coverImageUrl = toAbsoluteUrl(article.coverImage);
  const metaDescription = buildCleanMetaDescription(
    article.subtitle?.trim() ||
      article.simple.tldr?.trim() ||
      article.title
  );

  const newsArticleJsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: metaDescription,
    image: [coverImageUrl],
    datePublished: article.publishedAtIso ?? new Date().toISOString(),
    dateModified: article.publishedAtIso ?? new Date().toISOString(),
    inLanguage: "tr-TR",
    articleSection: article.deskLabel || article.categoryLabel || article.category,
    keywords: Array.isArray(article.tags) ? article.tags.join(", ") : "",
    author: {
      "@type": "Person",
      name: article.author?.name || "SüperZeka.club Haber Merkezi",
      ...(article.author?.role ? { jobTitle: article.author.role } : {}),
      url: `${siteUrl}/hakkimizda`,
    },
    publisher: {
      "@type": "NewsMediaOrganization",
      name: "SüperZeka.club",
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/icon.png`,
        width: 512,
        height: 512,
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": articleUrl,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(newsArticleJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <SeamlessArticleStream
        article={article}
        nextArticle={nextArticle}
        roster={roster}
      />
    </>
  );
}
