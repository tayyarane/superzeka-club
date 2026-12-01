import { NextResponse } from "next/server";
import {
  getPublishedNews,
  getPublishedTools,
  getPublishedWorkshops,
} from "@/lib/content-service";
import { clubPrompts } from "@/data/kulup";

export const dynamic = "force-dynamic";

export interface LiveSearchRecord {
  id: string;
  group: "Nabız" | "Atölye" | "Dizin" | "Kulüp Prompt";
  title: string;
  subtitle: string;
  meta: string;
  href: string;
}

export async function GET() {
  try {
    const [articles, workshops, tools] = await Promise.all([
      getPublishedNews(),
      getPublishedWorkshops(),
      getPublishedTools(),
    ]);

    const records: LiveSearchRecord[] = [
      ...articles.map<LiveSearchRecord>((n) => ({
        id: n.id,
        group: "Nabız",
        title: n.title,
        subtitle: n.subtitle,
        meta: `${n.category} • ${n.editionCode}`,
        href: `/nabiz/${n.slug}`,
      })),
      ...workshops.map<LiveSearchRecord>((w) => ({
        id: w.id,
        group: "Atölye",
        title: w.title,
        subtitle: w.subtitle,
        meta: `${w.track} • ${w.duration}`,
        href: `/atolye/${w.slug}`,
      })),
      ...tools.map<LiveSearchRecord>((t) => ({
        id: t.id,
        group: "Dizin",
        title: `${t.name} (${t.maker})`,
        subtitle: t.tagline,
        meta: `Türkçe ${t.turkishScore.toFixed(1)}/10 • ${t.pricing}`,
        href: "/dizin",
      })),
      ...clubPrompts.map<LiveSearchRecord>((p) => ({
        id: p.id,
        group: "Kulüp Prompt",
        title: p.title,
        subtitle: p.description,
        meta: `${p.category} • ${p.saves} kayıt`,
        href: "/kulup",
      })),
    ];

    return NextResponse.json(
      { records },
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
