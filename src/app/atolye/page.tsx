import type { Metadata } from "next";
import { AtolyeHub } from "@/components/AtolyeHub";
import { getPublishedWorkshops } from "@/lib/content-service";
import { buildSubpageMetadata } from "@/lib/seo-metadata";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildSubpageMetadata({
  path: "/atolye",
  title: "Atölye — Pratik Yapay Zeka ve Üretim Rehberleri",
  description:
    "Günlük hayatı kolaylaştıran yapay zeka taktikleri ve adım adım uygulamalı üretim rehberleri.",
});

export default async function AtolyePage() {
  const guides = await getPublishedWorkshops();
  return <AtolyeHub guides={guides} />;
}
