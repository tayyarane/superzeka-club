-- SüperZeka.club — Ece Sosyal Dağıtım & Tam Otonom Cron Ayarları Migration
-- Supabase SQL Editor'de doğrudan ve güvenle (idempotent) çalıştırılabilir.

-- 1) Makalelere Ece dağıtım paketi (X flood, LinkedIn, bülten spotu) sütunu ekle
alter table public.articles
  add column if not exists distribution jsonb;

-- 2) Otonom cron anahtarı ve sistem ayarları için site_settings tablosu
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);

alter table public.site_settings enable row level security;

insert into public.site_settings (key, value)
values (
  'autonomous_cron',
  '{"enabled": true, "schedule": "0 */2 * * *", "last_run_at": null}'::jsonb
)
on conflict (key) do nothing;

-- 3) Ece ajanını `gemini-2.5-flash` varsayılanına hizala (model_id boşsa veya güncellenmesi gerekiyorsa)
update public.agents
set
  provider = 'gemini',
  model_id = 'gemini-2.5-flash',
  updated_at = now()
where lower(slug) = 'ece';
