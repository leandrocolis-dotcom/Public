# Carteira › Alocação (estratégia única) — especificação aloc-v1

Aba `alloc` (09/12/2026, pedido do usuário): uma estratégia e uma tela para a carteira do exterior no BTG. Motor puro `assets/alloc-engine.js` (testes `tests/alloc-engine.test.js`), custos `assets/broker-costs.js` (tabela do BTG), tela `assets/alloc-view.js`, CSS `assets/styles-10-alocacao.css`, desenho `docs/design/ALOCACAO.md`. **O app não envia ordens.** Material educacional; não constitui recomendação de investimento.

## Restrições do BTG (informadas pelo usuário)

- Janela de comando 06:00–20:00 de Brasília; stop GTC deixado no livro segue ativo à noite.
- Pré/pós só quantidade inteira; pregão aceita fração.
- Venda maior que a posição é rejeitada; ordem não se altera, só cancela e digita de novo.
- Logo: toda venda com stop ativo = **cancelar o stop → vender → digitar stop novo** (a tela mostra "SEM PROTEÇÃO" no intervalo).

## Política (5 passos)

1. **Exposição** E = Σ peso × beta (beta próprio do ETF contra o SPY, `pairBeta`; sem histórico = alavancagem, "est.").
2. **Alvo** E* = Emax × f_regime × f_queda × f_vol. Regime = QQQ × MM200 com folga de 1% e inclinação de 20 dias (1 / 0,5 / 0,25). Queda do topo 10/20/30% → 0,7/0,4/0,2. f_vol = min(1, σ_meta/σ_carteira), σ com covariância encolhida 30% e contribuição ao risco.
3. **Banda**: corta só acima de E* + banda e só até a borda; ordem de corte por beta (ou contribuição ao risco quando a vol limita).
4. **Estágios** (metas ACUMULADAS de 20/50/100% da posição de referência; níveis só sobem; máxima desde o início do monitoramento):
   - S1: fechamento < máx − 2,5 ATR **e** 2 barras de 60 min fechadas abaixo da MM20 de 60 min.
   - S2: fechamento < MM50 diária **ou** 2 barras de 60 min abaixo do último fundo confirmado.
   - S3: fechamento < máx − 4 ATR **ou** índice do ETF do lado errado da MM200 (invertido para ETF inverso).
   - Teto: nenhum nível passa de `catMax` (50%) abaixo da máxima, na proporção k/kcat (ETF que despencou não gera stop negativo).
5. **Stop de catástrofe**: máx − 5 ATR, GTC, quantidade inteira; pede ajuste só se subir ≥ 0,5 ATR ou se a quantidade não bater com a posição.

## Custos e lote

Corretagem do BTG (≤ US$ 1.000 = 2,50; ≤ 2.000 = 5,00; acima = 7,50) + SEC/FINRA na venda. Lote mínimo só para reduções parciais: custo tarifado ≤ 0,10% do valor; abaixo disso acumula, a não ser que valor × distância ao próximo nível > 3 × corretagem economizada. Posição pequena (metade < lote) = estágio único. Pausa de 3 pregões após redução (S3/emergência/stop ignoram).

## Emergência e prioridade

Emergência = preço ≤ nível de catástrofe sem stop ativo, ou abaixo de S3 há ≥ 15 min, ou queda da carteira ≥ 15%: zera, sem filtro. Uma decisão por ativo, nesta ordem: conferir stop, emergência, sem proteção, S3, S2, S1, exposição, colocar stop, ajustar stop, recompor (desligado).

## Conciliação

Estados da recomendação: gerada → aprovada (1º passo tocado) → informada (vendeu) → reconciliada (a foto do BTG mostra a redução com tolerância de máx(0,01; 5%)) ou descartada. Sem "executada" inventada. Redução sem recomendação = alteração externa: o usuário conta como estágio ou redefine a referência. Recomendação aprovada vence em 3 dias sem foto. Avisos do sistema (uma vez por ativo e dia): conferir stop, emergência, sem proteção.

## Estado salvo

`localStorage["pendulo.alloc"]` sincronizado campo a campo (`FIELDS` em `assets/settings-sync.js`): `cfg.params`, `peakEq`, `regime`, `ign` (ignorados do dia), `a.<SYM>` (referência, máxima, níveis, stop informado, recomendação, histórico); `told` fica no aparelho.

## Escada de stops por posição (topo da tela, 09/12/2026)

Pedido do usuário: um quadro por posição, lado a lado, com tudo o que deve estar no livro do BTG.

- **3 degraus de venda stop** (20%, 30% e 50% da posição, inteiros, o último com o resto) em máxima − 1,5 / 2,5 / 3,5 ATR (mesmo teto proporcional do motor). A máxima sobe → a escada sobe junto, na mesma distância relativa; nunca desce (`st.ld`).
- **Arma só no lucro**: um degrau vai para o BTG quando o disparo dele ≥ preço médio + custos de saída (tabela do BTG). Até lá a quantidade dele fica no **hard stop** e o quadro mostra "arma quando a máxima passar de US$ X". Sem preço médio: tudo no hard stop.
- **Hard stop** = stop de catástrofe do motor (máxima − 5 ATR), só da quantidade não armada. Soma das ordens = posição (o BTG rejeita vender mais do que tem). Com os 3 degraus armados, o hard stop fica sem quantidade.
- Situação por linha: ✓ no lugar / Subir (cancelar e digitar de novo; só pede quando sobe ≥ 0,5 ATR) / Digitar / Conferir no BTG (o preço passou do stop informado) / Cancelar no BTG (ordem que não vale mais). Degrau já abaixo do preço = vender a tranche limitada (stop dispararia na hora).
- **Comprar mais**: compra limitada em máxima − 1 ATR (ou o preço de agora, se já recuou mais), só sem estágio ativo, fechamento acima da MM50, índice do lado certo da MM200, regime ≥ 0,5. Quantidade = menor entre folga de exposição, risco até o hard stop ≤ 4% do patrimônio e caixa; abaixo do lote mínimo de custo não compra. Mostra o preço médio novo.
- Se o motor manda vender (estágio/emergência), o quadro avisa no topo e a escada vale para o que sobrar.
- **Limite de perda do principal** (09/12/2026): campo da carteira (padrão 15%) e por posição (vazio = o da carteira). Hard stop = o mais alto entre a catástrofe (5 ATR) e preço médio × (1 − limite) + custo de saída por ação. Cada quadro mostra a sugestão por ativo (1,5 ATR em %) e avisa quando o hard stop fica a menos de 1 ATR do preço (sai por ruído). Preço abaixo do limite sem stop → cartão "Limite de perda atingido": zerar OU stop de resgate (mesmo % abaixo do preço de agora; o principal passa a ser o preço de hoje). Push: `limite` e `semstop-dia` (posição sem nenhum stop informado, uma vez por dia no pré/pregão), além do `semstop` das 18h30.
- Parâmetros em Ajustes (`lk1`, `lk2`, `lk3`, `lf1`, `lf2`, `addK`). Sem estudo próprio: hipótese de proteção, não regra testada.

## Tela (fase 1, 09/12/2026)

- Barra de exposição (E atual × alvo E* e banda), régua de níveis por ativo (stop, S3, S1, preço, máxima), coluna "Risco" (contribuição ao risco da carteira), caixa de ordem pronta para copiar no BTG (`orderLines`: tipo, quantidade, preço, validade; fora do pregão só inteira e limitada) e bloco "Como usar".

## Avisos com o app fechado

`assets/alloc-alerts.js` (puro) dentro do pacote do push (`api/push-alerts.js` → `allocFor`): verificar (preço furou o stop), emergência, sem proteção (stop cancelado há > 30 min), S3 e "sem stop" perto do fechamento. A Edge Function `push` lê o estado da nuvem (`pendulo_settings`, chaves `pendulo.alloc|a.*`). Um aviso por ativo, tipo e dia.

## Regra de volta (F4)

`reentryOk` + bloco "recompor" em `runAlloc`: só com `params.recompose` ligado (padrão DESLIGADO). Volta quando fecha acima da MM50, barras de 60 min subindo, índice de referência acima da MM200, regime ≥ 0,5 e sem estágio ativo; tamanho = menor entre espaço até E*, risco r (4% da conta até o stop novo), caixa e o que foi reduzido; a compra já inclui cancelar o stop antigo e digitar o novo do total. F1 de 2 anos: reprovada. F5 de décadas: passa no critério L3 (melhor que ficar em caixa), mas não bate segurar em Calmar. Ligar é decisão do usuário.

## Estudo (F1)

`scripts/alloc-study.mjs` → `docs/ESTUDO-ALOCACAO.md`. Limitação: só os 2 anos de `data/hist` e um regime; barras de 60 min não existem na base, então S1/S2 do estudo usam só o diário. Resultado é indicação, não aprovação.

## Estudo longo (F5)

`scripts/alloc-long-study.mjs` (dados em `data/long/`, `--fetch` atualiza do Yahoo) → `docs/ESTUDO-ALOCACAO-LONGO.md` + `data/alloc-long-study.json`. TQQQ sintético (3 × Nasdaq 100 − custo de financiamento e taxa) desde 1985, correlação 0,9986 com o TQQQ real. Proteção (L1) aprovada em 100% das janelas de 5 anos; eficiência (L2) reprovada: o motor sai na primeira correção comum e fica em caixa (1–3% do tempo no mercado).

## Abas antigas (apagadas em 09/12/2026, pedido do usuário)

Long & Short (Duplas e o motor antigo `assets/ls-*.js`), IBKR (escada de pré-ordens), Rebalancear, Risco e Diário foram apagados: telas, motores, testes, o backtest `scripts/ls-backtest.mjs`, o CSS sem uso e os avisos das duplas no push. Links antigos (`?tab=pairdesk`, `longshort`, `ibkr`, `rebal`, `risk`, `journal`) caem na Alocação (`TAB_ALIAS`). Ficaram só os módulos que outras telas usam: `assets/risk.js` (beta do termômetro e da Alocação), `assets/ls-etfs.js` (catálogo de ETFs), `assets/ls-clock.js`/`ls-params.js` (radar de reversão da Início) e o leitor de CSV, agora em `assets/hist-csv.js`. A rotina da IBKR no Supabase (`custody-fire`, fila `pendulo_ibkr_orders`) e a tarefa agendada continuam existindo fora do repositório do site; a vigia saiu do cron do push. Tudo pode ser recuperado pelo histórico do git.
