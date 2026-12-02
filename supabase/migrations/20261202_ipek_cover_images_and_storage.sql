-- SüperZeka.club — İpek Görsel Üretim Hattı: Kapak Görseli Sütunu & Public Storage Bucket
-- Supabase SQL Editor'de doğrudan ve güvenle (idempotent) çalıştırılabilir.

-- 1) Makalelere `cover_image_url` ve ajanlara `avatar_url` sütunlarını ekle
alter table public.articles
  add column if not exists cover_image_url text;

alter table public.agents
  add column if not exists avatar_url text;

-- 2) Public Storage bucket oluştur (`article-covers`) — kapaklar ve ekip avatarları için
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'article-covers',
  'article-covers',
  true,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 3) Public okuma (SELECT) RLS politikası (upload/update service_role üzerinden yapılır)
do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Herkes article-covers gorsellerini okuyabilir'
  ) then
    create policy "Herkes article-covers gorsellerini okuyabilir"
      on storage.objects for select
      using (bucket_id = 'article-covers');
  end if;
end $$;
