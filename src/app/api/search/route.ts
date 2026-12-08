import { NextResponse } from "next/server";
import {
  getPublishedTools,
  getSearchablePublishedArticles,
} from "@/lib/content-service";
import { clubPrompts } from "@/data/kulup";

export const dynamic = "force-dynamic";

export interface LiveSearchRecord {
  id: string;
  group: "Nabız" | "Atölye" | "Dizin" | "Kulüp Prompt";
  title: string;
  slug: string;
  subtitle: string;
  searchText: string;
  meta: string;
  href: string;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim().toLocaleLowerCase("tr-TR");

    const [articles, tools] = await Promise.all([
      getSearchablePublishedArticles(),
      getPublishedTools(),
    ]);

    const records: LiveSearchRecord[] = [
      ...articles.map<LiveSearchRecord>((a) => ({
        id: a.id,
        group: a.section === "atolye" ? "Atölye" : "Nabız",
        title: a.title,
        slug: a.slug,
        subtitle: a.summary,
        // `title`, `summary`, `content` ve `slug` alanlarının tamamında arama
        searchText: `${a.title} ${a.summary} ${a.content} ${a.slug} ${a.category}`,
        meta: a.meta,
        href: a.href,
      })),
      ...tools.map<LiveSearchRecord>((t) => ({
        id: t.id,
        group: "Dizin",
        title: `${t.name} (${t.maker})`,
        slug: t.slug,
        subtitle: t.tagline,
        searchText: `${t.name} ${t.maker} ${t.tagline} ${t.description} ${t.slug} ${t.categories.join(" ")}`,
        meta: `${
          t.turkishScore !== null
            ? `Türkçe ${t.turkishScore.toFixed(1)}/10`
            : "Ön Değerlendirme"
        } • ${t.pricing}`,
        href: `/dizin/${t.slug}`,
      })),
      ...clubPrompts.map<LiveSearchRecord>((p) => ({
        id: p.id,
        group: "Kulüp Prompt",
        title: p.title,
        slug: p.id,
        subtitle: p.description,
        searchText: `${p.title} ${p.description} ${p.promptText} ${p.category}`,
        meta: `${p.category} • ${p.saves} kayıt`,
        href: "/kulup",
      })),
    ];

    const filtered = q
      ? records.filter(
          (r) =>
            r.title.toLocaleLowerCase("tr-TR").includes(q) ||
            r.subtitle.toLocaleLowerCase("tr-TR").includes(q) ||
            r.slug.toLocaleLowerCase("tr-TR").includes(q) ||
            r.searchText.toLocaleLowerCase("tr-TR").includes(q) ||
            r.group.toLocaleLowerCase("tr-TR").includes(q) ||
            r.meta.toLocaleLowerCase("tr-TR").includes(q)
        )
      : records;

    return NextResponse.json(
      { records: filtered },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    console.error("[/api/search GET] Arama indeksi hatası:", err);
    return NextResponse.json(
      { records: [], error: "Arama verisi yüklenemedi." },
      { status: 500 }
    );
  }
}
