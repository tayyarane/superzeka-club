import type { Metadata } from "next";
import { DizinExplorer } from "@/components/DizinExplorer";

export const metadata: Metadata = {
  title: "Dizin — Türkçe Puanlı AI Modelleri ve Araçları",
  description:
    "Ücretsiz, Türkçe destekli, kod, görsel ve sohbet odaklı en iyi yapay zeka modellerini ara, filtrele ve favorilerine kaydet.",
};

export default function DizinPage() {
  return <DizinExplorer />;
}
