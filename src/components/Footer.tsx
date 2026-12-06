import Link from "next/link";
import { Mail } from "lucide-react";
import { FooterNewsletterStrip } from "@/components/FooterNewsletterStrip";
import { BRAND_SOURCE_COUNT_LABEL } from "@/lib/brand-constants";

export function Footer() {
  return (
    <footer className="border-t border-[var(--grid-line)] bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
        {/* Üst Bülten Şeridi (KULÜBE KATIL hedefi) */}
        <FooterNewsletterStrip />

        {/* Minimalist Kurumsal Kapanış */}
        <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] md:grid-cols-12 md:divide-x md:divide-y-0">
          {/* Sol Kolofon & @superzekaclub Sosyal İkonları */}
          <div className="p-6 sm:p-8 md:col-span-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 bg-[var(--accent)]" />
              <span className="font-display text-base font-bold tracking-[-0.03em] text-[var(--text-primary)]">
                SüperZeka
                <span className="font-mono text-sm font-semibold text-[var(--accent)]">
                  .club
                </span>
              </span>
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              {BRAND_SOURCE_COUNT_LABEL}tan çapraz doğrulanan gürültüsüz Türkçe yapay zeka
              gazeteciliği. Her dosya Sade Anlatım ve Derin Analiz olmak üzere iki katmanda
              yayınlanır.
            </p>

            {/* @superzekaclub Sosyal Medya İkonları */}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <a
                href="https://x.com/superzekaclub"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X (Twitter) @superzekaclub"
                title="X (Twitter) • @superzekaclub"
                className="inline-flex items-center gap-2 border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 fill-current"
                  aria-hidden="true"
                >
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                <span>@superzekaclub</span>
              </a>

              <a
                href="https://www.linkedin.com/company/superzekaclub"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn @superzekaclub"
                title="LinkedIn • @superzekaclub"
                className="inline-flex h-8 w-8 items-center justify-center border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 fill-current"
                  aria-hidden="true"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                </svg>
              </a>

              <a
                href="https://instagram.com/superzekaclub"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram @superzekaclub"
                title="Instagram • @superzekaclub"
                className="inline-flex h-8 w-8 items-center justify-center border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 fill-current"
                  aria-hidden="true"
                >
                  <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
                </svg>
              </a>

              <a
                href="mailto:iletisim@superzeka.club"
                aria-label="E-posta iletisim@superzeka.club"
                title="iletisim@superzeka.club"
                className="inline-flex h-8 w-8 items-center justify-center border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
              >
                <Mail className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Bölümler */}
          <div className="p-6 sm:p-8 md:col-span-2">
            <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              01 / Yayın
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>
                <Link href="/nabiz" className="hover:text-[var(--accent)] transition-colors">
                  Nabız
                </Link>
              </li>
              <li>
                <Link href="/atolye" className="hover:text-[var(--accent)] transition-colors">
                  Atölye
                </Link>
              </li>
              <li>
                <Link href="/dizin" className="hover:text-[var(--accent)] transition-colors">
                  Dizin
                </Link>
              </li>
              <li>
                <Link href="/kulup" className="hover:text-[var(--accent)] transition-colors">
                  Kulüp
                </Link>
              </li>
            </ul>
          </div>

          {/* Kurumsal */}
          <div className="p-6 sm:p-8 md:col-span-2">
            <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              02 / Kurumsal
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>
                <Link href="/hakkimizda" className="hover:text-[var(--accent)] transition-colors">
                  Hakkımızda
                </Link>
              </li>
              <li>
                <Link href="/kunye" className="hover:text-[var(--accent)] transition-colors">
                  Künye &amp; İlkeler
                </Link>
              </li>
              <li>
                <Link href="/iletisim" className="hover:text-[var(--accent)] transition-colors">
                  İletişim
                </Link>
              </li>
            </ul>
          </div>

          {/* Yasal */}
          <div className="p-6 sm:p-8 md:col-span-3">
            <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              03 / Yasal &amp; Dizin
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>
                <Link
                  href="/gizlilik-politikasi"
                  className="hover:text-[var(--accent)] transition-colors"
                >
                  Gizlilik Politikası
                </Link>
              </li>
              <li>
                <Link
                  href="/kullanim-kosullari"
                  className="hover:text-[var(--accent)] transition-colors"
                >
                  Kullanım Koşulları
                </Link>
              </li>
              <li>
                <a
                  href="/sitemap.xml"
                  className="hover:text-[var(--accent)] transition-colors"
                >
                  Site Haritası (XML)
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Alt Bant */}
        <div className="flex flex-col items-start justify-between gap-2 border-t border-[var(--grid-line)] px-6 py-4 sm:flex-row sm:items-center sm:px-8 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
          <span>© 2026 SüperZeka.club • Tüm Hakları Saklıdır</span>
          <span>
            KLAVYE: <span className="text-[var(--text-primary)]">Ctrl+K</span> İLE HIZLI ARA
          </span>
        </div>
      </div>
    </footer>
  );
}
