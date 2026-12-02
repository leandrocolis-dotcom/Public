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

## Fase 3 (entregue em 02/12/2026)

| Tela                   | Mudança                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| Placar                 | "até agora" sob cada % → ⏳ com `title`; "desde dd/mm" sob o status → `title` da etiqueta |
| Agenda                 | "aguardando" → ⏳ (o `title` explica)                                                     |
| Visão geral › regime   | "fora da conta" por linha e por grupo → ∅ com `title`                                     |
| Agenda › Balanços tech | "(data estimada)" → ≈                                                                     |
| Performance            | métrica "Fontes" removida (o cabeçalho já diz "BTG até dd/mm + app ⓘ")                    |
| Arquivo                | frase de cada tela congelada → `title` do botão                                           |
| Onshore (congelado)    | parênteses dos títulos do Fluxo → `title`                                                 |

Medição de Histórico com fotos do BTG (dados sintéticos dos testes, celular): só "N dias guardados desde dd/mm (N com
posições)" + "i" fica de texto; o balão abre no toque. Performance já era enxuta.

Watchlist: "sem leitura", "abre 10h05" e "faltam X h" viraram ⏳ (⏳ 10h05, ⏳ 1,5 h) com a explicação no balão.

Performance medida com a série do BTG dos testes (celular): 467 caracteres de texto, nenhum parágrafo longo; o ⓘ
abre no toque.

**Toque (02/12/2026):** ícones curtos com `title` levam a classe `.tt` (⏳ ∅ ≈) e abrem o balão no toque; em cabeçalho
de tabela com `title`, toque longo (~0,45 s) abre a explicação e o toque curto segue ordenando (`assets/info-tips.js`,
testado em celular emulado).

Mantido de propósito: "Atualizado dd/mm hh:mm" no cartão do BTG (é dado: a hora da foto; os testes exigem a hora
visível).

Medição final com carteira de exemplo (Placar, Agora, Início, Notícias, Agenda, Fluxo): o que sobrou de texto fixo foi
enxugado — fontes do pêndulo ("25 de 25 razões ao vivo ⓘ"), "Próxima hora (Nasdaq) ⏳" fora do horário, "fluxo
inferido…" no Fluxo e o "por quê" da lista ⛔ O que NÃO fazer (rótulo e placar ficam). O que resta é conteúdo
(manchetes, leituras do radar, alertas).

Fora do alcance desta sessão: a Carteira real em produção pede o login do usuário; as telas foram medidas com carteira
e fotos do BTG de exemplo.

## Não mexer

- PARE / limite de perda (P&L), "só ordem limitada" (Long & Short), retorno da colagem da Watchlist, vereditos
  (Diário, Placar), avisos de erro e permissão negada.
- Manchetes (Notícias, Início): o texto é o conteúdo.

## Regra para tela nova

Explicação vai em `it("…")` ao lado do título (ou num `p.note`, que o `infoize` converte). Texto com dado ou
que pede ação leva `data-keep`. Ícone curto com explicação: `<span class="tt" title="…">⏳</span>` (abre no toque).
