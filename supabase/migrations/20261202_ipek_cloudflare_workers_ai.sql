-- SüperZeka.club — İpek Varsayılan Görsel Altyapısını Cloudflare Workers AI'ye Çekme Migration
-- İpek kaydını ücretsiz `@cf/black-forest-labs/flux-1-schnell` modeline günceller ve
-- eski Gemini Direct görsel model referanslarını temizler.

update public.agents
set
  provider = 'cloudflare',
  model_id = '@cf/black-forest-labs/flux-1-schnell',
  fallback_model_id = null,
  updated_at = now()
where lower(slug) = 'ipek';
