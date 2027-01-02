# Estudo: virada rápida do pêndulo (avisar a virada mais cedo)

> `node scripts/fast-turn-study.mjs` → `data/fast-turn-study.json` (cron diário, depois do backtest do pêndulo). Gerado em 2027-01-02 07:42 UTC.
> Amostra: 19098 pontos de 5 min do diário de assertividade, 66 pregões de referência; treino até 2026-12-01 (exclusive, 13080 pontos), teste depois (6018 pontos).
> Regras registradas em 08/12/2026, antes de rodar no teste (cabeçalho de `assets/fast-turn.js`). O treino serviu para explorar 33 combinações de parâmetros. Modo sombra. Material educacional; não é recomendação de investimento.

## Por que o aviso chega tarde

- A **nota** não atrasa: o pico da correlação entre a variação da nota e a do SPY é no mesmo passo de 5 min (`docs/ESTUDO-ASSERTIVIDADE-PENDULO.md`).
- O atraso está nos **gatilhos**. A troca de faixa (🧭) só acontece quando a nota atravessa −20/+20/±60 com folga, e a nota é o acumulado desde o fechamento: depois de uma virada ela ainda precisa percorrer o caminho de volta. O radar (🔄) espera médias de 15 e 60 min, t ≥ 2 e força ≥ 40/70.
- Régua: "tarde à virada" = minutos desde o extremo do SPY nas 2 h anteriores. Avisar num horário **sorteado** dá a mediana da última linha da tabela.

## Teste (fora da amostra)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 39 | 90 min | 20% | 44.4% | 48.6% | -0.04 |
| Radar ⚠ tendência | 125 | 60 min | 22.5% | 39.8% | 41.9% | -0.03 |
| Radar ‼ confirmada | 50 | 70 min | 15.5% | 43.8% | 43.5% | -0.05 |
| **⚡ Virada rápida** | 83 | 20 min | 34.5% | 44.3% | 46.2% | -0.03 |
| ⚡ depois de perna < 20 | 32 | 25 min | 35% | 54.8% | 51.6% | -0.02 |
| ⚡ depois de perna ≥ 20 | 51 | 15 min | 34% | 37.5% | 42.6% | -0.03 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 51 | 100 min | 34% | 60.4% | 53.2% | 0.03 |
| Horário e sentido sorteados | 781 | 25 min | 34% | 33.1% | 35.7% | 0 |

### HV1: virada rápida como gatilho de virada — **reprovada**

- (a) chega ≥ 15 min antes do radar ⚠: **sim** (20 min × 60 min)
- (b) sobra ≥ 5 p.p. a mais que o radar ⚠: **sim** (34.5% × 22.5%)
- (c) SPY segue o sentido em 30 min em ≥ 55%, ≥ 20 eventos: **não** (44.3% de 83)

### HV2: recuo em perna grande = continuação — **reprovada**

- (a) SPY retoma o sentido da perna em 30 min em ≥ 60%, ≥ 20 eventos: **sim** (60.4% de 51)
- (b) movimento médio do SPY em 30 min no sentido da perna > 0: **sim** (0.03 z)
- (c) bootstrap por pregão p < 0,05: **não** (p = 0.061)

### Por sessão (teste, virada rápida)

| Sessão | Eventos | Tarde à virada | Sobrava | SPY segue em 30 min |
| --- | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 29 | 25 min | 41.5% | 62.1% |
| Pregão | 46 | 15 min | 30% | 35.7% |
| Pós (16h–20h) | 3 | 20 min | 0.5% | 33.3% |
| Noite (futuros) | 5 | 15 min | 0% | 20% |

## Treino (onde os parâmetros foram escolhidos)

| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Troca de faixa (aviso 🧭) | 78 | 95 min | 23% | 41% | 59.7% | 0 |
| Radar ⚠ tendência | 359 | 55 min | 25% | 45.9% | 48% | -0.03 |
| Radar ‼ confirmada | 126 | 62.5 min | 22% | 48% | 52.5% | 0.03 |
| **⚡ Virada rápida** | 215 | 20 min | 34% | 44% | 43.6% | -0.03 |
| ⚡ depois de perna < 20 | 112 | 20 min | 35% | 51.4% | 49.5% | 0 |
| ⚡ depois de perna ≥ 20 | 103 | 15 min | 30% | 36% | 37.4% | -0.06 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) | 103 | 105 min | 34.5% | 61% | 62.6% | 0.06 |
| Horário e sentido sorteados | 1706 | 55 min | 37% | 44.3% | 45% | -0.01 |

## Como ler

- **Velocidade × acerto**: um aviso mais rápido sai mais perto da virada, mas a nota é feita dos próprios preços e não antecipa o SPY. Se o acerto do lado ficar perto de 50%, o aviso diz "virou agora", não "vai continuar".
- **Resolução**: o diário tem um ponto a cada 5 min. No app e no push a trilha termina no preço ao vivo, então o aviso sai no minuto em que a volta passa do limite.
- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros. O diário cresce todo dia e o estudo se refaz sozinho: veredito firme com ≥ 60 pregões no teste. Não reajustar os parâmetros pelo resultado.
