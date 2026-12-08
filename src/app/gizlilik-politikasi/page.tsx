import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";
import { buildSubpageMetadata } from "@/lib/seo-metadata";

export const metadata: Metadata = buildSubpageMetadata({
  path: "/gizlilik-politikasi",
  title: "Gizlilik Politikası ve KVKK Aydınlatma Metni",
  description:
    "SüperZeka.club gizlilik politikası, 6698 sayılı KVKK aydınlatma özeti, bülten e-posta güvenliği ve çerez ilkeleri.",
});

const PRIVACY_SECTIONS = [
  {
    code: "01",
    title: "Minimum Veri İlkesi: Hangi Verileri Topluyoruz?",
    body: "SüperZeka.club'ı okumak için üyelik açmanız veya kişisel veri paylaşmanız gerekmez. Yalnızca gönüllü olarak 'Haftalık Z Raporu' bültenine kayıt olduğunuzda e-posta adresinizi, /iletisim formunu doldurduğunuzda ise ilettiğiniz ad, e-posta ve mesaj içeriğini kaydederiz. Makale okuma sayaçları tamamen anonim sayısal artıştır; IP adresi, cihaz parmak izi veya kişisel okuma profili tutulmaz.",
  },
  {
    code: "02",
    title: "Çerezler ve Yerel Depolama (Cookies & localStorage)",
    body: "SüperZeka.club üzerinde üçüncü parti reklam ağları, yeniden hedefleme pikselleri veya davranışsal takip çerezleri kullanılmaz. Tarayıcınızın yerel depolamasında (localStorage) yalnızca tercih ettiğiniz aydınlık/koyu tema ayarı ve bülten kaydınızı tamamladıysanız çubuğu tekrar göstermeme bilgisi saklanır.",
  },
  {
    code: "03",
    title: "Verilerin Kullanım Amacı ve Saklama Güvenliği",
    body: "Bülten e-posta adresleri yalnızca haftalık editoryal özetin gönderimi amacıyla kullanılır; hiçbir koşulda üçüncü taraflarla paylaşılmaz, satılmaz veya kiralanmaz. Veriler Supabase bulut veritabanında şifreli aktarım (TLS) ve satır düzeyinde erişim politikalarıyla (RLS) korunur.",
  },
  {
    code: "04",
    title: "KVKK Madde 11 Kapsamındaki Haklarınız",
    body: "6698 sayılı Kişisel Verilerin Korunması Kanunu uyarınca kişisel verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, düzeltilmesini veya silinmesini isteme hakkına sahipsiniz. Bültenden ayrılmak veya kayıtlı verilerinizin tamamen silinmesini talep etmek için iletisim@superzeka.club adresine yazmanız yeterlidir; talebiniz en geç 72 saat içinde sonuçlandırılır.",
  },
];

export default function GizlilikPolitikasiPage() {
  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Başlık */}
      <header className="border-b border-[var(--grid-line)] px-6 py-10 sm:px-10 sm:py-14">
        <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
          <Lock className="h-3.5 w-3.5" />
          <span>GİZLİLİK POLİTİKASI &amp; KVKK</span>
        </div>
        <h1 className="mt-3 max-w-3xl font-display text-3xl font-bold tracking-[-0.04em] leading-[1.06] text-[var(--text-primary)] sm:text-5xl">
          Takip Pikselisiz, Reklam Çerezisiz Şeffaf Gizlilik Politikası.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
          Uzun ve anlaşılmaz metinlerin arkasına saklanmıyoruz. SüperZeka.club üzerinde hangi
          verilerin neden işlendiğini ve kontrolün nasıl sizde kaldığını açıkça özetliyoruz.
        </p>
        <p className="mt-4 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
          SON GÜNCELLEME: ARALIK 2026
        </p>
      </header>

      {/* Maddeler */}
      <section className="divide-y divide-[var(--grid-line)]">
        {PRIVACY_SECTIONS.map((item) => (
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
          KVKK başvuruları ve veri silme talepleri için doğrudan{" "}
          <a
            href="mailto:iletisim@superzeka.club"
            className="font-mono text-xs font-semibold text-[var(--text-primary)] underline decoration-[var(--accent)] underline-offset-4"
          >
            iletisim@superzeka.club
          </a>{" "}
          adresine ulaşabilirsiniz.
        </p>
        <Link
          href="/kullanim-kosullari"
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)] hover:underline"
        >
          Kullanım Koşulları →
        </Link>
      </div>
    </div>
  );
}
