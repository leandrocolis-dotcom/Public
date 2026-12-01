# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-01 22:43 UTC.
> Amostra: 13101 pontos de 5 min, 45 pregões de referência; treino até 2026-11-10 (exclusive, 8784 pontos), teste depois (4317 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (0.2 p.p.)
- (b) bootstrap por pregão p < 0,05: **não** (p = 0.393)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **sim**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 57.6% | 0.89 | 33 | 30.3% | 90 min | 24% |
| Melhor do treino 50/30/20 | 57.8% | 0.9 | 28 | 40.7% | 97.5 min | 24.5% |
| Só Bolsas | 56.7% | 0.89 | 44 | 62.8% | 77.5 min | 36% |
| Só Classes | 56.2% | 0.85 | 47 | 48.9% | 75 min | 23% |
| Só VIX e vol | 51.4% | 0.41 | 44 | 46.5% | 45 min | 31% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.5% em 11126 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 55.7% | 0.84 | 49.1% |
| 40/40/20 | 55.5% | 0.85 | 46.8% |
| 80/20/0 | 55.3% | 0.81 | 49.4% |
| 50/40/10 | 55.1% | 0.85 | 42.6% |
| 60/30/10 | 55.1% | 0.84 | 44.4% |
| 80/10/10 | 55% | 0.79 | 51.4% |
| 70/20/10 | 54.9% | 0.82 | 56.7% |
| 70/30/0 | 54.9% | 0.83 | 46.2% |
| 90/10/0 | 54.8% | 0.78 | 56% |
| 40/10/50 | 54.7% | 0.74 | 53.2% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 80 | 40% | 59.5% | 0.01 | 6.3% | 92.5 min | 23% |
| Radar ⚠ tendência | 364 | 47.6% | 48.1% | -0.01 | — | 57.5 min | 25% |
| Radar ‼ confirmada | 130 | 48.8% | 52.4% | 0.03 | — | 62.5 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
