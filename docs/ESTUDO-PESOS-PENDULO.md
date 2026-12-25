# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-25 07:40 UTC.
> Amostra: 17922 pontos de 5 min, 62 pregões de referência; treino até 2026-11-25 (exclusive, 12000 pontos), teste depois (5922 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (1.1 p.p.)
- (b) bootstrap por pregão p < 0,05: **sim** (p = 0.043)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **não**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 56% | 0.82 | 44 | 41.5% | 90 min | 17% |
| Melhor do treino 50/30/20 | 57.1% | 0.82 | 40 | 39.5% | 75 min | 20% |
| Só Bolsas | 55.7% | 0.81 | 50 | 53.1% | 77.5 min | 23% |
| Só Classes | 53.9% | 0.79 | 57 | 56.4% | 75 min | 23% |
| Só VIX e vol | 53.1% | 0.31 | 87 | 43.5% | 60 min | 22.5% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.6% em 14288 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 56.9% | 0.85 | 46.3% |
| 40/40/20 | 56.6% | 0.86 | 42.9% |
| 40/10/50 | 56.5% | 0.72 | 46% |
| 30/20/50 | 56.1% | 0.73 | 41.8% |
| 40/30/30 | 56.1% | 0.83 | 42.2% |
| 50/0/50 | 56% | 0.72 | 42.6% |
| 60/20/20 | 56% | 0.84 | 57.8% |
| 50/20/30 | 55.9% | 0.82 | 41.5% |
| 50/40/10 | 55.9% | 0.87 | 38.6% |
| 60/0/40 | 55.9% | 0.76 | 46.4% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 114 | 41.4% | 56.9% | -0.01 | 8.8% | 92.5 min | 22% |
| Radar ⚠ tendência | 480 | 44.2% | 45.6% | -0.03 | — | 60 min | 24.5% |
| Radar ‼ confirmada | 180 | 48% | 50% | 0.01 | — | 62.5 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
