# Estudo: escadinha v3 (hora contínua + momentum) e Velocidade

> **Janela trocada no mesmo dia** para 30 min (v4), a pedido do usuário: ver `docs/ESTUDO-ESCADINHA-MEIA-HORA.md`.

Gerado por `scripts/escadinha-hora-study.mjs` em 2026-12-23. 40 ativos, 19 pregões de barras de 1 min com pré e pós (2026-11-25 a 2026-12-22). "Visto" = até 15/12 (já usado no estudo de latência); "novo" = de 2026-12-16 em diante. Custo BTG ida e volta 0,193%. Regras registradas no cabeçalho do script antes de rodar. Material educacional, não é recomendação.

## v2 (até 23/12) × v3

"Marca errada" = 🪜 aceso sem que a última hora tenha sido subida contínua com momentum, por uma régua que não é a da regra (eficiência de Kaufman ≥ 0,5 em passos de 5 min, alta acima do custo, 15 min subindo). "Falso positivo" = depois do aviso caiu 1 ATR de 5 min antes de subir 2.

| Regra | minutos acesos | marca errada (aceso) | avisos | marca errada (no aviso) | acerto | falso positivo (nº) | guarda ≥ 2/3 da alta em 30 min | excesso s/ sorteio | sobra da perna | min desde o fundo |
|---|---|---|---|---|---|---|---|---|---|---|
| v2, visto | 178028 | 87% | 1485 | 96% | 27% | 61% (904) | 32% | 0,02% (t 1,4) | 34% | 32 |
| **v3, visto** | 8136 | 7% | 406 | 6% | 29% | 59% (239) | 79% | -0,09% (t -2,8) | 21% | 64 |
| v2, novo | 76108 | 83% | 567 | 94% | 28% | 57% (326) | 41% | -0,03% (t -1,3) | 34% | 39 |
| **v3, novo** | 5177 | 7% | 195 | 4% | 38% | 56% (109) | 86% | -0,01% (t -0,3) | 25% | 64 |

## Velocidade: os 5 mais rápidos contra a média dos ativos

| Período | 30 min seguintes | 60 min seguintes | correlação de postos (30 min) |
|---|---|---|---|
| visto (14 pregões) | 0,038% (t 0,7) | 0,074% (t 0,9) | 0,017 (t 0,5) |
| novo (5 pregões) | 0,001% (t 0,0) | 0,046% (t 0,6) | -0,019 (t -0,6) |

## Sensibilidade da v3 (todo o período; informativo, a regra não muda por ela)

| Variação | avisos | marca errada (no aviso) | acerto | falso positivo (nº) | excesso | sobra |
|---|---|---|---|---|---|---|
| **v3 publicada** | 601 | 5% | 32% | 58% (348) | -0,06% (t -2,6) | 22% |
| R² ≥ 0,70 | 703 | 5% | 31% | 59% (415) | -0,06% (t -3,0) | 22% |
| R² ≥ 0,90 | 276 | 2% | 32% | 58% (161) | -0,07% (t -1,8) | 21% |
| ≥ 4 de 6 degraus | 650 | 10% | 32% | 58% (378) | -0,05% (t -2,3) | 22% |
| 6 de 6 degraus | 388 | 2% | 32% | 56% (217) | -0,06% (t -1,9) | 22% |
| recuo ≤ 25% | 444 | 0% | 29% | 61% (273) | -0,10% (t -3,7) | 19% |
| recuo ≤ 50% | 694 | 16% | 32% | 58% (400) | -0,04% (t -1,9) | 24% |
| devolveu ≤ 10% | 581 | 5% | 32% | 57% (331) | -0,06% (t -2,5) | 23% |
| devolveu ≤ 30% | 603 | 5% | 32% | 58% (350) | -0,06% (t -2,6) | 22% |
| ritmo 15 min ≥ 25% | 625 | 6% | 31% | 58% (365) | -0,06% (t -2,7) | 22% |
| ritmo 15 min ≥ 100% | 523 | 5% | 31% | 59% (308) | -0,08% (t -3,2) | 22% |
| alta ≥ 0,1% | 606 | 7% | 32% | 58% (351) | -0,06% (t -2,6) | 22% |
| alta ≥ 0,4% | 551 | 4% | 32% | 57% (316) | -0,06% (t -2,5) | 21% |

## Veredito (critérios registrados)

- H1, a 🪜 reflete subida contínua com momentum melhor que a v2: **passa**.
- H2, vantagem para comprar no aviso: **não passa**.
- H3, vantagem para comprar os mais rápidos: **não passa**.
