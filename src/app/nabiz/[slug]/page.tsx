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
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublishedNewsBySlug(slug);
  if (!article) return { title: "Haber Bulunamadı" };

  const siteUrl = getSiteUrl();
  const articleUrl = `${siteUrl}/nabiz/${article.slug}`;
  const coverImageUrl = toAbsoluteUrl(article.coverImage);
  const description =
    article.subtitle?.trim() ||
    article.simple.tldr?.trim() ||
    "24+ birincil kaynaktan çapraz doğrulanmış yapay zeka gelişmesi.";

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
      images: [
        {
          url: coverImageUrl,
          width: 1200,
          height: 675,
          alt: article.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@superzekaclub",
      creator: "@superzekaclub",
      title: article.title,
      description,
      images: [coverImageUrl],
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

  return (
    <SeamlessArticleStream
      article={article}
      nextArticle={nextArticle}
      roster={roster}
    />
  );
}
