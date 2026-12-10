# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-10 10:52 UTC.
> Amostra: 14998 pontos de 5 min, 51 pregões de referência; treino até 2026-11-16 (exclusive, 9960 pontos), teste depois (5038 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (1.1 p.p.)
- (b) bootstrap por pregão p < 0,05: **sim** (p = 0.022)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **sim**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 55.5% | 0.87 | 44 | 32.6% | 97.5 min | 18.5% |
| Melhor do treino 50/30/20 | 56.6% | 0.87 | 37 | 41.7% | 80 min | 24% |
| Só Bolsas | 54.4% | 0.86 | 49 | 56.3% | 70 min | 31% |
| Só Classes | 53.3% | 0.84 | 57 | 53.6% | 85 min | 23% |
| Só VIX e vol | 51.2% | 0.32 | 79 | 42.3% | 50 min | 29.5% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.9% em 12255 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 55.8% | 0.86 | 46.9% |
| 40/40/20 | 55.7% | 0.87 | 46.3% |
| 80/20/0 | 55.5% | 0.84 | 51.6% |
| 40/60/0 | 55.2% | 0.86 | 43.7% |
| 50/40/10 | 55.2% | 0.87 | 43.5% |
| 70/30/0 | 55.2% | 0.85 | 47.4% |
| 60/30/10 | 55.1% | 0.86 | 48.4% |
| 80/10/10 | 55.1% | 0.82 | 54.2% |
| 40/10/50 | 55% | 0.78 | 50% |
| 90/10/0 | 55% | 0.82 | 57% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 98 | 40.2% | 56.8% | -0.02 | 8.2% | 95 min | 22% |
| Radar ⚠ tendência | 418 | 45% | 48.4% | -0.03 | — | 60 min | 25% |
| Radar ‼ confirmada | 151 | 47.6% | 52.4% | 0.01 | — | 65 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
