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
  cover_image_url text,
  cover_caption text,
  tags text[] default '{}',
  is_headline boolean default false,
  is_pinned boolean not null default false,
  views integer not null default 0,
  x_posted_at timestamptz,
  x_tweet_id text,
  x_reply_tweet_id text,
  agent_meta jsonb,
  simple jsonb,
  technical jsonb,
  spark jsonb,
  distribution jsonb,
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

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  source text not null default 'site',
  created_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  topic text not null default 'Genel İletişim',
  message text not null,
  created_at timestamptz not null default now()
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

-- Faz 1: Hibrit AI Ajan Kadrosu, Geri Bildirim Kuralları ve Kaynaklar

create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  role text,
  desk text,
  provider text not null default 'gemini', -- 'gemini' | 'openrouter'
  model_id text not null default 'gemini-2.5-flash',
  fallback_model_id text,
  system_prompt text not null default '',
  avatar_url text,
  is_active boolean not null default true,
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

create table if not exists public.agent_rules (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  rule_text text not null,
  is_active boolean not null default true,
  created_at timestamptz default now()
);

create table if not exists public.sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text unique not null,
  desk text not null default 'Modeller & Kod',
  tier integer not null default 2,
  weight numeric not null default 1.5,
  source_type text not null default 'rss',
  keyword_filter boolean not null default false,
  last_scanned_at timestamptz,
  consecutive_failures integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz default now()
);

alter table public.agents enable row level security;
alter table public.agent_rules enable row level security;
alter table public.sources enable row level security;

-- Faz 2: Kuyruk Tabanlı Otonom Haber Merkezi (pipeline_jobs) ve pgvector All-Time Hafıza

create extension if not exists vector;

alter table public.articles
  add column if not exists beat text,
  add column if not exists agent_id uuid references public.agents(id) on delete set null,
  add column if not exists source_name text,
  add column if not exists source_url text,
  add column if not exists summary text,
  add column if not exists summary_simple text,
  add column if not exists one_liner text,
  add column if not exists daily_impact text,
  add column if not exists content text,
  add column if not exists simple_content text,
  add column if not exists technical_summary text,
  add column if not exists technical_content text,
  add column if not exists technical_bullets text[] default '{}',
  add column if not exists code_snippet text,
  add column if not exists verdict text,
  add column if not exists x_summary text,
  add column if not exists discussion_prompt text,
  add column if not exists audience text,
  add column if not exists embedding vector(768);

create table if not exists public.pipeline_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null, -- 'scan_sources' | 'fact_check' | 'editor_select' | 'write_article' | 'generate_cover_image' | 'generate_distribution'
  status text not null default 'pending', -- 'pending' | 'processing' | 'completed' | 'failed'
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  locked_until timestamptz,
  locked_by text,
  next_retry_at timestamptz,
  last_error text,
  model_used text,
  duration_ms integer,
  payload jsonb default '{}'::jsonb,
  result jsonb,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

alter table public.pipeline_jobs enable row level security;

create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);

alter table public.site_settings enable row level security;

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
revoke all on table public.integration_tokens from anon, authenticated;

create or replace function public.match_articles_by_beat(
  query_embedding vector(768),
  target_beat text,
  match_count int default 3,
  match_threshold float default 0.3
)
returns table (
  id uuid,
  title text,
  slug text,
  summary text,
  published_at timestamptz,
  similarity float
)
language sql stable
as $$
  select
    a.id,
    a.title,
    a.slug,
    coalesce(a.summary, a.subtitle, '') as summary,
    a.published_at,
    1 - (a.embedding <=> query_embedding) as similarity
  from public.articles a
  where a.embedding is not null
    and a.beat = target_beat
    and 1 - (a.embedding <=> query_embedding) >= match_threshold
  order by a.embedding <=> query_embedding
  limit match_count;
$$;
