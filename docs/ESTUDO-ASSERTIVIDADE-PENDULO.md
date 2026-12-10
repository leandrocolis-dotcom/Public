# Estudo: assertividade do pêndulo (nota de 1 dia × SPY de fato)

> `node scripts/pend-accuracy-study.mjs` → `data/pend-accuracy.json` + diário `data/pend-accuracy-journal.json` (cron diário, `fechamento.yml`). Gerado em 2026-12-10 21:25 UTC.
> Amostra: 29/09, 16:00 a 10/12, 16:25 (horário de NY), 15126 pontos de 5 min, 52 pregões de referência.
> Nota refeita com a mesma regra da Início (`regimeAt`); mercado de fato = SPY (ES=F fora do pregão) desde o fechamento de referência, em desvios de um dia (z).
> Modo sombra: nada aqui muda pesos, avisos ou a nota. Material educacional; não é recomendação de investimento.

## Resumo

| Pergunta | Métrica | Valor | Leitura boa |
| --- | --- | ---: | --- |
| Mostra o lado certo? | Coerência (nota fora do neutro × lado do SPY) | 100% | ≥ 80% |
| Acompanha o tamanho? | Spearman nota × z | 0.87 | ≥ 0,7 |
| Tem atraso? | Pico da correlação Δnota × ΔSPY | 0 min (r 0.44) | 0 min |
| Atraso espalhado? | Parte da resposta depois do mesmo passo | 15% | < 30% |
| Reage a choques? | Choques de 0.5σ em 30 min com reação de 10 pts | 65.7% de 102 | ≥ 80% |
| Quanto atrasa no choque? | Mediana (reação da nota − metade do choque no SPY) | 0 min | ≤ 5 min |
| Troca de faixa confirma? | SPY segue o sentido em 30 / 60 min | 41.8% / 57.3% de 99 | > 55% |
| Vai e volta? | Faixa desfeita em até 30 min | 9.1% | < 25% |
| Chega tarde à virada? | Mediana de minutos desde o extremo do SPY | 90 min | ≤ 15 min |
| Ainda vale entrar? | Mediana do movimento que sobrava ao trocar de faixa | 22% | ≥ 40% |
| Intensidade em ordem? | Escada por faixa (Spearman) / por z | 1 / 1 | 1 / 1 |
| Calibração | Pontos de nota por desvio do SPY · R² | 22.03 · 0.65 | R² ≥ 0,5 |
| Prevê os próximos 30 min? | Acerto do lado (base: SPY sobe 44.7%) | 52.5% | > 52% |
| Prevê os próximos 60 min? | Acerto do lado (base: SPY sobe 45.2%) | 56% | > 52% |

Os limiares de "leitura boa" são referência de trabalho, fixados antes de olhar o resultado (26/11/2026); não são teste de significância.

## Por sessão

| Sessão | Pontos | Coerência | ρ | Atraso (pico) | Atraso no choque | Reagiu | Trocas | Confirma 30 min | Vai e volta | Tarde à virada | À frente 30 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 3366 | 100% | 0.91 | 0 min | 0 min | 75% | 17 | 35.7% | 0% | 60 min | 50.7% |
| Pregão | 3942 | 100% | 0.93 | 0 min | 0 min | 59.1% | 48 | 40.4% | 18.8% | 37.5 min | 53.7% |
| Pós (16h–20h) | 2454 | 100% | 0.63 | 0 min | 2.5 min | 66.7% | 2 | 0% | 0% | 105 min | 39.2% |
| Noite (futuros) | 5364 | 100% | 0.78 | 0 min | 0 min | 100% | 25 | 56.5% | 0% | 90 min | 52% |

## Intensidade

| Faixa da nota | Pontos | z médio do SPY | Mediana de \|z\| |
| --- | ---: | ---: | ---: |
| Defesa forte | 172 | -3.12 | 2.71 |
| Defesa | 2595 | -0.94 | 0.8 |
| Neutro | 9387 | 0.04 | 0.21 |
| Risco | 2896 | 0.87 | 0.66 |
| Risco forte | 76 | 2.66 | 2.71 |

| SPY desde o fechamento (z) | Pontos | Nota média |
| --- | ---: | ---: |
| −∞ a -1.5 | 579 | -50.65 |
| -1.5 a -0.5 | 2369 | -25.54 |
| -0.5 a 0.5 | 9491 | 1.54 |
| 0.5 a 1.5 | 2265 | 25.53 |
| 1.5 a +∞ | 422 | 52.33 |

## Atraso: correlação Δnota (agora) × ΔSPY (k passos antes)

k > 0 = a nota anda depois do mercado; k < 0 = antes.

| k (min) | -30 | -25 | -20 | -15 | -10 | -5 | 0 | 5 | 10 | 15 | 20 | 25 | 30 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| r | -0.01 | -0.01 | 0.01 | -0.01 | 0.02 | 0.01 | 0.44 | 0.04 | 0 | 0.01 | 0 | -0.01 | 0 |

## Por bloco (insumo para os pesos)

| Bloco | Pontos | ρ com o SPY | Atraso (pico) | r no pico | À frente 30 min | À frente 60 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Classes | 15126 | 0.8 | 0 min | 0.28 | 51.4% | 53.9% |
| Bolsas | 15126 | 0.83 | 0 min | 0.46 | 53.2% | 55.1% |
| VIX e vol | 15126 | 0.46 | 0 min | 0.25 | 50.6% | 52.2% |

## Últimas trocas de faixa

| Quando (NY) | Sessão | De → para | SPY 30 min (z, no sentido) | Vai e volta | Minutos desde a virada | Sobrava |
| --- | --- | --- | ---: | --- | ---: | ---: |
| 08/12, 14:10 | Pregão | Neutro → Risco | -0.05 | não | 105 | 20% |
| 08/12, 22:25 | Noite (futuros) | Neutro → Defesa | -0.03 | não | 90 | 17% |
| 09/12, 08:05 | Pré (4h–9h30) | Defesa → Neutro | -0.08 | não | 60 | 10% |
| 09/12, 09:40 | Pregão | Neutro → Risco | 0.14 | não | 105 | 23% |
| 09/12, 10:30 | Pregão | Risco → Neutro | -0.24 | sim | 25 | 0% |
| 09/12, 10:45 | Pregão | Neutro → Risco | -0.11 | não | 110 | 0% |
| 09/12, 11:45 | Pregão | Risco → Neutro | 0.18 | não | 100 | 28% |
| 09/12, 14:10 | Pregão | Neutro → Defesa | -0.25 | sim | 110 | 17% |
| 09/12, 14:35 | Pregão | Defesa → Neutro | 0.02 | não | 10 | 23% |
| 09/12, 15:20 | Pregão | Neutro → Defesa | -0.85 | sim | 110 | 6% |
| 09/12, 15:40 | Pregão | Defesa → Neutro | — | não | 15 | 49% |
| 10/12, 03:15 | Noite (futuros) | Neutro → Defesa | 0.15 | não | 80 | 39% |
| 10/12, 09:35 | Pregão | Defesa → Neutro | -0.65 | sim | 25 | 2% |
| 10/12, 10:00 | Pregão | Neutro → Defesa | 0.77 | não | 20 | 57% |
| 10/12, 11:20 | Pregão | Defesa → Def. forte | 0.07 | não | 100 | 14% |

## Como ler e o que vem depois

- **Coerência e intensidade** dizem se o pêndulo mostra o que o mercado já fez. Como a nota é feita dos próprios preços, coerência alta é o mínimo esperado; o valor está em onde ela falha (sessão, faixa, bloco).
- **Atraso** aqui é o atraso do MODELO (ativos parados, bolsas de fora fechadas, substitutos). O atraso da entrega na tela soma ~15 s do robô de cotações + até 60 s de cache da borda e não aparece nesta conta.
- **Resolução**: passos de 5 min; atraso menor que 5 min aparece como 0. Pontos vizinhos se sobrepõem (as janelas de 30/60 min andam juntas), então o número efetivo de casos independentes é bem menor que o de pontos: acerto à frente de 53–55% ainda não é prova de vantagem.
- **Trocas de faixa**: "tarde à virada" e "sobrava" medem se a troca chega a tempo de servir para entrar/sair; confirmação acima de 55% com vai e volta abaixo de 25% é o que se espera de um gatilho útil.
- **Por bloco**: bloco com ρ baixo, atraso maior ou acerto à frente pior que os outros é candidato a peso menor. Próxima etapa (backtest): testar pesos alternativos neste mesmo diário, com regra registrada antes e correção para múltiplos testes, sem mudar a nota oficial sem ordem do usuário.
