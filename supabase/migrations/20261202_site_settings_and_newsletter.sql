-- SüperZeka.club — Eksik Tablolar Migration (site_settings, newsletter_subscribers, contact_messages)
-- Supabase SQL Editor'de tek seferde ve güvenle (idempotent / IF NOT EXISTS) çalıştırılabilir.

-- 1) Otonom Cron ve Site Ayarları Tablosu (`site_settings`)
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

insert into public.site_settings (key, value, updated_at)
values (
  'autonomous_cron',
  jsonb_build_object(
    'enabled', true,
    'schedule', '0 */2 * * *',
    'last_run_at', null,
    'last_status', null
  ),
  now()
)
on conflict (key) do nothing;

-- 2) Haftalık Z Raporu Bülten Aboneleri (`newsletter_subscribers`)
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

-- 3) İletişim & Sponsorluk Mesajları (`contact_messages`)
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
