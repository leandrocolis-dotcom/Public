# Estudo: latência da escadinha (aviso cedo × falso positivo)

Gerado por `scripts/escadinha-study.mjs` em 2026-12-15. 40 ativos, 20 pregões de barras de 1 min com pré e pós (Yahoo guarda só 30 dias de 1 min). Desenvolvimento 2026-11-17…2026-12-04, validação 2026-12-07…2026-12-15. Custo BTG ida e volta 0.193%. Regras registradas no cabeçalho do script antes de rodar. Material educacional, não é recomendação.

**Como ler.** "Acerto" = depois do aviso o preço bateu +2 ATR de 5 min antes de −1 ATR (prazo 120 min). "Falso positivo" = bateu o stop antes. "Sobra" = quanto da perna de alta (zigue-zague ≥ 2 ATR) ainda faltava quando o aviso saiu: 100% = no fundo, 0% = no topo, negativo = depois do topo. Para empatar com alvo 2 × stop 1 é preciso acerto ≈ 33% + custo.

## Atraso de ponta a ponta (da condição ao celular)

| Etapa | Antes (v1) | Agora (v2 = E1+Fm) |
|---|---|---|
| Regra | ≥ 7 de 9 janelas (1 min a 5 h) + 5 min a 1 h: liga ~50 min depois do fundo, ~20% da perna restando | 1, 5, 15 e 30 min + QQQ a favor: ~1/3 da perna restando |
| Leitura | só no fechamento da barra de 5 min (espera média 2,5 min, até 5 min) | a cada minuto, barra de 1 min fechada |
| Publicação do Yahoo | barra de 5 min, push esperava até o segundo 20 | barra de 1 min aparece ~1 s depois da virada (medido em 15/12/2026); push busca no segundo 4 |
| Cache da função push | 60 s nas barras de 1 min (podia atrasar 1 minuto) | 15 s |
| App aberto | a cada 15 s (barras de 5 min) | a cada 15 s (barras de 1 min, vencem a cada minuto) |
| Total depois que a condição aparece | ~2,5–5,5 min (+ o atraso da regra) | ~5–15 s no push (+ entrega do sistema) |

## Validação (decide)

| Regra | avisos | acerto (alvo 2 ATR antes do stop 1 ATR) | falso positivo (stop antes) | líquido médio | excesso s/ sorteio | t | sobra mediana da perna | avisos cedo (sobra ≥ 50%) | tarde (≤ 25%) | min desde o fundo | pernas ≥ 4 ATR pegas antes da metade |
|---|---|---|---|---|---|---|---|---|---|---|---|
| E1 | 2256 | 25.4% | 62.8% | -0.24% | -0.03% | -2.7 | 31% | 34% | 45% | 45 | 41% |
| E1+Fm | 1341 | 28.2% | 59.4% | -0.20% | 0.01% | 1.0 | 34% | 36% | 42% | 39 | 27% |
| E2 | 506 | 24.7% | 64.4% | -0.24% | -0.02% | -0.8 | 31% | 27% | 41% | 35 | 9% |
| E2+Fm | 349 | 23.8% | 63.9% | -0.24% | -0.03% | -0.7 | 30% | 24% | 41% | 32 | 5% |
| E3 | 911 | 26.2% | 62.8% | -0.23% | -0.05% | -2.7 | 21% | 15% | 55% | 47 | 14% |
| E3+Fm | 687 | 25.9% | 62.7% | -0.23% | -0.04% | -1.8 | 21% | 13% | 55% | 50 | 10% |
| E4 | 2177 | 24.4% | 63.3% | -0.25% | -0.04% | -4.0 | 27% | 27% | 48% | 50 | 37% |
| E4+Fm | 1422 | 26.5% | 60.5% | -0.22% | -0.01% | -0.7 | 29% | 29% | 46% | 47 | 26% |
| R0 | 1488 | 24.0% | 59.8% | -0.23% | -0.04% | -3.3 | 22% | 22% | 53% | 50 | 25% |
| R0 (produção: 1 por sessão) | 711 | 25.9% | 61.9% | -0.22% | -0.02% | -0.9 | 20% | 19% | 56% | 54 | 25% |
| R0+Fm | 1043 | 25.5% | 59.1% | -0.21% | -0.02% | -1.1 | 22% | 23% | 53% | 46 | 19% |
| R0m | 1660 | 25.2% | 61.1% | -0.22% | -0.03% | -2.7 | 24% | 23% | 51% | 50 | 28% |
| R0m+Fm | 1113 | 26.6% | 59.3% | -0.20% | -0.01% | -0.5 | 24% | 23% | 51% | 48 | 20% |

## Desenvolvimento

| Regra | avisos | acerto (alvo 2 ATR antes do stop 1 ATR) | falso positivo (stop antes) | líquido médio | excesso s/ sorteio | t | sobra mediana da perna | avisos cedo (sobra ≥ 50%) | tarde (≤ 25%) | min desde o fundo | pernas ≥ 4 ATR pegas antes da metade |
|---|---|---|---|---|---|---|---|---|---|---|---|
| E1 | 4180 | 24.2% | 62.7% | -0.23% | -0.03% | -2.8 | 30% | 32% | 46% | 40 | 39% |
| E1+Fm | 2484 | 26.0% | 60.7% | -0.20% | -0.00% | -0.1 | 31% | 34% | 45% | 39 | 26% |
| E2 | 468 | 25.9% | 63.5% | -0.19% | -0.09% | -2.4 | 26% | 24% | 47% | 49 | 5% |
| E2+Fm | 357 | 26.1% | 63.3% | -0.17% | -0.09% | -2.1 | 26% | 25% | 47% | 50 | 4% |
| E3 | 1782 | 24.8% | 64.5% | -0.24% | -0.09% | -6.1 | 20% | 16% | 57% | 42 | 15% |
| E3+Fm | 1402 | 24.5% | 64.8% | -0.24% | -0.09% | -5.3 | 19% | 16% | 57% | 43 | 12% |
| E4 | 3888 | 24.2% | 62.9% | -0.22% | -0.03% | -2.7 | 27% | 27% | 48% | 45 | 38% |
| E4+Fm | 2533 | 25.9% | 60.5% | -0.19% | 0.01% | 0.4 | 28% | 28% | 47% | 44 | 27% |
| R0 | 2649 | 22.8% | 61.0% | -0.22% | -0.07% | -6.0 | 22% | 23% | 52% | 48 | 25% |
| R0 (produção: 1 por sessão) | 1236 | 25.0% | 62.5% | -0.21% | -0.04% | -2.2 | 22% | 22% | 53% | 47 | 25% |
| R0+Fm | 1903 | 22.8% | 60.4% | -0.22% | -0.06% | -4.4 | 23% | 22% | 52% | 49 | 18% |
| R0m | 3029 | 22.0% | 63.6% | -0.24% | -0.08% | -7.1 | 23% | 23% | 53% | 48 | 28% |
| R0m+Fm | 2059 | 22.3% | 63.0% | -0.22% | -0.07% | -5.3 | 23% | 22% | 52% | 48 | 19% |

## Todo o período

| Regra | avisos | acerto (alvo 2 ATR antes do stop 1 ATR) | falso positivo (stop antes) | líquido médio | excesso s/ sorteio | t | sobra mediana da perna | avisos cedo (sobra ≥ 50%) | tarde (≤ 25%) | min desde o fundo | pernas ≥ 4 ATR pegas antes da metade |
|---|---|---|---|---|---|---|---|---|---|---|---|
| E1 | 6436 | 24.7% | 62.7% | -0.23% | -0.03% | -3.8 | 30% | 33% | 46% | 42 | 40% |
| E1+Fm | 3825 | 26.7% | 60.3% | -0.20% | 0.00% | 0.4 | 32% | 34% | 44% | 39 | 27% |
| E2 | 974 | 25.3% | 64.0% | -0.21% | -0.06% | -2.3 | 29% | 26% | 44% | 42 | 6% |
| E2+Fm | 706 | 24.9% | 63.6% | -0.21% | -0.06% | -2.1 | 28% | 25% | 44% | 41 | 4% |
| E3 | 2693 | 25.3% | 63.9% | -0.24% | -0.08% | -6.7 | 20% | 16% | 56% | 43 | 15% |
| E3+Fm | 2089 | 25.0% | 64.1% | -0.23% | -0.08% | -5.5 | 20% | 15% | 57% | 46 | 11% |
| E4 | 6065 | 24.3% | 63.1% | -0.23% | -0.03% | -4.4 | 27% | 27% | 48% | 46 | 38% |
| E4+Fm | 3955 | 26.1% | 60.5% | -0.20% | 0.00% | 0.0 | 28% | 28% | 46% | 45 | 27% |
| R0 | 4137 | 23.2% | 60.6% | -0.23% | -0.06% | -6.8 | 22% | 23% | 53% | 49 | 25% |
| R0 (produção: 1 por sessão) | 1947 | 25.3% | 62.3% | -0.21% | -0.03% | -2.3 | 21% | 21% | 54% | 49 | 25% |
| R0+Fm | 2946 | 23.7% | 59.9% | -0.21% | -0.04% | -4.2 | 23% | 23% | 52% | 48 | 19% |
| R0m | 4689 | 23.1% | 62.7% | -0.23% | -0.06% | -7.5 | 23% | 23% | 52% | 49 | 28% |
| R0m+Fm | 3172 | 23.8% | 61.7% | -0.22% | -0.05% | -4.7 | 24% | 23% | 52% | 48 | 19% |

## Veredito (sobra maior, acerto ≥ e excesso ≥ os de R0 e da produção, no desenvolvimento E na validação)

- R0+Fm: não passa
- E1: não passa
- E1+Fm: **passa**
- E4: não passa
- E4+Fm: **passa**
- E3: não passa
- E3+Fm: não passa
- R0m: não passa
- R0m+Fm: não passa
- E2: não passa
- E2+Fm: não passa

**Escolhida: E1+Fm** (maior sobra entre as que passam). Nenhuma regra passa do custo: acerto abaixo do empate (~33% + custo) e excesso sobre o sorteio ≈ 0. A troca reduz o atraso sem piorar o falso positivo; não cria vantagem para operar.
