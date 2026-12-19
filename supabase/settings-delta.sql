-- Sincronia INCREMENTAL de pendulo_settings (19/12/2026, pedido do usuário: o egress do Supabase estourou 5,5 GB).
-- Antes: o app baixava a linha inteira (~140 KB, ~70% era a curva do P&L) a cada sincronia (~2.000x/dia) e a
-- função push baixava a mesma linha a cada rodada (~3.300x/dia) = ~75% do tráfego do projeto.
-- Agora cada entrada ganha "s" = hora do SERVIDOR (ms) em que foi gravada; o app pede só o que mudou depois do
-- cursor e grava só as chaves que mudaram (mescla no servidor, chave a chave, a mais nova pelo "at" do aparelho
-- vence). A função push pede só prefs/alloc mudados (pendulo_settings_for_push). Aditivo: a tabela não muda e o
-- caminho antigo (GET/POST da linha inteira) segue funcionando. Aplicar no SQL Editor (ou MCP) antes do deploy.

-- Toda entrada tem "s": o gatilho abaixo carimba o que chega sem ele (caminho antigo, POST da linha inteira de um
-- aparelho ainda na versão velha): entrada igual à salva mantém o "s" salvo; mudada ou nova ganha "s" = agora.
create or replace function public.pendulo_settings_stamp()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  ts bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  fixed jsonb;
begin
  select coalesce(jsonb_object_agg(k,
           case
             when jsonb_typeof(v) <> 'object' or v ? 's' then v
             when tg_op = 'UPDATE' and old.data ? k
                  and (old.data->k) - 's' = v and (old.data->k) ? 's'
               then v || jsonb_build_object('s', old.data->k->'s')
             else v || jsonb_build_object('s', ts)
           end), '{}'::jsonb)
    into fixed
    from jsonb_each(coalesce(new.data, '{}'::jsonb)) e(k, v);
  new.data := fixed;
  return new;
end $$;
drop trigger if exists pendulo_settings_stamp on public.pendulo_settings;
create trigger pendulo_settings_stamp before insert or update of data on public.pendulo_settings
  for each row execute function public.pendulo_settings_stamp();
-- carimbo único das entradas antigas (s = 1: já estão em todo aparelho que sincronizou pelo caminho antigo;
-- aparelho novo recebe tudo na 1ª leitura, com cursor 0)
update public.pendulo_settings p set data = (
  select coalesce(jsonb_object_agg(k, case when jsonb_typeof(v) = 'object' and not v ? 's'
                                        then v || '{"s":1}'::jsonb else v end), '{}'::jsonb)
  from jsonb_each(p.data) e(k, v))
where exists (select 1 from jsonb_each(p.data) e(k, v) where jsonb_typeof(v) = 'object' and not v ? 's');

-- Entradas depois do cursor (since, ms do servidor). since = 0: tudo. cur = maior "s" da linha (o app guarda
-- como próximo cursor).
create or replace function public.pendulo_settings_pull(since bigint default 0)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(
    (select jsonb_build_object(
        'cur', coalesce((select max((v->>'s')::bigint) from jsonb_each(p.data) e(k, v)
                         where jsonb_typeof(v) = 'object' and v ? 's'), 0),
        'updated_at', p.updated_at,
        'data', coalesce((select jsonb_object_agg(k, v) from jsonb_each(p.data) e(k, v)
                          where since <= 0 or coalesce((v->>'s')::bigint, 0) > since), '{}'::jsonb))
     from public.pendulo_settings p
     where p.user_id = (select auth.uid())),
    jsonb_build_object('cur', 0, 'data', '{}'::jsonb));
$$;

-- Grava só as chaves enviadas ({ chave: { v, at } }). Chave nova ou com "at" maior que o salvo entra, com
-- "s" = agora do servidor; "at" menor ou igual é ignorado (edição mais velha não apaga a nova). Devolve o "s".
create or replace function public.pendulo_settings_put(delta jsonb)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := (select auth.uid());
  ts bigint;
begin
  if uid is null then raise exception 'sem login'; end if;
  if jsonb_typeof(delta) <> 'object' then raise exception 'delta inválido'; end if;
  insert into public.pendulo_settings (user_id, data, updated_at) values (uid, '{}'::jsonb, now())
  on conflict (user_id) do nothing;
  perform 1 from public.pendulo_settings where user_id = uid for update;
  ts := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  update public.pendulo_settings p
     set data = p.data || coalesce((
           select jsonb_object_agg(k, jsonb_set(v, '{s}', to_jsonb(ts)))
           from jsonb_each(delta) e(k, v)
           where jsonb_typeof(v) = 'object'
             and (not p.data ? k
                  or coalesce((v->>'at')::numeric, 0) > coalesce((p.data->k->>'at')::numeric, 0))),
         '{}'::jsonb),
         updated_at = now()
   where p.user_id = uid;
  return ts;
end $$;

revoke all on function public.pendulo_settings_pull(bigint) from public, anon;
revoke all on function public.pendulo_settings_put(jsonb) from public, anon;
grant execute on function public.pendulo_settings_pull(bigint) to authenticated;
grant execute on function public.pendulo_settings_put(jsonb) to authenticated;

-- Função push (service_role): só as chaves que os avisos leem (pendulo.prefs|* e pendulo.alloc|a.*), e só as
-- mudadas depois do cursor (since > 0). cur = maior "s" da linha.
create or replace function public.pendulo_settings_for_push(since bigint default 0)
returns table (user_id uuid, cur bigint, updated_at timestamptz, data jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select p.user_id,
         coalesce((select max((v->>'s')::bigint) from jsonb_each(p.data) e(k, v)
                   where jsonb_typeof(v) = 'object' and v ? 's'), 0),
         p.updated_at,
         coalesce((select jsonb_object_agg(k, v) from jsonb_each(p.data) e(k, v)
                   where (k like 'pendulo.prefs|%' or k like 'pendulo.alloc|a.%')
                     and (since <= 0 or coalesce((v->>'s')::bigint, 0) > since)), '{}'::jsonb)
  from public.pendulo_settings p;
$$;
revoke all on function public.pendulo_settings_for_push(bigint) from public, anon, authenticated;
grant execute on function public.pendulo_settings_for_push(bigint) to service_role;
