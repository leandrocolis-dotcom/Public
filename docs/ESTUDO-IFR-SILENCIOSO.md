# Estudo silencioso do IFR inteligente (modo sombra)

Gerado em 2026-12-19 por `scripts/rsi-silent-study.mjs` (resumo em `data/rsi-silent-study.json`, registros em `data/rsi-silent-journal.json`). Não muda tela, aviso nem regra.

## Conclusão

- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho.
- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): 1432 compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min 0,061% e em 60 min 0,065% (negativo = a trava evitou perda).
- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes 526 com excesso médio 0,043% × coerentes 6195 com −0,012%.
- **Instabilidade**: o "O que fazer" troca 41,4 vezes por ativo por pregão (pré 14,2, pregão 19,5, pós 7,7); cada indicação dura em mediana 15 min e 44% duram 10 min ou menos.
- **Atraso — Entrada ✅: sim**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,28 ATR e a maior queda 4,19 ATR.
- **Atraso — O que fazer sem a trava: Bom ponto de entrada**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,49 ATR e a maior queda 4,53 ATR.
- **Atraso — O que fazer sem a trava: Comprar: alta confirmada**: 32% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,09 ATR e a maior queda 3,40 ATR.
- Custo de ida e volta usado: 0,193% (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).

## Dados e regras

- Fonte: Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=10d nesta rodada). Período 2026-09-23 a 2026-12-18 (61 pregões completos, com pré e pós); validação de 2026-11-18 em diante.
- Ativos (20): AAPL, AMD, AMZN, ARKK, GLD, IWM, META, MSFT, NVDA, QQQ, SMH, SOXL, SPY, SQQQ, TLT, TQQQ, TSLA, XLE, XLF, XLK. Registros (barras em que algo mudou na tela): 61842. Testes (Bonferroni): 875.
- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.

## Por variável (todas as sessões)

Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).

| Indicação | Dir. | n | 15 min | 30 min | 60 min | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito |
|---|---|---|---|---|---|---|---|---|---|---|
| Composto: 25 a 50 | ↑ | 8413 | −0,008% | −0,012% | −0,019% | −0,015% | −0,173% | 48% | 1,000 | reprovado |
| Composto: −25 a 25 | info | 39749 | 0,002% | 0,006% | 0,006% | 0,004% | −0,051% | 48% | – | info |
| Composto: −50 a −25 | ↓ | 6375 | 0,018% | 0,036% | 0,045% | 0,081% | 0,160% | 53% | 1,000 | reprovado |
| Composto: ≤ −50 | ↓ | 3106 | −0,012% | 0,012% | 0,006% | 0,071% | 0,083% | 51% | 1,000 | reprovado |
| Composto: ≥ 50 | ↑ | 4199 | 0,008% | 0,028% | 0,016% | 0,040% | 0,100% | 48% | 1,000 | reprovado |
| Correção: 30–50 | contra/a favor do lado | 4146 | −0,034% | −0,065% | −0,072% | −0,054% | −0,003% | 47% | 1,000 | reprovado |
| Correção: 50–70 | contra/a favor do lado | 111 | −0,061% | −0,023% | −0,073% | −0,105% | 0,129% | 49% | 1,000 | reprovado |
| Correção: < 30 | contra/a favor do lado | 57585 | 0,001% | −0,004% | −0,002% | 0,006% | 0,083% | 51% | 1,000 | reprovado |
| Entrada ✅: sim | ↑ | 4745 | −0,012% | −0,017% | −0,027% | −0,038% | −0,051% | 47% | 1,000 | reprovado |
| Exaustão: 30–50 | contra/a favor do lado | 3672 | 0,021% | 0,045% | 0,060% | 0,061% | 0,139% | 52% | 1,000 | reprovado |
| Exaustão: 50–70 | contra/a favor do lado | 120 | 0,025% | −0,031% | 0,026% | 0,000% | −0,145% | 46% | 1,000 | reprovado |
| Exaustão: < 30 | contra/a favor do lado | 58049 | 0,001% | −0,002% | 0,004% | 0,009% | 0,086% | 51% | 1,000 | reprovado |
| Divergência hot: sim | ↑ | 3941 | −0,001% | −0,005% | −0,047% | −0,027% | −0,132% | 47% | 1,000 | reprovado |
| Momento: 25 a 50 | ↑ | 12278 | −0,011% | −0,011% | −0,008% | −0,006% | −0,076% | 46% | 1,000 | reprovado |
| Momento: −25 a 25 | info | 30225 | 0,002% | 0,001% | 0,006% | 0,018% | −0,104% | 49% | – | info |
| Momento: −50 a −25 | ↓ | 9528 | −0,012% | −0,011% | 0,002% | 0,019% | 0,078% | 50% | 1,000 | reprovado |
| Momento: ≤ −50 | ↓ | 4146 | −0,031% | −0,036% | −0,032% | −0,012% | 0,104% | 49% | 1,000 | reprovado |
| Momento: ≥ 50 | ↑ | 5665 | −0,032% | −0,025% | −0,071% | −0,048% | −0,007% | 45% | 1,000 | reprovado |
| Tendência: 25 a 50 | ↑ | 5097 | 0,008% | −0,009% | −0,010% | 0,003% | −0,044% | 49% | 1,000 | reprovado |
| Tendência: −25 a 25 | info | 32835 | −0,001% | 0,007% | 0,003% | −0,002% | −0,025% | 48% | – | info |
| Tendência: −50 a −25 | ↓ | 3339 | 0,009% | −0,002% | 0,002% | −0,001% | 0,123% | 52% | 1,000 | reprovado |
| Tendência: ≤ −50 | ↓ | 9436 | 0,013% | 0,035% | 0,048% | 0,073% | 0,152% | 53% | 1,000 | reprovado |
| Tendência: ≥ 50 | ↑ | 11135 | 0,004% | 0,005% | 0,017% | 0,019% | 0,027% | 48% | 1,000 | reprovado |
| Estado: Atenção | info | 2907 | −0,003% | 0,001% | −0,010% | 0,006% | −0,017% | 47% | – | info |
| Estado: Correção | contra/a favor do lado | 3625 | 0,013% | 0,011% | 0,030% | 0,041% | 0,087% | 51% | 1,000 | reprovado |
| Estado: Deterioração | contra/a favor do lado | 4016 | 0,004% | −0,010% | −0,010% | 0,029% | 0,141% | 51% | 1,000 | reprovado |
| Estado: Normal | info | 10213 | 0,004% | 0,002% | −0,007% | −0,010% | −0,087% | 48% | – | info |
| Estado: Normalização | contra/a favor do lado | 9807 | 0,013% | 0,004% | −0,016% | −0,014% | 0,090% | 50% | 1,000 | reprovado |
| Estado: Recuperação | contra/a favor do lado | 1766 | −0,024% | −0,022% | −0,018% | −0,014% | 0,010% | 46% | 1,000 | reprovado |
| Estado: Retomada | contra/a favor do lado | 4226 | 0,001% | −0,019% | −0,033% | −0,067% | −0,128% | 47% | 1,000 | reprovado |
| Estado: Possível reversão | contra/a favor do lado | 1247 | −0,005% | −0,004% | −0,006% | −0,024% | −0,017% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Aguardar | info | 5543 | −0,001% | 0,006% | 0,002% | −0,022% | −0,155% | 47% | – | info |
| O que fazer sem a trava: Aguardar o recuo | info | 1771 | −0,002% | 0,014% | 0,011% | −0,015% | 0,079% | 51% | – | info |
| O que fazer sem a trava: Bom ponto de entrada | ↑ | 2594 | −0,012% | −0,025% | −0,039% | −0,030% | −0,042% | 46% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar no recuo | ↑ | 775 | 0,003% | −0,003% | −0,019% | 0,005% | 0,197% | 46% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar: alta confirmada | ↑ | 4115 | −0,009% | 0,003% | −0,015% | 0,007% | 0,040% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Entrar ou recompor | ↑ | 1616 | −0,017% | −0,007% | 0,013% | 0,031% | 0,116% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Manter | info | 12177 | −0,004% | −0,010% | 0,014% | 0,010% | −0,099% | 48% | – | info |
| O que fazer sem a trava: Não comprar | info | 9096 | 0,004% | 0,017% | 0,003% | −0,000% | −0,086% | 49% | – | info |
| O que fazer sem a trava: Não comprar agora | info | 2067 | −0,019% | −0,017% | −0,027% | −0,032% | 0,057% | 47% | – | info |
| O que fazer sem a trava: Reduzir no repique | ↓ | 2427 | 0,023% | 0,038% | 0,068% | 0,062% | 0,158% | 55% | 1,000 | reprovado |
| O que fazer sem a trava: Reduzir posição | ↓ | 3683 | −0,014% | 0,021% | 0,043% | 0,052% | 0,240% | 52% | 1,000 | reprovado |
| O que fazer sem a trava: Subir o stop | ↓ | 2526 | −0,009% | −0,015% | −0,018% | −0,057% | −0,079% | 49% | 1,000 | reprovado |
| O que fazer (tela, com trava): Aguardar | info | 5543 | −0,001% | 0,006% | 0,002% | −0,022% | −0,155% | 47% | – | info |
| O que fazer (tela, com trava): Aguardar o recuo | info | 1771 | −0,002% | 0,014% | 0,011% | −0,015% | 0,079% | 51% | – | info |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | info | 443 | 0,047% | 0,127% | 0,182% | 0,287% | 0,862% | 58% | – | info |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | info | 1315 | 0,053% | 0,052% | 0,037% | 0,082% | 0,125% | 51% | – | info |
| O que fazer (tela, com trava): Bom ponto de entrada | ↑ | 2412 | −0,014% | −0,036% | −0,051% | −0,064% | −0,043% | 45% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar no recuo | ↑ | 755 | 0,008% | −0,006% | −0,022% | −0,024% | 0,168% | 46% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar: alta confirmada | ↑ | 4638 | −0,011% | 0,006% | −0,013% | 0,018% | 0,040% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Entrar ou recompor | ↑ | 1634 | −0,017% | −0,011% | 0,022% | 0,058% | 0,216% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Manter | info | 12177 | −0,004% | −0,010% | 0,014% | 0,010% | −0,099% | 48% | – | info |
| O que fazer (tela, com trava): Não comprar | info | 9096 | 0,004% | 0,017% | 0,003% | −0,000% | −0,086% | 49% | – | info |
| O que fazer (tela, com trava): Não comprar agora | info | 2067 | −0,019% | −0,017% | −0,027% | −0,032% | 0,057% | 47% | – | info |
| O que fazer (tela, com trava): Reduzir no repique | ↓ | 2427 | 0,023% | 0,038% | 0,068% | 0,062% | 0,158% | 55% | 1,000 | reprovado |
| O que fazer (tela, com trava): Reduzir posição | ↓ | 3683 | −0,014% | 0,021% | 0,043% | 0,052% | 0,240% | 52% | 1,000 | reprovado |
| O que fazer (tela, com trava): Subir o stop | ↓ | 2526 | −0,009% | −0,015% | −0,018% | −0,057% | −0,079% | 49% | 1,000 | reprovado |
| todoD: Aguardar | info | 663 | 0,009% | 0,018% | 0,034% | −0,001% | 0,031% | 47% | – | info |
| todoD: Aguardar o recuo | info | 257 | −0,007% | 0,020% | 0,072% | 0,127% | 0,852% | 57% | – | info |
| todoD: Aguardar: esticado, espere recuo | info | 443 | 0,047% | 0,127% | 0,182% | 0,287% | 0,862% | 58% | – | info |
| todoD: Aguardar: faixa de baixa | info | 44 | −0,046% | 0,086% | 0,041% | −0,031% | −0,554% | 45% | – | info |
| todoD: Aguardar: preço caindo agora | info | 67 | 0,058% | 0,178% | 0,139% | 0,524% | 1,514% | 60% | – | info |
| todoD: Aguardar: tendência curta de baixa | info | 17 | −0,052% | −0,101% | −0,017% | −0,023% | −0,084% | 40% | – | info |
| todoD: Bom ponto de entrada | ↑ | 190 | −0,073% | −0,118% | −0,033% | −0,099% | 1,482% | 50% | 1,000 | reprovado |
| todoD: Comprar no recuo | ↑ | 74 | 0,131% | 0,223% | 0,299% | 0,280% | 0,917% | 56% | 1,000 | reprovado |
| todoD: Comprar: recuo na alta | ↑ | 475 | 0,010% | 0,001% | 0,009% | 0,134% | 0,644% | 53% | 1,000 | reprovado |
| todoD: Entrar ou recompor | ↑ | 281 | 0,021% | 0,073% | 0,170% | 0,436% | 1,647% | 61% | 1,000 | reprovado |
| todoD: Manter | info | 1620 | 0,008% | 0,012% | 0,047% | 0,103% | 0,384% | 51% | – | info |
| todoD: Não comprar | info | 1624 | 0,016% | 0,024% | −0,001% | 0,070% | 0,456% | 50% | – | info |
| todoD: Não comprar agora | info | 362 | 0,009% | 0,068% | 0,038% | 0,038% | 0,803% | 49% | – | info |
| Trava do preço: compra que a trava virou Aguardar | ↑ | 1758 | 0,048% | 0,061% | 0,065% | 0,120% | 0,178% | 53% | 1,000 | reprovado |

## Por sessão (60 min, excesso e n)

| Indicação | Pré | Pregão | Pós |
|---|---|---|---|
| Composto: 25 a 50 | 0,016% (1088) | −0,015% (1441) | −0,123% (473) |
| Composto: −25 a 25 | 0,027% (3796) | −0,018% (4639) | 0,012% (2105) |
| Composto: −50 a −25 | 0,003% (1044) | 0,100% (1506) | −0,020% (550) |
| Composto: ≤ −50 | −0,033% (528) | 0,043% (847) | −0,011% (238) |
| Composto: ≥ 50 | 0,030% (705) | 0,019% (816) | −0,101% (178) |
| Correção: 30–50 | −0,036% (403) | −0,049% (1296) | −0,167% (508) |
| Correção: 50–70 | 0,183% (6) | 0,006% (57) | −0,312% (25) |
| Correção: < 30 | −0,016% (5250) | 0,018% (6430) | −0,014% (2679) |
| Entrada ✅: sim | −0,006% (978) | −0,043% (1134) | −0,060% (423) |
| Exaustão: 30–50 | 0,026% (770) | 0,096% (1131) | 0,077% (278) |
| Exaustão: 50–70 | −0,090% (36) | 0,157% (67) | −0,549% (8) |
| Exaustão: < 30 | −0,017% (5170) | 0,018% (6502) | −0,009% (2809) |
| Divergência hot: sim | −0,033% (1356) | −0,059% (1575) | −0,051% (554) |
| Momento: 25 a 50 | 0,013% (2382) | −0,034% (2949) | 0,001% (1048) |
| Momento: −25 a 25 | 0,021% (3882) | −0,009% (5100) | −0,003% (2301) |
| Momento: −50 a −25 | −0,026% (2071) | 0,028% (2787) | −0,024% (998) |
| Momento: ≤ −50 | −0,049% (1213) | 0,017% (1383) | −0,130% (419) |
| Momento: ≥ 50 | −0,004% (1513) | −0,055% (1598) | −0,263% (473) |
| Tendência: 25 a 50 | 0,039% (646) | −0,046% (831) | −0,018% (280) |
| Tendência: −25 a 25 | 0,026% (3094) | −0,013% (3658) | 0,013% (1669) |
| Tendência: −50 a −25 | 0,027% (618) | −0,010% (850) | −0,016% (259) |
| Tendência: ≤ −50 | 0,019% (1109) | 0,078% (1677) | −0,011% (621) |
| Tendência: ≥ 50 | 0,025% (1058) | 0,006% (1318) | −0,048% (403) |
| Estado: Atenção | 0,019% (906) | −0,028% (1182) | −0,023% (316) |
| Estado: Correção | 0,029% (914) | 0,039% (1323) | 0,019% (560) |
| Estado: Deterioração | −0,017% (1407) | −0,002% (1748) | 0,021% (470) |
| Estado: Normal | 0,006% (2683) | −0,019% (3411) | −0,015% (1354) |
| Estado: Normalização | −0,039% (2357) | −0,008% (3357) | 0,006% (1376) |
| Estado: Recuperação | −0,012% (422) | −0,031% (653) | −0,003% (377) |
| Estado: Retomada | −0,022% (1005) | −0,037% (1769) | −0,003% (438) |
| Estado: Possível reversão | −0,026% (500) | 0,014% (528) | −0,004% (145) |
| O que fazer sem a trava: Aguardar | 0,006% (1656) | −0,005% (2054) | −0,018% (577) |
| O que fazer sem a trava: Aguardar o recuo | 0,038% (461) | −0,016% (605) | −0,000% (247) |
| O que fazer sem a trava: Bom ponto de entrada | −0,022% (573) | −0,046% (661) | −0,080% (233) |
| O que fazer sem a trava: Comprar no recuo | 0,011% (184) | −0,050% (255) | −0,002% (135) |
| O que fazer sem a trava: Comprar: alta confirmada | 0,011% (1114) | −0,035% (1256) | 0,008% (509) |
| O que fazer sem a trava: Entrar ou recompor | 0,057% (356) | 0,008% (647) | −0,060% (147) |
| O que fazer sem a trava: Manter | 0,049% (2666) | −0,002% (3571) | −0,009% (1449) |
| O que fazer sem a trava: Não comprar | 0,028% (2098) | −0,017% (2757) | 0,017% (1213) |
| O que fazer sem a trava: Não comprar agora | −0,021% (663) | −0,000% (719) | −0,186% (178) |
| O que fazer sem a trava: Reduzir no repique | 0,074% (624) | 0,077% (911) | 0,030% (405) |
| O que fazer sem a trava: Reduzir posição | 0,050% (1010) | 0,047% (1480) | −0,026% (407) |
| O que fazer sem a trava: Subir o stop | −0,015% (829) | −0,023% (1012) | 0,046% (257) |
| O que fazer (tela, com trava): Aguardar | 0,006% (1656) | −0,005% (2054) | −0,018% (577) |
| O que fazer (tela, com trava): Aguardar o recuo | 0,038% (461) | −0,016% (605) | −0,000% (247) |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | 0,330% (108) | 0,128% (131) | −0,040% (51) |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | −0,039% (271) | 0,072% (567) | 0,009% (136) |
| O que fazer (tela, com trava): Bom ponto de entrada | −0,044% (546) | −0,052% (616) | −0,075% (225) |
| O que fazer (tela, com trava): Comprar no recuo | −0,003% (172) | −0,055% (249) | 0,006% (136) |
| O que fazer (tela, com trava): Comprar: alta confirmada | −0,003% (1152) | −0,024% (1326) | −0,018% (548) |
| O que fazer (tela, com trava): Entrar ou recompor | 0,060% (338) | 0,016% (613) | −0,038% (143) |
| O que fazer (tela, com trava): Manter | 0,049% (2666) | −0,002% (3571) | −0,009% (1449) |
| O que fazer (tela, com trava): Não comprar | 0,028% (2098) | −0,017% (2757) | 0,017% (1213) |
| O que fazer (tela, com trava): Não comprar agora | −0,021% (663) | −0,000% (719) | −0,186% (178) |
| O que fazer (tela, com trava): Reduzir no repique | 0,074% (624) | 0,077% (911) | 0,030% (405) |
| O que fazer (tela, com trava): Reduzir posição | 0,050% (1010) | 0,047% (1480) | −0,026% (407) |
| O que fazer (tela, com trava): Subir o stop | −0,015% (829) | −0,023% (1012) | 0,046% (257) |
| todoD: Aguardar | 0,174% (210) | −0,050% (225) | −0,104% (80) |
| todoD: Aguardar o recuo | 0,064% (66) | 0,069% (68) | 0,019% (36) |
| todoD: Aguardar: esticado, espere recuo | 0,330% (108) | 0,128% (131) | −0,040% (51) |
| todoD: Aguardar: faixa de baixa | 0,181% (14) | −0,037% (14) | −0,241% (3) |
| todoD: Aguardar: preço caindo agora | −0,180% (14) | 0,294% (25) | 0,192% (11) |
| todoD: Aguardar: tendência curta de baixa | −0,196% (2) | 0,017% (6) | 0,060% (2) |
| todoD: Bom ponto de entrada | 0,031% (53) | −0,070% (52) | −0,038% (20) |
| todoD: Comprar no recuo | 0,703% (18) | 0,117% (16) | 0,025% (16) |
| todoD: Comprar: recuo na alta | 0,044% (89) | 0,017% (99) | −0,027% (54) |
| todoD: Entrar ou recompor | 0,211% (46) | 0,241% (70) | 0,002% (40) |
| todoD: Manter | 0,100% (349) | 0,043% (460) | −0,018% (187) |
| todoD: Não comprar | 0,131% (367) | −0,088% (425) | −0,038% (180) |
| todoD: Não comprar agora | −0,099% (111) | 0,160% (131) | 0,044% (21) |
| Trava do preço: compra que a trava virou Aguardar | 0,068% (368) | 0,076% (678) | −0,019% (178) |

## Atraso

Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.

| Indicação | Sessão | n | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE | MAE | Tardio |
|---|---|---|---|---|---|---|---|---|
| Entrada ✅: sim | todas | 4745 | 85% | 10 | 45 | 3,28 | 4,19 | 42% |
| Entrada ✅: sim | pré | 1773 | 96% | 15 | 65 | 4,33 | 4,94 | 46% |
| Entrada ✅: sim | pregão | 2070 | 89% | 10 | 45 | 2,80 | 4,11 | 44% |
| Entrada ✅: sim | pós | 902 | 56% | 15 | 25 | 2,27 | 2,85 | 33% |
| Divergência hot: sim | todas | 3941 | 86% | 10 | 45 | 2,73 | 3,08 | 31% |
| Divergência hot: sim | pré | 1500 | 94% | 15 | 55 | 3,22 | 3,54 | 34% |
| Divergência hot: sim | pregão | 1755 | 89% | 10 | 45 | 2,48 | 2,86 | 31% |
| Divergência hot: sim | pós | 686 | 60% | 15 | 30 | 2,28 | 2,65 | 25% |
| Estado: Correção | todas | 3625 | 88% | 10 | 50 | 3,62 | 3,26 | 25% |
| Estado: Correção | pré | 1110 | 97% | 10 | 70 | 4,64 | 4,41 | 30% |
| Estado: Correção | pregão | 1716 | 91% | 10 | 50 | 3,32 | 2,93 | 26% |
| Estado: Correção | pós | 799 | 69% | 10 | 30 | 2,83 | 2,34 | 17% |
| Estado: Deterioração | todas | 4016 | 91% | 10 | 60 | 3,57 | 3,26 | 20% |
| Estado: Deterioração | pré | 1554 | 97% | 10 | 75 | 4,45 | 4,17 | 22% |
| Estado: Deterioração | pregão | 1905 | 90% | 10 | 55 | 3,00 | 2,63 | 20% |
| Estado: Deterioração | pós | 557 | 73% | 10 | 25 | 2,99 | 2,86 | 15% |
| Estado: Normalização | todas | 9807 | 88% | 10 | 55 | 3,37 | 2,99 | 17% |
| Estado: Normalização | pré | 3084 | 97% | 15 | 70 | 3,80 | 3,56 | 20% |
| Estado: Normalização | pregão | 4668 | 91% | 10 | 55 | 3,11 | 2,60 | 17% |
| Estado: Normalização | pós | 2055 | 69% | 15 | 30 | 3,33 | 3,00 | 12% |
| Estado: Recuperação | todas | 1766 | 83% | 15 | 50 | 3,06 | 3,87 | 16% |
| Estado: Recuperação | pré | 489 | 93% | 10 | 60 | 4,64 | 5,47 | 18% |
| Estado: Recuperação | pregão | 784 | 89% | 10 | 50 | 2,65 | 3,31 | 18% |
| Estado: Recuperação | pós | 493 | 63% | 15 | 30 | 2,12 | 3,16 | 11% |
| Estado: Retomada | todas | 4226 | 89% | 10 | 50 | 3,28 | 3,61 | 22% |
| Estado: Retomada | pré | 1279 | 96% | 10 | 65 | 4,65 | 5,09 | 23% |
| Estado: Retomada | pregão | 2339 | 89% | 10 | 45 | 2,67 | 3,14 | 22% |
| Estado: Retomada | pós | 608 | 75% | 10 | 25 | 2,74 | 2,25 | 22% |
| Estado: Possível reversão | todas | 1247 | 93% | 10 | 50 | 2,85 | 2,82 | 31% |
| Estado: Possível reversão | pré | 516 | 97% | 20 | 65 | 3,14 | 2,98 | 34% |
| Estado: Possível reversão | pregão | 573 | 93% | 5 | 45 | 2,63 | 2,70 | 28% |
| Estado: Possível reversão | pós | 158 | 75% | 10 | 30 | 2,71 | 2,74 | 34% |
| O que fazer sem a trava: Bom ponto de entrada | todas | 2594 | 85% | 10 | 45 | 3,49 | 4,53 | 42% |
| O que fazer sem a trava: Bom ponto de entrada | pré | 958 | 95% | 10 | 60 | 4,46 | 5,07 | 43% |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 1157 | 89% | 10 | 40 | 2,97 | 4,39 | 44% |
| O que fazer sem a trava: Bom ponto de entrada | pós | 479 | 57% | 15 | 25 | 2,78 | 3,75 | 35% |
| O que fazer sem a trava: Comprar no recuo | todas | 775 | 83% | 10 | 45 | 3,42 | 4,82 | 10% |
| O que fazer sem a trava: Comprar no recuo | pré | 231 | 95% | 10 | 65 | 4,90 | 5,40 | 11% |
| O que fazer sem a trava: Comprar no recuo | pregão | 341 | 88% | 10 | 45 | 3,16 | 4,41 | 12% |
| O que fazer sem a trava: Comprar no recuo | pós | 203 | 62% | 10 | 30 | 2,15 | 4,87 | 4% |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 4115 | 86% | 10 | 45 | 3,09 | 3,40 | 32% |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 1524 | 94% | 15 | 65 | 3,60 | 4,17 | 35% |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 1785 | 89% | 10 | 40 | 2,81 | 3,25 | 33% |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 806 | 62% | 15 | 35 | 2,76 | 2,24 | 26% |
| O que fazer sem a trava: Entrar ou recompor | todas | 1616 | 88% | 10 | 50 | 3,14 | 4,03 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pré | 485 | 96% | 10 | 70 | 4,94 | 4,99 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pregão | 889 | 88% | 10 | 45 | 2,44 | 4,01 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pós | 242 | 73% | 10 | 30 | 2,11 | 2,14 | 48% |
| O que fazer sem a trava: Reduzir no repique | todas | 2427 | 89% | 10 | 50 | 3,28 | 3,06 | 10% |
| O que fazer sem a trava: Reduzir no repique | pré | 734 | 97% | 10 | 70 | 4,24 | 3,97 | 8% |
| O que fazer sem a trava: Reduzir no repique | pregão | 1148 | 91% | 10 | 50 | 3,07 | 2,90 | 11% |
| O que fazer sem a trava: Reduzir no repique | pós | 545 | 74% | 10 | 35 | 2,42 | 2,12 | 8% |
| O que fazer sem a trava: Reduzir posição | todas | 3683 | 91% | 10 | 55 | 3,24 | 3,15 | 45% |
| O que fazer sem a trava: Reduzir posição | pré | 1234 | 98% | 15 | 80 | 4,36 | 3,92 | 46% |
| O que fazer sem a trava: Reduzir posição | pregão | 1924 | 91% | 10 | 50 | 2,70 | 2,70 | 43% |
| O que fazer sem a trava: Reduzir posição | pós | 525 | 72% | 10 | 30 | 2,56 | 3,02 | 47% |
| O que fazer sem a trava: Subir o stop | todas | 2526 | 90% | 10 | 55 | 3,49 | 3,32 | 33% |
| O que fazer sem a trava: Subir o stop | pré | 979 | 97% | 10 | 65 | 4,48 | 4,33 | 36% |
| O que fazer sem a trava: Subir o stop | pregão | 1202 | 90% | 10 | 50 | 2,90 | 2,59 | 34% |
| O que fazer sem a trava: Subir o stop | pós | 345 | 67% | 10 | 25 | 2,67 | 2,98 | 22% |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 2412 | 85% | 10 | 40 | 3,45 | 4,60 | 40% |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 886 | 95% | 10 | 60 | 4,30 | 5,20 | 41% |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 1067 | 89% | 10 | 40 | 2,98 | 4,50 | 42% |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 459 | 57% | 15 | 25 | 2,86 | 3,65 | 33% |
| O que fazer (tela, com trava): Comprar no recuo | todas | 755 | 84% | 10 | 45 | 3,42 | 4,89 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pré | 221 | 95% | 10 | 65 | 4,92 | 5,51 | 10% |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 331 | 89% | 10 | 45 | 3,18 | 4,50 | 11% |
| O que fazer (tela, com trava): Comprar no recuo | pós | 203 | 63% | 10 | 30 | 2,14 | 4,86 | 3% |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 4638 | 86% | 10 | 45 | 3,01 | 3,25 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 1663 | 94% | 15 | 65 | 3,63 | 4,08 | 34% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 2064 | 89% | 10 | 45 | 2,67 | 3,02 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 911 | 62% | 15 | 35 | 2,63 | 2,22 | 25% |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 1634 | 88% | 10 | 50 | 3,20 | 4,01 | 44% |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 483 | 96% | 10 | 70 | 5,23 | 4,96 | 43% |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 903 | 87% | 10 | 45 | 2,39 | 4,01 | 45% |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 248 | 73% | 10 | 30 | 2,18 | 2,04 | 42% |
| O que fazer (tela, com trava): Reduzir no repique | todas | 2427 | 89% | 10 | 50 | 3,28 | 3,06 | 10% |
| O que fazer (tela, com trava): Reduzir no repique | pré | 734 | 97% | 10 | 70 | 4,24 | 3,97 | 8% |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 1148 | 91% | 10 | 50 | 3,07 | 2,90 | 11% |
| O que fazer (tela, com trava): Reduzir no repique | pós | 545 | 74% | 10 | 35 | 2,42 | 2,12 | 8% |
| O que fazer (tela, com trava): Reduzir posição | todas | 3683 | 91% | 10 | 55 | 3,24 | 3,15 | 45% |
| O que fazer (tela, com trava): Reduzir posição | pré | 1234 | 98% | 15 | 80 | 4,36 | 3,92 | 46% |
| O que fazer (tela, com trava): Reduzir posição | pregão | 1924 | 91% | 10 | 50 | 2,70 | 2,70 | 43% |
| O que fazer (tela, com trava): Reduzir posição | pós | 525 | 72% | 10 | 30 | 2,56 | 3,02 | 47% |
| O que fazer (tela, com trava): Subir o stop | todas | 2526 | 90% | 10 | 55 | 3,49 | 3,32 | 33% |
| O que fazer (tela, com trava): Subir o stop | pré | 979 | 97% | 10 | 65 | 4,48 | 4,33 | 36% |
| O que fazer (tela, com trava): Subir o stop | pregão | 1202 | 90% | 10 | 50 | 2,90 | 2,59 | 34% |
| O que fazer (tela, com trava): Subir o stop | pós | 345 | 67% | 10 | 25 | 2,67 | 2,98 | 22% |
| todoD: Bom ponto de entrada | todas | 190 | 91% | 15 | 50 | 2,66 | 4,03 | 37% |
| todoD: Bom ponto de entrada | pré | 76 | 100% | 15 | 60 | 3,99 | 4,83 | 39% |
| todoD: Bom ponto de entrada | pregão | 79 | 89% | 15 | 40 | 1,87 | 4,17 | 38% |
| todoD: Bom ponto de entrada | pós | 35 | 74% | 20 | 40 | 1,54 | 1,94 | 31% |
| todoD: Comprar no recuo | todas | 74 | 89% | 10 | 75 | 4,45 | 3,03 | 9% |
| todoD: Comprar no recuo | pré | 24 | 100% | 5 | 75 | 9,33 | 4,84 | 8% |
| todoD: Comprar no recuo | pregão | 25 | 96% | 15 | 45 | 2,48 | 2,36 | 20% |
| todoD: Comprar no recuo | pós | 25 | 72% | 10 | 55 | 1,62 | 1,92 | 0% |
| todoD: Comprar: recuo na alta | todas | 475 | 89% | 10 | 65 | 3,78 | 3,70 | 7% |
| todoD: Comprar: recuo na alta | pré | 176 | 99% | 15 | 85 | 5,82 | 4,17 | 6% |
| todoD: Comprar: recuo na alta | pregão | 175 | 93% | 10 | 60 | 3,26 | 4,56 | 7% |
| todoD: Comprar: recuo na alta | pós | 124 | 69% | 15 | 30 | 1,55 | 1,74 | 10% |
| todoD: Entrar ou recompor | todas | 281 | 92% | 10 | 70 | 3,65 | 3,31 | 40% |
| todoD: Entrar ou recompor | pré | 83 | 99% | 10 | 85 | 6,65 | 5,10 | 31% |
| todoD: Entrar ou recompor | pregão | 128 | 93% | 10 | 65 | 2,63 | 3,08 | 50% |
| todoD: Entrar ou recompor | pós | 70 | 81% | 10 | 45 | 1,87 | 1,52 | 33% |
| Trava do preço: compra que a trava virou Aguardar | todas | 1758 | 89% | 10 | 55 | 2,71 | 2,65 | 30% |
| Trava do preço: compra que a trava virou Aguardar | pré | 509 | 94% | 10 | 65 | 4,29 | 3,82 | 33% |
| Trava do preço: compra que a trava virou Aguardar | pregão | 966 | 91% | 10 | 50 | 2,14 | 2,31 | 26% |
| Trava do preço: compra que a trava virou Aguardar | pós | 283 | 76% | 10 | 30 | 1,86 | 1,72 | 36% |

## Incoerência: comprar com preço caindo

Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar "alta confirmada" com o preço caindo no pós). Excesso em 30 e 60 min.

| Indicação | Sessão | % incoerentes | Incoerentes 30 min | Coerentes 30 min | Incoerentes 60 min | Coerentes 60 min |
|---|---|---|---|---|---|---|
| O que fazer sem a trava: Bom ponto de entrada | todas | 4% | 0,067% (87, acerto 57%) | −0,031% (1581, acerto 43%) | 0,005% (65, acerto 55%) | −0,048% (1277, acerto 45%) |
| O que fazer sem a trava: Bom ponto de entrada | pré | 4% | −0,017% (24, acerto 54%) | −0,026% (558, acerto 46%) | 0,028% (17, acerto 71%) | −0,041% (468, acerto 46%) |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 5% | 0,096% (51, acerto 55%) | −0,014% (746, acerto 44%) | −0,024% (43, acerto 51%) | −0,047% (618, acerto 47%) |
| O que fazer sem a trava: Bom ponto de entrada | pós | 4% | 0,085% (15, acerto 67%) | −0,076% (298, acerto 38%) | −0,033% (13, acerto 38%) | −0,084% (218, acerto 39%) |
| O que fazer sem a trava: Comprar no recuo | todas | 10% | −0,058% (63, acerto 59%) | 0,004% (565, acerto 47%) | −0,135% (58, acerto 45%) | −0,003% (498, acerto 47%) |
| O que fazer sem a trava: Comprar no recuo | pré | 14% | −0,061% (29, acerto 59%) | 0,094% (155, acerto 52%) | −0,247% (29, acerto 41%) | 0,079% (138, acerto 49%) |
| O que fazer sem a trava: Comprar no recuo | pregão | 9% | −0,098% (28, acerto 54%) | −0,040% (252, acerto 44%) | −0,042% (26, acerto 42%) | −0,050% (229, acerto 45%) |
| O que fazer sem a trava: Comprar no recuo | pós | 5% | 0,130% (7, acerto 86%) | −0,015% (158, acerto 48%) | 0,060% (4, acerto 75%) | −0,004% (131, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 9% | 0,080% (302, acerto 54%) | −0,007% (2811, acerto 48%) | 0,079% (234, acerto 49%) | −0,028% (2338, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 10% | 0,085% (108, acerto 48%) | 0,018% (934, acerto 48%) | −0,051% (93, acerto 42%) | 0,019% (771, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 10% | 0,085% (157, acerto 55%) | −0,020% (1311, acerto 49%) | 0,161% (121, acerto 50%) | −0,056% (1135, acerto 48%) |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 6% | 0,075% (39, acerto 67%) | −0,022% (586, acerto 44%) | 0,137% (31, acerto 65%) | −0,000% (477, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | todas | 6% | −0,051% (74, acerto 51%) | −0,006% (1238, acerto 47%) | 0,007% (62, acerto 53%) | 0,014% (1041, acerto 47%) |
| O que fazer sem a trava: Entrar ou recompor | pré | 5% | −0,051% (20, acerto 50%) | 0,043% (362, acerto 49%) | 0,043% (18, acerto 56%) | 0,062% (314, acerto 44%) |
| O que fazer sem a trava: Entrar ou recompor | pregão | 7% | −0,001% (51, acerto 47%) | −0,016% (710, acerto 48%) | 0,050% (45, acerto 44%) | 0,005% (602, acerto 50%) |
| O que fazer sem a trava: Entrar ou recompor | pós | 5% | −0,487% (8, acerto 63%) | −0,063% (176, acerto 40%) | −0,737% (6, acerto 67%) | −0,031% (141, acerto 48%) |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 5% | 0,012% (85, acerto 56%) | −0,041% (1487, acerto 43%) | −0,007% (67, acerto 52%) | −0,063% (1208, acerto 44%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 4% | −0,017% (24, acerto 54%) | −0,043% (528, acerto 45%) | 0,020% (19, acerto 63%) | −0,070% (451, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 5% | 0,000% (48, acerto 52%) | −0,024% (694, acerto 43%) | −0,056% (41, acerto 49%) | −0,051% (575, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 4% | 0,085% (15, acerto 67%) | −0,076% (285, acerto 38%) | −0,033% (13, acerto 38%) | −0,078% (210, acerto 41%) |
| O que fazer (tela, com trava): Comprar no recuo | todas | 8% | −0,002% (52, acerto 62%) | −0,006% (561, acerto 47%) | −0,102% (47, acerto 45%) | −0,012% (492, acerto 47%) |
| O que fazer (tela, com trava): Comprar no recuo | pré | 13% | 0,019% (24, acerto 63%) | 0,061% (151, acerto 50%) | −0,186% (24, acerto 38%) | 0,044% (134, acerto 48%) |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 7% | −0,066% (22, acerto 55%) | −0,044% (253, acerto 44%) | −0,036% (20, acerto 45%) | −0,056% (229, acerto 45%) |
| O que fazer (tela, com trava): Comprar no recuo | pós | 5% | 0,130% (7, acerto 86%) | −0,005% (158, acerto 49%) | 0,060% (4, acerto 75%) | 0,004% (132, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 12% | 0,061% (401, acerto 54%) | −0,002% (2985, acerto 48%) | 0,072% (284, acerto 48%) | −0,024% (2428, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 12% | 0,026% (130, acerto 48%) | 0,023% (991, acerto 48%) | −0,098% (102, acerto 40%) | 0,008% (800, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 14% | 0,084% (216, acerto 56%) | −0,003% (1397, acerto 49%) | 0,137% (150, acerto 47%) | −0,045% (1176, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 8% | 0,068% (57, acerto 61%) | −0,038% (623, acerto 43%) | 0,028% (48, acerto 60%) | −0,023% (499, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 6% | 0,039% (58, acerto 53%) | −0,014% (1211, acerto 47%) | 0,076% (47, acerto 57%) | 0,019% (1004, acerto 48%) |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 6% | 0,076% (16, acerto 56%) | 0,017% (357, acerto 49%) | 0,130% (12, acerto 67%) | 0,055% (308, acerto 45%) |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 6% | 0,039% (41, acerto 49%) | −0,026% (692, acerto 48%) | 0,039% (37, acerto 46%) | 0,014% (576, acerto 50%) |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 6% | 0,059% (7, acerto 71%) | −0,045% (172, acerto 42%) | 0,210% (4, acerto 75%) | −0,045% (139, acerto 45%) |
| O que fazer sem a trava: Reduzir no repique | todas | 65% | 0,050% (1385, acerto 56%) | 0,025% (713, acerto 51%) | 0,068% (1240, acerto 55%) | 0,072% (560, acerto 56%) |
| O que fazer sem a trava: Reduzir no repique | pré | 74% | 0,035% (436, acerto 56%) | −0,044% (142, acerto 49%) | 0,098% (394, acerto 55%) | 0,020% (122, acerto 57%) |
| O que fazer sem a trava: Reduzir no repique | pregão | 64% | 0,085% (681, acerto 58%) | 0,064% (375, acerto 53%) | 0,060% (615, acerto 53%) | 0,113% (296, acerto 57%) |
| O que fazer sem a trava: Reduzir no repique | pós | 56% | −0,008% (274, acerto 53%) | −0,004% (199, acerto 48%) | 0,047% (248, acerto 57%) | 0,006% (156, acerto 51%) |
| O que fazer sem a trava: Reduzir posição | todas | 9% | 0,008% (278, acerto 52%) | 0,025% (2928, acerto 53%) | 0,054% (246, acerto 52%) | 0,053% (2438, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pré | 8% | 0,133% (74, acerto 61%) | 0,022% (928, acerto 53%) | 0,185% (70, acerto 61%) | 0,073% (796, acerto 55%) |
| O que fazer sem a trava: Reduzir posição | pregão | 11% | −0,117% (173, acerto 49%) | 0,031% (1574, acerto 54%) | 0,053% (165, acerto 50%) | 0,047% (1315, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pós | 6% | 0,322% (33, acerto 48%) | 0,006% (441, acerto 49%) | −0,190% (30, acerto 40%) | −0,013% (377, acerto 46%) |
| O que fazer sem a trava: Subir o stop | todas | 15% | 0,112% (351, acerto 56%) | −0,040% (1876, acerto 46%) | 0,127% (334, acerto 57%) | −0,048% (1708, acerto 48%) |
| O que fazer sem a trava: Subir o stop | pré | 15% | 0,024% (140, acerto 50%) | −0,038% (717, acerto 51%) | 0,029% (136, acerto 57%) | −0,029% (665, acerto 52%) |
| O que fazer sem a trava: Subir o stop | pregão | 15% | 0,125% (177, acerto 54%) | −0,036% (913, acerto 43%) | 0,114% (170, acerto 51%) | −0,051% (842, acerto 47%) |
| O que fazer sem a trava: Subir o stop | pós | 13% | 0,552% (38, acerto 89%) | −0,049% (256, acerto 39%) | 0,683% (33, acerto 88%) | −0,048% (224, acerto 42%) |
| O que fazer (tela, com trava): Reduzir no repique | todas | 65% | 0,050% (1385, acerto 56%) | 0,025% (713, acerto 51%) | 0,068% (1240, acerto 55%) | 0,072% (560, acerto 56%) |
| O que fazer (tela, com trava): Reduzir no repique | pré | 74% | 0,035% (436, acerto 56%) | −0,044% (142, acerto 49%) | 0,098% (394, acerto 55%) | 0,020% (122, acerto 57%) |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 64% | 0,085% (681, acerto 58%) | 0,064% (375, acerto 53%) | 0,060% (615, acerto 53%) | 0,113% (296, acerto 57%) |
| O que fazer (tela, com trava): Reduzir no repique | pós | 56% | −0,008% (274, acerto 53%) | −0,004% (199, acerto 48%) | 0,047% (248, acerto 57%) | 0,006% (156, acerto 51%) |
| O que fazer (tela, com trava): Reduzir posição | todas | 9% | 0,008% (278, acerto 52%) | 0,025% (2928, acerto 53%) | 0,054% (246, acerto 52%) | 0,053% (2438, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pré | 8% | 0,133% (74, acerto 61%) | 0,022% (928, acerto 53%) | 0,185% (70, acerto 61%) | 0,073% (796, acerto 55%) |
| O que fazer (tela, com trava): Reduzir posição | pregão | 11% | −0,117% (173, acerto 49%) | 0,031% (1574, acerto 54%) | 0,053% (165, acerto 50%) | 0,047% (1315, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pós | 6% | 0,322% (33, acerto 48%) | 0,006% (441, acerto 49%) | −0,190% (30, acerto 40%) | −0,013% (377, acerto 46%) |
| O que fazer (tela, com trava): Subir o stop | todas | 15% | 0,112% (351, acerto 56%) | −0,040% (1876, acerto 46%) | 0,127% (334, acerto 57%) | −0,048% (1708, acerto 48%) |
| O que fazer (tela, com trava): Subir o stop | pré | 15% | 0,024% (140, acerto 50%) | −0,038% (717, acerto 51%) | 0,029% (136, acerto 57%) | −0,029% (665, acerto 52%) |
| O que fazer (tela, com trava): Subir o stop | pregão | 15% | 0,125% (177, acerto 54%) | −0,036% (913, acerto 43%) | 0,114% (170, acerto 51%) | −0,051% (842, acerto 47%) |
| O que fazer (tela, com trava): Subir o stop | pós | 13% | 0,552% (38, acerto 89%) | −0,049% (256, acerto 39%) | 0,683% (33, acerto 88%) | −0,048% (224, acerto 42%) |
| Entrada ✅: sim | todas | 4% | −0,035% (137, acerto 52%) | −0,018% (2834, acerto 44%) | −0,061% (102, acerto 53%) | −0,030% (2211, acerto 47%) |
| Entrada ✅: sim | pré | 3% | −0,021% (37, acerto 49%) | −0,005% (1013, acerto 48%) | 0,048% (29, acerto 66%) | −0,018% (802, acerto 49%) |
| Entrada ✅: sim | pregão | 4% | −0,079% (79, acerto 51%) | −0,012% (1306, acerto 44%) | −0,152% (63, acerto 48%) | −0,036% (1071, acerto 46%) |
| Entrada ✅: sim | pós | 3% | 0,103% (23, acerto 61%) | −0,059% (558, acerto 36%) | 0,013% (19, acerto 42%) | −0,063% (402, acerto 40%) |
| Divergência hot: sim | todas | 15% | 0,063% (491, acerto 48%) | −0,023% (2804, acerto 47%) | −0,009% (440, acerto 45%) | −0,060% (2551, acerto 48%) |
| Divergência hot: sim | pré | 13% | 0,107% (138, acerto 52%) | 0,019% (897, acerto 47%) | 0,029% (123, acerto 44%) | −0,057% (813, acerto 48%) |
| Divergência hot: sim | pregão | 18% | 0,070% (299, acerto 47%) | −0,042% (1372, acerto 48%) | 0,023% (286, acerto 47%) | −0,077% (1289, acerto 48%) |
| Divergência hot: sim | pós | 9% | −0,074% (59, acerto 44%) | −0,046% (552, acerto 45%) | −0,148% (55, acerto 42%) | −0,039% (496, acerto 46%) |

## O que NÃO foi testado

- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.
- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.
- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).
- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.
- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.
- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).
