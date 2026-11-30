# Estudo: direção do Nasdaq (QQQ) nos 60 min seguintes

> `node scripts/pend-forecast-study.mjs` → `data/pend-forecast-study.json` + `data/pend-forecast-model.json`. Gerado em 2026-11-30 14:48 UTC.
> 3623 horas do pregão (2024-01-03 a 2026-11-27); fora da amostra a partir de 2024-07: 3008 horas. Barras de 60 min do Yahoo (pré/pós), diário de 5 anos.
> Regras e penalidade registradas em 30/11/2026, antes de rodar. Material educacional; não é recomendação de investimento.

## Resultado: **reprovado**

- A) acerto geral ≥ melhor referência + 3 p.p. com p < 0,05: **não** (modelo 52.7% × Sinal da nota do pêndulo 54.6%, p = 0.958)
- B) 20% de maior confiança: acerto ≥ 58%, ≥ 150 pontos, p < 0,05: **não** (52.4% em 601; alta nesses pontos 50.7%; p = 0.207)

## Regras simples (2ª e 3ª rodadas, registradas antes de calcular; 10 testes, Bonferroni p < 0,005; H8/H9 sobre a 1ª hora do pregão)

| Regra                                    | Horas | Cobertura | Acerto | Horas em alta | 1ª metade | 2ª metade |     p | Passa |
| ---------------------------------------- | ----: | --------: | -----: | ------------: | --------: | --------: | ----: | :---: |
| R1 sinal da nota                         |  2972 |     98.8% |  54.5% |         52.2% |     54.1% |     54.9% |  0.01 |  não  |
| R2 fora do Neutro (                      |  nota |     ≥ 20) |   1728 |         57.4% |     55.3% |     52.8% | 55.6% |  55%  | 0.044 | não |
| R3 faixas fortes (                       |  nota |     ≥ 60) |    108 |          3.6% |     60.2% |     48.1% | 62.1% | 57.1% | 0.105 | não |
| R4 = R2 + nota andando a favor           |  1088 |     36.2% |  54.7% |         53.8% |     54.8% |     54.6% | 0.229 |  não  |
| R5 logística enxuta, 20% mais confiantes |   642 |     21.3% |  57.9% |         55.1% |     59.3% |       57% | 0.027 |  não  |
| R6 = R1 com VIX acima da mediana         |  1831 |     60.9% |  54.6% |         51.6% |     54.4% |     54.8% | 0.005 |  não  |
| R7 = R2 com VIX acima da mediana         |  1214 |     40.4% |  54.8% |         51.9% |     55.1% |     54.4% | 0.058 |  não  |
| H8 1ª hora na direção da nota das 9:30   |   598 |     98.7% |  50.2% |         52.2% |     50.8% |     49.5% |  0.89 |  não  |
| H9 1ª hora contra gap ≥ 1σ               |    84 |     13.9% |  47.6% |         53.6% |     36.1% |     56.3% |  0.82 |  não  |
| H10 momentum do dia às 14:30             |   598 |     19.9% |  54.2% |         49.3% |     52.7% |     55.7% | 0.026 |  não  |

## Logística de 17 variáveis (1ª rodada), fora da amostra

| Regra                    | Acerto da direção em 60 min |
| ------------------------ | --------------------------: |
| **Modelo**               |                   **52.7%** |
| Sempre alta              |                       52.1% |
| Maioria do treino        |                       52.1% |
| Momentum (última hora)   |                       50.7% |
| Reversão (última hora)   |                       49.3% |
| Sinal da nota do pêndulo |                       54.6% |

## Por faixa de confiança (1 = mais confiante)

| Faixa | Pontos | Acerto | Horas em alta | Confiança mínima |
| ----- | -----: | -----: | ------------: | ---------------: |
| 1     |    601 |  52.4% |         50.7% |            0.078 |
| 2     |    602 |  54.2% |           53% |            0.053 |
| 3     |    601 |  53.1% |         52.6% |            0.034 |
| 4     |    602 |  53.7% |         53.3% |            0.017 |
| 5     |    602 |    50% |         50.7% |                0 |

## Pesos do modelo final (variáveis padronizadas)

| Variável |   Peso |
| -------- | -----: |
| score    |  0.054 |
| dScore   |  0.084 |
| zDay     |  0.309 |
| r1h      | -0.069 |
| gap      | -0.176 |
| fromOpen | -0.052 |
| vwap     | -0.095 |
| vixZ     |  0.031 |
| vixLvl   | -0.057 |
| term     |  0.034 |
| tlt1h    |  0.001 |
| credit1h |  0.012 |
| semis    |   0.04 |
| h11      |  0.018 |
| h12      | -0.019 |
| h13      |  0.003 |
| h14      | -0.039 |

Pontos de hora em hora são correlacionados dentro do dia; por isso o p-valor do critério A é por bootstrap de pregões.

## Conclusão (30/11/2026, depois de 4 rodadas e 10 regras registradas)

Com os dados disponíveis (barras de 60 min do Yahoo de 2 anos; sem fita de negócios, livro de ofertas nem barras de
5 min longas), o pêndulo melhora a direção da hora seguinte do Nasdaq em ~2 a 3 p.p. sobre a taxa de alta, de forma
estável nas duas metades, mas **nenhuma regra atinge o critério registrado** (≥ 56% com p < 0,005 depois de
Bonferroni). Testar mais variantes no mesmo período seria superajuste. Para ir além é preciso dado novo: fluxo de
ordens / negócios (ex.: Polygon, Databento), barras de 1–5 min de vários anos, ou o diário dos pregões futuros.
