# Estudo: virada rápida do pêndulo (avisar a virada mais cedo)

> `node scripts/fast-turn-study.mjs` → `data/fast-turn-study.json` (cron diário, depois do backtest do pêndulo). Gerado em 2026-12-09 21:24 UTC.
> Amostra: 14837 pontos de 5 min do diário de assertividade, 51 pregões de referência; treino até 2026-11-16 (exclusive, 9960 pontos), teste depois (4877 pontos).
> Regras registradas em 08/12/2026, antes de rodar no teste (cabeçalho de `assets/fast-turn.js`). O treino serviu para explorar 33 combinações de parâmetros. Modo sombra. Material educacional; não é recomendação de investimento.

## Por que o aviso chega tarde

- A **nota** não atrasa: o pico da correlação entre a variação da nota e a do SPY é no mesmo passo de 5 min (`docs/ESTUDO-ASSERTIVIDADE-PENDULO.md`).
- O atraso está nos **gatilhos**. A troca de faixa (🧭) só acontece quando a nota atravessa −20/+20/±60 com folga, e a nota é o acumulado desde o fechamento: depois de uma virada ela ainda precisa percorrer o caminho de volta. O radar (🔄) espera médias de 15 e 60 min, t ≥ 2 e força ≥ 40/70.
- Régua: "tarde à virada" = minutos desde o extremo do SPY nas 2 h anteriores. Avisar num horário **sorteado** dá a mediana da última linha da tabela.

## Teste (fora da amostra)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 43 | 95 min | 20% | 31% | 48.8% | -0.04 |
| Radar ⚠ tendência | 138 | 60 min | 22% | 41.9% | 48.1% | -0.08 |
| Radar ‼ confirmada | 49 | 75 min | 22% | 37.5% | 53.2% | -0.03 |
| **⚡ Virada rápida** | 88 | 20 min | 31% | 42.4% | 38.1% | -0.05 |
| ⚡ depois de perna < 20 | 37 | 20 min | 28% | 41.7% | 38.9% | -0.04 |
| ⚡ depois de perna ≥ 20 | 51 | 20 min | 31.5% | 42.9% | 37.5% | -0.07 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 51 | 85 min | 41% | 55.1% | 62.5% | 0.07 |
| Horário e sentido sorteados | 636 | 30 min | 35% | 35.6% | 35.9% | 0 |

### HV1: virada rápida como gatilho de virada — **reprovada**

- (a) chega ≥ 15 min antes do radar ⚠: **sim** (20 min × 60 min)
- (b) sobra ≥ 5 p.p. a mais que o radar ⚠: **sim** (31% × 22%)
- (c) SPY segue o sentido em 30 min em ≥ 55%, ≥ 20 eventos: **não** (42.4% de 88)

### HV2: recuo em perna grande = continuação — **reprovada**

- (a) SPY retoma o sentido da perna em 30 min em ≥ 60%, ≥ 20 eventos: **não** (55.1% de 51)
- (b) movimento médio do SPY em 30 min no sentido da perna > 0: **sim** (0.07 z)
- (c) bootstrap por pregão p < 0,05: **não** (p = 0.177)

### Por sessão (teste, virada rápida)

| Sessão | Eventos | Tarde à virada | Sobrava | SPY segue em 30 min |
| --- | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 28 | 20 min | 30.5% | 50% |
| Pregão | 39 | 15 min | 34% | 44.4% |
| Pós (16h–20h) | 3 | 20 min | 12% | 33.3% |
| Noite (futuros) | 18 | 20 min | 18.5% | 27.8% |

## Treino (onde os parâmetros foram escolhidos)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 54 | 92.5 min | 23% | 46.3% | 60.4% | 0 |
| Radar ⚠ tendência | 280 | 55 min | 26% | 47.6% | 48.1% | 0 |
| Radar ‼ confirmada | 101 | 60 min | 22% | 52% | 50.5% | 0.03 |
| **⚡ Virada rápida** | 168 | 20 min | 35% | 44.5% | 45.3% | -0.02 |
| ⚡ depois de perna < 20 | 91 | 20 min | 36% | 53.9% | 52.9% | 0.01 |
| ⚡ depois de perna ≥ 20 | 77 | 20 min | 29% | 33.3% | 36.5% | -0.06 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 77 | 110 min | 32% | 64% | 63.5% | 0.06 |
| Horário e sentido sorteados | 1299 | 60 min | 38% | 47.7% | 48.2% | -0.01 |

## Como ler

- **Velocidade × acerto**: um aviso mais rápido sai mais perto da virada, mas a nota é feita dos próprios preços e não antecipa o SPY. Se o acerto do lado ficar perto de 50%, o aviso diz "virou agora", não "vai continuar".
- **Resolução**: o diário tem um ponto a cada 5 min. No app e no push a trilha termina no preço ao vivo, então o aviso sai no minuto em que a volta passa do limite.
- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros. O diário cresce todo dia e o estudo se refaz sozinho: veredito firme com ≥ 60 pregões no teste. Não reajustar os parâmetros pelo resultado.
