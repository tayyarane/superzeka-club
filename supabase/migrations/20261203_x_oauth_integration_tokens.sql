-- SüperZeka.club — X API v2 + OAuth 2.0 (PKCE) Güvenli Token ve Paylaşım Takip Migration
-- NOT: Token'lar kesinlikle `site_settings` tablosuna yazılmaz.
-- `integration_tokens` tablosu RLS aktif ve yalnızca `service_role` erişimlidir.
-- Supabase SQL Editor'de tek blokta ve güvenle (idempotent) çalıştırılabilir.

create table if not exists public.integration_tokens (
  provider text primary key,
  access_token text not null,
  refresh_token text,
  expires_at timestamptz not null,
  account_handle text,
  auto_post_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.integration_tokens enable row level security;

-- `anon` ve `authenticated` rollerinin doğrudan okuma/yazma yetkisini tamamen kapat (sadece service_role)
revoke all on table public.integration_tokens from anon, authenticated;

-- Makale tablosuna X paylaşım takip kolonları (mükerrer paylaşım ve günlük 3 haber limiti için)
alter table public.articles
  add column if not exists x_posted_at timestamptz,
  add column if not exists x_tweet_id text,
  add column if not exists x_reply_tweet_id text;

create index if not exists articles_x_posted_at_idx
  on public.articles (x_posted_at desc)
  where x_posted_at is not null;
