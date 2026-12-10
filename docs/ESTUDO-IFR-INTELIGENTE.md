# Estudo do IFR inteligente (modo sombra)

Gerado em 2026-12-10 por `scripts/rsi-study.mjs` (dados em `data/rsi-study.json`). Não gera ordem, tela nem aviso novos.

- Fonte: Yahoo Finance v8/chart (range=60d, interval=5m), só pregão regular.
- Período avaliado: 2026-09-22 a 2026-12-09 (55 pregões; os 4 primeiros de cada ativo só aquecem o motor). Desenvolvimento: antes de 2026-11-11; validação: de 2026-11-11 em diante (1/3 final).
- Ativos (20): QQQ, TQQQ, SPY, SOXL, IWM, NVDA, AAPL, MSFT, AMZN, META, TSLA, XLF, XLE, XLK, AMD, ARKK, TLT, GLD, SQQQ, SMH.
- Eventos: 28240 (transição de cada estado de `rsiStates`, cruzamento de 50 e combinação 5m/15m > 50). Sem look-ahead: cada barra só vê as anteriores; entrada no fechamento da barra.
- Custo 0,10% ida e volta (0,05% por lado). Excesso = retorno na direção esperada menos o retorno médio de TODAS as barras do mesmo ativo e horizonte (sorteio).
- p = teste t unilateral de (excesso − custo) > 0, Bonferroni por 68 testes (eventos × 4 horizontes). **Aprovado** = em algum horizonte, no desenvolvimento E na validação: excesso > custo, p corrigido < 0,05 e n ≥ 30. Parâmetros não foram ajustados pelo resultado.

## Resultado na validação (horizonte de 60 min; demais horizontes em `data/rsi-study.json`)

| Evento    | Dir. | n   | Ret. médio | Mediana | Acerto | MAE    | MFE   | Correção ≥0,5 ATR | Excesso | p (Bonf.) | Veredito  |
| --------- | ---- | --- | ---------- | ------- | ------ | ------ | ----- | ----------------- | ------- | --------- | --------- |
| ob        | ↓    | 174 | −0,14%     | −0,09%  | 42,0%  | −0,68% | 0,60% | 46,0%             | −0,17%  | 1,000     | reprovado |
| momUpFade | ↓    | 285 | −0,05%     | −0,02%  | 48,1%  | −0,74% | 0,72% | 41,8%             | −0,08%  | 1,000     | reprovado |
| divBear   | ↓    | 265 | 0,13%      | 0,06%   | 55,1%  | −0,65% | 0,77% | 50,9%             | 0,10%   | 1,000     | reprovado |
| exhUp     | ↓    | 5   | −0,62%     | −0,46%  | 0,0%   | −0,81% | 0,06% | 0,0%              | −0,67%  | 1,000     | reprovado |
| corr      | ↓    | 34  | −0,05%     | −0,02%  | 47,1%  | −0,95% | 0,50% | 50,0%             | −0,08%  | 1,000     | reprovado |
| os        | ↑    | 249 | −0,23%     | −0,12%  | 40,2%  | −0,97% | 0,80% | 48,2%             | −0,19%  | 1,000     | reprovado |
| momDnFade | ↑    | 354 | −0,19%     | −0,16%  | 36,7%  | −0,91% | 0,83% | 52,5%             | −0,16%  | 1,000     | reprovado |
| divBull   | ↑    | 355 | −0,07%     | −0,06%  | 45,9%  | −0,85% | 0,76% | 56,1%             | −0,03%  | 1,000     | reprovado |
| exhDn     | ↑    | 4   | −0,50%     | −0,23%  | 0,0%   | −0,74% | 0,16% | 100,0%            | −0,51%  | –         | reprovado |
| recovery  | ↑    | 740 | −0,11%     | −0,05%  | 44,2%  | −0,72% | 0,60% | 62,4%             | −0,08%  | 1,000     | reprovado |
| trendLoss | ↕    | 618 | −0,17%     | −0,08%  | 40,9%  | −0,77% | 0,71% | 53,2%             | −0,16%  | 1,000     | reprovado |
| regimeUp  | ↑    | 119 | −0,18%     | 0,02%   | 51,3%  | −0,93% | 0,67% | 37,0%             | −0,15%  | 1,000     | reprovado |
| regimeDn  | ↓    | 183 | 0,08%      | 0,03%   | 53,6%  | −0,86% | 0,84% | 48,1%             | 0,04%   | 1,000     | reprovado |
| cross50Up | ↑    | 700 | −0,15%     | −0,07%  | 41,1%  | −0,73% | 0,53% | 71,7%             | −0,12%  | 1,000     | reprovado |
| cross50Dn | ↓    | 712 | 0,09%      | 0,04%   | 53,8%  | −0,58% | 0,66% | 64,7%             | 0,06%   | 1,000     | reprovado |
| combo50Up | ↑    | 581 | −0,05%     | −0,05%  | 45,1%  | −0,79% | 0,61% | 54,4%             | −0,02%  | 1,000     | reprovado |
| combo50Dn | ↓    | 667 | 0,21%      | 0,08%   | 56,7%  | −0,75% | 0,81% | 51,0%             | 0,18%   | 1,000     | reprovado |

Retorno, MAE e MFE já na direção esperada do evento (positivo = a favor). Excesso antes do custo.

## Todos os horizontes (validação): excesso e n

| Evento    | 15 min          | 30 min          | 60 min         | 120 min        | Aprovado nos dois períodos |
| --------- | --------------- | --------------- | -------------- | -------------- | -------------------------- |
| ob        | 0,02% (n 265)   | −0,04% (n 219)  | −0,17% (n 174) | −0,21% (n 134) | –                          |
| momUpFade | 0,00% (n 372)   | −0,08% (n 333)  | −0,08% (n 285) | −0,01% (n 206) | –                          |
| divBear   | 0,02% (n 319)   | 0,08% (n 304)   | 0,10% (n 265)  | 0,09% (n 200)  | –                          |
| exhUp     | −0,36% (n 5)    | −0,49% (n 5)    | −0,67% (n 5)   | −0,90% (n 5)   | –                          |
| corr      | −0,28% (n 42)   | −0,30% (n 36)   | −0,08% (n 34)  | −0,28% (n 25)  | –                          |
| os        | 0,08% (n 355)   | 0,01% (n 298)   | −0,19% (n 249) | 0,01% (n 170)  | –                          |
| momDnFade | 0,02% (n 468)   | −0,10% (n 432)  | −0,16% (n 354) | −0,11% (n 249) | –                          |
| divBull   | 0,02% (n 429)   | −0,04% (n 395)  | −0,03% (n 355) | 0,02% (n 286)  | –                          |
| exhDn     | −0,22% (n 4)    | −0,39% (n 4)    | −0,51% (n 4)   | −0,78% (n 4)   | –                          |
| recovery  | −0,01% (n 1313) | −0,06% (n 1027) | −0,08% (n 740) | −0,05% (n 465) | –                          |
| trendLoss | −0,01% (n 847)  | 0,01% (n 767)   | −0,16% (n 618) | −0,05% (n 429) | –                          |
| regimeUp  | 0,02% (n 143)   | −0,23% (n 135)  | −0,15% (n 119) | −0,04% (n 106) | –                          |
| regimeDn  | −0,04% (n 211)  | 0,00% (n 205)   | 0,04% (n 183)  | 0,13% (n 142)  | –                          |
| cross50Up | −0,00% (n 1241) | −0,07% (n 969)  | −0,12% (n 700) | −0,08% (n 431) | –                          |
| cross50Dn | 0,03% (n 1269)  | 0,04% (n 995)   | 0,06% (n 712)  | 0,11% (n 443)  | –                          |
| combo50Up | 0,02% (n 875)   | −0,05% (n 755)  | −0,02% (n 581) | 0,05% (n 388)  | –                          |
| combo50Dn | −0,03% (n 973)  | 0,04% (n 857)   | 0,18% (n 667)  | 0,32% (n 448)  | –                          |

## Cortes (60 min, todo o período, excesso médio e n)

| Evento    | SPY acima da abertura | SPY abaixo   | Alavancados  | Não alavancados | ATR% alto    | ATR% baixo   |
| --------- | --------------------- | ------------ | ------------ | --------------- | ------------ | ------------ |
| ob        | −0,02% (393)          | −0,05% (159) | −0,18% (80)  | −0,01% (472)    | −0,10% (205) | −0,01% (149) |
| momUpFade | −0,07% (535)          | −0,07% (289) | −0,24% (130) | −0,04% (694)    | −0,13% (284) | −0,01% (216) |
| divBear   | −0,01% (451)          | 0,14% (364)  | 0,12% (120)  | 0,04% (695)     | −0,02% (286) | −0,08% (243) |
| exhUp     | −0,54% (6)            | – (0)        | −1,34% (1)   | −0,38% (5)      | −0,67% (5)   | 0,10% (1)    |
| corr      | −0,04% (26)           | 0,02% (75)   | −0,11% (20)  | 0,03% (81)      | −0,03% (65)  | 0,08% (27)   |
| os        | 0,12% (170)           | −0,18% (510) | −0,25% (96)  | −0,08% (584)    | −0,10% (281) | 0,06% (154)  |
| momDnFade | 0,06% (357)           | −0,13% (627) | −0,08% (144) | −0,06% (840)    | −0,04% (443) | 0,07% (178)  |
| divBull   | −0,12% (415)          | −0,00% (498) | −0,11% (148) | −0,05% (765)    | −0,05% (391) | −0,04% (194) |
| exhDn     | −0,79% (2)            | −0,09% (4)   | −1,52% (1)   | −0,09% (5)      | −0,33% (6)   | – (0)        |
| recovery  | −0,01% (1149)         | −0,04% (952) | −0,14% (334) | 0,00% (1767)    | 0,02% (816)  | 0,01% (794)  |
| trendLoss | −0,03% (873)          | −0,04% (908) | −0,10% (270) | −0,02% (1511)   | −0,03% (632) | 0,03% (484)  |
| regimeUp  | 0,04% (243)           | −0,15% (157) | −0,37% (59)  | 0,02% (341)     | −0,14% (99)  | −0,04% (117) |
| regimeDn  | 0,16% (217)           | −0,06% (277) | 0,07% (83)   | 0,03% (411)     | −0,05% (170) | −0,06% (111) |
| cross50Up | −0,01% (1112)         | −0,09% (931) | −0,23% (304) | −0,02% (1739)   | −0,07% (878) | −0,01% (830) |
| cross50Dn | −0,02% (1054)         | 0,00% (990)  | −0,01% (309) | −0,01% (1735)   | −0,01% (844) | −0,04% (855) |
| combo50Up | −0,01% (1060)         | −0,02% (704) | −0,02% (245) | −0,01% (1519)   | −0,02% (567) | −0,00% (593) |
| combo50Dn | 0,08% (866)           | 0,06% (980)  | 0,25% (291)  | 0,04% (1555)    | −0,02% (673) | −0,02% (539) |

## Leitura

Nenhum evento passou nos critérios registrados (excesso acima do custo e p corrigido < 0,05 nos dois períodos). O IFR inteligente segue como leitura descritiva em modo sombra: não usar como gatilho de entrada ou saída.

Limitações: 60 pregões (máximo grátis do Yahoo), um regime de mercado, eventos correlacionados entre ativos no mesmo dia (o p subestima a incerteza), janela de 6 pregões no cálculo do IFR (o gráfico ao vivo usa mais histórico).
