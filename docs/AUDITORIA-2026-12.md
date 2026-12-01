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

## Recomendações não aplicadas (decisão do usuário ou risco maior que o ganho)

1. **Disparo pontual pelo Supabase**: o pg_cron pode chamar `workflow_dispatch` do `fechamento.yml` às 21:20 UTC em
   ponto. Precisa de um token do GitHub guardado no Vault do Supabase (só o usuário pode criar).
2. **Diários sem teto**: `model-journal.json` (~725 KB, cresce ~28 KB/pregão) e `pend-accuracy-journal.json`
   (~362 KB) crescem sem limite; `speed-journal.json` tem teto de 60.000 linhas (~13 MB). Cortar muda o que os estudos
   enxergam: decidir janela (ex.: 2 anos) antes de mexer.
3. **`ohlc.json` a partir de `data/hist`**: `update_prices.py` baixa de novo 2 anos que `update-hist` já tem. Ganho
   de ~1 min por pregão; mexe na base que alimenta várias telas, fica para quando houver motivo.
4. **Varredura de ~8 min**: buscar fundamentos 1x por semana dentro de `market-scan.mjs` encurtaria a etapa.
5. **Ajudantes repetidos** (`fin` em 21 arquivos, `sgn` em 14, `usd` em 12, `mean` em 15): unificar em
   `assets/format.js` toca dezenas de telas; fazer aos poucos. Conferido: nenhum `usd` perde o sinal por engano (o de
   `home-view.js` usa valor absoluto de propósito e o `sUsd` põe o sinal).
6. **Repositório antigo `etf-portfolio`**: parado desde 27/11; o app vivo é este (`Public`). Arquivar no GitHub se
   não for mais usado.

## O que não foi testado

- O `fechamento.yml` só roda de verdade no próximo fechamento (21:20 UTC de 01/12/2026); a sintaxe e a lógica da
  trava foram conferidas localmente.
- Telas no navegador não foram abertas uma a uma; a remoção de CSS só tirou classes que não aparecem em nenhum
  JS/HTML.
