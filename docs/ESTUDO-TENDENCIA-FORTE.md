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

**Adendo (registrado antes de rodar):** a regra pura do artigo, "ZAB" (fora da faixa de ruído + lado do VWAP, sem a
nota), com corte Bonferroni p < 0,0083:

| Saída      | n     | Líquido/op. | Acima da deriva | p    | 1ª metade | 2ª metade | Acerto |
| ---------- | ----- | ----------- | --------------- | ---- | --------- | --------- | ------ |
| 60 min     | 3.341 | +0,14 p.p.  | +0,12           | 0,23 | −0,20     | +0,46     | 49%    |
| Stop móvel | 3.345 | +0,06       | +0,04           | 0,38 | −0,18     | +0,27     | 32%    |

ZAB também **reprovada** e pior que a nota FORTE: a nota acrescenta algo à regra do artigo, mas nenhuma das duas é
estatisticamente confiável nesta amostra (out/2026 perdeu nas duas, nov/2026 ganhou nas duas). Paramos de testar
variantes no mesmo período (superajuste).

**Validação com pregões novos:** `scripts/strong-trend-journal.mjs` no `fechamento.yml` grava todo pregão depois de
30/11/2026 em `data/strong-trend-journal.json` (FORTE e ZAB × 60 min e stop móvel, ganho líquido de 0,10%); veredito
com ≥ 20 pregões (revisar no fim de dez/2026 e em jan/2027).

## Veredito com pregões novos (31/12/2026): NÃO CONFIRMA

`data/strong-trend-journal.json`, 21 pregões (01/12 a 30/12/2026), mesmas regras, ganho líquido de 0,10% por operação
(corte registrado: > 0,05 p.p. por operação):

| Regra                  | Operações | Líquido/op. | Acerto | Veredito     |
| ---------------------- | --------- | ----------- | ------ | ------------ |
| FORTE, saída em 60 min | 798       | −0,02 p.p.  | 47%    | não confirma |
| FORTE, stop móvel      | 802       | +0,03 p.p.  | 44%    | não confirma |
| ZAB, saída em 60 min   | 1.301     | −0,15 p.p.  | 46%    | não confirma |
| ZAB, stop móvel        | 1.304     | −0,10 p.p.  | 29%    | não confirma |

O ganho de novembro não se repetiu em dezembro: com pregões que o motor nunca viu, a tendência forte de 1–2 h ficou
em torno de zero depois do custo (e a regra pura do artigo perdeu). Conclusão: **não usar como gatilho de compra**.
Pesos e limites seguem os registrados (não ajustar para "passar"). A coluna FORTE já tinha saído da Watchlist na
reforma de dez/2026; o motor segue só como leitura interna. O diário continua gravando, sem nova revisão agendada.

Custo 0,10% ida e volta; com 0,20% o FORTE cai para +0,04 p.p. (p ~0,5).

**Veredito: REPROVADO** pelos critérios registrados (p < 0,025 e positivo nas duas metades). O ganho médio existe,
mas depende do período (out/2026 perdeu, nov/2026 ganhou), como a literatura avisa (acerto < 50%, ganho na cauda,
muito sensível ao custo). "Formando" não é entrada.

**Como usar:** filtro para escolher ONDE operar (ativo em tendência fora do ruído), sempre com o stop móvel e a meta/
limite do dia (Carteira › P&L). Não ajustar pesos nem limites neste mesmo período (superajuste); revalidar com
pregões novos (rodar de novo o script a partir de jan/2027).
