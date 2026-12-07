import type { Metadata } from "next";
import { NabizFeed } from "@/components/NabizFeed";
import { getPublishedNews } from "@/lib/content-service";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Nabız — Yapay Zeka Haberleri",
  description:
    "Modeller, girişimler, Türkiye ekosistemi ve donanım dünyasından Sade Anlatım ve Derin Teknik modlu global yapay zeka haberleri.",
  alternates: {
    canonical: `${siteUrl}/nabiz`,
  },
};

export default async function NabizPage() {
  const articles = await getPublishedNews();
  return <NabizFeed articles={articles} />;
}
