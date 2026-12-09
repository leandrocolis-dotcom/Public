# Estudo F5 — Alocação (aloc-v1) em décadas: Nasdaq 100 3x sintético desde 1985

Gerado por `scripts/alloc-long-study.mjs` em 2026-12-09. Material educacional; não constitui recomendação de investimento.

## Por quê

O estudo F1 (`docs/ESTUDO-ALOCACAO.md`) usa só 2 anos. Aqui o mesmo motor (aloc-v1, parâmetros padrão) roda num **TQQQ sintético** montado com o Nasdaq 100 desde 1985, atravessando a bolha da internet, 2008, a Covid e 2022.

## Série sintética e validação

- Retorno diário = 3 × Nasdaq 100 − (2 × (T-bill 13 semanas + 0,3%) + 0,95%) ÷ 252; abertura/máxima/mínima = 3 × o movimento do índice desde o fechamento anterior.
- Contra o TQQQ real (4231 pregões desde 2010-02-12): correlação diária **0.9986**; retorno anual sintético 35.5% × real 38.4% (diferença -2.9% ao ano; o índice de preço não tem dividendos).
- Limites: o motor roda no fechamento diário (S1/S2 usam fechamentos diários no lugar das barras de 60 min); custos da tabela do BTG; stop de catástrofe executa no nível ou na abertura, o que for pior. Antes de 2010 não existia ETF 3x: é o que o motor TERIA feito com um instrumento assim.

## Critérios registrados antes de rodar

- **L1 proteção**: queda máxima do motor < comprar e segurar em ≥ 90% das janelas de 5 anos, nas duas metades → **APROVADA**
- **L2 eficiência**: Calmar do motor > comprar e segurar em ≥ 60% das janelas de 5 anos, nas duas metades → **REPROVADA**
- **L3 regra de volta (4%)**: Calmar > motor sem volta em ≥ 60% das janelas, nas duas metades, e queda máx. mediana < a de segurar → **APROVADA**

## Janelas de 5 anos (começo a cada 6 meses; medianas)

| Metade                      | Janelas | L1 motor protege | L2 Calmar motor > segurar | L3 volta > sem volta | Calmar com volta > segurar | Queda máx. segurar | Queda máx. motor | Queda máx. com volta | Retorno anual segurar | Motor | Com volta | Tempo no mercado (motor) | Com volta |
| --------------------------- | ------- | ---------------- | ------------------------- | -------------------- | -------------------------- | ------------------ | ---------------- | -------------------- | --------------------- | ----- | --------- | ------------------------ | --------- |
| 1986–2009 (só sintético)    | 46      | 100.0%           | 37.0%                     | 78.3%                | 47.8%                      | 91.0%              | 11.4%            | 45.8%                | 6.3%                  | -0.0% | 0.2%      | 0.9%                     | 36.8%     |
| 2010–2021 (período do TQQQ) | 24      | 100.0%           | 16.7%                     | 66.7%                | 12.5%                      | 69.9%              | 9.5%             | 40.2%                | 36.5%                 | 0.4%  | 7.7%      | 2.7%                     | 60.7%     |

Janelas de 2 anos (76): motor protege em 100.0%; Calmar melhor que segurar em 21.1%; com volta melhor que sem volta em 61.8%.

## Corrida única 1986-10-10 → 2026-12-08

|                    | Retorno total | Retorno anual | Queda máx. | Operações | Tempo no mercado |
| ------------------ | ------------- | ------------- | ---------- | --------- | ---------------- |
| Comprar e segurar  | 7878.3%       | 11.5%         | 100.0%     | 0         | 100%             |
| Motor              | -0.1%         | -0.0%         | 0.1%       | 1         | 0.0%             |
| Motor + volta (4%) | 78.9%         | 1.5%          | 52.0%      | 156       | 11.1%            |

## Episódios

| Episódio          | Período                 | Queda segurar | Queda motor | Retorno segurar | Retorno motor | Retorno com volta |
| ----------------- | ----------------------- | ------------- | ----------- | --------------- | ------------- | ----------------- |
| Bolha da internet | 2000-03-01 → 2002-12-31 | 100.0%        | 30.3%       | -99.9%          | -16.9%        | -36.2%            |
| Crise de 2008     | 2007-10-01 → 2009-06-30 | 95.1%         | 19.7%       | -85.2%          | -6.7%         | -6.7%             |
| Covid             | 2020-02-03 → 2020-12-31 | 69.9%         | 19.8%       | 82.8%           | -3.6%         | 41.1%             |
| Juros 2022        | 2021-11-01 → 2023-06-30 | 81.9%         | 9.8%        | -48.0%          | 6.2%          | -2.8%             |

## Leitura

- **Proteção confirmada em décadas**: o motor corta a queda máxima em praticamente todas as janelas, inclusive na bolha da internet, que zeraria um 3x segurado.
- **O custo da proteção é alto**: depois de sair, o motor fica fora (sem regra de volta) e perde as altas seguintes; o Calmar não supera o de segurar na maioria das janelas.
- A regra de volta (4%) passa no critério L3 (melhor que o motor parado em caixa, com queda bem menor que segurar), mas **não bate comprar e segurar em Calmar** na maioria das janelas (coluna ao lado) e contradiz o F1 de 2 anos. Ligar é decisão do usuário: troca retorno por queda menor.
- **Por que o motor quase não fica no mercado** (mediana de 1–3% do tempo nas janelas de 5 anos): num 3x, a média de 50 dias (S2), o S3 e o stop em 5 ATR ficam dentro do ruído normal; a primeira correção comum do Nasdaq já leva à saída total. A proteção vem de estar em caixa, não de escolher bem a hora de sair. Na tela, isso significa que avisos S2/S3 em ETF 3x serão frequentes.
- Não reajustar parâmetros pelo resultado; variações novas exigem registro antes de rodar.
