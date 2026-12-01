# Estudo: tendência forte de 1–2 h (01/12/2026)

`scripts/strong-trend-study.mjs` → `data/strong-trend-study.json`. Regras registradas no cabeçalho do script ANTES de
rodar. Yahoo 5 min (60 pregões; os 14 primeiros só aquecem o perfil), watchlist de alavancados do usuário
(`data/accel-watch.json`) + SPY, QQQ, TQQQ, SQQQ, SOXL, SOXS: **137 ativos, 46 pregões (25/09 a 30/11/2026),
44.352 checagens** (:00/:30 de 10:00 a 14:30 NY); FORTE em 11,8% delas.

| Saída              | Nível    | n     | Líquido/op. | Acima da deriva | p    | 1ª metade | 2ª metade | Acerto |
| ------------------ | -------- | ----- | ----------- | --------------- | ---- | --------- | --------- | ------ |
| 60 min             | FORTE    | 2.435 | +0,17 p.p.  | +0,14           | 0,31 | −0,21     | +0,49     | 50%    |
| Stop móvel (≤ 2 h) | FORTE    | 2.439 | +0,17       | +0,14           | 0,24 | −0,12     | +0,40     | 45%    |
| 60 min             | formando | 8.952 | +0,04       | +0,04           | 0,39 | −0,14     | +0,20     | 47%    |
| Stop móvel         | formando | 8.975 | −0,06       | −0,05           | 0,91 | −0,11     | 0,00      | 33%    |

Custo 0,10% ida e volta; com 0,20% o FORTE cai para +0,04 p.p. (p ~0,5).

**Veredito: REPROVADO** pelos critérios registrados (p < 0,025 e positivo nas duas metades). O ganho médio existe,
mas depende do período (out/2026 perdeu, nov/2026 ganhou), como a literatura avisa (acerto < 50%, ganho na cauda,
muito sensível ao custo). "Formando" não é entrada.

**Como usar:** filtro para escolher ONDE operar (ativo em tendência fora do ruído), sempre com o stop móvel e a meta/
limite do dia (Carteira › P&L). Não ajustar pesos nem limites neste mesmo período (superajuste); revalidar com
pregões novos (rodar de novo o script a partir de jan/2027).
