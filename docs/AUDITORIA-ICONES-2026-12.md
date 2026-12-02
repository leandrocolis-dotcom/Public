# Auditoria de texto → ícone + balão (02/12/2026)

Pedido do usuário: varrer todas as telas e subtelas atrás de texto que pode virar ícone com explicação, para
limpar a tela e reduzir o peso visual. Regra: número, decisão, alerta (PARE, stop, ⚠) e o que pede ação do
usuário **ficam na tela**; explicação, legenda, metodologia, fonte e aviso legal repetido vão para o balão.

## Como foi feito

- Leitura do código das 31 abas (3 frentes em paralelo: Início + Mercados, Carteira, Gatilhos + Configurações
  - busca + Onshore).
- Medição em produção (celular 390 px, Playwright): texto visível por tela depois da conversão automática.
  Limite: sem login, as telas da Carteira abrem vazias; elas foram auditadas só pelo código.

## O que já existia (padrão a seguir)

- `assets/info-tips.js`: `it(texto)` desenha o "i" com balão (mouse no desktop, toque no celular, Enter no
  teclado). `infoize()` converte sozinho `p.note`, `p.dn-note`, `div.dn-note`, `p.small`, `p.muted.small` com
  70+ caracteres (e `p.muted` com 90+ logo abaixo de um título). Fica na tela o que tem `data-keep`, `id`,
  `role=status`/`aria-live`, tabela/gráfico ou começa com aviso/erro/⚠.
- A frase "para que serve" de cada aba já é um "i" nas sub-abas (`subNavHtml`).
- Padrão paralelo: `title=` + `<i class="pd-i">ⓘ</i>` (Long & Short, Performance). **Não abria no toque**
  (o `title` nativo só aparece com mouse).

## Achados críticos (corrigidos)

| Onde                                         | Problema                                                                 | Correção                                         |
| -------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------ |
| Onshore › Visão geral, "Estresse"            | alerta de fuga de risco ia para o balão (não casa com a regra de alerta) | `data-keep`                                      |
| Macro › "Surpresas da agenda"                | índice e nº de divulgações (dado) ia para o balão                        | `data-keep`                                      |
| Visão geral › Prévia do regime               | veredito e n/n razões iam para o balão                                   | `data-keep`                                      |
| Visão geral › "X de N módulos no mesmo lado" | leitura do regime ia para o balão                                        | `data-keep`                                      |
| Long & Short, Performance                    | ⓘ só com mouse                                                           | `.pd-i` abre o balão no toque (texto do `title`) |
| Rebalancear                                  | descrição do modelo duplicada (texto + "?" com o mesmo texto)            | texto removido                                   |

## Fase 1 (entregue em 02/12/2026)

| Tela                              | Antes                                            | Depois                                                                 |
| --------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------- |
| Início › Radar de virada          | rodapé de 2 linhas (critérios ⚠/‼ + modo sombra) | "i" no resumo dos critérios                                            |
| Início › Para onde vai o dinheiro | rodapé "Força do grupo… σ"                       | "i" no título                                                          |
| Início › Pêndulo da carteira      | aviso "leitura educacional…"                     | "i" no título                                                          |
| Notícias                          | rodapé com fontes + regras de atualização        | "Fontes ⓘ"                                                             |
| Fluxo › mapa de calor             | legenda de 4 itens                               | rampa Saindo/Entrando + "i"                                            |
| Scanner                           | parágrafo de 5 frases acima da tabela            | contagem "N de M ativos" + "i"                                         |
| Placar › Velocidade e Modelo      | subtítulo cinza no título                        | "i"                                                                    |
| Long & Short                      | aviso "o app não envia ordens…" no rodapé        | "i" no título                                                          |
| Verificação                       | cartão inteiro "O que a verificação não cobre"   | "i" no título                                                          |
| Configurações                     | descrição sob cada ajuste (19 linhas)            | "i" ao lado do nome; status do push e permissão negada seguem visíveis |

## Fase 2 (entregue em 02/12/2026)

| Tela                                               | Mudança                                                                                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Watchlist                                          | dicas da colagem → "i"; cabeçalhos sem o trecho cinza ("Tend. 10 min", "Aceleração", "Tend. forte", "Tend. 3 h"), detalhe no `title` |
| Fluxo                                              | dicas entre parênteses dos títulos dos blocos removidas; Liderança: "Atualizado às HH:MM" + "i" (sessão e ativos varridos)           |
| Gatilhos › Agora                                   | "por quê" de cada proteção vai para o "i" do título 🛡 e para o `title` da linha; rótulo e placar ficam                               |
| Placar › Pilares                                   | metodologia em `p.note` (vira "i"); "N notas reconstruídas" fica visível                                                             |
| Scanner, Agenda › Balanços tech, Risco, Renda fixa | cabeçalhos com `title` (Dia σ, σ diário, Consenso LPA, Corrida pré, Parte do risco, Correl., CDB equiv. (% CDI))                     |
| Início › pêndulo                                   | linha de método da janela → "dado de HH:MM" + "i"                                                                                    |
| Carteira › Posições                                | legenda da tabela → "Foto do BTG × preço ao vivo" + "i"; rodapé do Brasil → "i" na barra 🇧🇷                                          |
| Risco                                              | sub-linhas explicativas dos cartões → "i" no rótulo; período do cálculo → "i" no título; cobertura < 100% fica visível               |
| Rebalancear                                        | dica do valor total → "i"                                                                                                            |
| Histórico                                          | rodapés → "i" ao lado de "N dias guardados"; rentabilidade real: "BTG até dd/mm" + "i"; aportes e saques do mês ficam visíveis       |
| Long & Short                                       | "⚙ Ajustes" + "i"                                                                                                                    |
| Busca / ativo                                      | aviso legal → "Educacional" + "i"                                                                                                    |

Medição com carteira de exemplo (app local, celular 390 px): Posições, Risco, Rebalancear, P&L, Diário, Long & Short
e Watchlist sem erro; o texto longo que sobra é alerta (Risco) ou o passo a passo de tela vazia (Diário).

## Fase 3 (B/C, menor ganho ou mais risco)

- Status repetido por linha → ícone + `title`: "até agora" (Placar), "amostra ok / faltam N dias", "aguardando"
  (Agenda), "sem leitura / abre 10h05 / faltam X h" (Watchlist), "fora da conta" (Visão geral).
- Datas de atualização → 🕒 + `title` (BTG "Atualizado dd/mm hh:mm", Performance "BTG até dd/mm").
- Arquivo: frase de cada tela congelada → `title` no botão.
- Telas congeladas do Onshore (`br-views.js`): títulos longos com parênteses → `title`.

## Não mexer

- PARE / limite de perda (P&L), "só ordem limitada" (Long & Short), retorno da colagem da Watchlist, vereditos
  (Diário, Placar), avisos de erro e permissão negada.
- Manchetes (Notícias, Início): o texto é o conteúdo.

## Regra para tela nova

Explicação vai em `it("…")` ao lado do título (ou num `p.note`, que o `infoize` converte). Texto com dado ou
que pede ação leva `data-keep`. Não usar `title` + ⓘ novo: não abre no toque.
