# Estudo: padrões de candle como confirmação de reversão (13/12/2026)

Pedido do usuário: usar a skill `ta-lib` para o motor identificar padrões e reversões antes. Modo sombra; **reprovado**.
Regras registradas no cabeçalho de `scripts/candle-reversal-study.mjs` antes de rodar; resultado em `data/candle-reversal-study.json`.

## Método

- 40 ativos, barras de 5 min do pregão regular, 60 dias (≈ 150 mil barras avaliadas), Yahoo.
- 8 padrões (4 altistas, 4 baixistas) × 2 variantes (A = sozinho; B = no extremo: mínima/máxima de 12 barras + IFR 14 ≤ 35 / ≥ 65) = 16 sinais.
- Resultado: retorno em 30 min na direção da reversão prevista, menos o sorteio do mesmo ativo (todas as barras 9h50–15h00).
- Custo ida e volta 0,193% (BTG, US$ 10 mil). Bonferroni por 16; desenvolvimento 2/3 × validação 1/3; aprovado exige os dois com n ≥ 30.

## Resultado

- **Nenhum sinal aprovado.** Todos com p Bonferroni = 1,0 e excesso de −0,3% a +0,1%, bem abaixo do custo de 0,193%.
- Altistas no extremo (variante B) pioraram: martelo −0,14%, engolfo altista −0,10% (queda continua em vez de virar). Baixistas ≈ 0.
- A maior alta isolada (estrela cadente, +0,1% na validação) tem n pequeno e não repete no desenvolvimento.

## Duas rodadas

1ª rodada: o contexto B usava o fechamento da barra do sinal, que engolfo, estrela da manhã e perfurante nunca satisfazem
(5 de 8 variantes com n = 0). Era erro de especificação, corrigido (mínima/máxima e IFR das 3 últimas barras) antes de olhar
qualquer resultado de B. Variante A idêntica nas duas rodadas (também nada aprovado).

## Limites

- Não refaz o radar de virada barra a barra: testa só se o candle prevê reversão por si (condição necessária para servir de filtro).
- 60 pregões, um regime de mercado. Não testar variantes no mesmo período; validar com pregões novos se quiser reabrir.
- Os padrões são definições simples no espírito do TA-Lib (não chamam a biblioteca em C).
