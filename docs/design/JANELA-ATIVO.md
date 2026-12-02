# Janela Suspensa

Movimento derivado do Prumo Noturno. Peça de referência: `janela-canvas.png` (gerada por `build-janela.py`).

## Um objeto que flutua sobre o trabalho

A janela não empurra a tela de lado nem a cobre por inteiro: ela paira no centro, como uma lâmina de vidro
erguida sobre a bancada. O que estava embaixo continua lá, escurecido e fora de foco, para lembrar que a
consulta é um parêntese. A lâmina pode ser pega pela borda superior e levada para onde a mão quiser; o
espaço em volta dela é ar, guardado com o mesmo zelo que as linhas. Cada medida da moldura (raio, sombra,
margem) é ajustada com a paciência de quem passou horas calibrando um instrumento de precisão.

## O gráfico é a sala, o resto é antessala

Quase toda a área é do preço. Ele corre sobre um chão de meia-noite, com uma régua vertical à direita que
segue o olho: o último preço sempre etiquetado na régua, a mira cruzando o campo com a cota exata nas duas
bordas. As ferramentas de leitura (linha horizontal, linha de tendência, régua de variação, níveis de Fibonacci,
médias, bandas, força relativa) ficam numa fila estreita de glifos, desenhados com o mesmo traço fino,
alinhados como chaves de relojoeiro sobre um pano. Nada é ornamento; cada traço é uma medida feita com rigor
de mestre.

## Silêncio por camadas

Na tela fica só o que decide: preço, variação, onde o ativo está na faixa, a tendência e o que mudou hoje.
O resto mora a um passe de mouse ou a um toque: o balão explica, o número de apoio aparece, depois some.
Seções longas dormem fechadas em gavetas finas, com o título como única etiqueta. A tipografia é sussurro:
serifa só para o nome, sans para a interface, mono para cada algarismo. O resultado deve parecer lavrado,
refeito até que nada sobre e nada falte.

## Cor com um trabalho cada

Menta é alta, rosa é queda, âmbar é atenção, periwinkle é a mão (a ferramenta ativa, o desenho do usuário),
azul e violeta são o pré e o pós-mercado. Marfim tênue é estrutura: grade, régua, mira. A paleta é curta de
propósito, fruto de calibração meticulosa: quem aprende a prancha lê qualquer gráfico do aplicativo sem legenda.

## Como isso vira interface

- Todo detalhe de ativo abre na mesma janela central, de qualquer tela (Agenda, Carteira, Fluxo, Busca):
  arrastável pelo topo, fecha no ×, no Esc ou tocando fora; no celular ocupa quase a tela, com o puxador no topo.
- Topo fixo: ticker, nome, preço grande, variação do dia, selo live. Estatísticas viram fichas curtas com
  balão (valor de mercado ou patrimônio, P/L, beta, dividend yield, liquidez).
- Gráfico com régua lateral de preço (etiqueta do último preço e da mira), mira com cota de data e preço,
  ferramentas de desenho guardadas por ativo (salvas na nuvem com as outras edições) e indicadores
  ligáveis: MM20/50/200, Bollinger 20,2, IFR 14 em painel abaixo.
- Faixas do dia e de 52 semanas em barras finas; a explicação de cada número vira balão.
- Contexto (decisão, notícias, sobre, analistas, financeiros) em gavetas recolhidas.
