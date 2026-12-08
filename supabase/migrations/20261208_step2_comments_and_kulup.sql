-- ============================================================================
-- SüperZeka.club — ADIM 2: Yorum & Kulüp RLS İzinleri + Kulüp Şeffaflık Temizliği
-- ============================================================================
-- 1) `public.article_comments` ve `public.club_entries` için `anon` ve
--    `authenticated` rollerine `SELECT, INSERT` yetkilerini + atomik beğeni
--    RPC çalıştırma yetkilerini garantiler.
-- 2) Her iki tablo için temiz, doğrulanmış `SELECT` ve `INSERT` RLS
--    politikalarını idempotent biçimde tanımlar.
-- 3) `public.club_entries` başlangıç tohum kayıtlarındaki şişirilmiş beğeni
--    sayılarını (`94–418`) ve reşit olmayan öğrenci detaylarını (`Lise 12. Sınıf`
--    vb.) temizleyerek `likes_count = 0`, `author_role = 'Örnek Şablon • SüperZeka.club'`
--    haline getirir.
--
-- Tamamen idempotenttir; Supabase SQL Editor'de güvenle tekrar çalıştırılabilir.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Şema & Tablo GRANT Yetkileri
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select, insert on table public.article_comments to anon, authenticated;
grant select, insert on table public.club_entries to anon, authenticated;

do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'increment_comment_likes'
  ) then
    grant execute on function public.increment_comment_likes(uuid) to anon, authenticated;
  end if;

  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'increment_club_entry_likes'
  ) then
    grant execute on function public.increment_club_entry_likes(uuid) to anon, authenticated;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. RLS Garanti: `public.article_comments`
-- ----------------------------------------------------------------------------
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

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'article_comments'
      and policyname = 'Okurlar makalelere yeni yorum ekleyebilir'
  ) then
    create policy "Okurlar makalelere yeni yorum ekleyebilir"
      on public.article_comments
      for insert
      to anon, authenticated
      with check (
        status = 'published'
        and char_length(btrim(article_slug)) >= 2
        and char_length(btrim(author_name)) between 2 and 80
        and char_length(btrim(body)) between 3 and 2000
        and coalesce(likes_count, 0) = 0
      );
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. RLS Garanti: `public.club_entries`
-- ----------------------------------------------------------------------------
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

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'club_entries'
      and policyname = 'Okurlar kulube yeni proje veya prompt ekleyebilir'
  ) then
    create policy "Okurlar kulube yeni proje veya prompt ekleyebilir"
      on public.club_entries
      for insert
      to anon, authenticated
      with check (
        status = 'published'
        and entry_type in ('showcase', 'prompt')
        and char_length(btrim(title)) between 3 and 160
        and char_length(btrim(summary)) between 5 and 2000
        and char_length(btrim(author_name)) between 2 and 80
        and coalesce(likes_count, 0) = 0
      );
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 4. Kulüp Başlangıç Tohum Kayıtları Şeffaflık Temizliği
--    Şişirilmiş beğeni (94–418) ve reşit olmayan öğrenci detayları temizlenir.
-- ----------------------------------------------------------------------------
update public.club_entries
set
  likes_count = 0,
  author_name = 'SüperZeka.club',
  author_role = 'Örnek Şablon • SüperZeka.club'
where title in (
  'Karmaşık Konuyu 3 Katmanda Açıkla (Çocuk → Yetişkin → Uzman)',
  'Haftalık Mutfak + Reyon Sıralı Market Planlayıcı',
  'Kıdemli Mühendis Gözüyle Kod & Mimari İnceleme',
  'Kibar Ama Net İş E-Postası / WhatsApp Mesajı Düzenleyici',
  'X (Twitter) & LinkedIn İçin Klişesiz İçerik Editörü',
  'KampüsRing — ODTÜ & İTÜ Ring Saatleri ve Doluluk Asistanı',
  'EsnafFiş — Fotoğraftan Günlük Kasa & Gider Defteri',
  'KiraRadarı — Sözleşme Risk Kontrol Listesi',
  'YKS Hata Avcısı — Yanlış Sorudan Mikro Ders Notu',
  'Sınav Hata Avcısı — Yanlış Sorudan Mikro Ders Notu'
)
or author_role ilike '%Lise%'
or author_role ilike '%12. Sınıf%'
or author_role ilike '%2. Sınıf%';

-- Reşit olmayan öğrenci vurgusunu içeren örnek vitrin kartını nötr şablona çevir
update public.club_entries
set
  title = 'Sınav Hata Avcısı — Yanlış Sorudan Mikro Ders Notu',
  category = 'Açık Şablon',
  summary = 'Örnek çalışma asistanı: Deneme sınavlarında yanlış yapılan soruların görselini analiz ederek hangi alt kazanımda eksiklik olduğunu etiketler ve tekrar testi çıkarır.',
  author_name = 'SüperZeka.club',
  author_role = 'Örnek Şablon • SüperZeka.club',
  likes_count = 0
where title in (
  'YKS Hata Avcısı — Yanlış Sorudan Mikro Ders Notu',
  'Sınav Hata Avcısı — Yanlış Sorudan Mikro Ders Notu'
)
or category = 'Öğrenci Projesi';

commit;

-- Doğrulama çıktısı:
select entry_type, title, author_name, author_role, likes_count, status
from public.club_entries
order by entry_type, created_at desc;
