# Fileira de Guarda — seção IFR

Movimento derivado do "Prumo Noturno" (`FILOSOFIA.md`), do "Cofre Aberto" (`COFRE-ABERTO.md`) e do "Painel de Guarda" (`ALOCACAO.md`), desenhado em 10/12/2026 para a seção **IFR** do menu principal (ao lado de Início, Mercados, Carteira e Gatilhos), que herda a antiga Carteira › Alocação. Prancha: `ifr-tabela-canvas.png`, gerada por `python3 docs/design/build-ifr-tabela.py [pasta das fontes]` (valores de exemplo, fictícios).

## A fileira

Cada ativo é uma linha, e cada linha é lida da esquerda para a direita como uma frase: quem é, quanto vale, **o que fazer**, por quê. A resposta vem na quarta coluna, antes de qualquer número; o resto da linha é a prova. Nada de cartão, nada de parágrafo: o trader passa o olho por uma coluna só, a do rótulo colorido, e para onde a cor pede. O textão antigo saiu; o que precisa de explicação mora no "i" do cabeçalho ou do ticker. Densidade legível: muitas colunas, mas cada célula com uma informação só, sempre no mesmo lugar, linha a linha.

## Uma cor = um sentido

| Sentido                   | Variável do tema Cofre                  | Onde aparece                                                                           |
| ------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| Entrar · alta · em ordem  | `--buy` / `--buy-soft`                  | "Bom ponto de entrada", IFR ≤ 30, tendência de alta, ✓ no lugar, Protegida, Entrada ✅ |
| Proteger · queda · perigo | `--sell` / `--sell-soft`                | "Proteger lucro", "Reduzir", IFR ≥ 70, exaustão/correção ≥ 70, Sem stop                |
| Atenção                   | `--wait` / `--wait-soft`                | "Aguardar", "Não comprar", exaustão/correção 50–69, degrau a digitar                   |
| Ação · foco · arrasto     | `--accent` / `--accent-soft`            | ficha de filtro ligada, ordenação, Digitei, Subir, linha sob o ponteiro, arrasto       |
| Neutro · parado · fechado | `--text-2` / `--text-3` / `--surface-3` | "Manter", Normal/Normalização, lateral, "não arma"                                     |

Verde nunca para "fechado" ou "parado"; âmbar nunca para enfeite. O chão é `--bg`, os quadros `--surface`, o cabeçalho da tabela e a linha sob o ponteiro `--surface-2`, os contornos `--line`/`--line-2`. A linha fantasma usa `--surface-3` com um toque de `--accent-soft`.

## Tipografia e medidas

- Números em **Geist Mono** (`--mono`, algarismos tabulares), sempre alinhados à direita: preço, Qtd, PM, IFR. IFR em 20 px negrito (18 no celular), o resto 15 px. IFR ≥ 70 e ≤ 30 ganham uma pastilha `-soft` atrás do número, além da cor.
- Texto em **Instrument Sans**: cabeçalho 13 px `--text-3`, células 14 px, rótulo de "O que fazer" 13 px negrito numa pílula de 26 px. Título de quadro em versalete espaçado 13 px.
- Linha de 48 px no IFR inteligente, 76 px nos Stops (duas linhas: ordem e estado); cabeçalho 40 px (36 no celular). Célula com 12 px nas laterais. Quadros com raio 14 e contorno 1 px; botões raio 10; fichas em pílula com alvo de 40 px.
- Momento (−100..+100) = barra divergente de 64 px com marca no zero + número; Exaustão e Correção (0–100) = barra de 44 px + número.

## IFR inteligente — colunas

Ordem padrão: **⋮⋮ · Ativo · Preço · O que fazer · Estado · IFR 1m · IFR 5m · IFR 15m · IFR 60m · Momento · Tendência · Exaustão · Correção · Divergência · Composto · Entrada ✅**.

Ocultas por padrão: **IFR 1m, Divergência e Composto** (13 de 16 visíveis; o botão mostra "Colunas 13/16"). Ativo é fixa: não some e não sai da frente. Ordenação padrão por "O que fazer" na ordem de urgência (Reduzir → Proteger lucro → Bom ponto de entrada → Não comprar → Aguardar → Manter); clicar no cabeçalho ordena por ele, seta `--accent`.

Barra de filtros acima da tabela: busca por ticker, fichas por "O que fazer" com contagem (Todos, Entrada, Proteger, Reduzir, Aguardar, Não comprar, Manter; a ligada fica cheia em `--accent-soft`), seletor de Estado e o botão **Colunas** (menu com caixas de seleção, alça para reordenar e "Restaurar padrão").

## Stops — colunas

**Ativo · Qtd · Preço · PM (±%) · Perda máx. % · Degrau 1 · 20% · Degrau 2 · 30% · Degrau 3 · 50% · Hard stop · Situação**, com rodapé (`tfoot`) "Se todos os stops dispararem: −US$ … · …% da conta".

- Perda máx.: campo de 68 px; valor próprio da posição ganha contorno `--accent` e a palavra "própria".
- Degrau e Hard stop: 1ª linha a ordem pronta ("Vender 6 @ 48.94", mono) + ⧉ copiar; 2ª linha o estado — ✓ no lugar (`--buy`), ▲ Subir para o novo preço (`--accent`), ● Digitar (`--wait`) — e o botão **Digitei** quando há algo a digitar. Degrau que não arma (abaixo do PM + custo) fica em `--text-3`: "não arma · abaixo do PM + custo".
- Posição sem nenhum stop: fio de 2 px `--sell` na borda esquerda da linha + "Sem stop".

## Interação

- **Linha sob o ponteiro**: fundo `--surface-2` + fio de 2 px `--accent` à esquerda. Clique na linha abre o ativo; botões da célula não abrem a linha.
- **Arrastar linha** (alça ⋮⋮; no dedo, segurar 0,35 s): a linha sobe como fantasma (`--surface-3` + contorno `--accent`, sombra suave, 18 px para a direita); as outras abrem um vão onde ela vai cair, marcado por uma **faixa de 2 px `--accent`** com um anel na ponta esquerda. A linha some da posição de origem (o vão fecha). Ao soltar, a ordem vira manual e a seta de ordenação sai; "Restaurar padrão" volta à ordem por urgência.
- **Arrastar coluna** pelo cabeçalho: o rótulo flutua como fantasma acima da tabela, a coluna de origem esmaece e uma faixa vertical de 2 px `--accent` marca o ponto de soltura. Ordem salva nas prefs (nuvem).
- Ordenar: clique no cabeçalho alterna ↓/↑; arrasto e ordenação nunca disputam o mesmo gesto (arrasto só pela alça).

## Celular (≤ 700 px; desenho em 390 px)

- Tabela com **rolagem lateral** própria dentro do quadro e **1ª coluna (Ativo) fixa** de 92 px, com sombra de 10 px na borda; a barra fina sob a tabela mostra quanto falta rolar.
- Colunas mais à esquerda no celular: Ativo, O que fazer, IFR 5m, 15m, 60m (a mesma ordem do computador, menos Preço e Estado, que vão para depois dos IFR); Stops: Ativo, Qtd, Preço, Degrau 1…
- Busca e botão Colunas numa linha; fichas de filtro numa linha que rola de lado, com esmaecimento na borda direita.
- Linhas de 48 px (alvo de toque); arrasto de linha só com toque longo na alça, para não brigar com a rolagem; a página rola por baixo do dock.
- A tabela nunca vira blocos (`nostk`): no celular ela rola, não empilha.

## Atualização 10/12/2026 (pedido do usuário): listas, filtros por coluna e stops compactos

- **Listas**: abas "Acompanhados" + cada lista da Watchlist (ex. Alavancados) no topo da tabela do IFR; a lista aberta é calculada pelo mesmo motor (até 120 ativos). A Watchlist saiu das sub-abas (Arquivo) para economizar chamadas.
- **Filtros = colunas**: cada chip filtra uma coluna visível. "Comprar" = pílula verde em O que fazer; "✅ Entrada" = coluna Entrada (agora ao lado de O que fazer); ▲▲/▲/▼ = coluna Divergência; "Estado ▾" = coluna Estado. Antes o chip "Entrar" mostrava toda pílula verde, mas só uma tinha ✅: a diferença era de regra, agora as duas aparecem separadas.
- **Stops**: uma linha por ativo (~48 px). Célula "N ⧉ @ US$ x ⧉ −y% ☐ na corretora"; marcar = a ordem está no BTG; desmarcar = saiu. Estados: "subir" (cancele a antiga e coloque a nova), "conferir" (preço passou do stop), "cancelar" (não vale mais). Hard stop com o mesmo desenho dos degraus; o porquê (limite de perda ou ATR) fica no balão.
