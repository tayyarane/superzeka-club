-- ============================================================================
-- SüperZeka.club — ADIM 8: Şema Senkronizasyonu, Ajan Hafıza Tablosu & İndeksler
-- Tamamen idempotenttir; sıfırdan veya canlı ortamda güvenle tekrar çalıştırılabilir.
-- ============================================================================

-- 1) `public.agents.temperature` kolonu (ajan bazlı deterministik / yaratıcı sıcaklık)
alter table public.agents
  add column if not exists temperature numeric(3, 2);

update public.agents set temperature = 0.15 where lower(slug) in ('kerem', 'arda') and temperature is null;
update public.agents set temperature = 0.25 where lower(slug) in ('kaan', 'bora') and temperature is null;
update public.agents set temperature = 0.35 where lower(slug) in ('defne', 'selin') and temperature is null;
update public.agents set temperature = 0.45 where lower(slug) in ('emre', 'ece', 'ipek') and temperature is null;
update public.agents set temperature = 0.55 where lower(slug) in ('mert', 'tarik', 'zeynep') and temperature is null;

-- 2) `public.agent_memory_entries` (Öğrenme Döngüsü 2: Kırmızı Kalem & Döngü 3: Benzetme Kara Listesi)
create table if not exists public.agent_memory_entries (
  id uuid primary key default gen_random_uuid(),
  agent_slug text not null,
  entry_type text not null,
  content text not null,
  article_id uuid references public.articles (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.agent_memory_entries enable row level security;

grant all on table public.agent_memory_entries to service_role;

-- 3) Sık kullanılan okuma & hafıza sorguları için performans indeksleri
create index if not exists articles_status_published_at_idx
  on public.articles (status, published_at desc nulls last, created_at desc);

create index if not exists articles_slug_idx
  on public.articles (slug);

create index if not exists articles_section_status_idx
  on public.articles (section, status);

create index if not exists agent_memory_entries_agent_type_created_idx
  on public.agent_memory_entries (agent_slug, entry_type, created_at desc);

create index if not exists agent_memory_entries_type_created_idx
  on public.agent_memory_entries (entry_type, created_at desc);
