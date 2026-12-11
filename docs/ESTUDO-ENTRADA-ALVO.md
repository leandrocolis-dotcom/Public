# Estudo: entrar cedo e sair no alvo no mesmo dia (11/12/2026)

Pedido do usuário: testar se dá para decidir investimento pelas indicações do app, com a estratégia "identificar a tendência cedo, entrar com valor grande e sair no intraday ao bater um lucro". Script `scripts/intraday-tp-study.mjs` (regras registradas no cabeçalho antes de rodar) → `data/intraday-tp-study.json`. Modo sombra: nada mudou na tela nem nos avisos.

**Dados:** 40 ativos dos EUA (20 do estudo do IFR + 20 voláteis/alavancados), 55 pregões (23/09 a 10/12/2026), barras de 5 min do Yahoo. O motor do app foi refeito barra a barra, sem olhar o futuro. Entrada no fechamento da barra do sinal (9h35–15h00 de NY). Saída por alvo de +0,25/0,5/1/2%, stop de −0,25/0,5/1% ou sem stop, ou no fechamento das 16h. São 96 combinações de sinal e saída, com correção de Bonferroni; desenvolvimento nos 2/3 iniciais e validação no 1/3 final. Custo BTG com US$ 10.000: 0,19% ida e volta.

## Melhor saída de cada sinal

| Sinal                                            | Melhor saída        | Operações | Acerto líq. | Bruto/op. | Ganho sobre o sorteio | Habilidade real?                               | Líquido/op. | Líquido dev / val |
| ------------------------------------------------ | ------------------- | --------- | ----------- | --------- | --------------------- | ---------------------------------------------- | ----------- | ----------------- |
| BUY "O que fazer" = Comprar                      | TP 0,25% · SL 0,25% | 4974      | 45%         | −0,02%    | +0,01%                | não                                            | −0,21%      | −0,20% / −0,24%   |
| ENT ✅ entrada                                   | TP 0,25% · SL 0,25% | 2111      | 42%         | −0,03%    | −0,01%                | não                                            | −0,22%      | −0,22% / −0,24%   |
| HOT divergência forte                            | TP 0,5% · SL 0,25%  | 2532      | 28%         | −0,03%    | 0,00%                 | não                                            | −0,22%      | −0,22% / −0,23%   |
| R70 nota ≥ 70                                    | TP 0,5% · SL 0,25%  | 4879      | 29%         | −0,02%    | 0,00%                 | não                                            | −0,22%      | −0,20% / −0,25%   |
| TRD tendência curta de alta                      | TP 2% · sem stop    | 606       | 39%         | +0,08%    | +0,21%                | **sim** (p 2,5e-6; mesma direção em dev e val) | −0,11%      | −0,13% / −0,06%   |
| ORB rompimento da máxima dos 30 min (referência) | TP 2% · SL 0,25%    | 1862      | 17%         | −0,01%    | +0,03%                | não                                            | −0,20%      | −0,22% / −0,16%   |

Nenhuma combinação foi **aprovada** (critério: lucro líquido > 0 e ganho sobre o sorteio > custo, no desenvolvimento e na validação).

## Leitura

- **Os sinais do IFR (Comprar, ✅, divergência e nota) não preveem nada.** Ficam iguais ao sorteio em todas as 16 saídas. Não servem como gatilho de compra.
- **Só a "tendência curta" (TRD, o mesmo sinal aprovado em `docs/ESTUDO-TENDENCIA-CURTA.md`) tem habilidade real.** Ganha 0,1–0,2% por operação sobre uma entrada sorteada, tanto no desenvolvimento quanto na validação, e funciona melhor deixando correr (alvo de 2%, sem stop curto). Mesmo assim o líquido ficou negativo. Neste período a entrada sorteada perdia em média −0,13% bruto até o fim do dia, por queda intradiária, e o ganho do sinal não cobriu o custo de US$ 10.000.
- **Com valor grande o custo cai** (corretagem fixa): 0,07% em US$ 50 mil e 0,06% em US$ 100 mil. Com US$ 100 mil, o TRD com alvo de 2% daria **+0,03% por operação** (+0,01% no desenvolvimento, +0,07% na validação). Isso é margem de ruído, não vantagem utilizável. Spread real em lote grande e no pré/pós pode zerar.
- **Alvo pequeno com stop pequeno é o pior formato.** O stop de 0,25% em 5 min é ruído e é acionado na maioria das vezes.
- **Limites:** só 55 pregões e um único regime de mercado (queda intradiária). Ativos escolhidos de antemão. A máquina de estados roda sem pré/pós.

## Veredito

**Não tomar decisão de investimento pelas indicações do IFR.** A única peça com sinal estatístico (tendência curta) ainda não paga o custo de forma confiável. Ela só vale ser acompanhada nos diários (`trend-journal`) com pregões novos e em outro regime antes de qualquer uso com dinheiro. Não ajustar parâmetros pelo resultado deste estudo (superajuste).
