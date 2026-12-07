# Pré-registro do motor Surf (Watchlist) — 07/12/2026

Plano WATCHLIST SURF v2 (Fable), executado com os números do estudo APROVADO (`docs/ESTUDO-TENDENCIA-CURTA.md`).
Congelado antes de qualquer resultado novo. Mudar limiar, janela ou k = versão nova = contagem zera.

## Motor `surf-2.0.0` (`assets/surf-motor.js`, puro)

- Gatilho (provado, "A"): últimas 36 barras de 5 min do pregão de hoje, |t da inclinação de ln(preço)| ≥ 2 e VR(6) ≥ 1,1.
- Horário: 12:30–15:00 NY (antes não há 3 h de janela). Giro ≥ US$ 20 mi/dia; spread ≤ 10 pb se houver bid/ask.
- Estados: PRONTO / ARMANDO (t 1,5–2 ou VR 1,0–1,1) / EVITAR / neutro / aguardando. Ranking: estado, |t|, VR.
- Contexto diário (sombra): ALTA = fechamento de ontem > MM50 e retorno de 20 pregões > SPY; QUEDA = os dois contra.
- Stop de referência: entrada ∓ R, R = 0,5 × média de |Δfechamento| de 14 pregões (a base diária não tem máx./mín.).

## Hipóteses (juiz: pregões novos após 07/12/2026; custo 10 pb; sorteio do próprio ativo)

- H1: A com contexto a favor > A. H2: A com contexto contra < sorteio.
- H3: dentro de PRONTO, metade de cima de |t| > metade de baixo. H4: saída com stop R não piora contra saída só por tempo.
- Benjamini-Hochberg q 0,10; bootstrap por pregão; positivo nas duas metades; ≥ 400 operações em ≥ 40 pregões.
- Rebaixa A se o edge líquido dos últimos 60 pregões ficar ≤ 0 (`data/trend-journal.json`).

## Tela

Coluna "Surf" primeiro e lista ordenada por ela; Preço e Dia % à vista; as demais colunas ficam OCULTAS (não excluídas),
voltam pelo ⚙ Colunas (`prefs.watchCols.v = 2`). Não gera ordem nem aviso. Material educacional.
