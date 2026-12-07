import type { Metadata } from "next";
import { LivingHome } from "@/components/LivingHome";
import {
  getPublicEditorialRoster,
  getPublishedNews,
  getPublishedTools,
} from "@/lib/content-service";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  alternates: {
    canonical: siteUrl,
  },
};

export default async function HomePage() {
  const [articles, tools, roster] = await Promise.all([
    getPublishedNews({ allowMockFallback: false }),
    getPublishedTools(),
    getPublicEditorialRoster(),
  ]);

  return <LivingHome articles={articles} tools={tools} roster={roster} />;
}
