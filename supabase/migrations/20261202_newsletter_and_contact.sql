-- SüperZeka.club — Trafik, SEO & Büyüme Paketi Migration
-- 1) `newsletter_subscribers` ("Haftalık Z Raporu" bülten aboneleri)
-- 2) `contact_messages` (`/iletisim` sponsorluk ve iş birliği formu)
-- Supabase SQL Editor'de tek blokta ve güvenle (idempotent) çalıştırılabilir.

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  source text not null default 'site',
  created_at timestamptz not null default now()
);

create index if not exists newsletter_subscribers_created_at_idx
  on public.newsletter_subscribers (created_at desc);

alter table public.newsletter_subscribers enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'newsletter_subscribers'
      and policyname = 'Herkes haftalik bultene kaydolabilir'
  ) then
    create policy "Herkes haftalik bultene kaydolabilir"
      on public.newsletter_subscribers for insert
      with check (true);
  end if;
end $$;

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  topic text not null default 'Genel İletişim',
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_created_at_idx
  on public.contact_messages (created_at desc);

alter table public.contact_messages enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'contact_messages'
      and policyname = 'Herkes iletisim mesaji gonderebilir'
  ) then
    create policy "Herkes iletisim mesaji gonderebilir"
      on public.contact_messages for insert
      with check (true);
  end if;
end $$;
