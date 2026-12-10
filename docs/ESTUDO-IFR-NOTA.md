# Estudo da Nota de entrada e do stop por intensidade (IFR)

Gerado por `scripts/ifr-rank-study.mjs` em 2026-12-10. Regras registradas no cabeçalho do script antes de rodar. Modo sombra.

Período 2026-09-23 a 2026-12-10 (barras de 5 min do Yahoo, pregão regular), 20 ativos; desenvolvimento antes de 2026-11-12, validação a partir dele. Custo por operação 0,193 p.p. (BTG em US$ 10.000 + spread + slippage).

## P1 — a nota ordena o retorno de compra? (excesso sobre o sorteio, p.p.)

| Parte | Faixa | n     | 30 min | acerto | 60 min | acerto |
| ----- | ----- | ----- | ------ | ------ | ------ | ------ |
| dev   | ≥70   | 15024 | 0,026  | 54%    | 0,053  | 57%    |
| dev   | 55–69 | 9784  | 0,030  | 54%    | 0,045  | 56%    |
| dev   | 35–54 | 17750 | 0,002  | 51%    | 0,001  | 51%    |
| dev   | <35   | 9282  | -0,017 | 50%    | -0,044 | 49%    |
| val   | ≥70   | 7225  | -0,061 | 47%    | -0,039 | 50%    |
| val   | 55–69 | 3990  | -0,020 | 50%    | -0,007 | 51%    |
| val   | 35–54 | 10025 | 0,015  | 50%    | 0,009  | 48%    |
| val   | <35   | 6120  | -0,029 | 48%    | -0,100 | 44%    |

**P1 REPROVADA** pela regra registrada.

## P2 — comprar quando a nota cruza 70, stop fixo × stop por intensidade (líquido de custo)

| Stop        | Parte | operações | média p.p. | US$ em 10 mil | acerto | saídas no stop |
| ----------- | ----- | --------- | ---------- | ------------- | ------ | -------------- |
| fixo 2 ATR  | dev   | 1648      | -0,199     | -19.91        | 20%    | 1539           |
| fixo 2 ATR  | val   | 884       | -0,330     | -33.01        | 18%    | 840            |
| fixo 2 ATR  | all   | 2532      | -0,245     | -24.48        | 19%    | 2379           |
| intensidade | dev   | 1934      | -0,199     | -19.94        | 17%    | 1846           |
| intensidade | val   | 1035      | -0,293     | -29.27        | 16%    | 1001           |
| intensidade | all   | 2969      | -0,232     | -23.20        | 16%    | 2847           |

**Stop por intensidade REPROVADO** contra o fixo pela regra registrada (melhor nas duas metades).

Não reajustar pesos nem k pelo resultado deste período; validar com pregões novos.

## Exploratório (adendo, mesmo período: não decide)

Stop fixo mais largo, mesmas entradas (nota cruza 70):

| Stop       | Parte | operações | média p.p. | acerto | saídas no stop |
| ---------- | ----- | --------- | ---------- | ------ | -------------- |
| fixo 4 ATR | dev   | 979       | -0,212     | 29%    | 721            |
| fixo 4 ATR | val   | 495       | -0,422     | 27%    | 366            |
| fixo 6 ATR | dev   | 780       | -0,222     | 33%    | 418            |
| fixo 6 ATR | val   | 395       | -0,386     | 31%    | 198            |
