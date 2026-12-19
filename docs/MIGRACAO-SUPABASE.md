# Migração: projeto antigo (`iufliktjawnfawerwvtg`, sa-east-1) → `cfp-app` (`obgphnzxdwfxidssigsd`, us-east-1)

Pedido do usuário em 19/12/2026: unir os dois projetos Supabase no `cfp-app` sem quebrar nada.
Regra: o projeto antigo fica INTACTO até cada app ser trocado e conferido; só no fim ele é pausado (não apagado).

## Status

| Fase | O que | Status |
|---|---|---|
| 1 | Cópia de segurança no próprio banco (`bkp_merge_20261219`: 95 tabelas, contagem conferida 1 a 1; usuários, pg_cron, RLS, funções, mapa de usuários `_user_map`) | ✅ 19/12/2026 |
| 1b | Cópia externa (`pg_dump` no Mac do usuário) | ⏳ usuário |
| 2 | Viagem Europa | ✅ nada a migrar: o app já usa o `cfp-app` (`travel_*`); as tabelas antigas (`cities`, `trip_days`, `tickets`…) e as de finanças antigas (`profiles`, `portfolios`, `assets`…) estão paradas desde ago/2026, ficam só no backup |
| 3a | Vida360: ESTRUTURA no `cfp-app` (29 tabelas, restrições, índices, RLS, 7 funções, 5 gatilhos, permissões) | ✅ 19/12/2026, idêntica (hash do catálogo igual nos dois projetos; o gatilho `vw_handle_new_user` em `auth.users` fica para a virada, senão cria perfil em todo cadastro dos outros apps) |
| 4a | Pêndulo: ESTRUTURA no `cfp-app` (28 tabelas, 30 funções com a URL interna do `btg-build` já no `cfp-app`, 5 gatilhos, permissões iguais) + `pendulo_btg_error_codes` (15 linhas) + bucket `pendulo-pub` | ✅ 19/12/2026, idêntica (só faltam 2 linhas de comentário em 2 funções) |
| 3c | Edge Functions no `cfp-app` (as 10: vw-admin, vw-push-test, vw-extra-push, vw-med-push, v360-health-bridge, btg-build, btg-fire, custody-fire, quotes-feed, push), `verify_jwt` igual ao antigo | ✅ 19/12/2026, paradas (nenhum cron nem app aponta para elas) |
| 3b/4b | DADOS (cópia com IDs trocados), segredos, pg_cron, troca nos apps | ⏳ na virada de cada app (cópia de dados antes da virada ficaria velha) |

Mapa de usuários também no `cfp-app`: `migracao_20261219.user_map` (esquema sem acesso de anon/authenticated).

### Dependências fora do Supabase (trocar na virada)
- Vida360: `vida-wellness-app/config.js` e `sw.js` (URL + chave pública), cron `vw-*` (comandos em `_cron`).
- VetorX (16W): `NEXT_PUBLIC_VIDA360_URL` / fallback em `src/lib/vida360-bridge.ts` e `vida360-link.tsx`; app iOS `ios/VetorXHealth/Info.plist`; **Atalhos do iPhone** que fazem POST em `…/functions/v1/v360-health-bridge` (editar no aparelho).
- WealthOS: `src/lib/btg-routine.ts` (`PENDULO_SUPABASE_PROJECT`) e o **prompt fixo da rotina** "BTG carteira (botão do app)" (`docs/btg-rotina-prompt.md`, o usuário cola em claude.ai/code/routines).
- Pêndulo: URL/chave em `assets/` (busca por `iufliktjawnfawerwvtg`), widget do iPhone (URL do `regime.json`), tarefa agendada do fechamento.
| 5 | Pausar o projeto antigo (30 dias) e só então apagar | ⏳ |

Nomes `vw_*` e `pendulo_*` NÃO existem no `cfp-app` (conferido): sem colisão.
Usuários: as 2 contas reais existem nos dois projetos com o mesmo e-mail (casadas por hash); as 2 de teste não migram.
O mapa antigo→novo está em `bkp_merge_20261219._user_map` no projeto antigo (não versionado: repositório público).

## Por que pg_dump e não cópia pelo conector

57 tabelas, ~90 políticas RLS, gatilhos, 40 funções, sequências e 77 mil linhas (`pendulo_ix_log`).
Recriar à mão pelo MCP arrisca diferença silenciosa (default, índice, política). O `pg_dump` copia exato.

## Roteiro de corte (por app, Vida360 primeiro, Pêndulo depois)

Rodar no Mac (Terminal). `OLD` e `NEW` = connection strings de Project Settings › Database (modo Session, porta 5432).

1. Estrutura + dados só das tabelas do app (exemplo Vida360):
   ```
   pg_dump "$OLD" -Fc --no-owner --no-privileges -n public -t 'public.vw_*' -f vida360.dump
   pg_restore -d "$NEW" --no-owner --no-privileges vida360.dump
   ```
   Funções do banco usadas pelo app: copiar de `bkp_merge_20261219._functions` (coluna `def`).
2. Trocar os IDs de usuário (no `NEW`, depois de criar `_user_map` lá com as 2 linhas reais):
   ```sql
   do $$ declare r record; m record; begin
     for r in select table_name t, column_name c from information_schema.columns
       where table_schema='public' and data_type='uuid' and column_name in ('user_id')
         and (table_name like 'vw\_%' or table_name like 'pendulo\_%') loop
       for m in select old_id, new_id from _user_map where new_id is not null loop
         execute format('update public.%I set %I=$1 where %I=$2', r.t, r.c, r.c) using m.new_id, m.old_id;
       end loop;
     end loop;
     -- vw_profiles usa id = usuário
     for m in select old_id, new_id from _user_map where new_id is not null loop
       update public.vw_profiles set id=m.new_id where id=m.old_id;
     end loop;
   end $$;
   delete from public.vw_profiles where id not in (select id from auth.users); -- contas de teste
   ```
   Conferir: `select count(*)` de cada tabela = origem; nenhuma linha com `user_id` fora de `auth.users`.
3. Segredos das Edge Functions: recadastrar no `cfp-app` (Edge Functions › Secrets) com os mesmos nomes.
4. Edge Functions já publicadas (19/12/2026; se o código mudar até a virada, publicar de novo) e recriar as tarefas do pg_cron com a URL nova (comandos em `bkp_merge_20261219._cron`; os que levam chave no cabeçalho usam a chave do `cfp-app`).
5. Trocar no app a URL/chave pública (`iufliktjawnfawerwvtg` → `obgphnzxdwfxidssigsd`) e as variáveis na Vercel; publicar; conferir login, leitura, gravação e um push.
6. Desligar no projeto antigo SÓ as tarefas pg_cron daquele app (evita push duplicado). Não apagar nada.

Pêndulo, além disso: bucket `pendulo-pub` (widget do iPhone lê a URL pública: atualizar o widget), canal Realtime do `quotes-feed`, `pendulo_settings` (gatilho de carimbo), Vault (`github_dispatch_token`, se existir), e o WealthOS (`wealthos_btg_apply` lê a foto do Pêndulo). Push: inscrições (`pendulo_push_subscriptions`) migram com as chaves VAPID iguais (`pendulo_push_keys`), então os aparelhos não precisam se reinscrever.

Volta atrás em qualquer passo: apontar o app de novo para o projeto antigo e religar o cron dele.
