# Estudo silencioso do IFR inteligente (modo sombra)

Gerado em 2026-12-10 por `scripts/rsi-silent-study.mjs` (resumo em `data/rsi-silent-study.json`, registros em `data/rsi-silent-journal.json`). Não muda tela, aviso nem regra.

## Conclusão

- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho.
- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): 1056 compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min 0,049% e em 60 min 0,038% (negativo = a trava evitou perda).
- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes 507 com excesso médio 0,048% × coerentes 5622 com −0,020%.
- **Instabilidade**: o "O que fazer" troca 41,0 vezes por ativo por pregão (pré 14,0, pregão 19,5, pós 7,6); cada indicação dura em mediana 15 min e 44% duram 10 min ou menos.
- **Atraso — Entrada ✅: sim**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,26 ATR e a maior queda 4,24 ATR.
- **Atraso — O que fazer sem a trava: Bom ponto de entrada**: 41% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,50 ATR e a maior queda 4,69 ATR.
- **Atraso — O que fazer sem a trava: Comprar: alta confirmada**: 32% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,09 ATR e a maior queda 3,40 ATR.
- Custo de ida e volta usado: 0,193% (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).

## Dados e regras

- Fonte: Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=60d nesta rodada). Período 2026-09-23 a 2026-12-09 (54 pregões completos, com pré e pós); validação de 2026-11-12 em diante.
- Ativos (20): AAPL, AMD, AMZN, ARKK, GLD, IWM, META, MSFT, NVDA, QQQ, SMH, SOXL, SPY, SQQQ, TLT, TQQQ, TSLA, XLE, XLF, XLK. Registros (barras em que algo mudou na tela): 54139. Testes (Bonferroni): 805.
- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.

## Por variável (todas as sessões)

Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).

| Indicação                                                   | Dir.                   | n     | 15 min  | 30 min  | 60 min  | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito  |
| ----------------------------------------------------------- | ---------------------- | ----- | ------- | ------- | ------- | ------- | ------- | ------------- | -------------------------- | --------- |
| Composto: 25 a 50                                           | ↑                      | 7032  | −0,009% | −0,011% | −0,034% | −0,023% | −0,229% | 47%           | 1,000                      | reprovado |
| Composto: −25 a 25                                          | info                   | 35290 | 0,003%  | 0,005%  | 0,006%  | −0,001% | −0,097% | 48%           | –                          | info      |
| Composto: −50 a −25                                         | ↓                      | 5529  | 0,018%  | 0,037%  | 0,046%  | 0,073%  | 0,151%  | 53%           | 1,000                      | reprovado |
| Composto: ≤ −50                                             | ↓                      | 2633  | −0,011% | 0,009%  | 0,002%  | 0,079%  | 0,121%  | 50%           | 1,000                      | reprovado |
| Composto: ≥ 50                                              | ↑                      | 3655  | 0,003%  | 0,016%  | −0,003% | 0,005%  | −0,034% | 46%           | 1,000                      | reprovado |
| Correção: 30–50                                             | contra/a favor do lado | 3322  | −0,039% | −0,069% | −0,071% | −0,058% | −0,038% | 47%           | 1,000                      | reprovado |
| Correção: 50–70                                             | contra/a favor do lado | 98    | −0,065% | −0,031% | −0,068% | −0,066% | 0,194%  | 49%           | 1,000                      | reprovado |
| Correção: < 30                                              | contra/a favor do lado | 50719 | 0,001%  | −0,003% | −0,001% | 0,010%  | 0,161%  | 51%           | 1,000                      | reprovado |
| Entrada ✅: sim                                             | ↑                      | 4310  | −0,011% | −0,019% | −0,034% | −0,056% | −0,153% | 46%           | 1,000                      | reprovado |
| Exaustão: 30–50                                             | contra/a favor do lado | 3161  | 0,021%  | 0,043%  | 0,054%  | 0,060%  | 0,195%  | 52%           | 1,000                      | reprovado |
| Exaustão: 50–70                                             | contra/a favor do lado | 108   | 0,050%  | −0,017% | 0,044%  | 0,031%  | −0,103% | 44%           | 1,000                      | reprovado |
| Exaustão: < 30                                              | contra/a favor do lado | 50869 | 0,002%  | −0,001% | 0,005%  | 0,014%  | 0,164%  | 51%           | 1,000                      | reprovado |
| Divergência hot: sim                                        | ↑                      | 3490  | −0,005% | −0,008% | −0,046% | −0,015% | −0,154% | 47%           | 1,000                      | reprovado |
| Momento: 25 a 50                                            | ↑                      | 10685 | −0,009% | −0,007% | 0,000%  | −0,004% | −0,109% | 46%           | 1,000                      | reprovado |
| Momento: −25 a 25                                           | info                   | 26369 | 0,002%  | 0,000%  | 0,003%  | 0,017%  | −0,161% | 48%           | –                          | info      |
| Momento: −50 a −25                                          | ↓                      | 8424  | −0,011% | −0,011% | 0,002%  | 0,018%  | 0,113%  | 50%           | 1,000                      | reprovado |
| Momento: ≤ −50                                              | ↓                      | 3743  | −0,033% | −0,045% | −0,027% | 0,001%  | 0,127%  | 50%           | 1,000                      | reprovado |
| Momento: ≥ 50                                               | ↑                      | 4918  | −0,039% | −0,030% | −0,079% | −0,058% | −0,027% | 44%           | 1,000                      | reprovado |
| Tendência: 25 a 50                                          | ↑                      | 4290  | 0,008%  | −0,001% | −0,005% | 0,002%  | −0,074% | 48%           | 1,000                      | reprovado |
| Tendência: −25 a 25                                         | info                   | 29366 | −0,000% | 0,006%  | 0,005%  | −0,002% | −0,045% | 48%           | –                          | info      |
| Tendência: −50 a −25                                        | ↓                      | 2929  | 0,007%  | −0,005% | −0,007% | −0,019% | 0,072%  | 52%           | 1,000                      | reprovado |
| Tendência: ≤ −50                                            | ↓                      | 8094  | 0,015%  | 0,035%  | 0,047%  | 0,072%  | 0,181%  | 53%           | 1,000                      | reprovado |
| Tendência: ≥ 50                                             | ↑                      | 9460  | 0,000%  | −0,004% | 0,002%  | −0,003% | −0,076% | 47%           | 1,000                      | reprovado |
| Estado: Atenção                                             | info                   | 2589  | −0,004% | −0,000% | −0,010% | 0,016%  | −0,064% | 47%           | –                          | info      |
| Estado: Correção                                            | contra/a favor do lado | 3198  | 0,006%  | 0,002%  | 0,022%  | 0,038%  | 0,129%  | 51%           | 1,000                      | reprovado |
| Estado: Deterioração                                        | contra/a favor do lado | 3513  | 0,002%  | −0,012% | −0,017% | 0,017%  | 0,181%  | 51%           | 1,000                      | reprovado |
| Estado: Normal                                              | info                   | 9087  | 0,001%  | 0,000%  | −0,009% | −0,018% | −0,150% | 48%           | –                          | info      |
| Estado: Normalização                                        | contra/a favor do lado | 8782  | 0,012%  | 0,006%  | −0,014% | −0,006% | 0,138%  | 50%           | 1,000                      | reprovado |
| Estado: Recuperação                                         | contra/a favor do lado | 1563  | −0,024% | −0,025% | −0,029% | −0,014% | 0,022%  | 46%           | 1,000                      | reprovado |
| Estado: Retomada                                            | contra/a favor do lado | 3646  | −0,002% | −0,022% | −0,041% | −0,074% | −0,150% | 46%           | 1,000                      | reprovado |
| Estado: Possível reversão                                   | contra/a favor do lado | 1089  | −0,002% | −0,019% | −0,011% | −0,034% | −0,023% | 52%           | 1,000                      | reprovado |
| O que fazer sem a trava: Aguardar                           | info                   | 4880  | −0,002% | 0,007%  | 0,002%  | −0,016% | −0,169% | 47%           | –                          | info      |
| O que fazer sem a trava: Aguardar o recuo                   | info                   | 1552  | −0,004% | 0,012%  | 0,005%  | −0,025% | −0,048% | 50%           | –                          | info      |
| O que fazer sem a trava: Bom ponto de entrada               | ↑                      | 2159  | −0,011% | −0,033% | −0,057% | −0,064% | −0,178% | 44%           | 1,000                      | reprovado |
| O que fazer sem a trava: Comprar no recuo                   | ↑                      | 673   | −0,009% | −0,035% | −0,066% | −0,051% | 0,061%  | 44%           | 1,000                      | reprovado |
| O que fazer sem a trava: Comprar: alta confirmada           | ↑                      | 4115  | −0,008% | 0,005%  | −0,012% | 0,015%  | 0,050%  | 48%           | 1,000                      | reprovado |
| O que fazer sem a trava: Entrar ou recompor                 | ↑                      | 1316  | −0,028% | −0,030% | −0,012% | −0,004% | −0,018% | 45%           | 1,000                      | reprovado |
| O que fazer sem a trava: Manter                             | info                   | 10591 | −0,004% | −0,011% | 0,014%  | 0,007%  | −0,153% | 48%           | –                          | info      |
| O que fazer sem a trava: Não comprar                        | info                   | 8054  | 0,003%  | 0,017%  | 0,001%  | −0,002% | −0,120% | 49%           | –                          | info      |
| O que fazer sem a trava: Não comprar agora                  | info                   | 1709  | −0,026% | −0,032% | −0,036% | −0,036% | −0,048% | 47%           | –                          | info      |
| O que fazer sem a trava: Reduzir no repique                 | ↓                      | 2103  | 0,014%  | 0,022%  | 0,055%  | 0,052%  | 0,145%  | 54%           | 1,000                      | reprovado |
| O que fazer sem a trava: Reduzir posição                    | ↓                      | 3198  | −0,008% | 0,018%  | 0,049%  | 0,055%  | 0,251%  | 53%           | 1,000                      | reprovado |
| O que fazer sem a trava: Subir o stop                       | ↓                      | 2203  | −0,013% | −0,021% | −0,034% | −0,069% | −0,052% | 50%           | 1,000                      | reprovado |
| O que fazer (tela, com trava): Aguardar                     | info                   | 4880  | −0,002% | 0,007%  | 0,002%  | −0,016% | −0,169% | 47%           | –                          | info      |
| O que fazer (tela, com trava): Aguardar o recuo             | info                   | 1552  | −0,004% | 0,012%  | 0,005%  | −0,025% | −0,048% | 50%           | –                          | info      |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | info                   | 1248  | 0,054%  | 0,049%  | 0,038%  | 0,073%  | 0,053%  | 51%           | –                          | info      |
| O que fazer (tela, com trava): Bom ponto de entrada         | ↑                      | 2153  | −0,011% | −0,033% | −0,056% | −0,067% | −0,180% | 44%           | 1,000                      | reprovado |
| O que fazer (tela, com trava): Comprar no recuo             | ↑                      | 670   | −0,003% | −0,028% | −0,055% | −0,050% | 0,082%  | 45%           | 1,000                      | reprovado |
| O que fazer (tela, com trava): Comprar: alta confirmada     | ↑                      | 4638  | −0,010% | 0,008%  | −0,009% | 0,026%  | 0,050%  | 48%           | 1,000                      | reprovado |
| O que fazer (tela, com trava): Entrar ou recompor           | ↑                      | 1332  | −0,023% | −0,024% | 0,002%  | 0,016%  | 0,033%  | 45%           | 1,000                      | reprovado |
| O que fazer (tela, com trava): Manter                       | info                   | 10591 | −0,004% | −0,011% | 0,014%  | 0,007%  | −0,153% | 48%           | –                          | info      |
| O que fazer (tela, com trava): Não comprar                  | info                   | 8054  | 0,003%  | 0,017%  | 0,001%  | −0,002% | −0,120% | 49%           | –                          | info      |
| O que fazer (tela, com trava): Não comprar agora            | info                   | 1709  | −0,026% | −0,032% | −0,036% | −0,036% | −0,048% | 47%           | –                          | info      |
| O que fazer (tela, com trava): Reduzir no repique           | ↓                      | 2103  | 0,014%  | 0,022%  | 0,055%  | 0,052%  | 0,145%  | 54%           | 1,000                      | reprovado |
| O que fazer (tela, com trava): Reduzir posição              | ↓                      | 3198  | −0,008% | 0,018%  | 0,049%  | 0,055%  | 0,251%  | 53%           | 1,000                      | reprovado |
| O que fazer (tela, com trava): Subir o stop                 | ↓                      | 2203  | −0,013% | −0,021% | −0,034% | −0,069% | −0,052% | 50%           | 1,000                      | reprovado |
| Trava do preço: compra que a trava virou Aguardar           | ↑                      | 1248  | 0,054%  | 0,049%  | 0,038%  | 0,073%  | 0,053%  | 51%           | 1,000                      | reprovado |

## Por sessão (60 min, excesso e n)

| Indicação                                                   | Pré            | Pregão         | Pós            |
| ----------------------------------------------------------- | -------------- | -------------- | -------------- |
| Composto: 25 a 50                                           | −0,011% (953)  | −0,024% (1252) | −0,140% (399)  |
| Composto: −25 a 25                                          | 0,012% (3308)  | −0,008% (4174) | 0,019% (1905)  |
| Composto: −50 a −25                                         | 0,047% (932)   | 0,079% (1306)  | −0,047% (461)  |
| Composto: ≤ −50                                             | 0,006% (481)   | 0,019% (712)   | −0,033% (183)  |
| Composto: ≥ 50                                              | 0,010% (648)   | −0,005% (700)  | −0,131% (147)  |
| Correção: 30–50                                             | −0,031% (363)  | −0,048% (1099) | −0,173% (391)  |
| Correção: 50–70                                             | 0,305% (5)     | 0,028% (52)    | −0,381% (22)   |
| Correção: < 30                                              | 0,001% (4631)  | 0,011% (5712)  | −0,020% (2383) |
| Entrada ✅: sim                                             | −0,024% (882)  | −0,045% (1031) | −0,052% (384)  |
| Exaustão: 30–50                                             | 0,028% (688)   | 0,087% (1003)  | 0,073% (223)   |
| Exaustão: 50–70                                             | −0,102% (31)   | 0,169% (63)    | −0,627% (5)    |
| Exaustão: < 30                                              | 0,000% (4559)  | 0,010% (5753)  | −0,014% (2473) |
| Divergência hot: sim                                        | −0,038% (1209) | −0,054% (1388) | −0,035% (480)  |
| Momento: 25 a 50                                            | 0,010% (2078)  | −0,019% (2598) | 0,009% (918)   |
| Momento: −25 a 25                                           | 0,004% (3404)  | −0,003% (4526) | 0,002% (1997)  |
| Momento: −50 a −25                                          | −0,016% (1847) | 0,024% (2480)  | −0,034% (861)  |
| Momento: ≤ −50                                              | −0,004% (1054) | −0,007% (1248) | −0,143% (391)  |
| Momento: ≥ 50                                               | −0,027% (1326) | −0,055% (1375) | −0,278% (421)  |
| Tendência: 25 a 50                                          | 0,003% (544)   | −0,013% (744)  | −0,008% (249)  |
| Tendência: −25 a 25                                         | 0,020% (2715)  | −0,009% (3312) | 0,020% (1526)  |
| Tendência: −50 a −25                                        | 0,015% (517)   | −0,023% (761)  | −0,013% (235)  |
| Tendência: ≤ −50                                            | 0,047% (991)   | 0,061% (1439)  | −0,031% (508)  |
| Tendência: ≥ 50                                             | 0,011% (964)   | −0,019% (1153) | −0,058% (332)  |
| Estado: Atenção                                             | 0,020% (817)   | −0,029% (1045) | −0,020% (280)  |
| Estado: Correção                                            | 0,043% (800)   | 0,021% (1180)  | −0,003% (484)  |
| Estado: Deterioração                                        | −0,005% (1246) | −0,024% (1546) | 0,022% (388)   |
| Estado: Normal                                              | −0,010% (2377) | −0,016% (3029) | −0,006% (1206) |
| Estado: Normalização                                        | −0,035% (2137) | −0,007% (2978) | −0,001% (1217) |
| Estado: Recuperação                                         | −0,063% (368)  | −0,023% (583)  | 0,001% (332)   |
| Estado: Retomada                                            | −0,059% (898)  | −0,030% (1540) | −0,008% (340)  |
| Estado: Possível reversão                                   | −0,011% (413)  | −0,009% (476)  | −0,019% (133)  |
| O que fazer sem a trava: Aguardar                           | −0,014% (1446) | 0,005% (1829)  | 0,001% (497)   |
| O que fazer sem a trava: Aguardar o recuo                   | 0,038% (394)   | −0,027% (535)  | 0,001% (213)   |
| O que fazer sem a trava: Bom ponto de entrada               | −0,061% (477)  | −0,054% (558)  | −0,072% (194)  |
| O que fazer sem a trava: Comprar no recuo                   | −0,101% (152)  | −0,076% (227)  | −0,002% (116)  |
| O que fazer sem a trava: Comprar: alta confirmada           | 0,014% (1114)  | −0,031% (1256) | 0,012% (509)   |
| O que fazer sem a trava: Entrar ou recompor                 | 0,032% (295)   | −0,017% (553)  | −0,112% (101)  |
| O que fazer sem a trava: Manter                             | 0,046% (2318)  | −0,005% (3113) | −0,003% (1263) |
| O que fazer sem a trava: Não comprar                        | −0,002% (1838) | −0,006% (2470) | 0,032% (1083)  |
| O que fazer sem a trava: Não comprar agora                  | −0,000% (551)  | −0,032% (589)  | −0,213% (157)  |
| O que fazer sem a trava: Reduzir no repique                 | 0,106% (539)   | 0,046% (798)   | −0,012% (347)  |
| O que fazer sem a trava: Reduzir posição                    | 0,091% (884)   | 0,028% (1293)  | −0,040% (340)  |
| O que fazer sem a trava: Subir o stop                       | −0,031% (727)  | −0,047% (899)  | 0,074% (217)   |
| O que fazer (tela, com trava): Aguardar                     | −0,014% (1446) | 0,005% (1829)  | 0,001% (497)   |
| O que fazer (tela, com trava): Aguardar o recuo             | 0,038% (394)   | −0,027% (535)  | 0,001% (213)   |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | −0,024% (257)  | 0,069% (542)   | 0,003% (125)   |
| O que fazer (tela, com trava): Bom ponto de entrada         | −0,061% (477)  | −0,052% (553)  | −0,072% (194)  |
| O que fazer (tela, com trava): Comprar no recuo             | −0,090% (149)  | −0,061% (225)  | −0,001% (118)  |
| O que fazer (tela, com trava): Comprar: alta confirmada     | 0,001% (1152)  | −0,020% (1326) | −0,014% (548)  |
| O que fazer (tela, com trava): Entrar ou recompor           | 0,043% (288)   | −0,012% (537)  | −0,051% (101)  |
| O que fazer (tela, com trava): Manter                       | 0,046% (2318)  | −0,005% (3113) | −0,003% (1263) |
| O que fazer (tela, com trava): Não comprar                  | −0,002% (1838) | −0,006% (2470) | 0,032% (1083)  |
| O que fazer (tela, com trava): Não comprar agora            | −0,000% (551)  | −0,032% (589)  | −0,213% (157)  |
| O que fazer (tela, com trava): Reduzir no repique           | 0,106% (539)   | 0,046% (798)   | −0,012% (347)  |
| O que fazer (tela, com trava): Reduzir posição              | 0,091% (884)   | 0,028% (1293)  | −0,040% (340)  |
| O que fazer (tela, com trava): Subir o stop                 | −0,031% (727)  | −0,047% (899)  | 0,074% (217)   |
| Trava do preço: compra que a trava virou Aguardar           | −0,024% (257)  | 0,069% (542)   | 0,003% (125)   |

## Atraso

Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.

| Indicação                                               | Sessão | n    | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE  | MAE  | Tardio |
| ------------------------------------------------------- | ------ | ---- | ---------------- | ------------- | ---------- | ---- | ---- | ------ |
| Entrada ✅: sim                                         | todas  | 4310 | 85%              | 10            | 45         | 3,26 | 4,24 | 42%    |
| Entrada ✅: sim                                         | pré    | 1592 | 95%              | 15            | 65         | 4,24 | 5,02 | 46%    |
| Entrada ✅: sim                                         | pregão | 1889 | 89%              | 10            | 45         | 2,83 | 4,17 | 43%    |
| Entrada ✅: sim                                         | pós    | 829  | 55%              | 15            | 25         | 2,34 | 2,85 | 32%    |
| Divergência hot: sim                                    | todas  | 3490 | 86%              | 10            | 45         | 2,75 | 3,10 | 30%    |
| Divergência hot: sim                                    | pré    | 1338 | 94%              | 15            | 55         | 3,17 | 3,55 | 34%    |
| Divergência hot: sim                                    | pregão | 1550 | 89%              | 10            | 40         | 2,49 | 2,84 | 30%    |
| Divergência hot: sim                                    | pós    | 602  | 60%              | 15            | 30         | 2,47 | 2,75 | 25%    |
| Estado: Correção                                        | todas  | 3198 | 88%              | 10            | 50         | 3,61 | 3,32 | 26%    |
| Estado: Correção                                        | pré    | 971  | 97%              | 10            | 70         | 4,71 | 4,27 | 31%    |
| Estado: Correção                                        | pregão | 1533 | 91%              | 10            | 50         | 3,22 | 3,05 | 27%    |
| Estado: Correção                                        | pós    | 694  | 68%              | 10            | 30         | 2,89 | 2,53 | 17%    |
| Estado: Deterioração                                    | todas  | 3513 | 91%              | 10            | 60         | 3,65 | 3,31 | 20%    |
| Estado: Deterioração                                    | pré    | 1377 | 97%              | 10            | 75         | 4,54 | 4,12 | 22%    |
| Estado: Deterioração                                    | pregão | 1677 | 90%              | 10            | 55         | 3,02 | 2,69 | 20%    |
| Estado: Deterioração                                    | pós    | 459  | 75%              | 10            | 30         | 3,26 | 3,13 | 16%    |
| Estado: Normalização                                    | todas  | 8782 | 88%              | 10            | 55         | 3,45 | 3,04 | 17%    |
| Estado: Normalização                                    | pré    | 2806 | 97%              | 15            | 75         | 3,83 | 3,52 | 20%    |
| Estado: Normalização                                    | pregão | 4158 | 91%              | 10            | 55         | 3,16 | 2,66 | 17%    |
| Estado: Normalização                                    | pós    | 1818 | 69%              | 15            | 30         | 3,51 | 3,17 | 12%    |
| Estado: Recuperação                                     | todas  | 1563 | 83%              | 15            | 45         | 3,06 | 3,90 | 16%    |
| Estado: Recuperação                                     | pré    | 427  | 93%              | 15            | 60         | 4,49 | 5,50 | 18%    |
| Estado: Recuperação                                     | pregão | 696  | 89%              | 10            | 50         | 2,70 | 3,30 | 18%    |
| Estado: Recuperação                                     | pós    | 440  | 64%              | 15            | 30         | 2,22 | 3,26 | 11%    |
| Estado: Retomada                                        | todas  | 3646 | 89%              | 10            | 45         | 3,33 | 3,70 | 22%    |
| Estado: Retomada                                        | pré    | 1139 | 95%              | 10            | 70         | 4,58 | 5,15 | 23%    |
| Estado: Retomada                                        | pregão | 2035 | 89%              | 10            | 45         | 2,72 | 3,15 | 22%    |
| Estado: Retomada                                        | pós    | 472  | 74%              | 10            | 20         | 3,00 | 2,50 | 21%    |
| Estado: Possível reversão                               | todas  | 1089 | 92%              | 10            | 50         | 2,88 | 2,80 | 31%    |
| Estado: Possível reversão                               | pré    | 427  | 97%              | 20            | 60         | 3,19 | 2,84 | 35%    |
| Estado: Possível reversão                               | pregão | 516  | 93%              | 5             | 45         | 2,64 | 2,73 | 29%    |
| Estado: Possível reversão                               | pós    | 146  | 75%              | 10            | 30         | 2,82 | 2,88 | 34%    |
| O que fazer sem a trava: Bom ponto de entrada           | todas  | 2159 | 84%              | 10            | 40         | 3,50 | 4,69 | 41%    |
| O que fazer sem a trava: Bom ponto de entrada           | pré    | 777  | 94%              | 10            | 60         | 4,30 | 5,26 | 43%    |
| O que fazer sem a trava: Bom ponto de entrada           | pregão | 976  | 89%              | 10            | 40         | 3,05 | 4,56 | 42%    |
| O que fazer sem a trava: Bom ponto de entrada           | pós    | 406  | 55%              | 15            | 20         | 3,02 | 3,91 | 34%    |
| O que fazer sem a trava: Comprar no recuo               | todas  | 673  | 83%              | 10            | 45         | 3,32 | 5,14 | 9%     |
| O que fazer sem a trava: Comprar no recuo               | pré    | 195  | 94%              | 10            | 65         | 4,45 | 5,64 | 10%    |
| O que fazer sem a trava: Comprar no recuo               | pregão | 302  | 88%              | 10            | 45         | 3,23 | 4,73 | 11%    |
| O que fazer sem a trava: Comprar no recuo               | pós    | 176  | 62%              | 15            | 30         | 2,21 | 5,32 | 4%     |
| O que fazer sem a trava: Comprar: alta confirmada       | todas  | 4115 | 86%              | 10            | 45         | 3,09 | 3,40 | 32%    |
| O que fazer sem a trava: Comprar: alta confirmada       | pré    | 1524 | 94%              | 15            | 65         | 3,60 | 4,17 | 35%    |
| O que fazer sem a trava: Comprar: alta confirmada       | pregão | 1785 | 89%              | 10            | 40         | 2,81 | 3,25 | 33%    |
| O que fazer sem a trava: Comprar: alta confirmada       | pós    | 806  | 62%              | 15            | 35         | 2,76 | 2,24 | 26%    |
| O que fazer sem a trava: Entrar ou recompor             | todas  | 1316 | 87%              | 10            | 45         | 3,14 | 4,24 | 45%    |
| O que fazer sem a trava: Entrar ou recompor             | pré    | 398  | 95%              | 10            | 70         | 4,93 | 4,94 | 46%    |
| O que fazer sem a trava: Entrar ou recompor             | pregão | 749  | 87%              | 10            | 40         | 2,39 | 4,28 | 44%    |
| O que fazer sem a trava: Entrar ou recompor             | pós    | 169  | 67%              | 10            | 20         | 2,24 | 2,37 | 46%    |
| O que fazer sem a trava: Reduzir no repique             | todas  | 2103 | 89%              | 10            | 50         | 3,28 | 3,17 | 10%    |
| O que fazer sem a trava: Reduzir no repique             | pré    | 632  | 97%              | 10            | 70         | 4,31 | 3,90 | 8%     |
| O que fazer sem a trava: Reduzir no repique             | pregão | 1003 | 91%              | 10            | 50         | 3,03 | 3,08 | 12%    |
| O que fazer sem a trava: Reduzir no repique             | pós    | 468  | 74%              | 15            | 35         | 2,36 | 2,34 | 9%     |
| O que fazer sem a trava: Reduzir posição                | todas  | 3198 | 90%              | 10            | 55         | 3,28 | 3,20 | 45%    |
| O que fazer sem a trava: Reduzir posição                | pré    | 1079 | 98%              | 15            | 80         | 4,47 | 3,87 | 47%    |
| O que fazer sem a trava: Reduzir posição                | pregão | 1681 | 90%              | 10            | 50         | 2,64 | 2,76 | 42%    |
| O que fazer sem a trava: Reduzir posição                | pós    | 438  | 72%              | 10            | 30         | 2,77 | 3,28 | 48%    |
| O que fazer sem a trava: Subir o stop                   | todas  | 2203 | 90%              | 10            | 55         | 3,56 | 3,35 | 33%    |
| O que fazer sem a trava: Subir o stop                   | pré    | 852  | 97%              | 10            | 65         | 4,54 | 4,33 | 35%    |
| O que fazer sem a trava: Subir o stop                   | pregão | 1061 | 90%              | 10            | 50         | 2,92 | 2,62 | 34%    |
| O que fazer sem a trava: Subir o stop                   | pós    | 290  | 70%              | 10            | 25         | 3,02 | 3,17 | 23%    |
| O que fazer (tela, com trava): Bom ponto de entrada     | todas  | 2153 | 84%              | 10            | 40         | 3,51 | 4,70 | 41%    |
| O que fazer (tela, com trava): Bom ponto de entrada     | pré    | 777  | 94%              | 10            | 60         | 4,30 | 5,26 | 43%    |
| O que fazer (tela, com trava): Bom ponto de entrada     | pregão | 970  | 89%              | 10            | 40         | 3,06 | 4,57 | 43%    |
| O que fazer (tela, com trava): Bom ponto de entrada     | pós    | 406  | 55%              | 15            | 20         | 3,02 | 3,91 | 34%    |
| O que fazer (tela, com trava): Comprar no recuo         | todas  | 670  | 83%              | 10            | 45         | 3,34 | 5,15 | 9%     |
| O que fazer (tela, com trava): Comprar no recuo         | pré    | 193  | 95%              | 10            | 65         | 4,47 | 5,69 | 10%    |
| O que fazer (tela, com trava): Comprar no recuo         | pregão | 299  | 88%              | 10            | 45         | 3,27 | 4,73 | 11%    |
| O que fazer (tela, com trava): Comprar no recuo         | pós    | 178  | 62%              | 10            | 30         | 2,19 | 5,26 | 4%     |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas  | 4638 | 86%              | 10            | 45         | 3,01 | 3,25 | 31%    |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré    | 1663 | 94%              | 15            | 65         | 3,63 | 4,08 | 34%    |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 2064 | 89%              | 10            | 45         | 2,67 | 3,02 | 31%    |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós    | 911  | 62%              | 15            | 35         | 2,63 | 2,22 | 25%    |
| O que fazer (tela, com trava): Entrar ou recompor       | todas  | 1332 | 87%              | 10            | 45         | 3,13 | 4,18 | 45%    |
| O que fazer (tela, com trava): Entrar ou recompor       | pré    | 396  | 95%              | 10            | 65         | 4,97 | 4,93 | 46%    |
| O que fazer (tela, com trava): Entrar ou recompor       | pregão | 765  | 87%              | 10            | 45         | 2,36 | 4,20 | 44%    |
| O que fazer (tela, com trava): Entrar ou recompor       | pós    | 171  | 68%              | 10            | 20         | 2,28 | 2,30 | 47%    |
| O que fazer (tela, com trava): Reduzir no repique       | todas  | 2103 | 89%              | 10            | 50         | 3,28 | 3,17 | 10%    |
| O que fazer (tela, com trava): Reduzir no repique       | pré    | 632  | 97%              | 10            | 70         | 4,31 | 3,90 | 8%     |
| O que fazer (tela, com trava): Reduzir no repique       | pregão | 1003 | 91%              | 10            | 50         | 3,03 | 3,08 | 12%    |
| O que fazer (tela, com trava): Reduzir no repique       | pós    | 468  | 74%              | 15            | 35         | 2,36 | 2,34 | 9%     |
| O que fazer (tela, com trava): Reduzir posição          | todas  | 3198 | 90%              | 10            | 55         | 3,28 | 3,20 | 45%    |
| O que fazer (tela, com trava): Reduzir posição          | pré    | 1079 | 98%              | 15            | 80         | 4,47 | 3,87 | 47%    |
| O que fazer (tela, com trava): Reduzir posição          | pregão | 1681 | 90%              | 10            | 50         | 2,64 | 2,76 | 42%    |
| O que fazer (tela, com trava): Reduzir posição          | pós    | 438  | 72%              | 10            | 30         | 2,77 | 3,28 | 48%    |
| O que fazer (tela, com trava): Subir o stop             | todas  | 2203 | 90%              | 10            | 55         | 3,56 | 3,35 | 33%    |
| O que fazer (tela, com trava): Subir o stop             | pré    | 852  | 97%              | 10            | 65         | 4,54 | 4,33 | 35%    |
| O que fazer (tela, com trava): Subir o stop             | pregão | 1061 | 90%              | 10            | 50         | 2,92 | 2,62 | 34%    |
| O que fazer (tela, com trava): Subir o stop             | pós    | 290  | 70%              | 10            | 25         | 3,02 | 3,17 | 23%    |
| Trava do preço: compra que a trava virou Aguardar       | todas  | 1248 | 89%              | 10            | 50         | 2,41 | 2,44 | 17%    |
| Trava do preço: compra que a trava virou Aguardar       | pré    | 327  | 93%              | 10            | 65         | 3,59 | 3,57 | 18%    |
| Trava do preço: compra que a trava virou Aguardar       | pregão | 738  | 90%              | 10            | 45         | 2,01 | 2,18 | 14%    |
| Trava do preço: compra que a trava virou Aguardar       | pós    | 183  | 76%              | 10            | 35         | 1,92 | 1,49 | 26%    |

## Incoerência: comprar com preço caindo

Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar "alta confirmada" com o preço caindo no pós). Excesso em 30 e 60 min.

| Indicação                                               | Sessão | % incoerentes | Incoerentes 30 min        | Coerentes 30 min           | Incoerentes 60 min        | Coerentes 60 min           |
| ------------------------------------------------------- | ------ | ------------- | ------------------------- | -------------------------- | ------------------------- | -------------------------- |
| O que fazer sem a trava: Bom ponto de entrada           | todas  | 5%            | 0,039% (82, acerto 57%)   | −0,039% (1313, acerto 42%) | 0,008% (64, acerto 55%)   | −0,071% (1063, acerto 44%) |
| O que fazer sem a trava: Bom ponto de entrada           | pré    | 4%            | −0,008% (22, acerto 59%)  | −0,043% (455, acerto 44%)  | 0,030% (17, acerto 71%)   | −0,092% (388, acerto 44%)  |
| O que fazer sem a trava: Bom ponto de entrada           | pregão | 6%            | 0,042% (48, acerto 52%)   | −0,021% (627, acerto 42%)  | −0,037% (41, acerto 49%)  | −0,055% (517, acerto 45%)  |
| O que fazer sem a trava: Bom ponto de entrada           | pós    | 5%            | 0,090% (14, acerto 64%)   | −0,073% (249, acerto 38%)  | −0,032% (12, acerto 42%)  | −0,076% (180, acerto 39%)  |
| O que fazer sem a trava: Comprar no recuo               | todas  | 9%            | −0,035% (52, acerto 60%)  | −0,035% (492, acerto 45%)  | −0,156% (47, acerto 43%)  | −0,054% (433, acerto 45%)  |
| O que fazer sem a trava: Comprar no recuo               | pré    | 13%           | 0,050% (22, acerto 68%)   | −0,001% (132, acerto 46%)  | −0,237% (22, acerto 41%)  | −0,070% (116, acerto 46%)  |
| O que fazer sem a trava: Comprar no recuo               | pregão | 9%            | −0,159% (24, acerto 46%)  | −0,064% (225, acerto 41%)  | −0,114% (22, acerto 36%)  | −0,072% (205, acerto 43%)  |
| O que fazer sem a trava: Comprar no recuo               | pós    | 6%            | 0,130% (7, acerto 86%)    | −0,020% (135, acerto 50%)  | 0,058% (4, acerto 75%)    | −0,004% (112, acerto 49%)  |
| O que fazer sem a trava: Comprar: alta confirmada       | todas  | 9%            | 0,083% (302, acerto 54%)  | −0,005% (2811, acerto 48%) | 0,084% (234, acerto 49%)  | −0,023% (2338, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada       | pré    | 10%           | 0,087% (108, acerto 48%)  | 0,020% (934, acerto 48%)   | −0,046% (93, acerto 42%)  | 0,023% (771, acerto 50%)   |
| O que fazer sem a trava: Comprar: alta confirmada       | pregão | 10%           | 0,088% (157, acerto 55%)  | −0,017% (1311, acerto 49%) | 0,165% (121, acerto 50%)  | −0,052% (1135, acerto 48%) |
| O que fazer sem a trava: Comprar: alta confirmada       | pós    | 6%            | 0,077% (39, acerto 67%)   | −0,019% (586, acerto 44%)  | 0,141% (31, acerto 65%)   | 0,004% (477, acerto 48%)   |
| O que fazer sem a trava: Entrar ou recompor             | todas  | 7%            | −0,029% (71, acerto 52%)  | −0,032% (1006, acerto 45%) | 0,012% (59, acerto 54%)   | −0,015% (852, acerto 45%)  |
| O que fazer sem a trava: Entrar ou recompor             | pré    | 6%            | 0,034% (17, acerto 53%)   | 0,017% (299, acerto 48%)   | 0,055% (16, acerto 56%)   | 0,029% (259, acerto 44%)   |
| O que fazer sem a trava: Entrar ou recompor             | pregão | 8%            | 0,001% (51, acerto 47%)   | −0,048% (596, acerto 45%)  | 0,055% (45, acerto 44%)   | −0,024% (508, acerto 46%)  |
| O que fazer sem a trava: Entrar ou recompor             | pós    | 7%            | −0,483% (8, acerto 63%)   | −0,086% (117, acerto 37%)  | −0,729% (6, acerto 67%)   | −0,073% (95, acerto 40%)   |
| O que fazer (tela, com trava): Bom ponto de entrada     | todas  | 5%            | 0,015% (81, acerto 57%)   | −0,038% (1309, acerto 42%) | −0,003% (63, acerto 54%)  | −0,069% (1059, acerto 44%) |
| O que fazer (tela, com trava): Bom ponto de entrada     | pré    | 4%            | −0,008% (22, acerto 59%)  | −0,043% (455, acerto 44%)  | 0,030% (17, acerto 71%)   | −0,092% (388, acerto 44%)  |
| O que fazer (tela, com trava): Bom ponto de entrada     | pregão | 6%            | 0,001% (47, acerto 51%)   | −0,017% (623, acerto 42%)  | −0,055% (40, acerto 48%)  | −0,052% (513, acerto 45%)  |
| O que fazer (tela, com trava): Bom ponto de entrada     | pós    | 5%            | 0,090% (14, acerto 64%)   | −0,073% (249, acerto 38%)  | −0,032% (12, acerto 42%)  | −0,076% (180, acerto 39%)  |
| O que fazer (tela, com trava): Comprar no recuo         | todas  | 8%            | 0,032% (44, acerto 61%)   | −0,034% (495, acerto 45%)  | −0,110% (39, acerto 44%)  | −0,047% (435, acerto 45%)  |
| O que fazer (tela, com trava): Comprar no recuo         | pré    | 12%           | 0,122% (19, acerto 68%)   | −0,001% (132, acerto 46%)  | −0,188% (19, acerto 37%)  | −0,070% (116, acerto 46%)  |
| O que fazer (tela, com trava): Comprar no recuo         | pregão | 7%            | −0,095% (19, acerto 47%)  | −0,059% (228, acerto 41%)  | −0,066% (17, acerto 41%)  | −0,061% (208, acerto 44%)  |
| O que fazer (tela, com trava): Comprar no recuo         | pós    | 6%            | 0,130% (7, acerto 86%)    | −0,019% (136, acerto 50%)  | 0,058% (4, acerto 75%)    | −0,003% (114, acerto 48%)  |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas  | 12%           | 0,064% (401, acerto 54%)  | 0,000% (2985, acerto 48%)  | 0,077% (284, acerto 48%)  | −0,020% (2428, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré    | 12%           | 0,028% (130, acerto 48%)  | 0,025% (991, acerto 48%)   | −0,093% (102, acerto 40%) | 0,011% (800, acerto 49%)   |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 14%           | 0,087% (216, acerto 56%)  | −0,001% (1397, acerto 49%) | 0,142% (150, acerto 47%)  | −0,040% (1176, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós    | 8%            | 0,072% (57, acerto 61%)   | −0,036% (623, acerto 43%)  | 0,035% (48, acerto 60%)   | −0,018% (499, acerto 47%)  |
| O que fazer (tela, com trava): Entrar ou recompor       | todas  | 6%            | 0,039% (53, acerto 53%)   | −0,029% (1004, acerto 45%) | 0,098% (45, acerto 58%)   | −0,006% (845, acerto 45%)  |
| O que fazer (tela, com trava): Entrar ou recompor       | pré    | 4%            | 0,099% (12, acerto 58%)   | 0,013% (300, acerto 48%)   | 0,118% (11, acerto 64%)   | 0,036% (259, acerto 44%)   |
| O que fazer (tela, com trava): Entrar ou recompor       | pregão | 7%            | 0,041% (41, acerto 49%)   | −0,044% (594, acerto 45%)  | 0,043% (37, acerto 46%)   | −0,016% (500, acerto 46%)  |
| O que fazer (tela, com trava): Entrar ou recompor       | pós    | 6%            | 0,035% (6, acerto 67%)    | −0,075% (119, acerto 36%)  | 0,213% (4, acerto 75%)    | −0,062% (97, acerto 39%)   |
| O que fazer sem a trava: Reduzir no repique             | todas  | 64%           | 0,033% (1192, acerto 55%) | 0,010% (626, acerto 50%)   | 0,051% (1061, acerto 53%) | 0,065% (499, acerto 56%)   |
| O que fazer sem a trava: Reduzir no repique             | pré    | 74%           | 0,060% (376, acerto 56%)  | −0,053% (124, acerto 50%)  | 0,138% (339, acerto 57%)  | 0,049% (106, acerto 58%)   |
| O que fazer sem a trava: Reduzir no repique             | pregão | 64%           | 0,051% (594, acerto 55%)  | 0,045% (327, acerto 51%)   | 0,019% (535, acerto 50%)  | 0,100% (263, acerto 58%)   |
| O que fazer sem a trava: Reduzir no repique             | pós    | 55%           | −0,050% (228, acerto 50%) | −0,014% (177, acerto 47%)  | −0,007% (204, acerto 54%) | −0,016% (142, acerto 49%)  |
| O que fazer sem a trava: Reduzir posição                | todas  | 9%            | −0,044% (245, acerto 51%) | 0,025% (2543, acerto 52%)  | 0,044% (218, acerto 51%)  | 0,059% (2121, acerto 53%)  |
| O que fazer sem a trava: Reduzir posição                | pré    | 8%            | 0,133% (63, acerto 60%)   | 0,035% (821, acerto 54%)   | 0,169% (60, acerto 58%)   | 0,121% (703, acerto 57%)   |
| O que fazer sem a trava: Reduzir posição                | pregão | 11%           | −0,211% (153, acerto 46%) | 0,023% (1375, acerto 53%)  | 0,028% (145, acerto 50%)  | 0,028% (1148, acerto 53%)  |
| O que fazer sem a trava: Reduzir posição                | pós    | 7%            | 0,358% (30, acerto 50%)   | 0,008% (361, acerto 49%)   | −0,203% (28, acerto 39%)  | −0,025% (312, acerto 46%)  |
| O que fazer sem a trava: Subir o stop                   | todas  | 15%           | 0,092% (310, acerto 55%)  | −0,043% (1640, acerto 46%) | 0,069% (297, acerto 53%)  | −0,056% (1496, acerto 49%) |
| O que fazer sem a trava: Subir o stop                   | pré    | 15%           | 0,016% (122, acerto 48%)  | −0,049% (635, acerto 51%)  | −0,036% (120, acerto 53%) | −0,033% (584, acerto 52%)  |
| O que fazer sem a trava: Subir o stop                   | pregão | 15%           | 0,081% (157, acerto 52%)  | −0,037% (803, acerto 44%)  | 0,041% (151, acerto 46%)  | −0,065% (748, acerto 48%)  |
| O que fazer sem a trava: Subir o stop                   | pós    | 13%           | 0,596% (35, acerto 91%)   | −0,037% (211, acerto 41%)  | 0,712% (31, acerto 87%)   | −0,032% (186, acerto 45%)  |
| O que fazer (tela, com trava): Reduzir no repique       | todas  | 64%           | 0,033% (1192, acerto 55%) | 0,010% (626, acerto 50%)   | 0,051% (1061, acerto 53%) | 0,065% (499, acerto 56%)   |
| O que fazer (tela, com trava): Reduzir no repique       | pré    | 74%           | 0,060% (376, acerto 56%)  | −0,053% (124, acerto 50%)  | 0,138% (339, acerto 57%)  | 0,049% (106, acerto 58%)   |
| O que fazer (tela, com trava): Reduzir no repique       | pregão | 64%           | 0,051% (594, acerto 55%)  | 0,045% (327, acerto 51%)   | 0,019% (535, acerto 50%)  | 0,100% (263, acerto 58%)   |
| O que fazer (tela, com trava): Reduzir no repique       | pós    | 55%           | −0,050% (228, acerto 50%) | −0,014% (177, acerto 47%)  | −0,007% (204, acerto 54%) | −0,016% (142, acerto 49%)  |
| O que fazer (tela, com trava): Reduzir posição          | todas  | 9%            | −0,044% (245, acerto 51%) | 0,025% (2543, acerto 52%)  | 0,044% (218, acerto 51%)  | 0,059% (2121, acerto 53%)  |
| O que fazer (tela, com trava): Reduzir posição          | pré    | 8%            | 0,133% (63, acerto 60%)   | 0,035% (821, acerto 54%)   | 0,169% (60, acerto 58%)   | 0,121% (703, acerto 57%)   |
| O que fazer (tela, com trava): Reduzir posição          | pregão | 11%           | −0,211% (153, acerto 46%) | 0,023% (1375, acerto 53%)  | 0,028% (145, acerto 50%)  | 0,028% (1148, acerto 53%)  |
| O que fazer (tela, com trava): Reduzir posição          | pós    | 7%            | 0,358% (30, acerto 50%)   | 0,008% (361, acerto 49%)   | −0,203% (28, acerto 39%)  | −0,025% (312, acerto 46%)  |
| O que fazer (tela, com trava): Subir o stop             | todas  | 15%           | 0,092% (310, acerto 55%)  | −0,043% (1640, acerto 46%) | 0,069% (297, acerto 53%)  | −0,056% (1496, acerto 49%) |
| O que fazer (tela, com trava): Subir o stop             | pré    | 15%           | 0,016% (122, acerto 48%)  | −0,049% (635, acerto 51%)  | −0,036% (120, acerto 53%) | −0,033% (584, acerto 52%)  |
| O que fazer (tela, com trava): Subir o stop             | pregão | 15%           | 0,081% (157, acerto 52%)  | −0,037% (803, acerto 44%)  | 0,041% (151, acerto 46%)  | −0,065% (748, acerto 48%)  |
| O que fazer (tela, com trava): Subir o stop             | pós    | 13%           | 0,596% (35, acerto 91%)   | −0,037% (211, acerto 41%)  | 0,712% (31, acerto 87%)   | −0,032% (186, acerto 45%)  |
| Entrada ✅: sim                                         | todas  | 4%            | −0,055% (132, acerto 52%) | −0,020% (2566, acerto 44%) | −0,058% (101, acerto 52%) | −0,038% (1997, acerto 46%) |
| Entrada ✅: sim                                         | pré    | 3%            | −0,016% (35, acerto 51%)  | −0,010% (910, acerto 48%)  | 0,051% (29, acerto 66%)   | −0,042% (722, acerto 48%)  |
| Entrada ✅: sim                                         | pregão | 5%            | −0,119% (76, acerto 49%)  | −0,014% (1187, acerto 43%) | −0,163% (61, acerto 46%)  | −0,038% (970, acerto 46%)  |
| Entrada ✅: sim                                         | pós    | 4%            | 0,107% (22, acerto 59%)   | −0,055% (509, acerto 36%)  | 0,017% (18, acerto 44%)   | −0,055% (364, acerto 40%)  |
| Divergência hot: sim                                    | todas  | 15%           | 0,053% (448, acerto 48%)  | −0,024% (2465, acerto 47%) | −0,018% (402, acerto 45%) | −0,059% (2234, acerto 48%) |
| Divergência hot: sim                                    | pré    | 13%           | 0,109% (120, acerto 51%)  | 0,009% (805, acerto 47%)   | 0,032% (106, acerto 43%)  | −0,068% (728, acerto 48%)  |
| Divergência hot: sim                                    | pregão | 19%           | 0,055% (278, acerto 47%)  | −0,047% (1200, acerto 48%) | 0,016% (266, acerto 47%)  | −0,070% (1122, acerto 49%) |
| Divergência hot: sim                                    | pós    | 10%           | −0,079% (55, acerto 44%)  | −0,033% (475, acerto 45%)  | −0,143% (51, acerto 41%)  | −0,021% (426, acerto 45%)  |

## O que NÃO foi testado

- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.
- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.
- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).
- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.
- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.
- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).
