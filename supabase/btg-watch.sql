-- Leitura do BTG que não trava (04/12/2026, pedido do usuário: "só não atualize se não estiver conectado").
-- Causa das falhas medida em 03–04/12/2026: o conector BTG respondia, mas a sessão da rotina errava ao recopiar
-- ~35 KB de JSON numa chamada só (aspas escapadas a mais, trechos trocados por "stub", colchete faltando) e desistia.
-- 1) pendulo_btg_raw_part: a rotina entrega UMA resposta por chamada (pos, rf, fn, bal) e recebe na hora se o JSON
--    está legível (json_ok), então reenvia só a parte errada; com as 4 partes, chama a btg-build.
-- 2) Estado da leitura em pendulo_broker (fire_state = lendo | ok | desconectado | falhou, fire_attempt, fire_at,
--    fire_detail), que o app já lê (RLS select do dono).
-- 3) pendulo_btg_watch (pg_cron a cada minuto + chamada pela btg-build): leitura não entregue em 3 min, recusada pela
--    btg-build ou sem foto em 5 min dispara a rotina de novo, até 3 tentativas. Só para antes se a rotina anotar
--    "conector BTG desconectado".
alter table public.pendulo_broker
  add column if not exists fire_state text,
  add column if not exists fire_attempt int,
  add column if not exists fire_at timestamptz,
  add column if not exists fire_detail text;

create or replace function public.pendulo_btg_raw_part(p_user uuid, p_field text, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_since timestamptz;
  v_body text;
  v_ok boolean := true;
  v_why text;
  r public.pendulo_btg_raw;
  v_missing text[];
begin
  if p_field is null or p_field not in ('pos', 'rf', 'fn', 'bal') then
    return jsonb_build_object('ok', false, 'why', 'p_field deve ser pos, rf, fn ou bal');
  end if;
  -- JSON legível? do 1º { ou [ ao último } ou ] (lixo em volta não conta; a btg-build também conserta)
  v_body := substring(coalesce(p_text, '') from '[\[{].*[\]}]');
  if v_body is null then
    v_ok := false; v_why := 'sem JSON (cole a resposta inteira da ferramenta)';
  else
    begin
      perform v_body::jsonb;
    exception when others then
      v_ok := false; v_why := left(sqlerrm, 200);
    end;
  end if;
  -- linha da leitura em curso: a aberta desde o disparo atual (ou dos últimos 10 min)
  select greatest(coalesce(fire_at, now() - interval '10 minutes'), now() - interval '10 minutes')
    into v_since from pendulo_broker where user_id = p_user;
  select id into v_id from pendulo_btg_raw
    where user_id = p_user and done_at is null and created_at >= coalesce(v_since, now() - interval '10 minutes')
    order by id desc limit 1;
  if v_id is null then
    insert into pendulo_btg_raw (user_id) values (p_user) returning id into v_id;
  end if;
  -- parte ilegível não apaga uma versão legível já entregue
  if v_ok then
    execute format('update pendulo_btg_raw set %I = $1 where id = $2', p_field) using p_text, v_id;
  else
    execute format('update pendulo_btg_raw set %I = coalesce(%I, $1) where id = $2', p_field, p_field)
      using p_text, v_id;
  end if;
  select * into r from pendulo_btg_raw where id = v_id;
  v_missing := array_remove(array[
    case when r.pos is null then 'pos' end, case when r.rf is null then 'rf' end,
    case when r.fn is null then 'fn' end, case when r.bal is null then 'bal' end], null);
  if cardinality(v_missing) = 0 and v_ok then
    perform net.http_post(
      url := 'https://iufliktjawnfawerwvtg.supabase.co/functions/v1/btg-build',
      body := jsonb_build_object('id', v_id),
      headers := '{"Content-Type":"application/json"}'::jsonb,
      timeout_milliseconds := 30000);
    return jsonb_build_object('ok', true, 'id', v_id, 'json_ok', true, 'complete', true);
  end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'json_ok', v_ok, 'why', v_why, 'faltam', to_jsonb(v_missing));
end $$;
revoke all on function public.pendulo_btg_raw_part(uuid, text, text) from public, anon, authenticated;

create or replace function public.pendulo_btg_watch() returns text
language plpgsql security definer set search_path = public as $$
declare
  b record;
  r record;
  v_age interval;
  v_retry text;
  v_out text := '';
begin
  for b in select * from pendulo_broker where fire_state = 'lendo' for update skip locked loop
    v_age := now() - b.fire_at;
    if b.synced_at >= b.fire_at then
      update pendulo_broker set fire_state = 'ok', fire_detail = null where user_id = b.user_id;
      v_out := v_out || 'ok '; continue;
    end if;
    if b.try_at >= b.fire_at and b.try_detail ilike 'conector BTG desconectado%' then
      update pendulo_broker set fire_state = 'desconectado', fire_detail = b.try_detail where user_id = b.user_id;
      v_out := v_out || 'desconectado '; continue;
    end if;
    select id, done_at, result into r from pendulo_btg_raw
      where user_id = b.user_id and created_at >= b.fire_at order by id desc limit 1;
    if r.id is not null and r.done_at is not null and r.result like 'OK%' then
      -- gravou, ou a foto do app já era mais nova que esta leitura
      update pendulo_broker set fire_state = 'ok', fire_detail = left(r.result, 300) where user_id = b.user_id;
      v_out := v_out || 'ok '; continue;
    end if;
    v_retry := case
      when r.id is not null and r.done_at is not null then coalesce(r.result, 'leitura recusada')
      when r.id is null and v_age > interval '3 minutes' then 'a rotina não entregou a leitura em 3 min'
      when v_age > interval '5 minutes' then 'a leitura não fechou em 5 min'
    end;
    if v_retry is null then continue; end if;
    if coalesce(b.fire_attempt, 1) >= 3 then
      update pendulo_broker set fire_state = 'falhou', fire_detail = left(v_retry, 300) where user_id = b.user_id;
      v_out := v_out || 'falhou '; continue;
    end if;
    -- nova tentativa: marca antes de chamar (a próxima volta do vigia não dispara de novo)
    update pendulo_broker set fire_attempt = coalesce(b.fire_attempt, 1) + 1, fire_at = now(),
      fire_detail = left(v_retry, 300) where user_id = b.user_id;
    perform net.http_post(
      url := 'https://iufliktjawnfawerwvtg.supabase.co/functions/v1/btg-fire',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-key', (select key from pendulo_btg_cron where user_id = b.user_id)),
      body := '{"retry":true}'::jsonb,
      timeout_milliseconds := 30000);
    v_out := v_out || 'nova tentativa ';
  end loop;
  return v_out;
end $$;
revoke all on function public.pendulo_btg_watch() from public, anon, authenticated;

select cron.schedule('pendulo-btg-watch', '* * * * *', 'select public.pendulo_btg_watch()');
