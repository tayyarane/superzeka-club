-- ============================================================================
-- SüperZeka.club — FAZ 2 / PAKET B: Uzakdoğu, Frontier, Robotik & Yeni Girişim
-- Doğrulanmış RSS / Atom / GitHub Release Kaynak Paketi
--
-- Özellikler:
--   - Tamamen idempotent (`on conflict (url) do nothing`)
--   - Canlı `public.sources` şemasının `beat` (NOT NULL) + `desk` kolonlarını eksiksiz doldurur
--   - Supabase SQL Editor'de tek seferde güvenle çalıştırılır.
-- ============================================================================

alter table public.sources
  add column if not exists beat text not null default 'models_code';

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

insert into public.sources (
  name,
  url,
  beat,
  desk,
  tier,
  weight,
  source_type,
  keyword_filter,
  is_active
)
values
  -- --------------------------------------------------------------------------
  -- UZAKDOĞU & FRONTIER (`models_code`)
  -- --------------------------------------------------------------------------
  (
    'Qwen Blog',
    'https://qwenlm.github.io/blog/index.xml',
    'models_code',
    'Modeller & Kod',
    1,
    3.0,
    'rss',
    false,
    true
  ),
  (
    'Qwen3 Releases',
    'https://github.com/QwenLM/Qwen3/releases.atom',
    'models_code',
    'Modeller & Kod',
    1,
    3.0,
    'rss',
    false,
    true
  ),
  (
    'DeepSeek-V3 Releases',
    'https://github.com/deepseek-ai/DeepSeek-V3/releases.atom',
    'models_code',
    'Modeller & Kod',
    1,
    3.0,
    'rss',
    false,
    true
  ),
  (
    'DeepSeek-R1 Releases',
    'https://github.com/deepseek-ai/DeepSeek-R1/releases.atom',
    'models_code',
    'Modeller & Kod',
    1,
    3.0,
    'rss',
    false,
    true
  ),
  (
    'xAI Grok Releases',
    'https://github.com/xai-org/grok-1/releases.atom',
    'models_code',
    'Modeller & Kod',
    1,
    2.8,
    'rss',
    false,
    true
  ),
  (
    'xAI News',
    'https://x.ai/news/rss.xml',
    'models_code',
    'Modeller & Kod',
    1,
    3.0,
    'rss',
    false,
    true
  ),
  (
    'Hugging Face Blog',
    'https://huggingface.co/blog/feed.xml',
    'models_code',
    'Modeller & Kod',
    1,
    3.0,
    'rss',
    false,
    true
  ),
  (
    'Ollama Releases',
    'https://github.com/ollama/ollama/releases.atom',
    'models_code',
    'Modeller & Kod',
    1,
    2.8,
    'rss',
    false,
    true
  ),

  -- --------------------------------------------------------------------------
  -- ROBOTİK & FİZİKSEL AI (`hardware_robotics`)
  -- --------------------------------------------------------------------------
  (
    'New Atlas Robotics',
    'https://newatlas.com/robotics/index.rss',
    'hardware_robotics',
    'Donanım, Robotik & Fiziksel AI',
    2,
    2.2,
    'rss',
    false,
    true
  ),
  (
    'Robohub',
    'https://robohub.org/feed/',
    'hardware_robotics',
    'Donanım, Robotik & Fiziksel AI',
    2,
    2.2,
    'rss',
    false,
    true
  ),
  (
    'Hackaday Robotics',
    'https://hackaday.com/category/robots-hacks/feed/',
    'hardware_robotics',
    'Donanım, Robotik & Fiziksel AI',
    2,
    2.0,
    'rss',
    false,
    true
  ),
  (
    'Unitree Robotics Releases',
    'https://github.com/unitreerobotics/unitree_rl_gym/releases.atom',
    'hardware_robotics',
    'Donanım, Robotik & Fiziksel AI',
    1,
    2.8,
    'rss',
    false,
    true
  ),

  -- --------------------------------------------------------------------------
  -- MEDYA & GÖRSEL ÜRETİM (`media_prod`)
  -- --------------------------------------------------------------------------
  (
    'ComfyUI Releases',
    'https://github.com/comfyanonymous/ComfyUI/releases.atom',
    'media_prod',
    'Medya & Üretim',
    1,
    2.8,
    'rss',
    false,
    true
  ),
  (
    'Black Forest Labs FLUX Releases',
    'https://github.com/black-forest-labs/flux/releases.atom',
    'media_prod',
    'Medya & Üretim',
    1,
    2.9,
    'rss',
    false,
    true
  ),

  -- --------------------------------------------------------------------------
  -- YENİ ÜRÜN & STARTUP RADARI (`economy_eco`)
  -- --------------------------------------------------------------------------
  (
    'Show HN AI',
    'https://hnrss.org/show?q=AI',
    'economy_eco',
    'Ekonomi, Ekosistem & Dizin',
    4,
    1.9,
    'rss',
    false,
    true
  ),
  (
    'Product Hunt AI',
    'https://www.producthunt.com/feed',
    'economy_eco',
    'Ekonomi, Ekosistem & Dizin',
    4,
    1.8,
    'rss',
    true,
    true
  )
on conflict (url) do nothing;

-- Doğrulama özeti
select
  beat,
  desk,
  count(*) as toplam_kaynak,
  count(*) filter (where is_active) as aktif_kaynak
from public.sources
group by beat, desk
order by beat;
