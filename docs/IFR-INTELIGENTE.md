# IFR inteligente (RSI Intelligence Engine)

Criado em 10/12/2026 a pedido do usuário; **v2 no mesmo dia** (2º pedido: camada preço + IFR, failure swings, ATR/VWAP/gap, multitempo, 40 cenários, máquina de estados, 18 avisos, cartões no celular). Modo sombra/observacional: **não bloqueia nada e não gera ordem**. Pesos e limites abaixo foram REGISTRADOS antes do estudo; não ajustar pelo resultado (validação em `docs/ESTUDO-IFR-INTELIGENTE.md`).

## Objetivo

Ler o IFR (RSI de Wilder) em vários tempos gráficos (1, 5, 15 e 60 min) e transformá-lo em leitura de qualidade do movimento: momento, regime, exaustão, risco de correção, divergências e um composto. Responde "o movimento é saudável ou está esgotando?", sem dizer "compre" ou "venda".

## Arquitetura

| Arquivo                    | Papel                                                                          |
| -------------------------- | ------------------------------------------------------------------------------ |
| `assets/rsi-calc.js`       | IFR por tempo gráfico (`rsiFrame`), reamostragem 15/60 min, qualidade de dados |
| `assets/rsi-divergence.js` | pivôs confirmados e divergências preço × IFR                                   |
| `assets/rsi-context.js`    | preço: ATR de Wilder, volatilidade, direção em ATR, VWAP, gap de abertura      |
| `assets/rsi-price.js`      | matriz causa da variação do IFR (preço × IFR), normalização                    |
| `assets/rsi-failure.js`    | failure swings de Wilder                                                       |
| `assets/rsi-mtf.js`        | leitura multitempo com texto                                                   |
| `assets/rsi-scores.js`     | scores, `rsiRead` (leitura completa) e `rsiFilter`                             |
| `assets/rsi-scenarios.js`  | tabela declarativa dos 40 cenários                                             |
| `assets/rsi-state.js`      | máquina de estados por ativo                                                   |
| `assets/rsi-alerts.js`     | texto gerado dos dados e os 18 avisos por transição de estado                  |
| `assets/rsi-view.js`       | tela na Carteira › Alocação, seção "IFR inteligente" (cartões)                 |
| `api/intraday?win=rsi`     | 5 pregões de barras de 5 min só do pregão regular, com `o`/`h`/`l`/`v`         |
| `api/intraday?win=m1`      | barras de 1 min (com pré/pós), usadas só como complemento                      |
| `api/intraday?win=rsix`    | idem com pré/pós e marca de sessão `s` (usada desde 10/12/2026, ver abaixo)    |

**Pré e pós (10/12/2026, pedido do usuário).** No pregão o motor usa só o regular (como antes). No pré, no pós e na madrugada usa o regular + a cauda estendida depois do último pregão (pós de ontem + pré de hoje, ou o pós de hoje), para o IFR acompanhar o preço que andou depois do fechamento; barras de 15/60 min do pós começam às 16h e as do pré são alinhadas para trás a partir das 9h30, sem juntar sessões. A tabela marca o preço com "pré"/"pós" e os avisos também saem no pré e no pós. Volume do pré/pós é baixo: a leitura é mais ruidosa que a do pregão.

Todos os `rsi-*.js` menos `rsi-view.js` são puros (sem DOM), com testes em `tests/rsi-engine.test.js` e `tests/rsi-intel.test.js`. O cálculo do IFR é o mesmo `rsi()` do gráfico (`assets/chart-ta.js`, média suavizada de Wilder). O painel do IFR 14 da janela do ativo continua à parte: fica abaixo do preço, com o mesmo eixo de tempo, linhas em 30, 50 e 70 e sombreado leve acima de 70 e abaixo de 30 (`paintRsi` + `rsiZones` em `assets/asset-pop.js`).

## Tempos gráficos (`RSI_CFG`)

| Tempo          | Período | Origem                                            |
| -------------- | ------- | ------------------------------------------------- |
| 1 min (`m1`)   | 9       | barras `win=m1`                                   |
| 5 min (`m5`)   | 14      | barras `win=rsi`                                  |
| 15 min (`m15`) | 14      | montado das de 5 min, alinhado à abertura 9h30 NY |
| 60 min (`m60`) | 14      | idem                                              |

Cada tempo exige `n + 1 + extra` barras FECHADAS (`extra` = 6, para a inclinação de 5 barras). A barra ainda aberta só alimenta o valor "ao vivo" exibido (`live`); scores, divergências e avisos usam só barras fechadas. Dados velhos: no pregão, última barra com mais de 3 barras do tempo gráfico (`staleBars` = 3) = `stale`, que não vale como confirmação.

## Scores

Todos em `RSI_W` (`rsi-scores.js`). `clip(x)` limita a −1..+1.

### Momento (−100..+100), sobre o IFR 5 min

Pesos `mom` (v2): level 0,35; slope 0,30; accel 0,10; cross 0,10; coh 0,10; persist 0,05; m1 0,05. Soma renormalizada pelos termos presentes (coh só com 15/60 min utilizáveis; m1 só com o 1 min utilizável). Precisa de ≥ 8 valores.

- level = clip((IFR − 50) / 30)
- slope = clip(0,4·(Δ1/6) + 0,3·(Δ3/12) + 0,2·(Δ5/16) + 0,1·(Δ10/24)), Δk = variação do IFR em k barras; `incl` = inclinação por mínimos quadrados das 5 últimas barras (só exibida)
- accel = clip((Δ1 − média das 3 Δ1 anteriores) / 6)
- cross = ±1 ao cruzar 50 nas últimas 3 barras; ±0,5 ao cruzar 70 ou 30 (para cima soma, para baixo subtrai)
- persist = (barras ≥ 70 − barras ≤ 30 nas últimas 10) / 10
- coh = média de sinal(Δ2 do 15 min) e sinal(IFR 60 min − 50) na direção do 5 min
- m1 = clip((IFR 1 min − 50) / 30)

Rótulo: ≥ 70 comprador muito forte; ≥ 30 comprador; > −30 neutro; > −70 vendedor; senão vendedor muito forte. Momento ≠ sustentabilidade.

### Regime (−100..+100), 5/15/60 min

Pesos `regime`: m5 0,25; m15 0,35; m60 0,40; look = 20 barras; sdLook = 60. **Faixas adaptativas** (`tfRegimeInfo`): sd = desvio do IFR do próprio ativo nas últimas 60 barras, limitado a 6–20; suporte = 50 − sd (≈ 40), resistência = 50 + sd (≈ 60), extremos ≈ 50 ± 2·sd. Faixa de alta: mínimo ≥ suporte − 2 e média > 50 + 0,2·sd (+0,2); de baixa: máximo ≤ resistência + 2 e média < 50 − 0,2·sd (−0,2); lateral: |média − 50| < 0,3·sd e ≥ 3 cruzamentos de 50; senão transição. **Range shift**: janela anterior em faixa de baixa (máx ≤ resistência + 2, média < 50) e a atual passa de 50 + 1,5·sd com os 8 últimos ≥ 50 − 0,5·sd = `bull` (+0,1); espelhado = `bear`. Nota por tempo = clip(0,5·clip((média − 50)/(2·sd)) + 0,3·(fração acima de 50 − 0,5)·2 + faixa + shift). Média ponderada renormalizada; sinais opostos multiplicam por (1 − min(0,6; dispersão)) e `conflict` = true.

Rótulo: ≥ 60 compradora forte; ≥ 25 compradora; > −25 neutra/lateral; > −60 vendedora; senão vendedora forte. Fases descritivas (`regimePhase`): recuperação, retomada vendedora, correção curta, repique, transição, deterioração (só com o PREÇO contra; IFR caindo com preço lateral vira "normalização do momento").

Lado dominante (`sideOf`): sinal do regime se |regime| ≥ 25; senão pelo IFR 5 min (≥ 50 = alta).

### Exaustão (0..100) do lado dominante

Soma limitada a 100 (`exh`): extreme 25; slopeLoss 15; decel 10; div 20; fs 15; noRenew 10; leftExtreme 10; tfLoss 10. Na baixa o IFR é espelhado (100 − IFR). Filtros da camada preço + IFR (v2):

- extreme: min(25; max(0; (IFR − 70)/10)·18 + (IFR ≥ 80 ? 7 : 0)); **metade** se o preço ainda acelera a favor (estendido e saudável)
- slopeLoss (15): preço sobe nas 3 últimas barras e o IFR não, IFR > 60 — só com o preço avançando (pr.px = lado)
- decel (10 × min(1; (Δ1 anterior − Δ1)/5), ou 10 com perda de aceleração do preço no extremo): só com o preço avançando
- div (20 × força): divergência confirmada contra o lado
- fs (15 × força): failure swing confirmado contra o lado
- noRenew (10): preço renova o máximo das 12 barras e o IFR não, IFR > 60
- leftExtreme (10): saiu de ≥ 70 nas 6 barras anteriores **com o preço voltando**; saída com preço lateral = normalização, não soma
- tfLoss (10): IFR 15 min enfraquecendo, IFR > 60 — não conta com preço lateral

`category`: sobrecompra (sobrevenda) sem exaustão / com normalização / com desaceleração / com divergência; "exaustão com múltiplas confirmações" com ≥ 3 confirmações (div, fs, decel, slopeLoss, noRenew, tfLoss) e nota ≥ 50. Rótulo da nota: ≥ 85 extrema; ≥ 70 elevada; ≥ 50 em desenvolvimento; ≥ 25 sinais iniciais. `exhScenario` lista desfechos possíveis (continuidade, consolidação, correção, reversão), sem probabilidade. Exaustão não é reversão.

### Risco de correção (0..100)

Pesos `corr`: exh 0,45 (× exaustão); ext 15; vwap 15; decay 10; div15 10; struct 5; volx 10.

- ext: IFR 5 min ≥ 70 e (15 min ausente ou ≥ 65); 15 se o 15 min ≥ 70, senão 9
- vwap: distância à VWAP do dia em **ATR de Wilder** (14 barras de 5 min), z·lado > 2: 15 × min(1; (z − 2)/3)
- decay: IFR esteve ≥ 65 e caiu > 5 pontos em 3 barras — **só com o preço caindo** (com preço lateral é normalização)
- div15: divergência contra o lado no 15 min; struct: IFR 15 min do outro lado de 50
- volx: volta contra o lado com expansão de volatilidade (ATR ≥ 1,3× a mediana de 60 barras)

Estágio (`key`): **A** extensão sem deterioração; **B** extensão com normalização; **C** com desaceleração; **D** com divergência/failure swing; **E** correção curta em andamento (5 min contra, maior a favor); **F** correção com possível retomada (5 min virando a favor, ≥ 40, preço sem cair); **G** correção com risco de reversão estrutural (15 min contra e 60 min contra, preço do lado errado da VWAP ou divergência/failure swing; ou maior já contra). Rótulo: ≥ 85 extremo; ≥ 70 elevado; ≥ 50 moderado/elevado; ≥ 25 atenção; senão baixo. Não é probabilidade.

### Composto (−100..+100), direção e qualidade (não é sinal de compra/venda)

Pesos `comp`: regime 0,45; mom 0,35; exhPen 0,5; divPen 15; fsPen 10; dispPen 0,3.
base = (0,45·regime + 0,35·momento) / soma dos pesos presentes; se a exaustão é do mesmo lado: × (1 − 0,5·exaustão/100); divergência contra: − lado·15·força e failure swing contra: − lado·10·força, **só se ainda não entraram na exaustão** (sem dupla contagem); tempos discordando: × (1 − 0,3). Complementa (não substitui) o Risco de Reversão (`reversal-risk.js`) e o `rsiFilter`.

## Divergências (`DIV_CFG`)

`left` 3, `right` 2 (pivô só existe com 2 barras fechadas depois, nunca usa barra futura), `minGap` 5, `maxGap` 40 barras, `minRsi` 3 pontos, `minPx` 0,05%, `maxAge` 24 barras após a confirmação.

Com ATR (v2): a diferença de preço entre os pivôs precisa ser ≥ 0,25 ATR (`minAtr`), senão é insignificante para a volatilidade do ativo. `formingDivergence` mostra a divergência **em formação** (extremo das 2 últimas barras ainda sem pivô confirmado): só exibição, nunca entra em score nem aviso.

Regular baixista (`bear`): preço faz topo mais alto, IFR topo mais baixo. Regular altista (`bull`): fundo de preço mais baixo, IFR fundo mais alto. Ocultas (`hbear`, `hbull`): o inverso, continuação. Invalida: baixista se o IFR depois passa do IFR do 1º topo; altista se cai abaixo do 1º fundo (ocultas: do 2º pivô). Força 0–1 = 0,45·min(1; |ΔIFR|/12) + 0,25·min(1; |Δpreço|/1%) + 0,20·zona (1 se o IFR do 1º pivô ≥ 60 na baixista / ≤ 40 na altista, senão 0,5; ocultas 1) + 0,10·distância (1 se ≤ 25 barras, senão 0,7). Classe: ≥ 0,70 forte; ≥ 0,45 moderada; senão fraca. A melhor (`bestDivergence`) ganha +0,15 de força se o outro tempo (5 × 15 min) tem o mesmo tipo (`multiTf`).

## Classificação do filtro LONG/SHORT (`rsiFilter(read, dir)`)

`dir` = +1 (long) ou −1 (short). Sem leitura ou dados desatualizados: "sem leitura". Pontos: regime a favor (≥ 25 no sentido) +1, contra (≤ −25) −2; momento a favor (≥ 30) +1, contra −1; exaustão do mesmo lado ≥ 50: −2; divergência contra: −1; risco de correção ≥ 70 (mesmo lado): −1; retomada após correção no lado dominante: +1. Resultado: ≥ 2 favorável; ≤ −1 desfavorável; senão neutro, com a lista de motivos. É camada de **modo sombra**: as regras não têm validação estatística aprovada, não bloqueiam e não geram ordem.

## Camada preço + IFR (`rsi-price.js`, `PR_CFG`)

O IFR é derivado do preço: não se somam sinais correlacionados; a informação está na relação temporal. Janela k = 3 barras fechadas de 5 min. Preço: sobe/cai se |Δ| ≥ 0,35·ATR·√k, senão lateral (`rsi-context.js`). IFR: sobe/cai se |ΔIFR| ≥ 3 pontos; com preço lateral, qualquer deriva ≥ 1 ponto rumo a 50 já conta (`normMin`).

| Preço   | IFR     | Código    | Leitura                                                                           |
| ------- | ------- | --------- | --------------------------------------------------------------------------------- |
| ↑       | ↑       | confirmUp | alta confirmada                                                                   |
| ↓       | ↓       | confirmDn | queda confirmada / deterioração                                                   |
| ↑       | ↓       | bearDiv   | possível divergência baixista (sem pivô ainda)                                    |
| ↓       | ↑       | bullDiv   | possível divergência altista                                                      |
| lateral | ↓       | normDn    | **NORMALIZAÇÃO** (suavização de Wilder): não é pressão vendedora, não eleva risco |
| lateral | ↑       | normUp    | recuperação/normalização do IFR                                                   |
| lateral | lateral | consol    | consolidação; risco de sinal falso                                                |
| ↑       | estável | effLoss   | perda de eficiência                                                               |
| ↓       | estável | stab      | estabilização                                                                     |

Extremos: IFR ≥ 70 (≤ 30) com o preço ainda andando para o lado e sem perder aceleração = `healthy` (estendido, saudável; não antecipar correção); deslocamento das 3 últimas barras < 50% das 3 anteriores = `exhWarn` (atenção para exaustão). Saiu de sobrecompra sem queda = normalização; saiu de sobrevenda sem recuperação ≠ reversão altista. `prVsSide` traduz para o lado dominante (favor, contra, normalização, divergência, estabilização, perda de eficiência, consolidação).

## Contexto de preço (`rsi-context.js`, `CTX_CFG`)

- ATR de Wilder 14 (TR com o fechamento anterior). Volatilidade: ATR / mediana das 60 barras anteriores ≥ 1,3 = expansão, ≤ 0,75 = contração. Sem ATR (poucas barras): `ctx` nulo e a leitura diz "sem contexto de preço" (as regras que dependem dele não disparam).
- VWAP do pregão (preço típico × volume), distância em ATR, `reclaimed`/`lost` (cruzou nas últimas 3 barras), `far` ≥ 2,5 ATR. Os 6 casos VWAP × IFR são os cenários 19–24: contexto, nunca gatilho obrigatório.
- Gap: abertura da 1ª barra (`o`) contra o fechamento anterior, ≥ 0,3% e ≥ 2 ATR; vale nos primeiros 90 min. Desfecho: continuidade (além da abertura e IFR a favor), perda de momento (voltou da abertura sem fechar o gap), reversão/recuperação (fechou o gap). Sem `o` = "sem abertura nas barras" (nada estimado). IFR extremo logo após gap não é exaustão automática.
- Retração desde a máxima e extensão desde a mínima do dia, em ATR.

## Failure swings (`rsi-failure.js`, `FS_CFG`)

Alta: IFR < 30 (A) → sobe e faz topo intermediário B (pivô confirmado, 2 barras) → recua até C (pivô) SEM voltar abaixo de 30 → **confirma** quando o IFR passa de B. Invalida se voltar abaixo de 30 antes. Baixa: espelhado em 70. Tudo em 40 barras; confirmado vale 12 barras; em formação expira 12 barras depois de C. Força = 0,35·profundidade de A além do limite (÷10) + 0,30·folga de C (÷10) + 0,20·rompimento (÷5) + 0,15 (15 min) ou 0,05 (5 min). Só o IFR (distinto de divergência, que compara preço e IFR).

## Multitempo (`rsi-mtf.js`, `MTF_CFG`)

Só tempos utilizáveis. Contexto = 60 min (sem ele, 15 min). Todos ≥ 65 = alinhado comprador (≤ 35 vendedor); maior ≥ 55 e 5 min ≤ 45 = correção curta em alta maior (com 15 min < 50 e 5 min ≤ 35: pressão curta, tendência superior preservada); maior ≤ 45 e 5 min ≥ 55 = repique em baixa maior (15 min > 50: repique ganhando o 15 min); amplitude ≥ 20 com lados opostos = conflito; senão comprador/vendedor moderado ou neutro. O texto traz os valores e diz o que está indisponível. Ex.: "5m 38 / 15m 58 / 60m 67: correção curta dentro de tendência maior de alta".

## 40 cenários (`rsi-scenarios.js`)

Tabela declarativa (`SCENARIOS`): `when` (condição quantitativa), `tfs`, `cls` (risco, atenção, normalização, retomada, confirmação, contexto), `text` gerado dos números, `conf` (o que confirma), `inval` (o que invalida), `impact` (efeito declarado em exaustão e correção, aplicado pelos analisadores, nunca somado de novo) e `alert` (aviso que pode alimentar). 1–9 matriz preço × IFR; 10–13 extremos (saudável, perda de aceleração, saída de sobrecompra/sobrevenda); 14–17 IFR > 70 acelerando/desacelerando e < 30 com pressão crescendo/perdendo força; 18 oscilação em torno de 50; 19–24 VWAP × IFR; 25–26 extensão com expansão/contração de volatilidade; 27 correção curta em alta superior; 28 repique em baixa superior; 29–32 gaps; 33–34 momento sem progresso de preço (±); 35 consolidação virando expansão; 36 tendência virando lateral; 37 troca de faixa sem confirmação estrutural; 38 retomada após correção; 39 tempos alinhados; 40 conflito entre tempos. Dado ausente = regra não avaliada.

## Máquina de estados (`rsi-state.js`, `SM_CFG`)

Estados: NORMAL, ATENÇÃO (exaustão ≥ 25, risco ≥ 50 ou conflito), DETERIORAÇÃO (preço E IFR contra o lado, IFR do lado < 60), EXAUSTÃO (≥ 70), CORREÇÃO (estágio E/G), POSSÍVEL REVERSÃO (estágio G + divergência/failure swing contra ou 60 min do outro lado de 50), NORMALIZAÇÃO, RECUPERAÇÃO DE MOMENTUM (estágio F depois de estado ruim) e RETOMADA DE TENDÊNCIA (depois de estado ruim: 5 e 15 min de volta ao lado, preço avançando). Prioridade nessa ordem: reversão > correção > exaustão > recuperação/retomada > normalização > deterioração > atenção > normal.

- Confirmação: o candidato precisa se repetir em `confirmBars` = 2 barras FECHADAS seguidas de 5 min (entrada e saída); a mesma barra nunca conta duas vezes; candidato que some antes de confirmar = invalidado (estado não muda).
- Memória: RECUPERAÇÃO/RETOMADA só valem até `memoryBars` = 36 barras (3 h) depois do último estado ruim; troca do lado dominante zera a memória.
- Cooldown/reativação: avisos dos estados com cooldown de 30 min por ativo+evento (`rsi-alerts.js`); sair de estado ruim gera registro de encerramento (sem notificação).
- Persistido por ativo em `localStorage` `pendulo.rsiState` (`_sm`), só no aparelho (não é edição do usuário: fica fora da nuvem para não gravar a cada cotação). Na tela, sem estado gravado para a barra atual, aparece o candidato marcado "provisório". O rótulo diz o lado ("Possível reversão (movimento vendedor)").

## Avisos (`rsiTransitions`, `RSI_ALERTS`, `RSI_ALERT_CFG`)

18 tipos: entrada em sobrecompra (`ob`) e sobrevenda (`os`), extensão extrema (`ext`: IFR ≥ 80/≤ 20 e/ou ≥ 2,5 ATR da VWAP com IFR extremo; nível 2 = os dois), perda de aceleração (`accelLoss`), normalização (`norm`), deterioração (`deter`), divergência baixista/altista/oculta (`divBear`/`divBull`/`divHidden`, nível = força), failure swing (`fs`), exaustão alta (`exh` ≥ 70/85), risco de correção crescente (`corr` ≥ 50/70/85), correção em andamento (`correcting`), possível reversão (`reversal`), recuperação (`recovery`), retomada (`resume`), mudança de regime (`regime`, ±25) e conflito entre tempos (`conflict`).

- Por nível: avisa quando o nível SOBE (regime: quando troca) e o cooldown de 30 min do ativo+evento passou; nível que volta a 0 reativa o evento. Pela máquina: avisa na entrada CONFIRMADA do estado, mesmo cooldown.
- Cada aviso: `key` (ativo|evento|nível|barra: deduplicação), horário, IFR 1/5/15/60 min, preço, tempo gráfico, justificativa gerada dos dados (`why`), intensidade e corpo. Ex.: "NVDA — NORMALIZAÇÃO DE MOMENTUM. IFR 5m recuou de 81 para 64, enquanto o preço permaneceu lateralizado (+0.1 ATR). Sem evidência relevante de pressão vendedora."
- Só com leitura fresca do pregão regular e barras fechadas; log local de até 300 (`pendulo.rsiLog`).
- **Só com o app aberto** (`trackRsi`, a cada 60 s): o motor precisa das barras de 5 min de cada ativo, e a Edge Function `push` não as busca; ligar ao push exigiria baixar barras de todos os ativos a cada minuto no Supabase (não feito).

## Qualidade de dados

`rsiFrame` devolve `ok`, `reason` ("poucas barras (x de y)", "desatualizado") e `stale`; `dataQuality` e `rsiRead.quality` mostram por tempo gráfico: ok / desatualizado / motivo / sem dados. Sem o 5 min utilizável, `rsiRead` devolve `{ ok: false }` e nenhuma nota é inventada. Tempos maiores ausentes são ignorados e os pesos renormalizados.

## Relação com o Risco de Reversão (Reversal Risk Score)

`assets/reversal-risk.js` (`reversalRisk`, reversão profunda, estudo reprovado em 30/11/2026) segue intacto e independente: não lê nenhum score do IFR e vice-versa. As duas leituras podem concordar ou divergir e são mostradas lado a lado; a exaustão e o risco de correção do IFR NÃO são o Reversal Risk Score. Observação: **não existe "Persistence Score" no repositório**; o mais próximo é `assets/strong-trend.js` (tendência forte de 1–2 h da Watchlist, reprovada), que também não é usado aqui.

## Limitações

- Pivôs das divergências usam o máximo/mínimo (`h`/`l`) das barras de 5 min (e dos 15 min montados), não ticks.
- A VWAP é só do pregão regular (sem pré/pós) e usa o preço típico (h+l+c)/3 das barras de 5 min.
- Não há CVD nem leitura de fluxo/livro de ordens.
- O 60 min tem só ~5 pregões de histórico (65 barras de 5 min ≈ 6 barras de 60 min por dia, ~30 em 5 dias): aquece no limite (precisa de 21 barras fechadas) e fica indisponível nos primeiros dias/horas; a nota se apoia então no 5 e 15 min.
- O 1 min é só complemento de 5% do momento; fora do pregão o lote de 1 min (últimas 330 barras, com pré/pós) quase não tem barras do regular e o 1 min aparece indisponível.
- O estudo usa 6 pregões de janela; o app usa 5. Sem dados de livro, CVD ou fluxo.
- Avisos só com o app aberto.
- Modo sombra: sem validação estatística aprovada; não gera ordem.

## Validação histórica

Ver `docs/ESTUDO-IFR-INTELIGENTE.md` (gerado por `scripts/rsi-study.mjs`, regras registradas antes dos números; custo pela tabela do BTG). Rodada v2 de 10/12/2026 (55 pregões, 20 ativos, 31.384 eventos): **nenhum evento aprovado**; camadas A/B/C/D comparadas; normalização não antecipou queda contra o lado (−0,02% em 60 min, sorteio descontado). Parâmetros acima não mudam pelo resultado; LONG/SHORT segue observacional.

## Motor único (10/12/2026)

Watchlist (colunas IFR 14 "5m" e IFR 4 camadas), gráfico da janela do ativo (IFR de 5 min) e esta seção usam `rsiFramesOf` de `assets/rsi-calc.js`: barras fechadas do pregão regular, 5 pregões de aquecimento. No gráfico, pré/pós e a barra em formação ficam sem ponto. Conferido em 10/12/2026: SPY 5m = 36 na Watchlist e no gráfico.

## Avisos por lista (10/12/2026)

Cada lista da Watchlist tem o menu "Avisos do IFR" (`prefs.rsiLists`): ponto de entrada ✅, reversão (divergências, failure swing, possível reversão), sobrecompra/sobrevenda, momentum e risco de correção. Vale só com o app aberto no pregão regular. Ver `assets/rsi-watch.js` (`RSI_GROUPS`).

## Research do IFR aplicado (11/12/2026)

- **Duas janelas na tela**: "O que fazer (agora)" e "Nota de entrada" = minutos a horas (day trade); "Swing 2–5 dias" = decide no fechamento (a partir de 15h45 NY) e dura de 2 a 5 pregões.
- **Decisão única** (`assets/ifr-decide.js`): O que fazer e Nota juntam fase, tendência curta, faixa do IFR (Cardwell/Brown), preço ao vivo e, como dado secundário, o pêndulo. Compra só com nota ≥ 55 (≥ 70 em faixa de baixa), nunca contra a tendência curta de baixa; proteger só para quem tem o ativo; divergência só alerta.
- **IFR 60 min aquecido** com barras horárias antigas (`h60`), antes 33 barras deixavam ~26% de peso na semente do Wilder.
- **Evidência**: o research mostra que o IFR em 1–15 min não paga custo e que só a reversão diária (IFR 2) tem vantagem fora da amostra; nos nossos dados o swing de IFR 2 foi **reprovado** (docs/ESTUDO-SWING-IFR2.md) e as compras antigas do IFR perderam para o sorteio em todos os horários. Tudo segue em modo sombra; a decisão nova é medida pelo estudo silencioso com pregões novos.
