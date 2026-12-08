"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Clock,
  Compass,
  Pin,
  Radio,
  Terminal,
} from "lucide-react";
import { AiTool, ArticleAuthor, NewsArticle, ReadingMode } from "@/types/content";
import {
  BRAND_SOURCE_COUNT_LABEL,
  BRAND_SOURCE_COUNT_UPPER,
} from "@/lib/brand-constants";
import { SplitHeadlines } from "@/components/SplitHeadlines";
import { EditorialRosterBand } from "@/components/EditorialRosterBand";
import { WeeklyZReportBox } from "@/components/WeeklyZReportBox";

const LAUNCH_MANIFESTO_SLUG =
  "yayin-hayatina-basladik-gurultusuz-yapay-zeka-gazeteciligi";

const READING_MODES: { id: ReadingMode; label: string; code: string }[] = [
  { id: "simple", label: "Sade Anlatım", code: "01" },
  { id: "technical", label: "Derin Analiz", code: "02" },
];

interface LivingHomeProps {
  articles: NewsArticle[];
  tools: AiTool[];
  roster: ArticleAuthor[];
}

function getArticlePreviewByMode(article: NewsArticle, mode: ReadingMode): string {
  if (mode === "technical") {
    return (
      article.technical.executiveSummary ||
      article.technical.builderVerdict ||
      article.subtitle
    );
  }
  return article.subtitle || article.simple.tldr;
}

function buildArticleHref(slug: string, mode: ReadingMode): string {
  return mode === "technical" ? `/nabiz/${slug}?mod=analiz` : `/nabiz/${slug}`;
}

export function LivingHome({
  articles,
  tools,
  roster,
}: LivingHomeProps) {
  const [mode, setMode] = useState<ReadingMode>("simple");

  // Sabit (is_pinned) haber varsa baş manşet o; yoksa en güncel canlı haber
  const heroArticle =
    articles.find((a) => a.isPinned) ?? articles[0] ?? null;

  const remainingArticles = heroArticle
    ? articles.filter((a) => a.id !== heroArticle.id)
    : [];

  const secondaryArticles = remainingArticles.slice(0, 3);

  // Üst Hero + 01–03 kartlarında gösterilen slug'ları hemen altındaki 02 / GÜNÜN MANŞETLERİ ilk görünümünden çıkar
  const topFeaturedSlugs = new Set(
    [heroArticle?.slug, ...secondaryArticles.map((a) => a.slug)].filter(
      (s): s is string => Boolean(s)
    )
  );
  const headlineArticles = articles.filter((a) => !topFeaturedSlugs.has(a.slug));

  const pulseArticles = articles
    .filter((a) => Boolean(a.agentMeta.xSummary?.trim()))
    .slice(0, 4);

  // Sol sütun (03 / Dizin Endeksi: 5 araç) ve sağ sütun (04 / Sosyal Nabız: 3-4 kart) görsel yüksekliğini dengele
  const featuredTools = [
    ...tools.filter((t) => t.featuredOnHome),
    ...tools.filter((t) => !t.featuredOnHome),
  ].slice(0, 5);

  const isHeroManifesto = Boolean(
    heroArticle &&
      (heroArticle.slug === LAUNCH_MANIFESTO_SLUG ||
        (heroArticle.isPinned && heroArticle.editionCode === "MANİFESTO"))
  );

  // Sağ Editoryal Görsel İçin Pürüzsüz Hover Paralaks
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 160, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 160, damping: 24 });
  const imgX = useTransform(smoothX, [-0.5, 0.5], ["-1.8%", "1.8%"]);
  const imgY = useTransform(smoothY, [-0.5, 0.5], ["-1.8%", "1.8%"]);

  const handleVisualMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(x);
    mouseY.set(y);
  };

  const handleVisualLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* ===================================================================== */}
      {/* 01 / HERO — CANLI OKUMA DÖNÜŞTÜRÜCÜ (01 SADE ANLATIM | 02 DERİN ANALİZ) */}
      {/* ===================================================================== */}
      <section className="border-b border-[var(--grid-line)]">
        {/* Üst Kontrol Bandı: Canlı Yayın Bilgisi + 2'li Okuma Seviyesi Anahtarı */}
        <div className="flex flex-col gap-3 border-b border-[var(--grid-line)] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
            <span className="h-2 w-2 bg-[var(--accent)]" />
            <span className="font-semibold text-[var(--text-primary)]">
              SÜPERZEKA.CLUB • CANLI EDİTORYAL AKIŞ
            </span>
            <span className="hidden md:inline">•</span>
            <span className="hidden md:inline">{BRAND_SOURCE_COUNT_UPPER}</span>
          </div>

          {/* 2'li Etkileşimli Anahtar: [ 01 Sade Anlatım | 02 Derin Analiz ] */}
          <div
            role="tablist"
            aria-label="Okuma derinliği seçici"
            className="inline-grid grid-cols-2 border border-[var(--grid-line)] bg-[var(--bg-surface)] p-1"
          >
            {READING_MODES.map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMode(item.id)}
                  className={`relative px-3.5 py-1.5 sm:px-4 font-mono text-[11px] font-semibold tracking-tight transition-colors cursor-pointer ${
                    active
                      ? "text-[var(--bg-canvas)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="heroReadingModePill"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      className="absolute inset-0 bg-[var(--text-primary)]"
                    />
                  )}
                  <span className="relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <span
                      className={`text-[9.5px] ${
                        active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                      }`}
                    >
                      {item.code}
                    </span>
                    <span>{item.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Asimetrik Baş Manşet Gövdesi */}
        {heroArticle ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[var(--grid-line)]">
            {/* Sol 7 Sütun: Canlı Baş Manşet */}
            <div className="flex flex-col justify-between lg:col-span-7">
              <div className="p-6 sm:p-10 lg:p-12">
                <div className="flex flex-wrap items-center gap-2">
                  {heroArticle.isPinned && (
                    <span className="inline-flex items-center gap-1.5 border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                      <Pin className="h-3 w-3" />
                      <span>SABİT MANŞET</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-2 border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    <span className="h-1.5 w-1.5 bg-[var(--accent)]" />
                    <span>
                      {heroArticle.categoryLabel ??
                        `Nabız • ${heroArticle.deskLabel ?? heroArticle.category}`}
                    </span>
                  </span>
                </div>

                <Link href={buildArticleHref(heroArticle.slug, mode)} className="group block">
                  <h1 className="mt-6 font-display text-3xl font-bold tracking-[-0.045em] leading-[1.04] text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors sm:text-5xl lg:text-[52px]">
                    {heroArticle.title}
                  </h1>
                </Link>

                <AnimatePresence mode="wait">
                  <motion.p
                    key={`${heroArticle.id}-${mode}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="mt-5 max-w-2xl text-base leading-[1.72] text-[var(--text-secondary)] sm:text-[17px]"
                  >
                    {getArticlePreviewByMode(heroArticle, mode)}
                  </motion.p>
                </AnimatePresence>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link
                    href={buildArticleHref(heroArticle.slug, mode)}
                    className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors"
                  >
                    {mode === "simple" ? (
                      <BookOpen className="h-3.5 w-3.5" />
                    ) : (
                      <Terminal className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {mode === "simple" ? "Sade Anlatımı Oku" : "Derin Analizi Oku"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  <Link
                    href={buildArticleHref(
                      heroArticle.slug,
                      mode === "simple" ? "technical" : "simple"
                    )}
                    className="inline-flex items-center gap-2 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--text-primary)] transition-colors"
                  >
                    <span>
                      {mode === "simple" ? "Derin Analize Geç" : "Sade Anlatıma Geç"}
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-[var(--accent)]" />
                  </Link>
                </div>
              </div>

              {/* Alt Canlı Telemetri Şeridi */}
              <div className="grid grid-cols-3 divide-x divide-[var(--grid-line)] border-t border-[var(--grid-line)] bg-[var(--bg-surface)]/70">
                <div className="px-4 py-4 sm:px-6">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    MASA / YAZAR
                  </p>
                  <p className="mt-1 truncate font-mono text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                    {heroArticle.author?.name ?? heroArticle.agentMeta.compiledBy}
                  </p>
                </div>
                <div className="px-4 py-4 sm:px-6">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    YAYIN & SÜRE
                  </p>
                  <p className="mt-1 truncate font-mono text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                    {heroArticle.publishedAt} • {heroArticle.readTimeMinutes} dk
                  </p>
                </div>
                <div className="px-4 py-4 sm:px-6">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    AKTİF KATMAN
                  </p>
                  <p className="mt-1 font-mono text-xs font-semibold text-[var(--accent)] sm:text-sm">
                    {mode === "simple" ? "01 Sade Anlatım" : "02 Derin Analiz"}
                  </p>
                </div>
              </div>
            </div>

            {/* Sağ 5 Sütun: Lansman Manifestosuysa 12 Ajanlı Kadro Bandı, Değilse Kapak Görseli */}
            {isHeroManifesto ? (
              <div className="border-t border-[var(--grid-line)] lg:col-span-5 lg:border-t-0">
                <EditorialRosterBand agents={roster} variant="hero" />
              </div>
            ) : (
              <div
                onMouseMove={handleVisualMove}
                onMouseLeave={handleVisualLeave}
                className="group flex flex-col justify-between overflow-hidden border-t border-[var(--grid-line)] bg-[#070709] lg:col-span-5 lg:border-t-0"
              >
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-300">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF4D00]" />
                    {heroArticle.editionCode}
                  </span>
                  <span className="text-zinc-400">
                    {heroArticle.agentMeta.sourceCount} KAYNAK DOĞRULANDI
                  </span>
                </div>

                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#070709]">
                  <motion.div
                    style={{ x: imgX, y: imgY }}
                    className="h-full w-full"
                  >
                    <img
                      src={heroArticle.coverImage}
                      alt={heroArticle.title}
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                    />
                  </motion.div>
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070709]/55 via-transparent to-[#070709]/15" />
                </div>

                <div className="border-t border-white/10 bg-[#070709] px-5 py-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FF4D00]">
                    {heroArticle.deskLabel ?? heroArticle.category}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-200">
                    {heroArticle.coverCaption}
                  </p>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="px-6 py-20 text-center">
            <Radio className="mx-auto h-6 w-6 text-[var(--accent)]" />
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight">
              Canlı Haber Akışı Hazırlanıyor
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[var(--text-secondary)]">
              {BRAND_SOURCE_COUNT_LABEL} taranıp doğrulandıktan sonra ilk canlı dosyalar burada
              otomatik olarak yayınlanır.
            </p>
          </div>
        )}

        {/* Hero Altı: Supabase'den Gelen Son 3 Gerçek Dosya (Sıfır Mockup) */}
        {secondaryArticles.length > 0 && (
          <div className="border-t border-[var(--grid-line)]">
            <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] md:grid-cols-3 md:divide-x md:divide-y-0">
              {secondaryArticles.map((article, idx) => (
                <Link
                  key={article.id}
                  href={buildArticleHref(article.slug, mode)}
                  className="arch-cell group flex h-full flex-col justify-between p-6 sm:p-8"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                        {article.deskLabel ?? article.category}
                      </span>
                      <span className="font-display text-2xl font-bold tracking-tighter text-[var(--grid-line-strong)] group-hover:text-[var(--accent)] transition-colors">
                        0{idx + 1}
                      </span>
                    </div>

                    <h2 className="mt-4 font-display text-xl font-bold tracking-[-0.025em] leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                      {article.title}
                    </h2>

                    <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {getArticlePreviewByMode(article, mode)}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-[var(--grid-line)] pt-4">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-[var(--text-muted)]">
                      <Clock className="h-3 w-3" />
                      <span>
                        {article.publishedAt} • {article.readTimeMinutes} dk
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                      <span>{mode === "simple" ? "Oku" : "Analiz"}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* 02 / GÜNÜN MANŞETLERİ — CANLI SUPABASE HABERLERİ                      */}
      {/* ===================================================================== */}
      {headlineArticles.length > 0 && (
        <SplitHeadlines
          articles={headlineArticles}
          totalCount={articles.length}
        />
      )}

      {/* ===================================================================== */}
      {/* 03 / DİZİN ENDEKSİ & CANLI X ÖZETLERİ                                 */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 divide-y divide-[var(--grid-line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Sol 5 Sütun: Türkçe Puanlı Öne Çıkan Modeller */}
        <div className="flex flex-col justify-between lg:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b border-[var(--grid-line)] px-5 py-4 sm:px-7">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                <Compass className="h-3.5 w-3.5" />
                03 / DİZİN ENDEKSİ
              </span>
              <Link
                href="/dizin"
                className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
              >
                Tümü ({tools.length}) →
              </Link>
            </div>

            <div className="divide-y divide-[var(--grid-line)]">
              {featuredTools.map((tool, idx) => (
                <Link
                  key={tool.id}
                  href={`/dizin/${tool.slug}`}
                  className="arch-cell group flex items-center justify-between gap-4 px-5 py-4.5 sm:px-7"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        0{idx + 1}
                      </span>
                      <p className="truncate font-display text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                        {tool.name}
                      </p>
                      <span className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-[var(--text-secondary)]">
                        {tool.pricing}
                      </span>
                    </div>
                    <p className="mt-1 truncate pl-6 text-xs text-[var(--text-secondary)]">
                      {tool.maker} — {tool.tagline}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
                      Türkçe
                    </p>
                    <p className="font-mono text-sm font-bold text-[var(--text-primary)]">
                      {tool.turkishScore !== null ? (
                        <>
                          {tool.turkishScore.toFixed(1)}
                          <span className="text-[10px] font-normal text-[var(--text-muted)]">
                            /10
                          </span>
                        </>
                      ) : (
                        <span className="text-[10.5px] font-semibold text-[var(--accent)]">
                          Ön Değ.
                        </span>
                      )}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <Link
            href="/dizin"
            className="flex items-center justify-between border-t border-[var(--grid-line)] bg-[var(--bg-surface)] px-5 py-3.5 sm:px-7 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:bg-[var(--text-primary)] hover:text-[var(--bg-canvas)] transition-colors"
          >
            <span>Dizin Filtrelerini ve Favorileri Aç</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Sağ 7 Sütun: Canlı @superzekaclub X Özetleri (Gerçek Yayınlardan) */}
        <div className="flex flex-col justify-between lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[var(--grid-line)] px-5 py-4 sm:px-7">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-primary)]">
              04 / SOSYAL NABIZ • @SUPERZEKACLUB
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              CANLI X ÖZETLERİ
            </span>
          </div>

          {pulseArticles.length > 0 ? (
            <div className="divide-y divide-[var(--grid-line)] flex-1">
              {pulseArticles.map((article) => (
                <div
                  key={article.id}
                  className="arch-cell flex flex-col justify-between gap-3 px-5 py-5 sm:px-7"
                >
                  <div className="flex items-center justify-between font-mono text-[10.5px] text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {article.agentMeta.xHandle}
                    </span>
                    <span>
                      {article.deskLabel ?? article.category} • {article.publishedAt}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                    &ldquo;{article.agentMeta.xSummary}&rdquo;
                  </p>

                  <div className="flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
                    <span>{article.author?.name ?? article.agentMeta.compiledBy}</span>
                    <Link
                      href={buildArticleHref(article.slug, mode)}
                      className="font-semibold text-[var(--accent)] hover:underline"
                    >
                      Dosyaya git →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center px-6 py-12 font-mono text-xs text-[var(--text-muted)]">
              Yeni yayınların X özetleri burada otomatik listelenir.
            </div>
          )}
        </div>
      </section>

      {/* 05 / HAFTALIK Z RAPORU — HAFİF BÜLTEN KAYIT KUTUSU */}
      <WeeklyZReportBox source="home_box" variant="home" />
    </div>
  );
}
