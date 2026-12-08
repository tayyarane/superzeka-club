"use client";

import { useState } from "react";
import Link from "next/link";
import { NewsroomPulseDrawer } from "@/components/NewsroomPulseDrawer";
import type { LiveTickerItem } from "@/types/content";

interface LiveTickerProps {
  items?: LiveTickerItem[];
  todayLabel?: string;
}

export function LiveTicker({ items = [], todayLabel }: LiveTickerProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (items.length === 0) {
    return null;
  }

  const repeated = [...items, ...items];

  return (
    <>
      <div
        className="marquee-wrapper relative z-40 flex h-9 w-full items-center overflow-hidden border-b border-[var(--grid-line)] bg-[var(--bg-canvas)] text-[11px]"
        aria-label="Canlı Küresel Yapay Zeka Nabız Şeridi"
      >
        {/* Sol Sabit Sistem Etiketi */}
        <div className="relative z-10 flex h-full shrink-0 items-center gap-2 border-r border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 sm:px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
          <span className="relative flex h-2 w-2 items-center justify-center live-dot">
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent)]" />
          </span>
          <span className="hidden sm:inline">CANLI NABIZ</span>
          <span className="sm:hidden">CANLI</span>
        </div>

        {/* Sonsuz Akışlı Şerit (Hover'da durur; sağ rozet önünde yumuşak geçiş) */}
        <div className="relative flex min-w-0 flex-1 items-center overflow-hidden pr-3">
          <div className="marquee-track items-center">
            {repeated.map((item, index) => (
              <Link
                key={`${item.id}-${index}`}
                href={item.href}
                className="group inline-flex items-center gap-2.5 whitespace-nowrap px-5 py-1.5 font-mono text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <span className="text-[var(--accent)] font-semibold">•</span>
                <span className="font-sans text-[12px] font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                  {item.headline}
                </span>
                <span className="text-[var(--text-muted)]">•</span>
                <span className="text-[var(--text-muted)]">{item.time}</span>
                <span className="text-[var(--text-muted)]">•</span>
                <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {item.source}
                </span>
              </Link>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[var(--bg-canvas)] to-transparent"
          />
        </div>

        {/* Sağ Sabit Cam Duvar Tetikleyicisi (● 12 AJAN AKTİF) */}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          title="Cam Duvar — 12 Otonom Ajanın Canlı Yayın Mutfağını İzle"
          className="relative z-10 flex h-full shrink-0 items-center gap-2 border-l border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 sm:px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)] hover:bg-[var(--text-primary)] hover:text-[var(--bg-canvas)] transition-colors cursor-pointer"
        >
          <span className="relative flex h-2 w-2 items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="hidden sm:inline">12 AJAN AKTİF</span>
          <span className="sm:hidden">12 AJAN</span>
        </button>

        {/* Sağ Sabit Canlı Tarih Durumu */}
        {todayLabel && (
          <div className="hidden xl:flex h-full shrink-0 items-center border-l border-[var(--grid-line)] bg-[var(--bg-surface)] px-4 font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
            {todayLabel}
          </div>
        )}
      </div>

      <NewsroomPulseDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
}
