"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ShieldCheck } from "lucide-react";

interface TurkishMethodologyBoxProps {
  defaultOpen?: boolean;
  compact?: boolean;
}

const AXES = [
  {
    weight: "%40",
    title: "Doğal Üslup & Deyim",
    detail: "Çeviri kokusu, akıcı Türkçe cümle kurgusu, deyim ve kültürel nüans hâkimiyeti.",
  },
  {
    weight: "%35",
    title: "Teknik / Kod Açıklama",
    detail: "Türkçe teknik terim tutarlılığı, kod/mimari izahında netlik ve sıfır halüsinasyon.",
  },
  {
    weight: "%25",
    title: "Türkçe Talimat Takibi",
    detail: "Çok adımlı Türkçe promptlara, biçim kısıtlarına ve uzun bağlama sadakat.",
  },
] as const;

export function TurkishMethodologyBox({
  defaultOpen = false,
  compact = false,
}: TurkishMethodologyBoxProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      aria-label="Türkçe Test Metodolojisi"
      className="border-b border-[var(--grid-line)] bg-[var(--bg-canvas)]"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-surface)] cursor-pointer ${
          compact ? "px-6 py-3 sm:px-10" : "px-6 py-3.5 sm:px-10"
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>TÜRKÇE TEST METODOLOJİSİ</span>
          </span>
          <span className="hidden sm:inline text-[var(--text-muted)]">•</span>
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            Doğal Üslup %40 • Teknik/Kod %35 • Talimat Takibi %25
          </span>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <span>{open ? "Gizle" : "Detay"}</span>
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-5 sm:px-10 animate-content-fade">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {AXES.map((axis) => (
              <div
                key={axis.title}
                className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                    {axis.title}
                  </span>
                  <span className="border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[var(--accent)]">
                    {axis.weight}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {axis.detail}
                </p>
              </div>
            ))}
          </div>

          <p className="mt-3.5 font-mono text-[10.5px] leading-relaxed text-[var(--text-muted)]">
            ŞEFFAFLIK İLKESİ: Sponsorlu puanlama yapılmaz. Yeni keşfedilen ve henüz editoryal
            Türkçe test setimizden geçmeyen modeller sabit puan almaz;{" "}
            <strong className="text-[var(--text-primary)]">Ön Değerlendirme</strong> rozetiyle
            yayınlanır.
          </p>
        </div>
      )}
    </section>
  );
}
