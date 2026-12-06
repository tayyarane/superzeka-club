"use client";

import { useEffect, useRef, useState } from "react";
import type { ArticleAuthor, NewsArticle } from "@/types/content";
import { ModeReader } from "@/components/ModeReader";
import { EditorialRosterBand } from "@/components/EditorialRosterBand";
import { QuietNewsletterBar } from "@/components/QuietNewsletterBar";

const LAUNCH_MANIFESTO_SLUG =
  "yayin-hayatina-basladik-gurultusuz-yapay-zeka-gazeteciligi";

interface SeamlessArticleStreamProps {
  article: NewsArticle;
  nextArticle: NewsArticle | null;
  roster?: ArticleAuthor[];
}

export function SeamlessArticleStream({
  article,
  nextArticle,
  roster = [],
}: SeamlessArticleStreamProps) {
  const primaryRef = useRef<HTMLDivElement | null>(null);
  const primaryEndRef = useRef<HTMLDivElement | null>(null);
  const nextRef = useRef<HTMLDivElement | null>(null);
  const activeSlugRef = useRef<string>(article.slug);
  const nextViewTrackedRef = useRef<boolean>(false);
  const [showNewsletterBar, setShowNewsletterBar] = useState(false);

  const isManifesto =
    article.slug === LAUNCH_MANIFESTO_SLUG ||
    (Boolean(article.isPinned) && article.editionCode === "MANİFESTO");

  useEffect(() => {
    setShowNewsletterBar(false);
    if (typeof window === "undefined") return;

    const sentinel = primaryEndRef.current;
    if (!sentinel) return;

    const endObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShowNewsletterBar(true);
            endObserver.disconnect();
            break;
          }
        }
      },
      { threshold: 0.1 }
    );

    endObserver.observe(sentinel);
    return () => endObserver.disconnect();
  }, [article.id]);

  useEffect(() => {
    activeSlugRef.current = article.slug;
    nextViewTrackedRef.current = false;

    if (!nextArticle || typeof window === "undefined") return;

    const primaryEl = primaryRef.current;
    const nextEl = nextRef.current;
    if (!primaryEl || !nextEl) return;

    const syncUrlTo = (target: NewsArticle, isNext: boolean) => {
      if (isNext) {
        setShowNewsletterBar(true);
      }
      if (activeSlugRef.current === target.slug) return;
      activeSlugRef.current = target.slug;

      const targetPath = `/nabiz/${target.slug}`;
      try {
        window.history.replaceState(null, "", targetPath);
        document.title = `${target.title} • SüperZeka.club`;
      } catch {
        // ignore history errors
      }

      // Okur ikinci makaleye geçtiğinde okuma sayacını bir kez sessizce 1 artır
      if (isNext && !nextViewTrackedRef.current) {
        nextViewTrackedRef.current = true;
        void fetch("/api/articles/view", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ articleId: target.id }),
          keepalive: true,
        }).catch(() => {});
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === nextEl && entry.isIntersecting) {
            syncUrlTo(nextArticle, true);
          } else if (
            entry.target === primaryEl &&
            entry.isIntersecting &&
            entry.boundingClientRect.top > -entry.boundingClientRect.height * 0.6
          ) {
            syncUrlTo(article, false);
          }
        }
      },
      {
        rootMargin: "-30% 0px -55% 0px",
        threshold: 0,
      }
    );

    observer.observe(primaryEl);
    observer.observe(nextEl);

    return () => observer.disconnect();
  }, [article, nextArticle]);

  return (
    <div>
      {/* Birincil Makale */}
      <div ref={primaryRef}>
        <ModeReader
          contentId={article.id}
          articleSlug={article.slug}
          editionCode={article.editionCode}
          backHref="/nabiz"
          backLabel="Tüm Nabız Haberleri"
          categoryLabel={
            article.categoryLabel ?? `Nabız • ${article.deskLabel ?? article.category}`
          }
          title={article.title}
          subtitle={article.subtitle}
          publishedAt={article.publishedAt}
          metaBadge={`${article.readTimeMinutes} dk okuma`}
          coverImage={article.coverImage}
          coverCaption={article.coverCaption}
          tags={article.tags}
          author={article.author}
          agentMeta={article.agentMeta}
          simple={article.simple}
          technical={article.technical}
          spark={article.spark}
          topBanner={
            isManifesto && roster.length > 0 ? (
              <EditorialRosterBand agents={roster} variant="banner" />
            ) : undefined
          }
        />
        <div ref={primaryEndRef} className="h-px w-full" aria-hidden="true" />
      </div>

      {/* Kesintisiz Akış: İnce İsviçre Çizgisi + SIRADAKİ DOSYA + İkinci Makale */}
      {nextArticle && (
        <div ref={nextRef}>
          <div className="mx-auto max-w-7xl border-x border-t border-[var(--grid-line)] bg-[var(--bg-canvas)] px-5 py-10 sm:px-8 sm:py-12">
            <div className="flex items-center gap-4">
              <span className="h-px flex-1 bg-[var(--grid-line-strong)]" />
              <div className="flex flex-wrap items-center justify-center gap-2.5 border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] px-4 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.2em]">
                <span className="h-1.5 w-1.5 bg-[var(--accent)]" />
                <span className="font-bold text-[var(--text-primary)]">
                  SIRADAKİ DOSYA
                </span>
                <span className="text-[var(--text-muted)]">•</span>
                <span className="text-[var(--accent)]">
                  {nextArticle.deskLabel ?? nextArticle.category}
                </span>
              </div>
              <span className="h-px flex-1 bg-[var(--grid-line-strong)]" />
            </div>
          </div>

          <div className="border-t border-[var(--grid-line)]">
            <ModeReader
              contentId={nextArticle.id}
              articleSlug={nextArticle.slug}
              editionCode={nextArticle.editionCode}
              backHref="/nabiz"
              backLabel="Tüm Nabız Haberleri"
              categoryLabel={
                nextArticle.categoryLabel ??
                `Nabız • ${nextArticle.deskLabel ?? nextArticle.category}`
              }
              title={nextArticle.title}
              subtitle={nextArticle.subtitle}
              publishedAt={nextArticle.publishedAt}
              metaBadge={`${nextArticle.readTimeMinutes} dk okuma`}
              coverImage={nextArticle.coverImage}
              coverCaption={nextArticle.coverCaption}
              tags={nextArticle.tags}
              author={nextArticle.author}
              agentMeta={nextArticle.agentMeta}
              simple={nextArticle.simple}
              technical={nextArticle.technical}
              spark={nextArticle.spark}
              isContinuation
            />
          </div>
        </div>
      )}

      {/* Sessiz Bülten Kancası: Yalnızca ikinci habere geçildiğinde veya makale sonuna ulaşıldığında görünür */}
      <QuietNewsletterBar
        visible={showNewsletterBar}
        source={nextArticle ? "seamless_bar" : "article_end_bar"}
      />
    </div>
  );
}
