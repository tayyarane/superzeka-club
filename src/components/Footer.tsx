import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-[var(--grid-line)] bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
        <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] md:grid-cols-12 md:divide-x md:divide-y-0">
          {/* Sol Kolofon */}
          <div className="p-6 sm:p-8 md:col-span-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 bg-[var(--accent)]" />
              <span className="font-display text-base font-bold tracking-[-0.03em]">
                SüperZeka
                <span className="font-mono text-sm font-semibold text-[var(--accent)]">
                  .club
                </span>
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
              Yaşayan editoryal yapay zeka arayüzü. Herkes için jargonsuz pratikler, genç
              üreticiler için atölye masası ve mühendisler için token ekonomisi.
            </p>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              İSTANBUL • SAYI #142 • SWISS ARCHITECTURAL GRID
            </p>
          </div>

          {/* Orta Bölümler */}
          <div className="grid grid-cols-2 divide-x divide-[var(--grid-line)] md:col-span-4">
            <div className="p-6 sm:p-8">
              <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                01 / Bölümler
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
                <li>
                  <Link href="/nabiz" className="hover:text-[var(--accent)] transition-colors">
                    Nabız (Haberler)
                  </Link>
                </li>
                <li>
                  <Link href="/atolye" className="hover:text-[var(--accent)] transition-colors">
                    Atölye (Rehberler)
                  </Link>
                </li>
                <li>
                  <Link href="/dizin" className="hover:text-[var(--accent)] transition-colors">
                    Dizin (Modeller)
                  </Link>
                </li>
                <li>
                  <Link href="/kulup" className="hover:text-[var(--accent)] transition-colors">
                    Kulüp (Promptlar)
                  </Link>
                </li>
              </ul>
            </div>

            <div className="p-6 sm:p-8">
              <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                02 / Derinlik
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
                <li>
                  <Link
                    href="/nabiz/yerel-cihazlarda-calisan-yeni-nesil-muhakeme-modelleri-yayinlandi"
                    className="hover:text-[var(--accent)] transition-colors"
                  >
                    Sade Anlatım
                  </Link>
                </li>
                <li>
                  <Link
                    href="/nabiz/yerel-cihazlarda-calisan-yeni-nesil-muhakeme-modelleri-yayinlandi?mod=teknik"
                    className="hover:text-[var(--accent)] transition-colors"
                  >
                    Derin Teknik
                  </Link>
                </li>
                <li>
                  <Link
                    href="/atolye/mutfak-ve-aylik-butceni-2-dakikada-yapay-zekaya-planlat"
                    className="hover:text-[var(--accent)] transition-colors"
                  >
                    Pratik Hayat
                  </Link>
                </li>
                <li>
                  <Link
                    href="/atolye/sifir-kodla-1-gunde-kendi-mini-uygulamanini-yayina-al"
                    className="hover:text-[var(--accent)] transition-colors"
                  >
                    Genç Üretici
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Sağ Ajan Notu */}
          <div className="p-6 sm:p-8 md:col-span-3">
            <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              03 / Ajan Protokolü
            </h4>
            <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
              SüperZeka Ajanı her sabah küresel kaynakları çapraz kontrol eder, Türkçe testlerini
              işler ve her başlığı çift derinlikte derler.
            </p>
            <div className="mt-4 border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-[10px] text-[var(--text-muted)]">
              KLAVYE: <span className="text-[var(--text-primary)]">Ctrl+K</span> İLE HIZLI ARA
            </div>
          </div>
        </div>

        {/* Alt Bant */}
        <div className="flex flex-col items-start justify-between gap-2 border-t border-[var(--grid-line)] px-6 py-4 sm:flex-row sm:items-center sm:px-8 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
          <span>© 2026–2027 SüperZeka.club • Tüm Hakları Saklıdır</span>
          <span>Arşiv Kağıdı & Saf Obsidian • Sıfır Klişe</span>
        </div>
      </div>
    </footer>
  );
}
