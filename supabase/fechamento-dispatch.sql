-- Disparo pontual do fechamento (auditoria de 01/12/2026). O GitHub atrasa agendamentos de 5 a 13 h; o pg_cron do
-- Supabase chama o workflow_dispatch do .github/workflows/fechamento.yml às 21:20 UTC em ponto. Os crons do próprio
-- workflow seguem de reserva (a trava data/fechamento.json evita trabalho repetido).
--
-- INERTE até existir o segredo `github_dispatch_token` no cofre (Vault). Para ativar (uma vez, no SQL Editor):
--   select vault.create_secret('<token>', 'github_dispatch_token');
-- Token: GitHub › Settings › Developer settings › Fine-grained token, só o repositório leandrocolis-dotcom/Public,
-- permissão "Actions: Read and write". Conferir depois: select * from net._http_response order by id desc limit 3;

create or replace function public.pendulo_fechamento_dispatch()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  tok text;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'github_dispatch_token';
  if tok is null then
    return; -- sem token: nada a fazer (os crons do GitHub cobrem)
  end if;
  perform net.http_post(
    url := 'https://api.github.com/repos/leandrocolis-dotcom/Public/actions/workflows/fechamento.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || tok,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'pendulo-cron'
    ),
    body := jsonb_build_object('ref', 'main')
  );
end;
$$;

-- lê o cofre: ninguém de fora do banco executa
revoke all on function public.pendulo_fechamento_dispatch() from public, anon, authenticated;

select cron.unschedule('pendulo-fechamento') where exists (select 1 from cron.job where jobname = 'pendulo-fechamento');
select cron.schedule('pendulo-fechamento', '20 21 * * 1-5', 'select public.pendulo_fechamento_dispatch()');
