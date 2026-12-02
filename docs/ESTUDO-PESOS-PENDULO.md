# Estudo: pesos do pêndulo e radar de virada (backtest no diário de assertividade)

> `node scripts/pend-backtest-study.mjs` → `data/pend-backtest.json` (cron diário, depois de `pend-accuracy-study.mjs`). Gerado em 2026-12-02 17:54 UTC.
> Amostra: 13331 pontos de 5 min, 45 pregões de referência; treino até 2026-11-10 (exclusive, 8784 pontos), teste depois (4547 pontos).
> Regras registradas em 26/11/2026, antes de rodar (cabeçalho de `assets/pend-backtest.js`). Modo sombra: aprovar não muda a nota; mudar pesos só por ordem do usuário.
> Material educacional; não é recomendação de investimento.

## HW: pesos dos blocos (Bolsas/Classes/VIX e vol) — **reprovada**

Atual 40/40/20. Melhor do treino (acerto 60 min): **50/30/20**. 66 combinações testadas (contam para superajuste).

- (a) ganho no teste ≥ 2 p.p.: **não** (1.5 p.p.)
- (b) bootstrap por pregão p < 0,05: **sim** (p = 0.003)
- (c) coerência no teste sem piorar > 0,05: **sim**
- (d) confirmação das trocas de faixa no teste sem piorar: **sim**

| Pesos (teste) | Acerto 60 min | ρ nota × SPY | Trocas de faixa | Confirma 30 min | Tarde à virada | Sobrava |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Atual 40/40/20 | 56.4% | 0.89 | 31 | 29% | 95 min | 22% |
| Melhor do treino 50/30/20 | 57.9% | 0.89 | 26 | 38.5% | 95 min | 25% |
| Só Bolsas | 57.1% | 0.89 | 39 | 60.5% | 80 min | 38% |
| Só Classes | 56.2% | 0.85 | 49 | 47.9% | 65 min | 23% |
| Só VIX e vol | 52.2% | 0.34 | 48 | 44.7% | 42.5 min | 33% |

Referência "só o preço" (lado do SPY nos 30 min anteriores → 60 min seguintes, amostra toda): 50.6% em 11287 pontos.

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
| Troca de faixa | 78 | 39.7% | 59.7% | 0 | 6.4% | 95 min | 23% |
| Radar ⚠ tendência | 365 | 47.6% | 47.7% | -0.01 | — | 55 min | 25% |
| Radar ‼ confirmada | 130 | 48% | 51.6% | 0.02 | — | 62.5 min | 22% |

## Como ler

- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros para não contar o mesmo movimento várias vezes. Com poucas semanas, a tendência é reprovar: o diário cresce todo dia e o estudo se refaz sozinho.
- Radar no diário: trilha de 3 h dentro do mesmo pregão de referência (no app a referência fica fixa na de agora; perto das 16h os dois diferem) e preço do SPY aproximado (pesa 10% na força, fora das regras de confirmação).
- Aprovar não muda nada sozinho. Próximo passo, se aprovar com amostra maior: o usuário decide trocar os pesos de `STRENGTH_W_LIVE`/módulos ou passar a avisar pelo radar.
