# Estudo do IFR inteligente (modo sombra)

Gerado em 2026-12-10 por `scripts/rsi-study.mjs` (dados em `data/rsi-study.json`). Não gera ordem, tela nem aviso novos.

## Regras registradas antes dos números (10/12/2026)

- Passeio barra a barra sem look-ahead: cada barra de 5 min só vê as anteriores; pivôs de divergência e failure swing só depois de 2 barras fechadas; entrada no fechamento da barra do evento.
- Eventos = transição (0 → ≥ 1) dos avisos por nível (`rsiStates`) e entradas CONFIRMADAS da máquina de estados (`stepState`, 2 barras). Conflito entre tempos fica fora (sem direção).
- Direção esperada fixa por evento (tabela abaixo). Normalização foi testada A FAVOR do lado dominante: a hipótese é que ela NÃO antecipa reversão.
- Camadas comparadas na mesma pergunta ("a perna contra o extremo começou?"): A IFR isolado (IFR 5m cruza 70 para baixo / 30 para cima); B preço + IFR (A + preço andando na mesma direção em 3 barras); C + VWAP (B + preço do lado certo da VWAP); D completo multitempo (máquina) (máquina confirma correção/reversão contra a alta, ou recuperação/retomada a favor da alta, e o espelho).
- Custo = tabela do BTG (`assets/broker-costs.js`, `roundTrip`) numa ordem de US$ 10.000, + spread 0,02% e slippage 0,01% por lado = **0,193% ida e volta**.
- Excesso = retorno na direção esperada menos o retorno médio de TODAS as barras do mesmo ativo e horizonte (sorteio). Sem sobreposição: nova entrada do mesmo ativo+evento só depois de sair da anterior.
- Desenvolvimento = 2/3 iniciais dos pregões, validação = 1/3 final (fora da amostra). p = teste t unilateral de (excesso − custo) > 0, Bonferroni por 104 testes. **Aprovado** = em algum horizonte, no desenvolvimento E na validação: excesso > custo, p corrigido < 0,05 e n ≥ 30.
- Falso positivo = andou ≥ 0,5 ATR contra antes do horizonte E terminou contra. Correção = mínima ≥ 0,5 ATR abaixo da entrada. Só frequências observadas; nenhuma probabilidade calibrada.

## Dados

- Fonte: Yahoo Finance v8/chart (range=60d, interval=5m), só pregão regular.
- Período: 2026-09-22 a 2026-12-09 (55 pregões; os 4 primeiros de cada ativo só aquecem o motor). Validação de 2026-11-11 em diante.
- Ativos (20): SPY, TQQQ, IWM, SOXL, QQQ, AMZN, META, AAPL, NVDA, MSFT, TSLA, XLF, AMD, XLE, XLK, SMH, TLT, SQQQ, ARKK, GLD.
- Eventos: 31384.

## Validação, 60 min

| Evento     | Dir.             | n   | Ret. médio | Mediana | Acerto | MAE    | MFE   | Correção | Falso positivo | Excesso | p (Bonf.) | Veredito  |
| ---------- | ---------------- | --- | ---------- | ------- | ------ | ------ | ----- | -------- | -------------- | ------- | --------- | --------- |
| ob         | ↓                | 174 | −0,14%     | −0,09%  | 42,0%  | −0,68% | 0,60% | 74,8%    | 60,7%          | −0,17%  | 1,000     | reprovado |
| os         | ↑                | 249 | −0,23%     | −0,12%  | 40,6%  | −0,97% | 0,81% | 84,5%    | 58,5%          | −0,20%  | 1,000     | reprovado |
| ext        | contra o extremo | 343 | −0,18%     | −0,10%  | 40,8%  | −0,81% | 0,79% | 84,1%    | 59,0%          | −0,17%  | 1,000     | reprovado |
| accelLoss  | contra o extremo | 536 | −0,09%     | −0,06%  | 45,0%  | −0,90% | 0,97% | 80,3%    | 52,6%          | −0,09%  | 1,000     | reprovado |
| divBear    | ↓                | 260 | 0,19%      | 0,06%   | 55,4%  | −0,62% | 0,79% | 78,4%    | 44,9%          | 0,16%   | 1,000     | reprovado |
| divBull    | ↑                | 361 | −0,04%     | −0,04%  | 46,8%  | −0,84% | 0,79% | 81,8%    | 50,8%          | −0,01%  | 1,000     | reprovado |
| divHidden  | pelo tipo        | 405 | 0,11%      | 0,03%   | 52,8%  | −0,61% | 0,65% | 82,5%    | 51,8%          | 0,11%   | 1,000     | reprovado |
| fs         | pelo tipo        | 692 | −0,01%     | −0,02%  | 48,1%  | −0,73% | 0,65% | 78,1%    | 48,6%          | −0,00%  | 1,000     | reprovado |
| exh        | contra o lado    | 1   | 0,36%      | 0,36%   | 100,0% | −0,02% | 0,37% | 100,0%   | 0,0%           | 0,36%   | –         | reprovado |
| corr       | contra o lado    | 38  | 0,30%      | 0,06%   | 57,9%  | −0,54% | 1,35% | 76,9%    | 34,6%          | 0,33%   | 1,000     | reprovado |
| regimeUp   | ↑                | 115 | −0,11%     | 0,02%   | 53,0%  | −0,87% | 0,63% | 81,5%    | 51,9%          | −0,09%  | 1,000     | reprovado |
| regimeDn   | ↓                | 183 | 0,04%      | 0,13%   | 56,8%  | −0,91% | 0,78% | 79,4%    | 49,5%          | 0,01%   | 1,000     | reprovado |
| norm       | a favor do lado  | 928 | 0,02%      | 0,04%   | 53,7%  | −0,65% | 0,65% | 76,4%    | 43,4%          | 0,02%   | 1,000     | reprovado |
| deter      | contra o lado    | 484 | −0,14%     | −0,06%  | 43,2%  | −0,74% | 0,54% | 82,4%    | 57,3%          | −0,14%  | 1,000     | reprovado |
| correcting | contra o lado    | 284 | −0,06%     | −0,02%  | 47,2%  | −0,63% | 0,56% | 77,6%    | 50,9%          | −0,04%  | 1,000     | reprovado |
| reversal   | contra o lado    | 134 | 0,49%      | 0,10%   | 61,2%  | −0,69% | 1,06% | 77,2%    | 38,6%          | 0,50%   | 1,000     | reprovado |
| recovery   | a favor do lado  | 142 | −0,22%     | −0,02%  | 47,9%  | −0,67% | 0,52% | 79,7%    | 53,4%          | −0,24%  | 1,000     | reprovado |
| resume     | a favor do lado  | 362 | 0,14%      | 0,08%   | 60,2%  | −0,48% | 0,56% | 82,4%    | 42,0%          | 0,12%   | 1,000     | reprovado |
| A_dn       | ↓                | 258 | −0,07%     | −0,07%  | 45,0%  | −0,80% | 0,76% | 62,8%    | 62,0%          | −0,10%  | 1,000     | reprovado |
| A_up       | ↑                | 318 | −0,42%     | −0,21%  | 34,0%  | −1,10% | 0,72% | 91,0%    | 61,6%          | −0,39%  | 1,000     | reprovado |
| B_dn       | ↓                | 91  | 0,03%      | 0,08%   | 56,0%  | −0,70% | 0,85% | 68,4%    | 44,7%          | −0,00%  | 1,000     | reprovado |
| B_up       | ↑                | 118 | −0,51%     | −0,20%  | 34,7%  | −1,22% | 0,71% | 90,3%    | 62,9%          | −0,48%  | 1,000     | reprovado |
| C_dn       | ↓                | 41  | 0,39%      | 0,21%   | 63,4%  | −0,65% | 1,27% | 100,0%   | 25,0%          | 0,36%   | 1,000     | reprovado |
| C_up       | ↑                | 45  | −1,25%     | −0,62%  | 24,4%  | −2,08% | 0,75% | –        | –              | −1,21%  | 1,000     | reprovado |
| D_dn       | ↓                | 407 | 0,10%      | 0,08%   | 58,2%  | −0,58% | 0,64% | 79,3%    | 44,1%          | 0,07%   | 1,000     | reprovado |
| D_up       | ↑                | 390 | 0,04%      | 0,01%   | 51,3%  | −0,60% | 0,60% | 79,9%    | 49,5%          | 0,07%   | 1,000     | reprovado |

Retorno, MAE e MFE já na direção esperada (positivo = a favor). Excesso antes do custo.

## Camadas: IFR isolado × preço + IFR × + VWAP × completo (validação, excesso e n)

| Camada                          | Lado  | 15 min       | 30 min       | 60 min       | 120 min      | Acerto 60 min | Falso positivo 60 min |
| ------------------------------- | ----- | ------------ | ------------ | ------------ | ------------ | ------------- | --------------------- |
| A IFR isolado                   | queda | −0,05% (378) | −0,11% (319) | −0,10% (258) | 0,03% (203)  | 45,0%         | 62,0%                 |
| A IFR isolado                   | alta  | −0,09% (472) | −0,26% (399) | −0,39% (318) | −0,28% (240) | 34,0%         | 61,6%                 |
| B preço + IFR                   | queda | 0,09% (96)   | −0,00% (96)  | −0,00% (91)  | 0,04% (84)   | 56,0%         | 44,7%                 |
| B preço + IFR                   | alta  | −0,09% (129) | −0,43% (127) | −0,48% (118) | −0,56% (108) | 34,7%         | 62,9%                 |
| C + VWAP                        | queda | 0,16% (41)   | 0,25% (41)   | 0,36% (41)   | 0,53% (41)   | 63,4%         | 25,0%                 |
| C + VWAP                        | alta  | −0,35% (48)  | −1,15% (48)  | −1,21% (45)  | −1,29% (45)  | 24,4%         | –                     |
| D completo multitempo (máquina) | queda | 0,01% (647)  | 0,06% (548)  | 0,07% (407)  | −0,04% (260) | 58,2%         | 44,1%                 |
| D completo multitempo (máquina) | alta  | −0,01% (611) | −0,01% (535) | 0,07% (390)  | 0,21% (275)  | 51,3%         | 49,5%                 |

## Normalização × deterioração (todo o período, retorno contra o lado dominante, já descontado o sorteio)

| Estado confirmado | n (60 min) | Contra o lado em 30 min | Contra o lado em 60 min | % das vezes contra (60 min) |
| ----------------- | ---------- | ----------------------- | ----------------------- | --------------------------- |
| Normalização      | 3688       | −0,027%                 | −0,019%                 | 45,6%                       |
| Deterioração      | 1455       | −0,036%                 | −0,109%                 | 44,1%                       |

## Todos os horizontes (validação): excesso e n

| Evento     | 15 min          | 30 min         | 60 min         | 120 min        | Aprovado nos dois períodos |
| ---------- | --------------- | -------------- | -------------- | -------------- | -------------------------- |
| ob         | 0,02% (n 265)   | −0,04% (n 219) | −0,17% (n 174) | −0,20% (n 134) | –                          |
| os         | 0,08% (n 355)   | 0,01% (n 298)  | −0,20% (n 249) | 0,01% (n 170)  | –                          |
| ext        | 0,06% (n 527)   | 0,04% (n 433)  | −0,17% (n 343) | −0,13% (n 241) | –                          |
| accelLoss  | 0,02% (n 864)   | 0,01% (n 714)  | −0,09% (n 536) | −0,18% (n 399) | –                          |
| divBear    | −0,01% (n 309)  | 0,10% (n 293)  | 0,16% (n 260)  | 0,15% (n 194)  | –                          |
| divBull    | 0,04% (n 439)   | −0,01% (n 401) | −0,01% (n 361) | 0,06% (n 289)  | –                          |
| divHidden  | −0,00% (n 538)  | 0,03% (n 509)  | 0,11% (n 405)  | 0,12% (n 291)  | –                          |
| fs         | −0,04% (n 871)  | −0,03% (n 823) | −0,00% (n 692) | −0,04% (n 512) | –                          |
| exh        | 0,22% (n 1)     | 0,21% (n 1)    | 0,36% (n 1)    | 0,43% (n 1)    | –                          |
| corr       | 0,50% (n 47)    | 0,60% (n 42)   | 0,33% (n 38)   | 0,68% (n 32)   | –                          |
| regimeUp   | −0,10% (n 144)  | −0,19% (n 133) | −0,09% (n 115) | 0,01% (n 101)  | –                          |
| regimeDn   | −0,09% (n 214)  | −0,02% (n 205) | 0,01% (n 183)  | −0,03% (n 144) | –                          |
| norm       | −0,02% (n 1462) | 0,02% (n 1292) | 0,02% (n 928)  | −0,08% (n 581) | –                          |
| deter      | −0,09% (n 576)  | −0,08% (n 554) | −0,14% (n 484) | −0,13% (n 348) | –                          |
| correcting | −0,02% (n 435)  | −0,03% (n 385) | −0,04% (n 284) | 0,21% (n 204)  | –                          |
| reversal   | −0,01% (n 146)  | 0,14% (n 143)  | 0,50% (n 134)  | 0,26% (n 123)  | –                          |
| recovery   | −0,01% (n 190)  | −0,02% (n 175) | −0,24% (n 142) | −0,43% (n 104) | –                          |
| resume     | 0,04% (n 538)   | 0,05% (n 481)  | 0,12% (n 362)  | 0,11% (n 221)  | –                          |
| A_dn       | −0,05% (n 378)  | −0,11% (n 319) | −0,10% (n 258) | 0,03% (n 203)  | –                          |
| A_up       | −0,09% (n 472)  | −0,26% (n 399) | −0,39% (n 318) | −0,28% (n 240) | –                          |
| B_dn       | 0,09% (n 96)    | −0,00% (n 96)  | −0,00% (n 91)  | 0,04% (n 84)   | –                          |
| B_up       | −0,09% (n 129)  | −0,43% (n 127) | −0,48% (n 118) | −0,56% (n 108) | –                          |
| C_dn       | 0,16% (n 41)    | 0,25% (n 41)   | 0,36% (n 41)   | 0,53% (n 41)   | –                          |
| C_up       | −0,35% (n 48)   | −1,15% (n 48)  | −1,21% (n 45)  | −1,29% (n 45)  | –                          |
| D_dn       | 0,01% (n 647)   | 0,06% (n 548)  | 0,07% (n 407)  | −0,04% (n 260) | –                          |
| D_up       | −0,01% (n 611)  | −0,01% (n 535) | 0,07% (n 390)  | 0,21% (n 275)  | –                          |

## Cortes (60 min, todo o período, excesso médio e n)

| Evento     | SPY acima da abertura | SPY abaixo   | Alavancados  | Não alavancados | ATR% alto    | ATR% baixo   |
| ---------- | --------------------- | ------------ | ------------ | --------------- | ------------ | ------------ |
| ob         | −0,02% (390)          | −0,05% (157) | −0,18% (80)  | −0,00% (468)    | −0,10% (203) | −0,01% (149) |
| os         | 0,11% (177)           | −0,16% (493) | −0,25% (96)  | −0,07% (583)    | −0,09% (284) | 0,05% (150)  |
| ext        | −0,04% (452)          | −0,12% (588) | −0,33% (155) | −0,06% (898)    | −0,07% (456) | −0,03% (286) |
| accelLoss  | −0,05% (741)          | −0,00% (744) | −0,23% (227) | −0,01% (1281)   | −0,05% (508) | 0,06% (236)  |
| divBear    | 0,01% (438)           | 0,14% (339)  | 0,30% (112)  | 0,04% (676)     | −0,02% (281) | −0,05% (237) |
| divBull    | −0,11% (420)          | 0,00% (487)  | −0,12% (144) | −0,05% (775)    | −0,03% (403) | −0,05% (192) |
| divHidden  | 0,02% (585)           | −0,04% (553) | 0,16% (175)  | −0,02% (971)    | −0,04% (460) | −0,04% (384) |
| fs         | −0,06% (1106)         | 0,02% (937)  | −0,02% (297) | −0,02% (1767)   | 0,04% (769)  | −0,05% (707) |
| exh        | 0,66% (2)             | −0,31% (2)   | – (0)        | 0,18% (4)       | −0,31% (2)   | – (0)        |
| corr       | 0,19% (40)            | 0,07% (85)   | 0,53% (23)   | −0,00% (104)    | 0,06% (79)   | −0,12% (16)  |
| regimeUp   | 0,01% (220)           | −0,15% (151) | −0,16% (49)  | −0,02% (324)    | −0,16% (87)  | −0,03% (113) |
| regimeDn   | 0,11% (223)           | −0,06% (266) | 0,07% (79)   | 0,03% (415)     | −0,06% (165) | −0,05% (111) |
| norm       | −0,03% (1350)         | 0,07% (1350) | −0,05% (418) | 0,03% (2314)    | 0,04% (1165) | 0,02% (944)  |
| deter      | −0,03% (709)          | −0,14% (646) | −0,27% (220) | −0,06% (1148)   | −0,15% (637) | −0,02% (481) |
| correcting | 0,01% (501)           | −0,12% (416) | −0,29% (137) | −0,01% (790)    | −0,06% (335) | −0,01% (361) |
| reversal   | 0,08% (234)           | 0,30% (191)  | 0,57% (61)   | 0,11% (366)     | 0,19% (95)   | −0,01% (62)  |
| recovery   | −0,10% (252)          | 0,03% (210)  | −0,15% (77)  | −0,02% (387)    | −0,14% (198) | 0,03% (215)  |
| resume     | −0,05% (465)          | 0,17% (569)  | 0,31% (164)  | 0,03% (878)     | 0,10% (465)  | 0,04% (448)  |
| A_dn       | −0,08% (476)          | 0,01% (276)  | −0,26% (119) | −0,01% (638)    | −0,14% (242) | −0,04% (156) |
| A_up       | −0,17% (357)          | −0,12% (535) | −0,29% (133) | −0,11% (773)    | −0,14% (381) | 0,04% (132)  |
| B_dn       | −0,13% (134)          | 0,06% (95)   | −0,71% (32)  | 0,05% (199)     | −0,24% (70)  | 0,06% (33)   |
| B_up       | −0,41% (108)          | −0,19% (192) | −1,15% (39)  | −0,14% (268)    | −0,17% (140) | −0,04% (31)  |
| C_dn       | −0,26% (41)           | 0,36% (51)   | −0,69% (10)  | 0,17% (83)      | 0,11% (8)    | 0,31% (1)    |
| C_up       | −0,75% (71)           | −0,28% (34)  | −2,82% (13)  | −0,29% (92)     | −0,16% (5)   | – (0)        |
| D_dn       | −0,05% (535)          | 0,09% (684)  | 0,18% (181)  | 0,02% (1050)    | 0,03% (503)  | 0,01% (448)  |
| D_up       | −0,00% (708)          | 0,06% (496)  | −0,05% (184) | 0,03% (1030)    | −0,02% (439) | 0,04% (481)  |

## Leitura

Nenhum evento passou nos critérios registrados (excesso acima do custo e p corrigido < 0,05 nos dois períodos). O IFR inteligente segue como leitura descritiva em modo sombra/observacional: não usar como gatilho de entrada ou saída.

Rodada anterior (v1, mesmo dia, 17 eventos, custo fixo 0,10%): nenhum aprovado.

Limitações: ~60 pregões (máximo grátis do Yahoo em 5 min), um regime de mercado, eventos correlacionados entre ativos no mesmo dia (o p subestima a incerteza), janela de 6 pregões no cálculo do IFR (o app usa 5), 1 min fora do estudo (só complemento), custo em ordem de US$ 10.000 (ordem menor custa mais em %).
