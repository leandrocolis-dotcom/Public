# Estudo: assertividade do pêndulo (nota de 1 dia × SPY de fato)

> `node scripts/pend-accuracy-study.mjs` → `data/pend-accuracy.json` + diário `data/pend-accuracy-journal.json` (cron diário, `fechamento.yml`). Gerado em 2026-12-09 12:42 UTC.
> Amostra: 29/09, 16:00 a 09/12, 07:40 (horário de NY), 14733 pontos de 5 min, 50 pregões de referência.
> Nota refeita com a mesma regra da Início (`regimeAt`); mercado de fato = SPY (ES=F fora do pregão) desde o fechamento de referência, em desvios de um dia (z).
> Modo sombra: nada aqui muda pesos, avisos ou a nota. Material educacional; não é recomendação de investimento.

## Resumo

| Pergunta | Métrica | Valor | Leitura boa |
| --- | --- | ---: | --- |
| Mostra o lado certo? | Coerência (nota fora do neutro × lado do SPY) | 100% | ≥ 80% |
| Acompanha o tamanho? | Spearman nota × z | 0.87 | ≥ 0,7 |
| Tem atraso? | Pico da correlação Δnota × ΔSPY | 0 min (r 0.43) | 0 min |
| Atraso espalhado? | Parte da resposta depois do mesmo passo | 16% | < 30% |
| Reage a choques? | Choques de 0.5σ em 30 min com reação de 10 pts | 63.2% de 95 | ≥ 80% |
| Quanto atrasa no choque? | Mediana (reação da nota − metade do choque no SPY) | 0 min | ≤ 5 min |
| Troca de faixa confirma? | SPY segue o sentido em 30 / 60 min | 40.9% / 58.6% de 88 | > 55% |
| Vai e volta? | Faixa desfeita em até 30 min | 5.7% | < 25% |
| Chega tarde à virada? | Mediana de minutos desde o extremo do SPY | 95 min | ≤ 15 min |
| Ainda vale entrar? | Mediana do movimento que sobrava ao trocar de faixa | 22.5% | ≥ 40% |
| Intensidade em ordem? | Escada por faixa (Spearman) / por z | 1 / 1 | 1 / 1 |
| Calibração | Pontos de nota por desvio do SPY · R² | 21.75 · 0.64 | R² ≥ 0,5 |
| Prevê os próximos 30 min? | Acerto do lado (base: SPY sobe 44.9%) | 52.4% | > 52% |
| Prevê os próximos 60 min? | Acerto do lado (base: SPY sobe 45.5%) | 55.8% | > 52% |

Os limiares de "leitura boa" são referência de trabalho, fixados antes de olhar o resultado (26/11/2026); não são teste de significância.

## Por sessão

| Sessão | Pontos | Coerência | ρ | Atraso (pico) | Atraso no choque | Reagiu | Trocas | Confirma 30 min | Vai e volta | Tarde à virada | À frente 30 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 3279 | 100% | 0.91 | 0 min | 0 min | 71.4% | 16 | 38.5% | 0% | 55 min | 51.1% |
| Pregão | 3786 | 100% | 0.93 | 0 min | 0 min | 56.5% | 37 | 37.8% | 13.5% | 40 min | 53.6% |
| Pós (16h–20h) | 2400 | 100% | 0.63 | 0 min | 0 min | 60% | 2 | 0% | 0% | 105 min | 38.8% |
| Noite (futuros) | 5268 | 100% | 0.78 | 0 min | 0 min | 100% | 25 | 52.2% | 0% | 75 min | 51.4% |

## Intensidade

| Faixa da nota | Pontos | z médio do SPY | Mediana de \|z\| |
| --- | ---: | ---: | ---: |
| Defesa forte | 110 | -3.49 | 3.96 |
| Defesa | 2589 | -0.94 | 0.81 |
| Neutro | 9079 | 0.05 | 0.2 |
| Risco | 2879 | 0.88 | 0.66 |
| Risco forte | 76 | 2.66 | 2.71 |

| SPY desde o fechamento (z) | Pontos | Nota média |
| --- | ---: | ---: |
| −∞ a -1.5 | 515 | -48.46 |
| -1.5 a -0.5 | 2180 | -26.11 |
| -0.5 a 0.5 | 9351 | 1.46 |
| 0.5 a 1.5 | 2265 | 25.53 |
| 1.5 a +∞ | 422 | 52.33 |

## Atraso: correlação Δnota (agora) × ΔSPY (k passos antes)

k > 0 = a nota anda depois do mercado; k < 0 = antes.

| k (min) | -30 | -25 | -20 | -15 | -10 | -5 | 0 | 5 | 10 | 15 | 20 | 25 | 30 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| r | 0 | -0.01 | 0.01 | -0.01 | 0.02 | 0 | 0.43 | 0.03 | 0 | 0.01 | 0 | 0 | 0.01 |

## Por bloco (insumo para os pesos)

| Bloco | Pontos | ρ com o SPY | Atraso (pico) | r no pico | À frente 30 min | À frente 60 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Classes | 14733 | 0.8 | 0 min | 0.27 | 51.5% | 53.8% |
| Bolsas | 14733 | 0.83 | 0 min | 0.45 | 53.4% | 55.1% |
| VIX e vol | 14733 | 0.45 | 0 min | 0.23 | 50.7% | 52.3% |

## Últimas trocas de faixa

| Quando (NY) | Sessão | De → para | SPY 30 min (z, no sentido) | Vai e volta | Minutos desde a virada | Sobrava |
| --- | --- | --- | ---: | --- | ---: | ---: |
| 30/11, 10:30 | Pregão | Risco → Neutro | -0.18 | não | 40 | 0% |
| 30/11, 11:10 | Pregão | Neutro → Risco | -0.31 | sim | 40 | 13% |
| 30/11, 11:35 | Pregão | Risco → Neutro | -0.25 | não | 20 | 12% |
| 30/11, 12:15 | Pregão | Neutro → Risco | -0.01 | não | 105 | 43% |
| 01/12, 03:00 | Noite (futuros) | Neutro → Risco | -0.01 | não | 95 | 11% |
| 03/12, 04:55 | Pré (4h–9h30) | Neutro → Defesa | -0.2 | não | 45 | 0% |
| 03/12, 09:50 | Pregão | Defesa → Neutro | 0.02 | não | 120 | 20% |
| 04/12, 04:00 | Pré (4h–9h30) | Neutro → Defesa | -0.15 | não | 120 | 0% |
| 06/12, 20:00 | Noite (futuros) | Neutro → Defesa | -0.24 | não | 75 | 10% |
| 07/12, 04:00 | Pré (4h–9h30) | Defesa → Neutro | 0.22 | não | 100 | 23% |
| 07/12, 07:45 | Pré (4h–9h30) | Neutro → Defesa | -0.02 | não | 65 | 14% |
| 08/12, 03:15 | Noite (futuros) | Neutro → Risco | 0.03 | não | 15 | 80% |
| 08/12, 08:30 | Pré (4h–9h30) | Risco → Neutro | 0.05 | não | 75 | 22% |
| 08/12, 14:10 | Pregão | Neutro → Risco | -0.05 | não | 105 | 20% |
| 08/12, 21:40 | Noite (futuros) | Neutro → Defesa | 0 | não | 120 | 27% |

## Como ler e o que vem depois

- **Coerência e intensidade** dizem se o pêndulo mostra o que o mercado já fez. Como a nota é feita dos próprios preços, coerência alta é o mínimo esperado; o valor está em onde ela falha (sessão, faixa, bloco).
- **Atraso** aqui é o atraso do MODELO (ativos parados, bolsas de fora fechadas, substitutos). O atraso da entrega na tela soma ~15 s do robô de cotações + até 60 s de cache da borda e não aparece nesta conta.
- **Resolução**: passos de 5 min; atraso menor que 5 min aparece como 0. Pontos vizinhos se sobrepõem (as janelas de 30/60 min andam juntas), então o número efetivo de casos independentes é bem menor que o de pontos: acerto à frente de 53–55% ainda não é prova de vantagem.
- **Trocas de faixa**: "tarde à virada" e "sobrava" medem se a troca chega a tempo de servir para entrar/sair; confirmação acima de 55% com vai e volta abaixo de 25% é o que se espera de um gatilho útil.
- **Por bloco**: bloco com ρ baixo, atraso maior ou acerto à frente pior que os outros é candidato a peso menor. Próxima etapa (backtest): testar pesos alternativos neste mesmo diário, com regra registrada antes e correção para múltiplos testes, sem mudar a nota oficial sem ordem do usuário.
