# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-18 08:49 UTC.
> Amostra: 16494 pontos de 5 min, 57 pregões de referência; treino até 2026-11-20 (exclusive, 11112 pontos), teste depois (5382 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (1 p.p.)
- (b) bootstrap por pregão p < 0,05: **não** (p = 0.061)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **sim**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 55.6% | 0.87 | 42 | 40% | 90 min | 15.5% |
| Melhor do treino 50/30/20 | 56.6% | 0.87 | 33 | 40.6% | 75 min | 23% |
| Só Bolsas | 54% | 0.82 | 48 | 51.1% | 75 min | 23% |
| Só Classes | 54.8% | 0.84 | 56 | 58.2% | 80 min | 22% |
| Só VIX e vol | 52.8% | 0.39 | 86 | 36.9% | 47.5 min | 23% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.8% em 13477 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 56.7% | 0.84 | 47.4% |
| 40/40/20 | 56.4% | 0.85 | 43.9% |
| 50/40/10 | 55.9% | 0.86 | 40.8% |
| 60/30/10 | 55.9% | 0.85 | 47.4% |
| 80/20/0 | 55.9% | 0.84 | 52.9% |
| 40/10/50 | 55.7% | 0.74 | 46.4% |
| 40/30/30 | 55.7% | 0.82 | 44.3% |
| 70/20/10 | 55.7% | 0.84 | 55.4% |
| 80/10/10 | 55.7% | 0.83 | 55.2% |
| 40/60/0 | 55.6% | 0.85 | 41.7% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 108 | 42.5% | 56.7% | -0.01 | 11.1% | 92.5 min | 22% |
| Radar ⚠ tendência | 453 | 45.3% | 48% | -0.03 | — | 60 min | 25% |
| Radar ‼ confirmada | 177 | 48% | 51.2% | 0.02 | — | 65 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
