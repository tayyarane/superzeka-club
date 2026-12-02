import { LivingHome } from "@/components/LivingHome";
import {
  getPublicEditorialRoster,
  getPublishedNews,
  getPublishedTools,
} from "@/lib/content-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [articles, tools, roster] = await Promise.all([
    getPublishedNews({ allowMockFallback: false }),
    getPublishedTools(),
    getPublicEditorialRoster(),
  ]);

  return <LivingHome articles={articles} tools={tools} roster={roster} />;
}
