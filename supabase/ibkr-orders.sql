-- Fila de pré-ordens da IBKR (Carteira › IBKR; aplicado em 07/12/2026; seguro rodar de novo). Ver docs/IBKR-ORDENS.md.
-- O app grava as ordens da escada: "queued" (vai já para aprovação) ou "armed" (o app vigia o preço e passa a
-- "queued" quando bate). A rotina do Claude com o conector da IBKR lê as "queued", cria a instrução
-- (create_order_instruction, fluxo REVIEW_AND_APPROVE: nada vira ordem sem o usuário aprovar no app da IBKR) e grava
-- "sent" com o id e o link, ou "error" com o motivo. O usuário pode cancelar o que ainda não foi enviado.
create table if not exists public.pendulo_ibkr_orders (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  batch text not null,
  sym text not null check (sym ~ '^[A-Z0-9.\-]{1,12}$'),
  side text not null check (side in ('BUY', 'SELL')),
  qty numeric not null check (qty > 0),
  order_type text not null check (order_type in ('LIMIT', 'MARKET')),
  limit_price numeric check (limit_price is null or limit_price > 0),
  tif text not null check (tif in ('DAY', 'GTC', 'OVT', 'OND', 'OPG', 'ERL', 'EPD')),
  kind text not null check (kind in ('limit', 'armed')),
  trigger numeric,
  rung jsonb not null default '{}'::jsonb,
  status text not null check (status in ('armed', 'queued', 'sending', 'sent', 'error', 'cancelled')),
  conid text,
  instruction_id text,
  url text,
  error text,
  triggered_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (order_type = 'MARKET' or limit_price is not null)
);
create index if not exists pendulo_ibkr_orders_user on public.pendulo_ibkr_orders (user_id, created_at desc);
create index if not exists pendulo_ibkr_orders_queued on public.pendulo_ibkr_orders (status) where status = 'queued';

alter table public.pendulo_ibkr_orders enable row level security;
revoke all on public.pendulo_ibkr_orders from anon;
revoke all on public.pendulo_ibkr_orders from authenticated;
grant select, insert on public.pendulo_ibkr_orders to authenticated;
grant update (status, triggered_at, updated_at) on public.pendulo_ibkr_orders to authenticated;

drop policy if exists "ibkr_orders_select_own" on public.pendulo_ibkr_orders;
create policy "ibkr_orders_select_own" on public.pendulo_ibkr_orders
  for select to authenticated using ((select auth.uid()) = user_id);
-- só entra pedido novo (nada de "sent" forjado pelo app)
drop policy if exists "ibkr_orders_insert_own" on public.pendulo_ibkr_orders;
create policy "ibkr_orders_insert_own" on public.pendulo_ibkr_orders
  for insert to authenticated
  with check ((select auth.uid()) = user_id and status in ('armed', 'queued') and instruction_id is null and url is null);
-- o app só cancela ou passa vigiada -> fila (a transição é conferida no gatilho abaixo)
drop policy if exists "ibkr_orders_update_own" on public.pendulo_ibkr_orders;
create policy "ibkr_orders_update_own" on public.pendulo_ibkr_orders
  for update to authenticated
  using ((select auth.uid()) = user_id and status in ('armed', 'queued', 'error'))
  with check ((select auth.uid()) = user_id and status in ('queued', 'cancelled'));

create or replace function public.pendulo_ibkr_orders_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  -- usuário do app: armed -> queued (gatilho bateu) ou armed/queued/error -> cancelled
  if (select auth.role()) = 'authenticated' then
    if not ((old.status = 'armed' and new.status = 'queued') or new.status = 'cancelled') then
      raise exception 'transição de status não permitida: % -> %', old.status, new.status;
    end if;
    if old.status = 'armed' and new.status = 'queued' then new.triggered_at := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists pendulo_ibkr_orders_guard on public.pendulo_ibkr_orders;
create trigger pendulo_ibkr_orders_guard before update on public.pendulo_ibkr_orders
  for each row execute function public.pendulo_ibkr_orders_guard();

-- pré-ordens (07/12/2026): último disparo da rotina de pré-ordens pela custody-fire (job orders), trava de 45 s
alter table public.pendulo_custody add column if not exists orders_fired_at timestamptz;
