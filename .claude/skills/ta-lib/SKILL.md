---
name: ta-lib
description: >-
  Referência do TA-Lib (biblioteca C, licença BSD, ~250 funções): catálogo de indicadores (média móvel, momento,
  volatilidade, volume, ciclos) e 61 padrões de candlestick (CDL*), com a lista completa em ta_func_list.txt.
  Use para (1) conferir o nome/definição de um indicador antes de implementar no app, (2) usar o TA-Lib como
  referência independente de cálculo, como a skill `ta`, ou (3) avaliar padrões de candle como hipótese de estudo.
---

# TA-Lib (referência)

Nesta pasta: `README.md`, `ta_func_list.txt` (sigla + nome de cada função; `grep -i <termo>`), `LICENSE`, `CITATION.cff`.
O código-fonte (C, ~200 MB com testes e site) NÃO foi copiado: baixar de https://github.com/TA-Lib/ta-lib se precisar.

## Regras
- A biblioteca precisa ser compilada (C) e o binding Python (`pip install TA-Lib`) depende dela; não está instalada neste ambiente. Para conferência rápida de IFR/ATR/Bollinger/ADX use a skill `ta` (já testada em `tests/ta-reference.test.js`).
- Padrões de candlestick são subjetivos e têm histórico fraco de vantagem: tratar como hipótese a registrar no estudo (Bonferroni sobre os 61, treino/teste), nunca como sinal direto.
- O app roda em JavaScript; nada daqui entra no deploy. Sinal novo = modo sombra, sem mexer em regra sem ordem do usuário.
