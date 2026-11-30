import type { Metadata } from "next";
import { AtolyeHub } from "@/components/AtolyeHub";

export const metadata: Metadata = {
  title: "Atölye — Pratik Hayat & Genç Üretici Rehberleri",
  description:
    "Günlük hayatı kolaylaştıran yapay zeka taktikleri ve sıfır kodla ürün çıkarmak isteyenler için adım adım üretim rehberleri.",
};

export default function AtolyePage() {
  return <AtolyeHub />;
}
