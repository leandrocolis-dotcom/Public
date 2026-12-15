# Motor Intraday V1 — Abertura (M1), Tendência (M2) e Risco (M3)

Spec completa: `docs/MOTOR-INTRADAY-SPEC-V1.md` (14/12/2026, pedido do usuário). Objetivo do usuário: um screener que
acompanha os candles de 1 min de vários ativos e avisa cedo quando uma tendência de ALTA começa, para entrar no início.
Modo sombra: sem estudo que aprove; não gera ordem.

## Pré e pós-mercado (15/12/2026, pedido do usuário: "precisa funcionar no pós e pré tb")

Desvio registrado da spec V1 (que só cobria o pregão regular): o motor roda em TRÊS trechos do dia, cada um uma
instância própria, sem nada passar de um para outro.

| Trecho | Horário (NY)                           | Minuto 1    | Módulos      |
| ------ | -------------------------------------- | ----------- | ------------ |
| Pré    | 4:00–9:30 (330 min)                    | 4:00–4:01   | M2 + M3      |
| Pregão | 9:30–16:00 (13:00 no encurtado)        | 9:30–9:31   | M1 + M2 + M3 |
| Pós    | 16:00–20:00 (13:00–17:00 no encurtado) | 16:00–16:01 | M2 + M3      |

- Cada trecho tem fita, blocos de 5 min (alinhados ao início do trecho), ATR, pivôs e estados próprios; tudo encerra no
  fim do trecho. As regras e parâmetros são os MESMOS do pregão (nada foi reajustado).
- M1 (repique da abertura) só existe no pregão regular: depende da abertura oficial e do 1º candle das 9:30.
- Liquidez: no pré/pós falta minuto em ativo pouco negociado (14/12/2026: SNDU com 67% dos minutos no pré, SPY 95%,
  SOXL/TQQQ/NVDA 99–100%). Minuto faltante segue a regra da spec: janela incompleta, sem sinal (nunca fabricado). Ativo
  ilíquido avisa menos, não errado.
- Tela: a coluna mostra o trecho de agora com o selo "Pré ·" ou "Pós ·"; o balão diz que a leitura é só do trecho.
- Push: igual ao do pregão, com " · pré" / " · pós" no fim do título; janela da função das 4:00 até 16 min depois do
  fim do pós (`ixWindow` em `api/push-alerts.js`). Eventos do pré/pós vão ao registro com `seg`; `pendulo_ix_cov` (uma
  linha por dia) segue gravando só a cobertura do pregão regular.
- Dados: `api/intraday?win=ix` passou a vir com pré/pós (`includePrePost`) e a marca `s`; o motor separa os trechos
  pelo HORÁRIO de fechamento (`segmentsFor` em `assets/ix-feed.js`). A última barra do pós do Yahoo às vezes começa
  fora do minuto (19:59:58): vai para o minuto.
- Sem estudo: modo sombra, como o resto do motor. Estudos do repositório já mostraram que fora do pregão o movimento
  não anuncia o pregão e que o spread é maior (`docs/ESTUDO-SESSOES.md`, `docs/ESTUDO-IFR-SILENCIOSO.md`).

## Onde aparece

- **Tabela "IFR inteligente" (aba IFR)**: coluna **Motor intraday** (logo após "O que fazer"), com filtro ▾. Estados:
  ▲ Alta confirmada (⋯ = sob pressão), ↗ Alta emergente, ◆ Abertura A/B/D, – Sem tendência, ▼/↘ Baixa, ⚠ Deterioração,
  ⛔ Limite. Balão = 3 linhas (Abertura | Tendência | Risco). Calcula para os ativos da lista aberta (até 120).
  Quem tinha layout salvo vê a coluna nova no fim da tabela (o layout salvo não é apagado).
- **Push com o app fechado** (Edge Function `push`, a cada minuto no pré, no pregão e no pós): mesmo universo dos avisos do IFR
  (acompanhados + listas com 🔔, `rsiPushSyms`). Push só de ALTA: alerta de abertura A/B/D (A+B no mesmo minuto = 1
  push), EMERGENTE, CONFIRMADA e INVALIDADA da instância principal (E5), e deterioração da posição (só a 1ª de cada
  sequência). Baixa, sombras, SOB_PRESSAO, FALHOU, EXPIRADA e gradual ficam só na tela e no registro. O LIMITE do M3
  usa o `pstop` da Alocação e não gera push (o aviso "⛔ Limite de perda" da Alocação já cobre o mesmo fato).
  `prefs.ixPush === false` desliga só o push.
- **Registro** (Supabase, somente o service role grava; o dono lê os seus; `supabase/ix-log.sql`):
  `pendulo_ix_log` (um evento por linha, chave estável `ev_key`, nunca reescrito) e `pendulo_ix_cov` (cobertura por
  ativo/dia: minutos presentes, faltantes, janelas bloqueadas por regra).

## Arquivos

| Arquivo                                     | Papel                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `assets/ix-params.js`                       | Parâmetros [V1] e [HIPÓTESE] (congelados) e flags                                                 |
| `assets/ix-clock.js`                        | Relógio de NY, sessão (inclusive pregão encurtado), fita de 1 min, janelas, 5 min, ATR, cobertura |
| `assets/ix-struct.js`                       | Pivôs de 5 min (triplas completas) e escada                                                       |
| `assets/ix-cycle.js`                        | Ciclo de cada fechamento de 1 min (contexto único para os módulos)                                |
| `assets/ix-m1.js` / `ix-m2.js` / `ix-m3.js` | Módulos Abertura, Tendência (E5 + sombras E10, D20, E5-S45, E5-S15, E5-P3), Risco                 |
| `assets/ix-engine.js`                       | Precedência da seção 5; `feed`/`replay` (paridade streaming × replay)                             |
| `assets/ix-notify.js`                       | Push/consolidação/deduplicação (seção 6)                                                          |
| `assets/ix-feed.js`                         | Barras do Yahoo → candles fechados (t = fechamento, espera 20 s), posição/limite                  |
| `assets/ix-push.js`                         | Servidor: replay da sessão a cada minuto, só eventos frescos (3 min), registro                    |
| `assets/ix-summary.js` / `ix-view.js`       | Coluna da tabela (app aberto, motor incremental por ativo)                                        |

Dados: `api/intraday?symbols=…&win=ix` (1 min de hoje com pré e pós, marca `s`) e `ro` (abertura oficial) em `api/quotes`.
Mudou regra de aviso: `npm run build:push`; mudou `api/quotes.js`: `npm run build:feed` (os dois pacotes são baixados
do site; reimplantar a função só ao mudar `index.ts`).

## Testes

`tests/ix-clock.test.js`, `ix-m1.test.js`, `ix-m2.test.js`, `ix-m3.test.js`, `ix-engine.test.js` (testes de aceitação
da seção 10 da spec; T15, T17, T37, T48 e T49 no motor).

## Desvios e casos não especificados (decisão provisória, flag `caso_nao_especificado` no evento)

- Paralisação (halt): o Yahoo não informa; minuto ausente vira "desconhecido" (sem negócio × dado ausente).
- Abertura oficial no servidor: entra só a partir da barra mais nova; antes vale o proxy do 1º candle.
- Opening range sem duração (`orMin = null`): não calculado, evento único `nao_configurado`.
- Base do choque: GAP = (prev_close − open_ref)/prev_close; queda pós-abertura = (open_ref − mínima)/open_ref.
- Variante C sem regra detalhada: observação sem push; gradual sem push.
- M2: confirmação do lado oposto com tendência confirmada é ignorada e registrada; EXPIRADA no 1º fechamento após
  30 min se faltar o candle exato; pendência aberta no fechamento = descartada.
- M3: limite dispara uma vez por sessão; toque exato (p = limite) conta; mínima do OHLC sem cotação no limite só
  registra.
- Saída da simulação do M1: candle que abre além do stop/alvo sai na abertura.
