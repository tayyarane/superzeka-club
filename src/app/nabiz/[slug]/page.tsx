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

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublishedNewsBySlug(slug);
  if (!article) return { title: "Haber Bulunamadı" };
  return {
    title: article.title,
    description: article.subtitle,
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
