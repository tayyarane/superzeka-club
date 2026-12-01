-- SüperZeka.club — 24 Birincil AI RSS Kaynağı Toplu Seed Migration
-- Mevcut kayıtları bozmadan URL bazlı ON CONFLICT DO NOTHING ile ekler.
-- Supabase SQL Editor'de doğrudan çalıştırılabilir (tamamen idempotent).

create table if not exists public.sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text unique not null,
  desk text not null default 'Modeller & Kod',
  source_type text not null default 'rss',
  is_active boolean not null default true,
  created_at timestamptz default now()
);

do $$
declare
  has_url boolean;
  has_feed_url boolean;
  has_desk boolean;
  has_beat boolean;
  has_category boolean;
  has_source_type boolean;
  has_type boolean;
  has_is_active boolean;
  url_col text;
  cols text[] := array['name'];
  vals text[] := array['s.name'];
  sql_stmt text;
begin
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sources' and column_name = 'url'
  ) into has_url;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sources' and column_name = 'feed_url'
  ) into has_feed_url;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sources' and column_name = 'desk'
  ) into has_desk;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sources' and column_name = 'beat'
  ) into has_beat;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sources' and column_name = 'category'
  ) into has_category;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sources' and column_name = 'source_type'
  ) into has_source_type;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sources' and column_name = 'type'
  ) into has_type;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sources' and column_name = 'is_active'
  ) into has_is_active;

  url_col := case when has_url then 'url' when has_feed_url then 'feed_url' else null end;
  if url_col is null then
    raise exception 'public.sources tablosunda url veya feed_url kolonu bulunamadı.';
  end if;

  -- URL kolonunda tekil (unique) indeks yoksa oluştur ki ON CONFLICT DO NOTHING güvenle çalışsın
  if not exists (
    select 1
    from pg_index i
    join pg_class t on t.oid = i.indrelid
    join pg_namespace n on n.oid = t.relnamespace
    join pg_attribute a on a.attrelid = t.oid and a.attnum = i.indkey[0]
    where n.nspname = 'public'
      and t.relname = 'sources'
      and i.indisunique
      and i.indnatts = 1
      and a.attname = url_col
  ) then
    execute format(
      'create unique index sources_%I_unique_idx on public.sources (%I)',
      url_col,
      url_col
    );
  end if;

  if has_url then
    cols := array_append(cols, 'url');
    vals := array_append(vals, 's.url');
  end if;

  if has_feed_url then
    cols := array_append(cols, 'feed_url');
    vals := array_append(vals, 's.url');
  end if;

  if has_desk then
    cols := array_append(cols, 'desk');
    vals := array_append(vals, 's.desk_label');
  end if;

  if has_beat then
    cols := array_append(cols, 'beat');
    vals := array_append(vals, 's.beat_slug');
  end if;

  if has_category then
    cols := array_append(cols, 'category');
    vals := array_append(vals, 's.beat_slug');
  end if;

  if has_source_type then
    cols := array_append(cols, 'source_type');
    vals := array_append(vals, '''rss''');
  end if;

  if has_type then
    cols := array_append(cols, 'type');
    vals := array_append(vals, '''rss''');
  end if;

  if has_is_active then
    cols := array_append(cols, 'is_active');
    vals := array_append(vals, 'true');
  end if;

  sql_stmt := $q$
    with seed(name, url, beat_slug, desk_label) as (
      values
        ('OpenAI News', 'https://openai.com/news/rss.xml', 'models_code', 'Modeller & Kod'),
        ('Google DeepMind', 'https://deepmind.google/blog/rss.xml', 'models_code', 'Modeller & Kod'),
        ('Google AI Blog', 'https://blog.google/technology/ai/rss/', 'models_code', 'Modeller & Kod'),
        ('Hugging Face Blog', 'https://huggingface.co/blog/feed.xml', 'models_code', 'Modeller & Kod'),
        ('NVIDIA Technical Blog', 'https://developer.nvidia.com/blog/feed/', 'models_code', 'Modeller & Kod'),
        ('Microsoft Research', 'https://www.microsoft.com/en-us/research/feed/', 'models_code', 'Modeller & Kod'),
        ('Simon Willison''s Weblog', 'https://simonwillison.net/atom/everything/', 'models_code', 'Modeller & Kod'),
        ('LangChain Blog', 'https://blog.langchain.dev/rss/', 'models_code', 'Modeller & Kod'),
        ('HN AI (100+ Puan)', 'https://hnrss.org/newest?q=LLM+OR+OpenAI+OR+Anthropic+OR+Gemini&points=100', 'models_code', 'Modeller & Kod'),
        ('Replicate Blog', 'https://replicate.com/blog/rss', 'media_prod', 'Medya & Üretim'),
        ('ComfyUI Blog', 'https://blog.comfy.org/rss/', 'media_prod', 'Medya & Üretim'),
        ('ElevenLabs Blog', 'https://elevenlabs.io/blog/rss.xml', 'media_prod', 'Medya & Üretim'),
        ('HN Görsel/Video AI', 'https://hnrss.org/newest?q=Sora+OR+Runway+OR+Midjourney+OR+Flux+OR+Veo&points=50', 'media_prod', 'Medya & Üretim'),
        ('MIT News AI', 'https://news.mit.edu/topic/mitartificial-intelligence2-rss.xml', 'science_edu', 'Bilim & Eğitim'),
        ('Stanford HAI', 'https://hai.stanford.edu/news/rss.xml', 'science_edu', 'Bilim & Eğitim'),
        ('BAIR (Berkeley AI)', 'https://bair.berkeley.edu/blog/feed.xml', 'science_edu', 'Bilim & Eğitim'),
        ('Nature Machine Intelligence', 'https://www.nature.com/natmachintell.rss', 'science_edu', 'Bilim & Eğitim'),
        ('arXiv cs.AI', 'https://rss.arxiv.org/rss/cs.AI', 'science_edu', 'Bilim & Eğitim'),
        ('arXiv cs.CL', 'https://rss.arxiv.org/rss/cs.CL', 'science_edu', 'Bilim & Eğitim'),
        ('a16z AI', 'https://a16z.com/ai/feed/', 'economy_eco', 'Ekonomi & Dizin'),
        ('Sequoia Capital', 'https://www.sequoiacap.com/feed/', 'economy_eco', 'Ekonomi & Dizin'),
        ('TechCrunch AI', 'https://techcrunch.com/category/artificial-intelligence/feed/', 'economy_eco', 'Ekonomi & Dizin'),
        ('Import AI (Jack Clark)', 'https://importai.substack.com/feed', 'economy_eco', 'Ekonomi & Dizin'),
        ('Product Hunt AI', 'https://www.producthunt.com/feed?category=artificial-intelligence', 'economy_eco', 'Ekonomi & Dizin')
    )
    insert into public.sources (
  $q$
  || array_to_string(cols, ', ')
  || ') select '
  || array_to_string(vals, ', ')
  || ' from seed s on conflict ('
  || quote_ident(url_col)
  || ') do nothing';

  execute sql_stmt;
end $$;

-- Doğrulama özeti
select
  count(*) as toplam_kaynak,
  count(*) filter (where is_active) as aktif_kaynak
from public.sources;
