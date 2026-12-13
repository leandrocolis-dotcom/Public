---
name: ta
description: >-
  Biblioteca Python "ta" (bukosabino, MIT) com 43 indicadores de análise técnica sobre OHLCV em pandas:
  volume (MFI, OBV, CMF, VWAP...), volatilidade (ATR, Bollinger, Keltner, Donchian), tendência
  (SMA/EMA, MACD, ADX, Ichimoku, PSAR...) e momento (IFR/RSI, Stoch, StochRSI, Williams %R, ROC...).
  Use para calcular indicadores em estudos/scripts Python ou conferir os números do app
  (ex.: IFR de Wilder de assets/rsi-calc.js, ATR, Bollinger) contra uma referência independente.
---

# ta: indicadores técnicos em Python

Código da biblioteca em `ta/` (pasta desta skill). Depende de `pandas` e `numpy` (`requirements-core.txt`).

## Uso
```bash
pip install -q pandas numpy   # se faltar
PYTHONPATH=.claude/skills/ta python3 script.py
```
```python
import pandas as pd
from ta.momentum import RSIIndicator
from ta.volatility import AverageTrueRange, BollingerBands
df = pd.read_csv("data/hist/SPY.csv")            # colunas OHLCV
rsi = RSIIndicator(df["close"], window=14).rsi()  # Wilder (EMA alpha=1/n)
atr = AverageTrueRange(df["high"], df["low"], df["close"], 14).average_true_range()
# Todas de uma vez: from ta import add_all_ta_features
```
Lista completa e parâmetros: `README.md`; exemplos em `examples_to_use/`.

## Regras
- Referência para conferência e estudos; o app roda em JS e não importa esta biblioteca.
- Diferença contra o app: conferir semente/aquecimento (o `ta` usa `fillna=False` e semente diferente nas primeiras barras); comparar só depois de ~4n barras.
- Modo sombra: não muda regra/peso do app pelo resultado sem ordem do usuário.
