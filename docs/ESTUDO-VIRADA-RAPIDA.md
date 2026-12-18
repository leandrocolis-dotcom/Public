# Estudo: virada rápida do pêndulo (avisar a virada mais cedo)

> `node scripts/fast-turn-study.mjs` → `data/fast-turn-study.json` (cron diário, depois do backtest do pêndulo). Gerado em 2026-12-18 21:25 UTC.
> Amostra: 16740 pontos de 5 min do diário de assertividade, 58 pregões de referência; treino até 2026-11-20 (exclusive, 11112 pontos), teste depois (5628 pontos).
> Regras registradas em 08/12/2026, antes de rodar no teste (cabeçalho de `assets/fast-turn.js`). O treino serviu para explorar 33 combinações de parâmetros. Modo sombra. Material educacional; não é recomendação de investimento.

## Por que o aviso chega tarde

- A **nota** não atrasa: o pico da correlação entre a variação da nota e a do SPY é no mesmo passo de 5 min (`docs/ESTUDO-ASSERTIVIDADE-PENDULO.md`).
- O atraso está nos **gatilhos**. A troca de faixa (🧭) só acontece quando a nota atravessa −20/+20/±60 com folga, e a nota é o acumulado desde o fechamento: depois de uma virada ela ainda precisa percorrer o caminho de volta. O radar (🔄) espera médias de 15 e 60 min, t ≥ 2 e força ≥ 40/70.
- Régua: "tarde à virada" = minutos desde o extremo do SPY nas 2 h anteriores. Avisar num horário **sorteado** dá a mediana da última linha da tabela.

## Teste (fora da amostra)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 43 | 90 min | 17% | 41.5% | 52.5% | -0.03 |
| Radar ⚠ tendência | 140 | 60 min | 22% | 38.7% | 47.4% | -0.07 |
| Radar ‼ confirmada | 60 | 77.5 min | 22% | 43.9% | 52.7% | -0.02 |
| **⚡ Virada rápida** | 89 | 20 min | 29% | 40.2% | 38.4% | -0.04 |
| ⚡ depois de perna < 20 | 34 | 17.5 min | 26% | 41.2% | 32.4% | -0.05 |
| ⚡ depois de perna ≥ 20 | 55 | 20 min | 32.5% | 39.6% | 42.3% | -0.03 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 55 | 90 min | 37% | 58.5% | 55.8% | 0.03 |
| Horário e sentido sorteados | 731 | 35 min | 36% | 43% | 41.3% | 0.01 |

### HV1: virada rápida como gatilho de virada — **reprovada**

- (a) chega ≥ 15 min antes do radar ⚠: **sim** (20 min × 60 min)
- (b) sobra ≥ 5 p.p. a mais que o radar ⚠: **sim** (29% × 22%)
- (c) SPY segue o sentido em 30 min em ≥ 55%, ≥ 20 eventos: **não** (40.2% de 89)

### HV2: recuo em perna grande = continuação — **reprovada**

- (a) SPY retoma o sentido da perna em 30 min em ≥ 60%, ≥ 20 eventos: **não** (58.5% de 55)
- (b) movimento médio do SPY em 30 min no sentido da perna > 0: **sim** (0.03 z)
- (c) bootstrap por pregão p < 0,05: **não** (p = 0.083)

### Por sessão (teste, virada rápida)

| Sessão | Eventos | Tarde à virada | Sobrava | SPY segue em 30 min |
| --- | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 29 | 20 min | 31% | 44.8% |
| Pregão | 45 | 15 min | 34% | 39.5% |
| Pós (16h–20h) | 1 | 0 min | — | 0% |
| Noite (futuros) | 14 | 30 min | 2% | 35.7% |

## Treino (onde os parâmetros foram escolhidos)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 66 | 95 min | 23% | 43.9% | 60% | 0.01 |
| Radar ⚠ tendência | 320 | 55 min | 26% | 47.8% | 48.2% | -0.01 |
| Radar ‼ confirmada | 118 | 65 min | 22% | 50.4% | 50.9% | 0.03 |
| **⚡ Virada rápida** | 194 | 20 min | 35% | 45.5% | 45.7% | -0.02 |
| ⚡ depois de perna < 20 | 102 | 20 min | 36% | 53.5% | 51.6% | 0.01 |
| ⚡ depois de perna ≥ 20 | 92 | 15 min | 30% | 36.7% | 39.3% | -0.06 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 92 | 105 min | 32% | 61.1% | 60.7% | 0.06 |
| Horário e sentido sorteados | 1451 | 60 min | 38% | 47.2% | 48.3% | -0.01 |

## Como ler

- **Velocidade × acerto**: um aviso mais rápido sai mais perto da virada, mas a nota é feita dos próprios preços e não antecipa o SPY. Se o acerto do lado ficar perto de 50%, o aviso diz "virou agora", não "vai continuar".
- **Resolução**: o diário tem um ponto a cada 5 min. No app e no push a trilha termina no preço ao vivo, então o aviso sai no minuto em que a volta passa do limite.
- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros. O diário cresce todo dia e o estudo se refaz sozinho: veredito firme com ≥ 60 pregões no teste. Não reajustar os parâmetros pelo resultado.
