import type { Metadata } from "next";
import { KulupHub } from "@/components/KulupHub";
import { getPublishedClubEntries } from "@/lib/content-service";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Kulüp — Türk AI Kantini, Üretim Vitrini ve Türkçe Promptlar",
  description:
    "Bugün AI ile ne ürettim vitrini, tek tıkla kopyalanabilir Türkçe prompt kartları ve canlı topluluk paylaşım alanı.",
  alternates: {
    canonical: `${siteUrl}/kulup`,
  },
};

export default async function KulupPage() {
  const { prompts, showcase } = await getPublishedClubEntries();
  return <KulupHub initialPrompts={prompts} initialShowcase={showcase} />;
}
