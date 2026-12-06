-- SüperZeka.club — SPRINT 3 Migration:
-- 1) `public.article_comments` (Gerçek makale / atölye tartışma yorumları + RLS + indeks)
-- 2) `public.club_entries` (Canlı `/kulup` vitrin & Türkçe prompt kantini + RLS + seed)
-- 3) `public.tools` (Canlı `/dizin` ve `/dizin/[slug]` SEO için başlangıç araç seed'i)
-- 4) `public.articles` opsiyonel Atölye kolonları (`section`, `track`, `difficulty`, `duration`, `tools_needed`)
-- 5) Atomik beğeni artırma RPC fonksiyonları
-- Supabase SQL Editor'de tek blokta ve tekrar çalıştırılabilir (idempotent) olarak tasarlanmıştır.

-- ============================================================================
-- 1. PUBLIC.ARTICLE_COMMENTS
-- ============================================================================
create table if not exists public.article_comments (
  id uuid primary key default gen_random_uuid(),
  article_slug text not null,
  author_name text not null,
  author_role text,
  body text not null,
  likes_count integer not null default 0 check (likes_count >= 0),
  status text not null default 'published' check (status in ('published', 'pending', 'hidden')),
  created_at timestamptz not null default now()
);

create index if not exists article_comments_article_slug_idx
  on public.article_comments (article_slug, created_at desc);

alter table public.article_comments enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'article_comments'
      and policyname = 'Herkes yayinlanan yorumlari okuyabilir'
  ) then
    create policy "Herkes yayinlanan yorumlari okuyabilir"
      on public.article_comments
      for select
      to anon, authenticated
      using (status = 'published');
  end if;
end $$;

create or replace function public.increment_comment_likes(target_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count integer;
begin
  update public.article_comments
  set likes_count = likes_count + 1
  where id = target_id
    and status = 'published'
  returning likes_count into new_count;

  return coalesce(new_count, 0);
end;
$$;

-- ============================================================================
-- 2. PUBLIC.CLUB_ENTRIES (/kulup Kantini — Vitrin & Türkçe Prompt Kütüphanesi)
-- ============================================================================
create table if not exists public.club_entries (
  id uuid primary key default gen_random_uuid(),
  entry_type text not null check (entry_type in ('showcase', 'prompt')),
  title text not null,
  summary text not null,
  prompt_text text,
  tool_used text,
  category text,
  author_name text not null,
  author_role text,
  likes_count integer not null default 0 check (likes_count >= 0),
  status text not null default 'published' check (status in ('published', 'pending', 'hidden')),
  created_at timestamptz not null default now()
);

create index if not exists club_entries_type_status_created_idx
  on public.club_entries (entry_type, status, created_at desc);

create index if not exists club_entries_created_at_idx
  on public.club_entries (created_at desc);

alter table public.club_entries enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'club_entries'
      and policyname = 'Herkes yayinlanan kulup paylasimlarini okuyabilir'
  ) then
    create policy "Herkes yayinlanan kulup paylasimlarini okuyabilir"
      on public.club_entries
      for select
      to anon, authenticated
      using (status = 'published');
  end if;
end $$;

create or replace function public.increment_club_entry_likes(target_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count integer;
begin
  update public.club_entries
  set likes_count = likes_count + 1
  where id = target_id
    and status = 'published'
  returning likes_count into new_count;

  return coalesce(new_count, 0);
end;
$$;

-- ============================================================================
-- 3. SEED: PUBLIC.CLUB_ENTRIES (src/data/kulup.ts başlangıç kayıtları — idempotent)
-- ============================================================================
insert into public.club_entries (
  entry_type,
  title,
  summary,
  prompt_text,
  tool_used,
  category,
  author_name,
  author_role,
  likes_count,
  status
)
select
  seed.entry_type,
  seed.title,
  seed.summary,
  seed.prompt_text,
  seed.tool_used,
  seed.category,
  seed.author_name,
  seed.author_role,
  seed.likes_count,
  'published'
from (
  values
    (
      'prompt',
      'Karmaşık Konuyu 3 Katmanda Açıkla (Çocuk → Yetişkin → Uzman)',
      'Anlamakta zorlandığın herhangi bir teknik, finansal veya bilimsel kavramı 3 farklı derinlikte ve akılda kalıcı günlük benzetmelerle öğren.',
      E'Bana "[KONU: örn. Enflasyon sepeti veya Kuantum şifreleme]" konusunu 3 farklı katmanda, akıcı ve doğal Türkçe ile anlat:\n1) 12 yaşındaki meraklı birine anlatır gibi (tek bir günlük hayat benzetmesiyle, en fazla 4 cümle)\n2) Üniversite mezunu bir yetişkin için (neden önemli, günlük hayatımı nasıl etkiler?)\n3) Sektör uzmanı için (temel mekanizma, en sık yapılan 2 hata ve 1 derinleştirme sorusu).\nJargon kullanırsan parantez içinde sade karşılığını yaz.',
      'Claude / Gemini / ChatGPT',
      'Öğrenme',
      'Ece Yılmaz',
      'Editör • İstanbul',
      418
    ),
    (
      'prompt',
      'Haftalık Mutfak + Reyon Sıralı Market Planlayıcı',
      'Evdeki mevcut malzemeleri ziyan etmeden bütçeye uygun 5 akşamlık yemek planı ve dağınık olmayan market listesi çıkarır.',
      E'Evde [KİŞİ SAYISI] kişiyiz. Haftalık mutfak bütçemiz [BÜTÇE TL]. Dolapta şu an [MEVCUT MALZEMELER] var. [SEVMEDİKLERİMİZ] tüketmiyoruz.\nBana hafta içi her gün 30-40 dakikada yapılabilecek 5 ev yemeği menüsü planla. Ardından sadece eksik olanları "Manav", "Kasap/Şarküteri" ve "Temel Gıda" başlıklarıyla tam miktar yazarak listele. İsrafı sıfırlayan 1 küçük hazırlık tüyosu ekle.',
      'Herhangi bir ücretsiz model',
      'Günlük Hayat',
      'Mert Kaya',
      'Kulüp Üyesi • İzmir',
      312
    ),
    (
      'prompt',
      'Kıdemli Mühendis Gözüyle Kod & Mimari İnceleme',
      'Kodu sadece ''güzel olmuş'' diye övmek yerine gerçek edge-case, güvenlik ve performans açıklarını somut çözümle raporlar.',
      E'Aşağıdaki kodu acımasız ama yapıcı bir Principal Engineer gibi incele. Övgü yazma, doğrudan şu 4 başlıkta somut bulgu ver:\n1) Kritik hata veya veri kaybı riski (edge-case''ler)\n2) Güvenlik / doğrulama açığı\n3) Gereksiz karmaşıklık veya performans darboğazı\n4) En temiz yeniden yazım önerisi (diff mantığında kısa kod).\n\nKod:\n[KODU BURAYA YAPIŞTIR]',
      'Claude Sonnet 5 / DeepSeek R2',
      'Yazılım',
      'Kaan Demir',
      'Full-Stack Geliştirici • Ankara',
      289
    ),
    (
      'prompt',
      'Kibar Ama Net İş E-Postası / WhatsApp Mesajı Düzenleyici',
      'Kafandaki dağınık veya sinirli taslağı karşı tarafı kırmadan sınır koyan, profesyonel ve kısa bir mesaja dönüştürür.',
      E'Aşağıdaki kaba taslağımı profesyonel, net ve doğal Türkçe ile yeniden yaz. Klişe "saygılarımla arz ederim" kalıplarına kaçma; modern, doğrudan ama kibar bir ton kullan.\nBana 2 alternatif ver: (A) Kısa WhatsApp/Slack mesajı, (B) Resmi e-posta.\n\nHam taslağım:\n"[TASLAĞINI YAZ: örn. Geçen hafta konuştuğumuz revizeler hâlâ gelmedi, bütçe onaylanmadan ek iş yapamayız]"',
      'Claude Sonnet 5 / ChatGPT',
      'İş & Analiz',
      'Selin Arslan',
      'Ürün Yöneticisi • İstanbul',
      264
    ),
    (
      'prompt',
      'X (Twitter) & LinkedIn İçin Klişesiz İçerik Editörü',
      'AI kokan ''Dijital dünyada hızla değişen...'' girişlerini yasaklar; keskin, merak uyandıran ve okunaklı paylaşımlar üretir.',
      E'Aşağıdaki notlarımdan 1 adet vurucu paylaşım taslağı çıkar.\nKESİN YASAKLAR: "Hızla değişen dünyada", "oyun değiştirici", "devrim niteliğinde", gereksiz emoji yağmuru ve yapay heyecan kullanma.\nİSTEDİĞİM TON: Zeki, sade, gözleme dayalı ve bir arkadaşınla kahve içerken anlattığın kadar gerçek. İlk cümle doğrudan somut bir tespitle başlasın.\n\nNotlarım:\n[NOTLARINI YAPIŞTIR]',
      'Claude Sonnet 5',
      'İçerik',
      'Baran Öztürk',
      'İçerik Üreticisi • Bursa',
      197
    ),
    (
      'showcase',
      'KampüsRing — ODTÜ & İTÜ Ring Saatleri ve Doluluk Asistanı',
      'Sadece 1 cumartesi gününde AI kod asistanıyla yaptım. PDF ring tarifesini okuyup ''şu an en yakın duraktan kaç dk sonra geçiyor?'' sorusunu tek ekranda gösteriyor.',
      null,
      'Next.js, Tailwind, Cloudflare Pages',
      'Canlı Mini Web',
      'Deniz Aksoy',
      'Bilgisayar Müh. 2. Sınıf',
      94
    ),
    (
      'showcase',
      'EsnafFiş — Fotoğraftan Günlük Kasa & Gider Defteri',
      'Babamın kırtasiyesi için yaptım. Toptancı fişlerinin fotoğrafını Telegram''dan atınca ürün ve KDV tutarını otomatik Google Tablo''ya işliyor.',
      null,
      'Telegram Bot, Gemini Flash Vision, Google Sheets',
      'Telegram Akışı',
      'Emre Çelik',
      'Bağımsız Üretici',
      142
    ),
    (
      'showcase',
      'KiraRadarı — Sözleşme Risk Kontrol Listesi',
      'Kod bilmiyordum, Atölye rehberiyle ilk web aracımı yayına aldım. Kullanıcı kişisel verilerini silip metni yapıştırıyor; depozito ve tahliye maddelerini tek tek işaretliyor.',
      null,
      'Next.js, TypeScript, Yerel Kurallar + LLM',
      'Açık Şablon',
      'Zeynep Karaca',
      'Hukuk Öğrencisi',
      118
    ),
    (
      'showcase',
      'YKS Hata Avcısı — Yanlış Sorudan Mikro Ders Notu',
      'Denemede yanlış yaptığım sorunun fotoğrafını atıyorum; sadece çözümü değil ''hangi alt kazanımda takıldın?'' etiketini çıkarıp hafta sonu tekrar testi oluşturuyor.',
      null,
      'Next.js, LocalStorage, Vision API',
      'Öğrenci Projesi',
      'Arda Şahin',
      'Lise 12. Sınıf',
      87
    )
) as seed(entry_type, title, summary, prompt_text, tool_used, category, author_name, author_role, likes_count)
where not exists (
  select 1
  from public.club_entries existing
  where existing.entry_type = seed.entry_type
    and existing.title = seed.title
);

-- ============================================================================
-- 4. PUBLIC.TOOLS KOLON GARANTİSİ & BAŞLANGIÇ SEED'İ (src/data/dizin.ts)
-- ============================================================================
alter table public.tools
  add column if not exists tagline text,
  add column if not exists description text,
  add column if not exists categories text[] default '{}',
  add column if not exists pricing text not null default 'Freemium',
  add column if not exists pricing_detail text,
  add column if not exists turkish_score numeric(3,1) default 8.5,
  add column if not exists turkish_note text,
  add column if not exists best_for text,
  add column if not exists featured_on_home boolean default false,
  add column if not exists is_open_weights boolean default false,
  add column if not exists status text not null default 'published',
  add column if not exists updated_at timestamptz default now();

create unique index if not exists tools_slug_unique_idx
  on public.tools (slug);

insert into public.tools (
  slug,
  name,
  maker,
  tagline,
  description,
  categories,
  pricing,
  pricing_detail,
  turkish_score,
  turkish_note,
  best_for,
  url,
  featured_on_home,
  is_open_weights,
  status
)
values
  (
    'claude-sonnet',
    'Claude 4.5 Sonnet',
    'Anthropic',
    'Doğal Türkçe yazarlık ve yüksek isabetli kod mimarisi',
    'Çeviri kokmayan akıcı Türkçe üslubu, uzun belgeleri detay kaçırmadan analiz etme gücü ve temiz kod üretimiyle editoryal ve yazılım işlerinin favorisi.',
    array['Sohbet', 'Kod', 'Üretkenlik'],
    'Freemium',
    'Günlük ücretsiz limit • Pro $20/ay',
    9.7,
    'Deyim, üslup ve nüanslarda piyasadaki en doğal Türkçe.',
    'Yazılım geliştirme, uzun metin/sözleşme analizi, editoryal içerik',
    'https://claude.ai',
    true,
    false,
    'published'
  ),
  (
    'gemini-pro',
    'Gemini 2.5 Pro',
    'Google',
    'Dev bağlam penceresi, video/ses anlama ve Google ekosistemi',
    'Saatlik videoları, yüzlerce sayfalık PDF''leri ve kod depolarını tek seferde okuyabilen çok modlu güç merkezi. AI Studio üzerinden cömert ücretsiz kullanım sunar.',
    array['Sohbet', 'Kod', 'Üretkenlik', 'Ses & Video'],
    'Ücretsiz',
    'AI Studio & ücretsiz web katmanı çok cömert',
    9.4,
    'Teknik ve akademik Türkçede çok güçlü, sesli modda akıcı.',
    'Uzun video/PDF analizi, araştırma, ücretsiz yüksek limitli kullanım',
    'https://aistudio.google.com',
    true,
    false,
    'published'
  ),
  (
    'chatgpt-o-series',
    'ChatGPT (GPT-5 / o-serisi)',
    'OpenAI',
    'Çok yönlü günlük asistan, canlı ses ve derin araştırma',
    'Web araması, canlı sesli sohbet, görsel üretimi ve derin araştırma modunu tek çatı altında birleştiren en yaygın günlük yapay zeka asistanı.',
    array['Sohbet', 'Görsel', 'Ses & Video', 'Üretkenlik'],
    'Freemium',
    'Ücretsiz katman mevcut • Plus $20/ay',
    9.5,
    'Günlük konuşma dilinde ve canlı sesli sohbette son derece rahat.',
    'Günlük hayat asistanı, canlı sesli pratik, web destekli araştırma',
    'https://chatgpt.com',
    true,
    false,
    'published'
  ),
  (
    'deepseek-r',
    'DeepSeek R2 / V3',
    'DeepSeek',
    'Açık ağırlıklı muhakeme ve ultra düşük API maliyeti',
    'Matematik, algoritma ve mantık sorularında adım adım düşünme zinciri sunan; hem ücretsiz web uygulaması hem de bütçe dostu API fiyatıyla öne çıkan açık ağırlıklı model.',
    array['Sohbet', 'Kod'],
    'Ücretsiz',
    'Web uygulaması ücretsiz • API çok düşük maliyetli',
    8.8,
    'Mantık ve teknik sorularda çok iyi, edebi üslupta bazen sade kalabilir.',
    'Matematik/kod problemleri, bütçe dostu API projeleri, yerel kurulum',
    'https://chat.deepseek.com',
    false,
    true,
    'published'
  ),
  (
    'cursor-ide',
    'Cursor',
    'Anysphere',
    'Tüm projeyi anlayan yapay zeka odaklı kod editörü',
    'Klasör yapını, bileşenlerini ve hata günlüklerini doğrudan görerek çoklu dosya düzenlemesi yapan; tek başına geliştiricileri küçük bir ekip hızına çıkaran IDE.',
    array['Kod', 'Üretkenlik'],
    'Freemium',
    'Ücretsiz Hobby plan • Pro $20/ay',
    9.3,
    'Türkçe talimatları anlayıp temiz TypeScript/Python kodu üretir.',
    'Web/mobil uygulama geliştirme, hızlı prototipleme, kod refaktör',
    'https://cursor.com',
    false,
    false,
    'published'
  ),
  (
    'flux-pro-dev',
    'FLUX.1 & Ideogram',
    'Black Forest Labs / Ideogram',
    'Tipografi hatasız afiş, ürün çekimi ve editoryal görsel',
    'Görselin içine düzgün Türkçe yazı yazabilen, fotoğraf gerçekçiliği yüksek ve yapay plastik parıltıdan uzak yeni nesil görsel üretim modelleri.',
    array['Görsel'],
    'Freemium',
    'Günlük ücretsiz kredi + açık ağırlıklı yerel sürüm',
    8.9,
    'Türkçe harfleri (ğ, ş, ç, ö, ü, İ) görsel içinde yüksek isabetle çizer.',
    'Kapak tasarımı, afiş, sosyal medya görselleri, ürün konsepti',
    'https://blackforestlabs.ai',
    false,
    true,
    'published'
  ),
  (
    'notebooklm',
    'NotebookLM',
    'Google',
    'Yalnızca kendi kaynaklarına dayanan araştırma defteri',
    'PDF, YouTube videosu ve ders notlarını yükleyip halüsinasyonsuz soru-cevap, zihin haritası ve Türkçe sesli podcast özeti üreten ücretsiz çalışma aracı.',
    array['Üretkenlik', 'Ses & Video'],
    'Ücretsiz',
    'Tamamen ücretsiz Google hesabı ile çalışır',
    9.2,
    'Türkçe kaynak analizi ve sesli özet akışı şaşırtıcı derecede doğal.',
    'Üniversite dersleri, literatür taraması, toplantı/rapor özeti',
    'https://notebooklm.google.com',
    false,
    false,
    'published'
  ),
  (
    'perplexity-search',
    'Perplexity',
    'Perplexity AI',
    'Kaynak linkli, reklamsız yeni nesil cevap motoru',
    'Onlarca sekme açıp reklam dolu sitelerde boğulmak yerine güncel web kaynaklarını tarayıp her cümleyi tıklanabilir referansla özetleyen araştırma motoru.',
    array['Sohbet', 'Üretkenlik'],
    'Freemium',
    'Ücretsiz sınırsız hızlı arama • Pro $20/ay',
    9.1,
    'Türkçe haber ve yerel mevzuat kaynaklarını başarıyla tarar.',
    'Hızlı piyasa araştırması, kaynak doğrulama, alışveriş karşılaştırması',
    'https://perplexity.ai',
    false,
    false,
    'published'
  ),
  (
    'ollama-local',
    'Ollama',
    'Ollama',
    'Kendi bilgisayarında tek komutla gizli yapay zeka çalıştır',
    'Açık ağırlıklı modelleri (Llama, Qwen, Gemma, DeepSeek) internet olmadan, sıfır abonelikle ve %100 veri gizliliğiyle yerel makinenizde çalıştırmanın en kolay yolu.',
    array['Kod', 'Sohbet'],
    'Ücretsiz',
    '%100 Ücretsiz & Açık Kaynak',
    8.6,
    'Seçilen açık modele göre değişir (Qwen & Gemma Türkçede çok başarılı).',
    'Gizli belge analizi, çevrimdışı kullanım, yerel geliştirme',
    'https://ollama.com',
    false,
    true,
    'published'
  )
on conflict (slug) do nothing;

-- ============================================================================
-- 5. PUBLIC.ARTICLES OPSİYONEL ATÖLYE ALANLARI (idempotent)
-- ============================================================================
alter table public.articles
  add column if not exists section text not null default 'nabiz',
  add column if not exists track text,
  add column if not exists difficulty text,
  add column if not exists duration text,
  add column if not exists tools_needed text[] default '{}';
