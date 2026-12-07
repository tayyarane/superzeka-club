"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Compass,
  Cpu,
  Download,
  ExternalLink,
  Heart,
  Search,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { HardwareModelMatcher } from "@/components/HardwareModelMatcher";
import { aiTools as fallbackTools } from "@/data/dizin";
import { AiTool } from "@/types/content";

type QuickFilter =
  | "Tümü"
  | "Ücretsiz"
  | "Türkçe Desteği"
  | "Sohbet"
  | "Kod"
  | "Görsel"
  | "Ses & Video"
  | "Favorilerim";

const filterOptions: QuickFilter[] = [
  "Tümü",
  "Ücretsiz",
  "Türkçe Desteği",
  "Sohbet",
  "Kod",
  "Görsel",
  "Ses & Video",
];

interface DizinExplorerProps {
  tools?: AiTool[];
}

export function DizinExplorer({ tools = fallbackTools }: DizinExplorerProps) {
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<QuickFilter>("Tümü");
  const [favorites, setFavorites] = useState<string[]>(["tool-01", "tool-07"]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("superzeka-favorites");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setFavorites(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      try {
        window.localStorage.setItem("superzeka-favorites", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const filteredTools = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr-TR");
    return tools.filter((tool) => {
      if (activeFilter === "Ücretsiz" && tool.pricing !== "Ücretsiz") return false;
      if (activeFilter === "Türkçe Desteği" && tool.turkishScore < 9.2) return false;
      if (
        (activeFilter === "Görsel" ||
          activeFilter === "Kod" ||
          activeFilter === "Sohbet" ||
          activeFilter === "Ses & Video") &&
        !tool.categories.includes(activeFilter)
      ) {
        return false;
      }
      if (activeFilter === "Favorilerim" && !favorites.includes(tool.id)) {
        return false;
      }

      if (!q) return true;
      return (
        tool.name.toLocaleLowerCase("tr-TR").includes(q) ||
        tool.maker.toLocaleLowerCase("tr-TR").includes(q) ||
        tool.tagline.toLocaleLowerCase("tr-TR").includes(q) ||
        tool.description.toLocaleLowerCase("tr-TR").includes(q) ||
        tool.bestFor.toLocaleLowerCase("tr-TR").includes(q)
      );
    });
  }, [tools, query, activeFilter, favorites]);

  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Başlık */}
      <header className="border-b border-[var(--grid-line)]">
        <div className="p-6 sm:p-10">
          <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Compass className="h-3.5 w-3.5" />
            <span>03 / DİZİN — TÜRKÇE PUANLI MODEL & ARAÇ ENDEKSİ</span>
          </div>
          <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <h1 className="font-display text-4xl font-bold tracking-[-0.04em] leading-[1.04] sm:text-5xl">
                Türkçe Puanlı Yapay Zeka Dizini
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                Sponsorlu sıralama yok. Her model gerçek Türkçe testlerinden geçer; ücretsiz
                katmanı ve en güçlü kullanım alanıyla şeffafça indekslenir.
              </p>
            </div>
            <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
              {filteredTools.length} / {tools.length} ARAÇ
            </span>
          </div>
        </div>
      </header>

      {/* Dizin 2.0: Kompakt Açılır-Kapanır Donanım Eşleştirici */}
      <HardwareModelMatcher tools={tools} />

      {/* Arama + Kategori Filtre Şeridi (Doğrudan Ana Araç Kartlarının Üstünde — Sıfır Scroll) */}
      <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] border-b border-[var(--grid-line)] bg-[var(--bg-canvas)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <div className="relative flex items-center lg:col-span-4">
          <Search className="pointer-events-none absolute left-5 h-4 w-4 text-[var(--accent)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Model, üretici veya kullanım alanı ara..."
            className="w-full bg-transparent py-3.5 pl-12 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-4 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Aramayı temizle"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-stretch divide-x divide-[var(--grid-line)] lg:col-span-8">
          {filterOptions.map((filter) => {
            const active = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`px-3.5 py-3 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                {filter}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() =>
              setActiveFilter(activeFilter === "Favorilerim" ? "Tümü" : "Favorilerim")
            }
            className={`ml-auto inline-flex items-center gap-1.5 px-3.5 py-3 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              activeFilter === "Favorilerim"
                ? "bg-[var(--accent)] text-white"
                : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                activeFilter === "Favorilerim" ? "fill-current" : "text-[var(--accent)]"
              }`}
            />
            <span>Favorilerim ({favorites.length})</span>
          </button>
        </div>
      </div>

      {/* Araç Mimari Grid'i */}
      {filteredTools.length === 0 ? (
        <div className="p-16 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-[var(--accent)]" />
          <p className="mt-3 font-display text-lg font-bold">Aramana uygun araç bulunamadı</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Filtreleri temizleyip tüm araç endeksini görüntüleyebilirsin.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveFilter("Tümü");
            }}
            className="mt-5 rounded-[2px] bg-[var(--text-primary)] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
          >
            Filtreleri Sıfırla
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {filteredTools.map((tool, idx) => {
            const isFav = favorites.includes(tool.id);
            const scorePercent = Math.min(100, Math.round((tool.turkishScore / 10) * 100));

            return (
              <article
                key={tool.id}
                className={`arch-cell flex flex-col justify-between border-b border-[var(--grid-line)] p-6 sm:p-7 ${
                  idx % 3 !== 0 ? "lg:border-l border-[var(--grid-line)]" : ""
                } ${idx % 2 === 1 ? "md:max-lg:border-l border-[var(--grid-line)]" : ""}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                          tool.pricing === "Ücretsiz"
                            ? "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                        }`}
                      >
                        {tool.pricing}
                      </span>
                      {tool.isOpenWeights && (
                        <span className="border border-[var(--grid-line)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                          Açık Ağırlık
                        </span>
                      )}
                      {tool.parametersLabel && (
                        <span className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--text-primary)]">
                          {tool.parametersLabel}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleFavorite(tool.id)}
                      aria-label={isFav ? "Favorilerden çıkar" : "Favorilere ekle"}
                      className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer active:scale-95 ${
                        isFav
                          ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                          : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      }`}
                    >
                      <Heart className={`h-3 w-3 ${isFav ? "fill-current" : ""}`} />
                      <span>{isFav ? "Favori" : "Kaydet"}</span>
                    </button>
                  </div>

                  <div className="mt-5">
                    <p className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                      {tool.maker}
                    </p>
                    <h2 className="mt-1 font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
                      <Link
                        href={`/dizin/${tool.slug}`}
                        className="hover:text-[var(--accent)] transition-colors"
                      >
                        {tool.name}
                      </Link>
                    </h2>
                    <p className="mt-1 text-xs font-medium text-[var(--text-primary)]/90">
                      {tool.tagline}
                    </p>
                    <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {tool.description}
                    </p>
                  </div>

                  {/* Türkçe Puanı Göstergesi */}
                  <div className="mt-5 border border-[var(--grid-line)] bg-[var(--bg-surface)] p-3.5">
                    <div className="flex items-center justify-between font-mono text-[10.5px] uppercase">
                      <span className="text-[var(--text-muted)]">Türkçe Puanı</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {tool.turkishScore.toFixed(1)} / 10
                      </span>
                    </div>
                    <div className="mt-2 h-1 w-full bg-[var(--grid-line)]">
                      <div
                        className="h-full bg-[var(--accent)] transition-all duration-300"
                        style={{ width: `${scorePercent}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[11px] leading-snug text-[var(--text-secondary)]">
                      {tool.turkishNote}
                    </p>
                  </div>

                  {/* Yerel Kurulum & Terminal Komut Kutusu (Açık Ağırlıklı Modeller) */}
                  {(tool.ollamaCmd || tool.hfDownloadUrl || tool.minVramGb) && (
                    <div className="mt-4 border border-[var(--grid-line)] bg-[var(--bg-canvas)] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                          <Cpu className="h-3 w-3 text-[var(--accent)]" />
                          <span>
                            {tool.minVramGb ? `Min ${tool.minVramGb} GB VRAM` : "Yerel Kurulum"}
                            {tool.minRamGb ? ` • ${tool.minRamGb} GB RAM` : ""}
                          </span>
                        </span>
                        {tool.hfDownloadUrl && (
                          <a
                            href={tool.hfDownloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
                          >
                            <Download className="h-3 w-3" />
                            <span>HF İndir ↗</span>
                          </a>
                        )}
                      </div>

                      {tool.ollamaCmd && (
                        <div className="mt-2 flex items-center justify-between gap-2 border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                          <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-[var(--text-primary)]">
                            <Terminal className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                            <code className="truncate">{tool.ollamaCmd}</code>
                          </span>
                          <CopyButton
                            text={tool.ollamaCmd}
                            label="Kopyala"
                            copiedLabel="Kopyalandı"
                            size="sm"
                            className="shrink-0 !px-2 !py-1 !text-[10px]"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {tool.categories.map((cat) => (
                      <span
                        key={cat}
                        className="border border-[var(--grid-line)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]"
                      >
                        {cat}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--grid-line)] pt-4">
                  <span className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                    {tool.pricingDetail}
                  </span>
                  <div className="flex shrink-0 items-center gap-3">
                    <Link
                      href={`/dizin/${tool.slug}`}
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)] hover:underline"
                    >
                      <span>İncele</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                    <a
                      href={tool.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                    >
                      <span>Aç</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
