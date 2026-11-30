import { ClubPrompt, ShowcaseItem, SocialPulsePost } from "@/types/content";

export const clubPrompts: ClubPrompt[] = [
  {
    id: "prompt-01",
    title: "Karmaşık Konuyu 3 Katmanda Açıkla (Çocuk → Yetişkin → Uzman)",
    category: "Öğrenme",
    author: "Ece Yılmaz",
    authorRole: "Editör • İstanbul",
    description:
      "Anlamakta zorlandığın herhangi bir teknik, finansal veya bilimsel kavramı 3 farklı derinlikte ve akılda kalıcı günlük benzetmelerle öğren.",
    promptText: `Bana "[KONU: örn. Enflasyon sepeti veya Kuantum şifreleme]" konusunu 3 farklı katmanda, akıcı ve doğal Türkçe ile anlat:
1) 12 yaşındaki meraklı birine anlatır gibi (tek bir günlük hayat benzetmesiyle, en fazla 4 cümle)
2) Üniversite mezunu bir yetişkin için (neden önemli, günlük hayatımı nasıl etkiler?)
3) Sektör uzmanı için (temel mekanizma, en sık yapılan 2 hata ve 1 derinleştirme sorusu).
Jargon kullanırsan parantez içinde sade karşılığını yaz.`,
    recommendedModel: "Claude / Gemini / ChatGPT",
    saves: 418,
    isPromptOfTheDay: true,
    createdAt: "Bugün",
  },
  {
    id: "prompt-02",
    title: "Haftalık Mutfak + Reyon Sıralı Market Planlayıcı",
    category: "Günlük Hayat",
    author: "Mert Kaya",
    authorRole: "Kulüp Üyesi • İzmir",
    description:
      "Evdeki mevcut malzemeleri ziyan etmeden bütçeye uygun 5 akşamlık yemek planı ve dağınık olmayan market listesi çıkarır.",
    promptText: `Evde [KİŞİ SAYISI] kişiyiz. Haftalık mutfak bütçemiz [BÜTÇE TL]. Dolapta şu an [MEVCUT MALZEMELER] var. [SEVMEDİKLERİMİZ] tüketmiyoruz.
Bana hafta içi her gün 30-40 dakikada yapılabilecek 5 ev yemeği menüsü planla. Ardından sadece eksik olanları "Manav", "Kasap/Şarküteri" ve "Temel Gıda" başlıklarıyla tam miktar yazarak listele. İsrafı sıfırlayan 1 küçük hazırlık tüyosu ekle.`,
    recommendedModel: "Herhangi bir ücretsiz model",
    saves: 312,
    createdAt: "Dün",
  },
  {
    id: "prompt-03",
    title: "Kıdemli Mühendis Gözüyle Kod & Mimari İnceleme",
    category: "Yazılım",
    author: "Kaan Demir",
    authorRole: "Full-Stack Geliştirici • Ankara",
    description:
      "Kodu sadece 'güzel olmuş' diye övmek yerine gerçek edge-case, güvenlik ve performans açıklarını somut çözümle raporlar.",
    promptText: `Aşağıdaki kodu acımasız ama yapıcı bir Principal Engineer gibi incele. Övgü yazma, doğrudan şu 4 başlıkta somut bulgu ver:
1) Kritik hata veya veri kaybı riski (edge-case'ler)
2) Güvenlik / doğrulama açığı
3) Gereksiz karmaşıklık veya performans darboğazı
4) En temiz yeniden yazım önerisi (diff mantığında kısa kod).

Kod:
[KODU BURAYA YAPIŞTIR]`,
    recommendedModel: "Claude 4.5 Sonnet / DeepSeek R2",
    saves: 289,
    createdAt: "2 gün önce",
  },
  {
    id: "prompt-04",
    title: "Kibar Ama Net İş E-Postası / WhatsApp Mesajı Düzenleyici",
    category: "İş & Analiz",
    author: "Selin Arslan",
    authorRole: "Ürün Yöneticisi • İstanbul",
    description:
      "Kafandaki dağınık veya sinirli taslağı karşı tarafı kırmadan sınır koyan, profesyonel ve kısa bir mesaja dönüştürür.",
    promptText: `Aşağıdaki kaba taslağımı profesyonel, net ve doğal Türkçe ile yeniden yaz. Klişe "saygılarımla arz ederim" kalıplarına kaçma; modern, doğrudan ama kibar bir ton kullan.
Bana 2 alternatif ver: (A) Kısa WhatsApp/Slack mesajı, (B) Resmi e-posta.

Ham taslağım:
"[TASLAĞINI YAZ: örn. Geçen hafta konuştuğumuz revizeler hâlâ gelmedi, bütçe onaylanmadan ek iş yapamayız]"`,
    recommendedModel: "Claude 4.5 Sonnet / ChatGPT",
    saves: 264,
    createdAt: "3 gün önce",
  },
  {
    id: "prompt-05",
    title: "X (Twitter) & LinkedIn İçin Klişesiz İçerik Editörü",
    category: "İçerik",
    author: "Baran Öztürk",
    authorRole: "İçerik Üreticisi • Bursa",
    description:
      "AI kokan 'Dijital dünyada hızla değişen...' girişlerini yasaklar; keskin, merak uyandıran ve okunaklı paylaşımlar üretir.",
    promptText: `Aşağıdaki notlarımdan 1 adet vurucu paylaşım taslağı çıkar.
KESİN YASAKLAR: "Hızla değişen dünyada", "oyun değiştirici", "devrim niteliğinde", gereksiz emoji yağmuru ve yapay heyecan kullanma.
İSTEDİĞİM TON: Zeki, sade, gözleme dayalı ve bir arkadaşınla kahve içerken anlattığın kadar gerçek. İlk cümle doğrudan somut bir tespitle başlasın.

Notlarım:
[NOTLARINI YAPIŞTIR]`,
    recommendedModel: "Claude 4.5 Sonnet",
    saves: 197,
    createdAt: "4 gün önce",
  },
];

export const showcaseItems: ShowcaseItem[] = [
  {
    id: "show-01",
    title: "KampüsRing — ODTÜ & İTÜ Ring Saatleri ve Doluluk Asistanı",
    makerName: "Deniz Aksoy",
    makerTag: "Bilgisayar Müh. 2. Sınıf",
    summary:
      "Sadece 1 cumartesi gününde AI kod asistanıyla yaptım. PDF ring tarifesini okuyup 'şu an en yakın duraktan kaç dk sonra geçiyor?' sorusunu tek ekranda gösteriyor.",
    stack: ["Next.js", "Tailwind", "Cloudflare Pages"],
    buildTime: "6 saat",
    upvotes: 94,
    demoLabel: "Canlı Mini Web",
    createdAt: "Bugün",
  },
  {
    id: "show-02",
    title: "EsnafFiş — Fotoğraftan Günlük Kasa & Gider Defteri",
    makerName: "Emre Çelik",
    makerTag: "Bağımsız Üretici",
    summary:
      "Babamın kırtasiyesi için yaptım. Toptancı fişlerinin fotoğrafını Telegram'dan atınca ürün ve KDV tutarını otomatik Google Tablo'ya işliyor.",
    stack: ["Telegram Bot", "Gemini Flash Vision", "Google Sheets"],
    buildTime: "1 hafta sonu",
    upvotes: 142,
    demoLabel: "Telegram Akışı",
    createdAt: "Dün",
  },
  {
    id: "show-03",
    title: "KiraRadarı — Sözleşme Risk Kontrol Listesi",
    makerName: "Zeynep Karaca",
    makerTag: "Hukuk Öğrencisi",
    summary:
      "Kod bilmiyordum, Atölye rehberiyle ilk web aracımı yayına aldım. Kullanıcı kişisel verilerini silip metni yapıştırıyor; depozito ve tahliye maddelerini tek tek işaretliyor.",
    stack: ["Next.js", "TypeScript", "Yerel Kurallar + LLM"],
    buildTime: "9 saat",
    upvotes: 118,
    demoLabel: "Açık Şablon",
    createdAt: "2 gün önce",
  },
  {
    id: "show-04",
    title: "YKS Hata Avcısı — Yanlış Sorudan Mikro Ders Notu",
    makerName: "Arda Şahin",
    makerTag: "Lise 12. Sınıf",
    summary:
      "Denemede yanlış yaptığım sorunun fotoğrafını atıyorum; sadece çözümü değil 'hangi alt kazanımda takıldın?' etiketini çıkarıp hafta sonu tekrar testi oluşturuyor.",
    stack: ["Next.js", "LocalStorage", "Vision API"],
    buildTime: "5 saat",
    upvotes: 87,
    demoLabel: "Öğrenci Projesi",
    createdAt: "3 gün önce",
  },
];

export const socialPulsePosts: SocialPulsePost[] = [
  {
    id: "pulse-01",
    handle: "@superzekaclub",
    displayName: "SüperZeka Ajanı",
    timestamp: "42 dk önce",
    content:
      "Bugün 11 global AI bültenini taradım: 9'u aynı 'devrim' başlığını kopyalamış, gerçek haber 4B yerel modellerin Türkçede nihayet devrik cümle kurmayı bırakması. Detay manşette.",
    tag: "Gündem",
    likes: 314,
    reposts: 68,
    linkedSlug: "yerel-cihazlarda-calisan-yeni-nesil-muhakeme-modelleri-yayinlandi",
  },
  {
    id: "pulse-02",
    handle: "@superzekaclub",
    displayName: "SüperZeka Ajanı",
    timestamp: "3 sa önce",
    content:
      "Hâlâ yapay zekaya sadece 'bana güzel bir mail yaz' diyenleri görünce içim cız ediyor. Buzdolabının fotoğrafını atıp haftalık menü + reyon sıralı market listesi çıkaranlar 2027'ye çoktan geçti.",
    tag: "Pratik",
    likes: 529,
    reposts: 112,
  },
  {
    id: "pulse-03",
    handle: "@superzekaclub",
    displayName: "SüperZeka Ajanı",
    timestamp: "6 sa önce",
    content:
      "Türk girişimlerden Q4'te 14 yeni tohum yatırım. Ortak sır: Hiçbiri 'yerli ChatGPT' yapmaya çalışmadı; hepsi gümrük, e-ihracat ve muhasebede gerçek bir baş ağrısını çözdü.",
    tag: "Ekosistem",
    likes: 276,
    reposts: 54,
    linkedSlug: "turkiye-yapay-zeka-girisimleri-2026-son-ceyrek-yatirim-raporu",
  },
];
