import type { Metadata } from "next";
import { AtolyeHub } from "@/components/AtolyeHub";
import { getPublishedWorkshops } from "@/lib/content-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Atölye — Pratik Hayat & Genç Üretici Rehberleri",
  description:
    "Günlük hayatı kolaylaştıran yapay zeka taktikleri ve sıfır kodla ürün çıkarmak isteyenler için adım adım üretim rehberleri.",
};

export default async function AtolyePage() {
  const guides = await getPublishedWorkshops();
  return <AtolyeHub guides={guides} />;
}
