import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { newsArticles } from "@/data/nabiz";
import { ModeReader } from "@/components/ModeReader";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return newsArticles.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = newsArticles.find((a) => a.slug === slug);
  if (!article) return { title: "Haber Bulunamadı" };
  return {
    title: article.title,
    description: article.subtitle,
  };
}

export default async function NabizDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const article = newsArticles.find((a) => a.slug === slug);

  if (!article) {
    notFound();
  }

  return (
    <ModeReader
      contentId={article.id}
      editionCode={article.editionCode}
      backHref="/nabiz"
      backLabel="Tüm Nabız Haberleri"
      categoryLabel={`Nabız • ${article.category}`}
      title={article.title}
      subtitle={article.subtitle}
      publishedAt={article.publishedAt}
      metaBadge={`${article.readTimeMinutes} dk okuma`}
      coverImage={article.coverImage}
      coverCaption={article.coverCaption}
      tags={article.tags}
      agentMeta={article.agentMeta}
      simple={article.simple}
      technical={article.technical}
      spark={article.spark}
    />
  );
}
