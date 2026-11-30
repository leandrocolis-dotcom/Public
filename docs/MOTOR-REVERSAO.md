# Motor de risco de reversão profunda (30/11/2026, modo sombra)

Pedido do usuário, a partir do "Reversal Risk Engine" sugerido pelo GPT: separar "perdeu força" de "está virando"
na tendência do dia. Código puro em `assets/reversal-risk.js` (`reversalRisk`, `reversalLine`), testes em
`tests/reversal-risk.test.js`, estudo em `scripts/reversal-risk-study.mjs` → `docs/ESTUDO-REVERSAO-PROFUNDA.md`.

## Onde aparece

- **Carteira › Duplas L/S**: linha "Reversão (sombra)" em cada dupla, medida na ponta de alta (barras de 5 min dela).
- **Carteira › Long & Short**: bloco "Risco de reversão (sombra)" por subjacente (no modo simples, só risco médio ou
  mais). Só leitura: **não gera ordem nem aviso** e não muda regra nenhuma.

## Como lê

Tendência = eficiência direcional (Kaufman) ≥ 0,30 na última hora (12 barras de 5 min), sem as 2 barras mais novas.
Sem tendência, não há o que reverter. Com tendência, 7 sinais de 0 a 1, pesos registrados antes do estudo:

| Sinal                                                                      | Peso | Dado usado        |
| -------------------------------------------------------------------------- | ---: | ----------------- |
| Varrida de liquidez (rompe a máxima/mínima da hora e volta)                |   20 | OHLC              |
| Perdeu a VWAP (2 fechamentos do outro lado)                                |   20 | OHLC + volume     |
| Pressão divergente (CVD estimado: posição do fechamento na barra × volume) |   15 | só pregão regular |
| Absorção (volume ≥ 2× a mediana sem o preço andar)                         |   15 | só pregão regular |
| Quebra de estrutura (fecha além do último fundo/topo da hora)              |   10 | OHLC              |
| Eficiência caindo (metade da anterior)                                     |   10 | OHLC              |
| Volatilidade sem avanço                                                    |   10 | OHLC              |

Nota 0–100 = média ponderada dos sinais medidos (sem volume, os dois de volume saem e os pesos se redistribuem).
Níveis: baixo < 30 ≤ médio < 55 ≤ alto; **virada confirmada** = ≥ 75 com VWAP perdida e estrutura quebrada.

## O que não temos

- **Fita de negócios / CVD real / livro de ofertas**: o Yahoo não informa o agressor. Usamos estimativas por barra.
- **Volume no pré/pós**: o Yahoo manda 0; o motor roda só com preço nessas horas.
- **Histórico de 5 min**: no máximo 60 pregões no Yahoo.

## Resultado do estudo (30/11/2026)

**Reprovado** pelas regras registradas (poucos pontos "alto": 7 no teste). Sinais isolados que destoaram no teste:
quebra de estrutura (virou em 55% vs 31%) e perda da VWAP (50% vs 33%); varrida e eficiência caindo não ajudaram.
Não ajustar pesos pelo resultado (superajuste). Hipótese nova para testar adiante, registrada aqui: **VWAP perdida +
estrutura quebrada** juntas, avaliada em pregões futuros (dados novos), antes de virar aviso. Rodar de novo:
`node scripts/reversal-risk-study.mjs`.

Material educacional; não é recomendação de investimento.

## No pêndulo da Início (30/11/2026)

Linha "Nasdaq (QQQ) · tendência de … · risco de reversão …" embaixo do radar de virada (`nasdaqRevHtml` em
`assets/reversal-view.js`). Quando o radar do pêndulo está em ⚠/‼ apontando a mesma volta e o QQQ tem risco
médio ou mais, aparece "⚠ radar do pêndulo concorda". Só leitura: não entra na nota, não gera aviso.
Hipótese registrada para testar com pregões novos: radar ⚠/‼ + QQQ com VWAP perdida e estrutura quebrada.

## Nasdaq com mais peso no pêndulo (30/11/2026, pedido do usuário)

Dentro do grupo EUA (Bolsas), Nasdaq 100 pesa 2 (25% S&P, 50% Nasdaq, 25% Russell); campo `peso` em `RATIOS`
(`assets/dash.js`), usado por `moveStats` e pelo peso de cada razão na intensidade. Medido em 40 pregões de 5 min
(a cada 15 min, nota |≥ 5|): coerência com o QQQ 84,8% → 85,3%, ρ 0,783 → 0,787; com o SPY sem mudança
(89,9% → 90,0%); acerto da direção nos 60 min seguintes ~52% nos dois (o pêndulo descreve, não prevê).
