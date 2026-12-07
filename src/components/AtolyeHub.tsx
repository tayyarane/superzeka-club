"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock, Coffee, Sparkles, Terminal, Wrench } from "lucide-react";
import { CorporateWorkshopCta } from "@/components/CorporateWorkshopCta";
import { workshopGuides as fallbackGuides } from "@/data/atolye";
import { WorkshopGuide, WorkshopTrack } from "@/types/content";

interface AtolyeHubProps {
  guides?: WorkshopGuide[];
}

export function AtolyeHub({ guides = fallbackGuides }: AtolyeHubProps) {
  const [activeTrack, setActiveTrack] = useState<"Tümü" | WorkshopTrack>("Tümü");

  const filtered =
    activeTrack === "Tümü"
      ? guides
      : guides.filter((g) => g.track === activeTrack);

  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Başlık + Sekme Barı */}
      <header className="border-b border-[var(--grid-line)]">
        <div className="p-6 sm:p-10">
          <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Wrench className="h-3.5 w-3.5" />
            <span>02 / ATÖLYE — PRATİK HAYAT & ÜRETİM MASASI</span>
          </div>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-[-0.04em] leading-[1.04] sm:text-5xl">
            Okumakla Kalma, Hemen Uygula.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            İster ev bütçesini 2 dakikada planla, ister hafta sonunda kendi mini uygulamanı
            yayına al. Tüm rehberler adım adım, hazır istemli ve çift modlu.
          </p>
        </div>

        <div
          className="flex flex-wrap divide-x divide-[var(--grid-line)] border-t border-[var(--grid-line)]"
          role="tablist"
          aria-label="Atölye kulvarları"
        >
          {(
            [
              { id: "Tümü", label: "Tüm Rehberler", icon: Sparkles },
              { id: "Günlük Hayat", label: "Günlük Hayat", icon: Coffee },
              { id: "Üretim Masası", label: "Üretim Masası", icon: Terminal },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTrack === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTrack(tab.id)}
                className={`inline-flex items-center gap-2 px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? "text-[var(--accent)]" : ""}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Mimari Rehber Izgarası */}
      <div className="grid grid-cols-1 md:grid-cols-2">
        {filtered.map((guide, idx) => (
          <Link
            key={guide.id}
            href={`/atolye/${guide.slug}`}
            className={`arch-cell group flex flex-col justify-between border-b border-[var(--grid-line)] ${
              idx % 2 === 1 ? "md:border-l border-[var(--grid-line)]" : ""
            }`}
          >
            <div>
              <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-[var(--grid-line)] bg-[#070709]">
                <img
                  src={guide.coverImage}
                  alt={guide.title}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070709]/80 via-transparent to-transparent" />
                <div className="absolute left-4 top-4 flex items-center gap-2 border border-white/15 bg-[#070709]/80 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-100 backdrop-blur-sm">
                  <span className="h-1.5 w-1.5 bg-[var(--accent)]" />
                  <span>{guide.deskLabel ?? guide.track}</span>
                </div>
                <div className="absolute bottom-3 left-4 font-mono text-[10px] text-zinc-300">
                  {guide.editionCode} • {guide.audienceBadge}
                </div>
              </div>

              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between font-mono text-[10.5px] text-[var(--text-muted)]">
                  <span>{guide.audienceBadge}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {guide.duration} • {guide.difficulty}
                  </span>
                </div>

                <h2 className="mt-3 font-display text-2xl font-bold tracking-[-0.03em] leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                  {guide.title}
                </h2>

                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {guide.subtitle}
                </p>

                {(guide.tags && guide.tags.length > 0 ? guide.tags : guide.toolsNeeded).length >
                  0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {(guide.tags && guide.tags.length > 0
                      ? guide.tags
                      : guide.toolsNeeded
                    ).map((tag) => (
                      <span
                        key={tag}
                        className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--grid-line)] px-6 py-3.5 sm:px-8 font-mono text-[10.5px]">
              <span className="text-[var(--text-muted)]">HAZIR İSTEM + AJAN KIVILCIMI</span>
              <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                <span>Rehberi Başlat</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </Link>
        ))}
      </div>

      {/* Kurumsal AI Atölyesi & Danışmanlık B2B Kancası */}
      <CorporateWorkshopCta />
    </div>
  );
}
