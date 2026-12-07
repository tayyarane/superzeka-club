export interface AtolyeReelStep {
  stepNumber: "01" | "02" | "03";
  title: string;
  detail: string;
  promptPreview: string;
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
export const REEL_DURATION_FRAMES = 1500; // 50 saniye @ 30fps

export const DEFAULT_ATOLYE_REEL_PROPS: AtolyeReelProps = {
  slug: "ornek-atolye-rehberi",
  track: "Günlük Hayat",
  durationLabel: "60 SANİYE",
  hookBadge: "02 ATÖLYE • 60 SANİYEDE ÖĞREN",
  hookHeadline: "Uzun PDF ve Raporları 3 Adımda Net Aksiyon Planına Çevir",
  hookSubline: "Çeviri kokmayan, doğrudan kopyalanabilir Türkçe prompt akışı.",
  steps: [
    {
      stepNumber: "01",
      title: "Belgeyi Önce Çerçevele",
      detail:
        "Modelden tüm metni özetlemesini isteme; rolünü, hedef kararını ve çıkaracağı tablo başlıklarını en başta netleştir.",
      promptPreview:
        'Bu belgeyi kıdemli bir analist gibi incele. Yalnızca [KARAR KONUSU] için kritik 5 bulguyu ve 3 riski çıkar.',
      captionLine: "Adım 01 • Rol ve hedef karar en başta tanımlanır.",
    },
    {
      stepNumber: "02",
      title: "Sayıları Kaynağa Kilitle",
      detail:
        "Halüsinasyonu sıfırlamak için her maddenin yanına sayfa veya bölüm referansı eklet, belgede yoksa 'belirtilmemiş' yazdır.",
      promptPreview:
        "Her sayısal verinin yanına [BÖLÜM/SAYFA] ekle. Metinde geçmeyen hiçbir tahmini tamamlama.",
      captionLine: "Adım 02 • Kaynaksız tahmin kapısı kilitlenir.",
    },
    {
      stepNumber: "03",
      title: "Tek Ekran Aksiyon Listesi Al",
      detail:
        "Son adımda çıktıyı sorumlu kişi, ilk 48 saatlik adım ve beklenen etki sütunlarıyla 5 maddelik eylem listesine dönüştür.",
      promptPreview:
        "Bulguları 'Adım | Ne Yapılacak | Beklenen Etki' tablosu olarak en fazla 5 satırda özetle.",
      captionLine: "Adım 03 • Okumak yerine hemen uygulanabilir plan.",
    },
  ],
  ctaUrl: "SüperZeka.club/atolye",
  ctaHeadline: "Tam Rehber ve Hazır Promptlar Sitede",
  ctaSubline: "100+ birincil kaynak • Sıfır gürültü • Türkçe AI Atölyesi",
};
