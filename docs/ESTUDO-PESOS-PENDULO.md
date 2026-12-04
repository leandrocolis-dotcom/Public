# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-04 11:19 UTC.
> Amostra: 13828 pontos de 5 min, 47 pregões de referência; treino até 2026-11-11 (exclusive, 9072 pontos), teste depois (4756 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (1.1 p.p.)
- (b) bootstrap por pregão p < 0,05: **sim** (p = 0.029)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **sim**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 54.1% | 0.87 | 35 | 31.4% | 95 min | 22% |
| Melhor do treino 50/30/20 | 55.2% | 0.87 | 32 | 37.5% | 92.5 min | 25% |
| Só Bolsas | 54.6% | 0.87 | 46 | 59.1% | 75 min | 36% |
| Só Classes | 53.6% | 0.83 | 49 | 54.2% | 80 min | 24% |
| Só VIX e vol | 51.2% | 0.26 | 55 | 48.1% | 50 min | 30% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.9% em 11617 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 56.4% | 0.85 | 48.3% |
| 40/40/20 | 56.2% | 0.86 | 47.9% |
| 80/20/0 | 56.1% | 0.82 | 48.8% |
| 50/40/10 | 55.9% | 0.86 | 41.8% |
| 60/30/10 | 55.9% | 0.85 | 45.5% |
| 80/10/10 | 55.9% | 0.8 | 52.7% |
| 70/30/0 | 55.8% | 0.84 | 45.5% |
| 70/20/10 | 55.7% | 0.83 | 57.4% |
| 90/10/0 | 55.6% | 0.8 | 55.8% |
| 90/0/10 | 55.5% | 0.78 | 52.9% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 83 | 41% | 59.8% | 0 | 6% | 95 min | 23% |
| Radar ⚠ tendência | 378 | 45.8% | 47.9% | -0.03 | — | 55 min | 25% |
| Radar ‼ confirmada | 136 | 48.9% | 52.3% | 0.03 | — | 62.5 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
