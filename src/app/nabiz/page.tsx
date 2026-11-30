import type { Metadata } from "next";
import { NabizFeed } from "@/components/NabizFeed";
import { getPublishedNews } from "@/lib/content-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nabız — Yapay Zeka Haberleri",
  description:
    "Modeller, girişimler, Türkiye ekosistemi ve donanım dünyasından Sade Anlatım ve Derin Teknik modlu global yapay zeka haberleri.",
};

export default async function NabizPage() {
  const articles = await getPublishedNews();
  return <NabizFeed articles={articles} />;
}
