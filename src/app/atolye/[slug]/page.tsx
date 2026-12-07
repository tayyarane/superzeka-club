import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedWorkshopBySlug } from "@/lib/content-service";
import { ModeReader } from "@/components/ModeReader";
import { getSiteUrl, toAbsoluteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

function parseDurationToIso(rawDuration: string | undefined): string | undefined {
  if (!rawDuration) return undefined;
  const match = rawDuration.match(/(\d+)/);
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  if (/saat|hour/i.test(rawDuration)) return `PT${amount}H`;
  return `PT${amount}M`;
}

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

  const siteUrl = getSiteUrl();
  const guideUrl = `${siteUrl}/atolye/${guide.slug}`;
  const coverImageUrl = toAbsoluteUrl(guide.coverImage);
  const metaDescription =
    guide.subtitle?.trim() ||
    guide.simple.tldr?.trim() ||
    "Adım adım uygulamalı Türkçe yapay zeka atölye rehberi.";
  const rawSteps =
    guide.simple.tryIn30Seconds?.steps && guide.simple.tryIn30Seconds.steps.length > 0
      ? guide.simple.tryIn30Seconds.steps
      : guide.simple.keyTakeaways ?? [];
  const steps = rawSteps.filter(
    (s: string) => typeof s === "string" && s.trim().length > 0
  );
  const totalTime = parseDurationToIso(guide.duration);

  const articleNode = {
    "@type": "Article",
    headline: guide.title,
    description: metaDescription,
    image: [coverImageUrl],
    datePublished: guide.publishedAtIso ?? new Date().toISOString(),
    dateModified: guide.publishedAtIso ?? new Date().toISOString(),
    inLanguage: "tr-TR",
    articleSection: guide.categoryLabel ?? `Atölye • ${guide.deskLabel ?? guide.track}`,
    keywords: resolvedTags.join(", "),
    author: {
      "@type": "Person",
      name: guide.author?.name || "SüperZeka.club Atölye Masası",
      ...(guide.author?.role ? { jobTitle: guide.author.role } : {}),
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
      "@id": guideUrl,
    },
  };

  const howToNode =
    steps.length > 0
      ? {
          "@type": "HowTo",
          name: guide.title,
          description: metaDescription,
          image: coverImageUrl,
          inLanguage: "tr-TR",
          ...(totalTime ? { totalTime } : {}),
          ...(guide.toolsNeeded.length > 0
            ? {
                tool: guide.toolsNeeded.map((toolName) => ({
                  "@type": "HowToTool",
                  name: toolName,
                })),
              }
            : {}),
          step: steps.map((text, index) => ({
            "@type": "HowToStep",
            position: index + 1,
            name: `Adım ${index + 1}`,
            text,
          })),
        }
      : null;

  const workshopJsonLd = {
    "@context": "https://schema.org",
    "@graph": howToNode ? [articleNode, howToNode] : [articleNode],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(workshopJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <ModeReader
        contentId={guide.id}
        articleSlug={guide.slug}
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
        isWorkshop
      />
    </>
  );
}
