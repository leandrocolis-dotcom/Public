# Estudo: virada rápida do pêndulo (avisar a virada mais cedo)

> `node scripts/fast-turn-study.mjs` → `data/fast-turn-study.json` (cron diário, depois do backtest do pêndulo). Gerado em 2026-12-22 07:31 UTC.
> Amostra: 17094 pontos de 5 min do diário de assertividade, 59 pregões de referência; treino até 2026-11-23 (exclusive, 11424 pontos), teste depois (5670 pontos).
> Regras registradas em 08/12/2026, antes de rodar no teste (cabeçalho de `assets/fast-turn.js`). O treino serviu para explorar 33 combinações de parâmetros. Modo sombra. Material educacional; não é recomendação de investimento.

## Por que o aviso chega tarde

- A **nota** não atrasa: o pico da correlação entre a variação da nota e a do SPY é no mesmo passo de 5 min (`docs/ESTUDO-ASSERTIVIDADE-PENDULO.md`).
- O atraso está nos **gatilhos**. A troca de faixa (🧭) só acontece quando a nota atravessa −20/+20/±60 com folga, e a nota é o acumulado desde o fechamento: depois de uma virada ela ainda precisa percorrer o caminho de volta. O radar (🔄) espera médias de 15 e 60 min, t ≥ 2 e força ≥ 40/70.
- Régua: "tarde à virada" = minutos desde o extremo do SPY nas 2 h anteriores. Avisar num horário **sorteado** dá a mediana da última linha da tabela.

## Teste (fora da amostra)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 43 | 85 min | 17% | 40% | 51.3% | -0.04 |
| Radar ⚠ tendência | 141 | 60 min | 22% | 40% | 43.7% | -0.05 |
| Radar ‼ confirmada | 57 | 70 min | 16% | 40% | 45.3% | -0.05 |
| **⚡ Virada rápida** | 91 | 15 min | 30.5% | 41.6% | 40.9% | -0.03 |
| ⚡ depois de perna < 20 | 38 | 20 min | 32% | 50% | 47.4% | -0.02 |
| ⚡ depois de perna ≥ 20 | 53 | 15 min | 29% | 35.3% | 36% | -0.05 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 53 | 90 min | 39.5% | 60.8% | 60% | 0.05 |
| Horário e sentido sorteados | 735 | 35 min | 33% | 36.8% | 38% | -0.01 |

### HV1: virada rápida como gatilho de virada — **reprovada**

- (a) chega ≥ 15 min antes do radar ⚠: **sim** (15 min × 60 min)
- (b) sobra ≥ 5 p.p. a mais que o radar ⚠: **sim** (30.5% × 22%)
- (c) SPY segue o sentido em 30 min em ≥ 55%, ≥ 20 eventos: **não** (41.6% de 91)

### HV2: recuo em perna grande = continuação — **aprovada**

- (a) SPY retoma o sentido da perna em 30 min em ≥ 60%, ≥ 20 eventos: **sim** (60.8% de 53)
- (b) movimento médio do SPY em 30 min no sentido da perna > 0: **sim** (0.05 z)
- (c) bootstrap por pregão p < 0,05: **sim** (p = 0.031)

### Por sessão (teste, virada rápida)

| Sessão | Eventos | Tarde à virada | Sobrava | SPY segue em 30 min |
| --- | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 29 | 25 min | 31% | 48.3% |
| Pregão | 47 | 15 min | 34% | 42.2% |
| Pós (16h–20h) | 2 | 10 min | 1% | 50% |
| Noite (futuros) | 13 | 20 min | 18% | 23.1% |

## Treino (onde os parâmetros foram escolhidos)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 67 | 95 min | 23% | 43.3% | 60.6% | 0.01 |
| Radar ⚠ tendência | 325 | 55 min | 25% | 47% | 48.1% | -0.01 |
| Radar ‼ confirmada | 120 | 62.5 min | 22% | 49.6% | 51.8% | 0.03 |
| **⚡ Virada rápida** | 197 | 20 min | 35% | 45.3% | 45.5% | -0.03 |
| ⚡ depois de perna < 20 | 103 | 20 min | 36% | 53% | 52.1% | 0.01 |
| ⚡ depois de perna ≥ 20 | 94 | 17.5 min | 31% | 37% | 38.5% | -0.06 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 94 | 105 min | 33% | 60.9% | 61.5% | 0.06 |
| Horário e sentido sorteados | 1490 | 60 min | 38% | 46.5% | 47.6% | -0.01 |

## Como ler

- **Velocidade × acerto**: um aviso mais rápido sai mais perto da virada, mas a nota é feita dos próprios preços e não antecipa o SPY. Se o acerto do lado ficar perto de 50%, o aviso diz "virou agora", não "vai continuar".
- **Resolução**: o diário tem um ponto a cada 5 min. No app e no push a trilha termina no preço ao vivo, então o aviso sai no minuto em que a volta passa do limite.
- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros. O diário cresce todo dia e o estudo se refaz sozinho: veredito firme com ≥ 60 pregões no teste. Não reajustar os parâmetros pelo resultado.
