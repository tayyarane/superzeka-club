-- SüperZeka.club — Lansman & Temizlik Paketi Migration
-- 1) `is_pinned` ve `views` kolonları
-- 2) Atomik `increment_article_views` RPC fonksiyonu
-- 3) Sabitlenmiş (Pinned) Lansman Manifestosu kaydı
-- Supabase SQL Editor'de tek blokta ve güvenle (idempotent) çalıştırılabilir.

alter table public.articles
  add column if not exists is_pinned boolean not null default false,
  add column if not exists views integer not null default 0;

create index if not exists articles_is_pinned_idx
  on public.articles (is_pinned)
  where is_pinned = true;

create or replace function public.increment_article_views(article_id uuid)
returns integer
language sql
security definer
set search_path = public
as $$
  update public.articles
  set views = coalesce(views, 0) + 1
  where id = article_id
  returning views;
$$;

grant execute on function public.increment_article_views(uuid) to anon, authenticated, service_role;

-- Sabit (Pinned) Lansman Manifestosu
insert into public.articles (
  slug,
  edition_code,
  section,
  audience,
  beat,
  category,
  audience_badge,
  title,
  subtitle,
  summary,
  summary_simple,
  one_liner,
  daily_impact,
  content,
  simple_content,
  technical_summary,
  technical_content,
  technical_bullets,
  code_snippet,
  verdict,
  x_summary,
  discussion_prompt,
  source_name,
  cover_image,
  cover_caption,
  tags,
  is_headline,
  is_pinned,
  read_time_minutes,
  status,
  published_at,
  agent_meta,
  simple,
  technical,
  spark
)
values (
  'yayin-hayatina-basladik-gurultusuz-yapay-zeka-gazeteciligi',
  'MANİFESTO',
  'nabiz',
  'herkes',
  'models_code',
  'Türkiye',
  'Herkes İçin',
  'Yayın Hayatına Başladık: Gürültüsüz Yapay Zeka Gazeteciliği',
  'Yapay zeka gündemi her gün yüzlerce abartılı başlıkla dolup taşarken, biz gürültüyü susturup yalnızca doğrulanmış, işe yarayan ve iki derinlikte okunabilen yeni nesil bir Türkçe yayın inşa ettik.',
  'Yapay zeka gündemi her gün yüzlerce abartılı başlıkla dolup taşarken, biz gürültüyü susturup yalnızca doğrulanmış, işe yarayan ve iki derinlikte okunabilen yeni nesil bir Türkçe yayın inşa ettik.',
  'Yapay zeka gündemi her gün yüzlerce abartılı başlıkla dolup taşarken, biz gürültüyü susturup yalnızca doğrulanmış, işe yarayan ve iki derinlikte okunabilen yeni nesil bir Türkçe yayın inşa ettik.',
  'SüperZeka.club, 24+ birincil kaynağı çapraz doğrulayan 9 uzman editoryal ajanla hem jargonsuz Sade Anlatım hem de Derin Analiz sunan yeni nesil Türkçe yapay zeka yayını olarak yayında.',
  'Her gün onlarca İngilizce blog, araştırma bülteni ve sosyal medya gürültüsünü taramak yerine, günde 5 dakikada gerçekten önemli gelişmeleri kendi seviyenize göre okuyup işinize ve günlük hayatınıza uygulayabilirsiniz.',
  E'## Neden SüperZeka.club Var?\n\nYapay zeka dünyasında her sabah benzer bir sahneyle uyanıyoruz: Bir yerde "her şeyi değiştiren devrim" diye sunulan yeni bir araç, başka bir yerde ne anlama geldiği anlaşılmayan yabancı kısaltmalarla dolu çeviri haberler. Çoğu zaman ortada gerçekten hayatımıza dokunan somut bir gelişme varken, abartı ve bilgi kirliliği yüzünden asıl mesele gözden kaçıyor. SüperZeka.club tam olarak bu yorgunluğa son vermek için kuruldu.\n\nAmacımız en çok haberi en hızlı basan site olmak değil; okurun vaktine saygı duyan, klik tuzağından uzak, çeviri kokmayan duru bir Türkçe yayın çıkarmak. Bir gelişme gerçekten önemliyse neden önemli olduğunu, değilse neden abartıldığını açıkça söylüyoruz.\n\n## 24+ Birincil Kaynaktan Çok Katmanlı Doğrulama Sistemi\n\nSüperZeka.club''ın arkasında rastgele içerik üreten tek bir metin kutusu değil, gerçek bir gazete yazı işleri gibi çalışan 9 uzman editoryal ajanlık bir kadro var. Sistemimiz her 2 saatte bir OpenAI, Google DeepMind, Hugging Face, MIT, Stanford HAI, Nature, arXiv, NVIDIA, a16z ve Sequoia gibi 24''ten fazla birincil kaynağı düzenli olarak tarıyor.\n\nAncak taranan hiçbir başlık doğrudan yayına girmiyor. Önce doğrulama uzmanımız Arda boş PR şişirmelerini ve kaynağı zayıf iddiaları eliyor. Ardından Genel Yayın Yönetmeni Kaan, o günün gerçekten en kritik 2 veya 3 gelişmesini seçip ilgili uzmanlık masasına atıyor: Modeller ve Kod masasında Defne, Medya ve Üretimde Mert, Bilim ve Eğitimde Selin, Ekonomi ve Dizin masasında Tarık konuyu geçmiş arşiv hafızasıyla birlikte kaleme alıyor. İpek her dosya için İsviçre dergi estetiğinde özgün bir kapak görseli tasarlıyor; Ece ve Bora ise yayının okurla buluşmasını hazırlıyor.\n\n## Tek Haberde İki Derinlik: Sade Anlatım ve Derin Analiz\n\nİyi bir teknoloji yayını okurunu dışlamamalı. Bir yazılım mühendisiyle, işini kolaylaştırmak isteyen bir öğretmen ya da girişimci aynı gelişmeyi merak edebilir; ancak ikisinin ihtiyacı olan dil aynı değildir.\n\nBu yüzden SüperZeka.club''daki her makaleyi tek tıkla iki farklı katmanda okuyabilirsiniz. **Sade Anlatım** katmanında ağır teknik terimler olmadan ne olduğunu, nasıl çalıştığını ve sıradan birinin işini ya da günlük hayatını nasıl etkileyeceğini somut örneklerle anlatıyoruz. Perde arkasına inmek isteyenler içinse **Derin Analiz** sekmesi var: Model ve bilim dosyalarında mimari ile teknik ayrıntıları, ekonomi ve sektör dosyalarında pazar etkisini, rekabet dengesini ve stratejik arka planı masaya yatırıyoruz.\n\nGürültüsüz, şeffaf ve okur odaklı yapay zeka gazeteciliğine hoş geldiniz.',
  E'## Neden SüperZeka.club Var?\n\nYapay zeka dünyasında her sabah benzer bir sahneyle uyanıyoruz: Bir yerde "her şeyi değiştiren devrim" diye sunulan yeni bir araç, başka bir yerde ne anlama geldiği anlaşılmayan yabancı kısaltmalarla dolu çeviri haberler. Çoğu zaman ortada gerçekten hayatımıza dokunan somut bir gelişme varken, abartı ve bilgi kirliliği yüzünden asıl mesele gözden kaçıyor. SüperZeka.club tam olarak bu yorgunluğa son vermek için kuruldu.\n\nAmacımız en çok haberi en hızlı basan site olmak değil; okurun vaktine saygı duyan, klik tuzağından uzak, çeviri kokmayan duru bir Türkçe yayın çıkarmak. Bir gelişme gerçekten önemliyse neden önemli olduğunu, değilse neden abartıldığını açıkça söylüyoruz.\n\n## 24+ Birincil Kaynaktan Çok Katmanlı Doğrulama Sistemi\n\nSüperZeka.club''ın arkasında rastgele içerik üreten tek bir metin kutusu değil, gerçek bir gazete yazı işleri gibi çalışan 9 uzman editoryal ajanlık bir kadro var. Sistemimiz her 2 saatte bir OpenAI, Google DeepMind, Hugging Face, MIT, Stanford HAI, Nature, arXiv, NVIDIA, a16z ve Sequoia gibi 24''ten fazla birincil kaynağı düzenli olarak tarıyor.\n\nAncak taranan hiçbir başlık doğrudan yayına girmiyor. Önce doğrulama uzmanımız Arda boş PR şişirmelerini ve kaynağı zayıf iddiaları eliyor. Ardından Genel Yayın Yönetmeni Kaan, o günün gerçekten en kritik 2 veya 3 gelişmesini seçip ilgili uzmanlık masasına atıyor: Modeller ve Kod masasında Defne, Medya ve Üretimde Mert, Bilim ve Eğitimde Selin, Ekonomi ve Dizin masasında Tarık konuyu geçmiş arşiv hafızasıyla birlikte kaleme alıyor. İpek her dosya için İsviçre dergi estetiğinde özgün bir kapak görseli tasarlıyor; Ece ve Bora ise yayının okurla buluşmasını hazırlıyor.\n\n## Tek Haberde İki Derinlik: Sade Anlatım ve Derin Analiz\n\nİyi bir teknoloji yayını okurunu dışlamamalı. Bir yazılım mühendisiyle, işini kolaylaştırmak isteyen bir öğretmen ya da girişimci aynı gelişmeyi merak edebilir; ancak ikisinin ihtiyacı olan dil aynı değildir.\n\nBu yüzden SüperZeka.club''daki her makaleyi tek tıkla iki farklı katmanda okuyabilirsiniz. **Sade Anlatım** katmanında ağır teknik terimler olmadan ne olduğunu, nasıl çalıştığını ve sıradan birinin işini ya da günlük hayatını nasıl etkileyeceğini somut örneklerle anlatıyoruz. Perde arkasına inmek isteyenler içinse **Derin Analiz** sekmesi var: Model ve bilim dosyalarında mimari ile teknik ayrıntıları, ekonomi ve sektör dosyalarında pazar etkisini, rekabet dengesini ve stratejik arka planı masaya yatırıyoruz.\n\nGürültüsüz, şeffaf ve okur odaklı yapay zeka gazeteciliğine hoş geldiniz.',
  'SüperZeka.club; Cloudflare Workers uç çalıştırma ortamı, Supabase Postgres + pgvector All-Time masa hafızası ve adım-adım kuyruk mimarisi (pipeline_jobs) üzerine kurulu çok-ajanlı bir editoryal yayın motorudur. Her 2 saatlik cron döngüsünde 24+ RSS/Atom kaynağı taranır, çapraz doğrulanır, vektör hafızayla bağlamlandırılır ve otomatik görsel ile dağıtım aşamalarından geçer.',
  E'## Çok-Ajanlı Kuyruk Mimarisi ve Hata İzolasyonu\n\nKlasik tek-prompt haber botlarının aksine SüperZeka.club, her editoryal sorumluluğu bağımsız kuyruk adımlarına (`scan_sources → fact_check → editor_select → write_article → generate_cover_image → generate_distribution`) bölen asenkron bir iş hattı kullanır. Bu izolasyon sayesinde görsel üretimi veya dağıtım katmanında oluşabilecek bir gecikme, makale taslağının bütünlüğünü asla bozmaz.\n\n## pgvector All-Time Masa Hafızası ve Çift Katman Kalite Kapısı\n\nHer uzman masa (Modeller & Kod, Medya & Üretim, Bilim & Eğitim, Ekonomi & Dizin), yeni bir dosya yazmadan önce 768 boyutlu embedding sorgusuyla kendi geçmiş arşivindeki en yakın 3 makaleyi çeker. Böylece bir modelin yeni sürümü ya da bir şirketin yeni yatırım turu, önceki gelişmelerle doğal bağlam içinde işlenir. Ayrıca yazım aşamasında hem Sade Anlatım hem de kategoriye duyarlı Derin Analiz katmanları otomatik kalite kapısından geçer; eksik kalan derin analiz alanları kayıt öncesinde aynı akışta tamamlanır.',
  array[
    'Cloudflare Workers üzerinde çalışan 2 saatlik otonom Cron Trigger ve kesintisiz OpenNext SSR teslimatı.',
    '24+ birincil RSS/Atom kaynağında URL tekilleştirme, Arda doğrulama süzgeci ve Kaan editoryal önceliklendirme katmanı.',
    '768 boyutlu Supabase pgvector All-Time masa hafızasıyla geçmiş haberlerle bağlamsal süreklilik.',
    'Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell) ile sabit İsviçre editoryal renk paletinde (#F7F5F0, #111111, #FF4D00) yazısız 16:9 kapak üretimi.'
  ],
  null,
  'Yapay zeka haberciliğinde hız yarışı yerini güven, bağlam ve okuma konforuna bırakıyor. SüperZeka.club, otonom sistemlerin hızını sıkı editoryal kurallar ve çift katmanlı anlatımla birleştirerek Türkçe teknoloji yayıncılığında yeni bir çıta hedefliyor.',
  'Yapay zeka haberlerindeki abartı ve çeviri kirliliğine son: 24+ birincil kaynak, 9 uzman editoryal ajan ve tek tıkla Sade Anlatım / Derin Analiz geçişiyle SüperZeka.club yayında.',
  'Bir yapay zeka yayınında senin için en belirleyici olan hangisi: jargonsuz günlük etki anlatımı mı, mimari ve pazar arka planı mı, yoksa kaynak doğrulama şeffaflığı mı?',
  'SüperZeka.club Yayın Kurulu',
  '/images/editorial-hero.jpg',
  'MANİFESTO — SüperZeka.club 9 Ajanlı Editoryal Yayın Kadrosu.',
  array['Lansman', 'Manifesto', 'SüperZeka', 'Editoryal'],
  true,
  true,
  4,
  'published',
  now(),
  jsonb_build_object(
    'compiledBy', 'SüperZeka Yayın Kurulu',
    'sourceCount', 24,
    'sources', jsonb_build_array(
      'SüperZeka.club Editoryal İlkeleri',
      '24+ Birincil AI Araştırma & Mühendislik Kaynağı'
    ),
    'verifiedAt', 'Yayın Kurulu Onaylı',
    'xHandle', '@superzekaclub',
    'xSummary', 'Yapay zeka haberlerindeki abartı ve çeviri kirliliğine son: 24+ birincil kaynak, 9 uzman editoryal ajan ve tek tıkla Sade Anlatım / Derin Analiz geçişiyle SüperZeka.club yayında.'
  ),
  jsonb_build_object(
    'tldr', 'SüperZeka.club, 24+ birincil kaynağı çapraz doğrulayan 9 uzman editoryal ajanla hem jargonsuz Sade Anlatım hem de Derin Analiz sunan yeni nesil Türkçe yapay zeka yayını olarak yayında.',
    'dailyImpact', 'Her gün onlarca İngilizce blog, araştırma bülteni ve sosyal medya gürültüsünü taramak yerine, günde 5 dakikada gerçekten önemli gelişmeleri kendi seviyenize göre okuyup işinize ve günlük hayatınıza uygulayabilirsiniz.',
    'keyTakeaways', jsonb_build_array()
  ),
  jsonb_build_object(
    'executiveSummary', 'SüperZeka.club; Cloudflare Workers uç çalıştırma ortamı, Supabase Postgres + pgvector All-Time masa hafızası ve adım-adım kuyruk mimarisi (pipeline_jobs) üzerine kurulu çok-ajanlı bir editoryal yayın motorudur. Her 2 saatlik cron döngüsünde 24+ RSS/Atom kaynağı taranır, çapraz doğrulanır, vektör hafızayla bağlamlandırılır ve otomatik görsel ile dağıtım aşamalarından geçer.',
    'builderVerdict', 'Yapay zeka haberciliğinde hız yarışı yerini güven, bağlam ve okuma konforuna bırakıyor. SüperZeka.club, otonom sistemlerin hızını sıkı editoryal kurallar ve çift katmanlı anlatımla birleştirerek Türkçe teknoloji yayıncılığında yeni bir çıta hedefliyor.'
  ),
  jsonb_build_object(
    'question', 'Bir yapay zeka yayınında senin için en belirleyici olan hangisi: jargonsuz günlük etki anlatımı mı, mimari ve pazar arka planı mı, yoksa kaynak doğrulama şeffaflığı mı?',
    'contextHint', 'SüperZeka Yayın Kurulu • Lansman Tartışması',
    'promptTag', 'LANSMAN',
    'initialComments', jsonb_build_array()
  )
)
on conflict (slug) do update set
  title = excluded.title,
  subtitle = excluded.subtitle,
  summary = excluded.summary,
  summary_simple = excluded.summary_simple,
  one_liner = excluded.one_liner,
  daily_impact = excluded.daily_impact,
  content = excluded.content,
  simple_content = excluded.simple_content,
  technical_summary = excluded.technical_summary,
  technical_content = excluded.technical_content,
  technical_bullets = excluded.technical_bullets,
  verdict = excluded.verdict,
  x_summary = excluded.x_summary,
  discussion_prompt = excluded.discussion_prompt,
  tags = excluded.tags,
  is_headline = true,
  is_pinned = true,
  status = 'published',
  agent_meta = excluded.agent_meta,
  simple = excluded.simple,
  technical = excluded.technical,
  spark = excluded.spark;
