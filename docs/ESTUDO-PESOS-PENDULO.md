# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-01 11:17 UTC.
> Amostra: 12963 pontos de 5 min, 44 pregões de referência; treino até 2026-11-09 (exclusive, 8496 pontos), teste depois (4467 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **80/20/0**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (-2.7 p.p.)
- (b) bootstrap por pregão p < 0,05: **não** (p = 0.819)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **sim**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 57.5% | 0.88 | 33 | 30.3% | 90 min | 24% |
| Melhor do treino 80/20/0 | 54.8% | 0.89 | 46 | 51.1% | 90 min | 25% |
| Só Bolsas | 55.2% | 0.87 | 47 | 58.7% | 90 min | 29% |
| Só Classes | 54.8% | 0.81 | 50 | 45.8% | 82.5 min | 22% |
| Só VIX e vol | 50.9% | 0.38 | 48 | 46.8% | 47.5 min | 31% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.4% em 11009 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 80/20/0 | 55.9% | 0.83 | 48.7% |
| 50/30/20 | 55.7% | 0.85 | 49.1% |
| 60/30/10 | 55.7% | 0.85 | 43.4% |
| 80/10/10 | 55.7% | 0.81 | 52.2% |
| 90/10/0 | 55.7% | 0.8 | 55.6% |
| 40/40/20 | 55.6% | 0.86 | 46.8% |
| 70/30/0 | 55.6% | 0.85 | 45.2% |
| 90/0/10 | 55.6% | 0.78 | 52.5% |
| 70/20/10 | 55.5% | 0.83 | 56.3% |
| 50/40/10 | 55.2% | 0.87 | 42.6% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 80 | 40% | 59.5% | 0.01 | 6.3% | 92.5 min | 23% |
| Radar ⚠ tendência | 357 | 46.9% | 47% | -0.01 | — | 60 min | 25% |
| Radar ‼ confirmada | 128 | 48.8% | 52.5% | 0.03 | — | 65 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
