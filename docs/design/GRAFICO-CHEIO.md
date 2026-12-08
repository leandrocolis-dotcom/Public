# Borda Viva — gráfico do ativo no celular (08/12/2026)

Canvas: `grafico-cheio-canvas.png` (gerado por `build-grafico-cheio.py`, valores de exemplo).

## Filosofia

O gráfico é o instrumento; a moldura é o desperdício. No celular, cada pixel lateral que a margem
rouba é um minuto de preço que some. A curva corre até a borda do vidro, e a régua de preço deixa
de ser uma coluna e vira uma faixa fina por dentro da última borda: números pequenos, mono, com o
último preço e o preço médio como as duas únicas etiquetas cheias. Trabalho de relojoeiro: nada se
sobrepõe, nada fica cortado, tudo cabe na largura da mão.

O toque é uma pergunta, não um comando. Um toque no gráfico mostra a mira, como sempre, e acende uma
pílula discreta, "⤢ Tela cheia", que dura três segundos e some sozinha. Quem quer só ler o ponto não
é interrompido; quem quer olhar de perto aceita com mais um toque.

A tela cheia é um quarto escuro com uma janela só: o gráfico ocupa o vidro inteiro, em pé ou
deitado, e se redesenha quando o aparelho gira. Um dedo mira; dois dedos ampliam e arrastam. Um ×
grande no canto e o botão voltar do sistema (Esc no computador) devolvem à janela do ativo, com o
mesmo zoom.

Cor: a mesma linguagem do Prumo Noturno, com uma cor por sentido. Verde e rosado são a variação,
azul é o pré-mercado, violeta é o pós, platina é o custo. A tela cheia não traz nenhuma cor nova,
só tira o que sobra. Cada medida foi pensada com o cuidado de quem passou horas ajustando dois
pixels.

## Regras de implementação

- Celular (≤ 640 px): `.ap-charts` encosta na borda direita da janela (margem negativa igual ao
  respiro da janela); eixo de preço com 50 px (era 64) e fonte 10.
- Botão `.ap-fs-offer` (só o ícone ⤢, 40 px) sempre à vista no canto superior esquerdo do gráfico.
- Tela cheia = `.ap-charts.ap-full` (fixo, 100% da tela, áreas seguras respeitadas), × de 44 px,
  Esc/voltar fecham; o Chart.js mede de novo ao girar.
