# Estudo: motor de risco de reversão profunda

> `node scripts/reversal-risk-study.mjs` → `data/reversal-risk-study.json`. Gerado em 2026-11-30 13:08 UTC.
> SPY, QQQ, IWM, SOXX, SMH, XLK, TQQQ, SOXL · 59 pregões (2026-09-04 a 2026-11-27) · barras de 5 min do Yahoo · ponto a cada 10 min, 10:30–15:00 ET, só com tendência na última hora.
> Treino antes de 2026-10-30, teste a partir dele. Pesos e regras registrados em 30/11/2026, antes de rodar. Modo sombra.
> Material educacional; não é recomendação de investimento.

## Resultado: **reprovado**

- (a) virada com risco alto/confirmado ≥ risco baixo + 10 p.p.: **sim** (38.4 p.p.)
- (b) bootstrap por pregão p < 0,05: **sim** (p = 0.048)
- (c) ≥ 30 pontos alto/confirmado no teste: **não** (7)

Virada = nos 60 min seguintes o preço devolve ≥ 50% do que andou na hora anterior (mínimo 0,15%). Retornos em pontos-base, positivos = a favor da virada.

## Teste (último 1/3)

| Nível                   | Pontos | Virou em 60 min | Ret. 30 min contra a tendência | Ret. 60 min |
| ----------------------- | -----: | --------------: | -----------------------------: | ----------: |
| Baixo                   |   1926 |             33% |                        -5.4 bp |    -10.7 bp |
| Médio                   |    231 |           41.6% |                         -10 bp |    -11.4 bp |
| Alto                    |      7 |           71.4% |                         1.3 bp |      9.2 bp |
| Virada confirmada       |      0 |               — |                              — |           — |
| **Todos com tendência** |   2164 |             34% |                        -5.9 bp |    -10.7 bp |

## Treino (2/3 iniciais, só para conferir estabilidade)

| Nível                   | Pontos | Virou em 60 min | Ret. 30 min contra a tendência | Ret. 60 min |
| ----------------------- | -----: | --------------: | -----------------------------: | ----------: |
| Baixo                   |   3536 |             36% |                         3.4 bp |      2.7 bp |
| Médio                   |    422 |           39.6% |                           1 bp |       -3 bp |
| Alto                    |     17 |           41.2% |                        34.3 bp |       41 bp |
| Virada confirmada       |      2 |              0% |                       -41.4 bp |    -80.5 bp |
| **Todos com tendência** |   3977 |           36.4% |                         3.3 bp |      2.2 bp |

## Cada componente no teste (ligado = força ≥ 0,5)

| Componente                        | Ligado: pontos | Ligado: virou | Desligado: virou |
| --------------------------------- | -------------: | ------------: | ---------------: |
| Varrida de liquidez               |            906 |         31.2% |              36% |
| Perdeu a VWAP                     |            171 |         49.7% |            32.7% |
| Pressão divergente (CVD estimado) |            179 |         41.9% |            33.8% |
| Absorção                          |            207 |         40.6% |            33.8% |
| Quebra de estrutura               |            242 |         55.4% |            31.3% |
| Eficiência caindo                 |            381 |         29.7% |            34.9% |
| Volatilidade sem avanço           |             33 |         36.4% |              34% |

## Limites dos dados

- Sem fita de negócios: a pressão é estimada pela posição do fechamento na barra × volume (não é CVD de verdade).
- Pré e pós-mercado vêm sem volume no Yahoo: lá o motor roda só com preço (varrida, VWAP, estrutura, eficiência, amplitude).
- 60 pregões é o máximo de barras de 5 min do Yahoo; amostra curta, pontos de 10 em 10 min são correlacionados (por isso o bootstrap é por pregão).
