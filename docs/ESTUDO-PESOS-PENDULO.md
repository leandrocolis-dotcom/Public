# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-04 21:24 UTC.
> Amostra: 13949 pontos de 5 min, 48 pregões de referência; treino até 2026-11-12 (exclusive, 9360 pontos), teste depois (4589 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (1.2 p.p.)
- (b) bootstrap por pregão p < 0,05: **sim** (p = 0.018)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **sim**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 54.2% | 0.88 | 33 | 33.3% | 100 min | 23% |
| Melhor do treino 50/30/20 | 55.4% | 0.88 | 30 | 40% | 95 min | 25% |
| Só Bolsas | 55% | 0.87 | 42 | 55% | 72.5 min | 29% |
| Só Classes | 53% | 0.84 | 45 | 54.5% | 85 min | 24% |
| Só VIX e vol | 51.6% | 0.32 | 56 | 46.4% | 45 min | 31.5% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.9% em 11732 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 56.2% | 0.85 | 46.7% |
| 40/40/20 | 56% | 0.86 | 46% |
| 80/20/0 | 55.6% | 0.82 | 50% |
| 50/40/10 | 55.4% | 0.86 | 40.4% |
| 60/30/10 | 55.4% | 0.85 | 45.8% |
| 40/60/0 | 55.3% | 0.85 | 40.7% |
| 70/30/0 | 55.3% | 0.84 | 45.8% |
| 80/10/10 | 55.3% | 0.81 | 52.6% |
| 70/20/10 | 55.2% | 0.83 | 55.4% |
| 40/30/30 | 55.1% | 0.84 | 50.9% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 83 | 41% | 59.8% | 0 | 6% | 95 min | 23% |
| Radar ⚠ tendência | 382 | 46.3% | 47.7% | -0.03 | — | 55 min | 25% |
| Radar ‼ confirmada | 138 | 48.9% | 52.3% | 0.03 | — | 65 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
