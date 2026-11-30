# Estudo: aceleração unificada na watchlist (Alavancados e inversos)

> `node scripts/accel-study.mjs --variant h1|d1|p1|f1` → `data/accel-study.json`. Gerado em 30/11/2026. Lista do usuário: 147 ativos (data/accel-watch.json). Barras de 60 min (pregão regular, ~2 anos) e diárias (5 anos). Custo 0,10% ida e volta; referência = 20 entradas sorteadas no mesmo ativo com a mesma duração. Treino 2/3 dos pregões, teste 1/3. Regras registradas antes de cada rodada (cabeçalho do script). Material educacional; não é recomendação.

| Regra                                           | Operações (teste) | Líquido/op. | Sorteio |      Diferença | Acerto | Treino: diferença |     p | Aprovada |
| ----------------------------------------------- | ----------------: | ----------: | ------: | -------------: | -----: | ----------------: | ----: | :------: |
| H1 comprar quando a aceleração dispara (60 min) |              7613 |      -0.22% |   0.08% |  **-0.3 p.p.** | 36.02% |        -0.16 p.p. |  0.98 |   não    |
| D1 a mesma regra no diário                      |              2832 |      -0.68% |   0.13% | **-0.82 p.p.** | 36.55% |        -0.44 p.p. | 0.845 |   não    |
| P1 recuo de quem ganha força                    |               825 |       -0.1% |   0.05% | **-0.15 p.p.** | 42.06% |        -0.11 p.p. | 0.914 |   não    |
| F1 comprar a queda brusca (repique)             |              7736 |       0.22% |   0.11% |  **0.11 p.p.** | 59.22% |         0.76 p.p. | 0.536 |   não    |

## Leitura

- Nos ETFs alavancados da lista, **comprar aceleração perde** para o acaso em 60 min, no diário e no recuo: o arranque tende a devolver (consistente com docs/ESTUDO-VELOCIDADE.md).
- O único sinal com vantagem é o **repique depois de queda brusca** (F1): forte no treino, fraco no teste e some com custo dobrado (diferença 0.01 p.p.). Não aprovado; acompanhar em pregões novos.
- Na Watchlist a métrica única (U, −100 a +100) substitui quadrante, força, momento e velocidade; os rótulos dizem o que cada estado rendeu. Não gera ordem nem aviso.
