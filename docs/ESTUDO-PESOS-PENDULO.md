# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-29 21:24 UTC.
> Amostra: 18479 pontos de 5 min, 64 pregões de referência; treino até 2026-11-27 (exclusive, 12480 pontos), teste depois (5999 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (0.9 p.p.)
- (b) bootstrap por pregão p < 0,05: **não** (p = 0.122)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **sim**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 55.2% | 0.79 | 46 | 41.9% | 87.5 min | 17.5% |
| Melhor do treino 50/30/20 | 56.1% | 0.8 | 39 | 43.2% | 75 min | 22% |
| Só Bolsas | 53.5% | 0.81 | 51 | 48% | 65 min | 20% |
| Só Classes | 52.5% | 0.76 | 59 | 56.1% | 75 min | 26% |
| Só VIX e vol | 52.9% | 0.25 | 83 | 39.5% | 65 min | 22% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.5% em 14585 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 56.8% | 0.85 | 45.7% |
| 40/40/20 | 56.6% | 0.86 | 42.9% |
| 40/10/50 | 56.2% | 0.72 | 45.6% |
| 40/30/30 | 56% | 0.83 | 42.2% |
| 50/40/10 | 55.9% | 0.87 | 38.1% |
| 60/20/20 | 55.9% | 0.84 | 57.1% |
| 50/20/30 | 55.8% | 0.82 | 41.5% |
| 60/0/40 | 55.8% | 0.76 | 46% |
| 60/30/10 | 55.8% | 0.87 | 45.3% |
| 70/0/30 | 55.8% | 0.79 | 47.8% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 116 | 42.5% | 55.9% | -0.01 | 8.6% | 90 min | 22% |
| Radar ⚠ tendência | 479 | 43.7% | 46% | -0.03 | — | 60 min | 23% |
| Radar ‼ confirmada | 171 | 47.6% | 50.3% | 0.01 | — | 65 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
