# Estudo: virada rápida do pêndulo (avisar a virada mais cedo)

> `node scripts/fast-turn-study.mjs` → `data/fast-turn-study.json` (cron diário, depois do backtest do pêndulo). Gerado em 2026-12-08 21:24 UTC.
> Amostra: 14549 pontos de 5 min do diário de assertividade, 50 pregões de referência; treino até 2026-11-13 (exclusive, 9648 pontos), teste depois (4901 pontos).
> Regras registradas em 08/12/2026, antes de rodar no teste (cabeçalho de `assets/fast-turn.js`). O treino serviu para explorar 33 combinações de parâmetros. Modo sombra. Material educacional; não é recomendação de investimento.

## Por que o aviso chega tarde

- A **nota** não atrasa: o pico da correlação entre a variação da nota e a do SPY é no mesmo passo de 5 min (`docs/ESTUDO-ASSERTIVIDADE-PENDULO.md`).
- O atraso está nos **gatilhos**. A troca de faixa (🧭) só acontece quando a nota atravessa −20/+20/±60 com folga, e a nota é o acumulado desde o fechamento: depois de uma virada ela ainda precisa percorrer o caminho de volta. O radar (🔄) espera médias de 15 e 60 min, t ≥ 2 e força ≥ 40/70.
- Régua: "tarde à virada" = minutos desde o extremo do SPY nas 2 h anteriores. Avisar num horário **sorteado** dá a mediana da última linha da tabela.

## Teste (fora da amostra)

| Gatilho                                     | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| ------------------------------------------- | ------: | -----------------------: | ------: | ------------------: | --------: | ------------------------------: |
| Troca de faixa (aviso 🧭)                   |      37 |                   75 min |     22% |               32.4% |     56.8% |                           -0.01 |
| Radar ⚠ tendência                           |     132 |                   60 min |   20.5% |               42.7% |     48.8% |                           -0.07 |
| Radar ‼ confirmada                          |      46 |                   65 min |     22% |                 37% |       50% |                               0 |
| **⚡ Virada rápida**                        |      82 |                   20 min |     30% |                 40% |       40% |                           -0.07 |
| ⚡ depois de perna < 20                     |      38 |                   25 min |     26% |               37.8% |     35.1% |                           -0.05 |
| ⚡ depois de perna ≥ 20                     |      44 |                   15 min |     32% |               41.9% |     44.2% |                           -0.08 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) |      44 |                   85 min |     41% |               55.8% |     55.8% |                            0.08 |
| Horário e sentido sorteados                 |     637 |                   40 min |     31% |               37.8% |     35.5% |                           -0.01 |

### HV1: virada rápida como gatilho de virada — **reprovada**

- (a) chega ≥ 15 min antes do radar ⚠: **sim** (20 min × 60 min)
- (b) sobra ≥ 5 p.p. a mais que o radar ⚠: **sim** (30% × 20.5%)
- (c) SPY segue o sentido em 30 min em ≥ 55%, ≥ 20 eventos: **não** (40% de 82)

### HV2: recuo em perna grande = continuação — **reprovada**

- (a) SPY retoma o sentido da perna em 30 min em ≥ 60%, ≥ 20 eventos: **não** (55.8% de 44)
- (b) movimento médio do SPY em 30 min no sentido da perna > 0: **sim** (0.08 z)
- (c) bootstrap por pregão p < 0,05: **não** (p = 0.153)

### Por sessão (teste, virada rápida)

| Sessão          | Eventos | Tarde à virada | Sobrava | SPY segue em 30 min |
| --------------- | ------: | -------------: | ------: | ------------------: |
| Pré (4h–9h30)   |      26 |         20 min |   30.5% |                 50% |
| Pregão          |      33 |         15 min |     34% |               35.5% |
| Pós (16h–20h)   |       3 |         20 min |     12% |               33.3% |
| Noite (futuros) |      20 |         20 min |     24% |                 35% |

## Treino (onde os parâmetros foram escolhidos)

| Gatilho                                     | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| ------------------------------------------- | ------: | -----------------------: | ------: | ------------------: | --------: | ------------------------------: |
| Troca de faixa (aviso 🧭)                   |      52 |                   90 min |     23% |               46.2% |     60.8% |                            0.01 |
| Radar ⚠ tendência                           |     275 |                   55 min |     26% |               47.8% |     47.9% |                               0 |
| Radar ‼ confirmada                          |     100 |                 62.5 min |   21.5% |               52.6% |       50% |                            0.03 |
| **⚡ Virada rápida**                        |     165 |                   20 min |     35% |               44.1% |     45.5% |                           -0.02 |
| ⚡ depois de perna < 20                     |      89 |                   20 min |     35% |               52.9% |       53% |                            0.01 |
| ⚡ depois de perna ≥ 20                     |      76 |                   20 min |     30% |               33.8% |       37% |                           -0.05 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) |      76 |                  110 min |     31% |               63.5% |       63% |                            0.05 |
| Horário e sentido sorteados                 |    1260 |                   60 min |     38% |               47.2% |     47.8% |                           -0.01 |

## Como ler

- **Velocidade × acerto**: um aviso mais rápido sai mais perto da virada, mas a nota é feita dos próprios preços e não antecipa o SPY. Se o acerto do lado ficar perto de 50%, o aviso diz "virou agora", não "vai continuar".
- **Resolução**: o diário tem um ponto a cada 5 min. No app e no push a trilha termina no preço ao vivo, então o aviso sai no minuto em que a volta passa do limite.
- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros. O diário cresce todo dia e o estudo se refaz sozinho: veredito firme com ≥ 60 pregões no teste. Não reajustar os parâmetros pelo resultado.
