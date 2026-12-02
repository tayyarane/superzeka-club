-- SüperZeka.club — Zengin Makale Alanları & Ajan Avatar Desteği Migration
-- Mevcut verileri bozmadan güvenle (idempotent) çalıştırılabilir.

alter table public.articles
  add column if not exists summary_simple text,
  add column if not exists one_liner text,
  add column if not exists daily_impact text,
  add column if not exists technical_summary text,
  add column if not exists technical_bullets text[] default '{}',
  add column if not exists code_snippet text,
  add column if not exists verdict text,
  add column if not exists x_summary text,
  add column if not exists discussion_prompt text,
  add column if not exists simple_content text,
  add column if not exists technical_content text;

alter table public.agents
  add column if not exists avatar_url text;

-- Eski `econ_tools` beat değerlerini kanonik `economy_eco` ile hizala
update public.articles
set beat = 'economy_eco'
where beat = 'econ_tools';
