import Link from "next/link";
import { FooterNewsletterStrip } from "@/components/FooterNewsletterStrip";

export function Footer() {
  return (
    <footer className="border-t border-[var(--grid-line)] bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
        {/* Üst Bülten Şeridi (KULÜBE KATIL hedefi) */}
        <FooterNewsletterStrip />

        {/* Minimalist Kurumsal Kapanış */}
        <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] md:grid-cols-12 md:divide-x md:divide-y-0">
          {/* Sol Kolofon */}
          <div className="p-6 sm:p-8 md:col-span-6">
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
              24+ birincil kaynaktan çapraz doğrulanan gürültüsüz Türkçe yapay zeka gazeteciliği.
              Her dosya Sade Anlatım ve Derin Analiz olmak üzere iki katmanda yayınlanır.
            </p>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              İSTANBUL • 9 AJANLI EDİTORYAL YAYIN • BAĞIMSIZ
            </p>
          </div>

          {/* Bölümler */}
          <div className="p-6 sm:p-8 md:col-span-3">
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
          <div className="p-6 sm:p-8 md:col-span-3">
            <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              02 / Kurumsal
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>
                <Link href="/kunye" className="hover:text-[var(--accent)] transition-colors">
                  Künye &amp; Yayın İlkeleri
                </Link>
              </li>
              <li>
                <Link href="/gizlilik" className="hover:text-[var(--accent)] transition-colors">
                  Gizlilik &amp; KVKK
                </Link>
              </li>
              <li>
                <Link href="/iletisim" className="hover:text-[var(--accent)] transition-colors">
                  İletişim &amp; İş Birliği
                </Link>
              </li>
              <li>
                <a
                  href="/sitemap.xml"
                  className="hover:text-[var(--accent)] transition-colors"
                >
                  Site Haritası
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
