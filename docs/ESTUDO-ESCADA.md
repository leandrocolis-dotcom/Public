# Estudo da escada de alta (Watchlist)

Gerado por `scripts/streak-study.mjs` em 2026-12-07. 61 ativos líquidos dos EUA, 60 pregões de barras de 5 min com pré e pós (2026-09-14 a 2026-12-07); treino até 2026-11-09, teste depois. Retorno seguinte em **excesso sobre a média do universo** no mesmo instante, em pontos-base (0,01%), sem custo; t por pregão. Material educacional, não é recomendação.

## Escada 0–5 (todo o período, 1 h à frente)

| Nível | Estrelas atuais | t    | Contra o SPY | t    | Degraus | t    |
| ----- | --------------- | ---- | ------------ | ---- | ------- | ---- |
| 0     | 3.4 (n 26971)   | 2.7  | 3.0          | 2.9  | 2.2     | 1.5  |
| 1     | 0.6 (n 27371)   | 0.9  | 0.3          | 0.4  | 1.3     | 1.4  |
| 2     | -0.5 (n 27895)  | -1.0 | -0.2         | -0.4 | -0.6    | -1.2 |
| 3     | -0.3 (n 26963)  | -0.4 | -1.1         | -2.3 | -1.1    | -1.2 |
| 4     | -0.9 (n 25721)  | -1.2 | -0.9         | -1.2 | 0.1     | 0.1  |
| 5     | -2.9 (n 22186)  | -2.5 | -3.2         | -2.4 | -2.2    | -1.0 |

## Regras (treino × teste)

| Regra                                                     | Base   | n     | 30 min | 1 h   | t 1 h | acerto 1 h | 2 h   | t 2 h | até 16h | t    | dia seguinte | t    |
| --------------------------------------------------------- | ------ | ----- | ------ | ----- | ----- | ---------- | ----- | ----- | ------- | ---- | ------------ | ---- |
| Estrelas atuais = 5★                                      | treino | 15295 | -2.3   | -2.1  | -1.9  | 47%        | 0.1   | 0.1   | 1.7     | 0.4  | 4.5          | 0.7  |
| Estrelas atuais = 5★                                      | teste  | 6891  | -3.1   | -4.4  | -1.6  | 47%        | -3.6  | -1.1  | -3.7    | -0.3 | -10.7        | -1.2 |
| Estrelas atuais ≥ 4★                                      | treino | 32956 | -2.0   | -1.5  | -2.0  | 48%        | -0.1  | -0.1  | 2.0     | 0.6  | 3.2          | 0.6  |
| Estrelas atuais ≥ 4★                                      | teste  | 14951 | -2.8   | -3.0  | -1.6  | 48%        | -2.5  | -1.1  | -2.8    | -0.4 | -8.7         | -1.2 |
| Estrelas atuais ≤ 1★                                      | treino | 36467 | 2.1    | 1.7   | 2.7   | 52%        | 0.3   | 0.2   | -3.0    | -0.8 | -9.8         | -1.7 |
| Estrelas atuais ≤ 1★                                      | teste  | 17875 | 2.1    | 1.6   | 1.5   | 52%        | 3.3   | 1.4   | 5.1     | 0.8  | 8.8          | 1.1  |
| Estrelas contra o SPY = 5★                                | treino | 15968 | -2.6   | -2.1  | -2.0  | 48%        | -0.9  | -0.5  | 0.6     | 0.2  | 4.0          | 0.6  |
| Estrelas contra o SPY = 5★                                | teste  | 7332  | -4.2   | -5.5  | -1.6  | 47%        | -3.7  | -1.1  | -3.6    | -0.4 | -11.2        | -0.9 |
| Degraus (trechos sem sobreposição) = 5                    | treino | 2429  | -2.1   | -2.3  | -0.8  | 49%        | 2.9   | 0.6   | 10.4    | 1.3  | 17.2         | 1.4  |
| Degraus (trechos sem sobreposição) = 5                    | teste  | 1184  | -0.3   | -2.1  | -0.5  | 48%        | -2.8  | -0.4  | -6.7    | -0.4 | -21.2        | -1.3 |
| Degraus ≥ 4                                               | treino | 17034 | -1.2   | 0.4   | 0.3   | 49%        | 3.7   | 1.4   | 6.4     | 1.2  | 8.8          | 1.3  |
| Degraus ≥ 4                                               | teste  | 7519  | -1.3   | -0.6  | -0.3  | 47%        | -3.9  | -1.5  | -1.8    | -0.2 | -15.9        | -1.6 |
| Estrelas com alta > 0,5σ ≥ 4                              | treino | 9622  | -3.4   | -3.1  | -2.2  | 47%        | -0.7  | -0.3  | 3.6     | 0.7  | 4.6          | 0.5  |
| Estrelas com alta > 0,5σ ≥ 4                              | teste  | 4367  | -5.4   | -5.8  | -1.6  | 48%        | -5.7  | -1.2  | -7.7    | -0.8 | -34.3        | -2.2 |
| Eficiência 2 h ≥ 0,4 e alta > 1σ                          | treino | 6483  | -4.5   | -2.9  | -1.2  | 50%        | 0.8   | 0.2   | 4.0     | 0.4  | 18.6         | 1.1  |
| Eficiência 2 h ≥ 0,4 e alta > 1σ                          | teste  | 3041  | -4.0   | -9.5  | -1.2  | 48%        | -9.5  | -1.5  | -12.0   | -0.7 | -54.9        | -1.5 |
| Combinado: contra SPY 5★ + degraus ≥ 4 + eficiência ≥ 0,3 | treino | 4241  | -1.6   | -0.8  | -0.3  | 48%        | 2.1   | 0.4   | 7.1     | 0.8  | 23.1         | 1.6  |
| Combinado: contra SPY 5★ + degraus ≥ 4 + eficiência ≥ 0,3 | teste  | 1831  | -3.2   | -3.8  | -0.7  | 49%        | -1.0  | -0.1  | -0.9    | -0.0 | -32.1        | -1.1 |
| Queda forte (z 2 h < −2) — reversão?                      | treino | 2627  | 1.0    | 1.7   | 0.6   | 51%        | -3.5  | -0.7  | -2.1    | -0.2 | -35.4        | -1.4 |
| Queda forte (z 2 h < −2) — reversão?                      | teste  | 1173  | 3.8    | -1.4  | -0.2  | 53%        | -3.8  | -0.3  | -31.2   | -1.4 | 22.1         | 0.4  |
| Diário em alta (todos os horários)                        | treino | 40540 | 0.2    | 0.5   | 0.4   | 51%        | 1.0   | 0.3   | 5.8     | 0.7  | 2.8          | 0.1  |
| Diário em alta (todos os horários)                        | teste  | 8698  | -0.1   | 0.3   | 0.1   | 51%        | 2.0   | 0.2   | 20.4    | 0.7  | 63.4         | 0.8  |
| Diário em queda (todos os horários)                       | treino | 50669 | -0.7   | -1.3  | -1.0  | 50%        | -2.6  | -1.0  | -12.6   | -1.5 | -15.7        | -0.8 |
| Diário em queda (todos os horários)                       | teste  | 15427 | 0.1    | 0.1   | 0.0   | 49%        | 0.1   | 0.0   | -10.5   | -0.4 | -38.7        | -0.7 |
| Diário em alta + intraday 5★                              | treino | 5952  | -1.7   | -1.4  | -0.7  | 49%        | 1.2   | 0.3   | 6.2     | 0.6  | 2.2          | 0.1  |
| Diário em alta + intraday 5★                              | teste  | 1254  | -1.0   | 3.5   | 0.8   | 50%        | 4.3   | 0.4   | 57.2    | 1.2  | 79.2         | 0.7  |
| Diário em alta + recuo intraday (≤ 1★)                    | treino | 13658 | 1.6    | 1.3   | 1.1   | 52%        | 0.7   | 0.3   | 5.9     | 0.8  | 0.6          | 0.0  |
| Diário em alta + recuo intraday (≤ 1★)                    | teste  | 3183  | 0.7    | -0.1  | -0.0  | 52%        | 0.0   | 0.0   | 6.5     | 0.2  | 56.6         | 0.8  |
| Diário em queda + intraday 5★ (repique)                   | treino | 6974  | -4.5   | -5.9  | -4.1  | 45%        | -6.8  | -2.9  | -14.5   | -1.8 | -17.8        | -1.0 |
| Diário em queda + intraday 5★ (repique)                   | teste  | 2010  | -5.2   | -8.2  | -1.4  | 48%        | -8.8  | -0.9  | -35.4   | -1.2 | -67.2        | -1.0 |
| 5★ + volume ≥ 2x                                          | treino | 667   | -6.2   | -9.9  | -2.9  | 45%        | -8.8  | -1.7  | -13.6   | -1.8 | -29.4        | -1.2 |
| 5★ + volume ≥ 2x                                          | teste  | 107   | -8.9   | -31.8 | -1.5  | 41%        | -39.8 | -1.1  | -35.3   | -2.5 | 44.2         | 1.2  |
| Degraus ≥ 4 + eficiência ≥ 0,4 + volume ≥ 1,5x            | treino | 475   | -6.9   | -17.6 | -2.5  | 46%        | -10.5 | -1.3  | -14.8   | -1.1 | -13.4        | -0.5 |
| Degraus ≥ 4 + eficiência ≥ 0,4 + volume ≥ 1,5x            | teste  | 25    | -29.2  | -36.5 | -1.9  | 32%        | -15.9 | -0.7  | 16.8    | 0.8  | -68.2        | -1.4 |
| Alta > 2σ em 2 h + volume ≥ 2x (rompimento)               | treino | 145   | -13.9  | -13.0 | -1.2  | 40%        | -8.2  | -0.6  | -8.1    | -0.5 | -44.8        | -0.9 |
| Alta > 2σ em 2 h + volume ≥ 2x (rompimento)               | teste  | 1     | –      | –     | –     | –          | –     | –     | –       | –    | –            | –    |

## Por sessão (1 h à frente, teste)

| Regra                                                     | Pré            | t    | Pregão         | t    | Pós            | t    |
| --------------------------------------------------------- | -------------- | ---- | -------------- | ---- | -------------- | ---- |
| Estrelas atuais = 5★                                      | -8.3 (n 1873)  | -1.7 | -2.0 (n 4185)  | -0.4 | -7.8 (n 833)   | -1.9 |
| Estrelas atuais ≥ 4★                                      | -5.6 (n 3882)  | -1.9 | -0.4 (n 8934)  | -0.2 | -6.5 (n 2135)  | -2.4 |
| Estrelas atuais ≤ 1★                                      | 3.0 (n 5361)   | 1.4  | 0.4 (n 9714)   | 0.2  | 6.9 (n 2800)   | 3.4  |
| Estrelas contra o SPY = 5★                                | -8.1 (n 2057)  | -1.5 | -1.4 (n 4270)  | -0.5 | -10.2 (n 1005) | -2.9 |
| Degraus (trechos sem sobreposição) = 5                    | -11.5 (n 266)  | -1.1 | 5.0 (n 804)    | 0.7  | -11.4 (n 114)  | -1.2 |
| Degraus ≥ 4                                               | -3.0 (n 1855)  | -0.7 | -0.9 (n 4770)  | -0.3 | -0.4 (n 894)   | -0.1 |
| Estrelas com alta > 0,5σ ≥ 4                              | -7.8 (n 1212)  | -1.1 | -3.8 (n 2787)  | -0.6 | -24.6 (n 368)  | -2.9 |
| Eficiência 2 h ≥ 0,4 e alta > 1σ                          | -17.4 (n 1318) | -1.6 | -7.4 (n 1589)  | -1.4 | -82.9 (n 134)  | -2.0 |
| Combinado: contra SPY 5★ + degraus ≥ 4 + eficiência ≥ 0,3 | -11.9 (n 586)  | -1.3 | -9.4 (n 1113)  | -0.8 | -13.6 (n 132)  | -1.0 |
| Queda forte (z 2 h < −2) — reversão?                      | -4.2 (n 310)   | -0.3 | -7.8 (n 819)   | -0.7 | 78.4 (n 44)    | 1.2  |
| Diário em alta (todos os horários)                        | -8.3 (n 1942)  | -0.7 | 5.9 (n 5393)   | 1.0  | -6.4 (n 1363)  | -0.8 |
| Diário em queda (todos os horários)                       | 3.7 (n 4874)   | 0.6  | -3.6 (n 8205)  | -0.9 | 3.9 (n 2348)   | 0.6  |
| Diário em alta + intraday 5★                              | -8.1 (n 302)   | -1.3 | 15.2 (n 837)   | 1.5  | -18.9 (n 115)  | -2.2 |
| Diário em alta + recuo intraday (≤ 1★)                    | -6.6 (n 680)   | -0.5 | 4.4 (n 1942)   | 0.7  | 1.4 (n 561)    | 0.2  |
| Diário em queda + intraday 5★ (repique)                   | -32.0 (n 670)  | -2.5 | -11.6 (n 1054) | -0.9 | -20.9 (n 286)  | -1.8 |
| 5★ + volume ≥ 2x                                          | – (n 0)        | –    | -34.1 (n 44)   | -0.9 | -17.4 (n 63)   | -2.2 |
| Degraus ≥ 4 + eficiência ≥ 0,4 + volume ≥ 1,5x            | – (n 0)        | –    | -22.1 (n 13)   | -1.1 | -36.9 (n 12)   | -1.4 |
| Alta > 2σ em 2 h + volume ≥ 2x (rompimento)               | – (n 0)        | –    | – (n 1)        | –    | – (n 0)        | –    |

Custo de referência (ida e volta): 5 pb no pregão, 20 pb no pré/pós. Uma regra só paga se o ganho em excesso passa do custo **no teste**.
