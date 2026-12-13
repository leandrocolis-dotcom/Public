# Estudo: um robô mais rápido melhora o resultado? (13/12/2026)

Pergunta do usuário: montar um robô dedicado (dados mais rápidos) para dar entrada e saída "ao vivo". Modo sombra.
Regras registradas no cabeçalho de `scripts/latency-study.mjs`; resultado em `data/latency-study.json`.

## Método

- 40 ativos, barras de 5 min do pregão regular, 60 pregões (Yahoo).
- Sinais: **TRD** (tendência curta de alta, o único sinal com habilidade no estudo de entrada → alvo) e **ORB** (rompimento da máxima dos 30 min iniciais, referência).
- Entrada com atraso de 0, 5, 10 e 15 min depois do sinal; saída fixa 30 min depois do sinal. Excesso sobre o sorteio do mesmo ativo e atraso. Custo ida e volta 0,193%.

## Resultado

| Sinal           | Excesso com atraso 0 | com 15 min | Inclinação  | Ganho de 15 s → 1 s   |
| --------------- | -------------------- | ---------- | ----------- | --------------------- |
| TRD (n = 869)   | +0,092%              | +0,026%    | −0,004%/min | ≈ 0,001% por operação |
| ORB (n = 1.145) | +0,020%              | +0,011%    | −0,001%/min | ≈ 0,000%              |

- Mesmo com atraso ZERO nenhum sinal supera o custo de 0,193% (p = 1,0). Não há vantagem líquida para acelerar.
- A vantagem se perde devagar com o atraso, então 15 s para 1 s vale ~0,001% por operação: ~190 vezes menos que o custo.

## Conclusão e limites

- **Dados mais rápidos não criam vantagem com os sinais atuais.** Reabrir se um sinal passar no gabarito com atraso ≥ 5 min e mostrar decaimento forte (> 0,02%/min).
- Resolução de 5 min: a perda entre 15 s e 1 s é extrapolada linearmente (suposição). Barras de 1 min só existem para ~7 dias no Yahoo, amostra pequena demais.
- TRD aqui rende +0,09% e não +0,21% do estudo anterior porque a saída é fixa em 30 min (aquele usava alvo e stop). 60 pregões, um regime de mercado.
