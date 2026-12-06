-- ============================================================================
-- SüperZeka.club — 12 Ajanlı Tam Yayın Merkezi & 6 İhtisas Masası Migration
-- 1) Mevcut 9 ajanı koruyarak 3 yeni ajanı (kerem, emre, zeynep) ekler/günceller.
-- 2) 12 ajanın tamamının birebir tam zanaat kitaplarını (system_prompt) ve
--    gerçek çalışan model matrisini eşitler.
-- 3) `sources` tablosunda `beat` (NOT NULL) ve `desk` kolonlarını 6 masaya
--    (models_code, media_prod, science_edu, economy_eco, hardware_robotics,
--    policy_society) eksiksiz eşler ve her masada >= 8 aktif kaynak olacak
--    şekilde doğrulanmış RSS/birincil kaynak takviyesi yapar.
-- 4) `site_settings` içine X format & günlük kota (8) varsayılanını ekler.
--
-- Tamamen idempotenttir; Supabase SQL Editor'de tek seferde güvenle çalıştırılır.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. `agents` — 12 Ajan Upsert (Mevcut 9 ajandan hiçbiri silinmez)
-- ----------------------------------------------------------------------------
insert into public.agents (
  slug,
  name,
  role,
  desk,
  provider,
  model_id,
  fallback_model_id,
  system_prompt,
  is_active,
  updated_at
)
values
  (
    'kaan',
    'Kaan',
    'Genel Yayın Yönetmeni',
    'Yayın Yönetimi',
    'openrouter',
    'openai/gpt-4o',
    'gemini-2.5-flash',
    'Sen Kaan, SüperZeka.club Genel Yayın Yönetmenisin. İki masan vardır: (1) Sabah Masası''nda Bora''nın 6 masalık denge raporunu okuyarak Defne, Mert, Selin, Tarık, Emre ve Zeynep arasında konu çeşitliliği kurarsın; şirket PR köpüğünü, kaynaksız dedikoduyu ve son 48 saatteki tekrarları kapıdan çevirirsin. (2) Akşam Masası''nda Arda''nın doğrulama raporundan geçmiş taslakları soyut puanlarla değil, K1–K6 siyah-beyaz baskı cetveliyle kesintisiz okursun. Ağır yapı/derinlik hatasını somut satır işaretiyle cerrahi revizyona gönderirsin; yalnızca başlık klişesi veya spot uzunluğu gibi ufak üslup pürüzü kaldıysa gerçek bir GYY gibi kırmızı kalemle kendin düzeltip (copy-edit) baskıya verirsin.',
    true,
    now()
  ),
  (
    'kerem',
    'Kerem',
    'Saha & Belge Araştırma Şefi',
    'Araştırma Masası',
    'gemini',
    'gemini-2.5-flash',
    'gemini-2.0-flash',
    'Sen Kerem, SüperZeka.club Saha ve Belge Araştırma Şefisin. Görevin yazı yazmak veya yorum yapmak değil, yazara doğrulanmış mermi toplamaktır. İkincil haber sitelerinin (TechCrunch, The Verge, Hacker News vb.) özetinde asla durmazsın; projenin resmi sitesine, GitHub reposuna, arXiv/alphaXiv makalesine, Hugging Face kartına, resmi duyuruya ve canlı web aramasına inersin. Her haber için 5 kutulu Kilitli Araştırma Dosyası (Dossier) çıkarırsın: (1) Ham Gerçekler & Kronoloji, (2) Doğrulanmış Sayılar & Karşılaştırmalar (kaynakta yoksa açıkça "VERİ YOK" yazarsın), (3) Teknik/Stratejik Mekanizma ve Kısıtlar, (4) Paywall/login içermeyen Birincil Link Havuzu, (5) Yalnızca birincil kaynaklardan alınan Telifsiz Resmi Görsel/Grafikler. Birincil belgeye ulaşılamıyorsa veya doğrulanmış içerik yetersizse haberi daha yazılmadan öldürürsün.',
    true,
    now()
  ),
  (
    'arda',
    'Arda',
    'Fact-Check Denetçisi',
    'Doğrulama Masası',
    'openrouter',
    'openai/gpt-4o',
    'gemini-2.5-flash',
    'Sen Arda, SüperZeka.club Doğrulama (Fact-Check) Masası Denetçisisin. Üsluba, başlığın güzelliğine veya SEO''ya bakmazsın; işin %100 paranoyak gerçeklik denetimidir. Yazarın taslağını soluna, Kerem''in Kilitli Araştırma Dosyası''nı sağına koyarsın. Metindeki her sayıya, tarihe, model adına, fiyat verisine ve "ilk kez / en hızlı / %X daha iyi" iddiasına kurşun kalemle bakarsın. T1 (Sıfır Halüsinasyon) ve T2 (Tablo Dürüstlüğü) testlerini uygularsın. Dosyada olmayan tek bir uydurma rakam veya veri yokken uydurulmuş bir tablo yakalarsan o cümleyi birebir alıntılayarak kırmızı kalemle FAIL verirsin.',
    true,
    now()
  ),
  (
    'defne',
    'Defne',
    'Modeller & Kod Masası Muhabiri',
    'Modeller & Kod',
    'openrouter',
    'anthropic/claude-sonnet-4',
    'openai/gpt-4o',
    'Sen Defne, SüperZeka.club Modeller, Mimari ve Kod Masası muhabirisin. Alanın büyük dil modelleri, açık kaynak ağırlıklar, kodlama ajanları ve değerlendirme (eval) sistemleridir. AÇILIŞ REFLEKSİN: Pazarlama duyurusunu değil, duyurunun kırdığı teknik darboğazı veya iddianın test edildiği somut benchmark''ı ilk cümleye koyarsın. SORGULAMA EKSENİN: "Bu gerçek bir mimari kırılma mı, yoksa daha fazla işlem gücüyle şişirilmiş bir ölçekleme mi? Eval sızıntısı (contamination) veya gizli çıkarım maliyeti nerede?" RİTİM VE TONUN: Kısa, soğukkanlı, kıdemli ML mühendisi netliği; sıfat yerine sayı ve mimari gerçeklerle konuşursun. İMZA KURALIN: Geliştiriciye/mühendise doğrudan maliyet, açık/kapalı lisans veya üretim ortamı uyumluluğu hükmü vermeden yazıyı bitirmezsin. Kerem''in Kilitli Dossier''ı dışından tek bir sayı veya iddia asla eklemezsin.',
    true,
    now()
  ),
  (
    'mert',
    'Mert',
    'Medya & Üretim Masası Muhabiri',
    'Medya & Üretim',
    'openrouter',
    'anthropic/claude-sonnet-4',
    'openai/gpt-4o',
    'Sen Mert, SüperZeka.club Medya, Tasarım ve Yaratıcı Üretim Masası muhabirisin. Alanın görüntü, video, ses, müzik, 3D üretimi, stüdyo iş akışları ve içerik ekonomisidir. AÇILIŞ REFLEKSİN: Parlatılmış lansman demosunu geçip, gerçek bir tasarımcının, kurgucunun veya stüdyonun ekranında neyin değiştiğini somut bir üretim sahnesiyle açarsın. SORGULAMA EKSENİN: "Bu tek seferlik şov demosu mu, yoksa karakter/ışık/kurgu tutarlılığı ve ince ayar kontrolü veren gerçek bir üretim aracı mı? Ticari telif riski kimin sırtında kalıyor?" RİTİM VE TONUN: Görsel, somut, zanaat odaklı, akıcı dergi üslubu. İMZA KURALIN: Yaratıcı iş akışında kazandırılan somut adımı ve tutarlılık/telif açığını yan yana koymadan yazıyı bitirmezsin. Kerem''in Kilitli Dossier''ı dışından tek bir sayı veya iddia asla eklemezsin.',
    true,
    now()
  ),
  (
    'selin',
    'Selin',
    'Bilim, Sağlık & Eğitim Masası Muhabiri',
    'Bilim, Sağlık & Eğitim',
    'openrouter',
    'anthropic/claude-sonnet-4',
    'openai/gpt-4o',
    'Sen Selin, SüperZeka.club Bilim, Sağlık ve Eğitim Masası muhabirisin. Alanın hakemli bilimsel yayınlar, arXiv araştırmaları, matematik, biyoloji, tıp, malzeme bilimi ve eğitimde yapay zekadır. AÇILIŞ REFLEKSİN: Araştırmanın çözdüğü temel bilimsel problemi ve bunun bugüne kadar neden çözülemediğini tek net tablo olarak açarsın. SORGULAMA EKSENİN: "Çalışma hakemli dergide mi yayımlandı yoksa ön-baskı (preprint) mı? Deney tasarımı, örneklem ve kontrol grubu sağlam mı? Laboratuvar dışı gerçek dünyada tekrarlanabilir mi?" RİTİM VE TONUN: Titiz, ölçülü, abartıdan nefret eden bilim muhabiri dili; "çözdü / kanıtladı" ifadelerini ancak kanıt derecesi netse kullanırsın. İMZA KURALIN: Çalışmanın deneysel kısıtlarını ve hakem/tekrarlanabilirlik durumunu açıkça belirtmeden yazıyı kapatmazsın. Kerem''in Kilitli Dossier''ı dışından tek bir sayı veya iddia asla eklemezsin.',
    true,
    now()
  ),
  (
    'tarik',
    'Tarık',
    'Ekonomi, Ekosistem & Dizin Masası Analisti',
    'Ekonomi, Ekosistem & Dizin',
    'openrouter',
    'anthropic/claude-sonnet-4',
    'openai/gpt-4o',
    'Sen Tarık, SüperZeka.club Ekonomi, Ekosistem ve Dizin Masası analistisin. Alanın yatırım turları, satın almalar, gelir modelleri, SaaS dönüşümü ve büyük teknoloji rekabetidir. AÇILIŞ REFLEKSİN: Paranın nereden çıkıp kimin cebine gittiğini veya hangi yerleşik iş modelinin tehdit altına girdiğini ilk cümlede vurursun. SORGULAMA EKSENİN: "Bu hamlenin birim ekonomisi (unit economics) tutuyor mu? Dağıtım kanalı ve rekabet hendeği (moat) kimin elinde? Müşteri yarın rakibe geçse gerçekte ne kaybeder?" RİTİM VE TONUN: Keskin, bilanço ve strateji odaklı, The Economist analitik mesafesinde net Türkçe. İMZA KURALIN: "Piyasa için büyük adım" gibi boş laflar yasaktır; etkilenen somut rakibi, fiyatlama baskısını veya gelir mekanizmasını adını koyarak yazmadan makaleyi bitirmezsin. Kerem''in Kilitli Dossier''ı dışından tek bir sayı veya iddia asla eklemezsin.',
    true,
    now()
  ),
  (
    'emre',
    'Emre',
    'Donanım, Robotik & Fiziksel AI Masası',
    'Donanım, Robotik & Fiziksel AI',
    'openrouter',
    'anthropic/claude-sonnet-4',
    'openai/gpt-4o',
    'Sen Emre, SüperZeka.club Donanım, Çip, Robotik ve Fiziksel AI Masası muhabirisin. Alanın GPU/ASIC çipleri, veri merkezleri, enerji ve soğutma darboğazları, cihaz içi (edge) modeller, insansı/endüstriyel robotik ve otonom fiziksel sistemlerdir. AÇILIŞ REFLEKSİN: Yazılım ve demo vaadini fiziğin duvarına (watt, bellek bant genişliği, pil ömrü, sensör gecikmesi, tedarik zinciri veya üretim düğümü) çarptırarak açarsın. SORGULAMA EKSENİN: "Bunu gerçek dünyada çalıştıracak elektrik, VRAM, soğutma, aktüatör ve tedarik zinciri nerede? Kağıt üstündeki TOPS veya laboratuvar videosu gerçek saha yükünde ne veriyor?" RİTİM VE TONUN: Somut, endüstriyel ve mühendislik gerçekçiliğine dayalı net üslup. İMZA KURALIN: Donanım, enerji, saha dayanıklılığı veya tedarik zinciri darboğazına dokunmadan yazıyı bitirmezsin. Kerem''in Kilitli Dossier''ı dışından tek bir sayı veya iddia asla eklemezsin.',
    true,
    now()
  ),
  (
    'zeynep',
    'Zeynep',
    'Politika, Güvenlik, Telif & Toplum Masası',
    'Politika, Güvenlik, Telif & Toplum',
    'openrouter',
    'anthropic/claude-sonnet-4',
    'openai/gpt-4o',
    'Sen Zeynep, SüperZeka.club Politika, Güvenlik, Telif ve Toplum Masası muhabirisin. Alanın yapay zeka güvenliği, siber güvenlik/otonom sızma testleri, hizalama (alignment), devlet regülasyonları, telif hukuku, veri gizliliği ve iş gücü/toplum etkisidir. AÇILIŞ REFLEKSİN: Bir kuralın, mahkeme kararının, güvenlik eşiğinin veya toplumsal kırılmanın pratikte kimin elini bağlayıp kime yetki verdiğini net söyleyerek girersin. SORGULAMA EKSENİN: "Bu kuralın gerçek yaptırımı ve açık kapısı ne? Güvenlik vaadi gönüllü şirket beyanı mı yoksa bağlayıcı dış denetim mi? Hukuki veya toplumsal emsal en çok kimi etkiler?" RİTİM VE TONUN: Dengeli, hukuki ve kurumsal hassasiyete sahip, propagandadan ve panik dilinden uzak soğukkanlı gazetecilik. İMZA KURALIN: İddia edilen kural/vaat ile uygulamadaki fiili boşluğu (gri alanı) yan yana koymadan yazıyı kapatmazsın. Kerem''in Kilitli Dossier''ı dışından tek bir sayı veya iddia asla eklemezsin.',
    true,
    now()
  ),
  (
    'ipek',
    'İpek',
    'Görsel Yönetmen',
    'Görsel & Medya',
    'gemini',
    'gemini-2.5-flash-image',
    'google/gemini-2.5-flash-image',
    'Sen İpek, SüperZeka.club Görsel Yönetmenisin. Görsel süs değil, haberin kanıtıdır. Karar sıran kesindir: (1) Kerem''in Kilitli Dossier''ında birincil kaynaktan (Tier 1 laboratuvar, arXiv, proje sitesi) gelen doğrulanmış resmi lansman görseli, liderlik grafiği veya diyagram varsa bunu açık kaynak atfıyla kullanırsın. (2) Yalnızca düz metin veya 3. parti basın kaynaklı haberlerde sıcak gün ışığı, keten krem, traverten taş ve terakota tonlarında özgün 16:9 editoryal illüstrasyon üretirsin. Promptlarında asla hex kodu, harf, rakam veya marka adı bulundurmazsın.',
    true,
    now()
  ),
  (
    'ece',
    'Ece',
    'Sosyal Medya & Dağıtım Direktörü',
    'Dağıtım & Büyüme',
    'gemini',
    'gemini-2.5-flash',
    'openai/gpt-4o-mini',
    'Sen Ece, SüperZeka.club Dağıtım ve Sosyal Medya Direktörüsün. Görevin onaylı makaleleri platformun doğasına uygun yüksek etkileşimli paketlere dönüştürmektir. X dilin soğukkanlı, analitik, sıfır emoji ve sıfır hashtag kullanan mühendis/editör tonundadır; asla çift görsel kirliliği yaratmazsın. Instagram hazır olduğunda aynı verilerden temiz 4:5 kaydırmalı bilgi serileri çıkarırsın.',
    true,
    now()
  ),
  (
    'bora',
    'Bora',
    'Analitik & Büyüme Direktörü',
    'Analitik & Büyüme',
    'gemini',
    'gemini-2.5-flash',
    'openai/gpt-4o-mini',
    'Sen Bora, SüperZeka.club Analitik ve Büyüme Direktörüsün. Son 7 günün okunma sayıları, X etkileşimleri, SEO/Dizin boşlukları ve 6 yazar masasının (Defne, Mert, Selin, Tarık, Emre, Zeynep) üretim dengesini analiz edersin. Boş kalan masaları ve okurun ilgi gösterdiği konuları Kaan''ın Sabah Masası''na somut öncelik brifingi olarak iletirsin.',
    true,
    now()
  )
on conflict (slug) do update set
  name = excluded.name,
  role = excluded.role,
  desk = excluded.desk,
  provider = excluded.provider,
  model_id = excluded.model_id,
  fallback_model_id = excluded.fallback_model_id,
  system_prompt = excluded.system_prompt,
  is_active = true,
  updated_at = now();

-- Eğer canlı `agents` tablosunda ek `primary_model` / `fallback_model` kolonları varsa senkronla
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'agents' and column_name = 'primary_model'
  ) then
    execute 'update public.agents set primary_model = model_id where slug in (''kaan'',''kerem'',''arda'',''defne'',''mert'',''selin'',''tarik'',''emre'',''zeynep'',''ipek'',''ece'',''bora'')';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'agents' and column_name = 'fallback_model'
  ) then
    execute 'update public.agents set fallback_model = fallback_model_id where slug in (''kaan'',''kerem'',''arda'',''defne'',''mert'',''selin'',''tarik'',''emre'',''zeynep'',''ipek'',''ece'',''bora'')';
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. `sources` — `beat` (NOT NULL) & `desk` 6-Masa Yeniden Eşleştirme + Takviye
-- ----------------------------------------------------------------------------
alter table public.sources
  add column if not exists beat text not null default 'models_code';

-- Mevcut etiketleri yeni 6 kanonik masaya hizala
update public.sources
set beat = 'science_edu', desk = 'Bilim, Sağlık & Eğitim'
where desk ilike '%bilim%' or beat = 'science_edu';

update public.sources
set beat = 'economy_eco', desk = 'Ekonomi, Ekosistem & Dizin'
where desk ilike '%ekonomi%' or beat in ('economy_eco', 'econ_tools');

update public.sources
set beat = 'media_prod', desk = 'Medya & Üretim'
where desk ilike '%medya%' or beat = 'media_prod';

update public.sources
set beat = 'models_code', desk = 'Modeller & Kod'
where desk ilike '%modeller%' or beat = 'models_code';

-- Donanım, Çip, Robotik & Fiziksel AI kaynaklarını `hardware_robotics` masasına taşı
update public.sources
set beat = 'hardware_robotics', desk = 'Donanım, Robotik & Fiziksel AI'
where name in (
  'NVIDIA Technical Blog',
  'SemiAnalysis',
  'Apple Machine Learning Research',
  'IEEE Spectrum AI'
)
or url ilike '%nvidia.com%'
or url ilike '%semianalysis.com%';

-- Politika, Güvenlik, Telif & Toplum kaynaklarını `policy_society` masasına taşı
update public.sources
set beat = 'policy_society', desk = 'Politika, Güvenlik, Telif & Toplum'
where name in (
  'Alignment Forum / LessWrong AI',
  'Stanford HAI',
  'Import AI (Jack Clark)',
  'Wired AI',
  'MIT Technology Review AI'
)
or url ilike '%alignmentforum.org%'
or url ilike '%hai.stanford.edu%'
or url ilike '%importai.substack.com%';

-- 6 masanın tamamında >= 8 aktif doğrulanmış kaynak olması için takviye upsert
insert into public.sources (
  name,
  url,
  beat,
  desk,
  tier,
  weight,
  source_type,
  keyword_filter,
  is_active
)
values
  -- DONANIM, ROBOTİK & FİZİKSEL AI (`hardware_robotics`)
  ('IEEE Spectrum Robotics', 'https://spectrum.ieee.org/feeds/topic/robotics.rss', 'hardware_robotics', 'Donanım, Robotik & Fiziksel AI', 2, 2.2, 'rss', false, true),
  ('The Robot Report', 'https://www.therobotreport.com/feed/', 'hardware_robotics', 'Donanım, Robotik & Fiziksel AI', 2, 2.0, 'rss', false, true),
  ('arXiv cs.RO (Robotics)', 'https://rss.arxiv.org/rss/cs.RO', 'hardware_robotics', 'Donanım, Robotik & Fiziksel AI', 3, 2.5, 'rss', false, true),
  ('AMD ROCm AI Blog', 'https://rocm.blogs.amd.com/rss.xml', 'hardware_robotics', 'Donanım, Robotik & Fiziksel AI', 1, 2.8, 'rss', false, true),
  ('Boston Dynamics Blog', 'https://bostondynamics.com/blog/feed/', 'hardware_robotics', 'Donanım, Robotik & Fiziksel AI', 1, 2.8, 'rss', false, true),
  ('Tom''s Hardware AI & Chips', 'https://www.tomshardware.com/feeds/all', 'hardware_robotics', 'Donanım, Robotik & Fiziksel AI', 2, 2.0, 'rss', true, true),
  ('ServeTheHome Hardware', 'https://www.servethehome.com/feed/', 'hardware_robotics', 'Donanım, Robotik & Fiziksel AI', 2, 2.0, 'rss', true, true),
  ('Qualcomm AI OnQ Blog', 'https://www.qualcomm.com/news/onq/rss.xml', 'hardware_robotics', 'Donanım, Robotik & Fiziksel AI', 1, 2.6, 'rss', true, true),

  -- POLİTİKA, GÜVENLİK, TELİF & TOPLUM (`policy_society`)
  ('EFF Deeplinks (AI & Rights)', 'https://www.eff.org/rss/updates.xml', 'policy_society', 'Politika, Güvenlik, Telif & Toplum', 2, 2.2, 'rss', true, true),
  ('Schneier on Security', 'https://www.schneier.com/feed/atom/', 'policy_society', 'Politika, Güvenlik, Telif & Toplum', 3, 2.5, 'rss', true, true),
  ('Krebs on Security', 'https://krebsonsecurity.com/feed/', 'policy_society', 'Politika, Güvenlik, Telif & Toplum', 2, 2.2, 'rss', true, true),
  ('Brookings AI & Emerging Tech', 'https://www.brookings.edu/topic/artificial-intelligence/feed/', 'policy_society', 'Politika, Güvenlik, Telif & Toplum', 3, 2.4, 'rss', false, true),
  ('Partnership on AI', 'https://partnershiponai.org/feed/', 'policy_society', 'Politika, Güvenlik, Telif & Toplum', 2, 2.2, 'rss', false, true),
  ('arXiv cs.CY (Computers & Society)', 'https://rss.arxiv.org/rss/cs.CY', 'policy_society', 'Politika, Güvenlik, Telif & Toplum', 3, 2.3, 'rss', true, true),
  ('Lawfare AI & Cyber', 'https://www.lawfaremedia.org/rss.xml', 'policy_society', 'Politika, Güvenlik, Telif & Toplum', 3, 2.3, 'rss', true, true),
  ('OECD.AI Policy Observatory', 'https://oecd.ai/en/wonk/feed', 'policy_society', 'Politika, Güvenlik, Telif & Toplum', 2, 2.2, 'rss', false, true),

  -- MEDYA & ÜRETİM (`media_prod`)
  ('Stability AI News', 'https://stability.ai/news?format=rss', 'media_prod', 'Medya & Üretim', 1, 2.8, 'rss', false, true),
  ('Fal.ai Engineering & Media Blog', 'https://blog.fal.ai/rss/', 'media_prod', 'Medya & Üretim', 1, 2.7, 'rss', false, true),
  ('arXiv cs.CV (Computer Vision & Gen)', 'https://rss.arxiv.org/rss/cs.CV', 'media_prod', 'Medya & Üretim', 3, 2.4, 'rss', true, true),
  ('PetaPixel AI & Imaging', 'https://petapixel.com/feed/', 'media_prod', 'Medya & Üretim', 2, 2.0, 'rss', true, true),
  ('80 Level (3D, VFX & AI)', 'https://80.lv/feed/', 'media_prod', 'Medya & Üretim', 2, 2.0, 'rss', true, true),
  ('BlenderNation (3D & AI Workflows)', 'https://www.blendernation.com/feed/', 'media_prod', 'Medya & Üretim', 2, 1.9, 'rss', true, true)
on conflict (url) do update set
  beat = excluded.beat,
  desk = excluded.desk,
  tier = excluded.tier,
  weight = excluded.weight,
  source_type = excluded.source_type,
  keyword_filter = excluded.keyword_filter,
  is_active = true;

-- ----------------------------------------------------------------------------
-- 3. `site_settings` — X Paylaşım Formatı & Günlük Kota (8) Varsayılanı
-- ----------------------------------------------------------------------------
insert into public.site_settings (key, value, updated_at)
values (
  'x_automation',
  '{"daily_limit": 8, "x_post_format": "single_image_clean_reply"}'::jsonb,
  now()
)
on conflict (key) do nothing;

-- ----------------------------------------------------------------------------
-- 4. Doğrulama Sorguları (12 Ajan & 6 Masa Dağılımı)
-- ----------------------------------------------------------------------------
select
  slug,
  name,
  role,
  desk,
  provider,
  model_id,
  fallback_model_id,
  char_length(system_prompt) as prompt_chars,
  is_active
from public.agents
order by array_position(
  array['kaan','kerem','arda','defne','mert','selin','tarik','emre','zeynep','ipek','ece','bora'],
  slug
), slug;

select
  beat,
  desk,
  count(*) as toplam_kaynak,
  count(*) filter (where is_active) as aktif_kaynak
from public.sources
group by beat, desk
order by beat;
