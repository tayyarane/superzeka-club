import { LivingHome } from "@/components/LivingHome";
import { getPublishedNews, getPublishedTools } from "@/lib/content-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [articles, tools] = await Promise.all([
    getPublishedNews(),
    getPublishedTools(),
  ]);

  return <LivingHome articles={articles} tools={tools} />;
}
