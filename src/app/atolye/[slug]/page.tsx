import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedWorkshopBySlug } from "@/lib/content-service";
import { ModeReader } from "@/components/ModeReader";
import { getSiteUrl, toAbsoluteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = await getPublishedWorkshopBySlug(slug);
  if (!guide) return { title: "Rehber Bulunamadı" };

  const siteUrl = getSiteUrl();
  const guideUrl = `${siteUrl}/atolye/${guide.slug}`;
  const coverImageUrl = toAbsoluteUrl(guide.coverImage);
  const description =
    guide.subtitle?.trim() ||
    guide.simple.tldr?.trim() ||
    "Adım adım uygulamalı Türkçe yapay zeka atölye rehberi.";

  return {
    title: guide.title,
    description,
    alternates: {
      canonical: guideUrl,
    },
    openGraph: {
      type: "article",
      url: guideUrl,
      siteName: "SüperZeka.club",
      locale: "tr_TR",
      title: guide.title,
      description,
      publishedTime: guide.publishedAtIso,
      authors: guide.author?.name ? [guide.author.name] : ["SüperZeka.club"],
      images: [
        {
          url: coverImageUrl,
          width: 1200,
          height: 675,
          alt: guide.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@superzekaclub",
      creator: "@superzekaclub",
      title: guide.title,
      description,
      images: [coverImageUrl],
    },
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
