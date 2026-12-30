# Estudo silencioso do IFR inteligente (modo sombra)

Gerado em 2026-12-30 por `scripts/rsi-silent-study.mjs` (resumo em `data/rsi-silent-study.json`, registros em `data/rsi-silent-journal.json`). Não muda tela, aviso nem regra.

## Conclusão

- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho.
- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): 1860 compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min 0,040% e em 60 min 0,032% (negativo = a trava evitou perda).
- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes 557 com excesso médio 0,041% × coerentes 6926 com −0,011%.
- **Instabilidade**: o "O que fazer" troca 42,0 vezes por ativo por pregão (pré 14,3, pregão 19,7, pós 8,0); cada indicação dura em mediana 15 min e 45% duram 10 min ou menos.
- **Atraso — Entrada ✅: sim**: 43% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,19 ATR e a maior queda 4,12 ATR.
- **Atraso — O que fazer sem a trava: Bom ponto de entrada**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,31 ATR e a maior queda 4,34 ATR.
- **Atraso — O que fazer sem a trava: Comprar: alta confirmada**: 32% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,09 ATR e a maior queda 3,40 ATR.
- Custo de ida e volta usado: 0,193% (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).

## Dados e regras

- Fonte: Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=10d nesta rodada). Período 2026-09-23 a 2026-12-29 (66 pregões completos, com pré e pós); validação de 2026-11-24 em diante.
- Ativos (20): AAPL, AMD, AMZN, ARKK, GLD, IWM, META, MSFT, NVDA, QQQ, SMH, SOXL, SPY, SQQQ, TLT, TQQQ, TSLA, XLE, XLF, XLK. Registros (barras em que algo mudou na tela): 68434. Testes (Bonferroni): 890.
- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.

## Por variável (todas as sessões)

Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).

| Indicação | Dir. | n | 15 min | 30 min | 60 min | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito |
|---|---|---|---|---|---|---|---|---|---|---|
| Composto: 25 a 50 | ↑ | 10126 | −0,009% | −0,012% | −0,018% | −0,017% | −0,175% | 49% | 1,000 | reprovado |
| Composto: −25 a 25 | info | 42954 | 0,003% | 0,007% | 0,007% | 0,004% | −0,051% | 49% | – | info |
| Composto: −50 a −25 | ↓ | 6762 | 0,018% | 0,037% | 0,045% | 0,080% | 0,141% | 53% | 1,000 | reprovado |
| Composto: ≤ −50 | ↓ | 3216 | −0,012% | 0,010% | 0,005% | 0,074% | 0,104% | 50% | 1,000 | reprovado |
| Composto: ≥ 50 | ↑ | 5376 | 0,000% | 0,017% | 0,010% | 0,022% | 0,059% | 49% | 1,000 | reprovado |
| Correção: 30–50 | contra/a favor do lado | 4554 | −0,031% | −0,057% | −0,065% | −0,054% | −0,015% | 47% | 1,000 | reprovado |
| Correção: 50–70 | contra/a favor do lado | 113 | −0,059% | −0,026% | −0,079% | −0,110% | 0,105% | 48% | 1,000 | reprovado |
| Correção: < 30 | contra/a favor do lado | 63767 | 0,001% | −0,004% | −0,002% | 0,005% | 0,082% | 50% | 1,000 | reprovado |
| Entrada ✅: sim | ↑ | 5370 | −0,008% | −0,013% | −0,028% | −0,034% | −0,045% | 47% | 1,000 | reprovado |
| Exaustão: 30–50 | contra/a favor do lado | 4096 | 0,022% | 0,042% | 0,055% | 0,062% | 0,126% | 52% | 1,000 | reprovado |
| Exaustão: 50–70 | contra/a favor do lado | 128 | 0,022% | −0,029% | 0,029% | 0,006% | −0,102% | 48% | 1,000 | reprovado |
| Exaustão: < 30 | contra/a favor do lado | 64209 | 0,002% | −0,002% | 0,003% | 0,008% | 0,086% | 51% | 1,000 | reprovado |
| Divergência hot: sim | ↑ | 4257 | −0,001% | −0,005% | −0,046% | −0,030% | −0,122% | 48% | 1,000 | reprovado |
| Momento: 25 a 50 | ↑ | 13671 | −0,011% | −0,010% | −0,009% | −0,005% | −0,074% | 47% | 1,000 | reprovado |
| Momento: −25 a 25 | info | 33644 | 0,001% | −0,000% | 0,005% | 0,015% | −0,103% | 49% | – | info |
| Momento: −50 a −25 | ↓ | 10330 | −0,014% | −0,014% | −0,002% | 0,018% | 0,075% | 49% | 1,000 | reprovado |
| Momento: ≤ −50 | ↓ | 4519 | −0,036% | −0,039% | −0,039% | −0,012% | 0,090% | 48% | 1,000 | reprovado |
| Momento: ≥ 50 | ↑ | 6270 | −0,032% | −0,029% | −0,072% | −0,055% | −0,015% | 45% | 1,000 | reprovado |
| Tendência: 25 a 50 | ↑ | 5791 | 0,006% | −0,011% | −0,014% | −0,003% | −0,023% | 48% | 1,000 | reprovado |
| Tendência: −25 a 25 | info | 35208 | −0,001% | 0,007% | 0,004% | −0,004% | −0,024% | 48% | – | info |
| Tendência: −50 a −25 | ↓ | 3526 | 0,010% | −0,000% | 0,005% | 0,008% | 0,104% | 52% | 1,000 | reprovado |
| Tendência: ≤ −50 | ↓ | 9903 | 0,013% | 0,034% | 0,046% | 0,075% | 0,142% | 53% | 1,000 | reprovado |
| Tendência: ≥ 50 | ↑ | 14006 | −0,000% | 0,005% | 0,012% | 0,008% | 0,016% | 49% | 1,000 | reprovado |
| Estado: Atenção | info | 3130 | −0,002% | 0,002% | −0,008% | 0,001% | −0,015% | 48% | – | info |
| Estado: Correção | contra/a favor do lado | 4022 | 0,009% | 0,010% | 0,025% | 0,037% | 0,092% | 51% | 1,000 | reprovado |
| Estado: Deterioração | contra/a favor do lado | 4377 | 0,005% | −0,008% | −0,005% | 0,028% | 0,131% | 51% | 1,000 | reprovado |
| Estado: Normal | info | 10994 | 0,002% | 0,001% | −0,007% | −0,012% | −0,084% | 48% | – | info |
| Estado: Normalização | contra/a favor do lado | 10543 | 0,012% | 0,004% | −0,014% | −0,011% | 0,086% | 50% | 1,000 | reprovado |
| Estado: Recuperação | contra/a favor do lado | 1957 | −0,023% | −0,018% | −0,017% | −0,012% | −0,016% | 47% | 1,000 | reprovado |
| Estado: Retomada | contra/a favor do lado | 4645 | −0,001% | −0,020% | −0,032% | −0,063% | −0,106% | 47% | 1,000 | reprovado |
| Estado: Possível reversão | contra/a favor do lado | 1359 | −0,004% | −0,000% | −0,003% | −0,010% | −0,028% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Aguardar | info | 5979 | −0,002% | 0,006% | −0,000% | −0,020% | −0,141% | 48% | – | info |
| O que fazer sem a trava: Aguardar o recuo | info | 2113 | 0,004% | 0,018% | 0,023% | −0,009% | 0,059% | 52% | – | info |
| O que fazer sem a trava: Bom ponto de entrada | ↑ | 3219 | −0,007% | −0,016% | −0,038% | −0,022% | −0,029% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar no recuo | ↑ | 932 | −0,001% | 0,007% | −0,011% | 0,002% | 0,153% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar: alta confirmada | ↑ | 4115 | −0,009% | 0,002% | −0,018% | 0,001% | 0,011% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Entrar ou recompor | ↑ | 1960 | −0,023% | −0,016% | −0,003% | 0,007% | 0,062% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Manter | info | 13319 | −0,004% | −0,009% | 0,014% | 0,010% | −0,095% | 48% | – | info |
| O que fazer sem a trava: Não comprar | info | 9710 | 0,004% | 0,015% | 0,003% | 0,001% | −0,078% | 49% | – | info |
| O que fazer sem a trava: Não comprar agora | info | 2340 | −0,023% | −0,025% | −0,031% | −0,043% | 0,029% | 47% | – | info |
| O que fazer sem a trava: Reduzir no repique | ↓ | 2608 | 0,025% | 0,042% | 0,070% | 0,063% | 0,151% | 55% | 1,000 | reprovado |
| O que fazer sem a trava: Reduzir posição | ↓ | 3977 | −0,013% | 0,020% | 0,039% | 0,049% | 0,209% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Subir o stop | ↓ | 2753 | −0,009% | −0,011% | −0,016% | −0,048% | −0,065% | 49% | 1,000 | reprovado |
| O que fazer (tela, com trava): Aguardar | info | 5979 | −0,002% | 0,006% | −0,000% | −0,020% | −0,141% | 48% | – | info |
| O que fazer (tela, com trava): Aguardar o recuo | info | 2113 | 0,004% | 0,018% | 0,023% | −0,009% | 0,059% | 52% | – | info |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | info | 989 | 0,012% | 0,040% | 0,042% | 0,118% | 0,458% | 51% | – | info |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | info | 1359 | 0,055% | 0,054% | 0,037% | 0,068% | 0,090% | 51% | – | info |
| O que fazer (tela, com trava): Bom ponto de entrada | ↑ | 2806 | −0,008% | −0,026% | −0,042% | −0,049% | −0,035% | 46% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar no recuo | ↑ | 918 | 0,003% | 0,005% | −0,013% | −0,021% | 0,130% | 46% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar: alta confirmada | ↑ | 4638 | −0,012% | 0,005% | −0,015% | 0,012% | 0,011% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Entrar ou recompor | ↑ | 1967 | −0,015% | −0,009% | 0,016% | 0,050% | 0,179% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Manter | info | 13319 | −0,004% | −0,009% | 0,014% | 0,010% | −0,095% | 48% | – | info |
| O que fazer (tela, com trava): Não comprar | info | 9710 | 0,004% | 0,015% | 0,003% | 0,001% | −0,078% | 49% | – | info |
| O que fazer (tela, com trava): Não comprar agora | info | 2340 | −0,023% | −0,025% | −0,031% | −0,043% | 0,029% | 47% | – | info |
| O que fazer (tela, com trava): Reduzir no repique | ↓ | 2608 | 0,025% | 0,042% | 0,070% | 0,063% | 0,151% | 55% | 1,000 | reprovado |
| O que fazer (tela, com trava): Reduzir posição | ↓ | 3977 | −0,013% | 0,020% | 0,039% | 0,049% | 0,209% | 51% | 1,000 | reprovado |
| O que fazer (tela, com trava): Subir o stop | ↓ | 2753 | −0,009% | −0,011% | −0,016% | −0,048% | −0,065% | 49% | 1,000 | reprovado |
| todoD: Aguardar | info | 1100 | 0,005% | 0,017% | 0,021% | 0,032% | 0,174% | 50% | – | info |
| todoD: Aguardar o recuo | info | 670 | 0,037% | 0,039% | 0,095% | 0,096% | 0,479% | 59% | – | info |
| todoD: Aguardar: esticado, espere recuo | info | 989 | 0,012% | 0,040% | 0,042% | 0,118% | 0,458% | 51% | – | info |
| todoD: Aguardar: faixa de baixa | info | 103 | −0,007% | 0,070% | 0,080% | 0,087% | −0,070% | 52% | – | info |
| todoD: Aguardar: preço caindo agora | info | 111 | 0,086% | 0,175% | 0,146% | 0,258% | 0,846% | 58% | – | info |
| todoD: Aguardar: tendência curta de baixa | info | 68 | −0,029% | −0,071% | −0,074% | −0,081% | −0,054% | 41% | – | info |
| todoD: Bom ponto de entrada | ↑ | 493 | −0,010% | −0,024% | 0,010% | −0,049% | 0,728% | 52% | 1,000 | reprovado |
| todoD: Comprar no recuo | ↑ | 218 | 0,025% | 0,131% | 0,152% | 0,109% | 0,384% | 49% | 1,000 | reprovado |
| todoD: Comprar: recuo na alta | ↑ | 1113 | −0,009% | 0,006% | −0,013% | 0,051% | 0,227% | 51% | 1,000 | reprovado |
| todoD: Entrar ou recompor | ↑ | 592 | 0,012% | 0,042% | 0,086% | 0,242% | 0,886% | 56% | 1,000 | reprovado |
| todoD: Manter | info | 2808 | 0,004% | 0,009% | 0,042% | 0,083% | 0,336% | 51% | – | info |
| todoD: Não comprar | info | 2678 | 0,014% | 0,016% | 0,002% | 0,040% | 0,370% | 50% | – | info |
| todoD: Não comprar agora | info | 636 | −0,017% | 0,002% | −0,002% | −0,024% | 0,422% | 48% | – | info |
| Trava do preço: compra que a trava virou Aguardar | ↑ | 2348 | 0,035% | 0,040% | 0,032% | 0,083% | 0,128% | 51% | 1,000 | reprovado |

## Por sessão (60 min, excesso e n)

| Indicação | Pré | Pregão | Pós |
|---|---|---|---|
| Composto: 25 a 50 | 0,005% (1214) | −0,010% (1648) | −0,100% (583) |
| Composto: −25 a 25 | 0,019% (4102) | −0,010% (5002) | 0,019% (2258) |
| Composto: −50 a −25 | 0,003% (1104) | 0,102% (1597) | −0,028% (585) |
| Composto: ≤ −50 | −0,036% (547) | 0,044% (882) | −0,016% (253) |
| Composto: ≥ 50 | 0,020% (818) | 0,014% (974) | −0,069% (253) |
| Correção: 30–50 | −0,041% (449) | −0,045% (1406) | −0,139% (568) |
| Correção: 50–70 | 0,183% (6) | −0,004% (58) | −0,314% (25) |
| Correção: < 30 | −0,010% (5689) | 0,013% (6980) | −0,013% (2928) |
| Entrada ✅: sim | −0,024% (1073) | −0,026% (1282) | −0,061% (495) |
| Exaustão: 30–50 | 0,028% (834) | 0,090% (1219) | 0,057% (310) |
| Exaustão: 50–70 | −0,068% (41) | 0,153% (69) | −0,551% (8) |
| Exaustão: < 30 | −0,014% (5602) | 0,013% (7054) | −0,008% (3069) |
| Divergência hot: sim | −0,039% (1449) | −0,056% (1699) | −0,042% (612) |
| Momento: 25 a 50 | 0,003% (2569) | −0,025% (3235) | −0,009% (1186) |
| Momento: −25 a 25 | 0,015% (4217) | −0,006% (5565) | −0,003% (2517) |
| Momento: −50 a −25 | −0,019% (2238) | 0,017% (3010) | −0,029% (1077) |
| Momento: ≤ −50 | −0,048% (1321) | 0,014% (1482) | −0,172% (450) |
| Momento: ≥ 50 | −0,016% (1634) | −0,050% (1773) | −0,242% (557) |
| Tendência: 25 a 50 | 0,018% (725) | −0,041% (910) | −0,014% (314) |
| Tendência: −25 a 25 | 0,022% (3328) | −0,008% (3935) | 0,010% (1772) |
| Tendência: −50 a −25 | 0,028% (652) | −0,006% (896) | −0,015% (272) |
| Tendência: ≤ −50 | 0,015% (1158) | 0,076% (1756) | −0,006% (653) |
| Tendência: ≥ 50 | 0,015% (1211) | 0,010% (1536) | −0,038% (523) |
| Estado: Atenção | 0,014% (984) | −0,020% (1259) | −0,035% (346) |
| Estado: Correção | 0,032% (993) | 0,033% (1453) | 0,002% (621) |
| Estado: Deterioração | −0,007% (1521) | −0,003% (1905) | 0,023% (516) |
| Estado: Normal | −0,000% (2898) | −0,015% (3673) | −0,016% (1454) |
| Estado: Normalização | −0,029% (2541) | −0,013% (3625) | 0,007% (1481) |
| Estado: Recuperação | −0,019% (463) | −0,029% (725) | 0,006% (407) |
| Estado: Retomada | −0,023% (1090) | −0,032% (1938) | −0,020% (508) |
| Estado: Possível reversão | −0,017% (548) | 0,013% (567) | −0,013% (153) |
| O que fazer sem a trava: Aguardar | −0,000% (1803) | −0,002% (2193) | −0,022% (602) |
| O que fazer sem a trava: Aguardar o recuo | 0,039% (521) | −0,006% (705) | 0,047% (291) |
| O que fazer sem a trava: Bom ponto de entrada | −0,047% (668) | −0,017% (809) | −0,076% (305) |
| O que fazer sem a trava: Comprar no recuo | −0,004% (214) | −0,034% (304) | 0,020% (158) |
| O que fazer sem a trava: Comprar: alta confirmada | 0,009% (1114) | −0,038% (1256) | 0,005% (509) |
| O que fazer sem a trava: Entrar ou recompor | 0,035% (403) | 0,012% (756) | −0,121% (201) |
| O que fazer sem a trava: Manter | 0,039% (2907) | 0,006% (3883) | −0,010% (1583) |
| O que fazer sem a trava: Não comprar | 0,021% (2255) | −0,015% (2947) | 0,023% (1269) |
| O que fazer sem a trava: Não comprar agora | −0,027% (731) | 0,000% (809) | −0,184% (220) |
| O que fazer sem a trava: Reduzir no repique | 0,074% (677) | 0,079% (968) | 0,036% (430) |
| O que fazer sem a trava: Reduzir posição | 0,046% (1104) | 0,044% (1587) | −0,033% (436) |
| O que fazer sem a trava: Subir o stop | −0,006% (883) | −0,027% (1111) | 0,042% (297) |
| O que fazer (tela, com trava): Aguardar | −0,000% (1803) | −0,002% (2193) | −0,022% (602) |
| O que fazer (tela, com trava): Aguardar o recuo | 0,039% (521) | −0,006% (705) | 0,047% (291) |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | 0,085% (205) | 0,084% (303) | −0,126% (134) |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | −0,030% (285) | 0,070% (583) | 0,011% (138) |
| O que fazer (tela, com trava): Bom ponto de entrada | −0,051% (606) | −0,030% (723) | −0,084% (284) |
| O que fazer (tela, com trava): Comprar no recuo | −0,011% (202) | −0,039% (296) | 0,029% (159) |
| O que fazer (tela, com trava): Comprar: alta confirmada | −0,005% (1152) | −0,027% (1326) | −0,021% (548) |
| O que fazer (tela, com trava): Entrar ou recompor | 0,041% (379) | 0,018% (714) | −0,036% (187) |
| O que fazer (tela, com trava): Manter | 0,039% (2907) | 0,006% (3883) | −0,010% (1583) |
| O que fazer (tela, com trava): Não comprar | 0,021% (2255) | −0,015% (2947) | 0,023% (1269) |
| O que fazer (tela, com trava): Não comprar agora | −0,027% (731) | 0,000% (809) | −0,184% (220) |
| O que fazer (tela, com trava): Reduzir no repique | 0,074% (677) | 0,079% (968) | 0,036% (430) |
| O que fazer (tela, com trava): Reduzir posição | 0,046% (1104) | 0,044% (1587) | −0,033% (436) |
| O que fazer (tela, com trava): Subir o stop | −0,006% (883) | −0,027% (1111) | 0,042% (297) |
| todoD: Aguardar | 0,086% (357) | −0,003% (364) | −0,097% (105) |
| todoD: Aguardar o recuo | 0,069% (127) | 0,073% (167) | 0,180% (82) |
| todoD: Aguardar: esticado, espere recuo | 0,085% (205) | 0,084% (303) | −0,126% (134) |
| todoD: Aguardar: faixa de baixa | 0,046% (23) | 0,102% (29) | 0,085% (16) |
| todoD: Aguardar: preço caindo agora | 0,006% (28) | 0,214% (41) | 0,223% (13) |
| todoD: Aguardar: tendência curta de baixa | −0,175% (9) | −0,029% (13) | −0,027% (7) |
| todoD: Bom ponto de entrada | −0,034% (102) | 0,048% (140) | −0,137% (64) |
| todoD: Comprar no recuo | 0,259% (43) | 0,088% (48) | 0,109% (37) |
| todoD: Comprar: recuo na alta | −0,037% (163) | 0,016% (232) | −0,011% (113) |
| todoD: Entrar ou recompor | 0,108% (83) | 0,130% (166) | −0,014% (80) |
| todoD: Manter | 0,040% (588) | 0,073% (776) | −0,006% (321) |
| todoD: Não comprar | 0,074% (616) | −0,044% (722) | −0,017% (277) |
| todoD: Não comprar agora | −0,088% (181) | 0,098% (221) | −0,107% (63) |
| Trava do preço: compra que a trava virou Aguardar | 0,010% (473) | 0,071% (854) | −0,072% (261) |

## Atraso

Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.

| Indicação | Sessão | n | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE | MAE | Tardio |
|---|---|---|---|---|---|---|---|---|
| Entrada ✅: sim | todas | 5370 | 86% | 10 | 50 | 3,19 | 4,12 | 43% |
| Entrada ✅: sim | pré | 1932 | 96% | 10 | 65 | 4,26 | 5,07 | 47% |
| Entrada ✅: sim | pregão | 2360 | 90% | 10 | 45 | 2,79 | 3,90 | 44% |
| Entrada ✅: sim | pós | 1078 | 58% | 15 | 25 | 2,12 | 2,83 | 32% |
| Divergência hot: sim | todas | 4257 | 86% | 10 | 45 | 2,77 | 3,08 | 31% |
| Divergência hot: sim | pré | 1596 | 95% | 15 | 60 | 3,25 | 3,55 | 34% |
| Divergência hot: sim | pregão | 1893 | 89% | 10 | 45 | 2,58 | 2,84 | 32% |
| Divergência hot: sim | pós | 768 | 61% | 15 | 30 | 2,21 | 2,64 | 25% |
| Estado: Correção | todas | 4022 | 87% | 10 | 50 | 3,56 | 3,27 | 26% |
| Estado: Correção | pré | 1216 | 97% | 10 | 70 | 4,67 | 4,37 | 30% |
| Estado: Correção | pregão | 1881 | 90% | 10 | 50 | 3,25 | 2,93 | 27% |
| Estado: Correção | pós | 925 | 68% | 10 | 30 | 2,67 | 2,47 | 20% |
| Estado: Deterioração | todas | 4377 | 90% | 10 | 55 | 3,54 | 3,25 | 20% |
| Estado: Deterioração | pré | 1680 | 97% | 10 | 70 | 4,44 | 4,18 | 22% |
| Estado: Deterioração | pregão | 2080 | 90% | 10 | 55 | 2,93 | 2,61 | 20% |
| Estado: Deterioração | pós | 617 | 73% | 10 | 30 | 3,10 | 2,89 | 16% |
| Estado: Normalização | todas | 10543 | 88% | 10 | 55 | 3,35 | 2,98 | 17% |
| Estado: Normalização | pré | 3318 | 97% | 15 | 70 | 3,76 | 3,54 | 20% |
| Estado: Normalização | pregão | 5017 | 90% | 10 | 55 | 3,09 | 2,61 | 17% |
| Estado: Normalização | pós | 2208 | 70% | 15 | 30 | 3,33 | 2,97 | 12% |
| Estado: Recuperação | todas | 1957 | 83% | 15 | 45 | 3,14 | 3,85 | 16% |
| Estado: Recuperação | pré | 537 | 94% | 10 | 65 | 4,59 | 5,51 | 17% |
| Estado: Recuperação | pregão | 867 | 90% | 10 | 50 | 2,75 | 3,25 | 18% |
| Estado: Recuperação | pós | 553 | 62% | 15 | 30 | 2,30 | 3,17 | 11% |
| Estado: Retomada | todas | 4645 | 89% | 10 | 50 | 3,27 | 3,62 | 23% |
| Estado: Retomada | pré | 1383 | 96% | 10 | 70 | 4,64 | 5,14 | 24% |
| Estado: Retomada | pregão | 2554 | 89% | 10 | 45 | 2,68 | 3,15 | 23% |
| Estado: Retomada | pós | 708 | 74% | 10 | 20 | 2,67 | 2,34 | 25% |
| Estado: Possível reversão | todas | 1359 | 92% | 10 | 50 | 2,85 | 2,74 | 31% |
| Estado: Possível reversão | pré | 566 | 97% | 20 | 65 | 3,07 | 2,89 | 34% |
| Estado: Possível reversão | pregão | 614 | 93% | 5 | 45 | 2,74 | 2,65 | 29% |
| Estado: Possível reversão | pós | 179 | 74% | 10 | 30 | 2,53 | 2,56 | 34% |
| O que fazer sem a trava: Bom ponto de entrada | todas | 3219 | 86% | 10 | 45 | 3,31 | 4,34 | 42% |
| O que fazer sem a trava: Bom ponto de entrada | pré | 1117 | 96% | 10 | 60 | 4,32 | 5,28 | 44% |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 1447 | 91% | 10 | 45 | 2,92 | 4,00 | 44% |
| O que fazer sem a trava: Bom ponto de entrada | pós | 655 | 60% | 15 | 25 | 2,39 | 3,48 | 34% |
| O que fazer sem a trava: Comprar no recuo | todas | 932 | 83% | 10 | 45 | 3,26 | 4,66 | 10% |
| O que fazer sem a trava: Comprar no recuo | pré | 273 | 96% | 10 | 65 | 4,74 | 5,47 | 10% |
| O que fazer sem a trava: Comprar no recuo | pregão | 407 | 89% | 10 | 45 | 2,99 | 4,15 | 13% |
| O que fazer sem a trava: Comprar no recuo | pós | 252 | 60% | 10 | 30 | 2,06 | 4,61 | 5% |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 4115 | 86% | 10 | 45 | 3,09 | 3,40 | 32% |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 1524 | 94% | 15 | 65 | 3,60 | 4,17 | 35% |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 1785 | 89% | 10 | 40 | 2,81 | 3,25 | 33% |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 806 | 62% | 15 | 35 | 2,76 | 2,24 | 26% |
| O que fazer sem a trava: Entrar ou recompor | todas | 1960 | 87% | 10 | 50 | 2,97 | 4,07 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pré | 555 | 96% | 15 | 70 | 4,74 | 5,31 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pregão | 1068 | 88% | 10 | 50 | 2,41 | 3,90 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pós | 337 | 70% | 10 | 20 | 1,77 | 2,56 | 47% |
| O que fazer sem a trava: Reduzir no repique | todas | 2608 | 88% | 10 | 50 | 3,25 | 3,14 | 10% |
| O que fazer sem a trava: Reduzir no repique | pré | 796 | 97% | 10 | 70 | 4,24 | 3,99 | 8% |
| O que fazer sem a trava: Reduzir no repique | pregão | 1219 | 90% | 10 | 50 | 3,02 | 2,93 | 11% |
| O que fazer sem a trava: Reduzir no repique | pós | 593 | 73% | 10 | 35 | 2,37 | 2,40 | 9% |
| O que fazer sem a trava: Reduzir posição | todas | 3977 | 90% | 10 | 55 | 3,18 | 3,18 | 45% |
| O que fazer sem a trava: Reduzir posição | pré | 1343 | 98% | 15 | 75 | 4,24 | 3,91 | 47% |
| O que fazer sem a trava: Reduzir posição | pregão | 2057 | 91% | 10 | 50 | 2,70 | 2,73 | 43% |
| O que fazer sem a trava: Reduzir posição | pós | 577 | 72% | 10 | 30 | 2,43 | 3,08 | 47% |
| O que fazer sem a trava: Subir o stop | todas | 2753 | 90% | 10 | 55 | 3,49 | 3,30 | 33% |
| O que fazer sem a trava: Subir o stop | pré | 1039 | 97% | 10 | 65 | 4,51 | 4,29 | 36% |
| O que fazer sem a trava: Subir o stop | pregão | 1312 | 90% | 10 | 50 | 2,84 | 2,59 | 33% |
| O que fazer sem a trava: Subir o stop | pós | 402 | 68% | 10 | 25 | 2,93 | 3,04 | 23% |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 2806 | 86% | 10 | 45 | 3,32 | 4,44 | 37% |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 985 | 95% | 10 | 60 | 4,22 | 5,39 | 40% |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 1233 | 90% | 10 | 40 | 2,96 | 4,16 | 39% |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 588 | 60% | 15 | 25 | 2,55 | 3,40 | 28% |
| O que fazer (tela, com trava): Comprar no recuo | todas | 918 | 83% | 10 | 45 | 3,26 | 4,73 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pré | 266 | 96% | 10 | 65 | 4,77 | 5,64 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 395 | 89% | 10 | 45 | 2,99 | 4,24 | 13% |
| O que fazer (tela, com trava): Comprar no recuo | pós | 257 | 61% | 10 | 30 | 2,06 | 4,54 | 4% |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 4638 | 86% | 10 | 45 | 3,01 | 3,25 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 1663 | 94% | 15 | 65 | 3,63 | 4,08 | 34% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 2064 | 89% | 10 | 45 | 2,67 | 3,02 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 911 | 62% | 15 | 35 | 2,63 | 2,22 | 25% |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 1967 | 87% | 10 | 50 | 3,16 | 3,95 | 41% |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 546 | 96% | 10 | 70 | 5,07 | 5,23 | 41% |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 1076 | 89% | 10 | 50 | 2,52 | 3,83 | 43% |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 345 | 69% | 10 | 25 | 2,08 | 2,23 | 36% |
| O que fazer (tela, com trava): Reduzir no repique | todas | 2608 | 88% | 10 | 50 | 3,25 | 3,14 | 10% |
| O que fazer (tela, com trava): Reduzir no repique | pré | 796 | 97% | 10 | 70 | 4,24 | 3,99 | 8% |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 1219 | 90% | 10 | 50 | 3,02 | 2,93 | 11% |
| O que fazer (tela, com trava): Reduzir no repique | pós | 593 | 73% | 10 | 35 | 2,37 | 2,40 | 9% |
| O que fazer (tela, com trava): Reduzir posição | todas | 3977 | 90% | 10 | 55 | 3,18 | 3,18 | 45% |
| O que fazer (tela, com trava): Reduzir posição | pré | 1343 | 98% | 15 | 75 | 4,24 | 3,91 | 47% |
| O que fazer (tela, com trava): Reduzir posição | pregão | 2057 | 91% | 10 | 50 | 2,70 | 2,73 | 43% |
| O que fazer (tela, com trava): Reduzir posição | pós | 577 | 72% | 10 | 30 | 2,43 | 3,08 | 47% |
| O que fazer (tela, com trava): Subir o stop | todas | 2753 | 90% | 10 | 55 | 3,49 | 3,30 | 33% |
| O que fazer (tela, com trava): Subir o stop | pré | 1039 | 97% | 10 | 65 | 4,51 | 4,29 | 36% |
| O que fazer (tela, com trava): Subir o stop | pregão | 1312 | 90% | 10 | 50 | 2,84 | 2,59 | 33% |
| O que fazer (tela, com trava): Subir o stop | pós | 402 | 68% | 10 | 25 | 2,93 | 3,04 | 23% |
| todoD: Bom ponto de entrada | todas | 493 | 91% | 10 | 55 | 2,64 | 3,85 | 30% |
| todoD: Bom ponto de entrada | pré | 157 | 100% | 15 | 70 | 3,61 | 6,12 | 37% |
| todoD: Bom ponto de entrada | pregão | 212 | 95% | 10 | 60 | 2,60 | 3,03 | 31% |
| todoD: Bom ponto de entrada | pós | 124 | 72% | 15 | 35 | 1,43 | 2,37 | 20% |
| todoD: Comprar no recuo | todas | 218 | 83% | 10 | 45 | 3,23 | 3,75 | 8% |
| todoD: Comprar no recuo | pré | 64 | 100% | 10 | 80 | 6,33 | 5,55 | 3% |
| todoD: Comprar no recuo | pregão | 75 | 92% | 10 | 40 | 2,20 | 3,18 | 16% |
| todoD: Comprar no recuo | pós | 79 | 61% | 10 | 35 | 1,57 | 2,75 | 5% |
| todoD: Comprar: recuo na alta | todas | 1113 | 85% | 10 | 50 | 3,00 | 3,33 | 7% |
| todoD: Comprar: recuo na alta | pré | 337 | 94% | 15 | 65 | 4,84 | 5,07 | 6% |
| todoD: Comprar: recuo na alta | pregão | 462 | 93% | 10 | 60 | 2,64 | 3,00 | 8% |
| todoD: Comprar: recuo na alta | pós | 314 | 64% | 10 | 25 | 1,52 | 1,88 | 6% |
| todoD: Entrar ou recompor | todas | 592 | 89% | 10 | 55 | 3,34 | 3,51 | 34% |
| todoD: Entrar ou recompor | pré | 139 | 99% | 10 | 80 | 5,65 | 5,96 | 27% |
| todoD: Entrar ou recompor | pregão | 295 | 94% | 10 | 60 | 3,00 | 3,00 | 41% |
| todoD: Entrar ou recompor | pós | 158 | 68% | 10 | 25 | 1,88 | 2,25 | 25% |
| Trava do preço: compra que a trava virou Aguardar | todas | 2348 | 89% | 10 | 50 | 2,69 | 2,95 | 38% |
| Trava do preço: compra que a trava virou Aguardar | pré | 663 | 96% | 10 | 65 | 4,09 | 4,31 | 42% |
| Trava do preço: compra que a trava virou Aguardar | pregão | 1256 | 91% | 10 | 50 | 2,23 | 2,52 | 34% |
| Trava do preço: compra que a trava virou Aguardar | pós | 429 | 71% | 10 | 20 | 1,85 | 2,13 | 44% |

## Incoerência: comprar com preço caindo

Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar "alta confirmada" com o preço caindo no pós). Excesso em 30 e 60 min.

| Indicação | Sessão | % incoerentes | Incoerentes 30 min | Coerentes 30 min | Incoerentes 60 min | Coerentes 60 min |
|---|---|---|---|---|---|---|
| O que fazer sem a trava: Bom ponto de entrada | todas | 4% | 0,068% (104, acerto 55%) | −0,023% (1953, acerto 44%) | 0,034% (75, acerto 60%) | −0,048% (1567, acerto 46%) |
| O que fazer sem a trava: Bom ponto de entrada | pré | 3% | −0,018% (25, acerto 52%) | −0,033% (662, acerto 46%) | 0,026% (17, acerto 71%) | −0,071% (555, acerto 44%) |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 5% | 0,112% (59, acerto 58%) | 0,003% (924, acerto 47%) | 0,014% (51, acerto 57%) | −0,019% (758, acerto 50%) |
| O que fazer sem a trava: Bom ponto de entrada | pós | 5% | 0,035% (23, acerto 48%) | −0,062% (394, acerto 37%) | 0,001% (15, acerto 47%) | −0,080% (288, acerto 39%) |
| O que fazer sem a trava: Comprar no recuo | todas | 10% | −0,053% (72, acerto 58%) | 0,015% (672, acerto 49%) | −0,117% (66, acerto 45%) | 0,003% (590, acerto 47%) |
| O que fazer sem a trava: Comprar no recuo | pré | 14% | −0,059% (32, acerto 56%) | 0,092% (183, acerto 52%) | −0,237% (32, acerto 38%) | 0,053% (163, acerto 46%) |
| O que fazer sem a trava: Comprar no recuo | pregão | 9% | −0,088% (32, acerto 53%) | −0,024% (303, acerto 47%) | −0,021% (30, acerto 47%) | −0,035% (274, acerto 47%) |
| O que fazer sem a trava: Comprar no recuo | pós | 6% | 0,103% (9, acerto 89%) | 0,004% (186, acerto 49%) | 0,067% (5, acerto 80%) | 0,019% (153, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 9% | 0,079% (302, acerto 54%) | −0,008% (2811, acerto 48%) | 0,077% (234, acerto 49%) | −0,030% (2338, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 10% | 0,084% (108, acerto 48%) | 0,017% (934, acerto 48%) | −0,053% (93, acerto 42%) | 0,017% (771, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 10% | 0,084% (157, acerto 55%) | −0,021% (1311, acerto 49%) | 0,158% (121, acerto 50%) | −0,059% (1135, acerto 48%) |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 6% | 0,073% (39, acerto 67%) | −0,023% (586, acerto 44%) | 0,135% (31, acerto 65%) | −0,003% (477, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | todas | 6% | −0,056% (79, acerto 51%) | −0,015% (1490, acerto 47%) | 0,002% (65, acerto 54%) | −0,002% (1235, acerto 47%) |
| O que fazer sem a trava: Entrar ou recompor | pré | 5% | −0,053% (20, acerto 50%) | 0,023% (416, acerto 48%) | 0,040% (18, acerto 56%) | 0,040% (358, acerto 43%) |
| O que fazer sem a trava: Entrar ou recompor | pregão | 6% | −0,014% (54, acerto 46%) | −0,012% (846, acerto 49%) | 0,038% (48, acerto 46%) | 0,010% (708, acerto 51%) |
| O que fazer sem a trava: Entrar ou recompor | pós | 7% | −0,387% (10, acerto 60%) | −0,088% (242, acerto 41%) | −0,630% (7, acerto 71%) | −0,103% (194, acerto 41%) |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 5% | 0,019% (100, acerto 54%) | −0,031% (1750, acerto 44%) | 0,006% (77, acerto 55%) | −0,053% (1414, acerto 46%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 4% | −0,018% (25, acerto 52%) | −0,042% (597, acerto 45%) | 0,014% (20, acerto 60%) | −0,076% (505, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 5% | 0,027% (53, acerto 57%) | −0,009% (818, acerto 45%) | −0,026% (45, acerto 53%) | −0,030% (678, acerto 48%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 6% | 0,034% (24, acerto 46%) | −0,058% (359, acerto 38%) | −0,029% (18, acerto 44%) | −0,088% (264, acerto 42%) |
| O que fazer (tela, com trava): Comprar no recuo | todas | 9% | −0,011% (65, acerto 58%) | 0,008% (665, acerto 49%) | −0,085% (56, acerto 45%) | −0,003% (581, acerto 47%) |
| O que fazer (tela, com trava): Comprar no recuo | pré | 12% | −0,003% (28, acerto 57%) | 0,068% (179, acerto 51%) | −0,182% (27, acerto 33%) | 0,030% (159, acerto 46%) |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 7% | −0,058% (26, acerto 54%) | −0,030% (303, acerto 47%) | −0,011% (24, acerto 50%) | −0,042% (272, acerto 47%) |
| O que fazer (tela, com trava): Comprar no recuo | pós | 7% | 0,072% (12, acerto 75%) | 0,014% (184, acerto 50%) | 0,044% (6, acerto 67%) | 0,028% (153, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 12% | 0,060% (401, acerto 54%) | −0,003% (2985, acerto 48%) | 0,069% (284, acerto 48%) | −0,027% (2428, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 12% | 0,024% (130, acerto 48%) | 0,022% (991, acerto 48%) | −0,101% (102, acerto 40%) | 0,005% (800, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 14% | 0,083% (216, acerto 56%) | −0,004% (1397, acerto 49%) | 0,134% (150, acerto 47%) | −0,047% (1176, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 8% | 0,067% (57, acerto 61%) | −0,040% (623, acerto 43%) | 0,025% (48, acerto 60%) | −0,025% (499, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 6% | 0,043% (72, acerto 53%) | −0,012% (1431, acerto 48%) | 0,076% (58, acerto 60%) | 0,012% (1169, acerto 48%) |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 6% | 0,036% (18, acerto 50%) | −0,000% (403, acerto 48%) | 0,099% (14, acerto 64%) | 0,037% (346, acerto 44%) |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 6% | 0,057% (45, acerto 51%) | −0,015% (819, acerto 49%) | 0,052% (40, acerto 50%) | 0,016% (674, acerto 51%) |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 8% | 0,056% (15, acerto 60%) | −0,029% (223, acerto 44%) | 0,145% (10, acerto 80%) | −0,046% (177, acerto 42%) |
| O que fazer sem a trava: Reduzir no repique | todas | 65% | 0,053% (1480, acerto 56%) | 0,032% (766, acerto 51%) | 0,068% (1321, acerto 55%) | 0,076% (602, acerto 55%) |
| O que fazer sem a trava: Reduzir no repique | pré | 73% | 0,041% (466, acerto 56%) | −0,030% (163, acerto 47%) | 0,095% (423, acerto 56%) | 0,025% (139, acerto 55%) |
| O que fazer sem a trava: Reduzir no repique | pregão | 64% | 0,085% (725, acerto 58%) | 0,075% (396, acerto 54%) | 0,059% (654, acerto 54%) | 0,120% (314, acerto 57%) |
| O que fazer sem a trava: Reduzir no repique | pós | 57% | −0,005% (295, acerto 54%) | −0,003% (211, acerto 48%) | 0,054% (264, acerto 58%) | 0,009% (165, acerto 50%) |
| O que fazer sem a trava: Reduzir posição | todas | 9% | 0,009% (288, acerto 52%) | 0,022% (3146, acerto 52%) | 0,052% (256, acerto 52%) | 0,048% (2625, acerto 52%) |
| O que fazer sem a trava: Reduzir posição | pré | 8% | 0,128% (76, acerto 61%) | 0,017% (1000, acerto 52%) | 0,183% (72, acerto 61%) | 0,067% (861, acerto 54%) |
| O que fazer sem a trava: Reduzir posição | pregão | 11% | −0,111% (180, acerto 49%) | 0,032% (1688, acerto 53%) | 0,049% (172, acerto 50%) | 0,043% (1415, acerto 52%) |
| O que fazer sem a trava: Reduzir posição | pós | 6% | 0,313% (34, acerto 47%) | 0,001% (475, acerto 47%) | −0,181% (31, acerto 39%) | −0,021% (405, acerto 44%) |
| O que fazer sem a trava: Subir o stop | todas | 15% | 0,110% (377, acerto 56%) | −0,035% (2053, acerto 46%) | 0,123% (359, acerto 57%) | −0,044% (1869, acerto 47%) |
| O que fazer sem a trava: Subir o stop | pré | 16% | 0,039% (149, acerto 50%) | −0,027% (758, acerto 52%) | 0,039% (145, acerto 57%) | −0,018% (704, acerto 52%) |
| O que fazer sem a trava: Subir o stop | pregão | 15% | 0,113% (193, acerto 54%) | −0,036% (1003, acerto 43%) | 0,103% (185, acerto 51%) | −0,053% (926, acerto 46%) |
| O que fazer sem a trava: Subir o stop | pós | 12% | 0,540% (39, acerto 90%) | −0,042% (302, acerto 40%) | 0,671% (34, acerto 88%) | −0,039% (263, acerto 42%) |
| O que fazer (tela, com trava): Reduzir no repique | todas | 65% | 0,053% (1480, acerto 56%) | 0,032% (766, acerto 51%) | 0,068% (1321, acerto 55%) | 0,076% (602, acerto 55%) |
| O que fazer (tela, com trava): Reduzir no repique | pré | 73% | 0,041% (466, acerto 56%) | −0,030% (163, acerto 47%) | 0,095% (423, acerto 56%) | 0,025% (139, acerto 55%) |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 64% | 0,085% (725, acerto 58%) | 0,075% (396, acerto 54%) | 0,059% (654, acerto 54%) | 0,120% (314, acerto 57%) |
| O que fazer (tela, com trava): Reduzir no repique | pós | 57% | −0,005% (295, acerto 54%) | −0,003% (211, acerto 48%) | 0,054% (264, acerto 58%) | 0,009% (165, acerto 50%) |
| O que fazer (tela, com trava): Reduzir posição | todas | 9% | 0,009% (288, acerto 52%) | 0,022% (3146, acerto 52%) | 0,052% (256, acerto 52%) | 0,048% (2625, acerto 52%) |
| O que fazer (tela, com trava): Reduzir posição | pré | 8% | 0,128% (76, acerto 61%) | 0,017% (1000, acerto 52%) | 0,183% (72, acerto 61%) | 0,067% (861, acerto 54%) |
| O que fazer (tela, com trava): Reduzir posição | pregão | 11% | −0,111% (180, acerto 49%) | 0,032% (1688, acerto 53%) | 0,049% (172, acerto 50%) | 0,043% (1415, acerto 52%) |
| O que fazer (tela, com trava): Reduzir posição | pós | 6% | 0,313% (34, acerto 47%) | 0,001% (475, acerto 47%) | −0,181% (31, acerto 39%) | −0,021% (405, acerto 44%) |
| O que fazer (tela, com trava): Subir o stop | todas | 15% | 0,110% (377, acerto 56%) | −0,035% (2053, acerto 46%) | 0,123% (359, acerto 57%) | −0,044% (1869, acerto 47%) |
| O que fazer (tela, com trava): Subir o stop | pré | 16% | 0,039% (149, acerto 50%) | −0,027% (758, acerto 52%) | 0,039% (145, acerto 57%) | −0,018% (704, acerto 52%) |
| O que fazer (tela, com trava): Subir o stop | pregão | 15% | 0,113% (193, acerto 54%) | −0,036% (1003, acerto 43%) | 0,103% (185, acerto 51%) | −0,053% (926, acerto 46%) |
| O que fazer (tela, com trava): Subir o stop | pós | 12% | 0,540% (39, acerto 90%) | −0,042% (302, acerto 40%) | 0,671% (34, acerto 88%) | −0,039% (263, acerto 42%) |
| Entrada ✅: sim | todas | 4% | −0,023% (154, acerto 51%) | −0,014% (3206, acerto 45%) | −0,037% (112, acerto 56%) | −0,033% (2501, acerto 47%) |
| Entrada ✅: sim | pré | 3% | −0,023% (38, acerto 47%) | −0,011% (1117, acerto 48%) | 0,045% (29, acerto 66%) | −0,040% (889, acerto 47%) |
| Entrada ✅: sim | pregão | 4% | −0,053% (87, acerto 53%) | −0,002% (1484, acerto 46%) | −0,110% (71, acerto 52%) | −0,021% (1211, acerto 48%) |
| Entrada ✅: sim | pós | 4% | 0,061% (31, acerto 48%) | −0,053% (654, acerto 36%) | 0,034% (21, acerto 48%) | −0,065% (472, acerto 40%) |
| Divergência hot: sim | todas | 15% | 0,071% (530, acerto 50%) | −0,024% (3038, acerto 48%) | −0,003% (475, acerto 47%) | −0,061% (2767, acerto 48%) |
| Divergência hot: sim | pré | 13% | 0,102% (147, acerto 53%) | 0,014% (961, acerto 48%) | −0,007% (132, acerto 43%) | −0,063% (876, acerto 47%) |
| Divergência hot: sim | pregão | 18% | 0,079% (319, acerto 49%) | −0,041% (1481, acerto 49%) | 0,030% (305, acerto 48%) | −0,075% (1394, acerto 49%) |
| Divergência hot: sim | pós | 10% | −0,035% (69, acerto 48%) | −0,046% (614, acerto 45%) | −0,065% (61, acerto 48%) | −0,039% (548, acerto 45%) |

## O que NÃO foi testado

- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.
- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.
- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).
- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.
- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.
- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).
