# Estudo: assertividade do pêndulo (nota de 1 dia × SPY de fato)

> `node scripts/pend-accuracy-study.mjs` → `data/pend-accuracy.json` + diário `data/pend-accuracy-journal.json` (cron diário, `fechamento.yml`). Gerado em 2026-12-01 22:43 UTC.
> Amostra: 29/09, 16:00 a 01/12, 17:40 (horário de NY), 13101 pontos de 5 min, 45 pregões de referência.
> Nota refeita com a mesma regra da Início (`regimeAt`); mercado de fato = SPY (ES=F fora do pregão) desde o fechamento de referência, em desvios de um dia (z).
> Modo sombra: nada aqui muda pesos, avisos ou a nota. Material educacional; não é recomendação de investimento.

## Resumo

| Pergunta | Métrica | Valor | Leitura boa |
| --- | --- | ---: | --- |
| Mostra o lado certo? | Coerência (nota fora do neutro × lado do SPY) | 100% | ≥ 80% |
| Acompanha o tamanho? | Spearman nota × z | 0.86 | ≥ 0,7 |
| Tem atraso? | Pico da correlação Δnota × ΔSPY | 0 min (r 0.42) | 0 min |
| Atraso espalhado? | Parte da resposta depois do mesmo passo | 18% | < 30% |
| Reage a choques? | Choques de 0.5σ em 30 min com reação de 10 pts | 65.2% de 92 | ≥ 80% |
| Quanto atrasa no choque? | Mediana (reação da nota − metade do choque no SPY) | 0 min | ≤ 5 min |
| Troca de faixa confirma? | SPY segue o sentido em 30 / 60 min | 40% / 59.5% de 80 | > 55% |
| Vai e volta? | Faixa desfeita em até 30 min | 6.3% | < 25% |
| Chega tarde à virada? | Mediana de minutos desde o extremo do SPY | 92.5 min | ≤ 15 min |
| Ainda vale entrar? | Mediana do movimento que sobrava ao trocar de faixa | 23% | ≥ 40% |
| Intensidade em ordem? | Escada por faixa (Spearman) / por z | 1 / 1 | 1 / 1 |
| Calibração | Pontos de nota por desvio do SPY · R² | 21.59 · 0.65 | R² ≥ 0,5 |
| Prevê os próximos 30 min? | Acerto do lado (base: SPY sobe 46.4%) | 53.1% | > 52% |
| Prevê os próximos 60 min? | Acerto do lado (base: SPY sobe 47.1%) | 56.3% | > 52% |

Os limiares de "leitura boa" são referência de trabalho, fixados antes de olhar o resultado (26/11/2026); não são teste de significância.

## Por sessão

| Sessão | Pontos | Coerência | ρ | Atraso (pico) | Atraso no choque | Reagiu | Trocas | Confirma 30 min | Vai e volta | Tarde à virada | À frente 30 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 2904 | 100% | 0.89 | 0 min | 0 min | 71.4% | 14 | 27.3% | 0% | 62.5 min | 52.2% |
| Pregão | 3396 | 100% | 0.93 | 0 min | 0 min | 62.3% | 35 | 40% | 14.3% | 40 min | 54% |
| Pós (16h–20h) | 2133 | 100% | 0.6 | 0 min | 0 min | 60% | 2 | 0% | 0% | 105 min | 39.2% |
| Noite (futuros) | 4668 | 100% | 0.77 | 0 min | 0 min | 100% | 24 | 50% | 0% | 90 min | 52.8% |

## Intensidade

| Faixa da nota | Pontos | z médio do SPY | Mediana de \|z\| |
| --- | ---: | ---: | ---: |
| Defesa forte | 173 | -3.1 | 2.77 |
| Defesa | 2014 | -0.92 | 0.8 |
| Neutro | 8123 | 0.08 | 0.21 |
| Risco | 2715 | 0.93 | 0.7 |
| Risco forte | 76 | 2.66 | 2.71 |

| SPY desde o fechamento (z) | Pontos | Nota média |
| --- | ---: | ---: |
| −∞ a -1.5 | 494 | -53.41 |
| -1.5 a -0.5 | 1596 | -25.93 |
| -0.5 a 0.5 | 8176 | 1.69 |
| 0.5 a 1.5 | 2413 | 25.24 |
| 1.5 a +∞ | 422 | 51.97 |

## Atraso: correlação Δnota (agora) × ΔSPY (k passos antes)

k > 0 = a nota anda depois do mercado; k < 0 = antes.

| k (min) | -30 | -25 | -20 | -15 | -10 | -5 | 0 | 5 | 10 | 15 | 20 | 25 | 30 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| r | -0.01 | -0.01 | 0 | -0.01 | 0.02 | 0.01 | 0.42 | 0.04 | 0.01 | 0 | 0 | 0 | 0.01 |

## Por bloco (insumo para os pesos)

| Bloco | Pontos | ρ com o SPY | Atraso (pico) | r no pico | À frente 30 min | À frente 60 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Classes | 13101 | 0.79 | 0 min | 0.26 | 51.9% | 54.2% |
| Bolsas | 13101 | 0.83 | 0 min | 0.44 | 53.9% | 55.3% |
| VIX e vol | 13101 | 0.42 | 0 min | 0.24 | 50.5% | 51.6% |

## Últimas trocas de faixa

| Quando (NY) | Sessão | De → para | SPY 30 min (z, no sentido) | Vai e volta | Minutos desde a virada | Sobrava |
| --- | --- | --- | ---: | --- | ---: | ---: |
| 20/11, 04:45 | Pré (4h–9h30) | Neutro → Defesa | -0.19 | não | 120 | 8% |
| 23/11, 03:15 | Noite (futuros) | Neutro → Risco | 0 | não | 0 | 100% |
| 24/11, 06:25 | Pré (4h–9h30) | Neutro → Defesa | -0.19 | não | 105 | 24% |
| 25/11, 04:00 | Pré (4h–9h30) | Neutro → Defesa | 0.4 | não | 120 | 48% |
| 25/11, 07:00 | Pré (4h–9h30) | Defesa → Def. forte | -0.07 | não | 120 | 2% |
| 25/11, 12:10 | Pregão | Def. forte → Defesa | 0.51 | não | 55 | 33% |
| 27/11, 03:15 | Noite (futuros) | Neutro → Risco | 0 | não | 0 | 100% |
| 30/11, 00:00 | Noite (futuros) | Neutro → Risco | -0.04 | não | 120 | 15% |
| 30/11, 07:00 | Pré (4h–9h30) | Risco → Neutro | -0.26 | não | 65 | 7% |
| 30/11, 09:15 | Pré (4h–9h30) | Neutro → Risco | 0.24 | não | 40 | 57% |
| 30/11, 10:30 | Pregão | Risco → Neutro | -0.18 | não | 40 | 0% |
| 30/11, 11:10 | Pregão | Neutro → Risco | -0.31 | sim | 40 | 13% |
| 30/11, 11:35 | Pregão | Risco → Neutro | -0.25 | não | 20 | 12% |
| 30/11, 12:15 | Pregão | Neutro → Risco | -0.01 | não | 105 | 43% |
| 01/12, 03:15 | Noite (futuros) | Neutro → Risco | -0.03 | não | 110 | 8% |

## Como ler e o que vem depois

- **Coerência e intensidade** dizem se o pêndulo mostra o que o mercado já fez. Como a nota é feita dos próprios preços, coerência alta é o mínimo esperado; o valor está em onde ela falha (sessão, faixa, bloco).
- **Atraso** aqui é o atraso do MODELO (ativos parados, bolsas de fora fechadas, substitutos). O atraso da entrega na tela soma ~15 s do robô de cotações + até 60 s de cache da borda e não aparece nesta conta.
- **Resolução**: passos de 5 min; atraso menor que 5 min aparece como 0. Pontos vizinhos se sobrepõem (as janelas de 30/60 min andam juntas), então o número efetivo de casos independentes é bem menor que o de pontos: acerto à frente de 53–55% ainda não é prova de vantagem.
- **Trocas de faixa**: "tarde à virada" e "sobrava" medem se a troca chega a tempo de servir para entrar/sair; confirmação acima de 55% com vai e volta abaixo de 25% é o que se espera de um gatilho útil.
- **Por bloco**: bloco com ρ baixo, atraso maior ou acerto à frente pior que os outros é candidato a peso menor. Próxima etapa (backtest): testar pesos alternativos neste mesmo diário, com regra registrada antes e correção para múltiplos testes, sem mudar a nota oficial sem ordem do usuário.
