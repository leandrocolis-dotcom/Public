# Tendência forte de 1–2 h (Watchlist)

Pedido do usuário em 01/12/2026: um motor que aponte só as tendências **fortes** do pregão para day trade curto.
Motor puro `assets/strong-trend.js`; dados `api/intraday?symbols=…&win=trend` (1 mês de barras de 5 min do pregão no
Yahoo, o servidor devolve só o pregão de hoje + perfil de 14 pregões: `compactForTrend`); coluna "Tendência forte
(1–2 h)" + "Stop móvel" e filtro "Só FORTE" (`prefs.watchStrong`) em `assets/watch-view.js`.

## O que a pesquisa sustenta (resumo)

| Método                                                                                       | Evidência                                                                                                                                                                | Uso aqui                              |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| Faixa de ruído por horário (Zarattini, Aziz & Barbon 2024, "Beat the Market", SPY 2007–2024) | σ(horário) = média de 14 pregões de \|fech./abertura − 1\|; entra fora da faixa, checa às :00/:30; Sharpe 0,61 → 1,24 com stop no VWAP; acerto ~43% (ganho vem da cauda) | parte N (25) + portão obrigatório     |
| VWAP como stop móvel (mesmo artigo; Zarattini & Aziz 2023)                                   | dobrou o Sharpe; réplicas acham bem menos                                                                                                                                | parte V (15) + portão + stop          |
| Volume relativo "stocks in play" (Zarattini, Barbon & Aziz 2024, ORB)                        | forte nos autores; réplicas com custo: ~zero                                                                                                                             | parte R (10)                          |
| Momentum intradiário (Gao et al. 2018; Baltussen et al. 2021)                                | 1ª meia hora/resto do dia preveem a última meia hora; sinais concordando sobem o acerto 55% → 61%; alavancados reforçam no fim do dia                                    | parte M (10, três tempos)             |
| t da inclinação, eficiência de Kaufman, ADX                                                  | sem estudo revisado em 5 min com custo; servem de filtro de regime                                                                                                       | T (15), E (15), A (10)                |
| Ressalva                                                                                     | arXiv 2605.04004 (MNQ 5 min, 2021–2025): 14 famílias de momentum, nenhuma passou com custo                                                                               | regras registradas, sem ajuste depois |

## Regra

Força = Σ peso × parte (0–100). **FORTE** = força ≥ 70 + fora da faixa de ruído + do lado certo do VWAP.
Stop móvel = o mais próximo entre o VWAP e a borda da faixa; horizonte até 2 h; depois das 15h NY marca "tarde";
pré/pós não entram. Resultado do teste: `docs/ESTUDO-TENDENCIA-FORTE.md`. Material educacional.
