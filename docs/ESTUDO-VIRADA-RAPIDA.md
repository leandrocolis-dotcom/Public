# Estudo: virada rápida do pêndulo (avisar a virada mais cedo)

> `node scripts/fast-turn-study.mjs` → `data/fast-turn-study.json` (cron diário, depois do backtest do pêndulo). Gerado em 2026-12-10 15:22 UTC.
> Amostra: 15053 pontos de 5 min do diário de assertividade, 51 pregões de referência; treino até 2026-11-16 (exclusive, 9960 pontos), teste depois (5093 pontos).
> Regras registradas em 08/12/2026, antes de rodar no teste (cabeçalho de `assets/fast-turn.js`). O treino serviu para explorar 33 combinações de parâmetros. Modo sombra. Material educacional; não é recomendação de investimento.

## Por que o aviso chega tarde

- A **nota** não atrasa: o pico da correlação entre a variação da nota e a do SPY é no mesmo passo de 5 min (`docs/ESTUDO-ASSERTIVIDADE-PENDULO.md`).
- O atraso está nos **gatilhos**. A troca de faixa (🧭) só acontece quando a nota atravessa −20/+20/±60 com folga, e a nota é o acumulado desde o fechamento: depois de uma virada ela ainda precisa percorrer o caminho de volta. O radar (🔄) espera médias de 15 e 60 min, t ≥ 2 e força ≥ 40/70.
- Régua: "tarde à virada" = minutos desde o extremo do SPY nas 2 h anteriores. Avisar num horário **sorteado** dá a mediana da última linha da tabela.

## Teste (fora da amostra)

| Gatilho                                     | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| ------------------------------------------- | ------: | -----------------------: | ------: | ------------------: | --------: | ------------------------------: |
| Troca de faixa (aviso 🧭)                   |      44 |                   85 min |     21% |               33.3% |     52.5% |                           -0.05 |
| Radar ⚠ tendência                           |     146 |                   60 min |     23% |               39.9% |     47.5% |                           -0.09 |
| Radar ‼ confirmada                          |      57 |                   75 min |     24% |                 40% |     54.7% |                           -0.02 |
| **⚡ Virada rápida**                        |      90 |                   20 min |     32% |               43.7% |       40% |                           -0.03 |
| ⚡ depois de perna < 20                     |      35 |                   20 min |     30% |               44.1% |     38.2% |                           -0.03 |
| ⚡ depois de perna ≥ 20                     |      55 |                   15 min |   34.5% |               43.4% |     41.2% |                           -0.03 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) |      55 |                   80 min |     37% |               54.7% |     56.9% |                            0.03 |
| Horário e sentido sorteados                 |     665 |                   30 min |     36% |               35.2% |     35.6% |                            0.01 |

### HV1: virada rápida como gatilho de virada — **reprovada**

- (a) chega ≥ 15 min antes do radar ⚠: **sim** (20 min × 60 min)
- (b) sobra ≥ 5 p.p. a mais que o radar ⚠: **sim** (32% × 23%)
- (c) SPY segue o sentido em 30 min em ≥ 55%, ≥ 20 eventos: **não** (43.7% de 90)

### HV2: recuo em perna grande = continuação — **reprovada**

- (a) SPY retoma o sentido da perna em 30 min em ≥ 60%, ≥ 20 eventos: **não** (54.7% de 55)
- (b) movimento médio do SPY em 30 min no sentido da perna > 0: **sim** (0.03 z)
- (c) bootstrap por pregão p < 0,05: **não** (p = 0.21)

### Por sessão (teste, virada rápida)

| Sessão          | Eventos | Tarde à virada | Sobrava | SPY segue em 30 min |
| --------------- | ------: | -------------: | ------: | ------------------: |
| Pré (4h–9h30)   |      30 |         20 min |     33% |               56.7% |
| Pregão          |      40 |         15 min |   39.5% |               40.5% |
| Pós (16h–20h)   |       3 |         20 min |     12% |               33.3% |
| Noite (futuros) |      17 |         20 min |     19% |               29.4% |

## Treino (onde os parâmetros foram escolhidos)

| Gatilho                                     | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |
| ------------------------------------------- | ------: | -----------------------: | ------: | ------------------: | --------: | ------------------------------: |
| Troca de faixa (aviso 🧭)                   |      54 |                 92.5 min |     23% |               46.3% |     60.4% |                               0 |
| Radar ⚠ tendência                           |     280 |                   55 min |     26% |               47.6% |     48.1% |                               0 |
| Radar ‼ confirmada                          |     101 |                   60 min |     22% |                 52% |     50.5% |                            0.03 |
| **⚡ Virada rápida**                        |     168 |                   20 min |     35% |               44.5% |     45.3% |                           -0.02 |
| ⚡ depois de perna < 20                     |      91 |                   20 min |     36% |               53.9% |     52.9% |                            0.01 |
| ⚡ depois de perna ≥ 20                     |      77 |                   20 min |     29% |               33.3% |     36.5% |                           -0.06 |
| Recuo em perna ≥ 20, sentido da PERNA (HV2) |      77 |                  110 min |     32% |                 64% |     63.5% |                            0.06 |
| Horário e sentido sorteados                 |    1299 |                   60 min |     38% |               47.7% |     48.2% |                           -0.01 |

## Como ler

- **Velocidade × acerto**: um aviso mais rápido sai mais perto da virada, mas a nota é feita dos próprios preços e não antecipa o SPY. Se o acerto do lado ficar perto de 50%, o aviso diz "virou agora", não "vai continuar".
- **Resolução**: o diário tem um ponto a cada 5 min. No app e no push a trilha termina no preço ao vivo, então o aviso sai no minuto em que a volta passa do limite.
- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros. O diário cresce todo dia e o estudo se refaz sozinho: veredito firme com ≥ 60 pregões no teste. Não reajustar os parâmetros pelo resultado.
