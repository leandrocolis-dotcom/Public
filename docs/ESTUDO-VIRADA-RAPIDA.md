# Estudo: virada rápida do pêndulo (avisar a virada mais cedo)

> `node scripts/fast-turn-study.mjs` → `data/fast-turn-study.json` (cron diário, depois do backtest do pêndulo). Gerado em 2026-12-24 07:23 UTC.
> Amostra: 17670 pontos de 5 min do diário de assertividade, 61 pregões de referência; treino até 2026-11-24 (exclusive, 11712 pontos), teste depois (5958 pontos).
> Regras registradas em 08/12/2026, antes de rodar no teste (cabeçalho de `assets/fast-turn.js`). O treino serviu para explorar 33 combinações de parâmetros. Modo sombra. Material educacional; não é recomendação de investimento.

## Por que o aviso chega tarde

- A **nota** não atrasa: o pico da correlação entre a variação da nota e a do SPY é no mesmo passo de 5 min (`docs/ESTUDO-ASSERTIVIDADE-PENDULO.md`).
- O atraso está nos **gatilhos**. A troca de faixa (🧭) só acontece quando a nota atravessa −20/+20/±60 com folga, e a nota é o acumulado desde o fechamento: depois de uma virada ela ainda precisa percorrer o caminho de volta. O radar (🔄) espera médias de 15 e 60 min, t ≥ 2 e força ≥ 40/70.
- Régua: "tarde à virada" = minutos desde o extremo do SPY nas 2 h anteriores. Avisar num horário **sorteado** dá a mediana da última linha da tabela.

## Teste (fora da amostra)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 45 | 85 min | 17% | 38.1% | 48.8% | -0.04 |
| Radar ⚠ tendência | 144 | 60 min | 22% | 39.2% | 39.9% | -0.05 |
| Radar ‼ confirmada | 57 | 65 min | 18% | 43.6% | 43.4% | -0.03 |
| **⚡ Virada rápida** | 95 | 15 min | 31% | 40.9% | 43.5% | -0.03 |
| ⚡ depois de perna < 20 | 41 | 20 min | 29.5% | 46.3% | 48.8% | -0.02 |
| ⚡ depois de perna ≥ 20 | 54 | 15 min | 34% | 36.5% | 39.2% | -0.03 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 54 | 87.5 min | 34% | 59.6% | 56.9% | 0.03 |
| Horário e sentido sorteados | 773 | 35 min | 34% | 36.4% | 34.8% | 0 |

### HV1: virada rápida como gatilho de virada — **reprovada**

- (a) chega ≥ 15 min antes do radar ⚠: **sim** (15 min × 60 min)
- (b) sobra ≥ 5 p.p. a mais que o radar ⚠: **sim** (31% × 22%)
- (c) SPY segue o sentido em 30 min em ≥ 55%, ≥ 20 eventos: **não** (40.9% de 95)

### HV2: recuo em perna grande = continuação — **reprovada**

- (a) SPY retoma o sentido da perna em 30 min em ≥ 60%, ≥ 20 eventos: **não** (59.6% de 54)
- (b) movimento médio do SPY em 30 min no sentido da perna > 0: **sim** (0.03 z)
- (c) bootstrap por pregão p < 0,05: **sim** (p = 0.04)

### Por sessão (teste, virada rápida)

| Sessão | Eventos | Tarde à virada | Sobrava | SPY segue em 30 min |
| --- | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 32 | 25 min | 35% | 46.9% |
| Pregão | 51 | 15 min | 34% | 40.8% |
| Pós (16h–20h) | 3 | 20 min | 0.5% | 33.3% |
| Noite (futuros) | 9 | 15 min | 19% | 22.2% |

## Treino (onde os parâmetros foram escolhidos)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 68 | 95 min | 23.5% | 42.6% | 61.2% | 0.01 |
| Radar ⚠ tendência | 335 | 55 min | 25% | 46.2% | 47.8% | -0.02 |
| Radar ‼ confirmada | 121 | 60 min | 22% | 49.2% | 52.2% | 0.03 |
| **⚡ Virada rápida** | 203 | 20 min | 34% | 44.9% | 45.1% | -0.03 |
| ⚡ depois de perna < 20 | 108 | 20 min | 35% | 52.4% | 51.5% | 0 |
| ⚡ depois de perna ≥ 20 | 95 | 15 min | 30.5% | 36.6% | 38% | -0.07 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 95 | 105 min | 33.5% | 61.3% | 62% | 0.07 |
| Horário e sentido sorteados | 1528 | 60 min | 38% | 46.4% | 47.1% | -0.01 |

## Como ler

- **Velocidade × acerto**: um aviso mais rápido sai mais perto da virada, mas a nota é feita dos próprios preços e não antecipa o SPY. Se o acerto do lado ficar perto de 50%, o aviso diz "virou agora", não "vai continuar".
- **Resolução**: o diário tem um ponto a cada 5 min. No app e no push a trilha termina no preço ao vivo, então o aviso sai no minuto em que a volta passa do limite.
- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros. O diário cresce todo dia e o estudo se refaz sozinho: veredito firme com ≥ 60 pregões no teste. Não reajustar os parâmetros pelo resultado.
