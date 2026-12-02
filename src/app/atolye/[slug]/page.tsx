import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedWorkshopBySlug } from "@/lib/content-service";
import { ModeReader } from "@/components/ModeReader";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = await getPublishedWorkshopBySlug(slug);
  if (!guide) return { title: "Rehber Bulunamadı" };
  return {
    title: guide.title,
    description: guide.subtitle,
  };
}

export default async function AtolyeDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const guide = await getPublishedWorkshopBySlug(slug);

  if (!guide) {
    notFound();
  }

  const resolvedTags =
    guide.tags && guide.tags.length > 0 ? guide.tags : guide.toolsNeeded;

  return (
    <ModeReader
      contentId={guide.id}
      editionCode={guide.editionCode}
      backHref="/atolye"
      backLabel="Tüm Atölye Rehberleri"
      categoryLabel={
        guide.categoryLabel ?? `Atölye • ${guide.deskLabel ?? guide.track}`
      }
      title={guide.title}
      subtitle={guide.subtitle}
      publishedAt={guide.publishedAt}
      metaBadge={`${guide.duration} • ${guide.difficulty}`}
      coverImage={guide.coverImage}
      coverCaption={guide.coverCaption}
      tags={resolvedTags}
      author={guide.author}
      agentMeta={guide.agentMeta}
      simple={guide.simple}
      technical={guide.technical}
      spark={guide.spark}
    />
  );
}
