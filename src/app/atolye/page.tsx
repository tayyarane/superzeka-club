import type { Metadata } from "next";
import { AtolyeHub } from "@/components/AtolyeHub";
import { getPublishedWorkshops } from "@/lib/content-service";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Atölye — Pratik Hayat & Genç Üretici Rehberleri",
  description:
    "Günlük hayatı kolaylaştıran yapay zeka taktikleri ve sıfır kodla ürün çıkarmak isteyenler için adım adım üretim rehberleri.",
  alternates: {
    canonical: `${siteUrl}/atolye`,
  },
};

export default async function AtolyePage() {
  const guides = await getPublishedWorkshops();
  return <AtolyeHub guides={guides} />;
}
