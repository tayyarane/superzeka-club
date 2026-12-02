import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedNewsBySlug } from "@/lib/content-service";
import { ModeReader } from "@/components/ModeReader";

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

  return (
    <ModeReader
      contentId={article.id}
      editionCode={article.editionCode}
      backHref="/nabiz"
      backLabel="Tüm Nabız Haberleri"
      categoryLabel={
        article.categoryLabel ?? `Nabız • ${article.deskLabel ?? article.category}`
      }
      title={article.title}
      subtitle={article.subtitle}
      publishedAt={article.publishedAt}
      metaBadge={`${article.readTimeMinutes} dk okuma`}
      coverImage={article.coverImage}
      coverCaption={article.coverCaption}
      tags={article.tags}
      author={article.author}
      agentMeta={article.agentMeta}
      simple={article.simple}
      technical={article.technical}
      spark={article.spark}
    />
  );
}
