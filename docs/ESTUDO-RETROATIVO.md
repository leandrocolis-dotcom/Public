# Estudo retroativo do aprendizado (prévia)

> Gerado por `scripts/retro-study.mjs` em 13/12/2026. Reproduzir: `node scripts/retro-study.mjs --syms=...`.
> É **prévia**: as regras foram escolhidas olhando esses anos, então o resultado é otimista. Não aprova nada no modelo
> real, que só aprende com o diário fora da amostra. Material educacional; não é recomendação de investimento.

## Amostra

- Período avaliado: **22/12/2017 a 11/12/2026** (2254 pregões; histórico de 10y, com ~1 ano de aquecimento).
- **280 ativos**: os ETFs do Pêndulo e a carteira (SOXS, NVD, SNDQ).
- **208.227 gatilhos encerrados** (Decisão do trader a cada 5 pregões, sinais de curto prazo e níveis), um por ativo e lógica a cada 5 pregões, como no diário real.
- Medida: resultado em R (stop de 2,5 ATR, 0,05% de custo por perna, entrada no fechamento do dia do gatilho), no horizonte da lógica (decisões 20 pregões; sinais e níveis 5), em **excesso sobre a média do universo** no mesmo dia. Regime: S&P acima/abaixo da média de 200 dias (408 dias em baixa).
- Decisão do trader sem fundamentos (não há fundamentos antigos) e sem o regime macro do dia.

## Lógicas que mandam operar

| Lógica | Dias | Acerto (regra antiga) | Excesso em R (faixa 90%) | Alta / baixa | Regra antiga | Regra nova |
|---|---:|---:|---:|---:|---|---|
| dec:reduce:sell | 1356 | 45% | −0,01 (−0,05 a +0,03) | +0,01 / −0,08 (237 d) | Eliminada | Eliminada |
| sig:breakdown:sell | 2091 | 49% | −0,01 (−0,03 a +0,01) | −0,01 / −0,02 (360 d) | Eliminada | Eliminada |
| level:res:buy | 1957 | 47% | −0,01 (−0,03 a +0,01) | −0,00 / −0,05 (294 d) | Eliminada | Eliminada |
| sig:stretched:sell | 780 | 50% | −0,01 (−0,06 a +0,04) | −0,01 / −0,00 (114 d) | Eliminada | Eliminada |
| dec:sell:sell | 1237 | 46% | −0,01 (−0,06 a +0,03) | +0,03 / −0,18 (267 d) | Eliminada | Eliminada |
| sig:lost200:sell | 1742 | 48% | −0,02 (−0,04 a +0,01) | −0,01 / −0,03 (329 d) | Eliminada | Eliminada |
| level:sup:buy | 871 | 48% | −0,02 (−0,05 a +0,02) | −0,01 / −0,07 (81 d) | Eliminada | Eliminada |
| dec:buy-part:buy | 1460 | 46% | −0,02 (−0,06 a +0,02) | +0,00 / −0,14 (209 d) | Eliminada | Eliminada |
| sig:pullback10:buy | 1954 | 47% | −0,02 (−0,04 a +0,00) | −0,02 / −0,04 (312 d) | Eliminada | Eliminada |
| level:stop:sell | 1817 | 44% | −0,02 (−0,04 a +0,00) | −0,03 / −0,00 (331 d) | Eliminada | Eliminada |
| dec:buy:buy | 1449 | 46% | −0,02 (−0,06 a +0,01) | +0,02 / −0,34 (163 d) | Eliminada | Eliminada |
| sig:dip:buy | 565 | 49% | −0,03 (−0,08 a +0,01) | −0,02 / −0,15 (70 d) | Eliminada | Eliminada |
| sig:rally_down:sell | 1774 | 48% | −0,03 (−0,06 a −0,01) | −0,02 / −0,09 (299 d) | Eliminada | Eliminada |
| sig:reversal:buy | 917 | 47% | −0,04 (−0,07 a −0,00) | −0,04 / −0,04 (145 d) | Eliminada | Eliminada |
| level:res:sell | 294 | 37% | −0,11 (−0,18 a −0,05) | −0,10 / −0,14 (68 d) | Eliminada | Eliminada |

## Lógicas de "esperar" (seguem pelo aproveitamento)

| Lógica | Dias | Aproveitamento | Status |
|---|---:|---:|---|
| dec:wait:wait | 1377 | 76% | Aprovada |
| level:res:wait | 2219 | 77% | Aprovada |
| level:sup:wait | 2233 | 76% | Aprovada |
| level:stop:wait | 44 | 81% | Aprovada |

## O filtro de vantagem funcionou?

| Grupo | Excesso em R por dia | Dias |
|---|---:|---:|
| Bloqueadas pelo filtro | −0,07 | 1459 |
| Liberadas | +0,01 | 1782 |
| Nota A | −0,07 | 992 |
| Nota B | −0,02 | 1371 |
| Nota C | +0,08 | 1160 |
| Nota D | −0,07 | 1459 |

## Pesos da Decisão do trader (correlação com o excesso em 20 pregões)

- tech: 0,008 (79715 decisões)
- fund: – (0 decisões)
- market: -0,003 (79715 decisões)
- history: -0,026 (79715 decisões)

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
