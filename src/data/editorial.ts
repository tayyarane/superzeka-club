import { AudienceLevel, LiveTickerItem } from "@/types/content";

export const liveTickerItems: LiveTickerItem[] = [
  {
    id: "tk-1",
    label: "CANLI NABIZ",
    headline: "4B Yerel Muhakeme Modelleri İnternetsiz Çalışıyor",
    time: "09:15",
    source: "ArXiv / HF",
    href: "/nabiz/yerel-cihazlarda-calisan-yeni-nesil-muhakeme-modelleri-yayinlandi",
  },
  {
    id: "tk-2",
    label: "CANLI NABIZ",
    headline: "Türk AI Girişimlerine Son Çeyrekte 14 Tohum Yatırım",
    time: "11:40",
    source: "Startups.watch",
    href: "/nabiz/turkiye-yapay-zeka-girisimleri-2026-son-ceyrek-yatirim-raporu",
  },
  {
    id: "tk-3",
    label: "CANLI NABIZ",
    headline: "Tarayıcı Ajanları İçin Ajan İzin Manifestosu Yayında",
    time: "13:05",
    source: "W3C / Cloudflare",
    href: "/nabiz/tarayici-ajanlari-icin-acik-guvenlik-standardi-duyuruldu",
  },
  {
    id: "tk-4",
    label: "CANLI NABIZ",
    headline: "128 GB Birleşik Bellekli Masaüstü AI Kutuları 100W Altında",
    time: "14:20",
    source: "MLPerf",
    href: "/nabiz/yeni-nesil-masa-ustu-ai-hizlandirici-kartlar-ve-enerji-verimliligi",
  },
  {
    id: "tk-5",
    label: "CANLI NABIZ",
    headline: "Sesten-Sese Türkçe Canlı Çeviride 280 ms Gecikme Eşiği Aşıldı",
    time: "16:05",
    source: "AudioBench",
    href: "/nabiz/sesli-gercek-zamanli-ceviri-modelleri-turkcede-insan-dogalligina-ulasti",
  },
];

export interface HeroBlockItem {
  index: string;
  tag: string;
  title: string;
  excerpt: string;
  meta: string;
  href: string;
  cta: string;
}

export interface HeroLevelConfig {
  id: AudienceLevel;
  label: string;
  code: string;
  eyebrow: string;
  headline: string;
  headlineAccent: string;
  subcopy: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  visualImage: string;
  visualCode: string;
  visualCaption: string;
  telemetry: { label: string; value: string }[];
  featuredBlocks: [HeroBlockItem, HeroBlockItem, HeroBlockItem];
}

export const heroLevelConfigs: Record<AudienceLevel, HeroLevelConfig> = {
  everyone: {
    id: "everyone",
    label: "Herkes İçin",
    code: "MOD 01",
    eyebrow: "SADE ANLATIM • GÜNLÜK HAYAT VE AKILCI PRATİKLER",
    headline: "Yapay zeka teknik jargon değil,",
    headlineAccent: "günlük zaman kazancıdır.",
    subcopy:
      "Mutfak bütçesini 2 dakikada planlamak, kira sözleşmesindeki gizli maddeyi yakalamak veya cebindeki telefonda ücretsiz çeviri yapmak. Herkesin bugün uygulayabileceği duru rehberler.",
    primaryCta: {
      label: "Günün Hayat Taktiğini Aç",
      href: "/atolye/mutfak-ve-aylik-butceni-2-dakikada-yapay-zekaya-planlat",
    },
    secondaryCta: {
      label: "Türkçe Puanlı Araçlar",
      href: "/dizin",
    },
    visualImage: "/images/editorial-hero.jpg",
    visualCode: "FIG. 01 / ARCHIVAL EDITION",
    visualCaption: "Günlük yaşam için sadeleştirilmiş editoryal yapay zeka rehberleri.",
    telemetry: [
      { label: "OKUMA DİLİ", value: "Jargonsuz Türkçe" },
      { label: "UYGULAMA", value: "2 – 5 Dakika" },
      { label: "MALİYET", value: "Ücretsiz Araçlar" },
    ],
    featuredBlocks: [
      {
        index: "01",
        tag: "GÜNLÜK HAYAT • 2 DK",
        title: "Mutfak ve Aylık Bütçeni 2 Dakikada Planlat",
        excerpt:
          "Dolaptaki malzemeleri ziyan etmeden 5 akşamlık yemek planı ve reyon sıralı market listesi çıkaran zahmetsiz sistem.",
        meta: "Herkes İçin • Hazır Prompt Dahil",
        href: "/atolye/mutfak-ve-aylik-butceni-2-dakikada-yapay-zekaya-planlat",
        cta: "Rehberi Uygula",
      },
      {
        index: "02",
        tag: "BELGE OKURYAZARLIĞI",
        title: "Kira Sözleşmesi ve Sağlık Raporunu 3 Soruda Çöz",
        excerpt:
          "Kişisel bilgilerini gizleyerek sayfalarca hukuk veya tıp metnindeki riskli maddeleri saniyeler içinde sade Türkçeye çevir.",
        meta: "Gizlilik Korumalı • 5 Dakika",
        href: "/atolye/karmasik-pdf-ve-sozlesmeleri-3-soruda-coz",
        cta: "3 Altın Soruyu Gör",
      },
      {
        index: "03",
        tag: "CEBİNDEKİ AI • MANŞET",
        title: "İnternetsiz Çalışan Akıllı Telefon Modelleri Çağı",
        excerpt:
          "Kişisel notlarını hiçbir buluta yollamadan uçak modunda bile özetleyen yeni nesil 2.4 GB açık modeller.",
        meta: "Sade Anlatım • 4 dk okuma",
        href: "/nabiz/yerel-cihazlarda-calisan-yeni-nesil-muhakeme-modelleri-yayinlandi",
        cta: "Sade Özeti Oku",
      },
    ],
  },
  maker: {
    id: "maker",
    label: "Genç Üretici",
    code: "MOD 02",
    eyebrow: "ATÖLYE MASASI • FİKİRDEN CANLI ÜRÜNE 1 GÜNDE",
    headline: "Sadece tüketme,",
    headlineAccent: "hafta sonunda kendi aracını yayınla.",
    subcopy:
      "Lise ve üniversite öğrencileri ile bağımsız üreticiler için: sıfır sunucu maliyetiyle mini web uygulamaları, kampüs araçları ve kişisel sınav koçları kurmanın adım adım haritası.",
    primaryCta: {
      label: "1 Günde Mini Uygulama",
      href: "/atolye/sifir-kodla-1-gunde-kendi-mini-uygulamanini-yayina-al",
    },
    secondaryCta: {
      label: "Bugün Ne Ürettim Vitrini",
      href: "/kulup",
    },
    visualImage: "/images/editorial-agents.jpg",
    visualCode: "FIG. 02 / MAKER DESK",
    visualCaption: "Fikirden Cloudflare canlı URL'ine uzanan modüler üretim disiplini.",
    telemetry: [
      { label: "HEDEF SÜRE", value: "1 Cumartesi (4–6 Sa)" },
      { label: "ALTYAPI", value: "$0 Cloudflare Pages" },
      { label: "YAYIN AĞI", value: "100+ Kaynak • 12 Ajan" },
    ],
    featuredBlocks: [
      {
        index: "01",
        tag: "GENÇ ÜRETİCİ MASASI",
        title: "Sıfır Kodla 1 Günde Mini Uygulamanı Yayına Al",
        excerpt:
          "Tek problemi çözen kampüs veya yurt aracını AI kod editörüyle kur, GitHub + Cloudflare üzerinden ücretsiz dünyaya aç.",
        meta: "Başlangıç • Adım Adım Yol Haritası",
        href: "/atolye/sifir-kodla-1-gunde-kendi-mini-uygulamanini-yayina-al",
        cta: "Üretime Başla",
      },
      {
        index: "02",
        tag: "AKTİF ÖĞRENME SİSTEMİ",
        title: "Kendi Ders Notlarından 7/24 Sınav Koçu Kur",
        excerpt:
          "400 sayfa slaytı pasif okumak yerine Sokratik sorular soran ve yanlışlarından Anki kartı üreten kişisel sistem.",
        meta: "Ücretsiz Araçlar • 25 Dakika",
        href: "/atolye/kendi-ders-notlarindan-7-24-calisan-akilli-calisma-asistani-kur",
        cta: "Sistemi Kur",
      },
      {
        index: "03",
        tag: "TÜRKİYE EKOSİSTEMİ",
        title: "Dikey Ajanlarla Global Gelir Üreten 14 Yeni Yerli Girişim",
        excerpt:
          "Genel sohbet botu yerine e-ihracat, gümrük ve hukuk akışlarını çözen 3-5 kişilik ekiplerin oyun planı.",
        meta: "Girişim Analizi • 5 dk okuma",
        href: "/nabiz/turkiye-yapay-zeka-girisimleri-2026-son-ceyrek-yatirim-raporu",
        cta: "Raporu İncele",
      },
    ],
  },
  technical: {
    id: "technical",
    label: "Derin Analiz",
    code: "MOD 03",
    eyebrow: "MİMARİ ANALİZ • BENCHMARK, API EKONOMİSİ VE EDGE ÇIKARIM",
    headline: "Süs yok, pazarlama yok:",
    headlineAccent: "token ekonomisi ve sistem mimarisi.",
    subcopy:
      "4-bit dinamik kuantizasyon, WebRTC 280 ms native ses boru hatları, MCP adaptörleri ve birleşik bellekli yerel çıkarım donanımları. Mühendisler ve teknik kurucular için derin saha notları.",
    primaryCta: {
      label: "Edge 4B Mimari Analizi",
      href: "/nabiz/yerel-cihazlarda-calisan-yeni-nesil-muhakeme-modelleri-yayinlandi?mod=teknik",
    },
    secondaryCta: {
      label: "Açık Ağırlıklı Dizin",
      href: "/dizin",
    },
    visualImage: "/images/editorial-edge.jpg",
    visualCode: "FIG. 03 / SILICON & LATENCY",
    visualCaption: "AWQ/FP8 kuantizasyon, KV-cache sıkıştırma ve bellek bant genişliği sınırları.",
    telemetry: [
      { label: "4B Q4 HIZI", value: "88 – 135 tok/sn" },
      { label: "SES GECİKMESİ", value: "280 ms p50" },
      { label: "API TASARRUFU", value: "%65 Hibrit Router" },
    ],
    featuredBlocks: [
      {
        index: "01",
        tag: "EDGE ÇIKARIM • AWQ + FP8",
        title: "4B Hibrit SSM-Transformer Modellerde KV-Cache Sıkıştırma",
        excerpt:
          "64K bağlamda %58 daha düşük bellek tüketimi, RLVR ile %34 kısalan düşünme zinciri ve router katmanı maliyet hesabı.",
        meta: "Apache 2.0 • 2.42 GB • TypeScript Örneği",
        href: "/nabiz/yerel-cihazlarda-calisan-yeni-nesil-muhakeme-modelleri-yayinlandi?mod=teknik",
        cta: "Teknik Raporu Aç",
      },
      {
        index: "02",
        tag: "DONANIM • 512 GB/S BANT",
        title: "128 GB Birleşik Bellekli Masaüstü Kutular vs Bulut API",
        excerpt:
          "Decode aşaması bellek bant genişliği hesabı, MoE aktif parametre avantajı ve 5–10 kişilik ekipler için 4 aylık ROI.",
        meta: "85W–110W • vLLM / llama.cpp",
        href: "/nabiz/yeni-nesil-masa-ustu-ai-hizlandirici-kartlar-ve-enerji-verimliligi?mod=teknik",
        cta: "Maliyet Hesabını Gör",
      },
      {
        index: "03",
        tag: "GÜVENLİK • OWASP LLM01",
        title: "Tarayıcı Ajanları İçin Capability-Token & agent-policy.json",
        excerpt:
          "DOM veri düzlemi ile kontrol düzlemi izolasyonu, WebAuthn onay kapısı ve indirect prompt injection savunması.",
        meta: "W3C Taslak • JSON Şeması",
        href: "/nabiz/tarayici-ajanlari-icin-acik-guvenlik-standardi-duyuruldu?mod=teknik",
        cta: "Şemayı İncele",
      },
    ],
  },
};

export interface PromptLabScenario {
  id: string;
  label: string;
  code: string;
  recommendedModel: string;
  subtitle: string;
  paramLabel: string;
  paramOptions: string[];
  toneLabel: string;
  toneOptions: string[];
  buildPrompt: (param: string, tone: string) => string;
}

export const promptLabScenarios: PromptLabScenario[] = [
  {
    id: "budget",
    label: "Bütçe Planla",
    code: "LAB-01",
    recommendedModel: "Ücretsiz LLM (Claude / Gemini / ChatGPT)",
    subtitle: "Haftalık mutfak ve ev harcamasını tek mesajda sıfır israfla düzenle.",
    paramLabel: "Hane Yapısı",
    paramOptions: ["Tek Kişi / Öğrenci", "2 Kişilik Ev", "4 Kişilik Aile"],
    toneLabel: "Öncelik",
    toneOptions: ["Ekonomik & Pratik", "Yüksek Proteinli", "30 Dakikada Hazır"],
    buildPrompt: (param, tone) =>
      `Hane yapımız: ${param}. Ana önceliğimiz: ${tone}.\n\nŞu an evde bulunan temel malzemeler: [EVDEKİ MALZEMELERİ YAZ, örn. mercimek, tavuk, patates, yoğurt]. Sevmediğimiz / tüketmediğimiz: [YOKSA BOŞ BIRAK].\n\nBana hafta içi 5 akşam için gerçekçi bir ev yemeği planı çıkar. Altına yalnızca eksik ürünleri "Manav", "Kasap/Şarküteri" ve "Market" reyonlarına ayırarak tahmini TL bütçesiyle listele. Tek bir israf önleme tüyosu ekle.`,
  },
  {
    id: "app-idea",
    label: "Uygulama Fikri Üret",
    code: "LAB-02",
    recommendedModel: "Claude 4.5 Sonnet / Cursor",
    subtitle: "Hafta sonunda tek başına yayına alabileceğin gerçekçi mini ürün kapsamı çıkar.",
    paramLabel: "Hedef Kitle",
    paramOptions: ["Üniversite Öğrencileri", "KOBİ / Esnaf", "Serbest Çalışanlar"],
    toneLabel: "Kapsam",
    toneOptions: ["1 Günde MVP ($0 Maliyet)", "Telegram Botu", "Next.js Mini Web Aracı"],
    buildPrompt: (param, tone) =>
      `Hedef kitle: ${param}. Teslim formatı: ${tone}.\n\nBana klişe "sohbet botu" olmayan, tek bir can sıkıcı günlük problemi net biçimde çözen 3 mikro yazılım fikri üret.\nHer fikir için şunları somut yaz:\n1) Çözdüğü 1 cümlelik gerçek dert\n2) İlk sürümde (v0.1) olması gereken en fazla 3 ekran/özellik\n3) İlk 20 kullanıcıyı ücretsiz nereden bulacağım\n4) Projeyi başlatmak için AI kod editörüne vereceğim tek paragraflık mimari özet.`,
  },
  {
    id: "code-review",
    label: "Kod İncele",
    code: "LAB-03",
    recommendedModel: "Claude 4.5 Sonnet / DeepSeek R2",
    subtitle: "Kibar övgüler olmadan gerçek güvenlik, edge-case ve performans açıklarını yakala.",
    paramLabel: "İnceleme Odağı",
    paramOptions: ["Güvenlik & Doğrulama", "Performans & Bellek", "Mimari & Okunabilirlik"],
    toneLabel: "Çıktı Biçimi",
    toneOptions: ["Kıdemli Mühendis Özeti", "Satır Satır Diff", "Üretim Öncesi Checklist"],
    buildPrompt: (param, tone) =>
      `Aşağıdaki kodu acımasız ama yapıcı bir Principal Engineer gözüyle incele.\nBirincil odak: ${param}.\nİstediğim çıktı biçimi: ${tone}.\n\nKESİN KURAL: "Güzel yazılmış" gibi boş övgüler yazma. Yalnızca gerçek üretim risklerini, gözden kaçan uç durumları (edge-case) ve gereksiz karmaşıklığı önem sırasına göre listele. Her bulgunun altına doğrudan uygulanabilir temiz kod düzeltmesini ekle.\n\n[KODU BURAYA YAPIŞTIR]`,
  },
  {
    id: "contract",
    label: "Sözleşme Çöz",
    code: "LAB-04",
    recommendedModel: "Claude / NotebookLM (Kişisel veri silinmiş)",
    subtitle: "Kira, iş veya abonelik sözleşmesindeki aleyhine maddeleri alıntıyla çıkar.",
    paramLabel: "Belge Türü",
    paramOptions: ["Kira Kontratı", "Freelance / İş Sözleşmesi", "Abonelik & Gizlilik"],
    toneLabel: "Derinlik",
    toneOptions: ["30 Saniyelik Risk Özeti", "Madde Madde Çapraz Kontrol", "Karşı Tarafa Sorulacaklar"],
    buildPrompt: (param, tone) =>
      `Belge türü: ${param}. Analiz derinliği: ${tone}.\n(Not: TC, IBAN ve açık adres bilgileri metinden çıkarılmıştır.)\n\nBu metni dikkatlice incele ve:\n1) Benim aleyhime tek taraflı ceza, otomatik yenileme veya belirsiz yükümlülük içeren maddeleri BİREBİR madde numarasıyla alıntıla.\n2) Hukuki jargonu günlük sade Türkçeye çevir.\n3) İmza atmadan önce revize istemem gereken en kritik 3 noktayı kibar bir talep metniyle yaz.\n\n[BELGE METNİNİ BURAYA YAPIŞTIR]`,
  },
  {
    id: "study-coach",
    label: "Ders Koçu",
    code: "LAB-05",
    recommendedModel: "NotebookLM / Gemini 2.5 Pro",
    subtitle: "Pasif özet okumayı bırak; aktif hatırlama (Active Recall) ile kalıcı öğren.",
    paramLabel: "Sınav / Hedef",
    paramOptions: ["Üniversite Vize/Final", "YKS / Sayısal", "Teknik Mülakat"],
    toneLabel: "Yöntem",
    toneOptions: ["Sokratik Tek Tek Soru", "Tuzak 5 Soru Testi", "Anki TSV Bilgi Kartı"],
    buildPrompt: (param, tone) =>
      `Hedefim: ${param}. Çalışma yöntemim: ${tone}.\n\nYalnızca aşağıda paylaşacağım ders notlarına sadık kalarak benim kişisel sınav koçum ol. Asla notlar dışında uydurma bilgi ekleme.\nKurallar:\n- Her turda tek bir kavramsal soru sor.\n- Eksik veya yanlış cevap verirsem doğrudan doğruyu söyleme; 1 cümlelik yönlendirici ipucu verip tekrar denememi iste.\n- 5 tur sonunda en zayıf olduğum 2 alt başlığı tek paragrafta özetle.\n\n[DERS NOTLARINI BURAYA YAPIŞTIR]`,
  },
];
