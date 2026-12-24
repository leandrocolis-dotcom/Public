# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-24 07:23 UTC.
> Amostra: 17670 pontos de 5 min, 61 pregões de referência; treino até 2026-11-24 (exclusive, 11712 pontos), teste depois (5958 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (0.9 p.p.)
- (b) bootstrap por pregão p < 0,05: **não** (p = 0.05)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **não**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 56.6% | 0.84 | 45 | 40.5% | 85 min | 17% |
| Melhor do treino 50/30/20 | 57.5% | 0.85 | 41 | 35.9% | 75 min | 21% |
| Só Bolsas | 56.2% | 0.82 | 51 | 52% | 70 min | 23% |
| Só Classes | 54.6% | 0.79 | 57 | 56.4% | 75 min | 26% |
| Só VIX e vol | 53.9% | 0.37 | 91 | 42.7% | 55 min | 24% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.6% em 14214 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 56.7% | 0.85 | 46.2% |
| 40/40/20 | 56.5% | 0.85 | 42.6% |
| 40/10/50 | 56% | 0.71 | 46.4% |
| 40/30/30 | 55.9% | 0.82 | 43.2% |
| 50/40/10 | 55.9% | 0.87 | 38.3% |
| 30/20/50 | 55.7% | 0.72 | 42.3% |
| 60/20/20 | 55.7% | 0.84 | 56.8% |
| 60/30/10 | 55.7% | 0.86 | 45.1% |
| 50/20/30 | 55.6% | 0.81 | 42.4% |
| 40/60/0 | 55.5% | 0.86 | 41.5% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 113 | 40.9% | 56.5% | -0.01 | 8.8% | 90 min | 22% |
| Radar ⚠ tendência | 479 | 44.1% | 45.5% | -0.03 | — | 60 min | 24% |
| Radar ‼ confirmada | 178 | 47.4% | 49.4% | 0.01 | — | 62.5 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
