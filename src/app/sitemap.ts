import type { MetadataRoute } from "next";
import {
  getPublishedSitemapEntries,
  getPublishedToolSitemapEntries,
} from "@/lib/content-service";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/nabiz`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/atolye`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/dizin`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/kulup`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/hakkimizda`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${siteUrl}/kunye`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${siteUrl}/gizlilik-politikasi`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${siteUrl}/kullanim-kosullari`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${siteUrl}/iletisim`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  const [publishedEntries, toolEntries] = await Promise.all([
    getPublishedSitemapEntries(),
    getPublishedToolSitemapEntries(),
  ]);

  const articleRoutes: MetadataRoute.Sitemap = publishedEntries.map((entry) => ({
    url: `${siteUrl}/${entry.section}/${entry.slug}`,
    lastModified: entry.lastModified,
    changeFrequency: entry.isPinned ? "weekly" : "daily",
    priority: entry.isPinned ? 0.95 : entry.section === "nabiz" ? 0.85 : 0.75,
  }));

  const toolRoutes: MetadataRoute.Sitemap = toolEntries.map((tool) => ({
    url: `${siteUrl}/dizin/${tool.slug}`,
    lastModified: tool.lastModified,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...articleRoutes, ...toolRoutes];
}
