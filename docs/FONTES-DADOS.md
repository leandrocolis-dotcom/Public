# Fontes de dados para aferir o pêndulo (levantamento de 30/11/2026)

Pedido do usuário: para cada limite de dado apontado nos estudos (sem fluxo de ordens, sem volume no pré/pós,
pouco histórico de 5 min, VIX fora do pregão estimado), achar fontes coerentes, proxies e o que melhora a leitura.
Cada fonte foi **testada deste ambiente** em 30/11/2026. Material educacional; não é recomendação.

## O que entrou no app

| Limite                                                 | Fonte nova                                                                                                                               | Como entra                                                                                                                                                                                                                              | Ganho medido                                                                                                                                                                                   |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VIX antes da abertura era estimado (VIXY 2x ou ES −3x) | **Yahoo `^VIX` em barras de 5 min com as horas estendidas da CBOE (3:15–9:30 NY)**                                                       | `api/quotes` grava `gp`/`gt` (`vixGth`, `vixGthWindow`); `offQuote` usa antes de qualquer estimativa (`offSrc: "gth"`); fontes do pêndulo dizem "VIX real (horas estendidas)"                                                           | 60 pregões, 5h/7h/8h/9h NY: estimativa pelo VIXY errava **1,88%** em média (mediana 1,33%), pelo ES **3,07%**, repetir o fechamento 4,30%; agora o erro é zero nessa janela                    |
| Pré/pós sem volume (o Yahoo manda 0)                   | **Nasdaq `api.nasdaq.com/api/quote/X/extended-trading`**: volume CONSOLIDADO do pré/pós + últimos 100 negócios (hora, preço, quantidade) | `api/_exttape.js` → `api/yields?ext=SPY,QQQ,IWM` (cache 60 s); `assets/ext-tape.js` (puro: `parseExtended`, `tickFlow`, `tapeRead`); linha "Fita do pré/pós" embaixo do pêndulo da Início, com ⚠ quando o volume é < 1% do médio diário | Qualidade da leitura: o pêndulo do pré/pós passa a dizer se o preço que ele usa tem volume. Ganho preditivo ainda **não medido** (a Nasdaq não guarda histórico dessa fita; precisa de diário) |
| Sem fluxo de ordens / CVD                              | Mesma fita da Nasdaq: **regra do tick** (Lee–Ready sem cotação) sobre os últimos 100 negócios do pré/pós                                 | "% comprador" na linha da fita                                                                                                                                                                                                          | Estimativa; sem o livro não se sabe o agressor                                                                                                                                                 |
| Nasdaq no pêndulo pelo ETF                             | `^NDX` no pregão e `NQ=F` fora dele (já no ar)                                                                                           | `nasdaqRevHtml`, `nextHourHtml`                                                                                                                                                                                                         | Mesma variação % que o QQQ; futuro cobre a noite                                                                                                                                               |

## Disponível, testado, ainda não ligado (motivo)

| Fonte                                                                                 | Acesso                 | Profundidade                                             | Por que não entrou agora                                                                                                            |
| ------------------------------------------------------------------------------------- | ---------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Yahoo `^VIX9D`, `^VIX1D` (VIX de 9 e de 1 dia)                                        | ok                     | 5 min (60 d), 60 min desde fev/2024                      | Novo componente do bloco VIX e vol muda a nota: precisa de teste registrado em pregões novos (o histórico já foi usado nos estudos) |
| FINRA short volume diário (`cdn.finra.org/equity/regsho/daily/CNMSshvolAAAAMMDD.txt`) | ok                     | diário, por ativo                                        | Diário, não ajuda a hora seguinte; candidato ao pano de fundo                                                                       |
| Polygon/Massive (`api.polygon.io`), plano grátis                                      | responde 401 sem chave | barras de 1 min de ~2 anos (plano grátis, 5 pedidos/min) | **Precisa de chave grátis do usuário** (cadastro em polygon.io). Resolveria "só 60 pregões de 5 min"                                |
| Alpha Vantage (`alphavantage.co`)                                                     | ok com chave           | intraday 1–60 min por mês, anos para trás                | Chave grátis do usuário; limite de 25 pedidos/dia                                                                                   |

## Testado e descartado

| Fonte                                                                                  | Resultado do teste                  |
| -------------------------------------------------------------------------------------- | ----------------------------------- |
| CBOE `cdn.cboe.com/api/global/delayed_quotes/*` (futuros de VIX, VIX intraday, opções) | 403 (acesso negado) daqui           |
| CBOE put/call diário (`totalpc.csv`)                                                   | responde, mas **parou em out/2019** |
| FRED (spread de high yield)                                                            | sem resposta daqui                  |
| Stooq intraday                                                                         | sem resposta daqui                  |
| Dukascopy (ticks de índices CFD)                                                       | 503                                 |
| `^TICK` (NYSE TICK) no Yahoo                                                           | não existe                          |

## Próximos passos sugeridos (em ordem)

1. **Diário da fita do pré/pós** (gravar volume, % comprador e o que o SPY/QQQ fez até 10:30): é a única forma de
   saber se a fita prevê algo, porque a Nasdaq não guarda o histórico.
2. **Chave grátis da Polygon**: com 2 anos de barras de 1 min, refazer os estudos de assertividade e da próxima hora
   com 30× mais dados (resolve a amostra curta).
3. **VIX9D ÷ VIX** como componente do bloco VIX e vol, testado só em pregões novos.
