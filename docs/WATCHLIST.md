# Watchlist

Mercados › Offshore › **Watchlist** e Mercados › Onshore › **Watchlist** (6ª tela dos dois lados, as mesmas
listas). Listas em abas como no Investing.com, com a decisão do app e a velocidade do fluxo de cada ativo.

## Como usar

1. **＋ Nova lista** cria uma aba (Renomear / Excluir lista no topo do cartão). Sempre existe ao menos uma.
2. **Colar ativos**: cole os tickers soltos (`AAPL, MSFT NVDA; PETR4`) ou a tabela da watchlist do Investing
   copiada (Name, Symbol, Last, High, Low, Chg., Chg. %, Vol., Time). Também aceita uma tabela própria com
   Ticker / Nome / Nota, ou "TICKER nota" por linha. **Ler colagem** mostra a prévia; depois
   **Adicionar** (junta) ou **Substituir a lista**.
3. Toque numa linha para abrir a análise completa; ✕ tira o ativo da lista. Cabeçalhos ordenam; a caixa
   "Filtrar…" filtra.

Conversões: códigos de índice do Investing viram os do Yahoo (VIX → ^VIX, SPX → ^GSPC, NDX → ^NDX, DJI → ^DJI,
RUT → ^RUT); ações da B3 sem sufixo ganham `.SA` (PETR4 → PETR4.SA); classe de ação BRK.B → BRK-B. Sem limite de ativos
por lista (até 8 listas).

## Colunas

| Coluna                                    | Fonte                                                                                                                                                                                                                                        |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preço, Dia %                              | cotação ao vivo (`quoteOf`; fora do canal, `api/quotes?only=1&extra=` a cada 1 min); dia = p / pc                                                                                                                                            |
| Quadrante, Velocidade, Força, Momento     | mesma conta da Rotação relativa (Fluxo), cada ativo contra o seu benchmark                                                                                                                                                                   |
| Decisão do trader, Nota, Confiança, Setor | `api/analyze` (como a aba Análise; dados até 10 min)                                                                                                                                                                                         |
| Contra                                    | benchmark: S&P 500 (SPY) ou Ibovespa (ações da B3)                                                                                                                                                                                           |
| Sessão atual (Pré, Pregão ou Pós)         | só a coluna da sessão que está acontecendo agora em NY (`currentSession`: pré 4h–9h30, pregão até 16h/13h, pós até 20h; fora do horário, fim de semana e feriado = último pós, sem ●); velocidade em barras de 5 min (`latestSessionSpeeds`) |

Velocidade (ver `docs/VELOCIDADE-FLUXO.md`): janelas **Hoje** e **5 dias** pelas barras intraday
(`api/intraday`, pré/pós seguem o switch On/Off); **8 sem** e **3 meses** pelo diário (`dailyTail`: MM10/MM50 da
razão ativo/benchmark, igual ao Fluxo). O "ritmo típico" é o dos ativos da própria lista. B3 no diário usa o
BOVA11 como Ibovespa (o índice não tem histórico na `api/analyze`).

Código: `assets/watchlist.js` (puro: parser, listas, `dailyTail`, testes em `tests/watchlist.test.js`) e
`assets/watch-view.js` (tela e cargas). São as MESMAS listas da aba Sinais de hoje (`prefs.watchlists` = `[{ id, name, syms, meta? }]`; `meta` guarda nome e nota colados), salvas no navegador e na nuvem (`pendulo_watchlists`, que o treino diário do Simulador também lê). A aba ativa fica em `prefs.watchActive`. Material educacional; não é recomendação de investimento.

## Abertura do pregão (06/11/2026)

No modo On market a janela "Hoje" só usa barras do pregão em pontos de 30 min: entre 9h30 e ~10h de NY havia 1 ponto e a Watchlist e o Fluxo ficavam sem quadrante, velocidade, força e momento. Agora, com menos de 4 pontos no dia, a janela completa com o fim do pregão anterior ("ontem 15:30…") (`MIN_PTS` em `assets/rot-intraday.js`).

## Filtros por coluna (11/11/2026)

Chips acima da tabela: **Quadrante** (Liderando, Ganhando força, Perdendo força, Atrasado), **Velocidade** (muito rápido, rápido, normal, lento) e **Momento** (Acelerando = momento > 0, Freando = momento < 0). Dentro de um grupo vale qualquer um dos marcados (OU); entre grupos, todos (E). Ativo sem o dado da coluna filtrada fica de fora. Estado em `prefs.watchFilter` (`normFilter`, `toggleFilter`, `passFilter` em `assets/watchlist.js`, puros). O clique no cabeçalho continua ordenando.

## Escada de alta (estrelas) e colunas (07/12/2026)

- **O que mede** (1 min desde 07/12/2026, day trade): variação do preço em 1 min, 5 min, 15 min, 30 min, 1 h e 2 h (preço mais novo ÷ preço N minutos de negócio antes; barras de 1 min do lote `api/intraday?symbols=…&win=m1` (últimas 180, com pré/pós; sem barra de 1 min, as de 5 min) + cotação ao vivo, a mais nova). `assets/streak.js` (puro, `tests/streak.test.js`).
- **Estrelas** = em quantas das 6 janelas o ativo sobe (todas = 6★). **Resiliência** = a menor variação entre as janelas (positiva = sobe em todas; quanto maior, mais firme).
- **Ranking automático**: estrelas, depois resiliência (`streakRank`). O clique no cabeçalho ordena por qualquer coluna; o 3º clique volta ao ranking.
- **Filtros**: "Estrelas mínimas" (≥1★ a ≥5★) e "Subindo em" (janelas marcadas precisam estar positivas, todas ao mesmo tempo), somados aos filtros de quadrante/velocidade/momento; `prefs.watchStreak` (`normStreakFilter`, `passStreak`).
- **Colunas**: botão "Colunas" mostra/esconde e muda a ordem (◀ ▶) de cada coluna; "Voltar ao padrão". `prefs.watchCols = { order, hide }` (`colLayout`, `moveCol`); coluna nova entra ao lado da vizinha padrão. Ativo e ✕ ficam fixos.
- **Tempo de negócio**: as janelas contam só pré, pregão e pós (4:00–20:00 de NY); vão sem barras > 30 min (noite, fim de semana) vale 1 barra. No começo do pré, "2 h" pega o fim do pós anterior: mede a tendência que atravessa o vão, não o salto de abertura isolado.

### Backtest da escada (07/12/2026, `docs/ESTUDO-ESCADA.md`, `scripts/streak-study.mjs`)

61 ativos líquidos dos EUA, 60 pregões de barras de 5 min com pré e pós, retorno seguinte em excesso sobre a média do universo, treino 2/3 × teste 1/3, t por pregão.

- **Estrelas sozinhas não preveem alta** de 30 min a 2 h: a escada é levemente invertida (0★ → +3,5 pb em 1 h; 5★ → −2,9 pb, t −2,5). Movimento curto intraday tende a devolver um pouco. Nada passa do custo (5 pb no pregão, 20 pb no pré/pós).
- Variações reprovadas: estrelas contra o SPY, degraus sem sobreposição, alta acima de 0,5σ, eficiência da trajetória e volume ≥ 2x. Com volume ficou pior (sinal de exaustão).
- **Pré/pós**: comprar 5★ perde nas duas metades (−8 pb no pré, −8 a −19 pb no pós em 1 h). Não perseguir alta no pré/pós.
- **Veto consistente**: tendência diária de queda (abaixo da MM50 e pior que o SPY em 20 pregões) + 5★ intraday = repique que falha (treino t −4,1 e teste t −1,4 em 1 h).
- **Candidato, não provado**: tendência diária de alta + 5★ no pregão regular (teste +15 pb em 1 h, +57 pb até o fechamento, t 1,2–1,5). Precisa de mais pregões: o Yahoo dá só 60 dias de barras de 5 min.

## Motor Surf (07/12/2026, plano v2, `docs/SURF-PREREG.md`)

- Coluna "Surf" primeiro e lista ordenada por ela: PRONTO / ARMANDO / EVITAR / neutro / aguardando, pelo único sinal
  provado (tendência das últimas 3 h: |t| ≥ 2 e VR(6) ≥ 1,1), das 12:30 às 15:00 de NY, giro ≥ US$ 20 mi.
- Contexto diário (MM50 + força vs SPY em 20 pregões) e stop de referência (0,5 × movimento diário médio) em sombra.
- Demais colunas ocultas por padrão (não excluídas): voltam pelo ⚙ Colunas (`prefs.watchCols.v = 2`).
- `assets/surf-motor.js` (puro, `tests/surf-motor.test.js`). Não gera ordem nem aviso.

## IFR 14 (10/12/2026)

- Coluna "IFR 14", visível por padrão e ordenável (pelo diário).
- Número grande: IFR 14 diário (Wilder) com o preço ao vivo no lugar do fechamento de hoje (`rsiDaily`).
- Embaixo, "5m": IFR 14 das barras de 5 min fechadas do pregão de hoje (`watchRsi`, lote `win=trend`, sem pedido extra).
- ≥ 70 sobrecompra (vermelho), ≤ 30 sobrevenda (verde). `assets/watch-rsi.js` (puro, `tests/watch-rsi.test.js`).
- Conferido: SPY 38 na tela = 38,1 recalculado pela base `data/hist`. Só leitura: não gera ordem nem aviso.

## IFR 4 camadas + entrada ✅ (10/12/2026)

- Coluna "IFR 4 camadas": 1m (IFR 9), 5m, 15m e 60m (IFR 14), as mesmas camadas do gráfico/IFR inteligente, só barras fechadas do regular.
- Filtro "IFR": uma faixa por camada (< 30 sobrevenda, 30–50, 50–70, > 70 sobrecompra, ≥ 50, < 50); as escolhidas valem juntas; camada sem valor não passa.
- ✅ = bom ponto de entrada de compra: `rsiFilter` do IFR inteligente "favorável" (regime/momento a favor, sem exaustão, divergência ou failure swing contra) e 5m < 70. Filtro "Só entrada ✅". Ordena com ✅ primeiro.
- `assets/watch-rsi4.js` (puro, `tests/watch-rsi4.test.js`). Modo sombra: a regra não tem validação estatística aprovada; não gera ordem nem aviso.

## Tela leve, menu de colunas agrupado e arrasto (10/12/2026, pedido do usuário)

Substitui as seções "Colunas", "IFR 14" e "IFR 4 camadas" acima (ficam como histórico).

- **IFR 4 camadas saiu** (coluna e filtros por faixa/“Só entrada ✅”). `assets/watch-rsi4.js` fica só porque o `trackRsi` usa `rsiEntry` no aviso `entry` das listas.
- **IFR 14 = motor do IFR inteligente**: a coluna "IFR 14" mostra o IFR 14 de 5 min de `rsiFramesOf(...).m5` (barras `win=rsi`, só fechadas do pregão regular; `*` = barra aberta), o MESMO número da Alocação › IFR inteligente e do gráfico do ativo. Antes, o número grande era o IFR **diário** (conta própria), daí a diferença. O diário virou a coluna opcional "IFR diário" (`rsid`). Conferido no navegador em 10/12/2026: 6 de 6 ativos iguais a 1 casa.
- **⚙ Colunas** = menu suspenso com um grupo por linha (Principal, Subindo 1 min…5 h, IFR 14, Tendência do dia, Análise), opções lado a lado para ticar; tocar no nome do grupo liga/desliga o grupo inteiro; "Voltar ao padrão". **Filtros** foi para um menu suspenso igual (estrelas, subindo em, aceleração, correlação, agulhas, laterais).
- **Arrastar o título** da coluna muda a ordem (mouse: clicar e arrastar; dedo: segurar ~0,35 s). No computador a tabela rola de lado com o ativo fixo (`nostk`); no celular estreito segue virando blocos.
- **Coluna escondida não busca dados** (`colNeeds`): padrão = Surf, Preço, Dia %, IFR 14 → só `win=trend`, `win=rsi`, cotação e análise. Saíram da carga padrão `win=m1`, `win=short` (rotação calculada e descartada desde que as colunas de quadrante saíram; o seletor Hoje/5 dias/8 sem/3 meses também saiu) e `win=hour`. Lista de 60 ativos (10/12, pós-mercado): tempo de CPU travada 3,6 s → 1,1 s em 25 s; pedidos à API 28 → 24.
- `assets/watch-cols.js` (puro: `COL_GROUPS`, `colsLayout`, `setCols`, `dropCol`, `colNeeds`; `tests/watch-cols.test.js`). `prefs.watchCols.v = 3`; preferência antiga mantém a ordem e volta a visibilidade ao padrão leve.
