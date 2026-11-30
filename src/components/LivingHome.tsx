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
  Compass,
  Heart,
  Repeat2,
} from "lucide-react";
import { AiTool, AudienceLevel, NewsArticle } from "@/types/content";
import { heroLevelConfigs } from "@/data/editorial";
import { aiTools as fallbackTools } from "@/data/dizin";
import { newsArticles as fallbackNews } from "@/data/nabiz";
import { socialPulsePosts } from "@/data/kulup";
import { SplitHeadlines } from "@/components/SplitHeadlines";
import { PromptLab } from "@/components/PromptLab";

const levels: { id: AudienceLevel; label: string; code: string }[] = [
  { id: "everyone", label: "Herkes İçin", code: "01" },
  { id: "maker", label: "Genç Üretici", code: "02" },
  { id: "technical", label: "Derin Teknik", code: "03" },
];

interface LivingHomeProps {
  articles?: NewsArticle[];
  tools?: AiTool[];
}

export function LivingHome({
  articles = fallbackNews,
  tools = fallbackTools,
}: LivingHomeProps) {
  const [level, setLevel] = useState<AudienceLevel>("everyone");
  const config = heroLevelConfigs[level];
  const featuredTools = (
    tools.filter((t) => t.featuredOnHome).length >= 3
      ? tools.filter((t) => t.featuredOnHome)
      : tools
  ).slice(0, 3);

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
      {/* 01 / HERO — CANLI SEVİYE DÖNÜŞTÜRÜCÜ (LIVE MORPHING)                  */}
      {/* ===================================================================== */}
      <section className="border-b border-[var(--grid-line)]">
        {/* Üst Kontrol Bandı: Sayı + 3'lü Canlı Seviye Anahtarı */}
        <div className="flex flex-col gap-3 border-b border-[var(--grid-line)] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-3 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
            <span className="font-semibold text-[var(--accent)]">01 / SEVİYE DÖNÜŞTÜRÜCÜ</span>
            <span className="hidden md:inline">•</span>
            <span className="hidden md:inline">SAYI #142 — YAŞAYAN EDİTORYAL ARAYÜZ</span>
          </div>

          {/* 3'lü Etkileşimli Anahtar: [ Herkes İçin | Genç Üretici | Derin Teknik ] */}
          <div
            role="tablist"
            aria-label="İçerik derinliği seviye dönüştürücü"
            className="inline-grid grid-cols-3 border border-[var(--grid-line)] bg-[var(--bg-surface)] p-1"
          >
            {levels.map((item) => {
              const active = level === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setLevel(item.id)}
                  className={`relative px-3 py-1.5 sm:px-4 font-mono text-[11px] font-semibold tracking-tight transition-colors cursor-pointer ${
                    active
                      ? "text-[var(--bg-canvas)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="heroLevelPill"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      className="absolute inset-0 bg-[var(--text-primary)]"
                    />
                  )}
                  <span className="relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <span
                      className={`hidden sm:inline text-[9.5px] ${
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

        {/* Asimetrik Hero Gövdesi: Sol 7 Sütun Dev Tipografi | Sağ 5 Sütun Karanlık Görsel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[var(--grid-line)]">
          {/* Sol 7 Sütun */}
          <div className="flex flex-col justify-between lg:col-span-7">
            <div className="p-6 sm:p-10 lg:p-12">
              <AnimatePresence mode="wait">
                <motion.div
                  key={level}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="inline-flex items-center gap-2 border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    <span className="h-1.5 w-1.5 bg-[var(--accent)]" />
                    <span>
                      {config.code} • {config.eyebrow}
                    </span>
                  </div>

                  <h1 className="mt-6 font-display text-4xl font-bold tracking-[-0.045em] leading-[1.02] text-[var(--text-primary)] sm:text-5xl lg:text-[58px]">
                    {config.headline}{" "}
                    <span className="text-[var(--accent)]">{config.headlineAccent}</span>
                  </h1>

                  <p className="mt-6 max-w-2xl text-base leading-[1.7] text-[var(--text-secondary)] sm:text-[17px]">
                    {config.subcopy}
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <Link
                      href={config.primaryCta.href}
                      className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors"
                    >
                      <span>{config.primaryCta.label}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>

                    <Link
                      href={config.secondaryCta.href}
                      className="inline-flex items-center gap-2 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--text-primary)] transition-colors"
                    >
                      <span>{config.secondaryCta.label}</span>
                      <ArrowUpRight className="h-4 w-4 text-[var(--accent)]" />
                    </Link>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Alt Telemetri Şeridi (Canlı Değişir) */}
            <div className="grid grid-cols-3 divide-x divide-[var(--grid-line)] border-t border-[var(--grid-line)] bg-[var(--bg-surface)]/70">
              {config.telemetry.map((item) => (
                <div key={item.label} className="px-4 py-4 sm:px-6">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    {item.label}
                  </p>
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={`${level}-${item.value}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18 }}
                      className="mt-1 font-mono text-xs font-semibold text-[var(--text-primary)] sm:text-sm"
                    >
                      {item.value}
                    </motion.p>
                  </AnimatePresence>
                </div>
              ))}
            </div>
          </div>

          {/* Sağ 5 Sütun: Yüksek Kaliteli Karanlık Minimalist Görsel + Paralaks/Zoom */}
          <div
            onMouseMove={handleVisualMove}
            onMouseLeave={handleVisualLeave}
            className="group relative flex min-h-[320px] flex-col justify-between overflow-hidden border-t border-[var(--grid-line)] bg-[#070709] lg:col-span-5 lg:min-h-[460px] lg:border-t-0"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={config.visualImage}
                initial={{ opacity: 0, scale: 1.06 }}
                animate={{ opacity: 1, scale: 1.02 }}
                exit={{ opacity: 0, scale: 0.99 }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                style={{ x: imgX, y: imgY }}
                className="absolute inset-0"
              >
                <img
                  src={config.visualImage}
                  alt={config.visualCaption}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                />
              </motion.div>
            </AnimatePresence>

            {/* İnce Gradient & Mimari Kılavuz Çizgileri */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070709]/92 via-[#070709]/20 to-[#070709]/55" />

            {/* Üst Görsel Meta */}
            <div className="relative z-10 flex items-center justify-between border-b border-white/10 px-5 py-3.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-300 backdrop-blur-[2px]">
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FF4500]" />
                {config.visualCode}
              </span>
              <span className="text-zinc-400">PARALAKS AKTİF</span>
            </div>

            {/* Alt Görsel Altyazı */}
            <div className="relative z-10 border-t border-white/10 bg-[#070709]/75 px-5 py-4 backdrop-blur-md">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FF4500]">
                Seçili Mercek: {config.label}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-200">
                {config.visualCaption}
              </p>
            </div>
          </div>
        </div>

        {/* Hero Altı: Seçilen Seviyeye Göre Dönüşen 3 Büyük Editoryal Blok */}
        <div className="border-t border-[var(--grid-line)]">
          <AnimatePresence mode="wait">
            <motion.div
              key={`blocks-${level}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 divide-y divide-[var(--grid-line)] md:grid-cols-3 md:divide-x md:divide-y-0"
            >
              {config.featuredBlocks.map((block, idx) => (
                <motion.div
                  key={`${level}-${block.index}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.28,
                    delay: idx * 0.055,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                >
                  <Link
                    href={block.href}
                    className="arch-cell group flex h-full flex-col justify-between p-6 sm:p-8"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                          {block.tag}
                        </span>
                        <span className="font-display text-2xl font-bold tracking-tighter text-[var(--grid-line-strong)] group-hover:text-[var(--accent)] transition-colors">
                          {block.index}
                        </span>
                      </div>

                      <h2 className="mt-4 font-display text-xl font-bold tracking-[-0.025em] leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                        {block.title}
                      </h2>

                      <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {block.excerpt}
                      </p>
                    </div>

                    <div className="mt-6 flex items-center justify-between border-t border-[var(--grid-line)] pt-4">
                      <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                        {block.meta}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                        <span>{block.cta}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </span>
                    </div>
                  </Link>
                </motion.div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 02 / GÜNÜN MANŞETLERİ — ASİMETRİK SPLİT LAYOUT                         */}
      {/* ===================================================================== */}
      <SplitHeadlines articles={articles} />

      {/* ===================================================================== */}
      {/* 03 / CANLI PROMPT LABORATUVARI                                        */}
      {/* ===================================================================== */}
      <PromptLab />

      {/* ===================================================================== */}
      {/* 04 / DİZİN ÖZETİ & SOSYAL NABIZ MİMARİ ŞERİDİ                         */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 divide-y divide-[var(--grid-line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Sol 5 Sütun: Türkçe Puanlı Öne Çıkan Modeller */}
        <div className="flex flex-col justify-between lg:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b border-[var(--grid-line)] px-5 py-4 sm:px-7">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                <Compass className="h-3.5 w-3.5" />
                04 / DİZİN ENDEKSİ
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
                  href="/dizin"
                  className="arch-cell group flex items-center justify-between gap-4 px-5 py-5 sm:px-7"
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
                      {tool.turkishScore.toFixed(1)}
                      <span className="text-[10px] font-normal text-[var(--text-muted)]">
                        /10
                      </span>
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

        {/* Sağ 7 Sütun: Sosyal Nabız (@superzekaclub) */}
        <div className="flex flex-col justify-between lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[var(--grid-line)] px-5 py-4 sm:px-7">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-primary)]">
              05 / SOSYAL NABIZ • @SUPERZEKACLUB
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              AJAN X AKIŞI
            </span>
          </div>

          <div className="divide-y divide-[var(--grid-line)] flex-1">
            {socialPulsePosts.map((post) => (
              <div
                key={post.id}
                className="arch-cell flex flex-col justify-between gap-3 px-5 py-5 sm:px-7"
              >
                <div className="flex items-center justify-between font-mono text-[10.5px] text-[var(--text-muted)]">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {post.handle}
                  </span>
                  <span>
                    #{post.tag} • {post.timestamp}
                  </span>
                </div>

                <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                  {post.content}
                </p>

                <div className="flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
                  <div className="flex items-center gap-4">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-3 w-3" />
                      {post.likes}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Repeat2 className="h-3 w-3" />
                      {post.reposts}
                    </span>
                  </div>
                  {post.linkedSlug && (
                    <Link
                      href={`/nabiz/${post.linkedSlug}`}
                      className="font-semibold text-[var(--accent)] hover:underline"
                    >
                      Habere git →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
