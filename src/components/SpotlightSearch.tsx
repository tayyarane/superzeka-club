"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Compass,
  Flame,
  Radio,
  Search,
  Wrench,
  X,
} from "lucide-react";
import { newsArticles } from "@/data/nabiz";
import { workshopGuides } from "@/data/atolye";
import { aiTools } from "@/data/dizin";
import { clubPrompts } from "@/data/kulup";

interface SpotlightSearchProps {
  open: boolean;
  onClose: () => void;
}

interface SearchRecord {
  id: string;
  group: "Nabız" | "Atölye" | "Dizin" | "Kulüp Prompt";
  title: string;
  subtitle: string;
  meta: string;
  href: string;
}

export function SpotlightSearch({ open, onClose }: SpotlightSearchProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const allRecords = useMemo<SearchRecord[]>(() => {
    const news: SearchRecord[] = newsArticles.map((n) => ({
      id: n.id,
      group: "Nabız",
      title: n.title,
      subtitle: n.subtitle,
      meta: `${n.category} • ${n.editionCode}`,
      href: `/nabiz/${n.slug}`,
    }));

    const workshops: SearchRecord[] = workshopGuides.map((w) => ({
      id: w.id,
      group: "Atölye",
      title: w.title,
      subtitle: w.subtitle,
      meta: `${w.track} • ${w.duration}`,
      href: `/atolye/${w.slug}`,
    }));

    const tools: SearchRecord[] = aiTools.map((t) => ({
      id: t.id,
      group: "Dizin",
      title: `${t.name} (${t.maker})`,
      subtitle: t.tagline,
      meta: `Türkçe ${t.turkishScore.toFixed(1)}/10 • ${t.pricing}`,
      href: "/dizin",
    }));

    const prompts: SearchRecord[] = clubPrompts.map((p) => ({
      id: p.id,
      group: "Kulüp Prompt",
      title: p.title,
      subtitle: p.description,
      meta: `${p.category} • ${p.saves} kayıt`,
      href: "/kulup",
    }));

    return [...news, ...workshops, ...tools, ...prompts];
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr-TR");
    if (!q) return allRecords.slice(0, 8);
    return allRecords
      .filter(
        (r) =>
          r.title.toLocaleLowerCase("tr-TR").includes(q) ||
          r.subtitle.toLocaleLowerCase("tr-TR").includes(q) ||
          r.group.toLocaleLowerCase("tr-TR").includes(q) ||
          r.meta.toLocaleLowerCase("tr-TR").includes(q)
      )
      .slice(0, 10);
  }, [allRecords, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          results.length ? (prev - 1 + results.length) % results.length : 0
        );
      } else if (e.key === "Enter" && results[activeIndex]) {
        e.preventDefault();
        router.push(results[activeIndex].href);
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, results, activeIndex, router, onClose]);

  const iconForGroup = (group: SearchRecord["group"]) => {
    switch (group) {
      case "Nabız":
        return <Radio className="h-3.5 w-3.5 text-[var(--accent)]" />;
      case "Atölye":
        return <Wrench className="h-3.5 w-3.5 text-[var(--accent)]" />;
      case "Dizin":
        return <Compass className="h-3.5 w-3.5 text-[var(--accent)]" />;
      case "Kulüp Prompt":
        return <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />;
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-md px-4 pt-[10vh]"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden border border-[var(--grid-line-strong)] bg-[var(--bg-surface)]/92 backdrop-blur-xl shadow-2xl"
          >
            {/* Arama Girişi */}
            <div className="flex items-center gap-3 border-b border-[var(--grid-line)] px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-[var(--accent)]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Haber, atölye, AI modeli veya Türkçe prompt ara..."
                className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  aria-label="Temizle"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <kbd className="hidden sm:inline-flex items-center border border-[var(--grid-line)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                ESC
              </kbd>
            </div>

            {/* Hızlı Filtre Önerileri */}
            {!query && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--grid-line)] bg-[var(--bg-canvas)]/70 px-4 py-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mr-1">
                  Hızlı:
                </span>
                {["4B Yerel", "Bütçe", "Claude", "Türkiye", "Sözleşme"].map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            )}

            {/* Sonuç Listesi */}
            <div className="max-h-[55vh] overflow-y-auto divide-y divide-[var(--grid-line)]">
              {results.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                    &ldquo;{query}&rdquo; için eşleşme bulunamadı
                  </p>
                  <p className="mt-1 font-mono text-xs text-[var(--text-muted)]">
                    Başka bir anahtar kelime (ör. yerel, bütçe, Claude, Türkiye) dene.
                  </p>
                </div>
              ) : (
                results.map((item, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={`${item.group}-${item.id}`}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        router.push(item.href);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        selected ? "bg-[var(--bg-hover)]" : "bg-transparent"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                          {iconForGroup(item.group)}
                          <span className="font-semibold text-[var(--text-secondary)]">
                            {item.group}
                          </span>
                          <span>•</span>
                          <span>{item.meta}</span>
                        </div>
                        <p className="mt-1 truncate font-display text-sm font-bold text-[var(--text-primary)]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                          {item.subtitle}
                        </p>
                      </div>

                      <ArrowRight
                        className={`h-4 w-4 shrink-0 transition-transform ${
                          selected
                            ? "translate-x-0.5 text-[var(--accent)]"
                            : "text-[var(--text-muted)] opacity-40"
                        }`}
                      />
                    </button>
                  );
                })
              )}
            </div>

            {/* Alt Kısayol Çubuğu */}
            <div className="flex items-center justify-between border-t border-[var(--grid-line)] bg-[var(--bg-canvas)]/90 px-4 py-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              <div className="flex items-center gap-3">
                <span>↑↓ Gezin</span>
                <span>↵ Aç</span>
                <span>ESC Kapat</span>
              </div>
              <span>SÜPERZEKA SPOTLIGHT • {results.length} SONUÇ</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
