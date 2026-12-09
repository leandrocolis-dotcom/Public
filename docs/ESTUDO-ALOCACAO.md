# Estudo F1 — Alocação (aloc-v1) × comprar e segurar

Gerado por `scripts/alloc-study.mjs` em 2026-12-09. ETFs alavancados comprados da base `data/hist` (16 ETFs, de 2025-09-19 a 2026-12-08, US$ 10,000 cada), parâmetros padrão.

**Leia antes:** só ~15 meses e um regime de mercado; a base não tem barras de 60 min, então S1/S2 usam fechamentos diários; o gatilho de fechamento vende na abertura seguinte; o stop de catástrofe executa no menor entre a abertura e o stop (gap); sem recompra depois de sair. É uma indicação, **não aprovação**. O estudo com décadas (3x sintético do índice conferido com o TQQQ real) segue pendente: precisa de série longa do índice, que a base não tem.

## Resumo

- Queda máxima menor que a de comprar e segurar em **16 de 16** ETFs (mediana da redução: 33.7%).
- Calmar (retorno anual ÷ queda máxima) melhor em **8 de 16**.
- O motor reduz o risco de cauda ao custo de sair cedo: em alta forte ele fica de fora (sem recompra, F4 desligada).
- **Leitura crítica:** todos os 16 ETFs terminaram zerados, quase sempre em 1 ou 2 operações. Sem a recompra (F4), o aloc-v1 funciona como uma **saída de mão única**: protege muito bem da queda, mas depois de sair não volta. Antes de confiar nele como estratégia de alocação contínua, falta testar uma regra de volta (F4) com pregões novos.

## Regra de volta (F4)

Critério registrado antes de rodar: ligar por padrão só se, com risco de 4% até o stop novo, o Calmar for melhor que sem volta em ≥ 10 de 16 e a mediana da queda máxima ficar abaixo da de comprar e segurar (43.1%).

| Variante          | Calmar melhor que sem volta | Mediana queda máx. | Mediana retorno | Mediana operações | Terminou zerado |
| ----------------- | --------------------------- | ------------------ | --------------- | ----------------- | --------------- |
| sem volta         | –                           | 10.9%              | -1.0%           | 1                 | 16              |
| volta, risco 1%   | 2 de 16                     | 20.5%              | -13.6%          | 37                | 14              |
| volta, risco 4%   | 7 de 16                     | 29.4%              | -5.3%           | 33                | 14              |
| volta, risco 100% | 4 de 16                     | 34.4%              | -4.6%           | 20                | 15              |

**Veredito: REPROVADA pelo critério registrado — a regra de volta fica disponível em Ajustes, desligada por padrão.**

## Por ETF

| ETF  | Índice | Operações | Custos    | Retorno motor | Retorno segurar | Queda máx. motor | Queda máx. segurar | Calmar motor | Calmar segurar | Terminou fora? |
| ---- | ------ | --------- | --------- | ------------- | --------------- | ---------------- | ------------------ | ------------ | -------------- | -------------- |
| TQQQ | QQQ    | 1         | US$ 7.81  | -1.0%         | -6.4%           | 10.8%            | 52.8%              | -0.07        | -0.10          | sim            |
| QLD  | QQQ    | 1         | US$ 7.80  | -0.3%         | 4.3%            | 7.2%             | 37.0%              | -0.04        | 0.09           | sim            |
| SPXL | SPY    | 1         | US$ 7.78  | -2.4%         | 9.1%            | 8.8%             | 33.0%              | -0.23        | 0.22           | sim            |
| UPRO | SPY    | 1         | US$ 7.79  | -2.5%         | 8.2%            | 8.9%             | 33.2%              | -0.23        | 0.20           | sim            |
| SSO  | SPY    | 1         | US$ 7.80  | -1.6%         | 9.8%            | 6.0%             | 22.7%              | -0.22        | 0.35           | sim            |
| TNA  | IWM    | 2         | US$ 15.29 | -9.3%         | 10.2%           | 15.8%            | 43.1%              | -0.49        | 0.19           | sim            |
| UWM  | IWM    | 2         | US$ 15.30 | -6.1%         | 11.9%           | 10.5%            | 30.7%              | -0.48        | 0.32           | sim            |
| SOXL | SOXX   | 1         | US$ 7.87  | 15.7%         | -1.1%           | 20.0%            | 89.7%              | 0.63         | -0.01          | sim            |
| USD  | SOXX   | 1         | US$ 7.83  | 6.2%          | -22.5%          | 21.6%            | 69.2%              | 0.24         | -0.27          | sim            |
| TECL | XLK    | 2         | US$ 15.30 | 1.6%          | -9.4%           | 20.0%            | 66.0%              | 0.07         | -0.12          | sim            |
| FAS  | XLF    | 2         | US$ 15.27 | -6.7%         | -12.0%          | 7.6%             | 41.2%              | -0.73        | -0.24          | sim            |
| LABU | XBI    | 2         | US$ 15.55 | 90.0%         | 190.6%          | 13.4%            | 49.6%              | 5.17         | 2.82           | sim            |
| ERX  | XLE    | 3         | US$ 22.80 | -3.0%         | 85.1%           | 10.9%            | 30.2%              | -0.23        | 2.18           | sim            |
| YINN | FXI    | 1         | US$ 7.78  | -11.4%        | -65.2%          | 15.8%            | 67.8%              | -0.60        | -0.85          | sim            |
| NUGT | GDX    | 1         | US$ 7.79  | 0.5%          | -14.4%          | 24.8%            | 72.9%              | 0.02         | -0.16          | sim            |
| TMF  | TLT    | 2         | US$ 15.32 | -0.6%         | -29.2%          | 9.2%             | 42.9%              | -0.05        | -0.58          | sim            |

Material educacional; não constitui recomendação de investimento.
