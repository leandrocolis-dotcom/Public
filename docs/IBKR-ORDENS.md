# Carteira › IBKR: escada de pré-ordens para aprovação (07/12/2026)

Pedido do usuário: subaba IBKR na Carteira que mostra a conta da Interactive Brokers e permite montar um
**escalonamento de venda e compra** por queda/alta de preço (em %, US$ ou preço exato) e mandar em lote as
**pré-ordens para aprovação no app da IBKR**.

## Regra de ouro

O app **nunca envia ordem viva**. Usa só `create_order_instruction` do conector da IBKR (fluxo
`REVIEW_AND_APPROVE`, conferido com `get_flow_type`): a instrução aparece no app/site da IBKR e no link devolvido,
e só vira ordem quando o usuário aprova lá. `submit_order` (fluxo autônomo) não é usado.

## O que a tela faz (`assets/ibkr-view.js`, contas em `assets/ibkr-ladder.js`, testes `tests/ibkr-ladder.test.js`)

1. **Conta IBKR**: patrimônio, caixa, poder de compra e posições da última foto (`pendulo_custody`, botão
   Atualizar IBKR) com preço ao vivo do app.
2. **Escada de pré-ordens** por ativo (da conta ou ticker digitado; qtd/médio editáveis para simular). Cada degrau:
   - **Lado**: vender ou comprar.
   - **Gatilho**: % sobre o preço médio; % sobre o preço agora; US$ por ação sobre o médio; US$ por ação sobre o
     agora; lucro/prejuízo total da posição em US$ (ex.: "se o lucro cair a US$ 500" = médio + 500 ÷ qtd); preço exato.
   - **Tamanho**: % da posição de hoje, nº de ações ou US$ (arredonda para baixo em ações inteiras).
   - **Se vigiada**: limitada com folga em % (venda aceita até X% abaixo do gatilho; compra até X% acima) ou a mercado.
   - **Validade**: até cancelar (GTC), só hoje (DAY), pré + pregão (EPD), só pré cedo (ERL), noite (OVT), noite +
     dia seguinte (OND), na abertura (OPG). Automática = GTC para limitada já, DAY para vigiada.
   - Modelos prontos: proteger −20% do médio, escada −5/−10/−15%, realizar +US$ 10, realizar +10/+20/+30%, garantir
     lucro de US$ 500, aumentar na queda −5/−10/−15%.
3. **Prévia**: preço do gatilho e distância do preço agora, tipo de envio, ordem, qtd, valor, resultado da venda,
   validade e avisos. Vendas somadas nunca passam da posição (corta o excesso com aviso, do degrau mais perto ao
   mais longe). Os degraus ficam salvos por ativo em `pendulo.ibkrLadder` (nuvem, `WHOLE`).
4. **Enviar em lote**: confirmação com a lista completa → grava na fila `pendulo_ibkr_orders` → dispara a rotina.
5. **Pré-ordens**: estado de cada uma (vigiada, na fila, criando, aguardando aprovação, erro, cancelada), botão
   **Aprovar na IBKR** (link da instrução) e Cancelar (só o que ainda não foi criado na IBKR).

### Limitada já × vigiada

A IBKR só aceita instrução MARKET ou LIMIT (sem STOP). Então:

| Degrau                                              | Como sai                                                                         |
| --------------------------------------------------- | -------------------------------------------------------------------------------- |
| Venda **acima** do preço agora (realizar)           | limitada no gatilho, **já** para aprovação, fica no livro                        |
| Compra **abaixo** do preço agora (comprar na queda) | limitada no gatilho, **já** para aprovação                                       |
| Venda **abaixo** do preço agora (proteção/stop)     | **vigiada**: o app confere o preço a cada 15 s e, quando bate, manda a pré-ordem |
| Compra **acima** do preço agora (rompimento)        | **vigiada**, idem                                                                |

A vigia roda no app aberto (qualquer aba, qualquer aparelho logado); com o app fechado a vigiada espera. Ao bater:
notificação 🪜 + pré-ordem na fila + rotina disparada. **Com o app fechado** (07/12/2026, pedido do usuário): a Edge Function `push` (pg_cron a cada
minuto) confere as vigiadas no pré/pregão/pós de NY (4h–20h, dias úteis) com `api/quotes` empacotado, passa as que
bateram a `queued` (só se ainda `armed`, sem brigar com o app) e manda o push 🪜. Teste manual: `push?ibkr&dry`.
Fora desse horário nada dispara (preço velho).

## Fila `pendulo_ibkr_orders` (`supabase/ibkr-orders.sql`, aplicado em 07/12/2026)

RLS por usuário. O app só **insere** (`queued` ou `armed`) e só **muda** `armed → queued` ou `→ cancelled` (gatilho
`pendulo_ibkr_orders_guard`). `sending/sent/error`, `conid`, `instruction_id`, `url` e `error` só a rotina grava.

## Disparo

Edge Function `custody-fire` com `{ broker: "IBKR", job: "orders" }`: confere login, exige pré-ordem na fila e a
linha IBKR em `pendulo_custody`, trava de 45 s (`orders_fired_at`) e chama a rotina pelo endereço de API.
Segredos: `IBKR_ORDERS_ROUTINE_URL` e `IBKR_ORDERS_ROUTINE_TOKEN`; sem eles usa `IBKR_ROUTINE_URL/_TOKEN` (a mesma
rotina da leitura, que então precisa do roteiro abaixo para o texto "PRÉ-ORDENS"). Sem nenhum: "nuvem_off" e as
ordens ficam na fila (o botão "Mandar N da fila à IBKR" tenta de novo).

## Roteiro da rotina (claude.ai/code/routines; conectores: Interactive Brokers + Supabase)

```
Você processa a fila de pré-ordens do app Pêndulo. Projeto Supabase iufliktjawnfawerwvtg.
Se o texto recebido não começar com "PRÉ-ORDENS", siga o roteiro de leitura da carteira (docs/CUSTODIAS.md) e pare.

1. get_flow_type do conector da IBKR. Se não for REVIEW_AND_APPROVE, marque todas as linhas da etapa 2 como
   error "fluxo da IBKR não é de aprovação" e pare. NUNCA use submit_order nem qualquer ferramenta que crie ordem viva.
2. Reserve a fila (execute_sql):
   update public.pendulo_ibkr_orders set status='sending', updated_at=now()
   where id in (select id from public.pendulo_ibkr_orders where status='queued'
                order by created_at limit 25 for update skip locked)
   returning id, sym, side, qty, order_type, limit_price, tif;
3. Para cada linha:
   a. conid: search_contracts com o símbolo; use a ação/ETF dos EUA (STK, moeda USD) cujo símbolo é exatamente o da
      linha; guarde underlying_contract_id. Se não achar um único: error "contrato não encontrado".
   b. create_order_instruction com contract_id_ex = conid em texto, side, quantity = qty, order_type,
      limit_price (só se LIMIT), time_in_force = tif.
   c. Sucesso: update ... set status='sent', conid=..., instruction_id=..., url=<link devolvido>, sent_at=now()
      where id=...; falha: status='error', error=<motivo curto, sem dados da conta>.
4. Confira com get_order_instructions que as instruções existem. Responda com um resumo (quantas criadas/erros).
Nunca grave número de conta nem nome do titular.
```

## Testado / não testado

- Testado: contas da escada (11 testes), tela no navegador (local e produção) com preço ao vivo e escada simulada,
  regras do banco (transições proibidas recusadas).
- **Ponta a ponta em 07/12/2026** (autorizado pelo usuário): pré-ordem de teste na fila (compra de 1 SPY limitada a
  US$ 1, só hoje) → reserva `sending` → `get_flow_type` = REVIEW_AND_APPROVE → `search_contracts` (SPY = 756733,
  ARCA) → `create_order_instruction` devolveu id e link → fila `sent` com id/link → `get_order_instructions` confirmou.
- O que o teste mostrou: o link devolvido é a **lista de instruções** da conta na IBKR (não uma por instrução); a
  instrução vence sozinha em **7 dias** se não for aprovada.
- Processador agendado (07/12/2026): a tarefa criada por agente roda em sessão nova e SEM conectores ("sem
  conector", testado 2x). Solução: tarefa "Pêndulo: pré-ordens IBKR (fila, nesta sessão)" (`trig_01TqyVeW7BeSXaEHQ1VkXvhC`,
  de hora em hora 4h–20h NY, dias úteis) que dispara dentro da sessão do Claude que tem os conectores IBKR + Supabase
  (`session_013H4G8wE88BBjSPQTdRg7Lj`); a antiga (`trig_01Y92yQYAL8NAGffWvUw22RU`) ficou pausada. Conferido na
  sessão: fila lida, `get_flow_type` = REVIEW_AND_APPROVE, `get_order_instructions` vazio. Se a sessão for arquivada,
  recriar a tarefa numa sessão com os dois conectores.
- **Ponta a ponta com o app fechado em 07/12/2026** (autorizado pelo usuário): degrau vigiado de teste (compra de
  1 SPY limitada a US$ 1, só hoje, gatilho já batido) → vigia da função `push` às 12:50 UTC passou a `queued` e
  mandou o push 🪜 (2 aparelhos) → fila processada na sessão com os conectores → instrução 101 criada e conferida →
  usuário confirmou o push e a pré-ordem no app da IBKR → instrução apagada, nenhuma ordem na conta, linha cancelada.
- Botão "Enviar em lote" (07/12/2026, sem criar pré-ordem): lote de 3 degraus gerado pelo código da tela
  (`planLadder` + `queueRow`: venda +10% limitada, venda −20% do médio vigiada, compra a US$ 500 limitada) gravado
  como o usuário logado (papel `authenticated`, RLS e gatilho valendo) numa transação desfeita: 3 linhas aceitas, 2
  "queued" + 1 "armed", todas do próprio usuário; nada ficou gravado. Daí em diante é o caminho já testado de ponta a
  ponta. Falta só o clique na tela com uma pré-ordem real (o usuário vai fazer depois).
- Opcional: token de API + segredos `IBKR_ORDERS_ROUTINE_URL/_TOKEN` para envio na hora pelo botão (sem eles o botão
  responde "nuvem_off" e a fila espera a próxima rodada).
