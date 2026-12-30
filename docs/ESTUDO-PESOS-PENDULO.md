# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-30 23:29 UTC.
> Amostra: 18792 pontos de 5 min, 65 pregões de referência; treino até 2026-11-30 (exclusive, 12792 pontos), teste depois (6000 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (0.7 p.p.)
- (b) bootstrap por pregão p < 0,05: **não** (p = 0.153)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **não**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 55.4% | 0.79 | 42 | 46.2% | 90 min | 20% |
| Melhor do treino 50/30/20 | 56.1% | 0.79 | 39 | 43.2% | 80 min | 20% |
| Só Bolsas | 53.4% | 0.79 | 48 | 48.9% | 77.5 min | 20% |
| Só Classes | 53.5% | 0.77 | 60 | 55.2% | 72.5 min | 27% |
| Só VIX e vol | 53.7% | 0.29 | 77 | 40% | 60 min | 22% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.7% em 14488 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 56.7% | 0.85 | 45.2% |
| 40/40/20 | 56.4% | 0.86 | 41.6% |
| 40/10/50 | 56.1% | 0.71 | 45.2% |
| 60/20/20 | 55.9% | 0.84 | 56.5% |
| 40/30/30 | 55.8% | 0.82 | 39.8% |
| 50/40/10 | 55.8% | 0.87 | 37.9% |
| 60/30/10 | 55.8% | 0.87 | 44.8% |
| 70/0/30 | 55.8% | 0.79 | 47.4% |
| 70/10/20 | 55.8% | 0.83 | 48.4% |
| 30/20/50 | 55.7% | 0.71 | 42% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 119 | 43.1% | 56.1% | -0.01 | 8.4% | 90 min | 22% |
| Radar ⚠ tendência | 477 | 44.1% | 46.2% | -0.03 | — | 60 min | 24% |
| Radar ‼ confirmada | 174 | 47.9% | 50.6% | 0.01 | — | 65 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
