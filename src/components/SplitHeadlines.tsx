"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Clock, Terminal } from "lucide-react";
import { newsArticles as fallbackNews } from "@/data/nabiz";
import { NewsArticle } from "@/types/content";

interface SplitHeadlinesProps {
  articles?: NewsArticle[];
  totalCount?: number;
}

export function SplitHeadlines({
  articles = fallbackNews,
  totalCount,
}: SplitHeadlinesProps) {
  const list = articles;
  const displayTotal = typeof totalCount === "number" ? totalCount : list.length;
  const visibleList = list.slice(0, 10);
  const [activeId, setActiveId] = useState<string>(visibleList[0]?.id ?? "");
  if (visibleList.length === 0) return null;
  const activeArticle =
    visibleList.find((a) => a.id === activeId) ?? visibleList[0];

  return (
    <section className="border-b border-[var(--grid-line)]">
      {/* Bölüm Başlık Bandı */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            02 / GÜNÜN MANŞETLERİ
          </span>
          <span className="hidden sm:inline font-mono text-[11px] text-[var(--text-muted)]">
            — Satırların üzerine gelerek canlı önizlemeyi değiştir
          </span>
        </div>
        <Link
          href="/nabiz"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
        >
          <span>Tüm Nabız Akışı ({displayTotal})</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Asimetrik Split Layout: Sol Sticky Görsel + Özet | Sağ İnce Çizgili Liste */}
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[var(--grid-line)]">
        {/* Sol: Sticky Büyük Kapak Görseli ve Özet */}
        <div className="border-b border-[var(--grid-line)] lg:col-span-5 lg:border-b-0">
          <div className="lg:sticky lg:top-[61px] flex flex-col">
            {/* Karanlık Minimalist Kapak Görseli */}
            <Link
              href={`/nabiz/${activeArticle.slug}`}
              className="group relative block aspect-[16/9] w-full overflow-hidden border-b border-[var(--grid-line)] bg-[#070709]"
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={activeArticle.id}
                  src={activeArticle.coverImage}
                  alt={activeArticle.title}
                  initial={{ opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                />
              </AnimatePresence>

              {/* Minimal Görsel Overlay Telemetrisi */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070709]/85 via-transparent to-[#070709]/30" />
              <div className="absolute left-4 top-4 flex items-center gap-2 border border-white/15 bg-[#070709]/75 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-200 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                <span>
                  {activeArticle.agentMeta.compiledBy} •{" "}
                  {activeArticle.agentMeta.sourceCount} kaynak
                </span>
              </div>
              <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between font-mono text-[10px] text-zinc-300/90">
                <span>{activeArticle.editionCode}</span>
                <span className="truncate ml-4">{activeArticle.coverCaption}</span>
              </div>
            </Link>

            {/* Aktif Haber Özet Paneli */}
            <div className="p-6 sm:p-7">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeArticle.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--accent)]">
                      {activeArticle.deskLabel ?? activeArticle.category}
                    </span>
                    <span>•</span>
                    <span>{activeArticle.publishedAt}</span>
                    <span>•</span>
                    <span>{activeArticle.readTimeMinutes} dk</span>
                  </div>

                  <h3 className="mt-3 font-display text-2xl font-bold tracking-[-0.03em] leading-[1.14] text-[var(--text-primary)]">
                    {activeArticle.title}
                  </h3>

                  <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {activeArticle.subtitle}
                  </p>

                  {/* Ajan Kısa Yorumu */}
                  {activeArticle.agentMeta.xSummary && (
                    <div className="mt-4 border-l-2 border-[var(--accent)] bg-[var(--bg-subtle)]/70 px-3.5 py-2.5">
                      <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                        @superzekaclub Özeti
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
                        &ldquo;{activeArticle.agentMeta.xSummary}&rdquo;
                      </p>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/nabiz/${activeArticle.slug}`}
                      className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors"
                    >
                      <span>Sade Anlatımı Oku</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href={`/nabiz/${activeArticle.slug}?mod=analiz`}
                      className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                    >
                      <Terminal className="h-3.5 w-3.5" />
                      <span>Derin Analiz</span>
                    </Link>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Sağ: İnce Çizgilerle Ayrılmış Etkileşimli Haber Dizini (En Güncel 10 Haber) */}
        <div className="flex flex-col justify-between lg:col-span-7">
          <div className="divide-y divide-[var(--grid-line)]">
            {visibleList.map((article, idx) => {
            const isActive = article.id === activeArticle.id;
            const indexNumber = String(idx + 1).padStart(2, "0");

            return (
              <Link
                key={article.id}
                href={`/nabiz/${article.slug}`}
                onMouseEnter={() => setActiveId(article.id)}
                onFocus={() => setActiveId(article.id)}
                className={`group relative flex flex-col justify-between gap-4 px-5 py-6 sm:px-8 sm:py-7 transition-colors ${
                  isActive ? "bg-[var(--bg-surface)]" : "hover:bg-[var(--bg-hover)]"
                }`}
              >
                {/* Sol Aktif Turuncu Mimari Çizgi */}
                {isActive && (
                  <motion.span
                    layoutId="activeHeadlineBar"
                    transition={{ type: "spring", stiffness: 500, damping: 38 }}
                    className="absolute bottom-0 left-0 top-0 w-[3px] bg-[var(--accent)]"
                  />
                )}

                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4 sm:gap-6">
                    <span
                      className={`mt-1 font-mono text-xs font-bold tracking-wider transition-colors ${
                        isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                      }`}
                    >
                      {indexNumber}
                    </span>

                    <div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                        <span
                          className={
                            isActive
                              ? "font-semibold text-[var(--accent)]"
                              : "text-[var(--text-secondary)]"
                          }
                        >
                          {article.deskLabel ?? article.category}
                        </span>
                        <span>•</span>
                        <span>{article.publishedTime}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {article.readTimeMinutes} dk
                        </span>
                        <span>•</span>
                        <span>{article.agentMeta.sourceCount} kaynak</span>
                      </div>

                      <h3 className="mt-2 font-display text-lg font-bold tracking-[-0.025em] leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors sm:text-xl">
                        {article.title}
                      </h3>

                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                        {article.subtitle}
                      </p>
                    </div>
                  </div>

                  <ArrowUpRight
                    className={`mt-1 h-5 w-5 shrink-0 transition-all duration-200 ${
                      isActive
                        ? "translate-x-0.5 -translate-y-0.5 text-[var(--accent)]"
                        : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                    }`}
                  />
                </div>

                {/* Etiketler */}
                <div className="flex flex-wrap items-center gap-1.5 pl-8 sm:pl-10">
                  {article.tags.map((tag) => (
                    <span
                      key={tag}
                      className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </Link>
            );
          })}
          </div>

          <Link
            href="/nabiz"
            className="flex items-center justify-between border-t border-[var(--grid-line)] bg-[var(--bg-surface)] px-5 py-4 sm:px-8 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)] hover:bg-[var(--text-primary)] hover:text-[var(--bg-canvas)] transition-colors"
          >
            <span>Tüm Nabız Akışını Gör ({displayTotal}) →</span>
            <ArrowRight className="h-4 w-4 text-[var(--accent)]" />
          </Link>
        </div>
      </div>
    </section>
  );
}
