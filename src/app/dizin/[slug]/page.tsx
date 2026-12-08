import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Cloud,
  Compass,
  Cpu,
  Download,
  ExternalLink,
  Layers,
  Newspaper,
  Server,
  Sparkles,
  Terminal,
} from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { TurkishMethodologyBox } from "@/components/TurkishMethodologyBox";
import {
  getPublishedToolBySlug,
  getPublishedTools,
  getRelatedNewsForTool,
} from "@/lib/content-service";
import { getSiteUrl, toAbsoluteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const tool = await getPublishedToolBySlug(slug);
  if (!tool) {
    return { title: "AI Aracı Bulunamadı" };
  }

  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/dizin/${tool.slug}`;
  const ogImage = toAbsoluteUrl("/images/editorial-hero.jpg");
  const title = `${tool.name} (${tool.maker}) — Türkçe Puanı, Fiyat ve İnceleme`;
  const scoreSummary =
    tool.turkishScore !== null
      ? `Türkçe skoru: ${tool.turkishScore.toFixed(1)}/10`
      : "Türkçe testi: Ön Değerlendirme";
  const description = `${tool.tagline}. ${scoreSummary} (${tool.pricing}). ${tool.turkishNote}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "article",
      url: canonicalUrl,
      siteName: "SüperZeka.club",
      locale: "tr_TR",
      title,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 675,
          alt: `${tool.name} — SüperZeka.club Dizin`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@SuperZekaClub",
      creator: "@SuperZekaClub",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default async function DizinDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const tool = await getPublishedToolBySlug(slug);

  if (!tool) {
    notFound();
  }

  const [relatedNews, allTools] = await Promise.all([
    getRelatedNewsForTool(tool, 4),
    getPublishedTools(),
  ]);

  const peerTools = allTools
    .filter(
      (candidate) =>
        candidate.slug !== tool.slug &&
        candidate.categories.some((c) => tool.categories.includes(c))
    )
    .sort((a, b) => (b.turkishScore ?? -1) - (a.turkishScore ?? -1))
    .slice(0, 3);

  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/dizin/${tool.slug}`;
  const isServerOnly = typeof tool.minVramGb === "number" && tool.minVramGb > 48;
  const isDesktopLocal =
    typeof tool.minVramGb === "number" && tool.minVramGb > 0 && tool.minVramGb <= 48;
  const scorePercent =
    tool.turkishScore !== null
      ? Math.min(100, Math.round((tool.turkishScore / 10) * 100))
      : 0;

  const softwareJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: tool.name,
    applicationCategory: "AIApplication",
    operatingSystem: isDesktopLocal ? "Windows, macOS, Linux" : "Web",
    url: tool.url,
    sameAs: tool.url,
    description: `${tool.tagline}. ${tool.description}`,
    inLanguage: "tr-TR",
    creator: {
      "@type": "Organization",
      name: tool.maker,
    },
    publisher: {
      "@type": "NewsMediaOrganization",
      name: "SüperZeka.club",
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/icon.png`,
        width: 512,
        height: 512,
      },
    },
    offers: {
      "@type": "Offer",
      ...(tool.pricing === "Ücretsiz" ? { price: "0", priceCurrency: "USD" } : {}),
      description: tool.pricingDetail,
      url: tool.url,
    },
    ...(tool.turkishScore !== null
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: tool.turkishScore.toFixed(1),
            bestRating: "10",
            worstRating: "1",
            ratingCount: 1,
          },
        }
      : {}),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonicalUrl,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(softwareJsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
        {/* Üst Gezinme Şeridi */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-3.5 sm:px-10">
          <Link
            href="/dizin"
            className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>03 / Tüm Dizin Araçları</span>
          </Link>

          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            GÜNCELLEME: {tool.updatedAt}
          </span>
        </div>

        {/* Ana Hero & Türkçe Skor Kartı */}
        <header className="grid grid-cols-1 divide-y divide-[var(--grid-line)] border-b border-[var(--grid-line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          <div className="p-6 sm:p-10 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                <Compass className="h-3.5 w-3.5" />
                <span>{tool.maker}</span>
              </span>
              <span className="text-[var(--text-muted)]">•</span>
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
                <span className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Açık Ağırlık
                </span>
              )}
            </div>

            <h1 className="mt-4 font-display text-3xl font-bold tracking-[-0.04em] leading-[1.04] text-[var(--text-primary)] sm:text-5xl">
              {tool.name}
            </h1>

            <p className="mt-3 text-base font-medium text-[var(--text-primary)]/90 sm:text-lg">
              {tool.tagline}
            </p>

            <p className="mt-4 max-w-2xl text-sm leading-[1.78] text-[var(--text-secondary)] sm:text-[15.5px]">
              {tool.description}
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              {tool.categories.map((cat) => (
                <span
                  key={cat}
                  className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)]"
                >
                  {cat}
                </span>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={tool.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors"
              >
                <span>Resmi Siteye Git</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <Link
                href="/dizin"
                className="inline-flex items-center gap-2 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--text-primary)] transition-colors"
              >
                <span>Diğer Modelleri Karşılaştır</span>
              </Link>
            </div>
          </div>

          {/* Sağ 4 Sütun: Yalnızca Puan + Hızlı Rozetler & Aksiyonlar (Tekrarsız) */}
          <aside className="flex flex-col justify-between bg-[var(--bg-surface)] p-6 sm:p-8 lg:col-span-4">
            <div>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                EDİTORYAL TÜRKÇE PUANI
              </span>
              {tool.turkishScore !== null ? (
                <>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-display text-5xl font-bold tracking-[-0.04em] text-[var(--text-primary)]">
                      {tool.turkishScore.toFixed(1)}
                    </span>
                    <span className="font-mono text-sm text-[var(--text-muted)]">/ 10</span>
                  </div>

                  <div className="mt-3 h-1.5 w-full bg-[var(--grid-line)]">
                    <div
                      className="h-full bg-[var(--accent)]"
                      style={{ width: `${scorePercent}%` }}
                    />
                  </div>
                </>
              ) : (
                <div className="mt-3 border border-amber-600/40 bg-amber-500/10 p-3.5">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Ön Değerlendirme
                  </span>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Yeni keşfedilen bu model henüz SüperZeka Türkçe benchmark setinden geçmedi;
                    sabit puan verilmeden şeffafça listeleniyor.
                  </p>
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-2">
                <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  {tool.pricing}
                </span>
                <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {isServerOnly
                    ? "Sunucu / Bulut (48+ GB VRAM)"
                    : tool.isOpenWeights
                      ? "Açık Ağırlık"
                      : "Bulut API / Web"}
                </span>
                {tool.parametersLabel && (
                  <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                    {tool.parametersLabel}
                  </span>
                )}
                {tool.minVramGb && (
                  <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    {isServerOnly
                      ? `Sunucu ${tool.minVramGb} GB VRAM`
                      : `Min ${tool.minVramGb} GB VRAM`}
                  </span>
                )}
                <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {tool.categories.length} Kategori
                </span>
              </div>
            </div>

            <div className="mt-6 space-y-2.5 border-t border-[var(--grid-line)] pt-5">
              <a
                href={tool.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--accent)] px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[var(--accent-hover)] transition-colors"
              >
                <span>Aracı Hemen Dene</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <Link
                href="/dizin"
                className="flex w-full items-center justify-center gap-2 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-4 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <span>Tüm Dizin ({allTools.length})</span>
              </Link>
            </div>
          </aside>
        </header>

        {/* Türkçe Test Metodolojisi Şeffaflık Kutusu */}
        <TurkishMethodologyBox defaultOpen={false} compact />

        {/* Açık Ağırlıklı Yerel / Sunucu Donanım Kutusu */}
        {(tool.ollamaCmd || tool.hfDownloadUrl || tool.minVramGb) && (
          <section className="grid grid-cols-1 divide-y divide-[var(--grid-line)] border-b border-[var(--grid-line)] bg-[var(--bg-surface)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            <div className="p-6 sm:p-8 lg:col-span-5">
              <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                {isServerOnly ? (
                  <Server className="h-3.5 w-3.5" />
                ) : (
                  <Cpu className="h-3.5 w-3.5" />
                )}
                <span>
                  {isServerOnly
                    ? "SUNUCU / BULUT (48+ GB VRAM)"
                    : "YEREL DONANIM GEREKSİNİMİ"}
                </span>
              </div>
              <h2 className="mt-2 font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
                {isServerOnly
                  ? "Çoklu GPU Kümesi veya Bulut API Gerektirir"
                  : tool.pricing === "Ücretsiz"
                    ? "Kendi Bilgisayarında Ücretsiz Çalıştır"
                    : "Yerel Donanım & Lisans Profili"}
              </h2>
              <div className="mt-4 flex flex-wrap gap-2.5 font-mono text-xs">
                {tool.parametersLabel && (
                  <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-1.5 font-semibold text-[var(--text-primary)]">
                    Parametre: {tool.parametersLabel}
                  </span>
                )}
                {tool.minVramGb && (
                  <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-1.5 font-semibold text-[var(--accent)]">
                    Min VRAM: {tool.minVramGb} GB
                  </span>
                )}
                {tool.minRamGb && (
                  <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-secondary)]">
                    Önerilen RAM: {tool.minRamGb} GB
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col justify-center gap-4 p-6 sm:p-8 lg:col-span-7">
              {!isServerOnly && tool.ollamaCmd && (
                <div>
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                    TEK KOMUTLA OLLAMA KURULUMU
                  </span>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5 font-mono text-sm text-[var(--text-primary)]">
                      <Terminal className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                      <code className="truncate">{tool.ollamaCmd}</code>
                    </div>
                    <CopyButton
                      text={tool.ollamaCmd}
                      label="Komutu Kopyala"
                      copiedLabel="Kopyalandı"
                      variant="solid"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                {tool.hfDownloadUrl && (
                  <a
                    href={tool.hfDownloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-[2px] border border-[var(--text-primary)] bg-[var(--text-primary)] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Hugging Face İndir ↗</span>
                  </a>
                )}
                {!isServerOnly && (
                  <Link
                    href="/dizin#donanim-testi"
                    className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                  >
                    <span>Bilgisayarımı Test Et</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Kullanım Özeti & Değerlendirme */}
        <section className="grid grid-cols-1 divide-y divide-[var(--grid-line)] border-b border-[var(--grid-line)] md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-6 sm:p-8">
            <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>TÜRKÇE DESTEĞİ</span>
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-[var(--text-primary)]">
              {tool.turkishScore === null
                ? "Ön Değerlendirme Aşamasında"
                : tool.turkishScore >= 9.2
                  ? "Üst Düzey Doğal Türkçe"
                  : "Güçlü Teknik Türkçe"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {tool.turkishNote}
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
              <Layers className="h-3.5 w-3.5" />
              <span>ÖNERİLEN SENARYOLAR</span>
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-[var(--text-primary)]">
              Hangi İşlerde Öne Çıkar?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {tool.bestFor}
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>ERİŞİM &amp; LİSANS</span>
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-[var(--text-primary)]">
              {tool.pricing} {tool.isOpenWeights ? "• Açık Ağırlıklı" : "• Bulut Hizmeti"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {tool.pricingDetail}
            </p>
          </div>
        </section>

        {/* İlgili /nabiz Haberleri (Çapraz SEO İç Linkleme) */}
        {relatedNews.length > 0 && (
          <section className="border-b border-[var(--grid-line)]">
            <div className="flex items-center justify-between border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-4 sm:px-10">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                <Newspaper className="h-4 w-4" />
                <span>İlgili Nabız Dosyaları</span>
              </div>
              <Link
                href="/nabiz"
                className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--accent)]"
              >
                Tüm Haberler →
              </Link>
            </div>

            <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] md:grid-cols-2 md:divide-x md:divide-y-0">
              {relatedNews.map((article, idx) => (
                <Link
                  key={article.id}
                  href={`/nabiz/${article.slug}`}
                  className={`arch-cell group flex flex-col justify-between p-6 sm:p-8 ${
                    idx >= 2 ? "md:border-t md:border-[var(--grid-line)]" : ""
                  }`}
                >
                  <div>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                      {article.deskLabel ?? article.category} • {article.publishedAt}
                    </span>
                    <h3 className="mt-2 font-display text-lg font-bold tracking-tight text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                      {article.title}
                    </h3>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {article.subtitle}
                    </p>
                  </div>

                  <div className="mt-4 inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                    <span>Dosyayı Oku</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Benzer Alternatif Modeller (Yan Yana Kısa Kıyas) */}
        {peerTools.length > 0 && (
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-4 sm:px-10">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-primary)]">
                Benzer Alternatif Modeller — Kısa Kıyas ({tool.categories[0]})
              </span>
              <Link
                href="/dizin"
                className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)] hover:underline"
              >
                Tüm Dizini Gör →
              </Link>
            </div>
            <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] md:grid-cols-3 md:divide-x md:divide-y-0">
              {peerTools.map((peer) => {
                const peerServerOnly =
                  typeof peer.minVramGb === "number" && peer.minVramGb > 48;
                const peerDesktopLocal =
                  typeof peer.minVramGb === "number" &&
                  peer.minVramGb > 0 &&
                  peer.minVramGb <= 48;
                return (
                  <Link
                    key={peer.slug}
                    href={`/dizin/${peer.slug}`}
                    className="arch-cell group flex flex-col justify-between p-6 sm:p-7"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        <span className="truncate">{peer.maker}</span>
                        {peer.turkishScore !== null ? (
                          <span className="shrink-0 font-bold text-[var(--accent)]">
                            {peer.turkishScore.toFixed(1)} / 10
                          </span>
                        ) : (
                          <span className="shrink-0 border border-amber-600/35 bg-amber-500/10 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800 dark:text-amber-300">
                            Ön Değ.
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2 font-display text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                        {peer.name}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {peer.tagline}
                      </p>

                      {/* Yan yana kıyas satırları */}
                      <dl className="mt-4 space-y-1.5 border-t border-[var(--grid-line)] pt-3 font-mono text-[10.5px]">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-[var(--text-muted)]">Fiyat / Lisans</dt>
                          <dd className="font-semibold text-[var(--text-primary)]">
                            {peer.pricing}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-[var(--text-muted)]">Çalışma Ortamı</dt>
                          <dd className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                            {peerServerOnly ? (
                              <>
                                <Server className="h-3 w-3 text-amber-600" />
                                <span>Sunucu ({peer.minVramGb} GB)</span>
                              </>
                            ) : peerDesktopLocal ? (
                              <>
                                <Cpu className="h-3 w-3 text-[var(--accent)]" />
                                <span>Yerel ({peer.minVramGb} GB VRAM)</span>
                              </>
                            ) : (
                              <>
                                <Cloud className="h-3 w-3 text-[var(--text-secondary)]" />
                                <span>Bulut / API</span>
                              </>
                            )}
                          </dd>
                        </div>
                        {peer.parametersLabel && (
                          <div className="flex items-center justify-between gap-2">
                            <dt className="text-[var(--text-muted)]">Parametre</dt>
                            <dd className="font-semibold text-[var(--text-primary)]">
                              {peer.parametersLabel}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    <span className="mt-4 inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)] group-hover:underline">
                      <span>İncele</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
