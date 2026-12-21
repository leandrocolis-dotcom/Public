# Estudo: assertividade do pêndulo (nota de 1 dia × SPY de fato)

> `node scripts/pend-accuracy-study.mjs` → `data/pend-accuracy.json` + diário `data/pend-accuracy-journal.json` (cron diário, `fechamento.yml`). Gerado em 2026-12-21 21:25 UTC.
> Amostra: 29/09, 16:00 a 21/12, 16:25 (horário de NY), 17052 pontos de 5 min, 59 pregões de referência.
> Nota refeita com a mesma regra da Início (`regimeAt`); mercado de fato = SPY (ES=F fora do pregão) desde o fechamento de referência, em desvios de um dia (z).
> Modo sombra: nada aqui muda pesos, avisos ou a nota. Material educacional; não é recomendação de investimento.

## Resumo

| Pergunta | Métrica | Valor | Leitura boa |
| --- | --- | ---: | --- |
| Mostra o lado certo? | Coerência (nota fora do neutro × lado do SPY) | 100% | ≥ 80% |
| Acompanha o tamanho? | Spearman nota × z | 0.85 | ≥ 0,7 |
| Tem atraso? | Pico da correlação Δnota × ΔSPY | 0 min (r 0.45) | 0 min |
| Atraso espalhado? | Parte da resposta depois do mesmo passo | 15% | < 30% |
| Reage a choques? | Choques de 0.5σ em 30 min com reação de 10 pts | 67.8% de 115 | ≥ 80% |
| Quanto atrasa no choque? | Mediana (reação da nota − metade do choque no SPY) | 0 min | ≤ 5 min |
| Troca de faixa confirma? | SPY segue o sentido em 30 / 60 min | 42.6% / 54.7% de 110 | > 55% |
| Vai e volta? | Faixa desfeita em até 30 min | 10.9% | < 25% |
| Chega tarde à virada? | Mediana de minutos desde o extremo do SPY | 90 min | ≤ 15 min |
| Ainda vale entrar? | Mediana do movimento que sobrava ao trocar de faixa | 22% | ≥ 40% |
| Intensidade em ordem? | Escada por faixa (Spearman) / por z | 1 / 1 | 1 / 1 |
| Calibração | Pontos de nota por desvio do SPY · R² | 21.71 · 0.65 | R² ≥ 0,5 |
| Prevê os próximos 30 min? | Acerto do lado (base: SPY sobe 44.9%) | 52.8% | > 52% |
| Prevê os próximos 60 min? | Acerto do lado (base: SPY sobe 45.6%) | 56.2% | > 52% |

Os limiares de "leitura boa" são referência de trabalho, fixados antes de olhar o resultado (26/11/2026); não são teste de significância.

## Por sessão

| Sessão | Pontos | Coerência | ρ | Atraso (pico) | Atraso no choque | Reagiu | Trocas | Confirma 30 min | Vai e volta | Tarde à virada | À frente 30 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 3828 | 99.9% | 0.86 | 0 min | 0 min | 75% | 18 | 40% | 0% | 55 min | 50.7% |
| Pregão | 4488 | 100% | 0.92 | 0 min | 0 min | 63.2% | 57 | 40% | 21.1% | 40 min | 54.3% |
| Pós (16h–20h) | 2748 | 100% | 0.62 | 0 min | 2.5 min | 66.7% | 2 | 0% | 0% | 105 min | 39.2% |
| Noite (futuros) | 5988 | 100% | 0.77 | 0 min | 0 min | 100% | 26 | 58.3% | 0% | 85 min | 52.2% |

## Intensidade

| Faixa da nota | Pontos | z médio do SPY | Mediana de \|z\| |
| --- | ---: | ---: | ---: |
| Defesa forte | 172 | -3.12 | 2.71 |
| Defesa | 2665 | -0.92 | 0.77 |
| Neutro | 10825 | 0.09 | 0.22 |
| Risco | 3256 | 0.89 | 0.67 |
| Risco forte | 134 | 2.96 | 2.97 |

| SPY desde o fechamento (z) | Pontos | Nota média |
| --- | ---: | ---: |
| −∞ a -1.5 | 579 | -50.65 |
| -1.5 a -0.5 | 2387 | -25.56 |
| -0.5 a 0.5 | 10546 | 1.65 |
| 0.5 a 1.5 | 2956 | 22.78 |
| 1.5 a +∞ | 584 | 51.9 |

## Atraso: correlação Δnota (agora) × ΔSPY (k passos antes)

k > 0 = a nota anda depois do mercado; k < 0 = antes.

| k (min) | -30 | -25 | -20 | -15 | -10 | -5 | 0 | 5 | 10 | 15 | 20 | 25 | 30 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| r | 0 | -0.01 | 0.01 | -0.01 | 0.02 | 0.01 | 0.45 | 0.04 | 0 | 0.01 | 0 | 0 | 0 |

## Por bloco (insumo para os pesos)

| Bloco | Pontos | ρ com o SPY | Atraso (pico) | r no pico | À frente 30 min | À frente 60 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Classes | 17052 | 0.79 | 0 min | 0.29 | 51.8% | 54.2% |
| Bolsas | 17052 | 0.81 | 0 min | 0.47 | 53.7% | 55.2% |
| VIX e vol | 17052 | 0.42 | 0 min | 0.27 | 51% | 52.8% |

## Últimas trocas de faixa

| Quando (NY) | Sessão | De → para | SPY 30 min (z, no sentido) | Vai e volta | Minutos desde a virada | Sobrava |
| --- | --- | --- | ---: | --- | ---: | ---: |
| 10/12, 03:15 | Noite (futuros) | Neutro → Defesa | 0.15 | não | 80 | 39% |
| 10/12, 09:35 | Pregão | Defesa → Neutro | -0.65 | sim | 25 | 2% |
| 10/12, 10:00 | Pregão | Neutro → Defesa | 0.77 | não | 20 | 57% |
| 10/12, 11:20 | Pregão | Defesa → Def. forte | 0.07 | não | 100 | 14% |
| 14/12, 09:45 | Pregão | Neutro → Risco | -0.14 | não | 90 | 0% |
| 14/12, 11:25 | Pregão | Risco → Neutro | 0.59 | não | 100 | 67% |
| 14/12, 15:55 | Pregão | Neutro → Defesa | — | não | 115 | 0% |
| 15/12, 10:10 | Pregão | Neutro → Defesa | -0.1 | sim | 120 | 10% |
| 15/12, 10:20 | Pregão | Defesa → Neutro | -0.41 | sim | 10 | 0% |
| 15/12, 10:50 | Pregão | Neutro → Defesa | -0.38 | sim | 120 | 8% |
| 15/12, 11:05 | Pregão | Defesa → Neutro | -0.22 | não | 10 | 30% |
| 15/12, 12:10 | Pregão | Neutro → Defesa | 0.11 | não | 110 | 30% |
| 17/12, 03:05 | Noite (futuros) | Neutro → Risco | 0.17 | não | 65 | 69% |
| 18/12, 10:10 | Pregão | Neutro → Risco | 0.48 | não | 85 | 58% |
| 21/12, 04:50 | Pré (4h–9h30) | Neutro → Risco | 0.06 | não | 30 | 47% |

## Como ler e o que vem depois

- **Coerência e intensidade** dizem se o pêndulo mostra o que o mercado já fez. Como a nota é feita dos próprios preços, coerência alta é o mínimo esperado; o valor está em onde ela falha (sessão, faixa, bloco).
- **Atraso** aqui é o atraso do MODELO (ativos parados, bolsas de fora fechadas, substitutos). O atraso da entrega na tela soma ~15 s do robô de cotações + até 60 s de cache da borda e não aparece nesta conta.
- **Resolução**: passos de 5 min; atraso menor que 5 min aparece como 0. Pontos vizinhos se sobrepõem (as janelas de 30/60 min andam juntas), então o número efetivo de casos independentes é bem menor que o de pontos: acerto à frente de 53–55% ainda não é prova de vantagem.
- **Trocas de faixa**: "tarde à virada" e "sobrava" medem se a troca chega a tempo de servir para entrar/sair; confirmação acima de 55% com vai e volta abaixo de 25% é o que se espera de um gatilho útil.
- **Por bloco**: bloco com ρ baixo, atraso maior ou acerto à frente pior que os outros é candidato a peso menor. Próxima etapa (backtest): testar pesos alternativos neste mesmo diário, com regra registrada antes e correção para múltiplos testes, sem mudar a nota oficial sem ordem do usuário.
