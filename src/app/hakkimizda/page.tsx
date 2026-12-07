import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Layers, Radar, ShieldCheck } from "lucide-react";
import { getPublicEditorialRoster } from "@/lib/content-service";
import { EditorialRosterBand } from "@/components/EditorialRosterBand";
import {
  BRAND_AGENT_COUNT_LABEL,
  BRAND_DESK_COUNT_LABEL,
  BRAND_SOURCE_COUNT_LABEL,
} from "@/lib/brand-constants";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Hakkımızda — Gürültüsüz Yapay Zeka Gazeteciliği",
  description: `SüperZeka.club nedir, nasıl çalışır? ${BRAND_SOURCE_COUNT_LABEL}tan çapraz doğrulama, ${BRAND_AGENT_COUNT_LABEL} ve ${BRAND_DESK_COUNT_LABEL} ile Sade Anlatım / Derin Analiz yaklaşımımız.`,
  alternates: {
    canonical: `${siteUrl}/hakkimizda`,
  },
};

const PILLARS = [
  {
    code: "01",
    icon: Radar,
    title: `${BRAND_SOURCE_COUNT_LABEL} taraması`,
    body: "OpenAI, Google DeepMind, Hugging Face, MIT, Stanford HAI, Nature, arXiv, NVIDIA, a16z ve Sequoia gibi birincil teknik ve akademik yayınlar düzenli olarak taranır; çeviri kirliliği ve dedikodu elenir.",
  },
  {
    code: "02",
    icon: ShieldCheck,
    title: "Çok Katmanlı Doğrulama",
    body: "Hiçbir başlık ham hâliyle yayına girmez. Doğrulama masamız boş PR şişirmelerini eler; Genel Yayın Yönetmeni yalnızca gerçekten somut etkisi olan gelişmeleri ilgili uzman masaya atar.",
  },
  {
    code: "03",
    icon: Layers,
    title: "Tek Haberde İki Derinlik",
    body: "Her dosya tek tıkla geçiş yapılabilen iki katmanda hazırlanır: günlük etkiyi jargonsuz anlatan Sade Anlatım ile mimari, pazar ve strateji arka planını inceleyen Derin Analiz.",
  },
];

export default async function HakkimizdaPage() {
  const roster = await getPublicEditorialRoster();

  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Başlık */}
      <header className="border-b border-[var(--grid-line)] px-6 py-10 sm:px-10 sm:py-14">
        <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
          <span className="h-2 w-2 bg-[var(--accent)]" />
          <span>HAKKIMIZDA • SÜPERZEKA.CLUB</span>
        </div>
        <h1 className="mt-3 max-w-3xl font-display text-3xl font-bold tracking-[-0.04em] leading-[1.06] text-[var(--text-primary)] sm:text-5xl">
          Yapay Zeka Gündeminde Gürültüyü Susturan Bağımsız Türkçe Yayın.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
          SüperZeka.club, her gün yüzlerce abartılı başlıkla dolup taşan yapay zeka dünyasında
          okurun vaktine saygı duymak için kuruldu. Klik tuzağından uzak, doğrulanmış ve hem genel
          okura hem teknik ekiplere aynı netlikte hitap eden yeni nesil bir yayın inşa ediyoruz.
        </p>
      </header>

      {/* 12 Ajanlı Editoryal Kadro Bandı */}
      {roster.length > 0 && (
        <section className="border-b border-[var(--grid-line)]">
          <EditorialRosterBand agents={roster} variant="banner" />
        </section>
      )}

      {/* 3 Temel Sütun */}
      <section className="grid grid-cols-1 divide-y divide-[var(--grid-line)] border-b border-[var(--grid-line)] md:grid-cols-3 md:divide-x md:divide-y-0">
        {PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.code} className="p-6 sm:p-8">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                  YAKLAŞIM {item.code}
                </span>
                <Icon className="h-4 w-4 text-[var(--text-muted)]" />
              </div>
              <h2 className="mt-3 font-display text-xl font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                {item.title}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.body}
              </p>
            </div>
          );
        })}
      </section>

      {/* Alt Yönlendirmeler */}
      <section className="grid grid-cols-1 divide-y divide-[var(--grid-line)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <div className="p-6 sm:p-10">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            EDİTORYAL ŞEFFAFLIK
          </span>
          <h3 className="mt-2 font-display text-xl font-bold text-[var(--text-primary)]">
            Künye &amp; Yayın İlkelerimiz
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {BRAND_AGENT_COUNT_LABEL} ve {BRAND_DESK_COUNT_LABEL} ile çalışan yazı işleri
            kadromuzun rol dağılımını, doğrulama ilkelerimizi ve düzeltme taahhüdümüzü inceleyin.
          </p>
          <Link
            href="/kunye"
            className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)] hover:underline"
          >
            <span>Künyeyi İncele</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="p-6 sm:p-10">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            SPONSORLUK &amp; GERİ BİLDİRİM
          </span>
          <h3 className="mt-2 font-display text-xl font-bold text-[var(--text-primary)]">
            Ekiple İletişime Geçin
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            Marka iş birlikleri, Haftalık Z Raporu bülten sponsorlukları veya kaynak önerileriniz
            için bize doğrudan yazabilirsiniz.
          </p>
          <Link
            href="/iletisim"
            className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)] hover:underline"
          >
            <span>İletişim Sayfası</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
