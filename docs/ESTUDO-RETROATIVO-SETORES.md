# Estudo retroativo do aprendizado (prévia)

> Gerado por `scripts/retro-study.mjs` em 26/12/2026. Reproduzir: `node scripts/retro-study.mjs --syms=...`.
> É **prévia**: as regras foram escolhidas olhando esses anos, então o resultado é otimista. Não aprova nada no modelo
> real, que só aprende com o diário fora da amostra. Material educacional; não é recomendação de investimento.

## Amostra

- Período avaliado: **09/01/2018 a 24/12/2026** (2247 pregões; histórico de 10y, com ~1 ano de aquecimento).
- **47 ativos**: os ETFs do Pêndulo e a carteira (–).
- **51.668 gatilhos encerrados** (Decisão do trader a cada 5 pregões, sinais de curto prazo e níveis), um por ativo e lógica a cada 5 pregões, como no diário real.
- Medida: resultado em R (stop de 2,5 ATR, 0,05% de custo por perna, entrada no fechamento do dia do gatilho), no horizonte da lógica (decisões 20 pregões; sinais e níveis 5), em **excesso sobre a média do universo** no mesmo dia. Regime: S&P acima/abaixo da média de 200 dias (415 dias em baixa).
- Decisão do trader sem fundamentos (não há fundamentos antigos) e sem o regime macro do dia.

## Lógicas que mandam operar

| Lógica | Dias | Acerto (regra antiga) | Excesso em R (faixa 90%) | Alta / baixa | Regra antiga | Regra nova |
|---|---:|---:|---:|---:|---|---|
| dec:reduce:sell | 485 | 43% | +0,11 (+0,06 a +0,17) | +0,12 / +0,09 (113 d) | Eliminada | Aprovada ✓BH |
| dec:sell:sell | 355 | 43% | +0,11 (+0,04 a +0,18) | +0,16 / +0,04 (144 d) | Eliminada | Aprovada ✓BH |
| level:sup:buy | 285 | 55% | +0,03 (−0,02 a +0,09) | +0,02 / +0,19 (26 d) | Eliminada | Em avaliação |
| sig:lost200:sell | 769 | 47% | +0,01 (−0,01 a +0,04) | +0,00 / +0,06 (168 d) | Eliminada | Em avaliação |
| dec:buy:buy | 673 | 49% | −0,00 (−0,06 a +0,06) | +0,00 / −0,04 (56 d) | Eliminada | Eliminada |
| level:stop:sell | 890 | 42% | −0,01 (−0,03 a +0,01) | −0,01 / +0,01 (149 d) | Eliminada | Eliminada |
| sig:breakdown:sell | 960 | 43% | −0,01 (−0,04 a +0,01) | −0,01 / −0,03 (205 d) | Eliminada | Eliminada |
| sig:pullback10:buy | 830 | 50% | −0,02 (−0,05 a +0,01) | −0,02 / −0,04 (149 d) | Eliminada | Eliminada |
| sig:dip:buy | 337 | 55% | −0,02 (−0,07 a +0,03) | −0,01 / −0,10 (32 d) | Eliminada | Eliminada |
| level:res:buy | 1241 | 48% | −0,03 (−0,05 a −0,00) | −0,04 / +0,08 (124 d) | Eliminada | Eliminada |
| sig:reversal:buy | 315 | 55% | −0,03 (−0,07 a +0,01) | −0,05 / +0,06 (71 d) | Eliminada | Eliminada |
| sig:rally_down:sell | 609 | 43% | −0,04 (−0,07 a −0,00) | −0,03 / −0,07 (156 d) | Eliminada | Eliminada |
| sig:stretched:sell | 337 | 46% | −0,04 (−0,09 a +0,02) | −0,05 / +0,12 (24 d) | Eliminada | Eliminada |
| level:res:sell | 115 | 39% | −0,06 (−0,14 a +0,01) | −0,09 / −0,01 (38 d) | Eliminada | Eliminada |
| dec:buy-part:buy | 703 | 51% | −0,09 (−0,16 a −0,02) | −0,09 / −0,11 (90 d) | Eliminada | Eliminada |

## Lógicas de "esperar" (seguem pelo aproveitamento)

| Lógica | Dias | Aproveitamento | Status |
|---|---:|---:|---|
| dec:wait:wait | 591 | 73% | Aprovada |
| level:res:wait | 1555 | 74% | Aprovada |
| level:sup:wait | 1807 | 74% | Aprovada |

## O filtro de vantagem funcionou?

| Grupo | Excesso em R por dia | Dias |
|---|---:|---:|
| Bloqueadas pelo filtro | −0,02 | 585 |
| Liberadas | −0,02 | 952 |
| Nota A | −0,05 | 463 |
| Nota B | −0,02 | 745 |
| Nota C | +0,14 | 196 |
| Nota D | −0,02 | 585 |

## Pesos da Decisão do trader (correlação com o excesso em 20 pregões)

- tech: 0,018 (20478 decisões)
- fund: – (0 decisões)
- market: 0,003 (20478 decisões)
- history: 0,006 (20478 decisões)

## Leitura

1. **"Reduzir" (Decisão do trader) foi aprovada em setores:** +0,11R por dia em 443 dias, e passa na correção de testes múltiplos. É o segundo universo independente em que ela fica positiva: estudo geral +0,09R; backfill de 60 pregões +0,37R. É a lógica com mais evidência no app: **sair do que perde força relativa**.
2. **Nenhuma lógica de compra teve excesso positivo em setores.** "Comprar em partes" ficou em −0,08R (menos ruim que no estudo geral, −0,19R, mas ainda negativa), o que confirma a troca para "Aguardar" nas decisões ao vivo.
3. **O filtro de vantagem não ajudou em setores** (bloqueadas +0,00R × liberadas −0,03R): a direção é a contrária da do estudo geral. Junto com as notas A–D, que nunca ordenaram bem o resultado, isso indica que o filtro é fraco. Ele segue útil como disciplina (não operar contra expectativa negativa), não como previsão.
4. Ver também `docs/ESTUDO-SETORIAL.md`: a rotação setorial perdeu para o S&P comprado e parado.
