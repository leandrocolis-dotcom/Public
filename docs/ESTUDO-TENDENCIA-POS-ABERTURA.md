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
| ▲                         | 60 min     |    16.262 |   +0,017% |      −0,082 p.p. |          42,9% |     −0,12 |     −0,04 | 0,96 |
| ▲ + mínima preservada     | 60 min     |    10.162 |   +0,019% |      −0,079 p.p. |          44,1% |     −0,12 |     −0,04 | 0,92 |
| ▲                         | fechamento |     5.781 |   +0,057% |      −0,013 p.p. |          45,6% |     −0,15 |     +0,14 | 0,52 |
| ▲ + mínima preservada     | fechamento |     3.664 |   +0,093% |      +0,023 p.p. |          46,2% |     −0,17 |     +0,23 | 0,49 |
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

## Janelas de 10 min, 20 min e 1 h (pedido do usuário em 01/12/2026, adendo registrado antes de rodar)

A tela passou a mostrar o "subindo" em 4 janelas. Mesmas checagens, regras, saídas, custo e referência; corte das
janelas novas p < 0,05 ÷ 16 ≈ 0,0031. Arquivos `data/post-open-study-10m.json`, `-20m.json`, `-60m.json`
(30 min = `data/post-open-study.json`). Líquido − deriva por operação (p.p.), p entre parênteses:

| Janela do "subindo" |      ▲ 60 min | ▲ + mínima preservada 60 min |  ▲ fechamento | ▲ + mínima preservada fechamento | ▼ fechamento (ref.) |
| ------------------- | ------------: | ---------------------------: | ------------: | -------------------------------: | ------------------: |
| 10 min              | −0,109 (1,00) |                −0,089 (0,98) | +0,009 (0,49) |                    +0,077 (0,38) |              −0,093 |
| 20 min              | −0,066 (0,95) |                −0,048 (0,80) | +0,023 (0,44) |                    +0,088 (0,34) |              −0,119 |
| 30 min              | −0,082 (0,96) |                −0,079 (0,92) | −0,013 (0,52) |                    +0,023 (0,49) |              −0,077 |
| 1 h                 | −0,083 (0,97) |                −0,083 (0,90) | −0,018 (0,53) |                    +0,000 (0,51) |              −0,086 |

- **Nenhuma janela passou.** Em todas, o ▲ rende mais que o ▼, mas comprar no ▲ e sair em 60 min perde para o custo.
- Até o fechamento, "▲ + mínima preservada" é positivo em 10 e 20 min, mas só por causa da 2ª metade (out–dez);
  a 1ª metade foi negativa em todas as janelas.
- Nota: o p do bootstrap varia um pouco entre execuções (a ordem em que os ativos chegam muda o sorteio); a tabela
  principal foi atualizada para a 2ª execução, e nenhum veredito mudou.
- O diário (`scripts/post-open-journal.mjs`) acompanha também as janelas novas (rótulos `R2@20m.FEC` etc.).
