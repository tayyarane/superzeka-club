-- ============================================================================
-- SüperZeka.club — ADIM 4: Dizin 2.0 Veri/Mantık Temizliği & Aralık 2026 Modelleri
-- ============================================================================
-- 1) `public.tools.turkish_score` kolonunun `NULL` (Ön Değerlendirme) kabul
--    etmesini ve `pricing` CHECK kısıtının `'API / Kısıtlı Lisans'` değerini
--    kabul etmesini garantiler.
-- 2) Amiral gemisi kartları Aralık 2026 güncel sürümlerine yükseltir:
--      - claude-sonnet    -> Claude Sonnet 5.5
--      - chatgpt-o-series -> ChatGPT (GPT-6 / Luna)
--      - gemini-pro       -> Gemini 3.8 Flash / 3.1 Pro
--      - deepseek-r       -> DeepSeek V4 Pro / Flash
-- 3) 48 GB+ VRAM gerektiren sunucu modellerini (`Ergo` vb.), kısıtlı lisanslı
--    modelleri (`FastFrames L` vb.) ve `VideoPkg` ile diğer otomatik HF
--    kartlarındaki iç sistem / şablon metinlerini temizler.
--
-- Tamamen idempotenttir; Supabase SQL Editor'de güvenle tekrar çalıştırılabilir.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Şema Garantisi: `turkish_score` nullable + `pricing` CHECK genişletme
-- ----------------------------------------------------------------------------
do $$
declare
  constraint_rec record;
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tools'
      and column_name = 'turkish_score'
  ) then
    alter table public.tools alter column turkish_score drop not null;
    alter table public.tools alter column turkish_score set default null;
  end if;

  for constraint_rec in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'tools'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%pricing%'
  loop
    execute format('alter table public.tools drop constraint if exists %I', constraint_rec.conname);
  end loop;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tools'
      and column_name = 'pricing'
  ) then
    alter table public.tools
      add constraint tools_pricing_check
      check (pricing in ('Ücretsiz', 'Freemium', 'Ücretli', 'API / Kısıtlı Lisans'));
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. Aralık 2026 Güncel Amiral Modelleri
-- ----------------------------------------------------------------------------
update public.tools
set
  name = 'Claude Sonnet 5.5',
  tagline = 'Doğal Türkçe yazarlık, ajan kodlaması ve yüksek isabetli mimari',
  description = 'Çeviri kokmayan akıcı Türkçe üslubu, uyarlanabilir düşünme derinliği, uzun belge analizi ve üretim seviyesi kod mimarisiyle editoryal ve mühendislik masalarının amiral modeli.',
  pricing = 'Freemium',
  pricing_detail = 'Günlük ücretsiz limit • Pro $20/ay • API',
  turkish_note = 'Deyim, üslup ve nüanslarda piyasadaki en doğal Türkçe.',
  updated_at = now()
where slug = 'claude-sonnet';

update public.tools
set
  name = 'ChatGPT (GPT-6 / Luna)',
  tagline = 'Güçlü muhakeme, canlı ses, derin araştırma ve çok yönlü günlük asistan',
  description = 'GPT-6 ve yüksek doğruluklu Luna muhakeme hattını web araması, canlı sesli sohbet, veri analizi ve görsel üretimiyle tek çatı altında birleştiren amiral asistan.',
  pricing = 'Freemium',
  pricing_detail = 'Ücretsiz katman mevcut • Plus $20/ay • API',
  turkish_note = 'Günlük konuşma dilinde, doğrulama testlerinde ve canlı sesli sohbette son derece rahat.',
  updated_at = now()
where slug = 'chatgpt-o-series';

update public.tools
set
  name = 'Gemini 3.8 Flash / 3.1 Pro',
  tagline = 'Yüksek hız, dev bağlam penceresi, çok modlu analiz ve canlı arama',
  description = 'Saatlik videoları, yüzlerce sayfalık PDF''leri ve kod depolarını tek seferde işleyen; Google Arama doğrulaması ve AI Studio üzerinden cömert ücretsiz katman sunan yeni nesil çok modlu model ailesi.',
  pricing = 'Ücretsiz',
  pricing_detail = 'AI Studio & ücretsiz web katmanı çok cömert • API',
  turkish_note = 'Teknik ve akademik Türkçede çok güçlü, görsel/video ve sesli modda akıcı.',
  updated_at = now()
where slug = 'gemini-pro';

update public.tools
set
  name = 'DeepSeek V4 Pro / Flash',
  tagline = 'Açık ağırlıklı muhakeme ve ultra düşük doğrudan API maliyeti',
  description = 'Matematik, algoritma ve uzun bağlamlı mantık görevlerinde yüksek isabet sunan; ücretsiz web arayüzü, açık ağırlıkları ve ultra ekonomik DeepSeek Direct API fiyatlamasıyla öne çıkan model ailesi.',
  pricing = 'Ücretsiz',
  pricing_detail = 'Web uygulaması ücretsiz • Direct API ultra düşük maliyetli',
  turkish_note = 'Mantık, yapısal analiz ve teknik Türkçede çok keskin ve hızlı.',
  updated_at = now()
where slug = 'deepseek-r';

-- ----------------------------------------------------------------------------
-- 3. 48+ GB VRAM Sunucu / Bulut Modelleri (`Ergo` vb.) Düzeltmesi
-- ----------------------------------------------------------------------------
update public.tools
set
  pricing = 'API / Kısıtlı Lisans',
  pricing_detail = 'Sunucu / Bulut (48+ GB VRAM) • Çoklu GPU kümesi veya bulut API gerektirir',
  ollama_cmd = null,
  description = regexp_replace(
    description,
    'kendi bilgisayarında[^.]*\.',
    'Yüksek VRAM gereksinimi nedeniyle kurumsal GPU kümesi veya bulut API üzerinden çalıştırılır.',
    'gi'
  ),
  tagline = replace(tagline, 'ücretsiz açık ağırlıklı', 'sunucu/bulut sınıfı açık ağırlıklı'),
  updated_at = now()
where min_vram_gb > 48
   or slug ilike '%ergo%'
   or name ilike 'Ergo%';

-- ----------------------------------------------------------------------------
-- 4. Kısıtlı Lisanslı Modeller (`FastFrames L` vb.) Fiyat & Lisans Düzeltmesi
-- ----------------------------------------------------------------------------
update public.tools
set
  pricing = 'API / Kısıtlı Lisans',
  pricing_detail = 'Kısıtlı Lisans • Ticari/yerel kullanım şartları için resmi lisans sayfasını inceleyin',
  turkish_score = null,
  turkish_note = 'Kapsamlı SüperZeka Türkçe değerlendirmesi henüz tamamlanmadı (Ön Değerlendirme).',
  updated_at = now()
where slug ilike '%fastframes%'
   or name ilike '%FastFrames%';

-- ----------------------------------------------------------------------------
-- 5. `VideoPkg` ve Tüm Otomatik HF Kartlarında İç Sistem / Şablon Metin Temizliği
-- ----------------------------------------------------------------------------
update public.tools
set
  turkish_score = null,
  turkish_note = 'Çok dilli temel kullanım sunar; kapsamlı SüperZeka Türkçe benchmark değerlendirmesi sırada (Ön Değerlendirme).',
  description = case
    when description ilike '%otonom motor%'
      or description ilike '%aday olarak eklendi%'
      or description ilike '%editör incelemesi bekliyor%'
    then concat(
      name,
      ', ',
      coalesce(maker, 'açık kaynak topluluğu'),
      ' tarafından yayımlanan açık ağırlıklı yapay zeka modelidir. Teknik detaylar ve lisans şartları için resmi model sayfasını inceleyebilirsiniz.'
    )
    else description
  end,
  updated_at = now()
where slug ilike '%videopkg%'
   or name ilike '%VideoPkg%'
   or turkish_note ilike '%otonom motor%'
   or turkish_note ilike '%aday olarak eklendi%'
   or turkish_note ilike '%editör incelemesi bekliyor%'
   or turkish_note ilike '%Türkçe metinlerle de etkili sonuçlar verebilir%'
   or description ilike '%otonom motor%'
   or description ilike '%aday olarak eklendi%'
   or description ilike '%editör incelemesi bekliyor%';

commit;

-- Doğrulama çıktısı:
select slug, name, pricing, min_vram_gb, turkish_score, turkish_note
from public.tools
where slug in ('claude-sonnet', 'chatgpt-o-series', 'gemini-pro', 'deepseek-r')
   or min_vram_gb > 48
   or slug ilike '%ergo%'
   or slug ilike '%fastframes%'
   or slug ilike '%videopkg%'
order by slug;
