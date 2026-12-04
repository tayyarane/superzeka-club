-- ============================================================================
-- SüperZeka.club — Otonom Haber Motoru v2 (Newsroom Engine v2) Migration
-- 1) `pipeline_jobs` Sıfır Zombi Kuyruk kolonları + takılı zombi temizliği
-- 2) `sources` 5 Katmanlı Gündem Radarı kolonları + 70+ yüksek sinyalli kaynak seed/upsert
-- 3) `service_role` için açık SCHEMA & TABLE yetkileri (GRANT)
-- Tamamen idempotenttir (IF NOT EXISTS / ON CONFLICT DO UPDATE); Supabase SQL Editor'de
-- tek seferde güvenle çalıştırılabilir.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. `pipeline_jobs` — Sıfır Zombi Kuyruk Kolonları
-- ----------------------------------------------------------------------------
alter table public.pipeline_jobs
  add column if not exists attempts integer not null default 0,
  add column if not exists max_attempts integer not null default 3,
  add column if not exists locked_until timestamptz,
  add column if not exists locked_by text,
  add column if not exists next_retry_at timestamptz,
  add column if not exists last_error text,
  add column if not exists model_used text,
  add column if not exists duration_ms integer,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists pipeline_jobs_status_retry_idx
  on public.pipeline_jobs (status, next_retry_at, created_at);

create index if not exists pipeline_jobs_locked_until_idx
  on public.pipeline_jobs (status, locked_until)
  where status = 'processing';

-- Mevcut takılı kalmış zombi işleri hemen temizle (15 dk'dan eski `processing` kayıtları)
update public.pipeline_jobs
set
  status = case when coalesce(attempts, 0) < coalesce(max_attempts, 3) then 'pending' else 'failed' end,
  locked_until = null,
  locked_by = null,
  last_error = coalesce(last_error, error_message, 'v2 migration: 15 dk+ takılı kalan zombi iş kurtarıldı'),
  error_message = coalesce(error_message, 'v2 migration: 15 dk+ takılı kalan zombi iş kurtarıldı'),
  updated_at = now()
where status = 'processing'
  and coalesce(started_at, created_at, now()) < now() - interval '15 minutes';

-- ----------------------------------------------------------------------------
-- 2. `sources` — 5 Katmanlı Gündem Radarı Kolonları
-- ----------------------------------------------------------------------------
alter table public.sources
  add column if not exists tier integer not null default 2,
  add column if not exists weight numeric not null default 1.5,
  add column if not exists source_type text not null default 'rss',
  add column if not exists keyword_filter boolean not null default false,
  add column if not exists last_scanned_at timestamptz,
  add column if not exists consecutive_failures integer not null default 0,
  add column if not exists is_active boolean not null default true;

create index if not exists sources_active_tier_idx
  on public.sources (is_active, tier, weight desc);

-- URL üzerinde unique indeks garantisi
do $$
begin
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
      and a.attname = 'url'
  ) then
    create unique index sources_url_unique_idx on public.sources (url);
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. 74 Yüksek Sinyalli Kaynak — 5 Katmanlı Gündem Radarı (Upsert / Geriye Uyumlu)
-- ----------------------------------------------------------------------------
insert into public.sources (
  name,
  url,
  desk,
  tier,
  weight,
  source_type,
  keyword_filter,
  is_active
)
values
  -- TIER 1: Ana AI Laboratuvarları & Altyapı (weight: 3.0)
  ('OpenAI News', 'https://openai.com/news/rss.xml', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('Google DeepMind', 'https://deepmind.google/blog/rss.xml', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('Google AI Blog', 'https://blog.google/technology/ai/rss/', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('Anthropic News', 'https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_news.xml', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('Anthropic Engineering', 'https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_engineering.xml', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('Meta Engineering AI', 'https://engineering.fb.com/category/ml-applications/feed/', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('NVIDIA Technical Blog', 'https://developer.nvidia.com/blog/feed/', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('Hugging Face Blog', 'https://huggingface.co/blog/feed.xml', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('Microsoft Research', 'https://www.microsoft.com/en-us/research/feed/', 'Bilim & Eğitim', 1, 3.0, 'rss', false, true),
  ('AWS Machine Learning Blog', 'https://aws.amazon.com/blogs/machine-learning/feed/', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('Apple Machine Learning Research', 'https://machinelearning.apple.com/rss.xml', 'Bilim & Eğitim', 1, 3.0, 'rss', false, true),
  ('Cloudflare Blog AI', 'https://blog.cloudflare.com/tag/ai/rss/', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('Vercel Blog', 'https://vercel.com/atom', 'Modeller & Kod', 1, 3.0, 'rss', true, true),
  ('LangChain Blog', 'https://blog.langchain.dev/rss/', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('GitHub Blog AI & ML', 'https://github.blog/ai-and-ml/feed/', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('Mistral AI News', 'https://mistral.ai/news/rss.xml', 'Modeller & Kod', 1, 3.0, 'rss', false, true),
  ('DeepLearning.AI The Batch', 'https://www.deeplearning.ai/the-batch/feed/', 'Bilim & Eğitim', 1, 3.0, 'rss', false, true),
  ('Replicate Blog', 'https://replicate.com/blog/rss', 'Medya & Üretim', 1, 3.0, 'rss', false, true),
  ('ComfyUI Blog', 'https://blog.comfy.org/rss/', 'Medya & Üretim', 1, 3.0, 'rss', false, true),
  ('ElevenLabs Blog', 'https://elevenlabs.io/blog/rss.xml', 'Medya & Üretim', 1, 3.0, 'rss', false, true),

  -- TIER 2: Küresel Teknoloji Basını (weight: 2.0)
  ('TechCrunch AI', 'https://techcrunch.com/category/artificial-intelligence/feed/', 'Ekonomi & Dizin', 2, 2.0, 'rss', false, true),
  ('The Verge AI', 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', 'Ekonomi & Dizin', 2, 2.0, 'rss', false, true),
  ('Ars Technica AI', 'https://feeds.arstechnica.com/arstechnica/technology-lab', 'Modeller & Kod', 2, 2.0, 'rss', true, true),
  ('Wired AI', 'https://www.wired.com/feed/tag/ai/latest/rss', 'Ekonomi & Dizin', 2, 2.0, 'rss', false, true),
  ('MIT Technology Review AI', 'https://www.technologyreview.com/topic/artificial-intelligence/feed', 'Bilim & Eğitim', 2, 2.0, 'rss', false, true),
  ('VentureBeat AI', 'https://venturebeat.com/category/ai/feed/', 'Ekonomi & Dizin', 2, 2.0, 'rss', false, true),
  ('The Decoder', 'https://the-decoder.com/feed/', 'Modeller & Kod', 2, 2.0, 'rss', false, true),
  ('SiliconANGLE AI', 'https://siliconangle.com/category/ai/feed/', 'Ekonomi & Dizin', 2, 2.0, 'rss', false, true),
  ('ZDNET AI', 'https://www.zdnet.com/topic/artificial-intelligence/rss.xml', 'Ekonomi & Dizin', 2, 2.0, 'rss', false, true),
  ('IEEE Spectrum AI', 'https://spectrum.ieee.org/feeds/topic/artificial-intelligence.rss', 'Bilim & Eğitim', 2, 2.0, 'rss', false, true),
  ('MarkTechPost', 'https://www.marktechpost.com/feed/', 'Modeller & Kod', 2, 2.0, 'rss', false, true),
  ('InfoQ AI/ML', 'https://feed.infoq.com/ai-ml-data-eng/news/', 'Modeller & Kod', 2, 2.0, 'rss', false, true),
  ('The Register AI', 'https://www.theregister.com/software/ai_ml/headlines.atom', 'Modeller & Kod', 2, 2.0, 'rss', false, true),
  ('ScienceDaily AI', 'https://www.sciencedaily.com/rss/computers_math/artificial_intelligence.xml', 'Bilim & Eğitim', 2, 2.0, 'rss', false, true),
  ('Nature Machine Intelligence', 'https://www.nature.com/natmachintell.rss', 'Bilim & Eğitim', 2, 2.0, 'rss', false, true),
  ('Nature AI / ML', 'https://www.nature.com/subjects/machine-learning.rss', 'Bilim & Eğitim', 2, 2.0, 'rss', false, true),
  ('Futurism AI', 'https://futurism.com/categories/ai-artificial-intelligence/feed', 'Medya & Üretim', 2, 2.0, 'rss', false, true),
  ('Semafor Tech', 'https://www.semafor.com/tech/rss', 'Ekonomi & Dizin', 2, 2.0, 'rss', true, true),
  ('CNBC Tech', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910', 'Ekonomi & Dizin', 2, 2.0, 'rss', true, true),

  -- TIER 3: Derin Analiz, Araştırmacılar & Mühendislik Bültenleri (weight: 2.5)
  ('Simon Willison''s Weblog', 'https://simonwillison.net/atom/everything/', 'Modeller & Kod', 3, 2.5, 'rss', false, true),
  ('Interconnects (Nathan Lambert)', 'https://www.interconnects.ai/feed', 'Modeller & Kod', 3, 2.5, 'rss', false, true),
  ('Ahead of AI (Sebastian Raschka)', 'https://magazine.sebastianraschka.com/feed', 'Modeller & Kod', 3, 2.5, 'rss', false, true),
  ('One Useful Thing (Ethan Mollick)', 'https://www.oneusefulthing.org/feed', 'Bilim & Eğitim', 3, 2.5, 'rss', false, true),
  ('Import AI (Jack Clark)', 'https://importai.substack.com/feed', 'Ekonomi & Dizin', 3, 2.5, 'rss', false, true),
  ('Lil''Log (Lilian Weng)', 'https://lilianweng.github.io/index.xml', 'Modeller & Kod', 3, 2.5, 'rss', false, true),
  ('Latent Space (Swyx)', 'https://www.latent.space/feed', 'Modeller & Kod', 3, 2.5, 'rss', false, true),
  ('Ben''s Bites', 'https://www.bensbites.com/feed', 'Ekonomi & Dizin', 3, 2.5, 'rss', false, true),
  ('The Gradient', 'https://thegradient.pub/rss/', 'Bilim & Eğitim', 3, 2.5, 'rss', false, true),
  ('BAIR (Berkeley AI)', 'https://bair.berkeley.edu/blog/feed.xml', 'Bilim & Eğitim', 3, 2.5, 'rss', false, true),
  ('Stanford HAI', 'https://hai.stanford.edu/news/rss.xml', 'Bilim & Eğitim', 3, 2.5, 'rss', false, true),
  ('MIT News AI', 'https://news.mit.edu/topic/mitartificial-intelligence2-rss.xml', 'Bilim & Eğitim', 3, 2.5, 'rss', false, true),
  ('MIT CSAIL', 'https://www.csail.mit.edu/news/rss.xml', 'Bilim & Eğitim', 3, 2.5, 'rss', false, true),
  ('Chip Huyen', 'https://huyenchip.com/feed.xml', 'Modeller & Kod', 3, 2.5, 'rss', false, true),
  ('Eugene Yan', 'https://eugeneyan.com/rss/', 'Modeller & Kod', 3, 2.5, 'rss', false, true),
  ('Hamel Husain', 'https://hamel.dev/index.xml', 'Modeller & Kod', 3, 2.5, 'rss', false, true),
  ('Alignment Forum / LessWrong AI', 'https://www.alignmentforum.org/feed.xml', 'Bilim & Eğitim', 3, 2.5, 'rss', false, true),
  ('Stratechery', 'https://stratechery.com/feed/', 'Ekonomi & Dizin', 3, 2.5, 'rss', true, true),
  ('SemiAnalysis', 'https://www.semianalysis.com/feed', 'Ekonomi & Dizin', 3, 2.5, 'rss', false, true),
  ('a16z AI', 'https://a16z.com/ai/feed/', 'Ekonomi & Dizin', 3, 2.5, 'rss', false, true),
  ('Sequoia Capital', 'https://www.sequoiacap.com/feed/', 'Ekonomi & Dizin', 3, 2.5, 'rss', true, true),
  ('arXiv cs.AI', 'https://rss.arxiv.org/rss/cs.AI', 'Bilim & Eğitim', 3, 2.5, 'rss', false, true),
  ('arXiv cs.CL', 'https://rss.arxiv.org/rss/cs.CL', 'Bilim & Eğitim', 3, 2.5, 'rss', false, true),

  -- TIER 4: Erken Sinyal Radarları (weight: 1.8)
  ('Hacker News AI (Algolia 120+)', 'https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points>120', 'Modeller & Kod', 4, 1.8, 'hn_api', true, true),
  ('Hugging Face Daily Papers', 'https://huggingface.co/api/daily_papers', 'Bilim & Eğitim', 4, 1.8, 'hf_papers', false, true),
  ('Reddit r/LocalLLaMA (Top/Day)', 'https://www.reddit.com/r/LocalLLaMA/top/.rss?t=day', 'Modeller & Kod', 4, 1.8, 'reddit_rss', false, true),
  ('Reddit r/MachineLearning (Top/Day)', 'https://www.reddit.com/r/MachineLearning/top/.rss?t=day', 'Bilim & Eğitim', 4, 1.8, 'reddit_rss', false, true),
  ('Reddit r/OpenAI (Top/Day)', 'https://www.reddit.com/r/OpenAI/top/.rss?t=day', 'Modeller & Kod', 4, 1.8, 'reddit_rss', false, true),
  ('Reddit r/ClaudeAI (Top/Day)', 'https://www.reddit.com/r/ClaudeAI/top/.rss?t=day', 'Modeller & Kod', 4, 1.8, 'reddit_rss', false, true),
  ('Product Hunt AI', 'https://www.producthunt.com/feed?category=artificial-intelligence', 'Ekonomi & Dizin', 4, 1.8, 'rss', false, true),

  -- TIER 5: Türkiye Teknoloji & AI Ekosistemi (weight: 1.5, keyword_filter: true)
  ('Webrazzi', 'https://webrazzi.com/feed/', 'Ekonomi & Dizin', 5, 1.5, 'rss', true, true),
  ('Swipeline', 'https://swipeline.co/feed/', 'Ekonomi & Dizin', 5, 1.5, 'rss', true, true),
  ('Egirişim', 'https://egirisim.com/feed/', 'Ekonomi & Dizin', 5, 1.5, 'rss', true, true),
  ('ShiftDelete', 'https://shiftdelete.net/feed', 'Ekonomi & Dizin', 5, 1.5, 'rss', true, true),
  ('DonanımHaber', 'https://www.donanimhaber.com/rss/tum/', 'Ekonomi & Dizin', 5, 1.5, 'rss', true, true),
  ('BT Haber', 'https://www.bthaber.com/feed/', 'Ekonomi & Dizin', 5, 1.5, 'rss', true, true),
  ('Girişimler.net', 'https://girisimler.net/feed/', 'Ekonomi & Dizin', 5, 1.5, 'rss', true, true)
on conflict (url) do update set
  tier = excluded.tier,
  weight = excluded.weight,
  source_type = excluded.source_type,
  keyword_filter = excluded.keyword_filter,
  is_active = true;

-- ----------------------------------------------------------------------------
-- 4. `service_role` İçin Açık Şema ve Tablo Yetkileri
-- ----------------------------------------------------------------------------
grant usage on schema public to service_role;
grant all on table public.pipeline_jobs to service_role;
grant all on table public.sources to service_role;
grant all on table public.articles to service_role;
grant all on table public.agents to service_role;
grant all on table public.agent_rules to service_role;
grant all on table public.site_settings to service_role;
grant all on table public.integration_tokens to service_role;
grant all on table public.newsletter_subscribers to service_role;
grant all on table public.contact_messages to service_role;
grant all on table public.tools to service_role;

-- Doğrulama özeti
select
  tier,
  count(*) as kaynak_sayisi,
  count(*) filter (where is_active) as aktif
from public.sources
group by tier
order by tier;
