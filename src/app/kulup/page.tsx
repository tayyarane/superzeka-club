import type { Metadata } from "next";
import { KulupHub } from "@/components/KulupHub";

export const metadata: Metadata = {
  title: "Kulüp — Üretim Vitrini ve Türkçe Promptlar",
  description:
    "Bugün AI ile ne ürettim vitrini, tek tıkla kopyalanabilir Türkçe prompt kartları ve canlı önizlemeli paylaşım alanı.",
};

export default function KulupPage() {
  return <KulupHub />;
}
