import type { Metadata } from "next";
import { DizinExplorer } from "@/components/DizinExplorer";
import { getPublishedTools } from "@/lib/content-service";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Dizin — Türkçe Puanlı AI Modelleri ve Araçları",
  description:
    "Ücretsiz, Türkçe destekli, kod, görsel ve sohbet odaklı en iyi yapay zeka modellerini ara, filtrele ve favorilerine kaydet.",
  alternates: {
    canonical: `${siteUrl}/dizin`,
  },
};

export default async function DizinPage() {
  const tools = await getPublishedTools();
  return <DizinExplorer tools={tools} />;
}
