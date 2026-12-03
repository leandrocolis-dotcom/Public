-- Horário automático da leitura do BTG (03/12/2026, pedido do usuário: uma rotina só para horário e botão).
-- O pg_cron chama a Edge Function btg-fire com x-cron-key; ela dispara a MESMA rotina do botão
-- ("BTG carteira (botão do app)"). Dias úteis 10h41, 13h41, 16h41, 19h41 e 22h41 de Brasília (UTC-3).
-- A chave fica só nesta tabela (RLS sem políticas: só service_role/postgres); gerada no banco, nunca no repositório.
create table if not exists public.pendulo_btg_cron (
  user_id uuid primary key,
  key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
alter table public.pendulo_btg_cron enable row level security;
insert into public.pendulo_btg_cron (user_id)
  select user_id from public.pendulo_broker limit 1
  on conflict do nothing;

create or replace function public.pendulo_btg_cron_fire() returns bigint
language sql security definer set search_path = public as $$
  select net.http_post(
    url := 'https://iufliktjawnfawerwvtg.supabase.co/functions/v1/btg-fire',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-key', (select key from pendulo_btg_cron limit 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
$$;
revoke all on function public.pendulo_btg_cron_fire() from public, anon, authenticated;

select cron.schedule('pendulo-btg-dia', '41 13,16,19,22 * * 1-5', 'select public.pendulo_btg_cron_fire()');
select cron.schedule('pendulo-btg-noite', '41 1 * * 2-6', 'select public.pendulo_btg_cron_fire()');
