# Estudo: coluna "Tendência" da Watchlist (mínima da abertura)

Pedido do usuário em 01/12/2026: marcar com ▲/▼ os ativos que, depois de cair na abertura, sobem a partir da mínima
dos primeiros 30 min, para pegar a subida do intraday. Motor puro `assets/post-open-trend.js`, estudo
`scripts/post-open-study.mjs` → `data/post-open-study.json`, testes `tests/post-open-trend.test.js`.

## Regra (registrada antes de rodar)

- **Referência** = menor mínima das barras de 5 min de 9h30 a 10h de NY (não o preço de abertura).
- **▲ subindo** = preço acima dessa mínima **e** acima do preço de 30 min atrás. **▼ caindo** = o resto.
- **Mínima preservada** = depois das 10h o preço nunca furou a mínima dos 30 min iniciais.
- Leitura a partir de 10h05. Na tela, o % é a distância do preço até a mínima da abertura.

## Teste

- 60 pregões (08/09 a 01/12/2026; o pregão de hoje, incompleto, fica de fora), 147 ativos: a watchlist de
  alavancados e inversos (`data/accel-watch.json`) + SPY, QQQ, TQQQ, SQQQ, SOXL, SOXS. Barras de 5 min do Yahoo.
- Checagens às :00 e :30, de 10h30 a 15h; compra no fechamento da barra. Saídas: 60 min (S60) ou fechamento (FEC).
- Custo 0,10% ida e volta. Referência = retorno médio de todas as checagens do mesmo ativo (deriva do ativo).
- Aprova se: líquido − referência > 0,05 p.p./operação, bootstrap por pregão p < 0,0125 (2 regras × 2 saídas),
  positivo nas duas metades e ≥ 150 operações.

## Resultado: **reprovado** (as quatro combinações)

| Regra                     | Saída      | Operações | Bruto/op. | Líquido − deriva | Acerto líquido | 1ª metade | 2ª metade |    p |
| ------------------------- | ---------- | --------: | --------: | ---------------: | -------------: | --------: | --------: | ---: |
| ▲                         | 60 min     |    16.262 |   +0,017% |      −0,082 p.p. |          42,9% |     −0,12 |     −0,04 | 0,97 |
| ▲ + mínima preservada     | 60 min     |    10.162 |   +0,019% |      −0,079 p.p. |          44,1% |     −0,12 |     −0,04 | 0,92 |
| ▲                         | fechamento |     5.781 |   +0,057% |      −0,013 p.p. |          45,6% |     −0,15 |     +0,14 | 0,59 |
| ▲ + mínima preservada     | fechamento |     3.664 |   +0,093% |      +0,023 p.p. |          46,2% |     −0,17 |     +0,23 | 0,44 |
| ▼ (informativo, comprado) | 60 min     |    22.222 |   −0,015% |      −0,107 p.p. |          41,5% |           |           |      |
| ▼ (informativo, comprado) | fechamento |     6.664 |   −0,009% |      −0,077 p.p. |          45,6% |           |           |      |

## Leitura

- O sinal **separa** na direção certa: ▲ rende mais que ▼ (+0,03 p.p. em 60 min; +0,07 p.p. até o fechamento;
  +0,10 p.p. com a mínima preservada). A mínima preservada ajuda um pouco.
- Mas a vantagem é **menor que o custo** de 0,10%: comprar no ▲ não bateu a deriva do próprio ativo, e o
  resultado até o fechamento depende só da 2ª metade do período (out–dez), negativa em set–out.
- Por horário (▲, até o fechamento) houve 12h com +0,46 p.p. (n 344), mas é escolha feita depois de ver o dado:
  não vale como regra sem pregões novos.
- Conclusão: a coluna serve como **leitura** (quem está acima da mínima da abertura e subindo agora), não como
  gatilho de entrada sozinha. Modo sombra; não gera ordem nem aviso; não reajustar a regra pelo resultado.
- Onde a tese deixaria de ser descartada: diário com ≥ 20 pregões novos (após 01/12/2026) em que ▲ + mínima
  preservada até o fechamento fique > +0,05 p.p. líquido sobre a deriva nas duas metades.

Material educacional; não é recomendação de investimento.

## Diário com pregões novos (decisão do usuário em 01/12/2026: manter a coluna e acompanhar)

`scripts/post-open-journal.mjs` (etapa do `fechamento.yml`) → `data/post-open-journal.json`, a partir de 01/12/2026.
Mesmas regras do estudo, sem reajuste: R1 e R2 com saídas de 60 min e no fechamento, mais H12 (▲ às 12h até o
fechamento, a pista achada depois do estudo) e o ▼ como referência. Ganho líquido de 0,10% por operação.
Veredito com ≥ 20 pregões novos (por volta do início de jan/2027): "confirma" se o líquido médio > +0,05 p.p. por
operação e acima do ▼ da mesma saída; antes disso, "coletando".
