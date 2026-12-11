# Estudo: swing de 2 a 5 pregões pelo IFR 2 diário

Gerado por `scripts/ifr2-swing-study.mjs` em 2026-12-11. Regras registradas no cabeçalho do script ANTES de rodar (research do IFR, 11/12/2026). Modo sombra: não gera ordem.

Regra: IFR 2 diário < 10 (R1) ou < 5 (R2) com fechamento acima da MM200 → compra no fechamento; sai no 1º fechamento acima da MM5 ou no 5º pregão; sem stop; só ativos com preço > US$ 5 e giro ≥ US$ 10 mi. Excesso = contra 20 entradas sorteadas no mesmo ativo, acima da MM200, com a mesma posse; significância por data de entrada. Custo BTG numa posição de US$ 10 mil.

## R1 (IFR 2 < 10) — **reprovada**

Período 2025-09-03 a 2026-12-08; validação a partir de 2026-07-14.

| Amostra | Operações | Datas | Pregões | Bruto/op. | Custo | Líquido/op. | Acerto líq. | Excesso s/ sorteio | t | p |
|---|---|---|---|---|---|---|---|---|---|---|
| Tudo | 7278 | 302 | 3.3 | 0.49% | 0.15% | 0.33% | 62% | −0.05% | -0.32 | 0.6258 |
| Desenvolvimento | 4946 | 201 | 3.3 | 0.58% | 0.15% | 0.42% | 63% | −0.00% | -0.02 | 0.5065 |
| Validação | 2332 | 101 | 3.4 | 0.29% | 0.15% | 0.14% | 60% | −0.14% | -0.48 | 0.6830 |

## R2 (IFR 2 < 5) — **reprovada**

Período 2025-09-22 a 2026-12-04; validação a partir de 2026-07-15.

| Amostra | Operações | Datas | Pregões | Bruto/op. | Custo | Líquido/op. | Acerto líq. | Excesso s/ sorteio | t | p |
|---|---|---|---|---|---|---|---|---|---|---|
| Tudo | 3766 | 287 | 3.3 | 0.70% | 0.15% | 0.55% | 64% | −0.01% | -0.04 | 0.5157 |
| Desenvolvimento | 2566 | 191 | 3.3 | 0.70% | 0.15% | 0.55% | 65% | 0.16% | 0.75 | 0.2275 |
| Validação | 1200 | 96 | 3.4 | 0.70% | 0.15% | 0.54% | 62% | −0.33% | -1.01 | 0.8432 |

## Como ler

- Aprovada = validação com excesso > 0 e p < 0,025 (Bonferroni de 2 regras), desenvolvimento também > 0 e líquido médio > 0 na validação (mínimo 100 operações).
- Reprovada não apaga a coluna Swing da tela: ela fica em modo sombra para acompanhar pregões novos. Não reajustar os limites pelo resultado.
- Limitação: ~2 anos de base (a MM200 consome 200 pregões, sobram ~1,2 ano de sinais); ativos de hoje (viés de sobrevivência).
