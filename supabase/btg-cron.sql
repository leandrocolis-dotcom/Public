-- Horário automático da leitura do BTG: REMOVIDO em 04/12/2026 (pedido do usuário: o BTG só é lido quando ele aperta
-- "Atualizar BTG" ou "Reconectei — atualizar"). Os jobs pendulo-btg-dia/-noite foram apagados e a btg-fire recusa
-- chamada com x-cron-key que não seja nova tentativa do vigia (supabase/btg-watch.sql).
-- A tabela pendulo_btg_cron segue: a chave autentica o vigia das novas tentativas. Gerada no banco, nunca no repositório.
create table if not exists public.pendulo_btg_cron (
  user_id uuid primary key,
  key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
alter table public.pendulo_btg_cron enable row level security;
insert into public.pendulo_btg_cron (user_id)
  select user_id from public.pendulo_broker limit 1
  on conflict do nothing;

select cron.unschedule('pendulo-btg-dia');
select cron.unschedule('pendulo-btg-noite');
