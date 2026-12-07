-- Custódias do exterior além do BTG (IBKR primeiro; aplicado em 06/12/2026; seguro rodar de novo).
-- Uma linha por (usuário, custódia) com a última foto aceita e a saúde da troca de dados. Ver docs/CUSTODIAS.md.
create table if not exists public.pendulo_custody (
  user_id uuid not null references auth.users (id) on delete cascade,
  broker text not null check (broker ~ '^[A-Z]{2,10}$'),
  as_of timestamptz,
  snap jsonb not null default '{}'::jsonb,
  status text not null default 'ok',
  status_detail text,
  synced_at timestamptz not null default now(),
  last_attempt_at timestamptz,
  last_ok_at timestamptz,
  fail_count int not null default 0,
  missing text[] not null default '{}',
  primary key (user_id, broker)
);
alter table public.pendulo_custody enable row level security;
drop policy if exists "pendulo_custody_select_own" on public.pendulo_custody;
create policy "pendulo_custody_select_own" on public.pendulo_custody
  for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.pendulo_custody from anon;
revoke insert, update, delete, truncate on public.pendulo_custody from authenticated;

-- histórico: um ponto por foto aceita (só totais)
create table if not exists public.pendulo_custody_hist (
  user_id uuid not null references auth.users (id) on delete cascade,
  broker text not null,
  as_of timestamptz not null,
  nav numeric not null,
  cash numeric,
  invested numeric,
  n int,
  primary key (user_id, broker, as_of)
);
alter table public.pendulo_custody_hist enable row level security;
drop policy if exists "pendulo_custody_hist_select_own" on public.pendulo_custody_hist;
create policy "pendulo_custody_hist_select_own" on public.pendulo_custody_hist
  for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.pendulo_custody_hist from anon;
revoke insert, update, delete, truncate on public.pendulo_custody_hist from authenticated;

/* Grava a foto de uma custódia. Recusa (e registra a falha na saúde, mantendo a foto anterior): sem data, mais
   antiga que a atual, posição inválida, ticker repetido, ou caixa + posições diferente do patrimônio em mais de 1%
   (mín. US$ 1). Conta só com caixa (sem posições) é válida. */
create or replace function public.pendulo_custody_apply(p_user uuid, p_broker text, p_snap jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  pos jsonb := p_snap->'positions';
  as_of timestamptz;
  nav numeric;
  cash numeric;
  invested numeric := 0;
  why text;
  old public.pendulo_custody%rowtype;
  miss text[];
begin
  begin
    as_of := (p_snap->>'asOf')::timestamptz;
    nav := (p_snap->>'netLiq')::numeric;
    cash := (p_snap->>'cashUsd')::numeric;
    miss := coalesce(array(select jsonb_array_elements_text(p_snap->'missing')), '{}');
    if jsonb_typeof(pos) is distinct from 'array' then
      why := 'leitura sem a lista de posições';
    elsif nav is null or nav < 0 or cash is null then
      why := 'sem patrimônio ou caixa';
    elsif exists (
      select 1 from jsonb_array_elements(pos) e
      where coalesce(e->>'sym', '') !~ '^[A-Z0-9^][A-Z0-9.=^ -]{0,20}$'
         or (e->>'qty')::numeric = 0 or (e->>'value') is null
    ) then
      why := 'posição com campo inválido';
    elsif (select count(*) <> count(distinct e->>'sym') from jsonb_array_elements(pos) e) then
      why := 'ticker repetido';
    else
      select coalesce(sum((e->>'value')::numeric), 0) into invested from jsonb_array_elements(pos) e;
      if abs(invested + cash - nav) > greatest(1, nav * 0.01) then
        why := format('caixa (%s) + posições (%s) não bate com o patrimônio (%s)', cash, invested, nav);
      end if;
    end if;
  exception when others then
    why := 'foto malformada';
  end;

  select * into old from public.pendulo_custody where user_id = p_user and broker = p_broker for update;
  if why is null and as_of is null then why := 'sem data'; end if;
  if why is null and old.as_of is not null and as_of < old.as_of then why := 'foto mais antiga que a atual'; end if;

  if why is not null then
    insert into public.pendulo_custody (user_id, broker, status, status_detail, synced_at, last_attempt_at, fail_count)
    values (p_user, p_broker, 'rejected', why, now(), now(), 1)
    on conflict (user_id, broker) do update set status = 'rejected', status_detail = excluded.status_detail,
      last_attempt_at = now(), fail_count = pendulo_custody.fail_count + 1;
    return jsonb_build_object('ok', false, 'why', why);
  end if;

  insert into public.pendulo_custody (user_id, broker, as_of, snap, status, status_detail, synced_at,
    last_attempt_at, last_ok_at, fail_count, missing)
  values (p_user, p_broker, as_of, p_snap, 'ok', null, now(), now(), now(), 0, miss)
  on conflict (user_id, broker) do update set as_of = excluded.as_of, snap = excluded.snap, status = 'ok',
    status_detail = null, synced_at = now(), last_attempt_at = now(), last_ok_at = now(), fail_count = 0,
    missing = excluded.missing;
  insert into public.pendulo_custody_hist (user_id, broker, as_of, nav, cash, invested, n)
  values (p_user, p_broker, as_of, nav, cash, invested, jsonb_array_length(pos))
  on conflict do nothing;
  return jsonb_build_object('ok', true, 'positions', jsonb_array_length(pos), 'nav', nav, 'missing', to_jsonb(miss));
end $$;
revoke all on function public.pendulo_custody_apply(uuid, text, jsonb) from public, anon, authenticated;

/* Leitura que nem chegou a montar foto (conector fora do ar, timeout, erro do MCP): só a saúde muda. */
create or replace function public.pendulo_custody_fail(p_user uuid, p_broker text, p_error text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  insert into public.pendulo_custody (user_id, broker, status, status_detail, last_attempt_at, fail_count)
  values (p_user, p_broker, 'error', left(coalesce(p_error, 'erro sem detalhe'), 300), now(), 1)
  on conflict (user_id, broker) do update set status = 'error', status_detail = excluded.status_detail,
    last_attempt_at = now(), fail_count = pendulo_custody.fail_count + 1;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.pendulo_custody_fail(uuid, text, text) from public, anon, authenticated;

-- botão "Atualizar <custódia>": hora do último disparo da rotina (custody-fire)
alter table public.pendulo_custody add column if not exists fired_at timestamptz;
