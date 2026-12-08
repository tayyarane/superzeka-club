import type { Metadata } from "next";
import { KulupHub } from "@/components/KulupHub";
import { getPublishedClubEntries } from "@/lib/content-service";
import { buildSubpageMetadata } from "@/lib/seo-metadata";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildSubpageMetadata({
  path: "/kulup",
  title: "Kulüp — Türk AI Kantini, Üretim Vitrini ve Türkçe Promptlar",
  description:
    "Bugün AI ile ne ürettim vitrini, tek tıkla kopyalanabilir Türkçe prompt kartları ve canlı topluluk paylaşım alanı.",
});

export default async function KulupPage() {
  const { prompts, showcase } = await getPublishedClubEntries();
  return <KulupHub initialPrompts={prompts} initialShowcase={showcase} />;
}
