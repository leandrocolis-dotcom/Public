# Estudo: assertividade do pêndulo (nota de 1 dia × SPY de fato)

> `node scripts/pend-accuracy-study.mjs` → `data/pend-accuracy.json` + diário `data/pend-accuracy-journal.json` (cron diário, `fechamento.yml`). Gerado em 2026-12-30 23:29 UTC.
> Amostra: 29/09, 16:00 a 30/12, 18:25 (horário de NY), 18792 pontos de 5 min, 65 pregões de referência.
> Nota refeita com a mesma regra da Início (`regimeAt`); mercado de fato = SPY (ES=F fora do pregão) desde o fechamento de referência, em desvios de um dia (z).
> Modo sombra: nada aqui muda pesos, avisos ou a nota. Material educacional; não é recomendação de investimento.

## Resumo

| Pergunta | Métrica | Valor | Leitura boa |
| --- | --- | ---: | --- |
| Mostra o lado certo? | Coerência (nota fora do neutro × lado do SPY) | 100% | ≥ 80% |
| Acompanha o tamanho? | Spearman nota × z | 0.83 | ≥ 0,7 |
| Tem atraso? | Pico da correlação Δnota × ΔSPY | 0 min (r 0.36) | 0 min |
| Atraso espalhado? | Parte da resposta depois do mesmo passo | 14% | < 30% |
| Reage a choques? | Choques de 0.5σ em 30 min com reação de 10 pts | 66.7% de 120 | ≥ 80% |
| Quanto atrasa no choque? | Mediana (reação da nota − metade do choque no SPY) | 0 min | ≤ 5 min |
| Troca de faixa confirma? | SPY segue o sentido em 30 / 60 min | 43.1% / 56.1% de 119 | > 55% |
| Vai e volta? | Faixa desfeita em até 30 min | 8.4% | < 25% |
| Chega tarde à virada? | Mediana de minutos desde o extremo do SPY | 90 min | ≤ 15 min |
| Ainda vale entrar? | Mediana do movimento que sobrava ao trocar de faixa | 22% | ≥ 40% |
| Intensidade em ordem? | Escada por faixa (Spearman) / por z | 1 / 1 | 1 / 1 |
| Calibração | Pontos de nota por desvio do SPY · R² | 21.22 · 0.64 | R² ≥ 0,5 |
| Prevê os próximos 30 min? | Acerto do lado (base: SPY sobe 42.7%) | 52.8% | > 52% |
| Prevê os próximos 60 min? | Acerto do lado (base: SPY sobe 43.3%) | 56.1% | > 52% |

Os limiares de "leitura boa" são referência de trabalho, fixados antes de olhar o resultado (26/11/2026); não são teste de significância.

## Por sessão

| Sessão | Pontos | Coerência | ρ | Atraso (pico) | Atraso no choque | Reagiu | Trocas | Confirma 30 min | Vai e volta | Tarde à virada | À frente 30 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pré (4h–9h30) | 4224 | 100% | 0.84 | 0 min | 0 min | 75% | 22 | 36.8% | 0% | 57.5 min | 51% |
| Pregão | 4920 | 100% | 0.92 | 0 min | 0 min | 61.8% | 60 | 42.1% | 16.7% | 40 min | 54.2% |
| Pós (16h–20h) | 3060 | 100% | 0.6 | 0 min | 0 min | 55.6% | 2 | 0% | 0% | 105 min | 39.2% |
| Noite (futuros) | 6588 | 100% | 0.74 | 0 min | 0 min | 100% | 26 | 54.2% | 0% | 85 min | 52% |

## Intensidade

| Faixa da nota | Pontos | z médio do SPY | Mediana de \|z\| |
| --- | ---: | ---: | ---: |
| Defesa forte | 172 | -3.12 | 2.71 |
| Defesa | 2738 | -0.92 | 0.77 |
| Neutro | 12300 | 0.06 | 0.2 |
| Risco | 3506 | 0.9 | 0.66 |
| Risco forte | 76 | 2.66 | 2.71 |

| SPY desde o fechamento (z) | Pontos | Nota média |
| --- | ---: | ---: |
| −∞ a -1.5 | 582 | -50.39 |
| -1.5 a -0.5 | 2586 | -24.96 |
| -0.5 a 0.5 | 12006 | 2.35 |
| 0.5 a 1.5 | 3034 | 22.39 |
| 1.5 a +∞ | 584 | 48.6 |

## Atraso: correlação Δnota (agora) × ΔSPY (k passos antes)

k > 0 = a nota anda depois do mercado; k < 0 = antes.

| k (min) | -30 | -25 | -20 | -15 | -10 | -5 | 0 | 5 | 10 | 15 | 20 | 25 | 30 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| r | 0 | -0.01 | 0 | 0 | 0 | 0.01 | 0.36 | 0.02 | 0 | 0.01 | -0.01 | 0 | 0 |

## Por bloco (insumo para os pesos)

| Bloco | Pontos | ρ com o SPY | Atraso (pico) | r no pico | À frente 30 min | À frente 60 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Classes | 18792 | 0.78 | 0 min | 0.22 | 51.5% | 53.8% |
| Bolsas | 18792 | 0.81 | 0 min | 0.38 | 53.3% | 54.8% |
| VIX e vol | 18792 | 0.38 | 0 min | 0.2 | 50.9% | 52.4% |

## Últimas trocas de faixa

| Quando (NY) | Sessão | De → para | SPY 30 min (z, no sentido) | Vai e volta | Minutos desde a virada | Sobrava |
| --- | --- | --- | ---: | --- | ---: | ---: |
| 15/12, 13:35 | Pregão | Neutro → Defesa | 0.01 | não | 105 | 17% |
| 15/12, 14:15 | Pregão | Defesa → Neutro | -0.1 | não | 15 | 15% |
| 15/12, 15:45 | Pregão | Neutro → Defesa | — | não | 85 | 49% |
| 17/12, 03:15 | Noite (futuros) | Neutro → Risco | 0 | não | 0 | 100% |
| 18/12, 11:05 | Pregão | Neutro → Risco | 0.19 | não | 115 | 20% |
| 21/12, 05:15 | Pré (4h–9h30) | Neutro → Risco | 0.05 | não | 120 | 18% |
| 23/12, 12:40 | Pregão | Neutro → Risco | 0.03 | não | 105 | 28% |
| 24/12, 09:30 | Pregão | Neutro → Risco | 0.26 | não | 100 | 70% |
| 28/12, 06:20 | Pré (4h–9h30) | Neutro → Defesa | 0.02 | não | 80 | 49% |
| 28/12, 10:10 | Pregão | Defesa → Neutro | -0.18 | não | 30 | 0% |
| 29/12, 04:20 | Pré (4h–9h30) | Neutro → Risco | -0.05 | não | 5 | 33% |
| 29/12, 08:35 | Pré (4h–9h30) | Risco → Neutro | -0.06 | não | 15 | 0% |
| 30/12, 07:05 | Pré (4h–9h30) | Neutro → Risco | -0.01 | não | 110 | 26% |
| 30/12, 09:30 | Pregão | Risco → Neutro | 0.01 | não | 95 | 41% |
| 30/12, 13:55 | Pregão | Neutro → Defesa | 0.18 | não | 95 | 33% |

## Como ler e o que vem depois

- **Coerência e intensidade** dizem se o pêndulo mostra o que o mercado já fez. Como a nota é feita dos próprios preços, coerência alta é o mínimo esperado; o valor está em onde ela falha (sessão, faixa, bloco).
- **Atraso** aqui é o atraso do MODELO (ativos parados, bolsas de fora fechadas, substitutos). O atraso da entrega na tela soma ~15 s do robô de cotações + até 60 s de cache da borda e não aparece nesta conta.
- **Resolução**: passos de 5 min; atraso menor que 5 min aparece como 0. Pontos vizinhos se sobrepõem (as janelas de 30/60 min andam juntas), então o número efetivo de casos independentes é bem menor que o de pontos: acerto à frente de 53–55% ainda não é prova de vantagem.
- **Trocas de faixa**: "tarde à virada" e "sobrava" medem se a troca chega a tempo de servir para entrar/sair; confirmação acima de 55% com vai e volta abaixo de 25% é o que se espera de um gatilho útil.
- **Por bloco**: bloco com ρ baixo, atraso maior ou acerto à frente pior que os outros é candidato a peso menor. Próxima etapa (backtest): testar pesos alternativos neste mesmo diário, com regra registrada antes e correção para múltiplos testes, sem mudar a nota oficial sem ordem do usuário.
