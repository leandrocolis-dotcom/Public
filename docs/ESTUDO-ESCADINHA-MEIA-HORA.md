# Estudo: escadinha v4 (30 min contínuos) contra a v3 (60 min)

Gerado por `scripts/escadinha-meia-hora-study.mjs` em 2026-12-23. 40 ativos, 19 pregões de barras de 1 min com pré e pós (2026-11-25 a 2026-12-22). "Visto" = até 15/12; "novo" = de 16/12 em diante. Custo BTG ida e volta 0,193%. Regras registradas no cabeçalho do script antes de rodar. Material educacional, não é recomendação.

"Marca errada" = 🪜 aceso sem subida contínua com momentum nos últimos 30 (ou 60) min, por uma régua que não é a da regra (eficiência de Kaufman ≥ 0,5 em passos de 5 min, alta acima do custo, 15 min subindo). "Falso positivo" = depois do aviso caiu 1 ATR de 5 min antes de subir 2.

## Por período

| Regra | minutos acesos | marca errada em 30 min | marca errada em 60 min | avisos | acerto | falso positivo (nº) | guarda ≥ 2/3 da alta de 30 min | excesso s/ sorteio | sobra da perna | min desde o fundo |
|---|---|---|---|---|---|---|---|---|---|---|
| v2 (qualquer alta), visto | 178028 | 71% | 87% | 1485 | 27% | 61% (904) | 58% | 0,02% (t 1,4) | 34% | 32 |
| v3 (60 min), visto | 8136 | 26% | 7% | 406 | 29% | 59% (239) | 69% | -0,09% (t -2,8) | 21% | 64 |
| **v4 (30 min)**, visto | 13128 | 2% | 54% | 764 | 22% | 64% (489) | 71% | -0,08% (t -3,9) | 21% | 45 |
| v2 (qualquer alta), novo | 76108 | 69% | 83% | 567 | 28% | 57% (326) | 60% | -0,03% (t -1,3) | 34% | 39 |
| v3 (60 min), novo | 5177 | 23% | 7% | 195 | 38% | 56% (109) | 77% | -0,01% (t -0,3) | 25% | 64 |
| **v4 (30 min)**, novo | 6408 | 2% | 43% | 313 | 30% | 58% (180) | 73% | -0,03% (t -1,0) | 25% | 53 |

## Todo o período

| Regra | avisos | acerto | falso positivo (nº) | guarda ≥ 2/3 da alta de 30 min | excesso | sobra | min desde o fundo |
|---|---|---|---|---|---|---|---|
| v2 (qualquer alta) | 2052 | 27% | 60% (1230) | 59% | 0,01% (t 0,6) | 34% | 33 |
| v3 (60 min) | 601 | 32% | 58% (348) | 72% | -0,06% (t -2,6) | 22% | 64 |
| **v4 (30 min)** | 1077 | 24% | 62% (669) | 72% | -0,06% (t -3,9) | 22% | 47 |

## Veredito (critérios registrados)

- E1, a 🪜 reflete 30 min de subida contínua (marca errada ≤ 15%): **passa**.
- E2, avisa mais cedo e com mais perna pela frente que a v3: **não passa**.
- E3, falso positivo por aviso não piora mais de 3 pontos: **não passa**.
- E4, vantagem para comprar no aviso: **não passa**.
