# Alavanca Visível: o Raio-X da carteira

> **Retirado em 02/12/2026 a pedido do usuário** (extenso demais para o dia a dia). O cartão voltou ao formato
> compacto (barra por classe + legenda) com uma linha de leitura: Exposição líquida, Caixa US$ e Em dólar.
> Este documento fica como registro.

Movimento derivado do "Prumo Noturno" (`FILOSOFIA.md`), aplicado ao cartão Contas BTG da Carteira em 01/12/2026.
Canvas: `raio-x-canvas.png` (gerado por `build-raio-x.py`, valores de EXEMPLO).

## Filosofia

Um valor parado mente sobre o que o dinheiro faz. Dez mil dólares em um ETF triplo não pesam dez mil: empurram trinta.
Este movimento desenha a força, não o saldo. Cada barra mede quanto o patrimônio se move quando o mercado se move, e
o comprimento é a única coisa que precisa ser lida de longe. O número fica pequeno e exato ao lado, como a legenda
de um instrumento de medida, nunca como manchete.

O espaço se organiza em torno de um eixo zero. À direita fica o que sobe com o mercado; à esquerda, o que ganha
quando ele cai; no centro, imóvel, o caixa. É a gramática de uma balança de precisão: o olho encontra o fiel antes
de qualquer palavra e entende em um instante para que lado a carteira está inclinada e quanto. Marcas finas em 1x,
2x e 3x dão a escala, discretas como as gravações de uma régua de latão feita à mão.

A cor tem um sentido por vez. Azul de informação para o que está comprado, violeta para o que está vendido ou
inverso, cinza para o que está parado. Verde e vermelho ficam reservados para variação, como em todo o app, e aqui
não aparecem. Os tons são poucos, calibrados um contra o outro com paciência, para que duas barras vizinhas nunca
disputem atenção e uma barra fina ainda seja legível em 360 px.

A composição desce em camadas: primeiro a força total, depois a estratégia que a produz, depois o subjacente que a
recebe, por último o Brasil, por indexador, e a moeda. Cada camada responde à pergunta que a anterior levanta. Os
grupos se separam por respiro e por um único fio; nada de caixa dentro de caixa. Texto é rótulo, nunca explicação:
uma palavra, um número tabular, uma sigla. O que precisa de frase vai para a dica do toque.

O acabamento é o argumento. Alinhamento em grade de 4 px, números tabulares que não dançam quando o preço anda,
alvos de toque de 40 px, contraste terciário de pelo menos 4,5:1 e nenhuma reticência. Tudo deve parecer lapidado
por horas por alguém no topo do ofício: cada espessura de barra escolhida, cada margem medida duas vezes, cada
rótulo encurtado até caber sem perder o sentido.

## Como isso vira interface (`btgParts` → cartão Contas BTG)

1. **Cabeçalho**: "Atualizado dd/mm, hh:mm" + Atualizar BTG + BTG Trader (só isso).
2. **Exposição do exterior**: número grande "+2,6x" (líquido sobre o patrimônio do exterior) e uma balança em torno
   do zero: comprado à direita (azul), vendido/inverso à esquerda (violeta), marcas em 1x/2x/3x; abaixo, bruta,
   líquida e caixa.
3. **Por estratégia**: alavancado comprado, alavancado vendido (inversos), ações e ETFs 1x, caixa US$; valor, % da
   conta e nocional.
4. **Por subjacente**: nocional com sinal por índice ou ação de fato (SOXL → semicondutores 3x, CRWU → CoreWeave 2x).
5. **Brasil por indexador**: pós (CDI), pré, inflação (IPCA), câmbio (fundo em dólar), caixa/trânsito.
6. **Moeda**: quanto do patrimônio total está em dólar (exterior + fundo cambial).

Material educacional; não é recomendação de investimento.
