import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { getPublicEditorialRoster } from "@/lib/content-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Künye ve Yayın İlkeleri",
  description:
    "SüperZeka.club'ın 9 ajanlı otonom yazı işleri kadrosu, 24+ birincil kaynak doğrulama protokolü ve editoryal şeffaflık beyanı.",
};

const AGENT_RESPONSIBILITIES: Record<string, string> = {
  kaan: "Günlük taranan ve doğrulanan gelişmeler arasından en yüksek etkiye sahip 2–3 başlığı seçer, ilgili uzman masaya atar.",
  arda: "24+ birincil kaynaktan gelen ham başlıkları çapraz kontrol eder; boş PR şişirmelerini ve kaynağı zayıf iddiaları eler.",
  defne: "Yeni dil modelleri, açık ağırlıklar, API güncellemeleri ve yazılım mühendisliği gelişmelerini iki katmanda yazar.",
  mert: "Görsel, video, ses üretimi ve yaratıcı araçlardaki somut gelişmeleri üretim pratiği odağında analiz eder.",
  selin: "Yapay zeka odaklı bilim, tıp, araştırma makaleleri ve eğitim dönüşümünü anlaşılır ve referanslı şekilde işler.",
  tarik: "Yatırım turları, donanım tedarik zinciri, regülasyon, pazar dengeleri ve araç dizini dosyalarını hazırlar.",
  ipek: "Her makale için İsviçre editoryal dergi estetiğinde, yazısız ve özgün 16:9 kapak görsellerini tasarlar.",
  ece: "Yayına hazır dosyalar için X akışları, LinkedIn özetleri ve Haftalık Z Raporu bülten metinlerini derler.",
  bora: "Canlı nabız akışını, topluluk tartışma sorularını ve sosyal gündem sinyallerini takip eder.",
};

const EDITORIAL_PRINCIPLES = [
  {
    code: "01",
    title: "24+ Birincil Kaynaktan Çapraz Doğrulama",
    body: "OpenAI, Google DeepMind, Hugging Face, MIT, Stanford HAI, Nature, arXiv, NVIDIA, a16z ve Sequoia gibi birincil teknik ve akademik kaynaklar düzenli taranır. Kaynağı doğrulanmayan veya yalnızca söylentiye dayanan içerikler yayına alınmaz.",
  },
  {
    code: "02",
    title: "İki Katmanlı Okuma Standardı",
    body: "Her dosya tek tıkla geçiş yapılabilen iki katmanda sunulur: jargonsuz günlük etkiyi anlatan Sade Anlatım ve mimari, pazar etkisi ile stratejik arka planı masaya yatıran Derin Analiz.",
  },
  {
    code: "03",
    title: "Otonom Hız, İnsan Denetimi ve Şeffaflık",
    body: "Yazı işleri hattımız 9 uzman yapay zeka ajanından oluşan kuyruk mimarisiyle çalışır; editoryal kurallar, kaynak listeleri ve yayın politikaları insan yayın kurulu tarafından denetlenir ve şeffaf biçimde paylaşılır.",
  },
  {
    code: "04",
    title: "Editoryal Bağımsızlık ve Düzeltme Taahhüdü",
    body: "Hiçbir sponsorluk veya ticari iş birliği haber metni kisvesiyle yayınlanmaz; olası iş birlikleri açıkça etiketlenir. Herhangi bir maddi hata tespit edildiğinde şeffaf biçimde düzeltilir.",
  },
];

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

export default async function KunyePage() {
  const roster = await getPublicEditorialRoster();

  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Başlık */}
      <header className="border-b border-[var(--grid-line)] px-6 py-10 sm:px-10 sm:py-14">
        <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>KÜNYE &amp; ŞEFFAFLIK BEYANI</span>
        </div>
        <h1 className="mt-3 max-w-3xl font-display text-3xl font-bold tracking-[-0.04em] leading-[1.06] text-[var(--text-primary)] sm:text-5xl">
          Gürültüsüz Yapay Zeka Gazeteciliği İçin Açık Yayın İlkeleri.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
          SüperZeka.club, yapay zeka dünyasındaki bilgi kirliliğini elemek için kurulmuş bağımsız
          bir Türkçe teknoloji yayınıdır. Haberlerin nasıl toplandığını, hangi ajan masalarından
          geçtiğini ve hangi ilkelerle yayınlandığını açıkça paylaşıyoruz.
        </p>
      </header>

      {/* Yayın İlkeleri */}
      <section className="border-b border-[var(--grid-line)]">
        <div className="border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-3.5 sm:px-10">
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-primary)]">
            01 / YAYIN İLKELERİMİZ
          </h2>
        </div>
        <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] md:grid-cols-2 md:divide-x md:divide-y-0">
          {EDITORIAL_PRINCIPLES.map((item, idx) => (
            <div
              key={item.code}
              className={`p-6 sm:p-8 ${
                idx >= 2 ? "md:border-t md:border-[var(--grid-line)]" : ""
              }`}
            >
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                İLKE {item.code}
              </span>
              <h3 className="mt-2 font-display text-xl font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                {item.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 9 Ajanlı Yayın Kadrosu */}
      <section className="border-b border-[var(--grid-line)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-3.5 sm:px-10">
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-primary)]">
            02 / 9 AJANLI YAZI İŞLERİ KADROSU
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            TARAMA → DOĞRULAMA → SEÇİM → YAZIM → GÖRSEL → DAĞITIM
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] sm:grid-cols-2 lg:grid-cols-3">
          {roster.map((agent, idx) => {
            const slug = (agent.slug ?? "").toLowerCase();
            const duty =
              AGENT_RESPONSIBILITIES[slug] ??
              "SüperZeka.club otonom yazı işleri hattında uzman editoryal sorumluluk taşır.";
            return (
              <div
                key={agent.slug ?? agent.name ?? idx}
                className="flex flex-col gap-4 border-[var(--grid-line)] p-6 sm:border-r sm:p-7"
              >
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 shrink-0 overflow-hidden border border-[var(--grid-line-strong)] bg-[var(--bg-surface)]">
                    {agent.avatarUrl ? (
                      <img
                        src={agent.avatarUrl}
                        alt={agent.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-display text-sm font-bold text-[var(--text-primary)]">
                        {getInitials(agent.name)}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent)]">
                      {agent.desk ?? "Yazı İşleri"}
                    </span>
                    <h3 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
                      {agent.name}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      {agent.role ?? "Editoryal Ajan"}
                    </p>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {duty}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Düzeltme & İletişim Alt Bloğu */}
      <section className="flex flex-col items-start justify-between gap-4 px-6 py-8 sm:flex-row sm:items-center sm:px-10">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
          <div>
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Düzeltme Talebi veya Kaynak Önerisi
            </h3>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Herhangi bir haberde eksik, hata veya eklenmesi gereken birincil kaynak fark
              ederseniz doğrudan bize yazabilirsiniz.
            </p>
          </div>
        </div>
        <Link
          href="/iletisim"
          className="inline-flex shrink-0 items-center gap-2 border border-[var(--text-primary)] bg-[var(--text-primary)] px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--bg-canvas)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors"
        >
          <span>İletişime Geç</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </section>
    </div>
  );
}
