import Link from "next/link";
import { ArrowUpRight, Building2, CheckCircle2 } from "lucide-react";

const PILLARS = [
  "Departman Bazlı Uygulamalı AI Atölyesi",
  "Veri Gizliliği & Yerel Model Kurulumu",
  "Özel Ajan İş Akışı & Prompt Kütüphanesi",
];

export function CorporateWorkshopCta() {
  return (
    <section
      aria-label="Kurumsal AI Atölyesi ve Danışmanlık"
      className="border-t border-[var(--grid-line)] bg-[var(--bg-surface)]"
    >
      <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <div className="p-6 sm:p-10 lg:col-span-8">
          <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Building2 className="h-3.5 w-3.5" />
            <span>KURUMSAL EĞİTİM &amp; DANIŞMANLIK • B2B</span>
          </div>

          <h2 className="mt-3 font-display text-2xl font-bold tracking-[-0.03em] leading-[1.08] text-[var(--text-primary)] sm:text-3xl">
            Şirketiniz İçin Kurumsal AI Atölyesi &amp; Danışmanlık
          </h2>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Teorik slaytlar yerine ekibinizin gerçek iş süreçlerine özel, aynı gün çıktı üreten
            uygulamalı yapay zeka atölyeleri tasarlıyoruz. Yazılım, ürün, pazarlama ve operasyon
            ekipleriniz için güvenli kurulum ve ölçülebilir verimlilik akışları kuruyoruz.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {PILLARS.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1.5 border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[10.5px] text-[var(--text-primary)]"
              >
                <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                <span>{item}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 bg-[var(--bg-canvas)] p-6 sm:p-10 lg:col-span-4">
          <div>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              FORMAT &amp; KAPSAM
            </span>
            <p className="mt-2 font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Yarım Günlük Ekip Sprinti veya Aylık Danışmanlık
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              İstanbul yerinde veya tüm Türkiye/Avrupa için canlı çevrimiçi uygulamalı oturumlar.
            </p>
          </div>

          <Link
            href="/iletisim?konu=kurumsal-ai-atolyesi"
            className="inline-flex w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors"
          >
            <span>Kurumsal Program &amp; Teklif Al</span>
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
