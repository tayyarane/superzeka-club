"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock, Radio } from "lucide-react";
import { newsArticles as fallbackNews } from "@/data/nabiz";
import { ALL_BEAT_KEYS, BEAT_DESCRIPTORS, type BeatKey, parseBeatKey } from "@/lib/editorial-desks";
import { NewsArticle } from "@/types/content";

type DeskFilterKey = "all" | BeatKey;

const DESK_FILTERS: Array<{ id: DeskFilterKey; label: string }> = [
  { id: "all", label: "Tümü" },
  ...ALL_BEAT_KEYS.map((key) => ({
    id: key,
    label: BEAT_DESCRIPTORS[key].deskLabel,
  })),
];

interface NabizFeedProps {
  articles?: NewsArticle[];
}

export function NabizFeed({ articles = fallbackNews }: NabizFeedProps) {
  const [selectedDesk, setSelectedDesk] = useState<DeskFilterKey>("all");

  const filtered =
    selectedDesk === "all"
      ? articles
      : articles.filter((article) => {
          const resolvedBeat =
            parseBeatKey(article.beat) ??
            parseBeatKey(article.deskLabel) ??
            parseBeatKey(article.category);
          return resolvedBeat === selectedDesk;
        });

  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Başlık + Kategori Çubuğu */}
      <header className="border-b border-[var(--grid-line)]">
        <div className="p-6 sm:p-10">
          <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Radio className="h-3.5 w-3.5" />
            <span>01 / NABIZ — KÜRESEL & YEREL AI AKIŞI</span>
          </div>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-[-0.04em] leading-[1.04] sm:text-5xl">
            Gürültüsüz Yapay Zeka Gündemi
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            Her dosya 100+ birincil kaynak havuzundan taranır, kaynağında doğrulanır; detay
            sayfasında{" "}
            <span className="font-semibold text-[var(--text-primary)]">Sade Anlatım</span> ve{" "}
            <span className="font-semibold text-[var(--text-primary)]">Derin Analiz</span> olarak
            iki katmanda sunulur.
          </p>
        </div>

        <div
          className="flex flex-wrap divide-x divide-[var(--grid-line)] border-t border-[var(--grid-line)]"
          role="tablist"
          aria-label="Haber masaları"
        >
          {DESK_FILTERS.map((desk) => {
            const active = selectedDesk === desk.id;
            return (
              <button
                key={desk.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDesk(desk.id)}
                className={`px-4 py-3 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                {desk.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Mimari Haber Izgarası */}
      <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] md:grid-cols-2 md:divide-y-0">
        {filtered.map((article, idx) => (
          <Link
            key={article.id}
            href={`/nabiz/${article.slug}`}
            className={`arch-cell group flex flex-col justify-between border-b border-[var(--grid-line)] ${
              idx % 2 === 1 ? "md:border-l border-[var(--grid-line)]" : ""
            }`}
          >
            <div>
              {/* Görsel */}
              <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-[var(--grid-line)] bg-[#070709]">
                <img
                  src={article.coverImage}
                  alt={article.title}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070709]/80 via-transparent to-transparent" />
                <div className="absolute left-4 top-4 border border-white/15 bg-[#070709]/75 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-200 backdrop-blur-sm">
                  {article.editionCode} • {article.deskLabel ?? article.category}
                </div>
                <div className="absolute bottom-3 left-4 font-mono text-[10px] text-zinc-300">
                  {article.agentMeta.compiledBy} • {article.agentMeta.sourceCount} kaynak
                </div>
              </div>

              {/* Metin */}
              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between font-mono text-[10.5px] text-[var(--text-muted)]">
                  <span>{article.publishedAt}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {article.readTimeMinutes} dk
                  </span>
                </div>

                <h2 className="mt-3 font-display text-2xl font-bold tracking-[-0.03em] leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                  {article.title}
                </h2>

                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {article.subtitle}
                </p>

                {article.agentMeta.xSummary && (
                  <div className="mt-4 border-l-2 border-[var(--accent)] bg-[var(--bg-subtle)]/65 px-3.5 py-2.5">
                    <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      &ldquo;{article.agentMeta.xSummary}&rdquo;
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--grid-line)] px-6 py-3.5 sm:px-8 font-mono text-[10.5px]">
              <span className="text-[var(--text-muted)]">[ SADE | DERİN ANALİZ ]</span>
              <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                <span>Oku</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
