-- SüperZeka.club Supabase Referans Şeması (articles, tools, subscribers)

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  edition_code text,
  section text not null default 'nabiz', -- 'nabiz' | 'atolye'
  title text not null,
  subtitle text,
  category text not null default 'Modeller',
  track text, -- Atölye için: 'Günlük Hayat' | 'Üretim Masası'
  audience_badge text,
  difficulty text default 'Başlangıç',
  duration text default '5 Dakika',
  tools_needed text[] default '{}',
  read_time_minutes integer default 4,
  cover_image text,
  cover_caption text,
  tags text[] default '{}',
  is_headline boolean default false,
  agent_meta jsonb,
  simple jsonb,
  technical jsonb,
  spark jsonb,
  status text not null default 'draft', -- 'draft' | 'published'
  published_at timestamptz default now(),
  created_at timestamptz default now()
);

create table if not exists public.tools (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  maker text not null,
  tagline text,
  description text,
  categories text[] default '{}',
  pricing text not null default 'Freemium', -- 'Ücretsiz' | 'Freemium' | 'Ücretli'
  pricing_detail text,
  turkish_score numeric(3,1) default 8.5,
  turkish_note text,
  best_for text,
  url text not null,
  featured_on_home boolean default false,
  is_open_weights boolean default false,
  status text not null default 'draft', -- 'draft' | 'published'
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  audience_pref text default 'Herkes İçin',
  created_at timestamptz default now()
);

-- RLS Politikaları
alter table public.articles enable row level security;
alter table public.tools enable row level security;
alter table public.subscribers enable row level security;

create policy "Herkes yayinlanan makaleleri okuyabilir"
  on public.articles for select
  using (status = 'published');

create policy "Herkes yayinlanan araclari okuyabilir"
  on public.tools for select
  using (status = 'published');

create policy "Herkes bultene abone olabilir"
  on public.subscribers for insert
  with check (true);
