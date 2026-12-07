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

// Sıkı Reels / TikTok Ritmi: 4s Kanca + 3×7.5s Adımlar + 4s CTA = 30.5 sn (915 kare @ 30fps)
export const HOOK_DURATION_FRAMES = 120; // 4.0 sn
export const STEP_DURATION_FRAMES = 225; // 7.5 sn
export const OUTRO_DURATION_FRAMES = 120; // 4.0 sn
export const REEL_DURATION_FRAMES =
  HOOK_DURATION_FRAMES + STEP_DURATION_FRAMES * 3 + OUTRO_DURATION_FRAMES; // 915 kare (30.5 sn)

export const DEFAULT_ATOLYE_REEL_PROPS: AtolyeReelProps = {
  slug: "ornek-atolye-rehberi",
  track: "Günlük Hayat",
  durationLabel: "30 SANİYE",
  hookBadge: "02 ATÖLYE • 30 SANİYEDE ÖĞREN",
  hookHeadline: "Uzun PDF Raporlarını 3 Adımda Aksiyon Planına Çevir",
  hookSubline: "Doğrudan kopyalanabilir, çeviri kokmayan Türkçe akış.",
  steps: [
    {
      stepNumber: "01",
      title: "Önce Hedefi Çerçevele",
      detail: "Modelden tüm metni özetlemesini isteme, rolünü ve karar başlığını netleştir.",
      cardKind: "prompt",
      promptPreview:
        "Bu belgeyi analist gibi oku ve yalnızca [KARAR KONUSU] için 5 kritik bulguyu yaz.",
      actionTags: ["Rol Tanımı", "Kısa Çıktı", "Net Hedef"],
      captionLine: "Rol ve karar hedefi en başta verilir.",
    },
    {
      stepNumber: "02",
      title: "Sayıları Kaynağa Kilitle",
      detail: "Her verinin yanına sayfa numarası eklet, belgede yoksa tahmin yaptırma.",
      cardKind: "workflow",
      actionTags: ["Sayfa Referansı", "Sıfır Tahmin", "Hızlı Teyit"],
      workflowNote: "Kaynakta geçmeyen sayı veya tarihler 'belirtilmemiş' olarak işaretlenir.",
      captionLine: "Halüsinasyon kapısı sayfa referansıyla kilitlenir.",
    },
    {
      stepNumber: "03",
      title: "Tek Ekran Eylem Listesi Al",
      detail: "Son adımda bulguları ilk 48 saatlik somut aksiyon tablosuna dönüştür.",
      cardKind: "prompt",
      promptPreview:
        "Bulguları 'Adım | Ne Yapılacak | Beklenen Etki' tablosu olarak 5 satırda özetle.",
      actionTags: ["5 Satır Tablo", "48 Saat Planı", "Hemen Uygula"],
      captionLine: "Okumak yerine hemen uygulanabilir plan çıkar.",
    },
  ],
  ctaUrl: "SüperZeka.club/atolye",
  ctaHeadline: "Tam Rehber ve Hazır Promptlar Sitede",
  ctaSubline: "100+ birincil kaynak • Sıfır gürültü • Türkçe AI Atölyesi",
};
