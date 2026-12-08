import type { Metadata } from "next";
import { NabizFeed } from "@/components/NabizFeed";
import { getPublishedNews } from "@/lib/content-service";
import { buildSubpageMetadata } from "@/lib/seo-metadata";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildSubpageMetadata({
  path: "/nabiz",
  title: "Nabız — Yapay Zeka Haberleri",
  description:
    "Modeller, girişimler, Türkiye ekosistemi ve donanım dünyasından 01 Sade Anlatım ve 02 Derin Analiz modlu global yapay zeka haberleri.",
});

export default async function NabizPage() {
  const articles = await getPublishedNews();
  return <NabizFeed articles={articles} />;
}
