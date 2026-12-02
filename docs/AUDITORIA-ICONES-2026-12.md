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

## Backlog (Fase 2: prioridade A, seguro)

- **Cabeçalhos de tabela crípticos ou longos** → rótulo curto + `title`: Scanner (Dia σ, σ diário, Amplitude σ,
  vs MM20 σ, Vol./média), Watchlist (tirar o `span.dim` "(60 min)", "(1–2 h)", "9h30–10h": já está no title),
  Agenda › Balanços tech (Consenso LPA, vs. ano ant., Corrida pré), Placar (Em N pregões, Gatilho (no
  fechamento…), Prévia (60 pregões…), Coef. (bps por 1σ)), Risco (Correl. c/ carteira, Parte do risco).
- **Fluxo**: dicas entre parênteses nos títulos dos blocos ("(intensidade, não só direção)", "(toque para
  focar)", "(ETFs e ações dos EUA)") → `title` no resumo; Liderança "Atualizado às HH:MM · com pré e pós…" →
  🕒 HH:MM + resto no balão (erro "Sem varredura" fica).
- **Watchlist**: dicas de colagem "(tickers ou a tabela…)" e "Códigos dos EUA como no Yahoo…" → "i"
  (o retorno da colagem — convertidos/ignorados — fica).
- **Placar › Pilares**: 3 parágrafos de metodologia sem classe (`pillar-view.js:51, 91, 128`) → `class="note"`
  (mantendo "N notas" visível).
- **Gatilhos › Agora**: lista `ul.small` de "por quê" de cada proteção → "i" no título 🛡 (rótulo e chip do
  placar ficam).
- **Início**: linha de método da sessão ("1H · preço agora × 1 h atrás…") → 🕒 HH:MM + balão; "11 de 15 razões
  ao vivo" → ícone com o title que já existe.
- **Carteira › Posições**: legenda "Quantidades da foto do BTG × preço ao vivo…" → juntar ao "?" `pfHelp` que
  já existe; "Valores brutos da foto do BTG…" → "i" na barra 🇧🇷.
- **Risco**: sub-linhas explicativas dos cartões ("1,00 = anda igual ao índice", "média dos 5% piores dias",
  "descontada a correlação") → "i" no rótulo; "Últimos N pregões…" → "i" no título (cobertura < 100% vira chip).
- **Rebalancear**: "Informe o valor total…" e "Vazio = valor atual…" → "i".
- **Histórico**: "N dias guardados desde… · uma foto por dia…" e "Valores da foto do BTG daquele dia…" → manter
  "N dias desde X" + "i".
- **Renda fixa BR**: introduções do Comparador e do Preço → taxa → "i" no título; "do CDI num CDB" repetido por
  linha → no cabeçalho.
- **Busca / página do ativo**: "Material educacional; não é recomendação" (57 caracteres, repetido nos painéis)
  → um "i" central.
- **Ganho de alcance** (uma mudança cobre ~10 itens da Carteira): incluir `p.pf-note` e `p.pd-sub` no seletor
  do `infoize`, depois de pôr `data-keep` nos estados vazios que ensinam o primeiro passo (`pf-history.js:180`,
  `risk-view.js:38-41`, `pnl-view.js:166`, `journal-view.js:210`).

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
