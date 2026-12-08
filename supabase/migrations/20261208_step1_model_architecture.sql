-- ============================================================================
-- SüperZeka.club — ADIM 1: 3 Sağlayıcılı Çapraz-Aile Canlı Model Matrisi
-- ============================================================================
-- 1) `public.agents.provider` üzerinde `'deepseek'` sağlayıcısını kısıtlayan
--    bir CHECK constraint varsa güvenli şekilde günceller.
-- 2) 12 ajanın tamamının `provider`, `model_id` ve `fallback_model_id`
--    matrisini 3 sağlayıcılı (OpenRouter + DeepSeek Direct + Gemini Direct)
--    çapraz-aile mimarisine göre günceller:
--      - 6 Yazar (defne, mert, selin, tarik, emre, zeynep) + ece:
--          openrouter | anthropic/claude-sonnet-5.5 -> deepseek-v4-pro
--      - arda (Fact-Check Denetçisi):
--          openrouter | openai/gpt-6-luna -> deepseek-flash
--      - kaan (GYY) & bora (Analitik):
--          deepseek   | deepseek-flash -> openai/gpt-6-luna
--      - kerem (Araştırma Şefi):
--          gemini     | gemini-3.8-flash -> gemini-3.6-flash
--      - ipek (Görsel Yönetmen):
--          gemini     | gemini-3.1-flash-lite-image -> google/gemini-2.5-flash-image
-- 3) Canlı şemada `primary_model` / `fallback_model` kolonları da varsa eşitler.
--
-- Tamamen idempotenttir; Supabase SQL Editor'de tekrar çalıştırılabilir.
-- ============================================================================

begin;

-- 1. `provider` CHECK kısıtı varsa `'deepseek'` dahil olacak şekilde güncelle
do $$
declare
  constraint_rec record;
begin
  for constraint_rec in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'agents'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%provider%'
  loop
    execute format('alter table public.agents drop constraint if exists %I', constraint_rec.conname);
  end loop;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'agents'
      and column_name = 'provider'
  ) then
    alter table public.agents
      add constraint agents_provider_check
      check (provider in ('gemini', 'openrouter', 'deepseek', 'cloudflare'));
  end if;
end $$;

-- 2. 6 Yazar + Ece: OpenRouter (Claude Sonnet 5.5 -> DeepSeek V4 Pro)
update public.agents
set
  provider = 'openrouter',
  model_id = 'anthropic/claude-sonnet-5.5',
  fallback_model_id = 'deepseek-v4-pro',
  updated_at = now()
where slug in ('defne', 'mert', 'selin', 'tarik', 'emre', 'zeynep', 'ece');

-- 3. Arda (Çapraz-Aile Denetçi): OpenRouter (GPT-6 Luna -> DeepSeek Flash)
update public.agents
set
  provider = 'openrouter',
  model_id = 'openai/gpt-6-luna',
  fallback_model_id = 'deepseek-flash',
  updated_at = now()
where slug = 'arda';

-- 4. Kaan (GYY) & Bora (Analitik): DeepSeek Direct (DeepSeek Flash -> GPT-6 Luna)
update public.agents
set
  provider = 'deepseek',
  model_id = 'deepseek-flash',
  fallback_model_id = 'openai/gpt-6-luna',
  updated_at = now()
where slug in ('kaan', 'bora');

-- 5. Kerem (Saha Araştırma): Gemini Direct (Gemini 3.8 Flash -> Gemini 3.6 Flash)
update public.agents
set
  provider = 'gemini',
  model_id = 'gemini-3.8-flash',
  fallback_model_id = 'gemini-3.6-flash',
  updated_at = now()
where slug = 'kerem';

-- 6. İpek (Görsel Yönetmen): Gemini Direct Image (Gemini 3.1 Flash Lite Image -> OpenRouter fallback)
update public.agents
set
  provider = 'gemini',
  model_id = 'gemini-3.1-flash-lite-image',
  fallback_model_id = 'google/gemini-2.5-flash-image',
  updated_at = now()
where slug = 'ipek';

-- 7. Canlı tabloda `primary_model` / `fallback_model` kolonları mevcutsa senkronla
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'agents'
      and column_name = 'primary_model'
  ) then
    execute 'update public.agents set primary_model = model_id where slug in (''kaan'',''kerem'',''arda'',''defne'',''mert'',''selin'',''tarik'',''emre'',''zeynep'',''ipek'',''ece'',''bora'')';
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'agents'
      and column_name = 'fallback_model'
  ) then
    execute 'update public.agents set fallback_model = fallback_model_id where slug in (''kaan'',''kerem'',''arda'',''defne'',''mert'',''selin'',''tarik'',''emre'',''zeynep'',''ipek'',''ece'',''bora'')';
  end if;
end $$;

commit;

-- Doğrulama çıktısı:
select slug, name, provider, model_id, fallback_model_id, is_active
from public.agents
order by slug;
