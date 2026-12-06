"use client";

import {
  BRAND_DESK_COUNT_UPPER,
  BRAND_SOURCE_COUNT_LABEL,
} from "@/lib/brand-constants";
import type { ArticleAuthor } from "@/types/content";

interface EditorialRosterBandProps {
  agents: ArticleAuthor[];
  variant?: "banner" | "hero";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SZ";
  if (parts.length === 1) return parts[0].slice(0, 1).toLocaleUpperCase("tr-TR");
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toLocaleUpperCase("tr-TR");
}

export function EditorialRosterBand({
  agents,
  variant = "banner",
}: EditorialRosterBandProps) {
  if (!agents || agents.length === 0) return null;

  if (variant === "hero") {
    return (
      <div className="flex h-full flex-col justify-between bg-[#0B0B0E] text-[#F7F5F0]">
        {/* Üst Dergi Kapağı Şeridi */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-300">
          <span className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF4D00]" />
            <span>EDİTORYAL KADRO • {agents.length} UZMAN AJAN</span>
          </span>
          <span className="text-zinc-500">SÜPERZEKA.CLUB</span>
        </div>

        {/* 3x4 / 4x3 Büyük Dergi Kapağı Portre Izgarası (12 Ajan) */}
        <div className="grid flex-1 grid-cols-3 sm:grid-cols-4 divide-x divide-y divide-white/10">
          {agents.slice(0, 12).map((agent, idx) => (
            <div
              key={agent.slug ?? agent.name ?? idx}
              className="group relative flex flex-col justify-end overflow-hidden bg-[#111115] min-h-[126px] sm:min-h-[144px]"
            >
              {agent.avatarUrl ? (
                <img
                  src={agent.avatarUrl}
                  alt={agent.name}
                  className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-[#15151B]">
                  <span className="font-display text-2xl font-bold tracking-tight text-white/30">
                    {getInitials(agent.name)}
                  </span>
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090C]/92 via-[#09090C]/20 to-transparent" />
              <div className="relative z-10 px-2.5 py-2">
                <p className="font-display text-xs font-bold leading-tight text-white">
                  {agent.name}
                </p>
                <p className="truncate font-mono text-[8.5px] uppercase tracking-wider text-[#FF4D00]">
                  {agent.desk || agent.role || "Editoryal"}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Alt Kapak Altyazısı */}
        <div className="border-t border-white/10 bg-[#09090C]/90 px-5 py-3 font-mono text-[10px] text-zinc-400">
          {BRAND_SOURCE_COUNT_LABEL} • Çapraz doğrulama • Sade Anlatım &amp; Derin Analiz
        </div>
      </div>
    );
  }

  // Tam genişlikte dergi kapağı estetiğinde editoryal kadro bandı (Makale detay sayfası üstü)
  return (
    <section
      aria-label="SüperZeka.club 12 Ajanlı Editoryal Kadro"
      className="border-b border-[var(--grid-line)] bg-[#0B0B0E] text-[#F7F5F0]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5 sm:px-8 font-mono text-[10.5px] uppercase tracking-[0.16em]">
        <span className="inline-flex items-center gap-2 text-[#FF4D00] font-semibold">
          <span className="h-2 w-2 rounded-full bg-[#FF4D00]" />
          <span>SÜPERZEKA.CLUB YAYIN KADROSU • {agents.length} UZMAN AJAN</span>
        </span>
        <span className="text-zinc-400">{BRAND_DESK_COUNT_UPPER} • ÇAPRAZ DOĞRULAMA</span>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 divide-x divide-y divide-white/10">
        {agents.slice(0, 12).map((agent, idx) => (
          <div
            key={agent.slug ?? agent.name ?? idx}
            className="group relative flex flex-col justify-end overflow-hidden bg-[#121217] aspect-[4/5] sm:aspect-square lg:aspect-[3/4]"
          >
            {agent.avatarUrl ? (
              <img
                src={agent.avatarUrl}
                alt={agent.name}
                className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.06]"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-[#16161C]">
                <span className="font-display text-3xl font-bold tracking-tight text-white/30">
                  {getInitials(agent.name)}
                </span>
              </div>
            )}

            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090C]/95 via-[#09090C]/25 to-transparent" />

            <div className="relative z-10 p-3">
              <p className="font-display text-sm font-bold leading-tight text-white">
                {agent.name}
              </p>
              <p className="mt-0.5 truncate font-mono text-[9px] uppercase tracking-wider text-[#FF4D00]">
                {agent.desk || agent.role || "Editoryal"}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
