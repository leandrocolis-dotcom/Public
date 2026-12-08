# Estudo: pré, pós e noite × pregão, por regime e pêndulo (modo sombra)

Gerado em 2026-12-08 por `scripts/session-study.mjs` a partir de `data/pend-accuracy-journal.json` (nota do pêndulo de 1 dia e SPY a cada 5 min, mesma regra da Início) e `data/hist/SPY.csv`. **47 ciclos completos** (pregões de 2026-09-30 a 2026-12-07). Unidade: desvios diários do SPY (σ de 250 pregões; 1 σ ≈ 0,95% no período). Ciclo = pós de D → noite → pré de D+1 → pregão de D+1. Não muda nota, pesos, telas nem avisos. Amostra pequena: p-valores são só orientação (sem correção por múltiplos testes). Material educacional; não é recomendação de investimento.

## 1. Onde o SPY anda

| Sessão                  | Média (σ) | Média do tamanho (σ) | Desvio (σ) | Parte da variância |
| ----------------------- | --------- | -------------------- | ---------- | ------------------ |
| Pós (16h–20h)           | 0.01      | 0.29                 | 0.39       | 7%                 |
| Noite (20h–4h, futuros) | -0.01     | 0.27                 | 0.35       | 5%                 |
| Pré (4h–9h30)           | 0.08      | 0.39                 | 0.72       | 23%                |
| Pregão (9h30–16h)       | -0.21     | 0.76                 | 1.22       | 65%                |

## 2. O fora do pregão anuncia o pregão?

| Relação                                        | Correlação | Mesmo sinal | n   | p (sinal) |
| ---------------------------------------------- | ---------- | ----------- | --- | --------- |
| Fechamento→abertura (pós+noite+pré) × pregão   | 0.01       | 53%         | 47  | 0.662     |
| Só o pré × pregão                              | 0.00       | 51%         | 47  | 0.884     |
| Pregão de ontem × fechamento→abertura seguinte | -0.33      | 41%         | 46  | 0.238     |
| Pós × noite+pré seguintes                      | 0.32       | —           | —   | —         |
| 1ª hora (9h30–10h30) × resto do pregão         | 0.39       | 49%         | 47  | 0.884     |

## 3. Quanto o pêndulo captura

**Ao mesmo tempo** (a nota acompanha o SPY em cada sessão; correlação nota × z por ponto de 5 min):

| Sessão                  | Correlação | Pontos |
| ----------------------- | ---------- | ------ |
| Pós (16h–20h)           | 0.57       | 2256   |
| Noite (20h–4h, futuros) | 0.76       | 4752   |
| Pré (4h–9h30)           | 0.80       | 3102   |
| Pregão (9h30–16h)       | 0.83       | 3666   |

Nota na abertura × fechamento→abertura: correlação 0.78 (a nota já incorpora a noite).

**À frente** (a nota antecipa o que vem?):

| Leitura → o que vem | Correlação | t | Acerto de sinal (|nota| ≥ 20) | n |
|---|---|---|---|---|
| Nota às 9h30 → pregão | 0.16 | 1.06 | 66% | 32 |
| Nota às 10h30 → 10h30–16h | 0.13 | 0.86 | 55% | 29 |
| Nota no fechamento → fechamento→abertura seguinte | -0.17 | -1.13 | 43% | 28 |

Pregão ~ fechamento→abertura + nota às 9h30 (a nota agrega além do próprio SPY?): coef. do SPY -0.342 (t -1.24), coef. da nota 0.0166 por ponto (t 1.64), R² 0.06, n 47.

## 4. Por cenário

**Pela nota do pêndulo na abertura:**

| Cenário                         | Dias | Fech.→abertura (σ) | Pregão (σ) | Pregão em alta |
| ------------------------------- | ---- | ------------------ | ---------- | -------------- |
| Nota de abertura ≥ +20 (risco)  | 16   | 0.85               | 0.18       | 75%            |
| Nota entre −20 e +20 (neutro)   | 15   | 0.06               | -0.68      | 40%            |
| Nota de abertura ≤ −20 (defesa) | 16   | -0.82              | -0.15      | 44%            |

| Faixa na abertura | Dias | Fech.→abertura (σ) | Pregão (σ) | Pregão em alta | Pregão contra a abertura |
| ----------------- | ---- | ------------------ | ---------- | -------------- | ------------------------ |
| Defesa            | 15   | -0.85              | -0.11      | 47%            | 47%                      |
| Neutro            | 16   | 0.04               | -0.69      | 38%            | 69%                      |
| Risco             | 16   | 0.85               | 0.18       | 75%            | 25%                      |

**Pela tendência diária do SPY (MM50 e MM200, no fechamento de D):**

| Tendência | Dias | Pós   | Noite | Pré  | Pregão | Nota 9h30 × pregão | Fech.→abertura × pregão |
| --------- | ---- | ----- | ----- | ---- | ------ | ------------------ | ----------------------- |
| alta      | 17   | -0.10 | 0.02  | 0.01 | -0.08  | 0.03               | 0.12                    |
| misto     | 22   | 0.01  | -0.03 | 0.14 | -0.23  | 0.36               | 0.43                    |
| baixa     | 8    | 0.23  | 0.00  | 0.08 | -0.40  | -0.01              | -0.22                   |

## 5. Quando o regime muda

Troca de faixa da nota (5 faixas) e o SPY depois, no sentido da troca (σ; positivo = o mercado seguiu a troca). Confirmada = a faixa nova se mantém 30 min.

| Sessão da troca         | Trocas | Por ciclo | Confirmadas | +30 min | +60 min | +60 min (confirmadas) | Até o fechamento | Seguiu até o fechamento |
| ----------------------- | ------ | --------- | ----------- | ------- | ------- | --------------------- | ---------------- | ----------------------- |
| Pós (16h–20h)           | 26     | 0.6       | 38%         | 0.01    | -0.02   | 0.01                  | 0.15             | 54%                     |
| Noite (20h–4h, futuros) | 137    | 2.9       | 36%         | 0.00    | 0.04    | 0.16                  | 0.05             | 54%                     |
| Pré (4h–9h30)           | 80     | 1.7       | 51%         | 0.00    | -0.01   | 0.01                  | 0.01             | 48%                     |
| Pregão (9h30–16h)       | 166    | 3.5       | 36%         | -0.03   | -0.02   | 0.20                  | 0.02             | 48%                     |

**Virada de lado entre fechamento e abertura** (nota no fechamento de D em um lado do neutro ±20 e na abertura de D+1 no outro lado): 21 casos; o pregão seguiu o lado novo em 57%.

| Pregão     | Virou para | Fech.→abertura (σ) | Pregão (σ) | Seguiu |
| ---------- | ---------- | ------------------ | ---------- | ------ |
| 2026-10-02 | risco      | 1.07               | -0.16      | não    |
| 2026-10-07 | defesa     | -0.56              | 0.26       | não    |
| 2026-10-09 | risco      | 0.41               | 0.31       | sim    |
| 2026-10-16 | risco      | 0.09               | -1.46      | não    |
| 2026-10-19 | risco      | 0.67               | -0.14      | não    |
| 2026-10-20 | defesa     | -0.16              | 0.57       | não    |
| 2026-10-21 | risco      | 0.19               | 0.47       | sim    |
| 2026-10-22 | defesa     | -0.94              | -0.53      | sim    |
| 2026-10-27 | risco      | 0.35               | 0.36       | sim    |
| 2026-10-30 | defesa     | -1.52              | -0.70      | sim    |
| 2026-11-02 | risco      | 0.61               | -1.20      | não    |
| 2026-11-04 | risco      | 1.41               | 0.64       | sim    |
| 2026-11-09 | risco      | 1.29               | 1.47       | sim    |
| 2026-11-11 | risco      | 1.05               | 0.48       | sim    |
| 2026-11-12 | defesa     | -0.68              | 0.28       | não    |
| 2026-11-16 | defesa     | -1.02              | -1.19      | sim    |
| 2026-11-23 | risco      | 4.64               | 0.61       | sim    |
| 2026-11-24 | defesa     | -1.18              | 0.67       | não    |
| 2026-11-30 | risco      | 0.53               | 0.02       | sim    |
| 2026-12-03 | defesa     | -0.74              | 0.76       | não    |
| 2026-12-04 | defesa     | -0.49              | -1.08      | sim    |

## 6. Semanas e dias da semana

Soma no período: fechamento→abertura 1.39 σ × pregão -9.68 σ. Nota média da semana (no fechamento) × SPY da mesma semana: 0.71; × semana seguinte: -0.72 (11 semanas).

| Semana (seg.) | Pregões | Fech.→abertura (σ) | Pregão (σ) | Nota média no fechamento |
| ------------- | ------- | ------------------ | ---------- | ------------------------ |
| 2026-09-28    | 3       | 1.82               | -0.97      | 11                       |
| 2026-10-05    | 5       | 0.25               | 1.16       | 10                       |
| 2026-10-12    | 5       | -1.04              | -1.43      | -20                      |
| 2026-10-19    | 5       | -0.88              | 0.37       | 2                        |
| 2026-10-26    | 5       | -1.18              | 0.52       | 11                       |
| 2026-11-02    | 5       | 1.93               | -5.15      | -5                       |
| 2026-11-09    | 5       | 1.24               | 1.78       | 23                       |
| 2026-11-16    | 5       | -0.38              | -9.61      | -44                      |
| 2026-11-23    | 3       | 0.66               | 3.78       | 1                        |
| 2026-11-30    | 5       | -0.49              | 0.36       | 9                        |
| 2026-12-07    | 1       | -0.53              | -0.48      | -44                      |

| Dia | n   | Fech.→abertura (σ) | Pregão (σ) | Tamanho fech.→abertura | Tamanho pregão |
| --- | --- | ------------------ | ---------- | ---------------------- | -------------- |
| seg | 10  | 0.69               | 0.00       | 1.00                   | 0.63           |
| ter | 9   | -0.10              | 0.20       | 0.42                   | 0.39           |
| qua | 10  | -0.05              | 0.25       | 0.74                   | 0.67           |
| qui | 9   | -0.33              | -0.77      | 0.73                   | 1.29           |
| sex | 9   | -0.13              | -0.79      | 0.60                   | 0.86           |

## Leitura

- **Prévia com 47 pregões (30/09 a 07/12/2026), uma fase de mercado só, sem correção por múltiplos testes: nada aqui vira regra ou aviso.** Validar com pregões novos (o diário cresce sozinho todo dia).
- **Ressalva de método:** à noite (20h–4h) o SPY quase não negocia e o diário repete a última cotação; o que os futuros andam de madrugada só aparece no SPY às 4h, no começo do pré. Leia "noite + pré" juntos: a perna "noite" sozinha subestima o movimento. O salto de 23/11 (+5,0% na abertura, depois de −3,7% em 20/11) é real, não erro de dado.
- **O pregão regular manda:** cerca de 65% da variância do ciclo acontece entre 9h30 e 16h; o pré responde por ~23%, o pós por ~7% e a noite por ~5%. Na soma do período o pregão caiu −9,7σ e o fechamento→abertura subiu +1,4σ: a queda de novembro veio quase toda com a bolsa aberta.
- **O fora do pregão NÃO anuncia o pregão:** o movimento do fechamento até a abertura (pós + noite + pré) e o pregão seguinte têm correlação ~0 (r 0,01; mesmo sinal em 53%, coin flip). O pré sozinho, idem (r 0,00). Gap não é tendência neste período.
- **O que se vê é reversão de um dia para o outro:** o pregão de ontem e o fechamento→abertura seguinte andam em sentidos opostos (r −0,33; mesmo sinal em só 41%). E o pós continua na noite e no pré (r +0,32).
- **A 1ª hora tem informação sobre o tamanho, não sobre a direção:** 9h30–10h30 × resto do pregão r +0,39, mas o mesmo sinal só 49%: os dias grandes são grandes nas duas partes.
- **Ao mesmo tempo, o pêndulo acompanha bem o SPY no pregão (r 0,83) e no pré (0,80), menos na noite (0,76) e pior no pós (0,57).** O pós é onde a nota mais se descola do preço: menos ativos negociando e bolsas de fora fechadas.
- **À frente, a nota de abertura tem sinal fraco, mas é o único que aparece:** com |nota| ≥ 20 às 9h30, o pregão seguiu o lado da nota em 66% dos dias (n 32, p ≈ 0,08). E controlando pelo próprio fechamento→abertura do SPY, a nota ainda agrega (t 1,6): a informação vem dos outros ativos do pêndulo (crédito, VIX, regiões), não do gap do SPY. Às 10h30 o sinal cai (55%) e a nota do fechamento não prevê a noite (43%).
- **Cenários pela nota de abertura:** Risco (≥ +20) → pregão em alta em 75% dos dias (+0,18σ em média, só 25% contra a abertura). Defesa (≤ −20) → 44% em alta, −0,15σ. **Neutro (entre −20 e +20) foi o pior:** 40% em alta, −0,68σ e 69% dos pregões contra o rumo da abertura. Abertura sem convicção do pêndulo = maior risco de o dia virar.
- **Tendência diária (MM50/MM200):** em tendência mista a abertura ajuda a ler o pregão (fechamento→abertura × pregão r +0,43; nota × pregão +0,36); em alta clara e em baixa clara, não (em baixa, sinal invertido, n 8). Em baixa, o pós subiu em média (+0,23σ) e o pregão caiu (−0,40σ): repique fora do horário, venda no horário.
- **Quando o regime muda:** troca de faixa sem confirmação é ruído (o SPY anda contra a troca nos 30 min seguintes no pregão). **Confirmada (faixa nova por 30 min) vale:** +0,20σ a favor em 60 min no pregão e +0,16σ na noite. Mas só ~36% das trocas no pregão e na noite se confirmam (51% no pré). No pregão são 3,5 trocas por dia: excesso de vai e volta.
- **Virada de lado entre fechamento e abertura** (nota fecha de um lado do ±20 e abre do outro): 21 casos em 47 pregões; o pregão seguiu o lado novo em 57% (12 de 21), pouco acima do acaso. Viradas para risco com abertura forte (≥ +1σ) seguiram em 4 de 5.
- **Semanas:** a nota média da semana acompanha o SPY da mesma semana (r +0,71) e se opõe à semana seguinte (r −0,72, só 10 semanas): semanas de nota muito negativa vieram seguidas de repique. Segunda-feira concentra o maior fechamento→abertura (média +0,69σ, fim de semana); quinta e sexta, os pregões mais fracos (−0,77σ e −0,79σ).
- **Quanto estamos capturando, em uma frase:** o pêndulo descreve bem o que está acontecendo (r ~0,8 em tempo real, exceto no pós), mas prevê pouco: um viés de ~66% no lado do pregão quando a abertura tem convicção, o alerta de abertura neutra e a regra de só confiar em troca de faixa confirmada. Nenhum desses passa ainda num teste formal.
