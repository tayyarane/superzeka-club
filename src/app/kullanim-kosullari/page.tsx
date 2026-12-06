import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";
import {
  BRAND_AGENT_COUNT_LABEL,
  BRAND_DESK_COUNT_LABEL,
  BRAND_SOURCE_COUNT_LABEL,
} from "@/lib/brand-constants";
import { getSiteUrl } from "@/lib/site-url";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Kullanım Koşulları",
  description:
    "SüperZeka.club kullanım koşulları, editoryal içerik sorumluluk sınırı, fikri mülkiyet ve alıntı ilkeleri.",
  alternates: {
    canonical: `${siteUrl}/kullanim-kosullari`,
  },
};

const TERMS_SECTIONS = [
  {
    code: "01",
    title: "Hizmet Kapsamı ve Editoryal Nitelik",
    body: "SüperZeka.club, yapay zeka alanındaki teknik gelişmeleri, araştırmaları ve sektörel haberleri Türkçe olarak derleyen bağımsız bir dijital yayındır. Sitede yer alan tüm haber, analiz, araç değerlendirmesi ve rehberler yalnızca genel bilgilendirme amaçlıdır; hiçbir içerik yatırım, hukuk, tıbbi veya finansal tavsiye niteliği taşımaz.",
  },
  {
    code: "02",
    title: "Yapay Zeka Destekli Yayın Şeffaflığı",
    body: `SüperZeka.club yazı işleri hattı, ${BRAND_SOURCE_COUNT_LABEL} tarayan, doğrulayan ve ${BRAND_DESK_COUNT_LABEL} altında çift katmanlı Türkçe içerik üreten ${BRAND_AGENT_COUNT_LABEL} ile insan yayın kurulu denetiminin hibrit çalışmasına dayanır. Kaynakların doğruluk kontrolü özenle yapılmakla birlikte, hızla değişen teknoloji gündeminde oluşabilecek maddi hatalar bildirildiğinde ivedilikle düzeltilir.`,
  },
  {
    code: "03",
    title: "Fikri Mülkiyet ve Alıntı Kuralları",
    body: "SüperZeka.club'da yayınlanan özgün Türkçe metinler, derlemeler ve editoryal görseller SüperZeka.club'a aittir. Kısa alıntılar, kaynak adı (SüperZeka.club) ve ilgili içeriğin aktif bağlantısı açıkça belirtilmek koşuluyla yapılabilir. İçeriklerin izinsiz olarak toplu kopyalanması, kazınması veya ticari amaçla yeniden yayınlanması yasaktır.",
  },
  {
    code: "04",
    title: "Dış Bağlantılar ve Üçüncü Taraf Hizmetler",
    body: "Haberlerde ve Dizin bölümünde yer alan üçüncü taraf web sitelerine, araştırma makalelerine veya yazılım araçlarına verilen bağlantılar yalnızca okura kolaylık sağlamak içindir. Bu dış sitelerin içerik, fiyatlandırma veya gizlilik uygulamalarından SüperZeka.club sorumlu değildir.",
  },
  {
    code: "05",
    title: "Koşullarda Değişiklik ve İletişim",
    body: "SüperZeka.club, bu kullanım koşullarını güncel mevzuata ve yayın ihtiyaçlarına göre önceden bildirimde bulunmaksızın güncelleyebilir. Güncel metin bu sayfada yayınlandığı tarihten itibaren geçerlidir. Sorularınız ve telif/düzeltme bildirimleriniz için iletisim@superzeka.club adresine ulaşabilirsiniz.",
  },
];

export default function KullanimKosullariPage() {
  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Başlık */}
      <header className="border-b border-[var(--grid-line)] px-6 py-10 sm:px-10 sm:py-14">
        <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
          <FileText className="h-3.5 w-3.5" />
          <span>KULLANIM KOŞULLARI</span>
        </div>
        <h1 className="mt-3 max-w-3xl font-display text-3xl font-bold tracking-[-0.04em] leading-[1.06] text-[var(--text-primary)] sm:text-5xl">
          Sade, Açık ve Okur Odaklı Kullanım Koşulları.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
          SüperZeka.club web sitesini ve Haftalık Z Raporu bültenini kullanarak aşağıdaki temel
          yayın ve kullanım ilkelerini kabul etmiş sayılırsınız.
        </p>
        <p className="mt-4 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
          SON GÜNCELLEME: ARALIK 2026
        </p>
      </header>

      {/* Maddeler */}
      <section className="divide-y divide-[var(--grid-line)]">
        {TERMS_SECTIONS.map((item) => (
          <div
            key={item.code}
            className="grid grid-cols-1 gap-4 px-6 py-8 sm:px-10 md:grid-cols-12 md:gap-8"
          >
            <div className="md:col-span-4">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                MADDE {item.code}
              </span>
              <h2 className="mt-1.5 font-display text-xl font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                {item.title}
              </h2>
            </div>
            <div className="md:col-span-8">
              <p className="text-sm leading-[1.78] text-[var(--text-secondary)] sm:text-[15px]">
                {item.body}
              </p>
            </div>
          </div>
        ))}
      </section>

      {/* Alt Not */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-6 sm:px-10">
        <p className="text-sm text-[var(--text-secondary)]">
          Telif, alıntı veya düzeltme bildirimleri için{" "}
          <a
            href="mailto:iletisim@superzeka.club"
            className="font-mono text-xs font-semibold text-[var(--text-primary)] underline decoration-[var(--accent)] underline-offset-4"
          >
            iletisim@superzeka.club
          </a>{" "}
          adresine yazabilirsiniz.
        </p>
        <Link
          href="/gizlilik-politikasi"
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)] hover:underline"
        >
          Gizlilik Politikası →
        </Link>
      </div>
    </div>
  );
}
