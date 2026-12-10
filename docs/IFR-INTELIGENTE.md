# IFR inteligente (RSI Intelligence Engine)

Criado em 10/12/2026 a pedido do usuário. Modo sombra: **não bloqueia nada e não gera ordem**. Pesos e limites abaixo foram REGISTRADOS antes do estudo; não ajustar pelo resultado (validação em `docs/ESTUDO-IFR-INTELIGENTE.md`).

## Objetivo

Ler o IFR (RSI de Wilder) em vários tempos gráficos (1, 5, 15 e 60 min) e transformá-lo em leitura de qualidade do movimento: momento, regime, exaustão, risco de correção, divergências e um composto. Responde "o movimento é saudável ou está esgotando?", sem dizer "compre" ou "venda".

## Arquitetura

| Arquivo                    | Papel                                                                          |
| -------------------------- | ------------------------------------------------------------------------------ |
| `assets/rsi-calc.js`       | IFR por tempo gráfico (`rsiFrame`), reamostragem 15/60 min, qualidade de dados |
| `assets/rsi-divergence.js` | pivôs confirmados e divergências preço × IFR                                   |
| `assets/rsi-scores.js`     | scores, `rsiRead` (leitura completa) e `rsiFilter`                             |
| `assets/rsi-alerts.js`     | texto gerado dos dados e avisos por transição de estado                        |
| `assets/rsi-view.js`       | tela na Carteira › Alocação, seção "IFR inteligente"                           |
| `api/intraday?win=rsi`     | 5 pregões de barras de 5 min só do pregão regular, com `h`/`l`/`v`             |
| `api/intraday?win=m1`      | barras de 1 min (com pré/pós), usadas só como complemento                      |

Os quatro módulos `rsi-*.js` são puros (sem DOM). O cálculo do IFR é o mesmo `rsi()` do gráfico (`assets/chart-ta.js`, média suavizada de Wilder). O painel do IFR 14 da janela do ativo continua à parte: fica abaixo do preço, com o mesmo eixo de tempo, linhas em 30, 50 e 70 e sombreado leve acima de 70 e abaixo de 30 (`paintRsi` + `rsiZones` em `assets/asset-pop.js`).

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

Pesos `mom`: level 0,45; slope 0,35; accel 0,10; cross 0,10; m1 0,10 (só se o 1 min está utilizável). Precisa de ≥ 8 valores.

- level = clip((IFR − 50) / 30)
- slope = clip(0,5·(Δ1/6) + 0,3·(Δ3/12) + 0,2·(Δ5/16)), com Δk = variação do IFR em k barras
- accel = clip((Δ1 − média das 3 Δ1 anteriores) / 6)
- cross = +1 se o IFR cruzou 50 para cima nas últimas 3 barras, −1 para baixo
- m1 = clip((IFR 1 min − 50) / 30)
- score = 100 · clip(soma ponderada)

Rótulo: ≥ 70 comprador muito forte; ≥ 30 comprador; > −30 neutro; > −70 vendedor; senão vendedor muito forte.

### Regime (−100..+100), 5/15/60 min

Pesos `regime`: m5 0,25; m15 0,35; m60 0,40; look = 20 barras. Cada tempo utilizável recebe `tfRegime` = clip(0,5·clip((média − 50)/20) + 0,3·(fração acima de 50 − 0,5)·2 + faixa), com faixa +0,2 (mín ≥ 38 e média > 52: suporte de momento em 40–50) ou −0,2 (máx ≤ 62 e média < 48: resistência em 50–60). A média ponderada é renormalizada pelos tempos presentes. Se há sinais opostos, o score é multiplicado por (1 − min(0,6; dispersão)) e `conflict` = true.

Rótulo: ≥ 60 compradora forte; ≥ 25 compradora; > −25 neutra/lateral; > −60 vendedora; senão vendedora forte. Fases descritivas (`regimePhase`): recuperação, retomada vendedora, correção curta, repique, transição, deterioração.

Lado dominante (`sideOf`): sinal do regime se |regime| ≥ 25; senão pelo IFR 5 min (≥ 50 = alta).

### Exaustão (0..100) do lado dominante

Soma limitada a 100 (`exh`): extreme 25; slopeLoss 15; decel 10; div 20; noRenew 10; leftExtreme 10; tfLoss 10. Na baixa o IFR é espelhado (100 − IFR).

- extreme: min(25; max(0; (IFR − 70)/10)·18 + (IFR ≥ 80 ? 7 : 0))
- slopeLoss (15): preço sobe nas 3 últimas barras e o IFR não, com IFR > 60
- decel (10 × min(1; (Δ1 anterior − Δ1)/5)): IFR > 60 e Δ1 menor que a média das duas anteriores
- div (20 × força): divergência contra o lado (baixista na alta, altista na baixa)
- noRenew (10): preço renova o máximo das 12 barras e o IFR não, IFR > 60
- leftExtreme (10): esteve ≥ 70 (ou ≤ 30) nas 6 barras anteriores e saiu
- tfLoss (10): IFR 15 min também enfraquecendo (Δ2 contra o lado), IFR > 60

Rótulo: ≥ 85 extrema; ≥ 70 elevada; ≥ 50 em desenvolvimento; ≥ 25 sinais iniciais; senão sem evidência. `exhScenario` (descritivo, sem probabilidade) diz consolidação, correção ou "risco de reversão" quando o tempo maior perde o lado. Exaustão não é reversão confirmada.

### Risco de correção (0..100)

Pesos `corr`: exh 0,45 (× exaustão); ext 15; vwap 15; decay 10; div15 10; struct 5.

- ext: IFR 5 min ≥ 70 e (15 min ausente ou ≥ 65); 15 se o 15 min ≥ 70, senão 9
- vwap: preço esticado da VWAP em múltiplos da amplitude média das barras de 5 min, z·lado > 2; 15 × min(1; (z − 2)/3)
- decay: IFR esteve ≥ 65 nas 6 barras anteriores e caiu > 5 pontos em 3 barras
- div15: divergência contra o lado no 15 min
- struct: IFR 15 min já do outro lado de 50

Estado descritivo: extensão sem deterioração, com desaceleração, com divergência; correção em andamento, com possível retomada, com risco de reversão estrutural; sem extensão. Rótulo: ≥ 85 extremo; ≥ 70 elevado; ≥ 50 moderado/elevado; ≥ 25 atenção; senão baixo.

### Composto (−100..+100), direção e qualidade (não é sinal de compra/venda)

Pesos `comp`: regime 0,45; mom 0,35; exhPen 0,5; divPen 15; dispPen 0,3.
base = (0,45·regime + 0,35·momento) / soma dos pesos presentes; se a exaustão é do mesmo lado: × (1 − 0,5·exaustão/100); divergência contra: − lado·15·força; tempos discordando: × (1 − 0,3).

## Divergências (`DIV_CFG`)

`left` 3, `right` 2 (pivô só existe com 2 barras fechadas depois, nunca usa barra futura), `minGap` 5, `maxGap` 40 barras, `minRsi` 3 pontos, `minPx` 0,05%, `maxAge` 24 barras após a confirmação.

Regular baixista (`bear`): preço faz topo mais alto, IFR topo mais baixo. Regular altista (`bull`): fundo de preço mais baixo, IFR fundo mais alto. Ocultas (`hbear`, `hbull`): o inverso, continuação. Invalida: baixista se o IFR depois passa do IFR do 1º topo; altista se cai abaixo do 1º fundo (ocultas: do 2º pivô). Força 0–1 = 0,45·min(1; |ΔIFR|/12) + 0,25·min(1; |Δpreço|/1%) + 0,20·zona (1 se o IFR do 1º pivô ≥ 60 na baixista / ≤ 40 na altista, senão 0,5; ocultas 1) + 0,10·distância (1 se ≤ 25 barras, senão 0,7). Classe: ≥ 0,70 forte; ≥ 0,45 moderada; senão fraca. A melhor (`bestDivergence`) ganha +0,15 de força se o outro tempo (5 × 15 min) tem o mesmo tipo (`multiTf`).

## Classificação do filtro LONG/SHORT (`rsiFilter(read, dir)`)

`dir` = +1 (long) ou −1 (short). Sem leitura ou dados desatualizados: "sem leitura". Pontos: regime a favor (≥ 25 no sentido) +1, contra (≤ −25) −2; momento a favor (≥ 30) +1, contra −1; exaustão do mesmo lado ≥ 50: −2; divergência contra: −1; risco de correção ≥ 70 (mesmo lado): −1; retomada após correção no lado dominante: +1. Resultado: ≥ 2 favorável; ≤ −1 desfavorável; senão neutro, com a lista de motivos. É camada de **modo sombra**: as regras não têm validação estatística aprovada, não bloqueiam e não geram ordem.

## Avisos (`rsiTransitions`, `RSI_ALERT_CFG`)

- Por transição de estado, por ativo × evento: avisa quando o NÍVEL SOBE (o regime avisa quando troca de lado) e o cooldown passou. `cooldownMin` = 30, log local de até `maxLog` = 300 avisos.
- Nível volta a 0 (ou cai): o evento é reativado e avisa de novo na próxima subida, mesmo dentro do cooldown anterior; se mudou dentro do cooldown, guarda o nível antigo e avisa depois se persistir.
- Eventos: `ob` (IFR 5 min ≥ 70 nível 1, ≥ 80 nível 2), `os` (≤ 30 / ≤ 20), `momUpFade`/`momDnFade` (Δ3 < −8 com IFR > 55 no lado comprador; Δ3 > 8 com IFR < 45 no vendedor), `divBear`/`divBull` (nível = classe 1–3), `exhUp`/`exhDn` (exaustão ≥ 70 nível 1, ≥ 85 nível 2), `corr` (risco ≥ 50/70/85 = nível 1/2/3), `trendLoss`, `recovery`, `regime`.
- Tipo: `risco` para todos, exceto `recovery` e `regime` = `info`.
- Só com leitura fresca (`rsiStates` devolve nulo se `stale` ou sem leitura) e barras fechadas, ou seja, só com o pregão regular em andamento. Texto do aviso: valores de IFR 5/15/60 min + exaustão, risco e "Não é reversão confirmada" / "possível recuperação, ainda sem confirmação".
- Só com o app aberto: o motor roda no navegador; não há aviso com o app fechado (não foi ligado à Edge Function `push`).

## Qualidade de dados

`rsiFrame` devolve `ok`, `reason` ("poucas barras (x de y)", "desatualizado") e `stale`; `dataQuality` e `rsiRead.quality` mostram por tempo gráfico: ok / desatualizado / motivo / sem dados. Sem o 5 min utilizável, `rsiRead` devolve `{ ok: false }` e nenhuma nota é inventada. Tempos maiores ausentes são ignorados e os pesos renormalizados.

## Relação com o Risco de Reversão (Reversal Risk Score)

`assets/reversal-risk.js` (`reversalRisk`, reversão profunda, estudo reprovado em 30/11/2026) segue intacto e independente: não lê nenhum score do IFR e vice-versa. As duas leituras podem concordar ou divergir e são mostradas lado a lado; a exaustão e o risco de correção do IFR NÃO são o Reversal Risk Score. Observação: **não existe "Persistence Score" no repositório**; o mais próximo é `assets/strong-trend.js` (tendência forte de 1–2 h da Watchlist, reprovada), que também não é usado aqui.

## Limitações

- Pivôs das divergências usam o máximo/mínimo (`h`/`l`) das barras de 5 min (e dos 15 min montados), não ticks.
- A VWAP é só do pregão regular (sem pré/pós) e usa o preço típico (h+l+c)/3 das barras de 5 min.
- Não há CVD nem leitura de fluxo/livro de ordens.
- O 60 min tem só ~5 pregões de histórico (65 barras de 5 min ≈ 6 barras de 60 min por dia, ~30 em 5 dias): aquece no limite (precisa de 21 barras fechadas) e fica indisponível nos primeiros dias/horas; a nota se apoia então no 5 e 15 min.
- O 1 min é só complemento de 10% do momento.
- Avisos só com o app aberto.
- Modo sombra: sem validação estatística aprovada; não gera ordem.

## Validação histórica

Ver `docs/ESTUDO-IFR-INTELIGENTE.md` (gerado à parte). Parâmetros acima não mudam pelo resultado.
