-- Leitura crua do BTG (03/12/2026). A rotina da nuvem só entrega as 4 respostas do conector por
-- pendulo_btg_raw_put; a montagem e a conferência da foto (scripts/btg-snapshot.mjs) rodam na Edge Function
-- btg-build, chamada aqui pelo pg_net. Motivo: o filtro de segurança das sessões agendadas bloqueia, às vezes,
-- "baixar e rodar" o script do site (18h21 de 03/12/2026: leitura boa, foto não gravada).
create table if not exists public.pendulo_btg_raw (
  id bigserial primary key,
  user_id uuid not null,
  pos text, rf text, fn text, bal text,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  result text
);
alter table public.pendulo_btg_raw enable row level security; -- sem políticas: só service_role/postgres

create or replace function public.pendulo_btg_raw_put(p_user uuid, p_pos text, p_rf text, p_fn text, p_bal text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  insert into pendulo_btg_raw (user_id, pos, rf, fn, bal) values (p_user, p_pos, p_rf, p_fn, p_bal) returning id into v_id;
  delete from pendulo_btg_raw where created_at < now() - interval '7 days';
  perform net.http_post(
    url := 'https://iufliktjawnfawerwvtg.supabase.co/functions/v1/btg-build',
    body := jsonb_build_object('id', v_id),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 30000
  );
  return v_id;
end $$;
revoke all on function public.pendulo_btg_raw_put(uuid, text, text, text, text) from public, anon, authenticated;
