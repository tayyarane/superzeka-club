-- ============================================================================
-- SüperZeka.club — ADIM 3: Atölye / Nabız Bölüm Düzeltmesi
-- ============================================================================
-- Haber niteliğindeki `allenai-acik-kaynakli-derin-arastirma-ajani-dr-tulu-2`
-- kaydını `section = 'nabiz'` olarak düzeltir ve varsa atölye `track` değerini
-- temizler ki Nabız akışında doğru sınıflansın.
--
-- Tamamen idempotenttir; Supabase SQL Editor'de tekrar çalıştırılabilir.
-- ============================================================================

begin;

update public.articles
set
  section = 'nabiz',
  track = null,
  updated_at = now()
where slug = 'allenai-acik-kaynakli-derin-arastirma-ajani-dr-tulu-2'
  and (section is distinct from 'nabiz' or track is not null);

commit;

-- Doğrulama çıktısı:
select slug, title, section, track, status
from public.articles
where slug = 'allenai-acik-kaynakli-derin-arastirma-ajani-dr-tulu-2';
