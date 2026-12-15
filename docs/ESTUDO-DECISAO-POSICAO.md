# Estudo: decisão por posição (IFR + velas) contra o histórico

Gerado por `scripts/pos-decide-study.mjs` em 2026-12-15. Regras registradas no cabeçalho do script ANTES de rodar; modo sombra (não muda tela, regra nem aviso; não reajustar pelo resultado).

- Amostra: 20 ativos, 55 pregões (2026-09-25 a 2026-12-14), 85800 barras de 5 min do pregão; desenvolvimento até 2026-11-16, validação depois.
- Custo de ida e volta (BTG, US$ 10 mil): 0.193%. Células testadas (n ≥ 30 nos dois períodos): 8.
- Tempo em cada decisão: hold 57.9%, trim 41.6%, add 0.1%, sell 0.3%. Trocas por ativo por pregão: 5.4.

Excesso = quanto a decisão acertou o lado contra a média do próprio ativo no dia (saída: queda evitada; compra: alta a mais).

| Decisão | Horizonte | Desenv. n | Desenv. excesso | p Bonf. | Valid. n | Valid. excesso | p Bonf. | Aprovado |
|---|---|---|---|---|---|---|---|---|
| Vender | 30 min | 56 | -0.269% | 1.000 | 20 | -0.123% | 1.000 | – |
| Vender | 60 min | 47 | -0.269% | 1.000 | 19 | -0.116% | 1.000 | – |
| Vender | 120 min | 45 | -0.566% | 1.000 | 17 | -0.275% | 1.000 | – |
| Vender | fim do dia | 44 | -0.565% | 1.000 | 17 | -0.677% | 1.000 | – |
| Reduzir | 30 min | 1761 | 0.000% | 1.000 | 931 | 0.034% | 1.000 | – |
| Reduzir | 60 min | 1538 | 0.002% | 1.000 | 810 | 0.065% | 1.000 | – |
| Reduzir | 120 min | 1208 | 0.028% | 1.000 | 632 | 0.028% | 1.000 | – |
| Reduzir | fim do dia | 679 | 0.121% | 1.000 | 362 | 0.095% | 1.000 | – |
| Saída (Vender ou Reduzir) | 30 min | 1773 | 0.002% | 1.000 | 933 | 0.030% | 1.000 | – |
| Saída (Vender ou Reduzir) | 60 min | 1539 | 0.001% | 1.000 | 811 | 0.064% | 1.000 | – |
| Saída (Vender ou Reduzir) | 120 min | 1209 | 0.030% | 1.000 | 632 | 0.026% | 1.000 | – |
| Saída (Vender ou Reduzir) | fim do dia | 679 | 0.121% | 1.000 | 362 | 0.095% | 1.000 | – |
| Comprar mais | 30 min | 33 | 0.113% | 1.000 | 6 | -0.213% | 1.000 | – |
| Comprar mais | 60 min | 32 | 0.177% | 1.000 | 6 | -0.024% | 1.000 | – |
| Comprar mais | 120 min | 31 | 0.146% | 1.000 | 6 | -0.025% | 1.000 | – |
| Comprar mais | fim do dia | 29 | 0.142% | 1.000 | 6 | -0.171% | 1.000 | – |

**Veredito: nenhuma decisão aprovada**: a regra organiza a leitura, mas não mostrou vantagem acima do custo no histórico.

Limites: sem 1 min (o Yahoo guarda ~7 dias), sem limite de perda do principal e do dia (dependem da posição), sem pêndulo; preço = fechamento da barra de 5 min.
