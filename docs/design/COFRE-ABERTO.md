# Cofre Aberto

Filosofia visual para a próxima identidade do Pêndulo. Prancha: `cofre-aberto-canvas.png` (gerada por `build-cofre.py`). Evolui o "Prumo Noturno" sem quebrar suas regras de cor.

## A instituição

A forma de um grande banco privado: poucas superfícies, cada uma com um contorno de 1 px que parece gravado em metal, e cantos de raio único. Nada flutua solto; tudo está dentro de uma moldura, e toda moldura está numa grade de 8 px. O espaço entre os blocos é generoso e constante. A execução precisa parecer meticulosa, refeita incontáveis vezes por alguém no topo do ofício.

## O número manda

O dado é a peça mais pesada da tela: algarismos tabulares grandes, em peso fino, e o rótulo pequeno em versalete espaçado acima dele. Hierarquia em três alturas só: o fato (grande), o contexto (médio), a nota (pequena). O que não muda a decisão de comprar, vender ou esperar desce de nível ou sai da tela.

## Cor com um só trabalho

O chão é neutro: grafite de madrugada, papel de cofre e pedra. Sobre ele, verde-menta = alta e risco ligado, rosa = queda e defesa, âmbar = atenção (só ele pisca), um tom de marca para ação e foco. Nenhuma cor serve de enfeite. Três temas mudam só o chão e o metal dos contornos, nunca o significado: Grafite (noite, padrão), Marfim (dia, leitura longa) e Ônix (alto contraste, pregão).

## Contorno como linguagem de função

Botão primário: cheio, contorno da própria cor, raio 10. Secundário: só contorno de 1,5 px. Terciário: texto com sublinhado ao foco. Chip de filtro: pílula com contorno; ligada = preenchida. Foco do teclado: anel duplo de 2 px na cor de marca. Alvo de toque nunca abaixo de 44 px. Cada forma diz o que faz antes de ser lida.

## Movimento que orienta

Entre seções, a nova tela desliza 12 px na direção da aba escolhida e aparece em 220 ms (curva de saída suave); dentro da seção, só esmaece em 160 ms. Troca de tema: o fundo funde em 300 ms, sem flash. Número que muda pisca o contorno da célula 600 ms na cor do sentido. Com "reduzir movimento", tudo vira corte seco. O movimento é feito com o mesmo cuidado de mestre que as formas: preciso, curto, nunca decorativo.

## Avaliação nas telas reais (07/12/2026)

Medida com o app aberto (Playwright, celular 390 px e computador 1360 px; scripts de medição fora do repositório):

| Medida                                                        | Antes (Meia-noite) | Depois (Cofre)                                  |
| ------------------------------------------------------------- | ------------------ | ----------------------------------------------- |
| Tamanhos de letra na Início                                   | 27                 | 7                                               |
| Raios de canto diferentes na Início                           | 9                  | 8 (cartões 14, botões 10, seletores 7, pílulas) |
| Alvos de toque < 32 px na Início                              | 33                 | 0                                               |
| Tela mais larga que o celular / número cortado                | 0 / 0              | 0 / 0                                           |
| Erros de página (Início, Carteira, Fluxo, Watchlist, 3 temas) | –                  | 0                                               |

O que condiz com um app de uso diário: a cor tem um só sentido (alta, queda, atenção, ação), os números de topo ficam em três alturas e todo alvo cabe no dedo. O que ainda não condiz: a Início continua longa (cerca de 50 blocos de texto na primeira tela do celular) e mistura leitura de mercado com detalhes de estudo; o próximo corte é deixar acima da dobra só manchete, pêndulo, carteira do dia e um aviso, com o resto recolhido. Tabelas: linhas de 44 px, números à direita, linha sob o ponteiro marcada com o fio da cor de ação.

### Reestruturação da Início (07/12/2026)

- Ordem padrão: pêndulo → carteira → agenda → pêndulo da carteira → pulso → fluxo → notícias → atalhos → mapa (ordem salva pelo usuário continua valendo).
- Celular: "Detalhes do regime" recolhido, atalhos ocultos, chips numa linha com rolagem, fontes e radar quieto ocultos.
- Carteira no celular (390×844): de 2.051 px → 797 px (acima da dobra).
- Fluxo e Watchlist auditados nos 3 temas × 390/1360 px: sem estouro, sem corte, sem erro.
- Fluxo (07/12/2026): chips de grupos, líderes, nomes e cestas com mínimo 28 px no mouse e 40 px no dedo; celular 390 px com 0 alvos < 32 px nos 3 temas (antes 7). No computador restam só links de texto do mapa de calor (20 px, uso com mouse).
- Resto do app (07/12/2026): Sinais, Screener, Agenda, Notícias, Configurações, Simulador, Checagens, Diário, Risco, Fluxo, Início e Carteira auditados nos 3 temas × 390/1360 px: 0 estouro, 0 erro, 0 alvo < 24 px (antes: 916 tickers do Screener, 13 filtros de Notícias, 11 links do Fluxo e o × da pílula). Tickers em tabela e filtros de notícia com 40 px no dedo.
- Início no celular (07/12/2026): agenda mostra 4 eventos, notícias 3 e fluxo 5 grupos; o resto fica a um toque ("Agenda →", "Todas →", "Fluxo →"). Página de 3.779 → ~3.330 px.
- Telas de dados (07/12/2026): tabelas viram grade com rolagem própria e cabeçalho fixo (até 72% da altura da tela), como numa plataforma de mesa; a tabela longa não empurra o resto para baixo. Screener 41.889 → 1.279 px de página; Sinais 7.881 → 2.310 px (filtros lado a lado em grade: 782 → 281 px); "Últimos dados divulgados" da Agenda limitado a 60% da tela com rolagem.
- Início no computador (07/12/2026, ≥ 1200 px): duas colunas como mesa de operação, pêndulo à esquerda (7/12) e carteira, agenda e notícias à direita (5/12); fluxo e pulso em largura total abaixo. Página 3.416 → 2.844 px; carteira no topo da tela, ao lado do pêndulo.
- Notícias e Configurações (07/12/2026): feed "Por horário" vira fita com rolagem própria (até 70% da tela), a barra de comando e os filtros ficam à vista; página 3.084 → 1.467 px. Abas de Configurações com 40 px. Simulador sem mudança de estrutura (tela de lista vazia + ações; segue o padrão das grades).
- Simulador (07/12/2026, avaliado com lista de exemplo de 8 ativos): estrutura já no padrão (métricas no topo → grades com rolagem própria). No celular as 6 métricas viram grade 2 × 3 com a mesma altura (antes 79 e 152 px misturados).
- Notícias no computador (07/12/2026, ≥ 1200 px): Destaques à esquerda (5/12) e a fita "Por horário" à direita (7/12), barra de comando e filtros por cima em largura total; página 1.467 → 1.243 px.

### Revisão visual 07/12/2026 (telas)

- Início desktop: herói empilhado à esquerda; carteira, passos, agenda e notícias seguem em fluxo à direita, sem vão.
- Sinais de hoje: os filtros (`details.desk-ms`) herdavam a grade de 5 colunas da classe homônima das métricas e ficavam com 110 px e a seta solta; agora ocupam a célula toda e o painel ficou ~56 px mais baixo.
- Watchlist, Fluxo e Carteira (celular): sem defeito visual encontrado nesta passada.
- Início celular: seletor de janelas do pêndulo cortava o "3M"; agora ocupa a largura toda, botões iguais e alvo de 40 px.
- Screener: campos de RSI com o mesmo contorno e altura dos seletores ao lado.
- Agenda e Configurações: sem defeito visual nesta passada.

### Tema Safira (07/12/2026)

Quarto tema da família Cofre: azul-marinho de private banking (`--bg #061024`) com platina nos destaques (`--accent #d7deef`). Ouro descartado porque âmbar = atenção. Mesmas regras de contorno, foco e transição dos outros três (seletor estendido em `assets/styles.css`); contraste validado em `tests/themes.test.js` (realce máximo 0,16 para passar com daltonismo).

- Celular (390 px), 07/12: Screener, Agenda, Configurações, Fluxo e Sinais revisados sem estouro nem controle cortado; sub-abas rolam na horizontal até a ativa. Atenção: o texto de ajuda do Screener empurra a tabela para baixo no celular (candidato a recolher num "i").
