# Fio Quieto

Padrão de acabamento do Pêndulo (10/12/2026, pedido do usuário: "o gráfico de Setores EUA está estranho; o botão de
recolher não tem lado fixo e não é nada discreto; audite o app padronizando, mais confortável, soft e robusto").
Arte: `fio-quieto-canvas.png` (gerada por `build-fio-quieto.py`). Vale por cima do Cofre Aberto
(`COFRE-ABERTO.md`) e da linguagem Prumo Noturno (`FILOSOFIA.md`).

## Manifesto

O dado fala; o aparelho que o mostra cala. Cada quadro é uma sala silenciosa em que só o número tem voz:
os controles existem, mas ficam na beira do campo de visão, como interruptores embutidos na parede —
sempre no mesmo lugar, nunca no meio do caminho do olhar. A mão os encontra sem que o olho precise procurar.

A forma obedece a um fio. Uma barra é um traço fino sobre um trilho ainda mais fino; nunca um bloco, nunca
uma cápsula que pesa mais que o valor que mede. A espessura é decidida com a precisão de quem desenha
instrumentos de navegação: seis pixels de tinta sobre seis de sombra, raio pequeno, ponta reta no zero.
Proporção é a informação; volume é ruído.

A cor é escassa e tem dono. Verde e rosado pertencem ao movimento do preço; o resto da sala é feito de
cinzas de ardósia em três alturas. O acento azul só aparece onde o dedo está (foco, item pressionado) — e
desaparece quando ele sai. Nenhuma caixa ganha contorno sem razão; borda é exceção, não moldura.

O ritmo é constante. Cantos, recuos e alturas repetem os mesmos degraus (8, 10, 12, 28, 40) em todas as
telas, para que mudar de aba não mude a gramática. Um botão de recolher na Carteira é idêntico ao da
Mercados, no mesmo canto superior direito, com 28 px visíveis e 40 px de alvo — o conforto vem da
repetição meticulosa, do tipo que só se percebe quando falta.

Tudo isto é trabalho de ourives: ajuste de meio pixel, alinhamento conferido em quatro larguras de tela,
contraste medido. A suavidade não é efeito; é a soma de centenas de pequenas decisões feitas com cuidado
obsessivo, até que nada chame atenção além do que importa.

## Regras práticas (código)

| Elemento                                              | Regra                                                                                                                                             | Onde                                       |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Recolher/expandir (`.fold-btn`, `.dp-min`, `.dp-add`) | sempre no canto superior direito; 28 px, sem caixa nem contorno, cinza `--text-3`; hover = fundo `--surface-2`; área de toque 40 px por `::after` | fim de `assets/styles-09-cofre-aberto.css` |
| Barras de painel (`.dp td.bar`)                       | célula de tabela (nunca a pílula `.bar`); régua de 6 px sobre trilho `--surface-3`                                                                | idem                                       |
| Título de quadro com controle                         | o título reserva 72 px à direita; quadro sem título recua a 1ª linha                                                                              | idem                                       |
| Linhas de chips no celular (Início, Scanner)          | quebram em linhas, nada escondido fora da tela                                                                                                    | idem                                       |
| Pílula flutuante do pêndulo                           | a tela ganha 88 px de folga no fim no celular                                                                                                     | idem                                       |

Mapa antes × depois da auditoria: `fio-quieto-auditoria.png` (`build-fio-quieto-auditoria.py`).
