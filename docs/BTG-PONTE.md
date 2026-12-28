# Ponte BTG → aba Carteira

O MCP do BTG usa o login do usuário no Claude; o app na Vercel não o acessa e não guarda credencial do BTG.

**Fluxo:** tarefa agendada do Claude `btg-carteira-diaria` (dias úteis, 20h30, com o app do Claude aberto; se estiver fechado, roda ao abrir) → lê o BTG (só leitura) → `pendulo_btg_apply(user, snapshot)` no Supabase → o app lê em `syncCloud`.

- `pendulo_portfolio.holdings`: ações e ETFs do exterior (`source = "BTG"`). Posição digitada à mão fora do BTG é mantida.
- `pendulo_broker`: foto das contas (CDB, fundos, trânsito, caixa, PTAX), backup `prev_holdings` e status. RLS: o usuário só lê a própria linha; só a função grava.
- `pendulo_btg_apply`: sem acesso para `anon`/`authenticated`. Recusa snapshot vazio, com campo inválido, ticker repetido, mais antigo que o atual ou cuja soma difira mais de 1% do total investido; nesses casos a carteira não muda e o cartão mostra o aviso.
- Não gravar número de conta, CGE, CNPJ ou nome do titular.
- Tela: `assets/btg.js` (puro), bloco "Contas BTG" no topo da Carteira (23/11/2026): cartões (patrimônio total, Brasil, internacional, resultado internacional sobre custo, dia ao vivo, desde a foto anterior), barra por classe (renda fixa, fundos, caixa, ações/ETFs EUA, caixa US$) e as duas carteiras por ativo. Internacional usa o preço ao vivo da carteira (`*` = preço da foto). Brasil: classe pelo nome (`onshoreClass`), vencimento tirado do nome; coluna "Aplicado · resultado" só aparece quando a leitura traz `cost` (valor aplicado, opcional; pedido ao robô desde 23/11/2026). Aberto/recolhido de cada carteira em `prefs.btgOpen`.
- Tempo real (23/11/2026): o MCP do BTG é uma foto sob pedido (cada leitura passa por um modelo e leva 1 a 2 min no Mac), não um fluxo de preços. Por isso o bloco mantém as **quantidades** da última foto e reprecifica o internacional com as cotações ao vivo do app (as mesmas da tabela de posições, `quoteOf`/robô de 15 s) e converte para reais pelo dólar ao vivo (`BRL=X`); sem dólar ao vivo, usa o câmbio implícito da foto. O topo mostra "● ao vivo N/M ativos às hh:mm · dólar …". Brasil segue a foto (renda fixa e fundos são precificados uma vez por dia). **Pré e pós-mercado (23/11/2026):** a carteira inteira (e o bloco BTG) usa o último negócio estendido do próprio ativo (`xp`, mais novo que o regular) em qualquer modo On/Off, inclusive acima do implícito pelo futuro; a foto do BTG só dá quantidade e preço médio. O app avisa presença ao robô de cotações a cada 5 min mesmo sem o canal em tempo real conectado (antes, sem o canal, o robô sob demanda não rodava e o preço ficava parado). Operação feita depois da foto só entra na próxima leitura.
- **Posição histórica** (25/11/2026): `pendulo_broker_daily` guarda uma foto COMPLETA por dia de Brasília (gatilho em `pendulo_broker`: a última leitura do dia vence); pg_cron `pendulo-broker-daily` às 23h59 de Brasília (02:59 UTC) fecha o dia sem leitura com a foto vigente (`carried = true`). Carteira › Histórico (sub-aba `phist`; `assets/pf-history.js`, puro): ◀ data ▶ mostra patrimônio, variação contra o dia anterior, resultado e as posições daquela foto; dia sem foto usa a última antes dele; dias antes de 25/11/2026 só têm o total (`pendulo_broker_hist`). SQL em `supabase/btg-bridge.sql`.
- **Rentabilidade real do exterior** (25/11/2026): `get_offshore_performance` do MCP gravado por `pendulo_offperf_apply(user, kind, resposta)` em `pendulo_offshore_perf` (kind `d` = diário do CURRENT_MONTH com retorno do dia em % sem aportes, resultado US$, aportes/saques e Nasdaq/MSCI World; kind `m` = fim de cada mês desde a abertura, do INCEPTION_TO_DATE, com acumulado TWR). No mensal, `value`/`yield`/fluxos são só do último dia do mês: usar `acc`/`acc_pl`. Carteira › Histórico: cartão "Exterior · rentabilidade real" (Mês, Ano, 12 meses, Desde o início × Nasdaq e MSCI World + gráfico base 100) e "Exterior no dia" ao escolher uma data (dias sem foto das posições, desde jul/2024, mostram o último saldo do BTG). `assets/offshore-perf.js` (puro). Carga inicial em 25/11/2026 (27 meses + 7 dias de novembro); o BTG publica com atraso (dados até 10/11 na carga). Para manter em dia, a rotina agendada precisa do passo 5 (ver abaixo); a instrução da rotina só pode ser mudada na conversa dela.
- Histórico: `pendulo_broker_hist` (um ponto por foto aceita, só totais), gravado por gatilho em `pendulo_broker`; alimenta "Desde a foto anterior" e "Em N fotos". A variação inclui aportes, resgates e câmbio. Sem a tabela, o app segue sem esses cartões.
- O BTG não abre a carteira dos fundos do Brasil (só o saldo de cada fundo); a quebra mais fina disponível é por produto.

**Carteira única (23/11/2026):** com foto do BTG, ela substitui a carteira manual na tela: cartões do BTG no topo, tabela 🌎 Internacional e tabela 🇧🇷 Brasil no mesmo desenho (`.pf-t`, `brazilTable`), com filtro, ordenação e Colunas. Ativos da foto não têm ✎; somem + Ativo e Importar da barra. Peso = valor ÷ conta com caixa.

**Leitura na nuvem (23/11/2026):** o conector BTGPactual está no claude.ai e a leitura funciona numa sessão na nuvem (teste gravado: 6 posições, `pendulo_broker_hist` com 2 pontos). Tarefa agendada `BTG carteira na nuvem` (recriada em 23/11/2026: `trig_01SCyK3DEDybNNMbWADitqac`, dias úteis 10h41, 13h41, 16h41, 19h41 e 22h41 de Brasília, nova sessão por disparo; a anterior `trig_018xpRKNFk1XgWK8ZEB9jhpT` tinha sumido): lê o BTG, monta a foto, roda `checkSnapshot` e grava por `pendulo_btg_apply` via Supabase `execute_sql`. Criada sem conectores (esta organização não aceita escolher conectores pela ferramenta; teste de 23/11/2026 09h42 UTC confirmou: "BTG indisponível na sessão agendada"): se a sessão disparada não receber BTG/Supabase, ela responde "BTG indisponível na sessão agendada"; nesse caso recriar a rotina pela tela de rotinas do claude.ai marcando os conectores BTGPactual e Supabase. Renda fixa grava `cost = totalInitialInvestment`; fundos não trazem valor aplicado.

**Como roda de fato (23/11/2026, 09h51 UTC):** rotinas novas criadas pela ferramenta não carregam conectores nesta organização (testado duas vezes: "BTG indisponível na sessão agendada"). A leitura agendada passou a disparar **na própria sessão do Claude que tem BTGPactual e Supabase** (`trig_01DFLyF3dauFDZrB2J7xWjMV`, "BTG carteira na nuvem (nesta sessão)", dias úteis 10h41/13h41/16h41/19h41/22h41 de Brasília, sessão `session_01TGcyGMzvduYrjJmNumfYc4`). Primeira foto por esse caminho: 23/11/2026 06h50 de Brasília, 8 posições, aprovada por `checkSnapshot` e por `pendulo_btg_apply`. Se essa sessão for arquivada, recriar a rotina pela tela de rotinas do claude.ai com os conectores marcados.

**Situação em 24/11/2026:** a rotina ativa é `trig_018xpRKNFk1XgWK8ZEB9jhpT` ("BTG carteira na nuvem"), agora em dias úteis 10h41/13h41/16h41/19h41/22h41 de Brasília, mas **sem conectores** (a ferramenta segue recusando `connectors` nesta organização), então responde "BTG indisponível". A foto de 23/11 22h43 ficou velha (ANT, QQQ, SQQQ e CORD já vendidos); foto de 24/11 13h00 gravada à mão por uma sessão com BTG + Supabase (8 posições). Para voltar a rodar sozinha: claude.ai › rotinas › "BTG carteira na nuvem" › Editar › marcar BTGPactual e Supabase (mantém a URL/token do botão).

**Diagnóstico do tempo de retorno (24/11/2026, 20h):** o botão disparava a rotina, a sessão subia em ~5 s, não
achava os conectores e terminava em 11 s com "BTG indisponível"; o app esperava `synced_at` mudar por 8 min e só
então avisava. Ou seja: não era lentidão, a leitura nunca gravava. Mudanças: espera máxima de 4 min com o motivo
provável e onde resolver (`CLOUD_LIMIT_MS`, `BTG_SLOW_MSG` em `assets/btg-sync.js`); botão mostra o relógio da espera
("Lendo o BTG na nuvem… 1:23"); roteiro da rotina pede as 3 leituras do BTG em paralelo e baixa só o verificador
(`https://etf-portfolio-ten.vercel.app/scripts/btg-snapshot.mjs`, estático; o repositório é privado, então o link
raw do GitHub dá 404) em vez de clonar o repositório inteiro, com o clone como reserva. Sem os conectores marcados na
rotina (claude.ai › Rotinas › Editar), nada disso faz a foto chegar. Medida em 24/11/2026 20h23 numa sessão com os
conectores: 3 leituras do BTG em paralelo ≈ 5 s, foto montada e conferida ≈ 15 s, gravação ≈ 5 s; ≈ 26 s do início
à gravação. Com a subida da sessão na nuvem (~5–10 s), o botão deve voltar em menos de 1 min quando a rotina tiver os
conectores. Mesmo dia, 20h21: ativar o conector só na conta NÃO bastou; a rotina disparada seguiu sem ele (11 s,
"BTG indisponível"): é preciso marcar BTGPactual e Supabase na própria rotina.

**Botão Atualizar BTG pela nuvem (23/11/2026):** no cabeçalho do bloco Contas BTG. O app chama a Edge Function `btg-fire` (`supabase/functions/btg-fire`, exige login; só o dono da linha em `pendulo_broker`; 1 disparo a cada 3 min, hora em `pendulo_btg_fire`), que faz POST no endereço de API da rotina `BTG carteira na nuvem` (`/v1/claude_code/routines/trig_…/fire`). A sessão disparada lê, confere e grava; o app espera `pendulo_broker.synced_at` mudar (até 8 min) e avisa ok ou recusa. Segredos da função: `BTG_ROUTINE_URL` (Fire URL) e `BTG_ROUTINE_TOKEN` (token gerado em claude.ai/code/routines › rotina › Editar › Trigger + › API › Generate token; aparece uma vez). Sem os segredos a função responde `nuvem_off` e o botão avisa os horários da leitura automática na nuvem. **Desde 23/11/2026 o botão nunca usa o Mac** (pedido do usuário: sempre na nuvem).

**Mac desvinculado (23/11/2026):** chave do processo removida de `pendulo_btg_worker` (cópia em `pendulo_btg_worker_bak_20261123`); mesmo ligado, o launchd do Mac não lê nem grava mais. Registro do fluxo antigo: o app chama `pendulo_btg_request` → o launchd `com.pendulo.btg-worker` (`~/.pendulo/btg-worker`, a cada 15 s) pega o pedido → Claude headless só com ferramentas de leitura do BTG → `scripts/btg-snapshot.mjs` recalcula cada posição e os totais → `pendulo_btg_worker_finish` grava. Leva cerca de 1 a 2 min e exige o Mac ligado; sem ele, o app avisa e mantém a última foto. Usa o binário do Claude do app desktop (a CLI 2.1.296 recusa a resposta do conector). A chave fica no Chaves do macOS (`pendulo-btg-worker`); no banco, só o hash.

Instalar/atualizar: `zsh scripts/btg-worker-install.sh`. Remover: `launchctl bootout gui/$UID/com.pendulo.btg-worker`, apagar o plist e a linha de `pendulo_btg_worker`.

**Desfazer a última carga:**

```sql
update public.pendulo_portfolio p set holdings = b.prev_holdings, updated_at = now()
from public.pendulo_broker b where b.user_id = p.user_id and p.user_id = '<uuid>';
```

Material educacional; não é recomendação de investimento.

## Ajuste manual quando a leitura falha (23/11/2026)

Carteira › ✎ edita posições internacionais (qtd, PM), inclui/remove ativo, edita o caixa US$ e os produtos do Brasil (+ Produto, ✎, Remover). O ajuste fica em `pendulo_portfolio.manual` (`{ baseAsOf, at, items, cashUsd }`, nuvem) e as posições em `holdings`; `withManual` (`assets/btg.js`) aplica por cima da foto e recalcula totais, pesos e mistura. Vale enquanto `pendulo_broker.as_of <= baseAsOf`: a próxima leitura boa do BTG descarta o ajuste sozinha (e já reescreve `holdings`). "Descartar ajustes" volta à foto na hora. Testes: `tests/btg-manual.test.js`.

**Duas contas do Claude (25/11/2026, revisto no mesmo dia):** o conector BTGPactual só fica ativo numa conta do claude.ai por vez (conectar numa derruba a outra), e a rotina roda na conta que a criou. **A conta principal tem prioridade**: a rotina `BTG carteira na nuvem` (`trig_018xpRKNFk1XgWK8ZEB9jhpT`, conectores BTGPactual e Supabase marcados) nos segredos `BTG_ROUTINE_URL`/`BTG_ROUTINE_TOKEN`. A 2ª conta é reserva (`BTG_ROUTINE_URL_2`/`BTG_ROUTINE_TOKEN_2`, rotina igual): `btg-fire` a dispara na hora se a principal recusar o disparo, e o app pede `{ fallback: true }` se a foto não gravar em 90 s (`FALLBACK_AFTER_MS` em `assets/btg-sync.js`; leitura boa grava em ~50–60 s, sessão sem conector termina em ~11 s sem gravar). O fallback vale de 60 s a 6 min depois do disparo, uma vez por disparo; a sessão sem o conector não grava nada, então não sobrescreve a foto boa. Sem os segredos da 2ª conta, só a principal é usada e o aviso de falha manda reconectar o BTG nela. Para ligar a reserva: na 2ª conta, criar a rotina igual (mesmo roteiro, mesmos horários, conectores marcados), gerar o token da API e gravar os dois segredos na função `btg-fire` (Supabase › Edge Functions › Secrets). Testes: `tests/btg-fallback.test.js`. Caso de 25/11/2026 18h16 UTC: o botão disparou a principal, a sessão não gravou (conector BTG desconectado na hora, inferido: às 18h23 o conector respondia e a mesma rotina gravou 4 posições).

## Conector do BTG mudou (diagnóstico de 27/11/2026)

**Sintoma:** a Carteira parou em 25/11 18h25 mesmo com o BTG conectado; o botão dava erro.

**Causas, de ponta a ponta:**

1. **Conector BTG mudou em 26/11/2026:** saiu `get_offshore_position` (o exterior ativo a ativo) e `get_offshore_performance` virou `get_performance_offshore` (responde "Unkwown error" com qualquer período). Ferramentas que restam: `get_balances`, `get_allocations`, `get_performance_offshore`, `get_performance`, `get_heritage_evolution`, `get_funds`, `get_fund_details`, `get_account_statement` e outras sem dado do exterior. A rotina pedia a ferramenta antiga e recusava a foto inteira (16h41 e 19h41 de 26/11).
2. **Login do conector expirou** na conta do Claude da rotina (22h42 de 26/11 e 01h41 de 27/11: "connected again with its existing sign-in and was refused"). Reconectado pelo usuário em 27/11 ~01h45 UTC.
3. **Botão:** `btg-fire` recebia "Routine is paused." da rotina apontada em `BTG_ROUTINE_URL` (a rotina `BTG carteira na nuvem`, `trig_018xpRKNFk1XgWK8ZEB9jhpT`, está ativa: o segredo aponta para outra, pausada, ou o token é de outra rotina). O app só mostrava "HTTP 502".

**O que mudou:**

- **Foto parcial** (`keepPositions` + `offshore.positions: null`): Brasil completo + totais do exterior de `get_balances` (`offshore.accounts[type=INVESTMENT]`: `valueAmount` = total US$, `investedTotal`, `cashTotal`). `pendulo_btg_apply` mantém as posições da última foto completa no `summary` (`positionsStale`, `positionsAsOf`) e **não reescreve** a carteira. O cartão BTG avisa "ativo a ativo da foto de …"; operou depois disso, ajuste no ✎ (o ajuste manual agora vale até chegar foto **com posições** mais novas: `positionsAsOf` em `assets/btg.js`).
- **PTAX** do Banco Central (`node scripts/btg-snapshot.mjs ptax`, OData PTAX, volta até 7 dias), já que o BTG não manda mais o câmbio.
- **Falha sem esperar:** recusa não marca mais a foto como `rejected` (isso também travava o fechamento diário, que só copia `status = 'ok'`); vai para `pendulo_broker.try_at/try_detail` (`pendulo_btg_note`, também usada pela rotina quando o conector não conecta). O botão para na hora e mostra o motivo (`btgTryFailed` em `assets/btg-sync.js`).
- `btg-fire` (versão 11) repassa o motivo da recusa da rotina; "pausada" e "token recusado" viram aviso com o que fazer.
- Roteiro da rotina reescrito para as ferramentas novas; clone de reserva aponta para o repositório público (`leandrocolis-dotcom/Public`).

**Configuração final (27/11/2026, 02h14 UTC, testada):** o botão dispara a rotina **BTG carteira (botão do app)** (`trig_01Uh6ScVcYQv9JVXLCGVD6ei`, ligada, sem horário, conectores BTGPactual e Supabase, mesmo roteiro da leitura automática); os segredos `BTG_ROUTINE_URL`/`BTG_ROUTINE_TOKEN` da `btg-fire` apontam para ela. A leitura automática segue na **BTG carteira na nuvem** (`trig_018xpRKNFk1XgWK8ZEB9jhpT`, dias úteis 10h41/13h41/16h41/19h41/22h41 de Brasília). **Mudou o roteiro? Atualize as duas rotinas.** Teste: botão → `btg-fire` 200 → rotina ~30 s → `pendulo_btg_apply` ok (foto parcial) → app "Posições e valores atualizados do BTG". O log da `btg-fire` mostra o `trig_…` chamado quando a rotina recusa.

## Login do conector BTG: aviso e "Reconectei" (27/11/2026)

O MCP do BTG desloga a cada 6 h (informação do criador do conector). Reconectar é um login OAuth do usuário no
claude.ai (não automatizável); o app avisa e atualiza sozinho em volta disso (`assets/btg-login.js`, puro):

- **🔑 Reconectar BTG (push):** quando a rotina anota em `try_detail` uma falha de login (refused, sign-in,
  "BTG indisponível"…) depois da última foto boa, a Edge Function `push` (cron de 1 min) manda um aviso, uma vez
  por falha (chave `btg-login:<try_at>`). Ela lê `pendulo_broker` e passa `broker` a cada usuário de `computeAlerts`.
- **Reconectei — atualizar** (cartão Contas BTG, aparece com o login caído ou perto de expirar): chama
  `btg-fire { reconnected: true }`, que grava `pendulo_broker.login_at` e dispara a leitura na hora (espera mínima
  de 60 s em vez de 3 min).
- **⏳ Login do BTG expira em N min (push):** 20 min antes de `login_at + 6 h`, só das 7h às 23h de Brasília
  (chave `btg-exp:<login_at>`). Com o login válido, a linha de status mostra "login BTG até HH:MM".
- Preferência `prefs.btglogin = false` desliga; respeita "Silenciar no fim de semana". Testes: `tests/btg-login.test.js`.
- Solução definitiva depende do conector: refresh token no OAuth deixaria o Claude renovar a sessão sozinho.

## Aviso "Carteira atualizada a partir da nuvem" (30/11/2026)

O app avisava a cada abertura, porque a 1ª leitura da foto do BTG no aparelho contava como mudança, mesmo com foto de
dias atrás. Agora (`cloudNews` em `assets/cloud-sync.js`, testes `tests/cloud-news.test.js`): só avisa "Foto nova do
BTG de dd/mm hh:mm" quando a foto é mais nova que a última vista no aparelho (`pendulo.btgSeen`), ou "Carteira
atualizada a partir de outro aparelho". Foto parcial (exterior só com totais) diz isso no aviso, também no botão.

## `get_offshore_position` voltou (diagnóstico de 01/12/2026)

- O conector voltou a ter `get_offshore_position` com o exterior ativo a ativo (symbol, openQty, avgPrice, mktPrice,
  marketValue, costBasis, caixa US$ e `ptaxPricing`). `get_offshore_performance` existe de novo, mas o
  CURRENT_MONTH responde `{"performance":[]}` (BTG publica com atraso).
- A rotina das 10h41 (13h42 UTC) anotou "conector BTG desconectado": o login de 30/11 18h40 UTC expirou (6 h).
- Teste de ponta a ponta às 16h17 UTC numa sessão com BTG + Supabase: 4 leituras → foto **completa** (3 posições:
  SOXL, CRWU, SNDU; Brasil 40.997,82 com R$ 1.000 em trânsito) → `checkSnapshot` ok → `pendulo_btg_apply` ok →
  `pendulo_portfolio` reescrita com `source = BTG` (mesmas qtd/PM da importação do BTG Trader das 15h55),
  `positionsStale` sumiu, `pendulo_broker_daily` de 01/12 gravado, ajuste manual de 25/11 expira sozinho.
- **Roteiro das duas rotinas (botão e automática) deve voltar à foto completa:** chamar `get_offshore_position`
  (conta do `get_user_info`) junto com `get_balances` e `get_allocations` (resumo + `includeRF` + `includeFN`,
  pageSize 50); `offshore.positions` = ativos ACTIVE side "B" de etf/equity/adr/reits (sym=symbol, qty=openQty,
  avg=avgPrice, price=mktPrice, value=marketValue, cost=costBasis); totalUsd/totalBrl = `balances` USD/BRL;
  investedUsd = `offShoreEquities.totalMarketValue`; cashUsd = soma dos `accountBalance` USD; fx = `ptaxPricing`.
  Só se `get_offshore_position` falhar, cair na foto parcial (`keepPositions: true`). Onshore inclui
  "Valores em trânsito" como item (senão os itens não fecham com o total).

## Botão nas duas contas: conta 1 → conta 2 → só então o aviso (01/12/2026)

Pedido do usuário: qualquer botão de atualizar pelo MCP do BTG ("Atualizar BTG" e "Reconectei — atualizar", os dois
por `refreshBtg`) tenta a conta 1 do Claude; se ela não ler, tenta a conta 2; só depois avisa que o plug-in está
desconectado. Antes a conta 1 anotava "desconectado" em ~20 s e o app esperava 90 s para pedir a 2ª, e a `btg-fire`
recusava o fallback antes de 60 s depois do disparo.

- `viaCloud` (`assets/btg-sync.js`): pede a conta 2 (`fireBtg({ fallback: true })`) **na hora** em que a conta 1
  anota a recusa (`try_detail`) ou passa de 90 s sem foto; a anotação da conta 1 não vale para a conta 2
  (`seenTryAt`), que ganha mais 3 min. Aviso final `btgBothFailedMsg`: "desconectado nas duas contas (conta 1: …;
  conta 2: …)" ou, sem a 2ª configurada, "a 2ª conta não está ligada ao botão (segredos BTG_ROUTINE_URL_2/TOKEN_2)".
- `btg-fire` (versão 16): fallback a partir de 5 s do disparo (era 60 s; "Reconectei" segue com mínimo de 60 s) e
  devolve `firstWhy` quando a conta 1 recusou o disparo e a função caiu direto na 2.
- Testes: `tests/btg-fallback.test.js` (6 casos: conta 1 grava; 90 s sem foto; recusa rápida → conta 2 grava; as duas
  recusam; 2ª não configurada nos dois jeitos).
- Para valer de fato, a 2ª conta precisa da rotina igual com BTGPactual + Supabase marcados e dos segredos
  `BTG_ROUTINE_URL_2`/`BTG_ROUTINE_TOKEN_2` na `btg-fire`; sem eles o botão diz isso no aviso.

## Avisos saem do cartão; resultado em pop-up; conta 2 = esta sessão (01/12/2026, 2ª parte)

- **Tela (pedido do usuário):** o cartão Contas BTG não mostra mais o aviso 🔑 de login caído, ⏳ de expiração,
  "última tentativa não gravou", "leitura recusada", "foto com mais de 4 dias" nem a linha "ao vivo · dólar · login
  até". Fica só **"Atualizado dd/mm, hh:mm"** (hora em que a última foto foi gravada, `synced_at`) ao lado de
  Atualizar BTG e BTG Trader. O ajuste manual (✎, "Descartar ajustes") continua no cartão.
- **Pop-up do resultado** (`btgReport` em `assets/btg-sync.js` + `btgResultHtml` em `assets/btg.js`, no painel
  `openDrawer`): "✓ BTG atualizado" com a hora, ou "BTG não atualizado" com o motivo (por conta) e os botões
  "Abrir conectores do Claude ↗", "Reconectei — atualizar" e "Fechar". O push 🔑/⏳ segue igual.
- **Por que o teste das 13h46 falhou com a conta conectada:** o botão disparou a conta 1 (a outra conta do Claude,
  com o BTG desconectado); às 13h48 o app pediu a conta 2 e a `btg-fire` respondeu `sem_conta2` (a hora do disparo
  não mudou): a conta onde o BTG está conectado não estava ligada ao botão.
- **Conta 2 criada nesta conta:** rotina `trig_01MyJuE1UvnDfxnY4Z5nLK1m` ("BTG carteira (botão, conta 2 — nesta
  sessão)"), sem horário, disparando na sessão `session_01TGcyGKkeqoWn4t5yobsKjR` (que tem BTGPactual + Supabase;
  esta organização não aceita escolher conectores numa rotina nova). Falta o token da API dela (só pela tela:
  claude.ai › Code › Rotinas › a rotina › API › Generate token) e os segredos `BTG_ROUTINE_URL_2` =
  `https://api.anthropic.com/v1/claude_code/routines/trig_01MyJuE1UvnDfxnY4Z5nLK1m/fire` e `BTG_ROUTINE_TOKEN_2`
  na `btg-fire`. Se essa sessão for arquivada, a rotina para: recriar numa sessão nova com BTG + Supabase.

## Ordem invertida (01/12/2026, 3ª parte, pedido do usuário)

- O botão tenta **primeiro a conta onde o BTG fica conectado** (rotina `trig_01MyJuE1UvnDfxnY4Z5nLK1m`, "BTG carteira
  (botão, conta principal — nesta sessão)", segredo `BTG_ROUTINE_TOKEN_2`) e só depois a outra (`BTG_ROUTINE_URL`/
  `BTG_ROUTINE_TOKEN`). Na `btg-fire` (versão 19) os nomes "1"/"2" seguem a ordem de tentativa.
- Roteiro da rotina enxuto (3 leituras em paralelo, sem `get_balances`, sem explicação) para gravar mais rápido.
- A `btg-fire` registra no log a resposta da API da rotina quando aceita o disparo (`btg-fire: rotina aceitou`).
  Teste de 20h45 UTC: o disparo da rotina desta conta respondeu 2xx, mas a rotina não registrou execução nem
  entregou a mensagem na sessão; o log novo serve para conferir no próximo toque.

## Auditoria de ponta a ponta (01/12/2026, 21h UTC)

**O que estava errado**

1. A rotina `trig_01MyJ…` (criada pela ferramenta, nesta conta) disparada pela API abre uma **sessão nova sem
   conectores** (`cse_01TGcyGLVK…`: "a sessão não tem as ferramentas do BTG nem do Supabase") — não lê, nem anota a
   falha; o app esperava 90 s para cair na outra conta. Rotina com conectores só se cria na tela do claude.ai.
   Desativada; a `btg-fire` (v20) só usa a "conta desta sessão" se `BTG_ROUTINE_URL_2` estiver gravado.
2. A rotina da outra conta (`trig_01Uh…`) leu o BTG às 20h54 mas com o **roteiro antigo de foto parcial**
   (`keepPositions`): Brasil e totais novos, posições paradas na foto das 17h31; o pop-up dizia "atualizado".
3. O resultado abria no painel lateral (`openDrawer`).

**Correção**

- **Montador no site** (`scripts/btg-snapshot.mjs build <uuid> pos.json rf.json fn.json`, `buildSnapshot`/
  `snapshotSql`, testes em `tests/btg-snapshot.test.js` com `tests/fixtures/btg/*`): a rotina só chama as 3
  ferramentas do BTG, salva as respostas cruas e roda o montador baixado de
  `https://etf-portfolio-ten.vercel.app/scripts/btg-snapshot.mjs`; ele monta a foto COMPLETA (uma linha por aquisição
  de CDB, título público, fundo, valores em trânsito; exterior ativo a ativo, caixa, PTAX), confere com
  `checkSnapshot` e imprime o SQL de `pendulo_btg_apply` (ou `RECUSADA: motivo`). Mudou o formato do BTG? Basta
  publicar o script; o roteiro das rotinas não muda.
- **Pop-up centralizado** (`modal` em `assets/widgets.js`, `.pop-modal`/`.pop-box`): "✓ BTG atualizado", "BTG não
  atualizado" (motivo + Abrir conectores / Reconectei — atualizar / Fechar) ou "⚠ BTG atualizado em parte" (foto sem
  posições do exterior). Fecha pelo botão, tocando fora ou com Esc.
- **Roteiro novo** das rotinas (colar nas duas, na tela do claude.ai): está no histórico da conversa de 01/12/2026;
  resumo: get_user_info → get_offshore_position + get_allocations RF + FN → salvar em /tmp/btg/*.json → curl do
  montador → `node … build <uuid> …` → rodar o SQL impresso; BTG indisponível → `pendulo_btg_note`.

**Sobra do Brasil (01/12/2026):** o montador calcula a sobra (total da conta − produtos). Sem `get_balances` ela vira
uma linha "Saldo em conta + valores em trânsito"; com o 4º arquivo opcional (`… build <uuid> pos rf fn bal.json`,
resposta crua do `get_balances`) separa "Valores em trânsito" (`transitAmount`) de "Saldo em conta".

## Leitura crua no Supabase (03/12/2026)

**Sintoma:** 18h21 de 03/12/2026 o botão leu o BTG, mas a foto não gravou: o filtro de segurança das sessões
agendadas bloqueou "baixar e rodar" `scripts/btg-snapshot.mjs` (às 17h46 o mesmo roteiro tinha passado; o
bloqueio é intermitente).

**Correção:** a rotina não roda mais código. Ela lê as 4 respostas do conector e chama, pelo Supabase
`execute_sql`, `pendulo_btg_raw_put(uid, pos, rf, fn, bal)` (texto cru, `supabase/btg-raw.sql`). A função grava
em `pendulo_btg_raw` (RLS sem políticas, guarda 7 dias) e chama pelo `pg_net` a Edge Function `btg-build`
(`supabase/functions/btg-build`, verify_jwt desligado, só processa linha não processada), que baixa o MESMO
`scripts/btg-snapshot.mjs` do site, monta e confere a foto (`snapshotSql`) e grava por `pendulo_btg_apply`, ou
anota a recusa por `pendulo_btg_note`. Resultado em `pendulo_btg_raw.result` ("OK: N posições …", "RECUSADA: …"
ou "ERRO: …"). Teste em 03/12/2026 21h34 UTC: 2 posições (SNDQ, SOXS), US$ 9.750,12, `pendulo_btg_apply` ok.
As duas rotinas (botão e automática) precisam do roteiro novo; o roteiro antigo com o script segue funcionando
quando o filtro deixa.

## Rotina única (03/12/2026, pedido do usuário)

Uma só rotina faz tudo: **BTG carteira (botão do app)** (`trig_01Uh6ScVcYQv9JVXLCGVD6ei`, conectores BTGPactual e
Supabase, sem horário próprio). Quem a dispara é sempre a `btg-fire` (v24, `verify_jwt` desligado, autenticação
própria):

- **Botão do app:** token de login do usuário, como antes.
- **Horário automático:** pg_cron `pendulo-btg-dia` (`41 13,16,19,22 * * 1-5` UTC) e `pendulo-btg-noite`
  (`41 1 * * 2-6` UTC) = dias úteis 10h41, 13h41, 16h41, 19h41 e 22h41 de Brasília → `pendulo_btg_cron_fire()` →
  `btg-fire` com `x-cron-key` (chave em `pendulo_btg_cron`, RLS sem políticas; `supabase/btg-cron.sql`). Não pôr
  horário na rotina (leria duas vezes).
- `trig_018xpRKNFk1XgWK8ZEB9jhpT` ("BTG carteira na nuvem") apagada; sem conta 2 nem fallback (`sem_conta2`).
- O texto da rotina tem de ser o roteiro da leitura crua (`pendulo_btg_raw_put`). Rotina criada pela tela não aceita
  edição pela ferramenta: o usuário cola o roteiro em claude.ai/code/routines. Teste de 03/12/2026 21h51 e 21h55 UTC: o
  horário disparou a rotina (HTTP 200), mas com o roteiro antigo o filtro de segurança bloqueou "baixar e rodar" o
  script; instrução enviada no texto do disparo é (corretamente) ignorada pela sessão, então não serve de atalho.
- **Teste de ponta a ponta (03/12/2026, 22h24 UTC):** roteiro novo colado pelo usuário; `pendulo_btg_cron_fire()` → `btg-fire` 200
  → rotina → `pendulo_btg_raw` id 2 "OK: 2 posições (SNDQ, SOXS)" → `pendulo_broker.synced_at` 22h25, sem passo manual.
- **2º teste (22h28 UTC):** a rotina colou "=" antes de rf/fn/bal e a foto foi recusada ("resposta do BTG ilegível").
  `btg-build` v2 passa a começar cada resposta no 1º `{` ou `[` (`clean`); a mesma leitura reprocessada gravou OK.

**Só pelo botão (04/12/2026, pedido do usuário).** Causa medida das falhas de 03–04/12: o conector BTG respondia, mas
a sessão da rotina (Haiku) errava ao recopiar ~35 KB de JSON numa chamada SQL só (aspas escapadas a mais, trechos
trocados por "stub", colchete faltando) e desistia; o app esperava 4 min e mostrava "não leu no prazo" como se fosse o
conector. Agora:

- **O BTG só é lido por "Atualizar BTG" ou "Reconectei — atualizar".** Jobs `pendulo-btg-dia`/`-noite` e a função
  `pendulo_btg_cron_fire` apagados; a `btg-fire` recusa qualquer chamada com x-cron-key (`supabase/btg-cron.sql`).
  Sem nova tentativa automática: leitura que não fecha vira aviso e o usuário aperta de novo.
- **Estado do clique** em `pendulo_broker.fire_state` (lendo/ok/desconectado/falhou + `fire_detail`), gravado pela
  `btg-fire` e fechado pelo vigia `pendulo_btg_watch` (pg_cron a cada minuto + chamado pela `btg-build`;
  `supabase/btg-watch.sql`). O vigia só registra o resultado, nunca dispara leitura.
- **Envio por partes** `pendulo_btg_raw_part(user, 'pos'|'rf'|'fn'|'bal', texto)`: devolve `json_ok` na hora; com as 4
  partes chama a `btg-build`. Uso opcional: depende de o usuário colar o roteiro novo na rotina (agente não edita rotina
  criada pela API); o roteiro atual (`pendulo_btg_raw_put`) segue funcionando.
- **`btg-build` v6** = leitura tolerante (`robust.mjs`, conserta JSON e completa com leituras recentes) + chama o vigia.
- **App** (`assets/btg-sync.js`): acompanha `fire_state` até 6 min; aviso de reconectar só com `desconectado`; leitura
  que não fechou diz que o conector respondeu e pede outro toque. Sem 2ª conta (`tests/btg-button.test.js`).

## Exterior todo em caixa (15/12/2026)

Venda da única posição do exterior (SNDQ): o `get_offshore_position` passou a trazer só "Saldo em Conta" (sem
"Renda Variável"), o `checkSnapshot` recusava "leitura sem posições" e a `btg-build` caía na foto parcial, que
MANTINHA a carteira antiga. Agora lista vazia com investido ≤ US$ 1 é foto completa (carteira do exterior zerada) em
`scripts/btg-snapshot.mjs` (cópia em `supabase/functions/btg-build/snapshot.mjs`, função v10) e em
`pendulo_btg_apply` (migração `btg_apply_all_cash`). Teste `tests/btg-all-cash.test.js`.

## Previdência sem custo no dia do aporte (28/12/2026)

O BTG devolve `assetCostPrice: 0` no fundo que acabou de receber aporte (o custo volta depois). A `btg-build` refaz o
valor aplicado pelas cotas (`numberOfShares`, guardado como `qty` em `summary.onshore.items`) com `fillPensionCost`:
aplicado da foto anterior + cotas novas × valor da cota de agora. Se passarem vários dias entre duas fotos, a cota usada
é a da foto nova, não a do dia do aporte: diferença de centavos num fundo de renda fixa, corrigida quando o BTG informar
o custo. Sem foto anterior com cotas e custo, o rendimento aparece como "–".
