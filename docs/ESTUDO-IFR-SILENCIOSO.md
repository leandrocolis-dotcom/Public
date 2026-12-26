# Estudo silencioso do IFR inteligente (modo sombra)

Gerado em 2026-12-26 por `scripts/rsi-silent-study.mjs` (resumo em `data/rsi-silent-study.json`, registros em `data/rsi-silent-journal.json`). Não muda tela, aviso nem regra.

## Conclusão

- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho.
- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): 1724 compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min 0,047% e em 60 min 0,043% (negativo = a trava evitou perda).
- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes 545 com excesso médio 0,042% × coerentes 6700 com −0,010%.
- **Instabilidade**: o "O que fazer" troca 41,9 vezes por ativo por pregão (pré 14,3, pregão 19,7, pós 7,9); cada indicação dura em mediana 15 min e 45% duram 10 min ou menos.
- **Atraso — Entrada ✅: sim**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,22 ATR e a maior queda 4,18 ATR.
- **Atraso — O que fazer sem a trava: Bom ponto de entrada**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,36 ATR e a maior queda 4,46 ATR.
- **Atraso — O que fazer sem a trava: Comprar: alta confirmada**: 32% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,09 ATR e a maior queda 3,40 ATR.
- Custo de ida e volta usado: 0,193% (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).

## Dados e regras

- Fonte: Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=10d nesta rodada). Período 2026-09-23 a 2026-12-23 (64 pregões completos, com pré e pós); validação de 2026-11-20 em diante.
- Ativos (20): AAPL, AMD, AMZN, ARKK, GLD, IWM, META, MSFT, NVDA, QQQ, SMH, SOXL, SPY, SQQQ, TLT, TQQQ, TSLA, XLE, XLF, XLK. Registros (barras em que algo mudou na tela): 66017. Testes (Bonferroni): 890.
- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.

## Por variável (todas as sessões)

Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).

| Indicação | Dir. | n | 15 min | 30 min | 60 min | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito |
|---|---|---|---|---|---|---|---|---|---|---|
| Composto: 25 a 50 | ↑ | 9616 | −0,008% | −0,011% | −0,017% | −0,014% | −0,175% | 49% | 1,000 | reprovado |
| Composto: −25 a 25 | info | 41604 | 0,003% | 0,007% | 0,007% | 0,005% | −0,054% | 49% | – | info |
| Composto: −50 a −25 | ↓ | 6561 | 0,019% | 0,040% | 0,047% | 0,084% | 0,154% | 53% | 1,000 | reprovado |
| Composto: ≤ −50 | ↓ | 3175 | −0,011% | 0,012% | 0,007% | 0,076% | 0,103% | 50% | 1,000 | reprovado |
| Composto: ≥ 50 | ↑ | 5061 | 0,002% | 0,020% | 0,012% | 0,031% | 0,072% | 48% | 1,000 | reprovado |
| Correção: 30–50 | contra/a favor do lado | 4414 | −0,033% | −0,061% | −0,068% | −0,057% | −0,022% | 47% | 1,000 | reprovado |
| Correção: 50–70 | contra/a favor do lado | 112 | −0,061% | −0,024% | −0,074% | −0,109% | 0,112% | 49% | 1,000 | reprovado |
| Correção: < 30 | contra/a favor do lado | 61491 | 0,001% | −0,004% | −0,002% | 0,005% | 0,086% | 51% | 1,000 | reprovado |
| Entrada ✅: sim | ↑ | 5188 | −0,009% | −0,013% | −0,028% | −0,035% | −0,049% | 47% | 1,000 | reprovado |
| Exaustão: 30–50 | contra/a favor do lado | 4021 | 0,023% | 0,045% | 0,059% | 0,066% | 0,142% | 52% | 1,000 | reprovado |
| Exaustão: 50–70 | contra/a favor do lado | 125 | 0,022% | −0,029% | 0,027% | 0,003% | −0,133% | 47% | 1,000 | reprovado |
| Exaustão: < 30 | contra/a favor do lado | 61870 | 0,001% | −0,002% | 0,003% | 0,007% | 0,089% | 51% | 1,000 | reprovado |
| Divergência hot: sim | ↑ | 4113 | −0,002% | −0,008% | −0,048% | −0,032% | −0,131% | 47% | 1,000 | reprovado |
| Momento: 25 a 50 | ↑ | 13187 | −0,011% | −0,010% | −0,009% | −0,006% | −0,076% | 47% | 1,000 | reprovado |
| Momento: −25 a 25 | info | 32360 | 0,002% | 0,000% | 0,007% | 0,018% | −0,105% | 49% | – | info |
| Momento: −50 a −25 | ↓ | 10001 | −0,013% | −0,013% | −0,000% | 0,018% | 0,080% | 50% | 1,000 | reprovado |
| Momento: ≤ −50 | ↓ | 4375 | −0,032% | −0,035% | −0,035% | −0,010% | 0,100% | 49% | 1,000 | reprovado |
| Momento: ≥ 50 | ↑ | 6094 | −0,031% | −0,027% | −0,072% | −0,054% | −0,009% | 45% | 1,000 | reprovado |
| Tendência: 25 a 50 | ↑ | 5543 | 0,007% | −0,009% | −0,011% | 0,000% | −0,042% | 49% | 1,000 | reprovado |
| Tendência: −25 a 25 | info | 34154 | −0,000% | 0,007% | 0,005% | −0,001% | −0,026% | 48% | – | info |
| Tendência: −50 a −25 | ↓ | 3429 | 0,011% | 0,000% | 0,005% | 0,005% | 0,118% | 52% | 1,000 | reprovado |
| Tendência: ≤ −50 | ↓ | 9675 | 0,013% | 0,035% | 0,048% | 0,076% | 0,152% | 53% | 1,000 | reprovado |
| Tendência: ≥ 50 | ↑ | 13216 | 0,001% | 0,004% | 0,014% | 0,015% | 0,012% | 49% | 1,000 | reprovado |
| Estado: Atenção | info | 3066 | −0,003% | 0,001% | −0,009% | 0,001% | −0,025% | 48% | – | info |
| Estado: Correção | contra/a favor do lado | 3869 | 0,013% | 0,014% | 0,030% | 0,041% | 0,099% | 51% | 1,000 | reprovado |
| Estado: Deterioração | contra/a favor do lado | 4233 | 0,005% | −0,009% | −0,007% | 0,029% | 0,137% | 51% | 1,000 | reprovado |
| Estado: Normal | info | 10681 | 0,003% | 0,002% | −0,007% | −0,011% | −0,088% | 48% | – | info |
| Estado: Normalização | contra/a favor do lado | 10253 | 0,011% | 0,003% | −0,015% | −0,012% | 0,091% | 50% | 1,000 | reprovado |
| Estado: Recuperação | contra/a favor do lado | 1893 | −0,021% | −0,019% | −0,017% | −0,010% | −0,001% | 47% | 1,000 | reprovado |
| Estado: Retomada | contra/a favor do lado | 4486 | −0,001% | −0,020% | −0,035% | −0,063% | −0,114% | 47% | 1,000 | reprovado |
| Estado: Possível reversão | contra/a favor do lado | 1318 | −0,003% | −0,000% | −0,003% | −0,017% | −0,015% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Aguardar | info | 5804 | −0,002% | 0,006% | 0,001% | −0,019% | −0,150% | 48% | – | info |
| O que fazer sem a trava: Aguardar o recuo | info | 1995 | −0,003% | 0,011% | 0,014% | −0,016% | 0,051% | 51% | – | info |
| O que fazer sem a trava: Bom ponto de entrada | ↑ | 3037 | −0,007% | −0,017% | −0,038% | −0,024% | −0,036% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar no recuo | ↑ | 882 | 0,006% | 0,009% | −0,007% | 0,013% | 0,185% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar: alta confirmada | ↑ | 4115 | −0,009% | 0,002% | −0,017% | 0,003% | 0,022% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Entrar ou recompor | ↑ | 1850 | −0,020% | −0,013% | 0,002% | 0,015% | 0,072% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Manter | info | 12895 | −0,003% | −0,009% | 0,014% | 0,010% | −0,100% | 48% | – | info |
| O que fazer sem a trava: Não comprar | info | 9423 | 0,004% | 0,016% | 0,002% | 0,001% | −0,084% | 49% | – | info |
| O que fazer sem a trava: Não comprar agora | info | 2265 | −0,023% | −0,024% | −0,030% | −0,044% | 0,034% | 48% | – | info |
| O que fazer sem a trava: Reduzir no repique | ↓ | 2514 | 0,024% | 0,041% | 0,070% | 0,065% | 0,163% | 55% | 1,000 | reprovado |
| O que fazer sem a trava: Reduzir posição | ↓ | 3855 | −0,012% | 0,020% | 0,041% | 0,049% | 0,223% | 52% | 1,000 | reprovado |
| O que fazer sem a trava: Subir o stop | ↓ | 2671 | −0,009% | −0,012% | −0,017% | −0,048% | −0,062% | 49% | 1,000 | reprovado |
| O que fazer (tela, com trava): Aguardar | info | 5804 | −0,002% | 0,006% | 0,001% | −0,019% | −0,150% | 48% | – | info |
| O que fazer (tela, com trava): Aguardar o recuo | info | 1995 | −0,003% | 0,011% | 0,014% | −0,016% | 0,051% | 51% | – | info |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | info | 814 | 0,021% | 0,059% | 0,070% | 0,160% | 0,500% | 52% | – | info |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | info | 1343 | 0,056% | 0,054% | 0,040% | 0,076% | 0,110% | 51% | – | info |
| O que fazer (tela, com trava): Bom ponto de entrada | ↑ | 2702 | −0,009% | −0,028% | −0,045% | −0,054% | −0,032% | 46% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar no recuo | ↑ | 867 | 0,010% | 0,007% | −0,009% | −0,010% | 0,161% | 47% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar: alta confirmada | ↑ | 4638 | −0,012% | 0,005% | −0,014% | 0,014% | 0,022% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Entrar ou recompor | ↑ | 1860 | −0,015% | −0,010% | 0,018% | 0,051% | 0,188% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Manter | info | 12895 | −0,003% | −0,009% | 0,014% | 0,010% | −0,100% | 48% | – | info |
| O que fazer (tela, com trava): Não comprar | info | 9423 | 0,004% | 0,016% | 0,002% | 0,001% | −0,084% | 49% | – | info |
| O que fazer (tela, com trava): Não comprar agora | info | 2265 | −0,023% | −0,024% | −0,030% | −0,044% | 0,034% | 48% | – | info |
| O que fazer (tela, com trava): Reduzir no repique | ↓ | 2514 | 0,024% | 0,041% | 0,070% | 0,065% | 0,163% | 55% | 1,000 | reprovado |
| O que fazer (tela, com trava): Reduzir posição | ↓ | 3855 | −0,012% | 0,020% | 0,041% | 0,049% | 0,223% | 52% | 1,000 | reprovado |
| O que fazer (tela, com trava): Subir o stop | ↓ | 2671 | −0,009% | −0,012% | −0,017% | −0,048% | −0,062% | 49% | 1,000 | reprovado |
| todoD: Aguardar | info | 925 | 0,003% | 0,017% | 0,027% | 0,039% | 0,112% | 50% | – | info |
| todoD: Aguardar o recuo | info | 541 | 0,010% | 0,003% | 0,069% | 0,083% | 0,515% | 58% | – | info |
| todoD: Aguardar: esticado, espere recuo | info | 814 | 0,021% | 0,059% | 0,070% | 0,160% | 0,500% | 52% | – | info |
| todoD: Aguardar: faixa de baixa | info | 87 | −0,017% | 0,065% | 0,088% | 0,091% | −0,084% | 52% | – | info |
| todoD: Aguardar: preço caindo agora | info | 95 | 0,101% | 0,178% | 0,186% | 0,353% | 1,054% | 59% | – | info |
| todoD: Aguardar: tendência curta de baixa | info | 46 | −0,028% | −0,065% | −0,049% | −0,065% | −0,037% | 45% | – | info |
| todoD: Bom ponto de entrada | ↑ | 423 | −0,016% | −0,032% | 0,010% | −0,065% | 0,894% | 54% | 1,000 | reprovado |
| todoD: Comprar no recuo | ↑ | 165 | 0,068% | 0,169% | 0,199% | 0,170% | 0,531% | 54% | 1,000 | reprovado |
| todoD: Comprar: recuo na alta | ↑ | 885 | −0,005% | 0,009% | −0,005% | 0,072% | 0,278% | 52% | 1,000 | reprovado |
| todoD: Entrar ou recompor | ↑ | 491 | 0,018% | 0,049% | 0,101% | 0,280% | 1,056% | 56% | 1,000 | reprovado |
| todoD: Manter | info | 2364 | 0,011% | 0,012% | 0,046% | 0,092% | 0,332% | 52% | – | info |
| todoD: Não comprar | info | 2219 | 0,014% | 0,018% | 0,003% | 0,045% | 0,369% | 50% | – | info |
| todoD: Não comprar agora | info | 559 | −0,018% | 0,011% | 0,001% | −0,030% | 0,495% | 49% | – | info |
| Trava do preço: compra que a trava virou Aguardar | ↑ | 2157 | 0,040% | 0,047% | 0,043% | 0,099% | 0,137% | 51% | 1,000 | reprovado |

## Por sessão (60 min, excesso e n)

| Indicação | Pré | Pregão | Pós |
|---|---|---|---|
| Composto: 25 a 50 | 0,011% (1177) | −0,010% (1580) | −0,106% (553) |
| Composto: −25 a 25 | 0,019% (3966) | −0,010% (4855) | 0,017% (2187) |
| Composto: −50 a −25 | 0,004% (1079) | 0,101% (1552) | −0,018% (560) |
| Composto: ≤ −50 | −0,033% (541) | 0,044% (869) | −0,011% (245) |
| Composto: ≥ 50 | 0,023% (793) | 0,014% (921) | −0,070% (241) |
| Correção: 30–50 | −0,041% (436) | −0,048% (1363) | −0,149% (549) |
| Correção: 50–70 | 0,184% (6) | 0,004% (57) | −0,313% (25) |
| Correção: < 30 | −0,010% (5516) | 0,013% (6763) | −0,013% (2826) |
| Entrada ✅: sim | −0,025% (1049) | −0,024% (1231) | −0,062% (475) |
| Exaustão: 30–50 | 0,032% (825) | 0,093% (1191) | 0,073% (298) |
| Exaustão: 50–70 | −0,077% (39) | 0,154% (68) | −0,550% (8) |
| Exaustão: < 30 | −0,014% (5428) | 0,013% (6833) | −0,009% (2965) |
| Divergência hot: sim | −0,042% (1405) | −0,057% (1644) | −0,047% (586) |
| Momento: 25 a 50 | 0,002% (2500) | −0,025% (3130) | −0,008% (1143) |
| Momento: −25 a 25 | 0,017% (4090) | −0,006% (5377) | −0,002% (2432) |
| Momento: −50 a −25 | −0,020% (2172) | 0,019% (2910) | −0,027% (1040) |
| Momento: ≤ −50 | −0,046% (1283) | 0,014% (1443) | −0,145% (435) |
| Momento: ≥ 50 | −0,016% (1597) | −0,048% (1720) | −0,246% (530) |
| Tendência: 25 a 50 | 0,022% (696) | −0,038% (879) | −0,014% (302) |
| Tendência: −25 a 25 | 0,020% (3216) | −0,007% (3824) | 0,012% (1724) |
| Tendência: −50 a −25 | 0,027% (633) | −0,004% (875) | −0,015% (261) |
| Tendência: ≤ −50 | 0,017% (1138) | 0,077% (1715) | −0,008% (634) |
| Tendência: ≥ 50 | 0,020% (1168) | 0,008% (1462) | −0,041% (494) |
| Estado: Atenção | 0,012% (963) | −0,020% (1236) | −0,035% (339) |
| Estado: Correção | 0,032% (968) | 0,039% (1398) | 0,009% (594) |
| Estado: Deterioração | −0,009% (1480) | −0,004% (1842) | 0,022% (500) |
| Estado: Normal | −0,000% (2807) | −0,014% (3571) | −0,016% (1419) |
| Estado: Normalização | −0,030% (2462) | −0,014% (3522) | 0,007% (1446) |
| Estado: Recuperação | −0,022% (456) | −0,026% (697) | 0,005% (392) |
| Estado: Retomada | −0,024% (1063) | −0,034% (1874) | −0,024% (476) |
| Estado: Possível reversão | −0,016% (528) | 0,013% (554) | −0,014% (151) |
| O que fazer sem a trava: Aguardar | −0,001% (1742) | 0,001% (2139) | −0,021% (592) |
| O que fazer sem a trava: Aguardar o recuo | 0,030% (505) | −0,014% (660) | 0,025% (276) |
| O que fazer sem a trava: Bom ponto de entrada | −0,050% (644) | −0,014% (758) | −0,079% (285) |
| O que fazer sem a trava: Comprar no recuo | −0,002% (209) | −0,026% (289) | 0,022% (147) |
| O que fazer sem a trava: Comprar: alta confirmada | 0,009% (1114) | −0,037% (1256) | 0,006% (509) |
| O que fazer sem a trava: Entrar ou recompor | 0,040% (392) | 0,013% (721) | −0,111% (182) |
| O que fazer sem a trava: Manter | 0,040% (2808) | 0,006% (3765) | −0,010% (1537) |
| O que fazer sem a trava: Não comprar | 0,022% (2187) | −0,013% (2865) | 0,016% (1234) |
| O que fazer sem a trava: Não comprar agora | −0,023% (713) | −0,003% (780) | −0,188% (212) |
| O que fazer sem a trava: Reduzir no repique | 0,077% (650) | 0,080% (938) | 0,032% (415) |
| O que fazer sem a trava: Reduzir posição | 0,050% (1068) | 0,046% (1542) | −0,031% (419) |
| O que fazer sem a trava: Subir o stop | −0,008% (863) | −0,027% (1073) | 0,045% (285) |
| O que fazer (tela, com trava): Aguardar | −0,001% (1742) | 0,001% (2139) | −0,021% (592) |
| O que fazer (tela, com trava): Aguardar o recuo | 0,030% (505) | −0,014% (660) | 0,025% (276) |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | 0,095% (177) | 0,122% (245) | −0,108% (107) |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | −0,028% (282) | 0,075% (576) | 0,007% (136) |
| O que fazer (tela, com trava): Bom ponto de entrada | −0,052% (594) | −0,033% (686) | −0,087% (268) |
| O que fazer (tela, com trava): Comprar no recuo | −0,010% (197) | −0,031% (282) | 0,029% (148) |
| O que fazer (tela, com trava): Comprar: alta confirmada | −0,004% (1152) | −0,026% (1326) | −0,020% (548) |
| O que fazer (tela, com trava): Entrar ou recompor | 0,049% (367) | 0,017% (681) | −0,041% (172) |
| O que fazer (tela, com trava): Manter | 0,040% (2808) | 0,006% (3765) | −0,010% (1537) |
| O que fazer (tela, com trava): Não comprar | 0,022% (2187) | −0,013% (2865) | 0,016% (1234) |
| O que fazer (tela, com trava): Não comprar agora | −0,023% (713) | −0,003% (780) | −0,188% (212) |
| O que fazer (tela, com trava): Reduzir no repique | 0,077% (650) | 0,080% (938) | 0,032% (415) |
| O que fazer (tela, com trava): Reduzir posição | 0,050% (1068) | 0,046% (1542) | −0,031% (419) |
| O que fazer (tela, com trava): Subir o stop | −0,008% (863) | −0,027% (1073) | 0,045% (285) |
| todoD: Aguardar | 0,092% (296) | 0,011% (310) | −0,101% (95) |
| todoD: Aguardar o recuo | 0,034% (110) | 0,049% (122) | 0,120% (66) |
| todoD: Aguardar: esticado, espere recuo | 0,095% (177) | 0,122% (245) | −0,108% (107) |
| todoD: Aguardar: faixa de baixa | 0,074% (19) | 0,091% (25) | 0,098% (13) |
| todoD: Aguardar: preço caindo agora | 0,020% (25) | 0,301% (34) | 0,190% (11) |
| todoD: Aguardar: tendência curta de baixa | −0,190% (4) | −0,029% (13) | 0,011% (5) |
| todoD: Bom ponto de entrada | −0,039% (95) | 0,058% (112) | −0,161% (53) |
| todoD: Comprar no recuo | 0,278% (40) | 0,152% (37) | 0,144% (26) |
| todoD: Comprar: recuo na alta | −0,008% (137) | 0,027% (173) | −0,035% (89) |
| todoD: Entrar ou recompor | 0,133% (72) | 0,156% (133) | −0,023% (67) |
| todoD: Manter | 0,042% (489) | 0,084% (658) | −0,006% (275) |
| todoD: Não comprar | 0,081% (509) | −0,043% (588) | −0,026% (232) |
| todoD: Não comprar agora | −0,079% (162) | 0,096% (192) | −0,110% (55) |
| Trava do preço: compra que a trava virou Aguardar | 0,011% (442) | 0,084% (794) | −0,056% (234) |

## Atraso

Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.

| Indicação | Sessão | n | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE | MAE | Tardio |
|---|---|---|---|---|---|---|---|---|
| Entrada ✅: sim | todas | 5188 | 86% | 10 | 50 | 3,22 | 4,18 | 42% |
| Entrada ✅: sim | pré | 1892 | 96% | 10 | 65 | 4,27 | 5,09 | 46% |
| Entrada ✅: sim | pregão | 2271 | 90% | 10 | 45 | 2,81 | 3,99 | 44% |
| Entrada ✅: sim | pós | 1025 | 57% | 15 | 25 | 2,15 | 2,89 | 32% |
| Divergência hot: sim | todas | 4113 | 86% | 10 | 45 | 2,76 | 3,11 | 31% |
| Divergência hot: sim | pré | 1550 | 95% | 15 | 55 | 3,22 | 3,58 | 34% |
| Divergência hot: sim | pregão | 1829 | 89% | 10 | 45 | 2,58 | 2,87 | 32% |
| Divergência hot: sim | pós | 734 | 61% | 15 | 30 | 2,22 | 2,70 | 26% |
| Estado: Correção | todas | 3869 | 87% | 10 | 50 | 3,58 | 3,26 | 26% |
| Estado: Correção | pré | 1183 | 97% | 10 | 70 | 4,70 | 4,36 | 31% |
| Estado: Correção | pregão | 1813 | 90% | 10 | 50 | 3,24 | 2,93 | 26% |
| Estado: Correção | pós | 873 | 68% | 10 | 30 | 2,76 | 2,44 | 20% |
| Estado: Deterioração | todas | 4233 | 91% | 10 | 55 | 3,53 | 3,26 | 20% |
| Estado: Deterioração | pré | 1631 | 97% | 10 | 75 | 4,47 | 4,16 | 22% |
| Estado: Deterioração | pregão | 2009 | 90% | 10 | 55 | 2,93 | 2,62 | 20% |
| Estado: Deterioração | pós | 593 | 73% | 10 | 25 | 2,94 | 2,95 | 16% |
| Estado: Normalização | todas | 10253 | 88% | 10 | 55 | 3,36 | 2,99 | 17% |
| Estado: Normalização | pré | 3217 | 97% | 15 | 70 | 3,79 | 3,55 | 20% |
| Estado: Normalização | pregão | 4877 | 90% | 10 | 55 | 3,10 | 2,62 | 17% |
| Estado: Normalização | pós | 2159 | 70% | 15 | 30 | 3,32 | 3,01 | 12% |
| Estado: Recuperação | todas | 1893 | 83% | 10 | 45 | 3,15 | 3,87 | 16% |
| Estado: Recuperação | pré | 528 | 94% | 10 | 60 | 4,61 | 5,53 | 17% |
| Estado: Recuperação | pregão | 837 | 90% | 10 | 50 | 2,73 | 3,28 | 19% |
| Estado: Recuperação | pós | 528 | 62% | 15 | 30 | 2,34 | 3,09 | 11% |
| Estado: Retomada | todas | 4486 | 89% | 10 | 50 | 3,27 | 3,63 | 23% |
| Estado: Retomada | pré | 1349 | 96% | 10 | 70 | 4,63 | 5,20 | 24% |
| Estado: Retomada | pregão | 2477 | 89% | 10 | 45 | 2,69 | 3,13 | 23% |
| Estado: Retomada | pós | 660 | 75% | 10 | 20 | 2,69 | 2,27 | 24% |
| Estado: Possível reversão | todas | 1318 | 92% | 10 | 50 | 2,81 | 2,77 | 31% |
| Estado: Possível reversão | pré | 545 | 97% | 20 | 70 | 3,12 | 2,92 | 35% |
| Estado: Possível reversão | pregão | 600 | 93% | 5 | 45 | 2,60 | 2,68 | 28% |
| Estado: Possível reversão | pós | 173 | 74% | 10 | 30 | 2,58 | 2,62 | 35% |
| O que fazer sem a trava: Bom ponto de entrada | todas | 3037 | 86% | 10 | 45 | 3,36 | 4,46 | 42% |
| O que fazer sem a trava: Bom ponto de entrada | pré | 1077 | 96% | 10 | 60 | 4,34 | 5,31 | 44% |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 1358 | 90% | 10 | 45 | 2,97 | 4,15 | 44% |
| O que fazer sem a trava: Bom ponto de entrada | pós | 602 | 59% | 15 | 25 | 2,48 | 3,62 | 33% |
| O que fazer sem a trava: Comprar no recuo | todas | 882 | 84% | 10 | 45 | 3,36 | 4,70 | 10% |
| O que fazer sem a trava: Comprar no recuo | pré | 266 | 96% | 10 | 65 | 4,77 | 5,50 | 11% |
| O que fazer sem a trava: Comprar no recuo | pregão | 386 | 90% | 10 | 45 | 3,07 | 4,23 | 13% |
| O que fazer sem a trava: Comprar no recuo | pós | 230 | 60% | 10 | 30 | 2,13 | 4,57 | 4% |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 4115 | 86% | 10 | 45 | 3,09 | 3,40 | 32% |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 1524 | 94% | 15 | 65 | 3,60 | 4,17 | 35% |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 1785 | 89% | 10 | 40 | 2,81 | 3,25 | 33% |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 806 | 62% | 15 | 35 | 2,76 | 2,24 | 26% |
| O que fazer sem a trava: Entrar ou recompor | todas | 1850 | 88% | 10 | 50 | 3,03 | 4,06 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pré | 537 | 96% | 15 | 70 | 4,78 | 5,31 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pregão | 1017 | 88% | 10 | 50 | 2,43 | 3,87 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pós | 296 | 72% | 10 | 25 | 1,89 | 2,37 | 48% |
| O que fazer sem a trava: Reduzir no repique | todas | 2514 | 89% | 10 | 50 | 3,29 | 3,13 | 10% |
| O que fazer sem a trava: Reduzir no repique | pré | 764 | 97% | 10 | 70 | 4,29 | 3,98 | 8% |
| O que fazer sem a trava: Reduzir no repique | pregão | 1184 | 90% | 10 | 50 | 3,06 | 2,93 | 11% |
| O que fazer sem a trava: Reduzir no repique | pós | 566 | 73% | 10 | 35 | 2,40 | 2,36 | 9% |
| O que fazer sem a trava: Reduzir posição | todas | 3855 | 90% | 10 | 55 | 3,21 | 3,17 | 45% |
| O que fazer sem a trava: Reduzir posição | pré | 1302 | 98% | 15 | 80 | 4,33 | 3,90 | 47% |
| O que fazer sem a trava: Reduzir posição | pregão | 2001 | 91% | 10 | 50 | 2,67 | 2,74 | 43% |
| O que fazer sem a trava: Reduzir posição | pós | 552 | 72% | 10 | 30 | 2,51 | 3,04 | 47% |
| O que fazer sem a trava: Subir o stop | todas | 2671 | 90% | 10 | 55 | 3,45 | 3,31 | 33% |
| O que fazer sem a trava: Subir o stop | pré | 1016 | 97% | 10 | 65 | 4,53 | 4,29 | 36% |
| O que fazer sem a trava: Subir o stop | pregão | 1271 | 90% | 10 | 50 | 2,82 | 2,59 | 34% |
| O que fazer sem a trava: Subir o stop | pós | 384 | 68% | 10 | 25 | 2,64 | 3,10 | 23% |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 2702 | 85% | 10 | 45 | 3,37 | 4,53 | 38% |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 968 | 95% | 10 | 60 | 4,23 | 5,41 | 41% |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 1183 | 90% | 10 | 40 | 3,00 | 4,27 | 40% |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 551 | 59% | 15 | 25 | 2,62 | 3,52 | 29% |
| O que fazer (tela, com trava): Comprar no recuo | todas | 867 | 84% | 10 | 45 | 3,36 | 4,77 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pré | 259 | 96% | 10 | 65 | 4,81 | 5,67 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 374 | 90% | 10 | 45 | 3,09 | 4,32 | 12% |
| O que fazer (tela, com trava): Comprar no recuo | pós | 234 | 61% | 10 | 30 | 2,13 | 4,50 | 4% |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 4638 | 86% | 10 | 45 | 3,01 | 3,25 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 1663 | 94% | 15 | 65 | 3,63 | 4,08 | 34% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 2064 | 89% | 10 | 45 | 2,67 | 3,02 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 911 | 62% | 15 | 35 | 2,63 | 2,22 | 25% |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 1860 | 87% | 10 | 50 | 3,21 | 3,94 | 42% |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 528 | 96% | 10 | 70 | 5,10 | 5,25 | 41% |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 1024 | 88% | 10 | 50 | 2,55 | 3,81 | 43% |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 308 | 70% | 10 | 25 | 2,17 | 2,06 | 37% |
| O que fazer (tela, com trava): Reduzir no repique | todas | 2514 | 89% | 10 | 50 | 3,29 | 3,13 | 10% |
| O que fazer (tela, com trava): Reduzir no repique | pré | 764 | 97% | 10 | 70 | 4,29 | 3,98 | 8% |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 1184 | 90% | 10 | 50 | 3,06 | 2,93 | 11% |
| O que fazer (tela, com trava): Reduzir no repique | pós | 566 | 73% | 10 | 35 | 2,40 | 2,36 | 9% |
| O que fazer (tela, com trava): Reduzir posição | todas | 3855 | 90% | 10 | 55 | 3,21 | 3,17 | 45% |
| O que fazer (tela, com trava): Reduzir posição | pré | 1302 | 98% | 15 | 80 | 4,33 | 3,90 | 47% |
| O que fazer (tela, com trava): Reduzir posição | pregão | 2001 | 91% | 10 | 50 | 2,67 | 2,74 | 43% |
| O que fazer (tela, com trava): Reduzir posição | pós | 552 | 72% | 10 | 30 | 2,51 | 3,04 | 47% |
| O que fazer (tela, com trava): Subir o stop | todas | 2671 | 90% | 10 | 55 | 3,45 | 3,31 | 33% |
| O que fazer (tela, com trava): Subir o stop | pré | 1016 | 97% | 10 | 65 | 4,53 | 4,29 | 36% |
| O que fazer (tela, com trava): Subir o stop | pregão | 1271 | 90% | 10 | 50 | 2,82 | 2,59 | 34% |
| O que fazer (tela, com trava): Subir o stop | pós | 384 | 68% | 10 | 25 | 2,64 | 3,10 | 23% |
| todoD: Bom ponto de entrada | todas | 423 | 91% | 15 | 55 | 2,73 | 4,19 | 31% |
| todoD: Bom ponto de entrada | pré | 147 | 100% | 15 | 70 | 3,64 | 6,27 | 37% |
| todoD: Bom ponto de entrada | pregão | 173 | 94% | 10 | 70 | 2,72 | 3,38 | 34% |
| todoD: Bom ponto de entrada | pós | 103 | 72% | 15 | 30 | 1,42 | 2,54 | 20% |
| todoD: Comprar no recuo | todas | 165 | 87% | 10 | 55 | 3,80 | 3,75 | 7% |
| todoD: Comprar no recuo | pré | 59 | 100% | 10 | 75 | 6,59 | 5,71 | 3% |
| todoD: Comprar no recuo | pregão | 55 | 98% | 15 | 60 | 2,62 | 3,20 | 13% |
| todoD: Comprar no recuo | pós | 51 | 59% | 10 | 30 | 1,58 | 1,85 | 4% |
| todoD: Comprar: recuo na alta | todas | 885 | 86% | 10 | 55 | 3,25 | 3,51 | 6% |
| todoD: Comprar: recuo na alta | pré | 296 | 97% | 15 | 70 | 5,07 | 5,28 | 6% |
| todoD: Comprar: recuo na alta | pregão | 350 | 95% | 10 | 65 | 2,84 | 2,99 | 6% |
| todoD: Comprar: recuo na alta | pós | 239 | 62% | 10 | 25 | 1,55 | 2,01 | 7% |
| todoD: Entrar ou recompor | todas | 491 | 89% | 10 | 60 | 3,58 | 3,39 | 33% |
| todoD: Entrar ou recompor | pré | 123 | 99% | 10 | 80 | 5,80 | 6,29 | 27% |
| todoD: Entrar ou recompor | pregão | 244 | 94% | 10 | 60 | 3,21 | 2,69 | 41% |
| todoD: Entrar ou recompor | pós | 124 | 69% | 10 | 30 | 2,01 | 1,80 | 25% |
| Trava do preço: compra que a trava virou Aguardar | todas | 2157 | 89% | 10 | 50 | 2,75 | 2,84 | 36% |
| Trava do preço: compra que a trava virou Aguardar | pré | 616 | 95% | 10 | 65 | 4,14 | 4,32 | 39% |
| Trava do preço: compra que a trava virou Aguardar | pregão | 1160 | 91% | 10 | 55 | 2,25 | 2,34 | 32% |
| Trava do preço: compra que a trava virou Aguardar | pós | 381 | 73% | 10 | 25 | 2,00 | 1,96 | 41% |

## Incoerência: comprar com preço caindo

Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar "alta confirmada" com o preço caindo no pós). Excesso em 30 e 60 min.

| Indicação | Sessão | % incoerentes | Incoerentes 30 min | Coerentes 30 min | Incoerentes 60 min | Coerentes 60 min |
|---|---|---|---|---|---|---|
| O que fazer sem a trava: Bom ponto de entrada | todas | 4% | 0,067% (99, acerto 56%) | −0,024% (1839, acerto 44%) | 0,027% (73, acerto 59%) | −0,049% (1477, acerto 46%) |
| O que fazer sem a trava: Bom ponto de entrada | pré | 3% | −0,018% (25, acerto 52%) | −0,036% (634, acerto 45%) | 0,026% (17, acerto 71%) | −0,075% (532, acerto 44%) |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 5% | 0,106% (57, acerto 56%) | 0,005% (862, acerto 46%) | 0,003% (49, acerto 55%) | −0,016% (709, acerto 50%) |
| O que fazer sem a trava: Bom ponto de entrada | pós | 5% | 0,051% (20, acerto 55%) | −0,065% (369, acerto 37%) | 0,002% (15, acerto 47%) | −0,084% (268, acerto 40%) |
| O que fazer sem a trava: Comprar no recuo | todas | 10% | −0,056% (68, acerto 59%) | 0,017% (638, acerto 50%) | −0,123% (62, acerto 45%) | 0,009% (563, acerto 48%) |
| O que fazer sem a trava: Comprar no recuo | pré | 13% | −0,059% (30, acerto 60%) | 0,091% (179, acerto 53%) | −0,243% (30, acerto 40%) | 0,055% (160, acerto 46%) |
| O que fazer sem a trava: Comprar no recuo | pregão | 9% | −0,095% (31, acerto 52%) | −0,020% (287, acerto 48%) | −0,025% (29, acerto 45%) | −0,027% (260, acerto 49%) |
| O que fazer sem a trava: Comprar no recuo | pós | 6% | 0,113% (8, acerto 88%) | 0,004% (172, acerto 49%) | 0,058% (4, acerto 75%) | 0,021% (143, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 9% | 0,080% (302, acerto 54%) | −0,007% (2811, acerto 48%) | 0,078% (234, acerto 49%) | −0,029% (2338, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 10% | 0,084% (108, acerto 48%) | 0,018% (934, acerto 48%) | −0,052% (93, acerto 42%) | 0,018% (771, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 10% | 0,085% (157, acerto 55%) | −0,020% (1311, acerto 49%) | 0,159% (121, acerto 50%) | −0,058% (1135, acerto 48%) |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 6% | 0,074% (39, acerto 67%) | −0,022% (586, acerto 44%) | 0,136% (31, acerto 65%) | −0,002% (477, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | todas | 6% | −0,051% (76, acerto 51%) | −0,012% (1412, acerto 47%) | 0,003% (64, acerto 53%) | 0,002% (1172, acerto 47%) |
| O que fazer sem a trava: Entrar ou recompor | pré | 5% | −0,052% (20, acerto 50%) | 0,027% (402, acerto 48%) | 0,041% (18, acerto 56%) | 0,046% (347, acerto 43%) |
| O que fazer sem a trava: Entrar ou recompor | pregão | 6% | −0,004% (53, acerto 47%) | −0,012% (805, acerto 49%) | 0,049% (47, acerto 47%) | 0,010% (674, acerto 51%) |
| O que fazer sem a trava: Entrar ou recompor | pós | 5% | −0,488% (8, acerto 63%) | −0,079% (218, acerto 40%) | −0,741% (6, acerto 67%) | −0,090% (176, acerto 42%) |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 5% | 0,021% (96, acerto 55%) | −0,033% (1675, acerto 43%) | 0,003% (76, acerto 54%) | −0,056% (1353, acerto 46%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 4% | −0,018% (25, acerto 52%) | −0,043% (583, acerto 45%) | 0,014% (20, acerto 60%) | −0,078% (494, acerto 44%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 5% | 0,025% (52, acerto 56%) | −0,012% (775, acerto 44%) | −0,034% (44, acerto 52%) | −0,033% (642, acerto 48%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 5% | 0,049% (21, acerto 52%) | −0,060% (340, acerto 39%) | −0,028% (18, acerto 44%) | −0,092% (248, acerto 43%) |
| O que fazer (tela, com trava): Comprar no recuo | todas | 8% | −0,012% (58, acerto 60%) | 0,010% (633, acerto 49%) | −0,089% (51, acerto 45%) | 0,002% (556, acerto 48%) |
| O que fazer (tela, com trava): Comprar no recuo | pré | 12% | 0,002% (26, acerto 62%) | 0,067% (175, acerto 51%) | −0,184% (25, acerto 36%) | 0,031% (156, acerto 46%) |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 7% | −0,065% (25, acerto 52%) | −0,025% (287, acerto 48%) | −0,015% (23, acerto 48%) | −0,033% (259, acerto 48%) |
| O que fazer (tela, com trava): Comprar no recuo | pós | 6% | 0,113% (8, acerto 88%) | 0,012% (172, acerto 50%) | 0,058% (4, acerto 75%) | 0,029% (144, acerto 50%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 12% | 0,060% (401, acerto 54%) | −0,003% (2985, acerto 48%) | 0,070% (284, acerto 48%) | −0,026% (2428, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 12% | 0,025% (130, acerto 48%) | 0,023% (991, acerto 48%) | −0,100% (102, acerto 40%) | 0,006% (800, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 14% | 0,083% (216, acerto 56%) | −0,004% (1397, acerto 49%) | 0,135% (150, acerto 47%) | −0,046% (1176, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 8% | 0,068% (57, acerto 61%) | −0,039% (623, acerto 43%) | 0,026% (48, acerto 60%) | −0,024% (499, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 6% | 0,047% (68, acerto 53%) | −0,014% (1361, acerto 48%) | 0,078% (55, acerto 58%) | 0,014% (1117, acerto 48%) |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 6% | 0,036% (18, acerto 50%) | 0,005% (390, acerto 48%) | 0,100% (14, acerto 64%) | 0,045% (335, acerto 44%) |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 6% | 0,057% (45, acerto 51%) | −0,019% (778, acerto 49%) | 0,053% (40, acerto 50%) | 0,015% (641, acerto 51%) |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 7% | 0,083% (11, acerto 64%) | −0,035% (207, acerto 42%) | 0,182% (7, acerto 71%) | −0,050% (165, acerto 42%) |
| O que fazer sem a trava: Reduzir no repique | todas | 65% | 0,053% (1434, acerto 56%) | 0,029% (738, acerto 51%) | 0,071% (1282, acerto 55%) | 0,073% (578, acerto 56%) |
| O que fazer sem a trava: Reduzir no repique | pré | 73% | 0,042% (451, acerto 56%) | −0,030% (155, acerto 48%) | 0,100% (409, acerto 56%) | 0,029% (132, acerto 58%) |
| O que fazer sem a trava: Reduzir no repique | pregão | 64% | 0,087% (705, acerto 58%) | 0,069% (382, acerto 53%) | 0,064% (637, acerto 54%) | 0,113% (301, acerto 57%) |
| O que fazer sem a trava: Reduzir no repique | pós | 56% | −0,007% (284, acerto 54%) | −0,004% (204, acerto 48%) | 0,050% (255, acerto 57%) | 0,005% (159, acerto 50%) |
| O que fazer sem a trava: Reduzir posição | todas | 9% | 0,010% (284, acerto 52%) | 0,022% (3053, acerto 53%) | 0,053% (252, acerto 52%) | 0,050% (2547, acerto 52%) |
| O que fazer sem a trava: Reduzir posição | pré | 8% | 0,128% (75, acerto 60%) | 0,017% (975, acerto 53%) | 0,184% (71, acerto 61%) | 0,071% (839, acerto 54%) |
| O que fazer sem a trava: Reduzir posição | pregão | 11% | −0,110% (178, acerto 49%) | 0,032% (1638, acerto 54%) | 0,052% (170, acerto 50%) | 0,045% (1372, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pós | 7% | 0,323% (33, acerto 48%) | 0,003% (456, acerto 48%) | −0,187% (30, acerto 40%) | −0,019% (389, acerto 45%) |
| O que fazer sem a trava: Subir o stop | todas | 15% | 0,114% (366, acerto 56%) | −0,036% (1994, acerto 46%) | 0,123% (348, acerto 57%) | −0,045% (1816, acerto 48%) |
| O que fazer sem a trava: Subir o stop | pré | 15% | 0,044% (145, acerto 51%) | −0,030% (746, acerto 52%) | 0,042% (141, acerto 57%) | −0,021% (693, acerto 52%) |
| O que fazer sem a trava: Subir o stop | pregão | 15% | 0,115% (187, acerto 54%) | −0,037% (969, acerto 43%) | 0,100% (179, acerto 50%) | −0,053% (894, acerto 46%) |
| O que fazer sem a trava: Subir o stop | pós | 12% | 0,552% (38, acerto 89%) | −0,042% (289, acerto 39%) | 0,684% (33, acerto 88%) | −0,039% (252, acerto 42%) |
| O que fazer (tela, com trava): Reduzir no repique | todas | 65% | 0,053% (1434, acerto 56%) | 0,029% (738, acerto 51%) | 0,071% (1282, acerto 55%) | 0,073% (578, acerto 56%) |
| O que fazer (tela, com trava): Reduzir no repique | pré | 73% | 0,042% (451, acerto 56%) | −0,030% (155, acerto 48%) | 0,100% (409, acerto 56%) | 0,029% (132, acerto 58%) |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 64% | 0,087% (705, acerto 58%) | 0,069% (382, acerto 53%) | 0,064% (637, acerto 54%) | 0,113% (301, acerto 57%) |
| O que fazer (tela, com trava): Reduzir no repique | pós | 56% | −0,007% (284, acerto 54%) | −0,004% (204, acerto 48%) | 0,050% (255, acerto 57%) | 0,005% (159, acerto 50%) |
| O que fazer (tela, com trava): Reduzir posição | todas | 9% | 0,010% (284, acerto 52%) | 0,022% (3053, acerto 53%) | 0,053% (252, acerto 52%) | 0,050% (2547, acerto 52%) |
| O que fazer (tela, com trava): Reduzir posição | pré | 8% | 0,128% (75, acerto 60%) | 0,017% (975, acerto 53%) | 0,184% (71, acerto 61%) | 0,071% (839, acerto 54%) |
| O que fazer (tela, com trava): Reduzir posição | pregão | 11% | −0,110% (178, acerto 49%) | 0,032% (1638, acerto 54%) | 0,052% (170, acerto 50%) | 0,045% (1372, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pós | 7% | 0,323% (33, acerto 48%) | 0,003% (456, acerto 48%) | −0,187% (30, acerto 40%) | −0,019% (389, acerto 45%) |
| O que fazer (tela, com trava): Subir o stop | todas | 15% | 0,114% (366, acerto 56%) | −0,036% (1994, acerto 46%) | 0,123% (348, acerto 57%) | −0,045% (1816, acerto 48%) |
| O que fazer (tela, com trava): Subir o stop | pré | 15% | 0,044% (145, acerto 51%) | −0,030% (746, acerto 52%) | 0,042% (141, acerto 57%) | −0,021% (693, acerto 52%) |
| O que fazer (tela, com trava): Subir o stop | pregão | 15% | 0,115% (187, acerto 54%) | −0,037% (969, acerto 43%) | 0,100% (179, acerto 50%) | −0,053% (894, acerto 46%) |
| O que fazer (tela, com trava): Subir o stop | pós | 12% | 0,552% (38, acerto 89%) | −0,042% (289, acerto 39%) | 0,684% (33, acerto 88%) | −0,039% (252, acerto 42%) |
| Entrada ✅: sim | todas | 4% | −0,026% (149, acerto 51%) | −0,014% (3092, acerto 45%) | −0,042% (110, acerto 55%) | −0,032% (2411, acerto 47%) |
| Entrada ✅: sim | pré | 3% | −0,022% (38, acerto 47%) | −0,012% (1089, acerto 48%) | 0,046% (29, acerto 66%) | −0,041% (866, acerto 47%) |
| Entrada ✅: sim | pregão | 4% | −0,061% (85, acerto 52%) | −0,000% (1422, acerto 46%) | −0,122% (69, acerto 51%) | −0,018% (1162, acerto 49%) |
| Entrada ✅: sim | pós | 4% | 0,076% (28, acerto 54%) | −0,054% (629, acerto 36%) | 0,034% (21, acerto 48%) | −0,066% (452, acerto 40%) |
| Divergência hot: sim | todas | 15% | 0,064% (510, acerto 49%) | −0,026% (2936, acerto 47%) | −0,009% (455, acerto 46%) | −0,062% (2672, acerto 48%) |
| Divergência hot: sim | pré | 13% | 0,091% (142, acerto 52%) | 0,012% (930, acerto 47%) | −0,027% (127, acerto 43%) | −0,064% (846, acerto 47%) |
| Divergência hot: sim | pregão | 18% | 0,078% (308, acerto 48%) | −0,043% (1434, acerto 49%) | 0,034% (294, acerto 48%) | −0,076% (1350, acerto 49%) |
| Divergência hot: sim | pós | 10% | −0,059% (65, acerto 45%) | −0,049% (590, acerto 44%) | −0,083% (57, acerto 44%) | −0,042% (526, acerto 45%) |

## O que NÃO foi testado

- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.
- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.
- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).
- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.
- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.
- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).
