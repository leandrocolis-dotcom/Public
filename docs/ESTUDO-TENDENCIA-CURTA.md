# Estudo: identificador de tendência curta (intraday) — 30/11/2026

Pedido do usuário: identificar tendências curtas para day trade na Watchlist. Módulo `assets/trend-id.js` (puro),
estudo `scripts/trend-study.mjs` → `data/trend-study.json`, colunas "Tendência (5 min)" e "t · VR" na Watchlist.
Modo sombra; não gera ordem nem aviso. Material educacional, não é recomendação de investimento.

## O que a literatura usa para separar tendência de ruído

- **Razão de variância (Lo & MacKinlay, 1988)**: VR(q) = Var(retorno de q barras) ÷ (q × Var(1 barra)). Passeio
  aleatório → VR ≈ 1; retornos que se reforçam (momento) → VR > 1; vai e volta (reversão à média) → VR < 1.
- **Expoente de Hurst (R/S)**: H > 0,5 persistente, < 0,5 antipersistente. Instável em janelas curtas (36 barras):
  só exibido no módulo, fora da regra.
- **t da inclinação de ln(preço) (MQO)**: direção e se ela é estatisticamente diferente de zero.
- **Eficiência de Kaufman**: deslocamento ÷ caminho (calculada, fora da regra).
- Sinal de tempo ("time-series momentum", Moskowitz-Ooi-Pedersen) funciona melhor quando a série mostra
  persistência; por isso a regra exige as duas coisas: direção firme **e** VR > 1.

## Regras registradas antes de rodar

- Janela: últimas 36 barras de 5 min (3 h) **do pregão de hoje**; leitura a cada 30 min das 10:30 às 15:00 de NY.
- Regime: "tendência" se |t| ≥ 2 e VR(6) ≥ 1,1; "reversão" se VR ≤ 0,9; senão "aleatório".
- T1: na tendência, aposta na continuação por 60 min. T2: na reversão, aposta contra a última hora.
- Custo 0,10% ida e volta. Referência: a mesma aposta em 20 horas sorteadas do mesmo ativo.
- Aprova se ganho − referência > 0,05 p.p., bootstrap por pregão p < 0,025 (Bonferroni, 2 regras), positivo nas duas
  metades e ≥ 150 operações.

## Resultado (watchlist do usuário, 60 pregões de barras de 5 min do Yahoo)

| Regra                         | n      | Líquido/op. | Ganho sobre o sorteio | p     | 1ª metade | 2ª metade | Acerto | Resultado    |
| ----------------------------- | ------ | ----------- | --------------------- | ----- | --------- | --------- | ------ | ------------ |
| T1 seguir a tendência         | 3.194  | +0,125%     | **+0,234 p.p.**       | 0,003 | +0,128    | +0,329    | 47,9%  | **aprovada** |
| T2 apostar contra na reversão | 16.123 | −0,162%     | −0,058 p.p.           | 0,997 | −0,050    | −0,067    | 38,9%  | reprovada    |

Leitura: quando a série das últimas 3 h tem direção firme **e** persistência, os 60 min seguintes tendem a continuar.
O acerto é < 50%: a vantagem vem de os ganhos serem maiores que as perdas (cauda de continuação), então exige stop
e disciplina de saída. A "reversão" (VR < 1) não é sinal de virada: apostar contra perdeu.

## Limites

- Só 60 pregões (máximo do Yahoo em 5 min) e um período de mercado; a 2ª metade puxa o resultado. Validar com
  pregões novos antes de usar dinheiro de verdade; não reajustar os limites pelo resultado (superajuste).
- Lista concentrada em tech/alavancados: ativos correlacionados → as operações não são independentes (o bootstrap
  por pregão cobre parte disso).
- Antes de 12:30 de NY não há 3 h de pregão: a coluna mostra "faltam X h". Pré/pós ficam fora (sem volume confiável).

## Diário de validação (pregões novos)

`scripts/trend-journal.mjs` (passo do workflow `train-model.yml`, 1x por dia útil, ~30 s) refaz as mesmas regras só em
pregões **depois de 25/11/2026**, encerrados, e nunca reescreve um dia gravado → `data/trend-journal.json`
(`T1`/`T2`: operações, ganho sobre o sorteio, acerto). Veredito só com ≥ 20 pregões novos: "confirma" se o ganho
de T1 sobre o sorteio continuar > 0,05 p.p.; senão "não confirma". Revisar a partir de janeiro de 2027.
