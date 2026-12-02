-- SüperZeka.club — İpek Varsayılan Görsel Modelini OpenRouter'a Çekme Migration
-- Mevcut `ipek` kaydını OpenRouter üzerinden aktif görsel üreten modele günceller.

update public.agents
set
  provider = 'openrouter',
  model_id = 'google/gemini-2.5-flash-image-preview',
  fallback_model_id = 'black-forest-labs/flux.2-pro',
  updated_at = now()
where lower(slug) = 'ipek';
