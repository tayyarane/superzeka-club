"use client";

import Link from "next/link";
import type { LiveTickerItem } from "@/types/content";

interface LiveTickerProps {
  items?: LiveTickerItem[];
  todayLabel?: string;
}

export function LiveTicker({ items = [], todayLabel }: LiveTickerProps) {
  if (items.length === 0) {
    return null;
  }

  const repeated = [...items, ...items];

  return (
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

      {/* Sonsuz Akışlı Şerit (Hover'da durur) */}
      <div className="relative flex flex-1 overflow-hidden">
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
      </div>

      {/* Sağ Sabit Canlı Tarih Durumu */}
      {todayLabel && (
        <div className="hidden lg:flex h-full shrink-0 items-center border-l border-[var(--grid-line)] bg-[var(--bg-surface)] px-4 font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
          CANLI • {todayLabel}
        </div>
      )}
    </div>
  );
}
