# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-22 07:31 UTC.
> Amostra: 17094 pontos de 5 min, 59 pregões de referência; treino até 2026-11-23 (exclusive, 11424 pontos), teste depois (5670 pontos).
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
| Atual 40/40/20 | 56.5% | 0.85 | 43 | 40% | 85 min | 17% |
| Melhor do treino 50/30/20 | 57.4% | 0.85 | 37 | 37.1% | 80 min | 22.5% |
| Só Bolsas | 54.4% | 0.81 | 51 | 50% | 75 min | 22.5% |
| Só Classes | 54.7% | 0.8 | 52 | 60% | 80 min | 26% |
| Só VIX e vol | 54.7% | 0.44 | 89 | 41.4% | 55 min | 23% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.6% em 13806 pontos.

Dez melhores no treino:

| Pesos | Acerto 60 min (treino) | ρ | Confirma 30 min |
| --- | ---: | ---: | ---: |
| 50/30/20 | 56.6% | 0.84 | 46.8% |
| 40/40/20 | 56.4% | 0.85 | 43.3% |
| 50/40/10 | 56% | 0.86 | 39.7% |
| 80/20/0 | 56% | 0.85 | 51.4% |
| 60/30/10 | 55.9% | 0.86 | 46.8% |
| 40/60/0 | 55.8% | 0.86 | 41.7% |
| 70/30/0 | 55.8% | 0.86 | 47.3% |
| 40/10/50 | 55.7% | 0.71 | 45.9% |
| 40/30/30 | 55.7% | 0.81 | 43.8% |
| 70/20/10 | 55.7% | 0.85 | 54.3% |

## HR: radar de virada × troca de faixa — **reprovada**

- (a) radar confirmado chega ≥ 15 min antes à virada do mercado: **sim**
- (b) sobra ≥ 10 p.p. a mais do movimento: **não**
- (c) confirma em 30 min em ≥ 55%, com ≥ 20 eventos: **não**

| Gatilho | Eventos | Confirma 30 min | Confirma 60 min | SPY 30 min no sentido (z médio) | Vai e volta | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa | 110 | 42.1% | 57.1% | -0.01 | 9.1% | 90 min | 22% |
| Radar ⚠ tendência | 466 | 44.9% | 46.8% | -0.02 | — | 60 min | 25% |
| Radar ‼ confirmada | 177 | 46.5% | 49.7% | 0.01 | — | 65 min | 21% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
