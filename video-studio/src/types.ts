export interface AtolyeReelStep {
  stepNumber: "01" | "02" | "03";
  title: string;
  detail: string;
  cardKind?: "prompt" | "workflow";
  promptPreview?: string;
  actionTags?: string[];
  workflowNote?: string;
  captionLine?: string;
}

export interface AtolyeReelProps extends Record<string, unknown> {
  slug: string;
  track: string;
  durationLabel: string;
  hookBadge: string;
  hookHeadline: string;
  hookSubline: string;
  steps: [AtolyeReelStep, AtolyeReelStep, AtolyeReelStep];
  ctaUrl: string;
  ctaHeadline: string;
  ctaSubline: string;
  audioSrc?: string;
}

export const REEL_FPS = 30;
export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;

// Video Studio v3 — 35 sn Hikaye Ritmi:
// 4.0 sn Hikaye Kancası + 3 × 9.0 sn Aksiyon/Prompt Adımı + 4.0 sn CTA = 35.0 sn (1050 kare @ 30fps)
export const HOOK_DURATION_FRAMES = 120; // 4.0 sn
export const STEP_DURATION_FRAMES = 270; // 9.0 sn
export const OUTRO_DURATION_FRAMES = 120; // 4.0 sn
export const REEL_DURATION_FRAMES =
  HOOK_DURATION_FRAMES + STEP_DURATION_FRAMES * 3 + OUTRO_DURATION_FRAMES; // 1050 kare (35.0 sn)

export const DEFAULT_ATOLYE_REEL_PROPS: AtolyeReelProps = {
  slug: "ornek-atolye-rehberi",
  track: "Günlük Hayat",
  durationLabel: "35 SANİYE",
  hookBadge: "02 ATÖLYE • 35 SANİYELİK HİKAYE",
  hookHeadline: "Dağınık PDF Raporlarını 3 Adımda Karar Masasına Çevir",
  hookSubline: "Kendi bilgisayarında çalışan, sıfır çeviri kokulu Türkçe akış.",
  steps: [
    {
      stepNumber: "01",
      title: "Araç Zincirini Kur",
      detail: "Önce belgeyi okuyacak model ile çıktı şablonunu tek bir akışta birleştir.",
      cardKind: "workflow",
      actionTags: ["PDF Girdisi", "Rol Tanımı", "Temiz Akış"],
      workflowNote: "Raporu doğrudan yapıştırmak yerine hedef soruyu en başa kilitle.",
      captionLine: "Önce araçların rolü ve hedef soru netleştirilir.",
    },
    {
      stepNumber: "02",
      title: "Sistem Promptunu Çalıştır",
      detail: "Sayısal iddiaları sayfa numarasına kilitleyen Türkçe sistem istemini kullan.",
      cardKind: "prompt",
      promptPreview:
        "Bu belgeyi analist gibi oku ve yalnızca [KARAR KONUSU] için 5 kritik bulguyu sayfa numarasıyla yaz.",
      actionTags: ["Sayfa Referansı", "Sıfır Tahmin", "Hızlı Teyit"],
      captionLine: "Halüsinasyon kapısı sayfa referansıyla kilitlenir.",
    },
    {
      stepNumber: "03",
      title: "Gerçek Çıktıyı Teslim Al",
      detail: "Bulguları ilk 48 saatte uygulanacak 5 satırlık net eylem tablosuna dönüştür.",
      cardKind: "workflow",
      actionTags: ["5 Satır Tablo", "48 Saat Planı", "Hemen Uygula"],
      workflowNote: "Ortaya çıkan tabloyu ekibinle paylaş veya sonraki raporlara şablon yap.",
      captionLine: "Okumak yerine hemen uygulanabilir gerçek çıktı alınır.",
    },
  ],
  ctaUrl: "SüperZeka.club/atolye",
  ctaHeadline: "Tam Hikaye ve Hazır Promptlar Sitede",
  ctaSubline: "100+ birincil kaynak • 12 uzman ajan • Türkçe AI Atölyesi",
};
