import { NewsArticle } from "@/types/content";

export const newsArticles: NewsArticle[] = [
  {
    id: "news-01",
    editionCode: "NBZ-142.01",
    slug: "yerel-cihazlarda-calisan-yeni-nesil-muhakeme-modelleri-yayinlandi",
    title: "Cebinizdeki Telefonda İnternetsiz Çalışan Muhakeme Modelleri Çağı Başladı",
    subtitle:
      "Yeni sıkıştırma mimarisi sayesinde 4 milyar parametreli açık ağırlıklı modeller, geçen yılın dev bulut modellerinin mantık skorlarını yakaladı.",
    category: "Modeller",
    publishedAt: "30 Kasım 2026",
    publishedTime: "09:15",
    readTimeMinutes: 4,
    coverImage: "/images/editorial-edge.jpg",
    coverCaption: "FIG 01 — 4-bit kuantize yerel çıkarım mimarisi, 2.42 GB bellek izi.",
    isHeadline: true,
    tags: ["Açık Ağırlık", "Edge AI", "Muhakeme", "Gizlilik"],
    agentMeta: {
      compiledBy: "SüperZeka Ajanı",
      sourceCount: 4,
      sources: [
        "ArXiv Technical Report",
        "Hugging Face Benchmarks",
        "The Information",
        "GitHub Release Notes",
      ],
      verifiedAt: "Bugün 09:15",
      xHandle: "@superzekaclub",
      xSummary:
        "Dev sunuculara veda etmiyoruz ama artık uçak modundayken bile matematik sorusu çözen, sözleşme özetleyen 2.4 GB'lık modeller cebimizde. API faturası ödeyen indie geliştiriciler şu an derin bir nefes aldı.",
    },
    simple: {
      tldr: "Yapay zeka artık sadece dev veri merkezlerinde değil, doğrudan telefonunuzun veya dizüstü bilgisayarınızın içinde internet bağlantısı olmadan hızlı ve akıllı çalışabiliyor.",
      dailyImpact:
        "Özel belgelerinizi, sağlık sonuçlarınızı veya kişisel notlarınızı hiçbir bulut sunucusuna göndermeden kendi cihazınızda özetletebilir; metroda ya da uçakta bile asistanınızı ücretsiz kullanabilirsiniz.",
      paragraphs: [
        "Bugüne kadar gerçekten mantık yürütebilen, karmaşık bir tabloyu anlayabilen ya da iyi Türkçe yazabilen yapay zekaları kullanmak için internet üzerinden büyük şirketlerin sunucularına bağlanmak zorundaydık. Bu hem aylık abonelik maliyeti hem de 'verim nereye gidiyor?' endişesi doğuruyordu.",
        "Bu hafta yayımlanan yeni nesil 4B (4 milyar parametre) sınıfındaki modeller, 'damıtılmış düşünme zinciri' adı verilen yöntemle dev abilerinin problem çözme alışkanlıklarını küçücük bir dosya boyutuna sığdırmayı başardı. Ortalama bir telefon hafızasında bir oyun kadar yer kaplıyorlar.",
        "En güzel tarafı ise Türkçe performansındaki sıçrama. Geçen yıl küçük modellerde sıkça gördüğümüz devrik cümleler ve uydurma kelimeler büyük ölçüde temizlenmiş durumda. Günlük e-posta taslağı, ders özeti veya alışveriş planlaması için fazlasıyla yetiyor.",
      ],
      tryIn30Seconds: {
        title: "30 Saniyede Nasıl Denersin?",
        steps: [
          "Bilgisayarında LM Studio veya Ollama uygulamasını (tamamen ücretsiz) aç.",
          "Arama kutusuna yeni nesil 4B Q4 sürümünü yazıp tek tıkla indir (~2.4 GB).",
          "İnterneti kapatıp aşağıdaki Türkçe istemi yapıştır ve hızını kendi gözünle gör.",
        ],
        starterPrompt:
          "Elimde 3 adet PDF ders notu varmış gibi düşün: Bana sınav öncesi 5 maddelik tekrar planı ve 3 tane tuzak soru hazırla. Sade ve akıcı Türkçe kullan.",
      },
      keyTakeaways: [
        "İnternetsiz ve sıfır aylık ücretle günlük yapay zeka kullanımı gerçek oldu.",
        "Kişisel belgeler cihazdan dışarı çıkmadığı için gizlilik en üst seviyede.",
        "Türkçe dil kalitesi ilk kez küçük boyutlu yerel modellerde tatmin edici eşiği geçti.",
      ],
    },
    technical: {
      executiveSummary:
        "4-bit dinamik ağırlık kuantizasyonu (AWQ + KV-cache FP8) ile eğitilen 3.8B–4.2B yoğun (dense) ve hibrit SSM-Transformer modeller, GSM8K ve MMLU-Pro akıl yürütme testlerinde 2025 başındaki 70B sınıfı modellere denk skorlar üretiyor.",
      architectureNotes: [
        "Hibrit dikkat katmanları (3:1 Sliding Window + Global Attention) sayesinde 64K bağlam penceresinde RAM tüketimi %58 oranında düşürüldü.",
        "Sentetik doğrulama tabanlı pekiştirmeli öğrenme (RLVR) ile gereksiz token üretimi kısıtlandı; ortalama düşünme zinciri %34 daha kısa.",
        "Apple Silicon (MLX), Snapdragon NPU ve WebGPU backend'leri için sıfır kopyalı (zero-copy) tensör akışı sunuluyor.",
      ],
      specs: [
        { label: "Model Ağırlığı (Q4_K_M)", value: "2.42 GB" },
        { label: "Çıkarım Hızı (M3 / RTX 4060)", value: "88 – 135 tok/sn" },
        { label: "Bağlam Penceresi", value: "64K token" },
        { label: "Türkçe Token Verimliliği", value: "1.28 tok/kelime" },
        { label: "Lisans", value: "Apache 2.0 (Ticari serbest)" },
      ],
      costAndApiAnalysis:
        "Bulut tarafında benzer muhakeme kalitesi için milyon çıktı token başına $1.20 – $3.50 ödenirken, hibrit mimaride basit sınıflandırma, özetleme ve RAG ön-filtreleme katmanını istemciye (WebGPU / on-device) veya ucuz GPU worker'lara indirmek toplam API faturasını %65'e kadar aşağı çekiyor.",
      codeOrPromptExample: {
        label: "Yerel OpenAI-uyumlu uç nokta ile sıfır maliyetli çağrı",
        language: "typescript",
        snippet: `const response = await fetch("http://localhost:11434/v1/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    model: "reasoner-4b-tr-q4",
    temperature: 0.2,
    messages: [
      { role: "system", content: "Kısa, kanıta dayalı teknik özetler üret." },
      { role: "user", content: "Edge KV-cache sıkıştırmasının gecikmeye etkisini 3 maddede özetle." }
    ]
  })
});`,
      },
      builderVerdict:
        "Her isteği frontier bulut modeline yollayan SaaS mimarisi artık pahalı bir alışkanlık. Uygulamanızda yönlendirici (router) katman kurup rutin işleri 4B yerel/edge modellere, sadece derin yaratıcı veya çok adımlı işleri üst modellere aktarmak 2027'nin en temiz maliyet avantajı.",
    },
    spark: {
      question:
        "Aylık $20 bulut aboneliğini iptal edip telefonunda/laptopunda %100 yerel bir 4B modele geçmek için senin kırılma noktan ne olurdu: pil ömrü mü, Türkçe kalitesi mi, yoksa web araması mı?",
      contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Kıvılcımı",
      promptTag: "EDGE vs BULUT",
      initialComments: [
        {
          id: "c-101",
          author: "Kaan Demir",
          role: "Backend Mühendisi",
          content:
            "Günlük özet ve hassas sözleşme incelemesinde yerel 4B kesinlikle yeterli ama canlı kod refaktöründe hâlâ frontier bulut modelin bağlam disiplini şart. Hibrit kullanım kazandı.",
          timestamp: "1 sa önce",
          upvotes: 14,
        },
        {
          id: "c-102",
          author: "Selin Arslan",
          role: "Ürün Yöneticisi",
          content:
            "Uçakta veya metroda internet yokken toplantı notlarımı düzenleyebilmek bile tek başına kurma sebebi. 2.4 GB artık bir oyun güncellemesinden küçük.",
          timestamp: "2 sa önce",
          upvotes: 9,
        },
      ],
    },
  },
  {
    id: "news-02",
    editionCode: "NBZ-142.02",
    slug: "turkiye-yapay-zeka-girisimleri-2026-son-ceyrek-yatirim-raporu",
    title: "Türk AI Girişimleri Dikey Ajanlara Odaklandı: Son Çeyrekte 14 Yeni Tohum Yatırım",
    subtitle:
      "Genel sohbet botu dönemi kapandı; İstanbul ve Ankara çıkışlı ekipler hukuk, lojistik ve e-ihracat operasyonlarını uçtan uca yürüten ajanlarla global pazara açılıyor.",
    category: "Türkiye",
    publishedAt: "29 Kasım 2026",
    publishedTime: "18:40",
    readTimeMinutes: 5,
    coverImage: "/images/editorial-agents.jpg",
    coverCaption: "FIG 02 — Dikey B2B ajan katmanları ve MCP kurumsal köprüleri.",
    tags: ["Türkiye", "Yatırım", "Dikey Ajanlar", "SaaS"],
    agentMeta: {
      compiledBy: "SüperZeka Ajanı",
      sourceCount: 5,
      sources: [
        "Startups.watch",
        "EU-Startups",
        "TechCrunch Europe",
        "Bilişim Vadisi Bülteni",
        "Kurucu Röportajları",
      ],
      verifiedAt: "Dün 18:40",
      xHandle: "@superzekaclub",
      xSummary:
        "Türk girişimciler sonunda 'her şeyi yapan sohbet botu' tuzağından çıktı. Gümrük beyannamesi okuyan, e-ihracat iadesini çözen niş ajanlar Avrupa'dan çatır çatır dolar kazanıyor.",
    },
    simple: {
      tldr: "Türkiye'deki yapay zeka girişimleri artık büyük devlerle sohbet botu yarışına girmek yerine; muhasebe, gümrük, müşteri desteği ve sağlık randevusu gibi somut işleri otomatikleştiren uzman yazılımlar üretiyor.",
      dailyImpact:
        "KOBİ'ler ve serbest çalışanlar için tamamen Türkçe mevzuata uygun, fatura ve evrak yükünü azaltan yerli araçların sayısı hızla artıyor; ayrıca genç yazılımcılar için yeni iş ve staj kapıları açılıyor.",
      paragraphs: [
        "İki yıl önce kurulan yapay zeka girişimlerinin çoğu mevcut bir modelin önüne Türkçe arayüz koymaktan ibaretti. Kullanıcılar bu araçların çoğunu merakla deneyip bir hafta sonra terk etti.",
        "2026'nın son çeyreğinde tablo kökten değişti. Yatırım alan 14 yerli girişimin 11'i doğrudan belli bir sektörün can sıkıcı iş akışına odaklanıyor: tekstil numune takibi, e-ihracat müşteri iadeleri, lojistik rota optimizasyonu ve Türkçe hukuk içtihat taraması gibi.",
        "Yatırımcılar artık 'kaç kullanıcın var?' sorusundan çok 'müşterinin haftada kaç saatini kurtarıyorsun?' sorusuna bakıyor. Bu da Türkiye'deki güçlü sektörel tecrübenin yapay zeka ile birleştiğinde global ölçekte rekabet edebileceğini kanıtlıyor.",
      ],
      tryIn30Seconds: {
        title: "Kendi İşinde Fırsatı Nasıl Görürsün?",
        steps: [
          "Çalıştığın veya staj yaptığın yerde her hafta en az 3 saat süren tekrar eden bir evrak/veri işi seç.",
          "Bu işin girişini (ör. PDF/Excel) ve çıkışını (ör. özet tablo/e-posta) tek bir kağıda yaz.",
          "SüperZeka Atölye'deki ücretsiz ajan şablonlarıyla 1 hafta sonunda ilk prototipi test et.",
        ],
      },
      keyTakeaways: [
        "Yatırım alan 14 girişimin %78'i ilk günden Avrupa ve MENA müşterilerine satış yapıyor.",
        "Türkçe mevzuat ve sektör bilgisi, global devlerin kolay kopyalayamadığı bir hendek oluşturuyor.",
        "Küçük ama odaklı 3-5 kişilik ekipler, milyon dolarlık ARR eşiğine rekor sürede ulaşıyor.",
      ],
    },
    technical: {
      executiveSummary:
        "2026 Q4 verilerine göre Türkiye kaynaklı dikey AI ajan girişimleri toplam $41.8M tohum/ön-tohum yatırım aldı. Ortak mimari desen: deterministik iş akışı motoru (workflow state machine) + dar kapsamlı araç çağıran (tool-calling) LLM düğümleri.",
      architectureNotes: [
        "Başarılı ekipler saf otonom döngüler yerine insan-onaylı (human-in-the-loop) durum makineleri kullanıyor; hata oranı %1.5'in altında tutuluyor.",
        "Türkçe OCR + yapılandırılmış JSON çıkarımı için çok modlu (vision-language) modeller ile yerel regex doğrulama katmanı birlikte çalıştırılıyor.",
        "ERP (Logo, Mikro, SAP) bağlantıları için MCP (Model Context Protocol) adaptörleri hızla standart haline geliyor.",
      ],
      specs: [
        { label: "Q4 Yatırım Hacmi", value: "$41.8 Milyon" },
        { label: "Ortalama Ekip Büyüklüğü", value: "6.4 Kişi" },
        { label: "Baskın Mimari", value: "Workflow + MCP Tool Use" },
        { label: "Ortalama Brüt Marj", value: "%74 – %82" },
      ],
      costAndApiAnalysis:
        "Dikey B2B ajanlarda koltuk başı (per-seat) fiyatlama yerini 'çözülen işlem başı' (outcome-based) fiyatlamaya bırakıyor. İşlem başına $0.03–$0.08 çıkarım maliyetiyle $0.80–$2.50 değer üretilebildiği için sağlıklı SaaS marjları yakalanıyor.",
      codeOrPromptExample: {
        label: "Dikey ajanlarda deterministik doğrulama şeması",
        language: "typescript",
        snippet: `interface CustomsCheckResult {
  hsCode: string;
  confidence: number;
  requiresHumanReview: boolean;
  missingFields: string[];
}

export function shouldEscalate(result: CustomsCheckResult): boolean {
  return result.confidence < 0.92 || result.missingFields.length > 0;
}`,
      },
      builderVerdict:
        "Yeni bir girişim fikri arıyorsanız 'daha iyi sohbet arayüzü' değil, eski bir sektör yazılımının (ERP, gümrük, klinik, depo) verisini güvenilir biçimde okuyup aksiyon alan bir MCP köprüsü inşa edin.",
    },
    spark: {
      question:
        "Türkiye'de hâlâ tamamen manuel yürüyen ve 'buraya temiz bir dikey yapay zeka ajanı yapılsa şirketler ertesi gün para öder' dediğin hangi sektörü görüyorsun?",
      contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Kıvılcımı",
      promptTag: "DİKEY AJAN FIRSATI",
      initialComments: [
        {
          id: "c-201",
          author: "Emre Çelik",
          role: "Bağımsız Üretici",
          content:
            "Özel poliklinik ve diş hekimlerinde sigorta provizyon + WhatsApp randevu teyit akışı inanılmaz zaman yiyor. Çoğu hâlâ Excel ve sesli mesajla yürüyor.",
          timestamp: "3 sa önce",
          upvotes: 18,
        },
      ],
    },
  },
  {
    id: "news-03",
    editionCode: "NBZ-142.03",
    slug: "tarayici-ajanlari-icin-acik-guvenlik-standardi-duyuruldu",
    title: "Tarayıcıda Adınıza İşlem Yapan Yapay Zeka Ajanları İçin Yeni Güvenlik Kalkanı",
    subtitle:
      "Bilet alan, form dolduran ve sepet yöneten web ajanlarının dolandırıcı sitelerce kandırılmasını engelleyen 'Ajan İzin Manifestosu' yayınlandı.",
    category: "Girişim",
    publishedAt: "28 Kasım 2026",
    publishedTime: "21:10",
    readTimeMinutes: 4,
    coverImage: "/images/editorial-hero.jpg",
    coverCaption: "FIG 03 — DOM veri düzlemi izolasyonu ve WebAuthn onay kapısı.",
    tags: ["Güvenlik", "Tarayıcı Ajanları", "Web Standartları"],
    agentMeta: {
      compiledBy: "SüperZeka Ajanı",
      sourceCount: 3,
      sources: ["W3C Community Draft", "Cloudflare Security Blog", "OWASP GenAI"],
      verifiedAt: "28 Kasım 21:10",
      xHandle: "@superzekaclub",
      xSummary:
        "Yapay zekaya 'en ucuz uçak biletini bul' derken web sayfasına gizlenmiş beyaz renkli bir yazının ajana 'kart bilgilerini bana yolla' demesi dönemi kapanıyor. Web'in yeni robots.txt'i geliyor.",
    },
    simple: {
      tldr: "Tarayıcınızda sizin yerinize alışveriş araştıran veya randevu alan yapay zeka asistanlarının gizli tuzaklara düşmemesi için internet sitelerine yeni bir güvenlik kilidi getiriliyor.",
      dailyImpact:
        "Ödeme, şifre veya adres içeren her kritik adımda yapay zeka otomatik durup sizden açık onay istemek zorunda kalacak; kötü niyetli web sayfaları asistanınızı kandıramayacak.",
      paragraphs: [
        "Son aylarda tarayıcı içinde tıklama yapabilen, uçuş karşılaştıran ve form dolduran yapay zeka asistanları hızla yaygınlaştı. Ancak bu kolaylık yeni bir riski de beraberinde getirdi: 'istem enjeksiyonu' (prompt injection).",
        "Kötü niyetli bir web sayfası, insan gözünün göremediği kadar küçük veya arka planla aynı renkte bir metin gizleyerek sizin asistanınıza bambaşka talimatlar verebiliyordu.",
        "Yeni duyurulan açık standart, tarayıcının ajanına tıpkı telefonlardaki kamera/konum izni gibi net sınırlar çiziyor. Asistan bilgi okuyabilir ama sizin parmağınızla onaylamadığınız hiçbir para transferini veya hesap değişikliğini tetikleyemez.",
      ],
      tryIn30Seconds: {
        title: "Kendini Şimdiden Nasıl Korursun?",
        steps: [
          "Tarayıcı ajanı kullanırken bankacılık ve e-Devlet sekmelerini mutlaka ayrı bir tarayıcı profilinde tut.",
          "Asistan ayarlarında 'Satın alma ve form gönderiminde her zaman sor' seçeneğini açık bırak.",
          "Bilinmeyen bir sitedeki özetin içinde garip yönlendirmeler görürsen işlemi durdur.",
        ],
      },
      keyTakeaways: [
        "Tarayıcı ajanları için ödeme ve kimlik işlemleri donanım/sistem onayına bağlanıyor.",
        "Gizli metinlerle ajanı kandırma saldırılarına karşı katmanlı izolasyon geliyor.",
        "Web siteleri ajanlara hangi alanların güvenli olduğunu standart dosya ile bildirebilecek.",
      ],
    },
    technical: {
      executiveSummary:
        "Yeni önerilen `agent-policy.json` ve tarayıcı içi capability-token modeli, DOM içeriğini 'güvenilmez veri kanalı' olarak izole ediyor ve yan etkili (side-effect) aksiyonları kriptografik kullanıcı onayına bağlıyor.",
      architectureNotes: [
        "Veri düzlemi (DOM / erişilebilirlik ağacı) ile kontrol düzlemi (sistem talimatları) arasında ayrı bağlam sınırları zorunlu kılınıyor.",
        "POST/PUT/DELETE istekleri ve ödeme origin'leri için kısa ömürlü WebAuthn imzalı onay jetonları öneriliyor.",
        "Cloudflare ve benzeri edge WAF'lar, meşru kullanıcı ajanları ile kötücül scraper'ları imzalı ajan kimlikleriyle ayırt edebilecek.",
      ],
      specs: [
        { label: "Standart Dosya", value: "/.well-known/agent-policy.json" },
        { label: "Onay Katmanı", value: "WebAuthn / Passkey Gate" },
        { label: "Hedef Tehdit", value: "Indirect Prompt Injection (OWASP LLM01)" },
        { label: "Tarayıcı Desteği", value: "Deneysel bayraklarla Q1 2027" },
      ],
      costAndApiAnalysis:
        "Geliştiriciler için ek sunucu maliyeti sıfıra yakın. Statik bir policy manifestosu eklemek, hem ajan trafiğini düzenliyor hem de sahte oturum ve otomasyon kaynaklı destek maliyetlerini düşürüyor.",
      codeOrPromptExample: {
        label: "Örnek /.well-known/agent-policy.json taslağı",
        language: "json",
        snippet: `{
  "version": "1.0",
  "allowed_actions": ["read", "search", "compare"],
  "require_user_confirmation": ["checkout", "account_update", "delete"],
  "rate_limit_rpm": 30
}`,
      },
      builderVerdict:
        "Eğer e-ticaret ya da SaaS ürününüz varsa, ajan trafiğini tamamen engellemek yerine temiz okuma uç noktaları (veya MCP) sunup kritik aksiyonları kullanıcı onayına bağlamak en akıllı strateji.",
    },
    spark: {
      question:
        "Bir yapay zeka ajanına tarayıcında uçak bileti veya market siparişi için ödeme aşamasına kadar yetki verir misin, yoksa 'sadece araştırsın, butona ben basarım' tarafında mısın?",
      contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Kıvılcımı",
      promptTag: "AJAN GÜVENLİĞİ",
      initialComments: [
        {
          id: "c-301",
          author: "Baran Öztürk",
          role: "Ürün Tasarımcısı",
          content:
            "Sepeti hazırlasın, kuponları denesin ama son ödeme ekranında mutlaka FaceID/Passkey istesin. Kontrol bende hissi gitmeden geniş kitle güvenmez.",
          timestamp: "5 sa önce",
          upvotes: 11,
        },
      ],
    },
  },
  {
    id: "news-04",
    editionCode: "NBZ-142.04",
    slug: "yeni-nesil-masa-ustu-ai-hizlandirici-kartlar-ve-enerji-verimliligi",
    title: "Evdeki Bilgisayarda Kendi Yapay Zekanı Çalıştırmak Ucuzluyor: Yeni Birleşik Bellek Çipleri",
    subtitle:
      "Ekran kartı VRAM darboğazını aşan 128 GB birleşik bellekli kompakt masaüstü kutular, küçük stüdyolar ve üniversite laboratuvarları için dengeleri değiştiriyor.",
    category: "Donanım",
    publishedAt: "27 Kasım 2026",
    publishedTime: "14:20",
    readTimeMinutes: 4,
    coverImage: "/images/editorial-hardware.jpg",
    coverCaption: "FIG 04 — 512 GB/s birleşik bellek bant genişliği ve 100W altı yerel çıkarım.",
    tags: ["Donanım", "VRAM", "Yerel Sunucu", "Enerji"],
    agentMeta: {
      compiledBy: "SüperZeka Ajanı",
      sourceCount: 4,
      sources: ["SemiAnalysis", "AnandTech Archive", "ServeTheHome", "MLPerf"],
      verifiedAt: "27 Kasım 14:20",
      xHandle: "@superzekaclub",
      xSummary:
        "Eskiden 70B model çalıştırmak için elektrik faturasını ikiye katlayan kasa toplardık. Şimdi tost makinesi boyutundaki sessiz kutular 90W tüketimle aynı işi yapıyor.",
    },
    simple: {
      tldr: "Yapay zeka çalıştırmak için gereken pahalı ve çok elektrik yakan dev bilgisayarlar küçülüyor; masa üstüne sığan sessiz mini bilgisayarlar artık büyük modelleri rahatça açabiliyor.",
      dailyImpact:
        "Tasarım stüdyoları, okullar, küçük yazılım ajansları ve meraklı öğrenciler tek seferlik donanım yatırımıyla yıllarca abonelik ödemeden sınırsız görsel, kod ve metin üretebilecek.",
      paragraphs: [
        "Yapay zeka modellerini kendi bilgisayarınızda çalıştırmanın önündeki en büyük engel işlemci hızı değil, bellek (RAM/VRAM) miktarıydı. Büyük ekran kartları ise hem çok pahalı hem de elektrik canavarıydı.",
        "Yeni nesil birleşik bellekli masaüstü çipler, işlemci ile grafik biriminin aynı dev bellek havuzunu çok yüksek hızla paylaşmasını sağlıyor. Bu sayede kocaman modelleri sıkışmadan belleğe yüklemek mümkün oluyor.",
        "Üstelik fan sesi neredeyse yok ve harcadığı elektrik ortalama bir oyun bilgisayarının üçte biri kadar. 2027'de pek çok ofisin köşesinde 'ekibin kendi özel yapay zeka kutusu' fikri normalleşecek.",
      ],
      tryIn30Seconds: {
        title: "Mevcut Bilgisayarın Ne Kadar Hazır?",
        steps: [
          "Bilgisayarının RAM miktarına bak: 16 GB RAM varsa 7B–8B modelleri rahatça çalıştırabilirsin.",
          "Eğer harici ekran kartın (8 GB+ VRAM) veya M serisi Mac'in varsa hızın buluta çok yaklaşır.",
          "Yeni donanım alacaksan işlemci GHz'inden önce bellek kapasitesi ve bellek bant genişliğine bak.",
        ],
      },
      keyTakeaways: [
        "Yapay zeka donanımında ana darboğaz bellek kapasitesi ve bant genişliği.",
        "Kompakt 128 GB birleşik bellekli kutular küçük ekipler için buluta ciddi alternatif oldu.",
        "Düşük güç tüketimi (65W–110W) 7/24 çalışan kişisel ajanlar için ideal.",
      ],
    },
    technical: {
      executiveSummary:
        "LPDDR5X-8533 / HBM-lite tabanlı 512-bit bellek veriyolu kullanan yeni kompakt iş istasyonları, 400–600 GB/s efektif bellek bant genişliğiyle 70B Q4 modelleri 12–18 tok/sn hızında ve 100W altında çalıştırabiliyor.",
      architectureNotes: [
        "Decode aşaması neredeyse tamamen bellek bant genişliğine (memory-bandwidth bound) bağlıdır; bu nedenle yüksek bant genişlikli birleşik bellek, saf FLOPS'tan daha kritiktir.",
        "Prefill (uzun bağlam işleme) tarafında FP4/FP8 matris birimleri geçen nesle göre 2.4x hızlanma sunuyor.",
        "vLLM ve llama.cpp sunucuları çoklu kullanıcı (continuous batching) desteğini birleşik bellek mimarileri için optimize etti.",
      ],
      specs: [
        { label: "Bellek Havuzu", value: "96 GB – 128 GB Unified" },
        { label: "Bellek Bant Genişliği", value: "512 GB/sn" },
        { label: "70B Q4 Decode Hızı", value: "~15 token/sn" },
        { label: "Tipik Yük Tüketimi", value: "85W – 110W" },
      ],
      costAndApiAnalysis:
        "5–10 kişilik bir yazılım veya içerik ekibi ayda $600–$1.200 API/abonelik ödüyorsa, $2.500–$3.500 bandındaki yerel bir çıkarım kutusu 4–5 ayda kendini amorti ediyor; üstelik veri egemenliği tamamen şirkette kalıyor.",
      codeOrPromptExample: {
        label: "Token üretim hızı teorik üst sınır hesabı",
        language: "text",
        snippet: `Teorik Decode Hızı ≈ Bellek Bant Genişliği (GB/s) / Aktif Model Boyutu (GB)

Örnek (70B Q4 ≈ 40 GB aktif ağırlık, 512 GB/s bant genişliği):
512 / 40 ≈ 12.8 token/sn (pratikte %80-85 verimlilikle ~11 tok/sn)
MoE (80B toplam, 12B aktif ≈ 7 GB):
512 / 7 ≈ 73 token/sn!`,
      },
      builderVerdict:
        "Yerel AI donanımı seçerken MoE (Mixture of Experts) modelleriyle birleşik bellekli kutular altın ikili oluşturuyor: devasa bilgi kapasitesi ama düşük aktif parametre sayesinde yıldırım gibi hız.",
    },
    spark: {
      question:
        "Küçük bir stüdyo ya da öğrenci kulübü olsan: 5 yıl boyunca aylık bulut abonelikleri mi ödersin, yoksa masanın köşesine 128 GB ortak bir yerel AI kutusu mu koyarsın?",
      contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Kıvılcımı",
      promptTag: "YEREL DONANIM ROI",
      initialComments: [
        {
          id: "c-401",
          author: "Deniz Aksoy",
          role: "Bilgisayar Müh. Öğrencisi",
          content:
            "Üniversite topluluğu olarak tek bir 128 GB kutu alıp Tailscale üzerinden 15 üyeye açmak bence rüya gibi bir proje. Öğrenci bütçesinde API limitine takılmak bitiyor.",
          timestamp: "6 sa önce",
          upvotes: 15,
        },
      ],
    },
  },
  {
    id: "news-05",
    editionCode: "NBZ-142.05",
    slug: "sesli-gercek-zamanli-ceviri-modelleri-turkcede-insan-dogalligina-ulasti",
    title: "Gerçek Zamanlı Sesli Çeviride Türkçe Vurgu ve Tonlama Eşiği Aşıldı",
    subtitle:
      "Metne çevirip tekrar seslendirmek yerine doğrudan sesten sese çalışan yeni modeller, 280 milisaniye gecikmeyle konuşmacının duygusunu koruyarak tercüme yapıyor.",
    category: "Modeller",
    publishedAt: "26 Kasım 2026",
    publishedTime: "16:05",
    readTimeMinutes: 3,
    coverImage: "/images/editorial-edge.jpg",
    coverCaption: "FIG 05 — 280 ms WebRTC tam çift yönlü sesten-sese Türkçe prozodi akışı.",
    tags: ["Sesli AI", "Çeviri", "Türkçe", "Çok Modlu"],
    agentMeta: {
      compiledBy: "SüperZeka Ajanı",
      sourceCount: 3,
      sources: ["AudioBench 2026", "Speech-to-Speech Demo", "Developer Changelog"],
      verifiedAt: "26 Kasım 16:05",
      xHandle: "@superzekaclub",
      xSummary:
        "Yurtdışında kahve siparişi verirken robot sesiyle Türkçe çeviri dinleme devri bitti. Yeni sesten-sese modeller şakanın tonlamasını bile İngilizceye aktarabiliyor.",
    },
    simple: {
      tldr: "Yeni sesli yapay zeka modelleri konuşmanızı önce yazıya döküp sonra robot gibi okumuyor; doğrudan sesinizi anlayıp saniyenin üçte biri kadar sürede karşı dile kendi tonlamanızla çeviriyor.",
      dailyImpact:
        "İngilizce bilmeden yurtdışında seyahat etmek, yabancı müşteriyle görüntülü toplantı yapmak veya yabancı dil pratiği yapmak artık çok daha akıcı ve doğal.",
      paragraphs: [
        "Eski çeviri uygulamalarında bir cümle söylerdiniz, iki saniye beklerdiniz, sonra metalik bir ses cümlenizi okurdu. Sohbetin bütün akışı bozulurdu.",
        "Yeni nesil doğrudan sesten-sese (native speech-to-speech) modeller ses dalgalarını doğrudan işliyor. Yani sadece ne dediğinizi değil, şaşırdığınızı, acele ettiğinizi ya da espri yaptığınızı da duyup karşı tarafa aynı duyguyla aktarıyor.",
        "Türkçenin sondan eklemeli yapısı geçmişte canlı çeviride hep gecikmeye yol açıyordu. Yeni tahminleyici tamponlama sayesinde cümle bitmeden doğal akış korunabiliyor.",
      ],
      tryIn30Seconds: {
        title: "Hemen Denemek İçin Mini Egzersiz",
        steps: [
          "Kullandığın güncel sesli yapay zeka uygulamasında canlı ses modunu aç.",
          "'Ben Türkçe konuşacağım, sen anında doğal Amerikan İngilizcesiyle çevir ve telaffuz hatam varsa nazikçe düzelt' de.",
          "Günlük bir kafe siparişi veya iş tanışma cümlesiyle 2 dakikalık pratik yap.",
        ],
      },
      keyTakeaways: [
        "280 ms gecikme insan sohbetindeki doğal nefes aralığına neredeyse eşit.",
        "Dil öğrenmek isteyenler için 7/24 sabırlı konuşma koçu artık cepte.",
        "Küçük ihracatçılar için canlı müşteri görüşmelerinde dil bariyeri hızla eriyor.",
      ],
    },
    technical: {
      executiveSummary:
        "ASR → LLM → TTS üçlü boru hattının (1.4s–2.2s gecikme) yerini alan uçtan uca ses tokenizasyonu (RVQ / Mimi-benzeri kodekler), WebRTC üzerinden 250–320 ms uçtan uca gecikme ve kesme (barge-in) desteği sunuyor.",
      architectureNotes: [
        "12.5 Hz düşük kare hızlı ses kodekleri, konuşma sinyallerini doğrudan transformer bağlamına sokuyor.",
        "Full-duplex mimari sayesinde kullanıcı model konuşurken araya girebiliyor (VAD + anlık iptal).",
        "Türkçe prozodi ve özel isim telaffuzu için çok dilli fonem hizalama veri seti %40 genişletildi.",
      ],
      specs: [
        { label: "Uçtan Uca Gecikme (p50)", value: "280 ms" },
        { label: "Aktarım Protokolü", value: "WebRTC / Opus 24kHz" },
        { label: "Ortalama Dakika Maliyeti", value: "$0.04 – $0.09 / dk" },
        { label: "Araya Girme (Barge-in)", value: "Yerleşik Full-Duplex" },
      ],
      costAndApiAnalysis:
        "Çağrı merkezi ve randevu asistanlarında dakika başına maliyet geçen yıla göre %55 düştü. WebRTC bağlantısını doğrudan istemciden edge geçidine (Cloudflare Calls vb.) kurmak sunucu maliyetini ihmal edilebilir kılıyor.",
      codeOrPromptExample: {
        label: "WebRTC gerçek zamanlı ses oturumu yapılandırması",
        language: "typescript",
        snippet: `const sessionConfig = {
  modalities: ["audio", "text"],
  voice: "warm-neutral",
  turn_detection: {
    type: "semantic_vad",
    eagerness: "medium"
  },
  instructions: "Kullanıcı Türkçe konuştuğunda tonlamayı koruyarak akıcı İngilizceye çevir."
};`,
      },
      builderVerdict:
        "Sesli arayüzlerde artık 'metne çevirip geri okuma' mimarisine sıfırdan yatırım yapmayın; doğrudan WebRTC + native audio API akışıyla gecikmeyi 300 ms altında tutmak kullanıcı deneyimini tamamen değiştiriyor.",
    },
    spark: {
      question:
        "280 ms canlı sesli çeviri kulaklıklara indiğinde yabancı dil öğrenme motivasyonu azalır mı, yoksa insanları daha çok seyahat ve küresel ticarete mi cesaretlendirir?",
      contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Kıvılcımı",
      promptTag: "DİL VE KÜLTÜR",
      initialComments: [
        {
          id: "c-501",
          author: "Ece Yılmaz",
          role: "Editör",
          content:
            "Günlük turistik iletişimde bariyer kalkar ama iş ve kültürde o dili gerçekten bilmek hâlâ büyük bir yakınlık avantajı. Asıl kazanan küçük ihracatçılar olacak.",
          timestamp: "8 sa önce",
          upvotes: 12,
        },
      ],
    },
  },
];
