# Estudo retroativo do aprendizado (prévia)

> Gerado por `scripts/retro-study.mjs` em 26/12/2026. Reproduzir: `node scripts/retro-study.mjs --syms=...`.
> É **prévia**: as regras foram escolhidas olhando esses anos, então o resultado é otimista. Não aprova nada no modelo
> real, que só aprende com o diário fora da amostra. Material educacional; não é recomendação de investimento.

## Amostra

- Período avaliado: **09/01/2018 a 24/12/2026** (2253 pregões; histórico de 10y, com ~1 ano de aquecimento).
- **280 ativos**: os ETFs do Pêndulo e a carteira (ANTO, CIBR, BITX, ANTT).
- **208.659 gatilhos encerrados** (Decisão do trader a cada 5 pregões, sinais de curto prazo e níveis), um por ativo e lógica a cada 5 pregões, como no diário real.
- Medida: resultado em R (stop de 2,5 ATR, 0,05% de custo por perna, entrada no fechamento do dia do gatilho), no horizonte da lógica (decisões 20 pregões; sinais e níveis 5), em **excesso sobre a média do universo** no mesmo dia. Regime: S&P acima/abaixo da média de 200 dias (417 dias em baixa).
- Decisão do trader sem fundamentos (não há fundamentos antigos) e sem o regime macro do dia.

## Lógicas que mandam operar

| Lógica | Dias | Acerto (regra antiga) | Excesso em R (faixa 90%) | Alta / baixa | Regra antiga | Regra nova |
|---|---:|---:|---:|---:|---|---|
| sig:stretched:sell | 774 | 50% | −0,00 (−0,06 a +0,05) | −0,01 / +0,02 (118 d) | Eliminada | Eliminada |
| sig:breakdown:sell | 2092 | 49% | −0,01 (−0,03 a +0,01) | −0,01 / −0,02 (369 d) | Eliminada | Eliminada |
| sig:lost200:sell | 1748 | 49% | −0,01 (−0,04 a +0,01) | −0,01 / −0,03 (337 d) | Eliminada | Eliminada |
| level:res:buy | 1952 | 47% | −0,02 (−0,04 a +0,01) | −0,01 / −0,05 (302 d) | Eliminada | Eliminada |
| sig:pullback10:buy | 1954 | 47% | −0,02 (−0,04 a +0,00) | −0,01 / −0,04 (321 d) | Eliminada | Eliminada |
| dec:buy-part:buy | 1467 | 46% | −0,02 (−0,06 a +0,02) | +0,01 / −0,15 (213 d) | Eliminada | Eliminada |
| dec:reduce:sell | 1364 | 45% | −0,02 (−0,06 a +0,02) | −0,00 / −0,09 (242 d) | Eliminada | Eliminada |
| dec:sell:sell | 1244 | 46% | −0,02 (−0,06 a +0,02) | +0,03 / −0,19 (272 d) | Eliminada | Eliminada |
| level:stop:sell | 1816 | 45% | −0,02 (−0,04 a −0,00) | −0,03 / +0,00 (337 d) | Eliminada | Eliminada |
| level:sup:buy | 833 | 48% | −0,03 (−0,06 a +0,01) | −0,02 / −0,09 (80 d) | Eliminada | Eliminada |
| dec:buy:buy | 1454 | 46% | −0,03 (−0,07 a +0,01) | +0,02 / −0,36 (168 d) | Eliminada | Eliminada |
| sig:dip:buy | 564 | 49% | −0,03 (−0,08 a +0,01) | −0,01 / −0,15 (73 d) | Eliminada | Eliminada |
| sig:rally_down:sell | 1776 | 48% | −0,03 (−0,06 a −0,01) | −0,02 / −0,09 (307 d) | Eliminada | Eliminada |
| sig:reversal:buy | 915 | 47% | −0,03 (−0,07 a +0,00) | −0,03 / −0,04 (150 d) | Eliminada | Eliminada |
| level:res:sell | 286 | 38% | −0,08 (−0,14 a −0,01) | −0,08 / −0,08 (63 d) | Eliminada | Eliminada |

## Lógicas de "esperar" (seguem pelo aproveitamento)

| Lógica | Dias | Aproveitamento | Status |
|---|---:|---:|---|
| level:sup:wait | 2234 | 76% | Aprovada |
| dec:wait:wait | 1383 | 76% | Aprovada |
| level:res:wait | 2222 | 77% | Aprovada |
| level:stop:wait | 57 | 74% | Aprovada |

## O filtro de vantagem funcionou?

| Grupo | Excesso em R por dia | Dias |
|---|---:|---:|
| Bloqueadas pelo filtro | −0,07 | 1466 |
| Liberadas | +0,01 | 1789 |
| Nota A | −0,06 | 1005 |
| Nota B | −0,03 | 1343 |
| Nota C | +0,08 | 1172 |
| Nota D | −0,07 | 1466 |

## Pesos da Decisão do trader (correlação com o excesso em 20 pregões)

- tech: 0,004 (79876 decisões)
- fund: – (0 decisões)
- market: -0,006 (79876 decisões)
- history: -0,025 (79876 decisões)

## Leitura

1. **Só uma lógica que manda operar teve vantagem estatística sobre o universo: "Reduzir" da Decisão do trader** (+0,10R por dia em 487 dias, aprovada na correção de testes múltiplos depois da correção do risco mínimo de 09/10/2026). Ela se repetiu em todos os universos testados: setores (+0,11R), backfill (+0,37R) e universo de 508 ativos (+0,06R). Todas as outras ficaram perto de zero ou negativas, o que confirma a literatura (Park e Irwin): regras técnicas isoladas em ETFs líquidos têm vantagem pequena ou nula depois de custos e da "maré do mercado".
2. **"Comprar em partes / no recuo" foi a pior decisão (−0,19R por dia, 508 dias), e ainda pior no regime de baixa (−0,28R).** Comprar o recuo de um ativo que não está forte perde para a média do universo. A pesquisa aponta o mesmo: comprar força (momentum) funciona melhor que comprar fraqueza. **Candidata a revisão na aba Decisões**, mas só com ordem do usuário (o modelo segue em modo sombra).
3. **As lógicas de "esperar" são as únicas aprovadas** (aproveitamento de 72% a 75%). Esperar perto de piso, teto e stop quase sempre "não custou". O critério delas é mais fácil de bater, então isso indica mais disciplina do que vantagem.
4. **A regra antiga eliminava tudo o que manda operar pelo acerto** (40% a 54%), inclusive lógicas com excesso positivo, como "Reduzir", com 40% de acerto e +0,09R. A regra nova as mantém em avaliação: o acerto sozinho engana.
5. **O filtro de vantagem ajuda pouco.** As decisões bloqueadas renderam menos que as liberadas (−0,10R × −0,03R), na direção certa. Já as notas não ordenam bem o resultado: A ficou em −0,02R, B em −0,10R e C em +0,21R. Expectativa passada positiva no próprio ativo (nota A/B) **não previu** resultado melhor. A nota C (pouca amostra, mais comum nos primeiros anos do teste) foi a melhor, o que sugere efeito do período, não do filtro. **Recomendação:** manter o bloqueio por expectativa negativa (D), que separa na direção certa, e não tratar A como "sinal forte". O diário real vai confirmar ou derrubar isso fora da amostra.
6. **Os pesos da Decisão do trader quase não importam.** A correlação de cada parte com o excesso é próxima de zero (técnica +0,004; mercado e situações parecidas ≈ 0 ou negativas). Ajustar os pesos não deve trazer ganho relevante; o que pode trazer é trocar o que entra na decisão (ex.: momentum de 12 meses, que tem evidência).
7. **Regime:** a maioria das lógicas piora no regime de baixa (ex.: "Comprar em partes", "Recuo de 10 dias", "Resistência → comprar"). O critério novo exige que nenhuma aprovada falhe nesse regime, e o estudo mostra que essa exigência importa.

### Experimento de 09/10/2026 (fase 2, autorizada pelo usuário)

Hipóteses definidas pela teoria antes do teste e critério registrado antes de rodar: "se piorar, reverter".

| Variante                                                             | Compras (buy + buy-part) | Vendas (reduce + sell) | "Comprar em partes" |               "Reduzir" |
| -------------------------------------------------------------------- | -----------------------: | ---------------------: | ------------------: | ----------------------: |
| Original                                                             |                   −0,07R |                 +0,05R |      −0,19R (508 d) |                  +0,09R |
| F9 + F10 (momentum com 20% de peso + recuo só com momentum positivo) |                   −0,14R |                 +0,07R |      −0,27R (478 d) | +0,15R (aprovada no BH) |
| Só F10 (diagnóstico)                                                 |                        – |                      – |      −0,23R (492 d) |                  +0,08R |

- **F10 não funcionou:** quase todos os "comprar em partes" já tinham momentum positivo, e o que sobra continua perdendo. O problema não é a falta de tendência, é a própria decisão.
- **F9 foi misto:** melhorou "Reduzir" (+0,15R), mas piorou as compras e o total. Pelo critério registrado, F9 e F10 foram **revertidos**. O momentum de 12 meses fica visível na Decisão do trader só como informação. Escolher só a parte boa (vendas) seria ajuste ao passado.
- **Aplicado:** "Comprar em partes / no recuo" vira **"Aguardar"** nas decisões ao vivo (abas Análise e Decisões, avisos de nível e push), por ter perdido nas três rodadas, na alta e na baixa. No Simulador e no treino do modelo a lógica original continua sendo medida fora da amostra; se ela se provar boa daqui para frente, os dados mostram e dá para rever.
- **Pendente:** seguir o diário real por 60+ pregões antes de qualquer outra mudança na aba Decisões ou de aplicar o modelo em treino.
