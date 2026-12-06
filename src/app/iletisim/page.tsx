import type { Metadata } from "next";
import { Mail, MessageSquare } from "lucide-react";
import { ContactForm } from "@/components/ContactForm";
import { getSiteUrl } from "@/lib/site-url";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "İletişim, Sponsorluk ve İş Birliği",
  description:
    "SüperZeka.club sponsorluk, bülten iş birlikleri, haber ihbarı ve düzeltme talepleri için doğrudan iletişim kanalları.",
  alternates: {
    canonical: `${siteUrl}/iletisim`,
  },
};

export default function IletisimPage() {
  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Başlık */}
      <header className="border-b border-[var(--grid-line)] px-6 py-10 sm:px-10 sm:py-14">
        <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
          <MessageSquare className="h-3.5 w-3.5" />
          <span>İLETİŞİM &amp; İŞ BİRLİĞİ</span>
        </div>
        <h1 className="mt-3 max-w-3xl font-display text-3xl font-bold tracking-[-0.04em] leading-[1.06] text-[var(--text-primary)] sm:text-5xl">
          Sponsorluk, Editoryal Öneri veya Doğrudan Mesaj.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
          Haftalık Z Raporu bülten sponsorlukları, marka iş birlikleri, ürün lansmanları veya
          editoryal düzeltme talepleriniz için aşağıdaki kanallardan bize ulaşabilirsiniz.
        </p>
      </header>

      {/* 2 Sütunlu Swiss Grid */}
      <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Sol: Doğrudan Kanallar */}
        <aside className="space-y-6 p-6 sm:p-10 lg:col-span-5">
          <div>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              01 / DOĞRUDAN E-POSTA
            </span>
            <div className="mt-4 space-y-4">
              <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)] p-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent)]">
                  Sponsorluk &amp; İş Birliği
                </p>
                <a
                  href="mailto:sponsorluk@superzeka.club"
                  className="mt-1 inline-flex items-center gap-2 font-mono text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>sponsorluk@superzeka.club</span>
                </a>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Bülten sponsorlukları, özel dosya partnerlikleri ve teknoloji etkinlik
                  iş birlikleri.
                </p>
              </div>

              <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)] p-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent)]">
                  Genel &amp; Editoryal Masa
                </p>
                <a
                  href="mailto:iletisim@superzeka.club"
                  className="mt-1 inline-flex items-center gap-2 font-mono text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>iletisim@superzeka.club</span>
                </a>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Haber ihbarları, birincil kaynak önerileri, düzeltme talepleri ve KVKK
                  başvuruları.
                </p>
              </div>
            </div>
          </div>

          <div className="border-t border-[var(--grid-line)] pt-5 font-mono text-[11px] text-[var(--text-muted)]">
            <p>SOSYAL: @superzekaclub (X / LinkedIn)</p>
            <p className="mt-1">YANIT SÜRESİ: 24–48 SAAT İÇİNDE</p>
          </div>
        </aside>

        {/* Sağ: İletişim Formu */}
        <section className="p-6 sm:p-10 lg:col-span-7">
          <div className="mb-6">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              02 / HIZLI İLETİŞİM FORMU
            </span>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              Ekibe Doğrudan Yazın
            </h2>
          </div>
          <ContactForm />
        </section>
      </div>
    </div>
  );
}
