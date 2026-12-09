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

## Estudo (F1)
`scripts/alloc-study.mjs` → `docs/ESTUDO-ALOCACAO.md`. Limitação: só os 2 anos de `data/hist` e um regime; barras de 60 min não existem na base, então S1/S2 do estudo usam só o diário. Resultado é indicação, não aprovação.

## Abas antigas
Ficam durante a observação (só leitura). Remover depois que a Alocação rodar algumas semanas sem divergência, por pedido do usuário.
