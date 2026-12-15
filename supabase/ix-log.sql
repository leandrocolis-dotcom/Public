-- Motor Intraday V1 (Pêndulo): registro dos eventos (AlertLog/TrendLog/RiskLog/EpisodeLog) e cobertura por ativo/dia.
-- Aplicada em 14/12/2026 pelo MCP do Supabase (migração pendulo_ix_log). Aditivo. Só o service role grava (Edge
-- Function push); o dono lê os seus.
create table if not exists public.pendulo_ix_log (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  ev_key text not null,
  sym text not null,
  day date not null,
  mod text not null,
  var text,
  kind text not null,
  t timestamptz,
  shadow boolean not null default false,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, ev_key)
);
create index if not exists pendulo_ix_log_user_day on public.pendulo_ix_log (user_id, day, sym);

create table if not exists public.pendulo_ix_cov (
  user_id uuid not null references auth.users(id) on delete cascade,
  sym text not null,
  day date not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, sym, day)
);

alter table public.pendulo_ix_log enable row level security;
alter table public.pendulo_ix_cov enable row level security;
create policy pendulo_ix_log_select on public.pendulo_ix_log for select to authenticated using (user_id = (select auth.uid()));
create policy pendulo_ix_cov_select on public.pendulo_ix_cov for select to authenticated using (user_id = (select auth.uid()));
