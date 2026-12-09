# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-09 07:11 UTC.
> Amostra: 14592 pontos de 5 min, 50 pregões de referência; treino até 2026-11-13 (exclusive, 9648 pontos), teste depois (4944 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (0.8 p.p.)
- (b) bootstrap por pregão p < 0,05: **não** (p = 0.07)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **sim**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 56.8% | 0.88 | 37 | 32.4% | 95 min | 17% |
| Melhor do treino 50/30/20 | 57.6% | 0.88 | 34 | 38.2% | 82.5 min | 24% |
| Só Bolsas | 56.9% | 0.87 | 42 | 52.4% | 75 min | 29% |
| Só Classes | 55.3% | 0.85 | 55 | 56.4% | 75 min | 22% |
| Só VIX e vol | 53.3% | 0.33 | 70 | 41.4% | 42.5 min | 29.5% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 51% em 11985 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 55.2% | 0.86 | 46.8% |
| 40/40/20 | 55.1% | 0.86 | 46.2% |
| 80/20/0 | 54.9% | 0.82 | 51.7% |
| 40/60/0 | 54.5% | 0.86 | 42.9% |
| 50/40/10 | 54.5% | 0.86 | 43.3% |
| 60/30/10 | 54.5% | 0.85 | 48.4% |
| 70/30/0 | 54.5% | 0.84 | 48% |
| 80/10/10 | 54.5% | 0.81 | 54.3% |
| 40/10/50 | 54.4% | 0.76 | 51.1% |
| 90/10/0 | 54.4% | 0.8 | 57.1% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 89 | 40.4% | 56.8% | 0 | 6.7% | 95 min | 22% |
| Radar ⚠ tendência | 403 | 45.6% | 47.4% | -0.03 | — | 55 min | 25% |
| Radar ‼ confirmada | 144 | 47.5% | 50.7% | 0.02 | — | 65 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
