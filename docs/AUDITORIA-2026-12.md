# Auditoria de 01/12/2026: código em desuso, desempenho e robôs

Pedido do usuário: achar o que está em desuso, o que pode rodar melhor e reorganizar os robôs. Base antes de mexer:
lint ok, 1.440 testes ok, `format:check` falhando em 2 docs gravadas por robô.

## O que mudou

| Frente                                | Antes                               | Depois                                  | Como foi medido                               |
| ------------------------------------- | ----------------------------------- | --------------------------------------- | --------------------------------------------- |
| Pacote do app (`dist/app-*.js`)       | 1.131.556 bytes                     | 1.021.132 bytes (−9,8%)                 | `node scripts/build.mjs --dry` antes e depois |
| CSS (`dist/styles-*.css`)             | ~180 KB minificado                  | 167.871 bytes                           | idem; 172 regras sem dono removidas           |
| Ida à nuvem a cada sincronia          | `syncLs` (tela sem desenho)         | nenhuma                                 | `assets/cloud-sync.js`                        |
| Cadeia do fechamento                  | 5 workflows por espaçamento de cron | 1 workflow em ordem (`fechamento.yml`)  | atrasos reais abaixo                          |
| Deploys da Vercel por pregão (cadeia) | 5 commits = até 5 deploys           | 1 commit                                | `fechamento.yml`                              |
| Push dos robôs                        | sem nova tentativa                  | 4 tentativas com espera                 | todos os workflows                            |
| Upload por deploy                     | repositório inteiro                 | sem `docs/` e `tests/` (~22 MB a menos) | `.vercelignore`                               |

### Código em desuso removido

- **Motor antigo do Long & Short fora do pacote**: a aba `longshort` cai em `pairdesk` desde 30/11 (`TAB_ALIAS`), mas
  `ls-view.js` e mais 11 módulos `ls-*` seguiam no pacote, com dois ouvintes de clique globais e um `syncLs` na nuvem a
  cada sincronia. Saíram de `views.js`, `events.js` e `cloud-sync.js`; os arquivos e os testes ficam no repositório
  (pedido de 30/11). `ls-etfs` e `ls-clock` seguem em uso pelas Duplas L/S e pelo risco de reversão.
- **Gráfico pro** (`pro-chart.js`, `ta-chart.js`, `chart-compare.js`, vendor Lightweight Charts, dependência
  `lightweight-charts`): a aba Quando entrar foi removida em 21/11; a opção "Gráfico do ativo" nas Configurações não
  fazia mais nada e saiu.
- **Glossários órfãos** `ta-glossary.js` e `fa-glossary.js` (nenhum import).
- **Funções exportadas que nada chamava**: `viewAnalysis`, `viewDesk`, `viewSignals`, `regimeBannerHtml`,
  `ensureOhlc`, `refreshWatch`, `requestBtg`, `btgRequest` e os ajudantes que só elas usavam (~330 linhas).
- **CSS**: 172 regras de classes que não aparecem em nenhum JS/HTML (`ta-*`, `mesa-*`, `cmp-*`, `rv-*`, `bal-*`,
  `pro-chart`…). Prefixos montados em tempo de execução (`ntag-`, `st-`, `cf-`, `lv-`, `hide-`, `g${nota}`,
  `t${tom}`) não foram tocados.
- **Dados de estudos encerrados** (scripts já removidos em 21/11; conclusões seguem nos docs): `triggers-study.json`,
  `combo-study.json`, `spy-guard-study.json`, `model-retro-universo.json`.

## Robôs

O repositório é público: minutos do Actions não têm cota. O problema medido foi o **atraso dos agendamentos**:

| Workflow         | Agendado (UTC) | Rodou de fato                                                      |
| ---------------- | -------------- | ------------------------------------------------------------------ |
| Atualizar preços | 21:20          | 03:41, 03:21 e 10:00 do dia seguinte (pregão de 30/11 só em 01/12) |
| Treinar modelo   | 22:50          | 04:35, 04:18, 11:15                                                |
| Varredura        | 23:10          | 04:57, 04:42; a de 30/11 não tinha rodado até 11:18 de 01/12       |

A ordem preços → histórico → quant → treino → varredura só funcionava porque todos atrasavam juntos.

**`fechamento.yml`** (substitui `update-prices`, `update-hist`, `update-quant`, `train-model` e `market-scan`):

- etapas em sequência num job; cada uma falha sozinha (`continue-on-error`) e não derruba as seguintes;
- preço reprovado no `verify-data` é descartado (`git checkout`) e nada inválido vai para o ar, como antes;
- três horários (21:20 e 22:47 UTC; 01:13 de reserva). O primeiro que roda faz o trabalho e grava
  `data/fechamento.json` com o pregão; os outros saem em segundos. A trava só é gravada depois das 16h de NY e com
  preços válidos, então uma execução manual de manhã não tranca o fechamento da noite;
- um commit e um deploy só; push com 4 tentativas.

Também: CI com limite de 15 min (antes, 6 h); push com nova tentativa nos outros 8 workflows; as 2 docs reescritas
pelo estudo retroativo semanal entraram no `.prettierignore` (quebravam o `format:check` toda semana).

## Segunda rodada (mesmo dia)

- **Erro falso na Verificação dos dados (produção)**: com o seletor em Off (pré/pós), o app troca `p`/`t` da
  cotação pelo pré (`offQuote` em `assets/offmarket.js`, regular guardado em `regP`/`regT`); a checagem "emenda com
  a base" usava esse `t` e comparava o `pc` (fechamento de 27/11) com o último pregão da base (30/11), acusando 2 erros
  (QQQ 1,09%, EEM 2,78%…). `seamRef` em `assets/checks.js` agora usa o dia do pregão regular (`regT`). A 1ª tentativa
  (heurística pelo `ms: PRE`) não resolveu em produção; a causa foi achada lendo o canal e a base dentro da página.
  Teste `tests/checks-premarket-seam.test.js` falha no código antigo e passa no novo; dado errado segue acusado.
- **Pré/pós implausível em ETF** (achado na Verificação em produção): o UAE (ETF dos Emirados) recebeu às 4h de NY
  um negócio isolado a 18,50 com fechamento 22,64 (−18%), e o modo Off mostrava −16,6% nas telas.
  `extendedHours` em `api/quotes.js` descarta pré/pós > 10% do fechamento em ETF sem alavancagem (ações e
  alavancados seguem livres). Também: oferta de compra/venda velha (QQQ 717 com preço 658) é descartada em
  `bidAsk` quando o meio fica a mais de 3% de todos os preços.
- **Ajudantes numéricos**: `assets/num-util.js` reúne `fin`, `mean`, `sgn`, `toNum`, `meanOrNull` e `clamp`,
  cada regra com um nome; 32 cópias espalhadas viraram imports (as variantes com regra diferente entre si ganharam
  nome próprio, então nenhum número muda). Ficam locais só as de regra única em um arquivo (limites ±2,5 em
  `br.js`, 0–100 em `etf-fund.js`, ±100 em `port-bias.js`, média vazia = 0 em `leaders.js`, média ponderada em
  `quant.js`) e os formatadores de texto chamados `sgn` que já embutem o número.
- **Diários com janela de 2 anos** (a mesma da base `data/hist`; gatilho mais velho já não tem barras para liquidar):
  `model-journal`, `speed-journal` e `pend-accuracy-journal`. Hoje não corta nada (o mais antigo é de 14/07/2026);
  teto aproximado de 4 MB, 3,5 MB e 3 MB.
- **Varredura**: `api/analyze.js` não pede barras ao Yahoo quando a base já tem o pregão de hoje e já passou das 16:15
  de NY (`baseIsFinal`). Na varredura do fechamento isso corta ~920 das ~1.840 chamadas (sobram os fundamentos, que
  continuam diários para não mudar as notas). Daqui a varredura inteira leva 54 s; no GitHub levava ~8 min porque o
  Yahoo limita os IPs do GitHub; o ganho real se mede na execução de hoje à noite.
- **`ohlc.json` não é baixado duas vezes**: sai do mesmo `yf.download` que gera `prices.json` e `flow.json` (custo
  zero). Juntar com `data/hist` mudaria números (`auto_adjust=True` × sem ajuste). Sem mudança.
- **Disparo pontual pelo Supabase**: função `pendulo_fechamento_dispatch()` + pg_cron `pendulo-fechamento`
  (21:20 UTC, dias úteis) chamam o `workflow_dispatch` do `fechamento.yml` (`supabase/fechamento-dispatch.sql`).
  Inerte até existir o segredo `github_dispatch_token` no Vault; só o banco executa a função (anon/authenticated sem
  permissão, conferido). Testado sem token: não faz nenhuma chamada.
- **Tela em produção**: Início, Long & Short, Visão geral e Verificação abertas no Chromium em
  https://etf-portfolio-ten.vercel.app, sem erro de JavaScript.

## Pendências que dependem do usuário

1. **Ativar o disparo pontual**: criar um token do GitHub (fine-grained, só `Public`, "Actions: Read and write") e
   guardar no Supabase › SQL Editor: `select vault.create_secret('<token>', 'github_dispatch_token');`.
2. **Repositório antigo `etf-portfolio`**: parado desde 27/11; o app vivo é este (`Public`). Arquivar se não for
   mais usado.

## Execução real do `fechamento.yml` (01/12/2026, 11:48–12:00 UTC, manual)

Execução 46640015184: as 21 etapas com sucesso em 11 min; validação aprovou os preços; um commit
(`chore(fechamento): pregão 2026-12-01`, 27 arquivos) e um deploy; trava NÃO gravada por ser antes das 16h de NY
(o fechamento da noite segue liberado). Diários sem duplicata nova (o par do XLF de 09/11 é anterior e tem decisões
diferentes). Tempos: preços 18 s, base 13 s, quant 9 s, treino 1 min 36 s, varredura 7 min (de manhã a base ainda
não é "fechada", então o atalho das barras não age; à noite age).

## Segunda execução real (12:07–12:19 UTC, manual, com o atalho das barras ativo)

Todas as etapas com sucesso; um commit. Varredura: 6 min 56 s (antes 7 min 02 s). O atalho tira os pedidos de
barras (medido localmente: 171 → 22 em 150 ativos, −34% de chamadas), mas no GitHub o tempo é dominado pelos ~920
pedidos de fundamentos, que o Yahoo atende devagar para os IPs do GitHub (daqui a varredura inteira leva 54 s).
A causa real apareceu no log desta execução (ver a seção seguinte). A etapa cabe com folga no limite de 25 min.

## Terceira execução real (12:23–12:27 UTC): causa dos 7 min achada e corrigida

No log da 2ª execução cada lote da varredura levava 0,7 s ou ~8,7 s, nada no meio: um tempo-limite estourando, não
lentidão do Yahoo. Os lotes lentos no GitHub (45) eram os que consultam o FRED (46, medidos aqui): o FRED trava até
o limite de 8 s quando chamado do GitHub, e a consulta de juros, igual para todos os ativos, era refeita a cada lote.
Correção em `api/analyze.js`: juros guardados 10 min (`memo`) e FRED com limite de 3 s; chamadas ao FRED 46 → 1.

| Execução                      | Varredura  | Fechamento inteiro |
| ----------------------------- | ---------- | ------------------ |
| 1ª (11:48)                    | 7 min 02 s | 11 min 18 s        |
| 2ª (12:07, atalho das barras) | 6 min 56 s | 11 min 30 s        |
| 3ª (12:23, juros guardados)   | **48 s**   | **3 min 41 s**     |

## Noite de 01/12: o GitHub segurou todos os agendamentos

- 22:41 UTC: nenhuma execução agendada do `fechamento.yml` tinha disparado (21:20 e 22:47). Disparado à mão depois do
  fechamento de NY: 5 min 14 s, preços validados até 01/12, trava `data/fechamento.json` gravada (day 2026-12-01),
  commit `2fe6068` e deploy READY às 22:47 UTC.
- 02:31 UTC de 02/12: ainda nenhuma execução agendada do `fechamento.yml` (nem a reserva das 01:13), e nenhum outro
  robô agendado do repositório rodou desde 12:20 UTC de 01/12 (macro 14:17 e 21:17, balanços 22:25, CI 23:55).
  Atraso do GitHub no repositório todo, não do workflow. Macro e balanços disparados à mão.
- Conclusão: o agendamento do GitHub não é confiável para dado de fechamento. O disparo pelo Supabase
  (`supabase/fechamento-dispatch.sql`, pg_cron em ponto) é a correção; depende do token do GitHub no Vault.

## Disparo garantido sem token (02/12/2026)

Tarefa agendada do Claude `Pêndulo: disparo do fechamento` (dias úteis, 21:22 UTC, sessão nova a cada disparo): lê
`data/fechamento.json`; se o pregão de NY ainda não foi fechado e não há execução em curso, dispara o
`fechamento.yml` pelo `gh` (como foi feito à mão cinco vezes em 01/12) e confere a trava. Não altera arquivos.
O agendamento do Claude dispara no horário (as conferências de 22:40 e 02:30 chegaram no minuto certo). Os crons
do GitHub e o disparo pelo Supabase seguem como reserva; a trava evita trabalho em dobro.

## O que falta ver

- A execução agendada das 21:20 UTC (primeira pelo horário): conferência agendada para 22:40 UTC.
- Alertas restantes na Verificação, investigados com a resposta real das fontes:
  - **Yahoo × Nasdaq no pré (SPY 732,92 × 731,66)**: defeito nosso. Fora do pregão a Nasdaq põe no `secondaryData`
    o último negócio das 16:00, não o fechamento oficial do leilão; o pré dela (736,545, +3,625) varia contra o
    oficial 732,92. `parseNasdaq` em `api/verify.js` agora usa pré − variação. Corrigido, com teste.
  - **HE=F (futuro de suínos)**: defeito nosso. A CME vira o dia às 18h de NY e o Yahoo já troca o fechamento
    anterior nessa hora; a checagem usava a hora do último negócio. `seamRef` usa o dia de negociação nos futuros.
  - **AUDJPY=X**: dado da fonte. O fechamento anterior do Yahoo (105,51) é o de 25/11 na base, não o de 30/11; o
    alerta está certo em apontar. Não mudei a variação na tela, que por regra do projeto é sempre `p / pc` da
    cotação (`docs/COERENCIA.md`).
