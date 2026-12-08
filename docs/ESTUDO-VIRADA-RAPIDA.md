# Estudo: virada rápida do pêndulo (avisar a virada mais cedo)

> `node scripts/fast-turn-study.mjs` → `data/fast-turn-study.json` (cron diário, depois do backtest do pêndulo). Gerado em 2026-12-08 15:10 UTC.
> Amostra: 14435 pontos de 5 min do diário de assertividade, 49 pregões de referência; treino até 2026-11-12 (exclusive, 9360 pontos), teste depois (5075 pontos).
> Regras registradas em 08/12/2026, antes de rodar no teste (cabeçalho de `assets/fast-turn.js`). O treino serviu para explorar 33 combinações de parâmetros. Modo sombra. Material educacional; não é recomendação de investimento.

## Por que o aviso chega tarde

- A **nota** não atrasa: o pico da correlação entre a variação da nota e a do SPY é no mesmo passo de 5 min (`docs/ESTUDO-ASSERTIVIDADE-PENDULO.md`).
- O atraso está nos **gatilhos**. A troca de faixa (🧭) só acontece quando a nota atravessa −20/+20/±60 com folga, e a nota é o acumulado desde o fechamento: depois de uma virada ela ainda precisa percorrer o caminho de volta. O radar (🔄) espera médias de 15 e 60 min, t ≥ 2 e força ≥ 40/70.
- Régua: "tarde à virada" = minutos desde o extremo do SPY nas 2 h anteriores. Avisar num horário **sorteado** dá a mediana da última linha da tabela.

## Teste (fora da amostra)

| Gatilho                                     | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| ------------------------------------------- | ------: | -----------------------: | ------: | ------------------: | --------: | ------------------------------: |
| Troca de faixa (aviso 🧭)                   |      35 |                   90 min |     24% |               31.4% |     58.8% |                           -0.01 |
| Radar ⚠ tendência                           |     135 |                   60 min |     20% |               43.2% |     49.2% |                           -0.07 |
| Radar ‼ confirmada                          |      44 |                   65 min |   25.5% |               38.6% |     54.5% |                            0.02 |
| **⚡ Virada rápida**                        |      83 |                   20 min |   29.5% |               41.3% |     41.3% |                           -0.06 |
| ⚡ depois de perna < 20                     |      39 |                   25 min |     19% |               35.1% |     35.1% |                           -0.05 |
| ⚡ depois de perna ≥ 20                     |      44 |                 17.5 min |     32% |               46.5% |     46.5% |                           -0.07 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) |      44 |                 87.5 min |   39.5% |               51.2% |     53.5% |                            0.07 |
| Horário e sentido sorteados                 |     660 |                   40 min |     36% |               37.8% |     39.3% |                           -0.01 |

### HV1: virada rápida como gatilho de virada — **reprovada**

- (a) chega ≥ 15 min antes do radar ⚠: **sim** (20 min × 60 min)
- (b) sobra ≥ 5 p.p. a mais que o radar ⚠: **sim** (29.5% × 20%)
- (c) SPY segue o sentido em 30 min em ≥ 55%, ≥ 20 eventos: **não** (41.3% de 83)

### HV2: recuo em perna grande = continuação — **reprovada**

- (a) SPY retoma o sentido da perna em 30 min em ≥ 60%, ≥ 20 eventos: **não** (51.2% de 44)
- (b) movimento médio do SPY em 30 min no sentido da perna > 0: **sim** (0.07 z)
- (c) bootstrap por pregão p < 0,05: **não** (p = 0.371)

### Por sessão (teste, virada rápida)

| Sessão          | Eventos | Tarde à virada | Sobrava | SPY segue em 30 min |
| --------------- | ------: | -------------: | ------: | ------------------: |
| Pré (4h–9h30)   |      28 |         20 min |   30.5% |               48.1% |
| Pregão          |      30 |       22.5 min |     33% |               39.3% |
| Pós (16h–20h)   |       4 |         25 min |     23% |                 25% |
| Noite (futuros) |      21 |         20 min |     29% |               38.1% |

## Treino (onde os parâmetros foram escolhidos)

| Gatilho                                     | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| ------------------------------------------- | ------: | -----------------------: | ------: | ------------------: | --------: | ------------------------------: |
| Troca de faixa (aviso 🧭)                   |      50 |                   90 min |     23% |                 46% |       60% |                               0 |
| Radar ⚠ tendência                           |     265 |                   55 min |   26.5% |               47.7% |     47.9% |                               0 |
| Radar ‼ confirmada                          |      98 |                 62.5 min |   20.5% |               51.6% |     48.9% |                            0.02 |
| **⚡ Virada rápida**                        |     159 |                   20 min |     35% |               44.5% |     45.3% |                           -0.02 |
| ⚡ depois de perna < 20                     |      87 |                   20 min |     35% |               54.1% |     53.1% |                            0.01 |
| ⚡ depois de perna ≥ 20                     |      72 |                   20 min |     30% |               32.9% |     36.2% |                           -0.06 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) |      72 |                107.5 min |     31% |               64.3% |     63.8% |                            0.06 |
| Horário e sentido sorteados                 |    1222 |                   60 min |     38% |               47.2% |     47.9% |                           -0.01 |

## Como ler

- **Velocidade × acerto**: um aviso mais rápido sai mais perto da virada, mas a nota é feita dos próprios preços e não antecipa o SPY. Se o acerto do lado ficar perto de 50%, o aviso diz "virou agora", não "vai continuar".
- **Resolução**: o diário tem um ponto a cada 5 min. No app e no push a trilha termina no preço ao vivo, então o aviso sai no minuto em que a volta passa do limite.
- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros. O diário cresce todo dia e o estudo se refaz sozinho: veredito firme com ≥ 60 pregões no teste. Não reajustar os parâmetros pelo resultado.
