# Custódias do exterior (BTG + Interactive Brokers)

Uma carteira offshore só, com as posições **separadas por custódia** e a **exposição somada**. Custódia sem nada
(caixa zero e sem posição) não aparece no consolidado; segue só na saúde das leituras.

## Onde aparece

Carteira › cartão **🌎 Exterior por custódia** (abaixo das Contas BTG): total do exterior, uma linha por custódia
(investido, caixa, total, peso), exposição por ativo com a quebra BTG × IBKR e **Saúde das leituras (MCP)**.
Botão **Atualizar IBKR** ao lado do Atualizar BTG (sem BTG, fica no próprio cartão).

## Dados

- `pendulo_custody` (1 linha por usuário × custódia): `snap` (foto), `status` ok/rejected/error, `status_detail`,
  `last_ok_at`, `last_attempt_at`, `fail_count` (falhas seguidas), `missing` (blocos que o MCP não trouxe), `fired_at`.
- `pendulo_custody_hist`: totais por foto (patrimônio, caixa, investido, nº de ativos).
- Gravação só por `pendulo_custody_apply(user, 'IBKR', foto)` (confere tudo; recusa vira `rejected` e soma falha) e
  `pendulo_custody_fail(user, 'IBKR', motivo)` (MCP não respondeu). Funções sem acesso pelo app (só service role).
- SQL: `supabase/custody-bridge.sql`. Nunca gravar número da conta nem nome do titular.

## Conferência (igual no SQL e em `checkCustody`, `assets/custody.js`)

Lista de posições presente; patrimônio e caixa presentes; ticker válido, quantidade ≠ 0, valor presente; sem ticker
repetido; |investido + caixa − patrimônio| ≤ max(US$ 1, 1%); data presente e não mais velha que a foto atual.

## Saúde (`custodyHealth`)

Em dia = leitura boa nas últimas 8 h úteis · atrasada até 30 h úteis · parada depois disso (ou nunca leu) ·
falhando = 3+ tentativas seguidas sem foto. Sábado e domingo não contam. Mostra última leitura boa, última tentativa,
falhas, motivo e campos faltando.

## MCP da IBKR (só leitura)

Ferramentas usadas: `get_account_summary` (patrimônio, caixa, margem), `get_account_balances` (caixa por moeda),
`get_account_positions` (posições), `get_pa_performance_all_periods` (opcional: período de desempenho).
O conector também tem ferramentas de ordem/alerta/watchlist: a leitura da carteira **nunca** as usa. Desde 07/12/2026, por pedido do usuário, a Carteira › IBKR cria **pré-ordens para aprovação** (`create_order_instruction`, nunca ordem viva): ver `docs/IBKR-ORDENS.md`.

## Rotina na nuvem (o que falta o usuário fazer)

Rotinas criadas por ferramenta saem sem conectores nesta organização. Criar em claude.ai/code/routines:

1. Nova rotina "IBKR carteira na nuvem", com os conectores **Interactive Brokers** e **Supabase** marcados, repositório
   `Public` (antes `etf-portfolio`; integrados em 07/12/2026), agenda nos dias úteis (ex.: 10h43, 16h43, 22h43 de Brasília).
2. Instrução:
   > Leia a conta da Interactive Brokers SÓ com get_account_summary, get_account_balances, get_account_positions e
   > get_pa_performance_all_periods. Nunca crie ordens, alertas ou watchlists. Salve as 4 respostas em respostas.json
   > ({summary, balances, positions, perf}) e rode `node scripts/ibkr-snapshot.mjs respostas.json`. Execute no Supabase
   > (projeto iufliktjawnfawerwvtg) a linha SQL que o script imprimir. Se o MCP não responder, execute
   > `select public.pendulo_custody_fail((select user_id from public.pendulo_broker limit 1), 'IBKR', '<motivo>');`
3. Na rotina › API: gerar o token. Em Supabase › Edge Functions › `custody-fire` › Secrets: `IBKR_ROUTINE_URL`
   (endereço de disparo) e `IBKR_ROUTINE_TOKEN`. Sem eles o botão avisa "falta a rotina" e nada quebra.

## Botão

`custody-fire` (Edge Function, `{ broker }`): confere login e dono, no máximo 1 disparo a cada 3 min por custódia
(reserva atômica por `fired_at`), dispara a rotina. O app (`assets/custody-sync.js`) espera até 4 min a tentativa nova
e mostra o motivo se falhar.

## Custódia nova

Somar a chave em `CUSTODY_NAME` (`assets/custody.js`), `BROKERS` em `custody-fire`, um `xxxSnapshot` e o script.
