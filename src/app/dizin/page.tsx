import type { Metadata } from "next";
import { DizinExplorer } from "@/components/DizinExplorer";
import { getPublishedTools } from "@/lib/content-service";
import { buildSubpageMetadata } from "@/lib/seo-metadata";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildSubpageMetadata({
  path: "/dizin",
  title: "Dizin — Türkçe Puanlı AI Modelleri ve Araçları",
  description:
    "Ücretsiz, yerel/açık ağırlıklı ve Türkçe destekli en iyi yapay zeka modellerini donanımına göre test et, filtrele ve karşılaştır.",
});

export default async function DizinPage() {
  const tools = await getPublishedTools();
  return <DizinExplorer tools={tools} />;
}
