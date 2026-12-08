import { WorkshopGuide } from "@/types/content";

export const workshopGuides: WorkshopGuide[] = [
  {
    id: "ws-01",
    editionCode: "ATY-041",
    slug: "mutfak-ve-aylik-butceni-2-dakikada-yapay-zekaya-planlat",
    title: "Mutfak ve Aylık Bütçeni 2 Dakikada Yapay Zekaya Planlat",
    subtitle:
      "Buzdolabındakileri ziyan etmeden, evin bütçesini sarsmadan 7 günlük yemek ve market listesi çıkaran zahmetsiz yöntem.",
    track: "Günlük Hayat",
    audienceBadge: "Herkes İçin",
    difficulty: "Başlangıç",
    duration: "2 Dakika",
    toolsNeeded: ["ChatGPT / Claude / Gemini (Ücretsiz)", "Telefon Kamerası (İsteğe Bağlı)"],
    publishedAt: "30 Kasım 2026",
    coverImage: "/images/editorial-hero.jpg",
    coverCaption: "ATY 01 — Günlük yaşamda sıfır sürtünmeli bütçe ve menü tasarımı.",
    featuredOnHome: "life",
    agentMeta: {
      compiledBy: "SüperZeka Editörü",
      sourceCount: 3,
      sources: ["Kulüp Üye Deneyimleri", "Pratik Prompt Testleri", "Ev Ekonomisi Şablonu"],
      verifiedAt: "Bugün 08:30",
      xHandle: "@superzekaclub",
      xSummary:
        "Yapay zekayı sadece kod yazmak için kullananlar çok şey kaçırıyor: Dolapta kalan 2 kabak + yarım paket mercimekle haftalık yemek planı ve tam gramajlı market listesi çıkaran 2 dakikalık taktik.",
    },
    simple: {
      tldr: "Yapay zekaya kaç kişi olduğunuzu, bütçenizi ve evde bekleyen malzemeleri tek mesajda söyleyin; size gün gün akşam yemeği menüsü ve reyonlara göre sıralı market listesi çıkarsın.",
      dailyImpact:
        "Akşam 'bugün ne pişirsem?' stresini bitirir, plansız market harcamalarını ortalama %20 azaltır ve dolabın arkasında unutulan sebzelerin çöpe gitmesini önler.",
      paragraphs: [
        "Çoğu kişi yapay zekayı 'teknik insanların aracı' sanıyor. Oysa en büyük faydayı her gün tekrar eden küçük ev işlerinde veriyor. Üstelik telefonunuzun mikrofonuna basıp normal bir arkadaşınızla konuşur gibi anlatmanız yeterli.",
        "Sırrı şu: Yapay zekaya sadece 'yemek öner' derseniz internetten rastgele tarifler verir. Bunun yerine evdeki kişi sayısını, sevmediğiniz yiyecekleri, bütçenizi ve şu an dolapta bekleyen malzemeleri söylerseniz nokta atışı bir plan alırsınız.",
        "Hatta üşeniyorsanız buzdolabının kapağını açıp tek bir fotoğraf çekin ve sohbete ekleyin. 'Bunları değerlendirecek 5 akşamlık pratik ev yemeği planı yap, eksik olanları manav-bakkal diye ayır' demeniz bile yetiyor.",
      ],
      tryIn30Seconds: {
        title: "Hemen Kopyala ve Dene (Ayşe Teyze Testinden Geçti)",
        steps: [
          "Kullandığın ücretsiz yapay zeka uygulamasını aç.",
          "Aşağıdaki metni kopyalayıp köşeli parantezleri kendi evine göre değiştir.",
          "Çıkan listeyi istersen WhatsApp'ta kendine veya eşine tek tıkla gönder.",
        ],
        starterPrompt:
          "Biz [3] kişilik bir aileyiz. Haftalık mutfak bütçemiz [3.500 TL]. Şu an evde [yarım kilo kırmızı mercimek, 4 patates, tavuk göğsü ve yoğurt] var. [Pırasa] sevmiyoruz. Bana hafta içi her akşam 35 dakikada pişecek 5 pratik ev yemeği menüsü çıkar. Altına da sadece eksik malzemeleri 'Manav / Kasap / Market' diye gruplayarak alışveriş listesi yaz.",
      },
      keyTakeaways: [
        "Kişi sayısı + bütçe + evdeki malzemeler üçlüsü harika sonuç verir.",
        "Market listesini reyonlara göre böldürmek alışveriş süresini yarıya indirir.",
        "Aynı sohbete hafta sonu 'kalan bütçeyle kahvaltılık öner' diye devam edebilirsiniz.",
      ],
    },
    technical: {
      executiveSummary:
        "Kısıt tabanlı yapılandırılmış istemleme (constraint-driven prompting) + çok modlu görsel girdi (buzdolabı/fiş OCR) kombinasyonu, günlük karar yorgunluğunu deterministik bir çıktı şemasına dönüştürür.",
      architectureNotes: [
        "Serbest metin yerine kısıt matrisi (kişi sayısı, kalori/alerjen, hazırlık süresi, TL tavanı) vermek halüsinasyon ve alakasız tarif oranını %80 azaltır.",
        "Market fişi fotoğrafından JSON harcama çıkarımı yaparak aylık enflasyon takibini Google Sheets veya Notion'a otomatik aktarmak mümkündür.",
        "Sistem isteminde (Custom Instructions) aile tercihlerini bir kez tanımlamak her hafta tekrar yazma yükünü sıfırlar.",
      ],
      specs: [
        { label: "Gerekli Model Sınıfı", value: "Herhangi bir ücretsiz VLM/LLM" },
        { label: "Ortalama Token Maliyeti", value: "~1.200 token (≈ $0.002)" },
        { label: "Otomasyon Potansiyeli", value: "Telegram Bot + Google Sheets" },
        { label: "Haftalık Zaman Tasarrufu", value: "2.5 – 4 Saat" },
      ],
      costAndApiAnalysis:
        "Bunu bir aile WhatsApp/Telegram botuna dönüştürmek isterseniz aylık 60 mesajlık kullanım, ucuz modellerde (Flash / Mini / Haiku sınıfı) ayda 5 TL'nin altında bir API maliyeti oluşturur.",
      codeOrPromptExample: {
        label: "Fiş fotoğrafından bütçe JSON çıkarımı (Otomasyon isteyenler için)",
        language: "json",
        snippet: `{
  "instruction": "Fiş görselinden kalemleri çıkar ve kategorize et.",
  "schema": {
    "store": "string",
    "date": "YYYY-MM-DD",
    "items": [{ "name": "string", "category": "manav|temel|sut|temizlik", "price_try": 0 }],
    "total_try": 0
  }
}`,
      },
      builderVerdict:
        "Ev içi gerçek bir problemi çözen bu akış, aynı zamanda Telegram botu + vision API öğrenmek isteyenler için mükemmel bir hafta sonu projesidir.",
    },
    spark: {
      question:
        "Günlük ev işlerinde (mutfak, fatura, seyahat planı) yapay zekaya devrettiğin ve 'iyi ki denemişim' dediğin en şaşırtıcı alışkanlık hangisi?",
      contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Kıvılcımı",
      promptTag: "GÜNLÜK PRATİK",
      initialComments: [
        {
          id: "w-101",
          author: "Mert Kaya",
          role: "Kulüp Üyesi • İzmir",
          content:
            "Buzdolabının fotoğrafını atıp '30 dakikada akşam yemeği' istemek gerçekten çalışıyor. Geçen ay neredeyse hiç sebze çöpe atmadık.",
          timestamp: "2 sa önce",
          upvotes: 16,
        },
      ],
    },
  },
  {
    id: "ws-02",
    editionCode: "ATY-042",
    slug: "sifir-kodla-1-gunde-kendi-mini-uygulamanini-yayina-al",
    title: "Sıfır Kodla 1 Günde Kendi Mini Uygulamanı Yayına Al",
    subtitle:
      "Lise ve üniversite öğrencileri için: Fikirden canlı web linkine kadar modern AI kodlama araçlarıyla gerçek bir ürün çıkarmanın adım adım haritası.",
    track: "Üretim Masası",
    audienceBadge: "Genç Üretici Masası",
    difficulty: "Başlangıç",
    duration: "1 Gün (4 Saat)",
    toolsNeeded: ["Cursor / Windsurf / Antigravity", "GitHub (Ücretsiz)", "Cloudflare Pages (Ücretsiz)"],
    publishedAt: "30 Kasım 2026",
    coverImage: "/images/editorial-agents.jpg",
    coverCaption: "ATY 02 — Spec-first yaklaşımla 4 saatte fikirden Cloudflare canlı yayına.",
    featuredOnHome: "maker",
    agentMeta: {
      compiledBy: "SüperZeka Atölye",
      sourceCount: 4,
      sources: ["Genç Üretici Rehberi", "Cloudflare Docs", "Next.js App Router", "Kulüp Demo Günleri"],
      verifiedAt: "Bugün 10:00",
      xHandle: "@superzekaclub",
      xSummary:
        "Üniversite öğrencisiysen CV'ne 'MS Office biliyorum' yazma devri bitti. 1 cumartesi gününü ayır, AI ile küçük ama çalışan bir web aracı yapıp canlı linkini koy. Farkı ilk mülakatta göreceksin.",
    },
    simple: {
      tldr: "Yazılım bilmeden de 1 günde gerçek bir web uygulaması (örneğin kampüs ders programı hesaplayıcı, sınav sayacı veya topluluk etkinlik panosu) yapıp arkadaşlarının telefonundan açabileceği canlı linke dönüştürebilirsin.",
      dailyImpact:
        "Sadece yapay zeka tüketicisi olmaktan çıkıp üreticiye dönüşürsün. Portföyüne koyacağın gerçek bir ürün, staj ve burs başvurularında seni yüzlerce kişinin önüne taşır.",
      paragraphs: [
        "Pek çok genç 'önce 6 ay kodlama öğreneyim, sonra proje yaparım' diyerek hiç başlamıyor. 2027'nin gerçekliği tam tersi: Önce küçük ve net bir proje seç, yapay zekayla inşa ederken işin mantığını yolda öğren.",
        "İlk kural: Instagram klonu yapmaya çalışma. Tek bir derdi çözen mini bir araç seç. Mesela 'Üniversite ortalama (GANO) simülatörü', 'Yurt oda gider bölüştürücü' veya 'YKS günlük soru takip panosu'.",
        "İkinci kural: Yapay zekaya tek cümle yazıp mucize bekleme. Önce 5 maddelik bir ürün özeti (ne yapacak, ekranda hangi butonlar olacak, hangi renkleri seversin) yaz. Ardından adım adım ekranları oluştur ve Cloudflare Pages ile ücretsiz yayına al.",
      ],
      tryIn30Seconds: {
        title: "İlk Adımı Şimdi At: Ürün Özeti Şablonu",
        steps: [
          "Aklındaki tek işlevli mini fikri seç (ör. 'Yurt Oda Masraf Bölüştürücü').",
          "Aşağıdaki mimari başlangıç istemini AI kodlama aracına yapıştır.",
          "Ekranda çalışan ilk sürümü gördüğünde tek bir özellik ekleyip GitHub üzerinden ücretsiz yayınla.",
        ],
        starterPrompt:
          "Next.js ve Tailwind CSS kullanarak sade, mobil uyumlu bir 'Ortak Ev/Yurt Harcama Bölüştürücü' web uygulaması oluştur. Kişi ekleme, harcama girme, kimin kime ne kadar borçlu olduğunu otomatik hesaplama ve sonuçları tek tıkla WhatsApp'a kopyalama özelliği olsun. Veriler şimdilik tarayıcıda (localStorage) saklansın.",
      },
      keyTakeaways: [
        "Küçük ve tek problemi çözen uygulama, yarım kalmış dev projeden 100 kat değerlidir.",
        "GitHub + Cloudflare Pages ikilisi öğrenciler için tamamen ücretsiz barındırma sunar.",
        "Hata aldığında panikleme: Hata mesajını aynen kopyalayıp ajana 'bunun sebebini açıkla ve düzelt' de.",
      ],
    },
    technical: {
      executiveSummary:
        "Spec-first vibe engineering yaklaşımı: Kısıtlı bir ürün spesifikasyonu (PRD), tip güvenli Next.js App Router + Tailwind iskeleti ve zero-config Cloudflare Pages dağıtımıyla 4 saatlik uçtan uca teslimat boru hattı.",
      architectureNotes: [
        "İlk versiyonda backend/veritabanı karmaşıklığına girmeden `localStorage` + URL state ile sıfır gecikmeli MVP çıkarın; kullanıcı ilgisi gelirse faz 2'de Supabase ekleyin.",
        "AI kod asistanına her seferinde tek dosya / tek özellik görevi verin ve her adım sonunda `npm run typecheck` çalıştırın.",
        "Statik uyumlu Next.js çıktısı veya Cloudflare OpenNext adaptörü ile sınırsız bant genişliğinde ücretsiz edge barındırma elde edilir.",
      ],
      specs: [
        { label: "Önerilen Yığın", value: "Next.js + TypeScript + Tailwind v4" },
        { label: "Barındırma Maliyeti", value: "$0 / ay (Cloudflare Pages)" },
        { label: "MVP Hedef Süresi", value: "3 – 5 Saat" },
        { label: "Doğrulama Komutu", value: "npm run typecheck && npm run build" },
      ],
      costAndApiAnalysis:
        "Öğrenci veya solo geliştirici için altyapı maliyeti $0'dır. Ücretsiz GitHub reposu + Cloudflare Pages otomatik önizleme linkleri verir; özel `.club` veya `.dev` alan adı ise yıllık ~400–600 TL bandındadır.",
      codeOrPromptExample: {
        label: "Her özellik sonrası çalıştırılacak kalite kapısı",
        language: "bash",
        snippet: `# 1. Tip ve derleme kontrolü
npm run typecheck
npm run build

# 2. GitHub'a gönder (Cloudflare Pages otomatik yayına alır)
git add .
git commit -m "feat: ilk calisan surum"
git push origin main`,
      },
      builderVerdict:
        "İlk projeni mükemmel yapmaya çalışma; canlı bir URL'e taşı ve 5 arkadaşına gönder. Gerçek kullanıcıların takıldığı yeri görmek 10 eğitim videosundan daha çok şey öğretir.",
    },
    spark: {
      question:
        "Bu cumartesi sadece 4 saatin olsa ve sıfırdan tek bir mini web aracı çıkaracak olsan, kendi hayatındaki hangi ufak problemi çözerdin?",
      contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Kıvılcımı",
      promptTag: "HAFTA SONU MVP",
      initialComments: [
        {
          id: "w-201",
          author: "Zeynep Karaca",
          role: "Hukuk Öğrencisi",
          content:
            "Ben tam bu rehberle KiraRadarı'nı yaptım! İlk başta terminalden korkuyordum ama hata mesajını aynen yapıştırınca adım adım çözdük.",
          timestamp: "4 sa önce",
          upvotes: 21,
        },
      ],
    },
  },
  {
    id: "ws-03",
    editionCode: "ATY-043",
    slug: "karmasik-pdf-ve-sozlesmeleri-3-soruda-coz",
    title: "Karmaşık PDF, Kira Sözleşmesi ve Sağlık Raporunu 3 Soruda Anlaşılır Yap",
    subtitle:
      "Sayfalarca hukuk veya tıp jargonu arasında kaybolmadan kritik maddeleri, riskleri ve sormanız gereken soruları saniyeler içinde çıkarın.",
    track: "Günlük Hayat",
    audienceBadge: "Herkes İçin",
    difficulty: "Başlangıç",
    duration: "5 Dakika",
    toolsNeeded: ["Claude / ChatGPT / NotebookLM"],
    publishedAt: "28 Kasım 2026",
    coverImage: "/images/editorial-hardware.jpg",
    coverCaption: "ATY 03 — Kişisel verileri maskeleyerek kaynak alıntılı belge taraması.",
    agentMeta: {
      compiledBy: "SüperZeka Editörü",
      sourceCount: 3,
      sources: ["Okuryazarlık Testleri", "NotebookLM Rehberi", "Gizlilik Kontrol Listesi"],
      verifiedAt: "28 Kasım 15:00",
      xHandle: "@superzekaclub",
      xSummary:
        "14 sayfalık kira kontratını okumadan imzalama dönemi bitti. Kişisel bilgileri sansürleyip AI'a soracağın 3 soru, aleyhine gizlenmiş tek bir maddeyi bile anında yakalıyor.",
    },
    simple: {
      tldr: "Uzun bir sözleşme, garanti belgesi ya da tahlil sonucunu (TC kimlik ve adresinizi gizleyerek) yapay zekaya yükleyip 'bana riskli noktaları sade Türkçe anlat' diyebilirsiniz.",
      dailyImpact:
        "Doktora gitmeden önce soracağınız doğru soruları hazırlamanızı, kira veya abonelik sözleşmelerindeki gizli cayma bedellerini imzadan önce fark etmenizi sağlar.",
      paragraphs: [
        "Resmi belgeler genellikle bilerek uzun ve karmaşık cümlelerle yazılır. Çoğumuz yorulup en alttaki imza kutusuna atlarız. Yapay zeka burada mükemmel bir ön-okuyucu görevi görür.",
        "Önemli güvenlik kuralı: Belgeyi yüklemeden önce TC kimlik numarası, açık adres, IBAN veya telefon numarası gibi kişisel bilgileri karalayın ya da silin. Yapay zekanın maddeyi anlaması için adınıza ihtiyacı yoktur.",
        "Unutmayın: Yapay zeka doktor veya avukatın yerini almaz, ama doktorunuzun ya da avukatınızın karşısına çok daha bilinçli oturmanızı sağlar.",
      ],
      tryIn30Seconds: {
        title: "3 Altın Soru",
        steps: [
          "Belgedeki kişisel verileri (TC, IBAN, telefon) temizle.",
          "Metni veya PDF'i sohbete ekle.",
          "Aşağıdaki 3 maddeli soruyu aynen gönder.",
        ],
        starterPrompt:
          "Bu belgeyi benim yerime dikkatlice oku ve 3 başlıkta sade Türkçe özetle: 1) Benim lehime ve aleyhime olan en kritik 3 madde nedir? 2) Gözden kaçabilecek gizli ücret, ceza veya süre sınırı var mı? 3) İmza atmadan önce karşı tarafa mutlaka sormam gereken 3 net soru yaz.",
      },
      keyTakeaways: [
        "Kişisel kimlik bilgilerini her zaman belgeden çıkarıp öyle yükleyin.",
        "'Aleyhime olan maddeler' diye özellikle sormak yüzeysel özeti engeller.",
        "Tıbbi ve hukuki kesin kararlar için çıktıyı mutlaka uzmanla teyit edin.",
      ],
    },
    technical: {
      executiveSummary:
        "Uzun bağlamlı (128K–1M token) modellerde 'needle-in-a-haystack' taraması yerine rol + karşıt-bakış (adversarial checklist) istemleme kullanmak, hukuki/finansal istisna maddelerini yakalama başarısını ciddi biçimde artırır.",
      architectureNotes: [
        "Hassas belgelerde bulut API'si yerine yerel 4B–8B model veya sıfır veri saklama (Zero Data Retention) politikalı oturum tercih edilmelidir.",
        "PDF tabloları bozulabiliyorsa önce Markdown'a dönüştüren bir ayrıştırıcı (veya doğrudan sayfa görseli / vision modu) daha isabetli sonuç verir.",
        "Her iddia için 'belgenin tam hangi maddesi / sayfa numarası' zorunluluğu eklemek halüsinasyonu engeller.",
      ],
      specs: [
        { label: "Önerilen Özellik", value: "Kaynak Madde Atfı Zorunluluğu" },
        { label: "Gizlilik Kuralı", value: "PII Maskeleme / Yerel Model" },
        { label: "Bağlam Boyutu", value: "20–60 sayfa PDF ≈ 15K–45K token" },
      ],
      costAndApiAnalysis:
        "Kişisel kullanımda NotebookLM veya ücretsiz katmanlar yeterlidir. Kurumsal belge inceleme akışında prompt caching ile aynı sözleşme şablonunu defalarca sorgulamak maliyeti %75–90 düşürür.",
      codeOrPromptExample: {
        label: "Kaynak alıntısı zorunlu kılan doğrulama kuralı",
        language: "text",
        snippet: `KURAL: Tespit ettiğin her risk için belgeden birebir alıntı (Madde No + tam cümle) ekle.
Eğer belgede açıkça geçmeyen bir konu varsa "Belgede belirtilmemiş" yaz, asla tahmin yürütme.`,
      },
      builderVerdict:
        "Belge analizinde kullanıcı güvenini kazanmanın tek yolu 'alıntılı kanıt' (citation) göstermektir. Her özeti orijinal madde numarasına bağlayın.",
    },
    spark: {
      question:
        "Bugüne kadar bir sözleşmede veya garanti belgesinde yapay zeka yardımıyla son anda yakaladığın en beklenmedik madde ne oldu?",
      contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Kıvılcımı",
      promptTag: "BELGE OKURYAZARLIĞI",
      initialComments: [
        {
          id: "w-301",
          author: "Selin Arslan",
          role: "Ürün Yöneticisi",
          content:
            "Bir freelance sözleşmesindeki otomatik hak devri ve 60 günlük ödeme vadesini 10 saniyede yakaladı; karşı tarafla kibarca 15 güne çektik.",
          timestamp: "1 gün önce",
          upvotes: 13,
        },
      ],
    },
  },
  {
    id: "ws-04",
    editionCode: "ATY-044",
    slug: "kendi-ders-notlarindan-7-24-calisan-akilli-calisma-asistani-kur",
    title: "Kendi Ders Notlarından 7/24 Çalışan Kişisel Sınav Koçu Kur",
    subtitle:
      "Slaytları, PDF makaleleri ve ses kayıtlarını tek kaynakta toplayıp sana özel testler, bilgi kartları ve sesli özetler çıkaran çalışma sistemi.",
    track: "Üretim Masası",
    audienceBadge: "Lise & Üniversite",
    difficulty: "Orta",
    duration: "25 Dakika",
    toolsNeeded: ["NotebookLM (Ücretsiz)", "Obsidian / Notion", "Ücretsiz LLM"],
    publishedAt: "26 Kasım 2026",
    coverImage: "/images/editorial-edge.jpg",
    coverCaption: "ATY 04 — Kaynak kilitli RAG + Sokratik aktif hatırlama çalışma sistemi.",
    agentMeta: {
      compiledBy: "SüperZeka Atölye",
      sourceCount: 3,
      sources: ["Öğrenme Bilimi (Active Recall)", "NotebookLM İpuçları", "Üniversite Kulüp Testleri"],
      verifiedAt: "26 Kasım 19:30",
      xHandle: "@superzekaclub",
      xSummary:
        "Final haftası 400 sayfa slayt okuyup hiçbir şey hatırlamama klasiğine son: Notlarını yükle, sadece yanlış yaptığın konulardan sana özel ikinci tur sınav üreten sistemi 25 dakikada kur.",
    },
    simple: {
      tldr: "Kendi ders PDF'lerini tek bir deftere yükleyip yapay zekadan sadece 'özet çıkar' demek yerine seni sözlüye çekecek, yanlış bildiğin yerleri yakalayıp tekrar soracak aktif bir çalışma arkadaşı oluştur.",
      dailyImpact:
        "Pasif okuma yerine aktif hatırlama (Active Recall) tekniğiyle aynı sürede 2 kat daha kalıcı öğrenirsin; otobüste giderken notlarını sesli özet olarak dinleyebilirsin.",
      paragraphs: [
        "Yapay zekayla ders çalışırken yapılan en büyük hata, tüm notları özetletip o özeti okumakla yetinmek. Beyin sadece okuyarak değil, zorlanıp hatırlamaya çalışarak öğrenir.",
        "Doğru sistemde önce dersin tüm slaytlarını ve çıkmış soru tiplerini tek bir çalışma alanına (örneğin NotebookLM) yüklersin. Böylece yapay zeka internetten uydurma bilgi getirmek yerine yalnızca senin hocanın anlattığı müfredata sadık kalır.",
        "Sonrasında asistanına 'bana sırayla soru sor, cevabımı beğenmezsen doğrudan doğruyu söyleme, ipucu ver' talimatı verirsin. 20 dakikalık bu diyalog, 3 saatlik boş slayt kaydırmaya bedeldir.",
      ],
      tryIn30Seconds: {
        title: "Aktif Sınav Koçu İstemi",
        steps: [
          "Ders PDF'ini veya notlarını yapay zeka sohbetine yükle.",
          "Aşağıdaki Sokratik sınav koçu istemini yapıştır.",
          "İlk soruyu cevapla; yanlış yaptığın başlıkları en sonda tek liste halinde iste.",
        ],
        starterPrompt:
          "Yüklediğim ders notlarına dayanarak bana Sokratik bir sınav koçu gibi davran. Bana tek tek kavramsal sorular sor (bir seferde sadece 1 soru). Cevabımı değerlendir: eksiksem hemen cevabı verme, küçük bir ipucu verip tekrar denememi iste. 5 soru bitince en zayıf olduğum 2 alt başlığı özetle.",
      },
      keyTakeaways: [
        "Kaynak kilitli çalışma (RAG/NotebookLM) müfredat dışı kafa karışıklığını bitirir.",
        "Özet okumak yerine tek tek soru-cevap yapmak kalıcılığı dramatik artırır.",
        "Yanlış yapılan soruları ayrı bir 'Hata Defteri'ne aktarmak sınav sabahı hayat kurtarır.",
      ],
    },
    technical: {
      executiveSummary:
        "Kaynak tabanlı çıkarım (Grounded RAG) + Sokratik durum makinesi istemi ile halüsinasyonsuz, aralıklı tekrar (Spaced Repetition) uyumlu kişisel öğrenme boru hattı.",
      architectureNotes: [
        "Çıktı formatını Anki uyumlu CSV/TSV (`Ön Yüz\tArka Yüz\tEtiket`) şeklinde almak, üretilen bilgi kartlarını 10 saniyede Anki destesine aktarmanızı sağlar.",
        "Bölüm bazlı bağlam ayrımı (chapter-level chunking) çok uzun ders kitaplarında çapraz kavram karışmasını önler.",
        "Kendi mini web uygulamanızı yapmak isterseniz vektör DB bile gerekmeden BM25 + küçük embedding modeliyle tüm dönem notları tek bir tarayıcı sekmesinde aranabilir.",
      ],
      specs: [
        { label: "Yöntem", value: "Grounded RAG + Active Recall" },
        { label: "Dışa Aktarım", value: "Anki TSV / Markdown" },
        { label: "Maliyet", value: "Tamamen Ücretsiz" },
      ],
      costAndApiAnalysis:
        "Öğrenciler için NotebookLM veya ücretsiz web istemcileri sıfır maliyetlidir. Kendi okul kulübünüz için paylaşılabilir ders asistanı kurarsanız Cloudflare Vectorize + Workers AI ücretsiz katmanı yüzlerce öğrenciyi rahatça taşır.",
      codeOrPromptExample: {
        label: "Anki bilgi kartı dışa aktarım istemi",
        language: "text",
        snippet: `Yüklediğim 4. hafta notlarından tam 15 adet yüksek kaliteli Anki kartı üret.
Biçim: Sekmeyle ayrılmış (TSV), başlık satırı olmadan:
Soru<TAB>Kısa ve net cevap (en fazla 2 cümle)<TAB>konu-etiketi`,
      },
      builderVerdict:
        "Sadece ders geçmek için değil, yeni bir teknoloji dokümantasyonunu (ör. Rust veya Kubernetes) 1 haftada kavramak için de aynı Sokratik koç tekniğini kullanabilirsiniz.",
    },
    spark: {
      question:
        "Sınav veya teknik mülakata hazırlanırken sende en çok hangi yöntem çalışıyor: Sokratik soru-cevap mı, Anki bilgi kartı mı, yoksa sesli özet dinlemek mi?",
      contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Kıvılcımı",
      promptTag: "ÖĞRENME SİSTEMİ",
      initialComments: [
        {
          id: "w-401",
          author: "SüperZeka.club",
          role: "Örnek Şablon • SüperZeka.club",
          content:
            "Yanlış çözülen sorularda doğrudan cevabı istemek yerine Sokratik ipucu almak öğrenme kalıcılığını belirgin biçimde artırıyor.",
          timestamp: "Örnek Not",
          upvotes: 0,
        },
      ],
    },
  },
];
