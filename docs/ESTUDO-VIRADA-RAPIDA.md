# Estudo: virada rápida do pêndulo (avisar a virada mais cedo)

> `node scripts/fast-turn-study.mjs` → `data/fast-turn-study.json` (cron diário, depois do backtest do pêndulo). Gerado em 2026-12-29 03:48 UTC.
> Amostra: 18234 pontos de 5 min do diário de assertividade, 63 pregões de referência; treino até 2026-11-27 (exclusive, 12480 pontos), teste depois (5754 pontos).
> Regras registradas em 08/12/2026, antes de rodar no teste (cabeçalho de `assets/fast-turn.js`). O treino serviu para explorar 33 combinações de parâmetros. Modo sombra. Material educacional; não é recomendação de investimento.

## Por que o aviso chega tarde

- A **nota** não atrasa: o pico da correlação entre a variação da nota e a do SPY é no mesmo passo de 5 min (`docs/ESTUDO-ASSERTIVIDADE-PENDULO.md`).
- O atraso está nos **gatilhos**. A troca de faixa (🧭) só acontece quando a nota atravessa −20/+20/±60 com folga, e a nota é o acumulado desde o fechamento: depois de uma virada ela ainda precisa percorrer o caminho de volta. O radar (🔄) espera médias de 15 e 60 min, t ≥ 2 e força ≥ 40/70.
- Régua: "tarde à virada" = minutos desde o extremo do SPY nas 2 h anteriores. Avisar num horário **sorteado** dá a mediana da última linha da tabela.

## Teste (fora da amostra)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 46 | 90 min | 17.5% | 41.9% | 45.2% | -0.05 |
| Radar ⚠ tendência | 136 | 60 min | 21% | 38.1% | 40.3% | -0.08 |
| Radar ‼ confirmada | 53 | 65 min | 18% | 44% | 43.8% | -0.04 |
| **⚡ Virada rápida** | 87 | 20 min | 30.5% | 40.5% | 42.2% | -0.03 |
| ⚡ depois de perna < 20 | 34 | 20 min | 29% | 45.5% | 42.4% | -0.03 |
| ⚡ depois de perna ≥ 20 | 53 | 20 min | 34% | 37.3% | 42% | -0.04 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 53 | 85 min | 35.5% | 60.8% | 54% | 0.04 |
| Horário e sentido sorteados | 744 | 37.5 min | 32.5% | 34.4% | 37.4% | -0.01 |

### HV1: virada rápida como gatilho de virada — **reprovada**

- (a) chega ≥ 15 min antes do radar ⚠: **sim** (20 min × 60 min)
- (b) sobra ≥ 5 p.p. a mais que o radar ⚠: **sim** (30.5% × 21%)
- (c) SPY segue o sentido em 30 min em ≥ 55%, ≥ 20 eventos: **não** (40.5% de 87)

### HV2: recuo em perna grande = continuação — **aprovada**

- (a) SPY retoma o sentido da perna em 30 min em ≥ 60%, ≥ 20 eventos: **sim** (60.8% de 53)
- (b) movimento médio do SPY em 30 min no sentido da perna > 0: **sim** (0.04 z)
- (c) bootstrap por pregão p < 0,05: **sim** (p = 0.044)

### Por sessão (teste, virada rápida)

| Sessão | Eventos | Tarde à virada | Sobrava | SPY segue em 30 min |
| --- | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 30 | 22.5 min | 35% | 50% |
| Pregão | 47 | 15 min | 30% | 36.4% |
| Pós (16h–20h) | 3 | 20 min | 0.5% | 33.3% |
| Noite (futuros) | 7 | 40 min | 9.5% | 28.6% |

## Treino (onde os parâmetros foram escolhidos)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 70 | 97.5 min | 23.5% | 42.9% | 60.9% | 0.01 |
| Radar ⚠ tendência | 343 | 60 min | 25% | 46.6% | 47.9% | -0.01 |
| Radar ‼ confirmada | 122 | 60 min | 22% | 49.6% | 52.6% | 0.03 |
| **⚡ Virada rápida** | 207 | 20 min | 34% | 44.8% | 44.9% | -0.03 |
| ⚡ depois de perna < 20 | 108 | 20 min | 35% | 52.4% | 51.5% | 0 |
| ⚡ depois de perna ≥ 20 | 99 | 15 min | 30% | 36.5% | 37.9% | -0.06 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 99 | 105 min | 34% | 60.4% | 62.1% | 0.06 |
| Horário e sentido sorteados | 1629 | 55 min | 37% | 44.8% | 45.5% | -0.01 |

## Como ler

- **Velocidade × acerto**: um aviso mais rápido sai mais perto da virada, mas a nota é feita dos próprios preços e não antecipa o SPY. Se o acerto do lado ficar perto de 50%, o aviso diz "virou agora", não "vai continuar".
- **Resolução**: o diário tem um ponto a cada 5 min. No app e no push a trilha termina no preço ao vivo, então o aviso sai no minuto em que a volta passa do limite.
- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros. O diário cresce todo dia e o estudo se refaz sozinho: veredito firme com ≥ 60 pregões no teste. Não reajustar os parâmetros pelo resultado.
