# Estudo silencioso do IFR inteligente (modo sombra)

Gerado em 2026-12-22 por `scripts/rsi-silent-study.mjs` (resumo em `data/rsi-silent-study.json`, registros em `data/rsi-silent-journal.json`). Não muda tela, aviso nem regra.

## Conclusão

- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho.
- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): 1543 compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min 0,057% e em 60 min 0,061% (negativo = a trava evitou perda).
- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes 535 com excesso médio 0,043% × coerentes 6402 com −0,011%.
- **Instabilidade**: o "O que fazer" troca 41,6 vezes por ativo por pregão (pré 14,3, pregão 19,6, pós 7,7); cada indicação dura em mediana 15 min e 44% duram 10 min ou menos.
- **Atraso — Entrada ✅: sim**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,26 ATR e a maior queda 4,24 ATR.
- **Atraso — O que fazer sem a trava: Bom ponto de entrada**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,45 ATR e a maior queda 4,60 ATR.
- **Atraso — O que fazer sem a trava: Comprar: alta confirmada**: 32% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,09 ATR e a maior queda 3,40 ATR.
- Custo de ida e volta usado: 0,193% (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).

## Dados e regras

- Fonte: Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=10d nesta rodada). Período 2026-09-23 a 2026-12-21 (62 pregões completos, com pré e pós); validação de 2026-11-19 em diante.
- Ativos (20): AAPL, AMD, AMZN, ARKK, GLD, IWM, META, MSFT, NVDA, QQQ, SMH, SOXL, SPY, SQQQ, TLT, TQQQ, TSLA, XLE, XLF, XLK. Registros (barras em que algo mudou na tela): 63409. Testes (Bonferroni): 890.
- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.

## Por variável (todas as sessões)

Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).

| Indicação | Dir. | n | 15 min | 30 min | 60 min | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito |
|---|---|---|---|---|---|---|---|---|---|---|
| Composto: 25 a 50 | ↑ | 8978 | −0,008% | −0,012% | −0,019% | −0,016% | −0,184% | 48% | 1,000 | reprovado |
| Composto: −25 a 25 | info | 40301 | 0,003% | 0,007% | 0,007% | 0,004% | −0,055% | 48% | – | info |
| Composto: −50 a −25 | ↓ | 6433 | 0,018% | 0,037% | 0,046% | 0,082% | 0,160% | 53% | 1,000 | reprovado |
| Composto: ≤ −50 | ↓ | 3133 | −0,012% | 0,011% | 0,004% | 0,070% | 0,083% | 51% | 1,000 | reprovado |
| Composto: ≥ 50 | ↑ | 4564 | 0,003% | 0,023% | 0,012% | 0,033% | 0,076% | 48% | 1,000 | reprovado |
| Correção: 30–50 | contra/a favor do lado | 4236 | −0,033% | −0,061% | −0,068% | −0,052% | −0,012% | 47% | 1,000 | reprovado |
| Correção: 50–70 | contra/a favor do lado | 111 | −0,061% | −0,023% | −0,072% | −0,104% | 0,130% | 49% | 1,000 | reprovado |
| Correção: < 30 | contra/a favor do lado | 59062 | 0,001% | −0,004% | −0,002% | 0,005% | 0,089% | 51% | 1,000 | reprovado |
| Entrada ✅: sim | ↑ | 4879 | −0,012% | −0,016% | −0,030% | −0,039% | −0,061% | 47% | 1,000 | reprovado |
| Exaustão: 30–50 | contra/a favor do lado | 3866 | 0,022% | 0,043% | 0,057% | 0,060% | 0,144% | 52% | 1,000 | reprovado |
| Exaustão: 50–70 | contra/a favor do lado | 122 | 0,026% | −0,029% | 0,026% | −0,000% | −0,151% | 46% | 1,000 | reprovado |
| Exaustão: < 30 | contra/a favor do lado | 59420 | 0,001% | −0,002% | 0,004% | 0,009% | 0,092% | 51% | 1,000 | reprovado |
| Divergência hot: sim | ↑ | 4005 | −0,001% | −0,006% | −0,047% | −0,029% | −0,134% | 47% | 1,000 | reprovado |
| Momento: 25 a 50 | ↑ | 12588 | −0,011% | −0,011% | −0,009% | −0,007% | −0,083% | 46% | 1,000 | reprovado |
| Momento: −25 a 25 | info | 31072 | 0,002% | 0,001% | 0,007% | 0,018% | −0,110% | 49% | – | info |
| Momento: −50 a −25 | ↓ | 9710 | −0,013% | −0,012% | 0,000% | 0,018% | 0,084% | 50% | 1,000 | reprovado |
| Momento: ≤ −50 | ↓ | 4223 | −0,033% | −0,037% | −0,035% | −0,014% | 0,106% | 49% | 1,000 | reprovado |
| Momento: ≥ 50 | ↑ | 5816 | −0,031% | −0,026% | −0,071% | −0,053% | −0,017% | 45% | 1,000 | reprovado |
| Tendência: 25 a 50 | ↑ | 5309 | 0,007% | −0,010% | −0,011% | 0,001% | −0,050% | 49% | 1,000 | reprovado |
| Tendência: −25 a 25 | info | 33118 | −0,000% | 0,008% | 0,004% | −0,002% | −0,030% | 48% | – | info |
| Tendência: −50 a −25 | ↓ | 3359 | 0,009% | −0,001% | 0,003% | −0,001% | 0,124% | 52% | 1,000 | reprovado |
| Tendência: ≤ −50 | ↓ | 9524 | 0,013% | 0,034% | 0,048% | 0,072% | 0,151% | 53% | 1,000 | reprovado |
| Tendência: ≥ 50 | ↑ | 12099 | 0,000% | 0,004% | 0,013% | 0,016% | 0,011% | 48% | 1,000 | reprovado |
| Estado: Atenção | info | 2959 | −0,003% | 0,001% | −0,011% | 0,001% | −0,026% | 47% | – | info |
| Estado: Correção | contra/a favor do lado | 3744 | 0,012% | 0,012% | 0,028% | 0,040% | 0,096% | 51% | 1,000 | reprovado |
| Estado: Deterioração | contra/a favor do lado | 4089 | 0,004% | −0,009% | −0,006% | 0,032% | 0,148% | 51% | 1,000 | reprovado |
| Estado: Normal | info | 10346 | 0,003% | 0,002% | −0,006% | −0,010% | −0,091% | 48% | – | info |
| Estado: Normalização | contra/a favor do lado | 9933 | 0,012% | 0,003% | −0,016% | −0,014% | 0,095% | 50% | 1,000 | reprovado |
| Estado: Recuperação | contra/a favor do lado | 1837 | −0,021% | −0,018% | −0,015% | −0,010% | 0,008% | 47% | 1,000 | reprovado |
| Estado: Retomada | contra/a favor do lado | 4334 | 0,001% | −0,019% | −0,032% | −0,065% | −0,127% | 47% | 1,000 | reprovado |
| Estado: Possível reversão | contra/a favor do lado | 1270 | −0,004% | −0,004% | −0,007% | −0,025% | −0,016% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Aguardar | info | 5609 | −0,002% | 0,006% | 0,000% | −0,022% | −0,156% | 47% | – | info |
| O que fazer sem a trava: Aguardar o recuo | info | 1879 | −0,002% | 0,013% | 0,017% | −0,013% | 0,058% | 51% | – | info |
| O que fazer sem a trava: Bom ponto de entrada | ↑ | 2728 | −0,012% | −0,023% | −0,044% | −0,032% | −0,055% | 46% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar no recuo | ↑ | 835 | 0,005% | 0,008% | −0,008% | 0,013% | 0,186% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar: alta confirmada | ↑ | 4115 | −0,009% | 0,003% | −0,015% | 0,008% | 0,040% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Entrar ou recompor | ↑ | 1717 | −0,017% | −0,008% | 0,011% | 0,026% | 0,104% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Manter | info | 12388 | −0,004% | −0,010% | 0,014% | 0,010% | −0,105% | 48% | – | info |
| O que fazer sem a trava: Não comprar | info | 9193 | 0,005% | 0,018% | 0,004% | 0,001% | −0,087% | 49% | – | info |
| O que fazer sem a trava: Não comprar agora | info | 2135 | −0,022% | −0,021% | −0,032% | −0,045% | 0,039% | 47% | – | info |
| O que fazer sem a trava: Reduzir no repique | ↓ | 2461 | 0,024% | 0,039% | 0,068% | 0,065% | 0,162% | 55% | 1,000 | reprovado |
| O que fazer sem a trava: Reduzir posição | ↓ | 3739 | −0,014% | 0,019% | 0,041% | 0,050% | 0,236% | 52% | 1,000 | reprovado |
| O que fazer sem a trava: Subir o stop | ↓ | 2578 | −0,009% | −0,013% | −0,017% | −0,050% | −0,069% | 49% | 1,000 | reprovado |
| O que fazer (tela, com trava): Aguardar | info | 5609 | −0,002% | 0,006% | 0,000% | −0,022% | −0,156% | 47% | – | info |
| O que fazer (tela, com trava): Aguardar o recuo | info | 1879 | −0,002% | 0,013% | 0,017% | −0,013% | 0,058% | 51% | – | info |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | info | 581 | 0,034% | 0,092% | 0,136% | 0,216% | 0,620% | 54% | – | info |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | info | 1330 | 0,054% | 0,054% | 0,042% | 0,083% | 0,125% | 52% | – | info |
| O que fazer (tela, com trava): Bom ponto de entrada | ↑ | 2500 | −0,012% | −0,034% | −0,052% | −0,063% | −0,049% | 45% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar no recuo | ↑ | 817 | 0,010% | 0,008% | −0,009% | −0,012% | 0,161% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar: alta confirmada | ↑ | 4638 | −0,011% | 0,006% | −0,012% | 0,019% | 0,040% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Entrar ou recompor | ↑ | 1727 | −0,017% | −0,012% | 0,021% | 0,055% | 0,208% | 47% | 1,000 | reprovado |
| O que fazer (tela, com trava): Manter | info | 12388 | −0,004% | −0,010% | 0,014% | 0,010% | −0,105% | 48% | – | info |
| O que fazer (tela, com trava): Não comprar | info | 9193 | 0,005% | 0,018% | 0,004% | 0,001% | −0,087% | 49% | – | info |
| O que fazer (tela, com trava): Não comprar agora | info | 2135 | −0,022% | −0,021% | −0,032% | −0,045% | 0,039% | 47% | – | info |
| O que fazer (tela, com trava): Reduzir no repique | ↓ | 2461 | 0,024% | 0,039% | 0,068% | 0,065% | 0,162% | 55% | 1,000 | reprovado |
| O que fazer (tela, com trava): Reduzir posição | ↓ | 3739 | −0,014% | 0,019% | 0,041% | 0,050% | 0,236% | 52% | 1,000 | reprovado |
| O que fazer (tela, com trava): Subir o stop | ↓ | 2578 | −0,009% | −0,013% | −0,017% | −0,050% | −0,069% | 49% | 1,000 | reprovado |
| todoD: Aguardar | info | 729 | 0,005% | 0,013% | 0,014% | −0,005% | 0,006% | 47% | – | info |
| todoD: Aguardar o recuo | info | 404 | 0,014% | 0,007% | 0,091% | 0,109% | 0,610% | 60% | – | info |
| todoD: Aguardar: esticado, espere recuo | info | 581 | 0,034% | 0,092% | 0,136% | 0,216% | 0,620% | 54% | – | info |
| todoD: Aguardar: faixa de baixa | info | 47 | −0,040% | 0,079% | 0,060% | 0,012% | −0,490% | 47% | – | info |
| todoD: Aguardar: preço caindo agora | info | 82 | 0,077% | 0,189% | 0,201% | 0,434% | 1,220% | 63% | – | info |
| todoD: Aguardar: tendência curta de baixa | info | 36 | −0,033% | −0,084% | −0,058% | −0,121% | −0,054% | 41% | – | info |
| todoD: Bom ponto de entrada | ↑ | 253 | −0,047% | −0,082% | −0,019% | −0,146% | 1,055% | 53% | 1,000 | reprovado |
| todoD: Comprar no recuo | ↑ | 128 | 0,089% | 0,229% | 0,263% | 0,217% | 0,626% | 59% | 1,000 | reprovado |
| todoD: Comprar: recuo na alta | ↑ | 719 | −0,001% | 0,021% | 0,013% | 0,097% | 0,407% | 54% | 1,000 | reprovado |
| todoD: Entrar ou recompor | ↑ | 369 | 0,012% | 0,048% | 0,127% | 0,334% | 1,310% | 56% | 1,000 | reprovado |
| todoD: Manter | info | 1841 | 0,006% | 0,006% | 0,038% | 0,087% | 0,278% | 51% | – | info |
| todoD: Não comprar | info | 1819 | 0,019% | 0,021% | 0,009% | 0,051% | 0,341% | 51% | – | info |
| todoD: Não comprar agora | info | 430 | −0,009% | 0,031% | −0,002% | −0,052% | 0,577% | 47% | – | info |
| Trava do preço: compra que a trava virou Aguardar | ↑ | 1911 | 0,046% | 0,057% | 0,061% | 0,114% | 0,155% | 52% | 1,000 | reprovado |

## Por sessão (60 min, excesso e n)

| Indicação | Pré | Pregão | Pós |
|---|---|---|---|
| Composto: 25 a 50 | 0,014% (1130) | −0,016% (1504) | −0,115% (504) |
| Composto: −25 a 25 | 0,024% (3842) | −0,015% (4706) | 0,017% (2131) |
| Composto: −50 a −25 | 0,003% (1052) | 0,100% (1520) | −0,019% (555) |
| Composto: ≤ −50 | −0,034% (535) | 0,041% (855) | −0,015% (240) |
| Composto: ≥ 50 | 0,029% (749) | 0,010% (864) | −0,084% (202) |
| Correção: 30–50 | −0,032% (423) | −0,049% (1323) | −0,153% (514) |
| Correção: 50–70 | 0,185% (6) | 0,006% (57) | −0,312% (25) |
| Correção: < 30 | −0,013% (5342) | 0,017% (6546) | −0,014% (2731) |
| Entrada ✅: sim | −0,009% (1001) | −0,041% (1164) | −0,068% (444) |
| Exaustão: 30–50 | 0,024% (802) | 0,094% (1156) | 0,073% (286) |
| Exaustão: 50–70 | −0,083% (38) | 0,157% (67) | −0,548% (8) |
| Exaustão: < 30 | −0,016% (5257) | 0,017% (6616) | −0,009% (2862) |
| Divergência hot: sim | −0,037% (1376) | −0,059% (1600) | −0,045% (565) |
| Momento: 25 a 50 | 0,009% (2429) | −0,032% (3010) | −0,006% (1081) |
| Momento: −25 a 25 | 0,021% (3955) | −0,007% (5199) | −0,002% (2348) |
| Momento: −50 a −25 | −0,025% (2104) | 0,024% (2841) | −0,030% (1013) |
| Momento: ≤ −50 | −0,048% (1239) | 0,016% (1400) | −0,150% (425) |
| Momento: ≥ 50 | −0,007% (1549) | −0,055% (1636) | −0,251% (491) |
| Tendência: 25 a 50 | 0,030% (665) | −0,043% (854) | −0,017% (290) |
| Tendência: −25 a 25 | 0,025% (3119) | −0,011% (3697) | 0,012% (1681) |
| Tendência: −50 a −25 | 0,027% (620) | −0,009% (855) | −0,017% (261) |
| Tendência: ≤ −50 | 0,019% (1118) | 0,076% (1691) | −0,011% (627) |
| Tendência: ≥ 50 | 0,023% (1113) | 0,004% (1387) | −0,047% (438) |
| Estado: Atenção | 0,016% (930) | −0,025% (1197) | −0,028% (324) |
| Estado: Correção | 0,030% (937) | 0,036% (1363) | 0,008% (576) |
| Estado: Deterioração | −0,009% (1435) | −0,002% (1779) | 0,023% (479) |
| Estado: Normal | 0,006% (2727) | −0,019% (3452) | −0,016% (1371) |
| Estado: Normalização | −0,038% (2391) | −0,009% (3401) | 0,008% (1399) |
| Estado: Recuperação | −0,014% (436) | −0,028% (679) | 0,008% (389) |
| Estado: Retomada | −0,023% (1028) | −0,036% (1815) | −0,004% (455) |
| Estado: Possível reversão | −0,023% (506) | 0,008% (536) | −0,009% (148) |
| O que fazer sem a trava: Aguardar | −0,001% (1678) | −0,003% (2074) | −0,015% (582) |
| O que fazer sem a trava: Aguardar o recuo | 0,034% (479) | −0,012% (639) | 0,029% (261) |
| O que fazer sem a trava: Bom ponto de entrada | −0,026% (596) | −0,043% (691) | −0,093% (254) |
| O que fazer sem a trava: Comprar no recuo | 0,009% (196) | −0,039% (276) | 0,026% (144) |
| O que fazer sem a trava: Comprar: alta confirmada | 0,011% (1114) | −0,035% (1256) | 0,008% (509) |
| O que fazer sem a trava: Entrar ou recompor | 0,060% (372) | 0,008% (682) | −0,071% (162) |
| O que fazer sem a trava: Manter | 0,047% (2712) | −0,001% (3625) | −0,012% (1481) |
| O que fazer sem a trava: Não comprar | 0,027% (2124) | −0,015% (2791) | 0,018% (1219) |
| O que fazer sem a trava: Não comprar agora | −0,023% (693) | −0,009% (739) | −0,193% (184) |
| O que fazer sem a trava: Reduzir no repique | 0,075% (635) | 0,077% (920) | 0,031% (410) |
| O que fazer sem a trava: Reduzir posição | 0,050% (1026) | 0,044% (1502) | −0,031% (412) |
| O que fazer sem a trava: Subir o stop | −0,012% (849) | −0,025% (1032) | 0,049% (266) |
| O que fazer (tela, com trava): Aguardar | −0,001% (1678) | −0,003% (2074) | −0,015% (582) |
| O que fazer (tela, com trava): Aguardar o recuo | 0,034% (479) | −0,012% (639) | 0,029% (261) |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | 0,260% (136) | 0,098% (173) | −0,036% (73) |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | −0,026% (276) | 0,076% (573) | 0,010% (136) |
| O que fazer (tela, com trava): Bom ponto de entrada | −0,046% (560) | −0,049% (640) | −0,105% (240) |
| O que fazer (tela, com trava): Comprar no recuo | 0,002% (184) | −0,043% (270) | 0,034% (145) |
| O que fazer (tela, com trava): Comprar: alta confirmada | −0,002% (1152) | −0,024% (1326) | −0,018% (548) |
| O que fazer (tela, com trava): Entrar ou recompor | 0,063% (351) | 0,015% (646) | −0,046% (154) |
| O que fazer (tela, com trava): Manter | 0,047% (2712) | −0,001% (3625) | −0,012% (1481) |
| O que fazer (tela, com trava): Não comprar | 0,027% (2124) | −0,015% (2791) | 0,018% (1219) |
| O que fazer (tela, com trava): Não comprar agora | −0,023% (693) | −0,009% (739) | −0,193% (184) |
| O que fazer (tela, com trava): Reduzir no repique | 0,075% (635) | 0,077% (920) | 0,031% (410) |
| O que fazer (tela, com trava): Reduzir posição | 0,050% (1026) | 0,044% (1502) | −0,031% (412) |
| O que fazer (tela, com trava): Subir o stop | −0,012% (849) | −0,025% (1032) | 0,049% (266) |
| todoD: Aguardar | 0,110% (232) | −0,031% (245) | −0,086% (85) |
| todoD: Aguardar o recuo | 0,046% (84) | 0,066% (101) | 0,161% (50) |
| todoD: Aguardar: esticado, espere recuo | 0,260% (136) | 0,098% (173) | −0,036% (73) |
| todoD: Aguardar: faixa de baixa | 0,229% (15) | −0,037% (14) | −0,175% (5) |
| todoD: Aguardar: preço caindo agora | 0,028% (19) | 0,305% (31) | 0,193% (11) |
| todoD: Aguardar: tendência curta de baixa | −0,194% (2) | −0,059% (11) | 0,012% (4) |
| todoD: Bom ponto de entrada | −0,005% (64) | −0,036% (69) | −0,275% (32) |
| todoD: Comprar no recuo | 0,433% (29) | 0,166% (31) | 0,178% (23) |
| todoD: Comprar: recuo na alta | 0,005% (117) | 0,033% (144) | 0,017% (70) |
| todoD: Entrar ou recompor | 0,196% (59) | 0,177% (101) | −0,036% (50) |
| todoD: Manter | 0,076% (394) | 0,046% (516) | −0,034% (219) |
| todoD: Não comprar | 0,122% (414) | −0,057% (481) | −0,043% (199) |
| todoD: Não comprar agora | −0,096% (141) | 0,088% (151) | −0,056% (27) |
| Trava do preço: compra que a trava virou Aguardar | 0,063% (397) | 0,074% (722) | −0,019% (200) |

## Atraso

Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.

| Indicação | Sessão | n | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE | MAE | Tardio |
|---|---|---|---|---|---|---|---|---|
| Entrada ✅: sim | todas | 4879 | 85% | 10 | 50 | 3,26 | 4,24 | 42% |
| Entrada ✅: sim | pré | 1808 | 96% | 10 | 65 | 4,34 | 4,97 | 46% |
| Entrada ✅: sim | pregão | 2128 | 89% | 10 | 45 | 2,77 | 4,17 | 44% |
| Entrada ✅: sim | pós | 943 | 57% | 15 | 25 | 2,24 | 2,96 | 32% |
| Divergência hot: sim | todas | 4005 | 86% | 10 | 45 | 2,74 | 3,11 | 31% |
| Divergência hot: sim | pré | 1521 | 94% | 15 | 55 | 3,23 | 3,57 | 34% |
| Divergência hot: sim | pregão | 1783 | 89% | 10 | 45 | 2,50 | 2,90 | 32% |
| Divergência hot: sim | pós | 701 | 60% | 15 | 30 | 2,28 | 2,64 | 26% |
| Estado: Correção | todas | 3744 | 88% | 10 | 50 | 3,60 | 3,28 | 26% |
| Estado: Correção | pré | 1142 | 97% | 10 | 70 | 4,68 | 4,39 | 31% |
| Estado: Correção | pregão | 1769 | 91% | 10 | 50 | 3,27 | 2,91 | 26% |
| Estado: Correção | pós | 833 | 69% | 10 | 30 | 2,81 | 2,50 | 19% |
| Estado: Deterioração | todas | 4089 | 91% | 10 | 60 | 3,56 | 3,25 | 20% |
| Estado: Deterioração | pré | 1582 | 97% | 10 | 75 | 4,48 | 4,17 | 22% |
| Estado: Deterioração | pregão | 1941 | 90% | 10 | 55 | 2,98 | 2,61 | 20% |
| Estado: Deterioração | pós | 566 | 73% | 10 | 25 | 2,97 | 2,85 | 16% |
| Estado: Normalização | todas | 9933 | 88% | 10 | 55 | 3,37 | 2,98 | 17% |
| Estado: Normalização | pré | 3125 | 97% | 15 | 70 | 3,79 | 3,56 | 20% |
| Estado: Normalização | pregão | 4724 | 91% | 10 | 55 | 3,11 | 2,60 | 17% |
| Estado: Normalização | pós | 2084 | 69% | 15 | 30 | 3,34 | 2,98 | 12% |
| Estado: Recuperação | todas | 1837 | 83% | 15 | 45 | 3,14 | 3,87 | 16% |
| Estado: Recuperação | pré | 507 | 93% | 10 | 60 | 4,67 | 5,49 | 17% |
| Estado: Recuperação | pregão | 817 | 90% | 10 | 50 | 2,63 | 3,32 | 18% |
| Estado: Recuperação | pós | 513 | 63% | 15 | 30 | 2,39 | 3,11 | 11% |
| Estado: Retomada | todas | 4334 | 89% | 10 | 50 | 3,27 | 3,64 | 23% |
| Estado: Retomada | pré | 1306 | 96% | 10 | 70 | 4,65 | 5,16 | 24% |
| Estado: Retomada | pregão | 2402 | 89% | 10 | 45 | 2,65 | 3,17 | 22% |
| Estado: Retomada | pós | 626 | 75% | 10 | 25 | 2,77 | 2,25 | 23% |
| Estado: Possível reversão | todas | 1270 | 92% | 10 | 50 | 2,83 | 2,81 | 31% |
| Estado: Possível reversão | pré | 522 | 97% | 20 | 65 | 3,13 | 2,97 | 35% |
| Estado: Possível reversão | pregão | 581 | 93% | 5 | 45 | 2,61 | 2,70 | 29% |
| Estado: Possível reversão | pós | 167 | 75% | 10 | 30 | 2,63 | 2,64 | 34% |
| O que fazer sem a trava: Bom ponto de entrada | todas | 2728 | 86% | 10 | 45 | 3,45 | 4,60 | 42% |
| O que fazer sem a trava: Bom ponto de entrada | pré | 993 | 95% | 10 | 60 | 4,48 | 5,11 | 43% |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 1215 | 89% | 10 | 40 | 2,92 | 4,47 | 44% |
| O que fazer sem a trava: Bom ponto de entrada | pós | 520 | 58% | 15 | 25 | 2,69 | 3,88 | 34% |
| O que fazer sem a trava: Comprar no recuo | todas | 835 | 84% | 10 | 45 | 3,43 | 4,75 | 10% |
| O que fazer sem a trava: Comprar no recuo | pré | 247 | 96% | 10 | 65 | 4,96 | 5,42 | 11% |
| O que fazer sem a trava: Comprar no recuo | pregão | 371 | 89% | 10 | 45 | 3,08 | 4,34 | 12% |
| O que fazer sem a trava: Comprar no recuo | pós | 217 | 62% | 10 | 30 | 2,25 | 4,68 | 5% |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 4115 | 86% | 10 | 45 | 3,09 | 3,40 | 32% |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 1524 | 94% | 15 | 65 | 3,60 | 4,17 | 35% |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 1785 | 89% | 10 | 40 | 2,81 | 3,25 | 33% |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 806 | 62% | 15 | 35 | 2,76 | 2,24 | 26% |
| O que fazer sem a trava: Entrar ou recompor | todas | 1717 | 88% | 10 | 50 | 3,10 | 4,10 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pré | 507 | 96% | 15 | 70 | 4,93 | 5,13 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pregão | 947 | 88% | 10 | 45 | 2,40 | 4,03 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pós | 263 | 73% | 10 | 25 | 2,02 | 2,36 | 49% |
| O que fazer sem a trava: Reduzir no repique | todas | 2461 | 89% | 10 | 50 | 3,30 | 3,10 | 10% |
| O que fazer sem a trava: Reduzir no repique | pré | 746 | 97% | 10 | 70 | 4,30 | 3,97 | 8% |
| O que fazer sem a trava: Reduzir no repique | pregão | 1161 | 91% | 10 | 50 | 3,07 | 2,88 | 11% |
| O que fazer sem a trava: Reduzir no repique | pós | 554 | 74% | 10 | 35 | 2,40 | 2,37 | 8% |
| O que fazer sem a trava: Reduzir posição | todas | 3739 | 90% | 10 | 55 | 3,23 | 3,16 | 45% |
| O que fazer sem a trava: Reduzir posição | pré | 1252 | 98% | 15 | 80 | 4,37 | 3,91 | 47% |
| O que fazer sem a trava: Reduzir posição | pregão | 1952 | 91% | 10 | 50 | 2,68 | 2,70 | 43% |
| O que fazer sem a trava: Reduzir posição | pós | 535 | 72% | 10 | 30 | 2,53 | 3,07 | 47% |
| O que fazer sem a trava: Subir o stop | todas | 2578 | 90% | 10 | 55 | 3,49 | 3,31 | 33% |
| O que fazer sem a trava: Subir o stop | pré | 1000 | 97% | 10 | 65 | 4,52 | 4,32 | 36% |
| O que fazer sem a trava: Subir o stop | pregão | 1224 | 90% | 10 | 50 | 2,87 | 2,58 | 34% |
| O que fazer sem a trava: Subir o stop | pós | 354 | 67% | 10 | 25 | 2,66 | 2,96 | 23% |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 2500 | 85% | 10 | 45 | 3,42 | 4,61 | 39% |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 908 | 95% | 10 | 60 | 4,31 | 5,21 | 41% |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 1103 | 89% | 10 | 40 | 2,95 | 4,48 | 41% |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 489 | 59% | 15 | 25 | 2,81 | 3,75 | 32% |
| O que fazer (tela, com trava): Comprar no recuo | todas | 817 | 84% | 10 | 45 | 3,44 | 4,80 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pré | 238 | 96% | 10 | 65 | 5,00 | 5,53 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 360 | 89% | 10 | 45 | 3,11 | 4,43 | 11% |
| O que fazer (tela, com trava): Comprar no recuo | pós | 219 | 62% | 10 | 30 | 2,25 | 4,63 | 4% |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 4638 | 86% | 10 | 45 | 3,01 | 3,25 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 1663 | 94% | 15 | 65 | 3,63 | 4,08 | 34% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 2064 | 89% | 10 | 45 | 2,67 | 3,02 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 911 | 62% | 15 | 35 | 2,63 | 2,22 | 25% |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 1727 | 88% | 10 | 50 | 3,15 | 4,01 | 43% |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 500 | 96% | 10 | 70 | 5,23 | 5,06 | 43% |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 960 | 88% | 10 | 45 | 2,36 | 3,96 | 44% |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 267 | 71% | 10 | 30 | 2,06 | 2,18 | 40% |
| O que fazer (tela, com trava): Reduzir no repique | todas | 2461 | 89% | 10 | 50 | 3,30 | 3,10 | 10% |
| O que fazer (tela, com trava): Reduzir no repique | pré | 746 | 97% | 10 | 70 | 4,30 | 3,97 | 8% |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 1161 | 91% | 10 | 50 | 3,07 | 2,88 | 11% |
| O que fazer (tela, com trava): Reduzir no repique | pós | 554 | 74% | 10 | 35 | 2,40 | 2,37 | 8% |
| O que fazer (tela, com trava): Reduzir posição | todas | 3739 | 90% | 10 | 55 | 3,23 | 3,16 | 45% |
| O que fazer (tela, com trava): Reduzir posição | pré | 1252 | 98% | 15 | 80 | 4,37 | 3,91 | 47% |
| O que fazer (tela, com trava): Reduzir posição | pregão | 1952 | 91% | 10 | 50 | 2,68 | 2,70 | 43% |
| O que fazer (tela, com trava): Reduzir posição | pós | 535 | 72% | 10 | 30 | 2,53 | 3,07 | 47% |
| O que fazer (tela, com trava): Subir o stop | todas | 2578 | 90% | 10 | 55 | 3,49 | 3,31 | 33% |
| O que fazer (tela, com trava): Subir o stop | pré | 1000 | 97% | 10 | 65 | 4,52 | 4,32 | 36% |
| O que fazer (tela, com trava): Subir o stop | pregão | 1224 | 90% | 10 | 50 | 2,87 | 2,58 | 34% |
| O que fazer (tela, com trava): Subir o stop | pós | 354 | 67% | 10 | 25 | 2,66 | 2,96 | 23% |
| todoD: Bom ponto de entrada | todas | 253 | 91% | 15 | 50 | 2,64 | 4,43 | 36% |
| todoD: Bom ponto de entrada | pré | 92 | 100% | 15 | 60 | 3,98 | 4,82 | 40% |
| todoD: Bom ponto de entrada | pregão | 103 | 90% | 15 | 45 | 1,97 | 4,77 | 38% |
| todoD: Bom ponto de entrada | pós | 58 | 76% | 20 | 45 | 1,69 | 3,19 | 28% |
| todoD: Comprar no recuo | todas | 128 | 88% | 10 | 60 | 4,31 | 3,57 | 7% |
| todoD: Comprar no recuo | pré | 42 | 100% | 10 | 80 | 8,01 | 5,22 | 5% |
| todoD: Comprar no recuo | pregão | 48 | 98% | 15 | 60 | 2,60 | 3,44 | 10% |
| todoD: Comprar no recuo | pós | 38 | 63% | 10 | 45 | 2,09 | 1,65 | 5% |
| todoD: Comprar: recuo na alta | todas | 719 | 88% | 10 | 60 | 3,57 | 3,51 | 7% |
| todoD: Comprar: recuo na alta | pré | 247 | 96% | 15 | 70 | 5,50 | 4,96 | 6% |
| todoD: Comprar: recuo na alta | pregão | 291 | 95% | 10 | 65 | 2,96 | 3,28 | 6% |
| todoD: Comprar: recuo na alta | pós | 181 | 66% | 15 | 30 | 1,83 | 1,87 | 9% |
| todoD: Entrar ou recompor | todas | 369 | 91% | 10 | 60 | 3,34 | 3,52 | 37% |
| todoD: Entrar ou recompor | pré | 100 | 99% | 10 | 80 | 6,39 | 5,56 | 32% |
| todoD: Entrar ou recompor | pregão | 181 | 93% | 10 | 60 | 2,47 | 3,10 | 43% |
| todoD: Entrar ou recompor | pós | 88 | 76% | 10 | 35 | 1,60 | 2,03 | 31% |
| Trava do preço: compra que a trava virou Aguardar | todas | 1911 | 89% | 10 | 50 | 2,70 | 2,80 | 32% |
| Trava do preço: compra que a trava virou Aguardar | pré | 556 | 95% | 10 | 65 | 4,31 | 4,01 | 35% |
| Trava do preço: compra que a trava virou Aguardar | pregão | 1043 | 91% | 10 | 50 | 2,11 | 2,44 | 28% |
| Trava do preço: compra que a trava virou Aguardar | pós | 312 | 75% | 10 | 30 | 1,81 | 1,86 | 38% |

## Incoerência: comprar com preço caindo

Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar "alta confirmada" com o preço caindo no pós). Excesso em 30 e 60 min.

| Indicação | Sessão | % incoerentes | Incoerentes 30 min | Coerentes 30 min | Incoerentes 60 min | Coerentes 60 min |
|---|---|---|---|---|---|---|
| O que fazer sem a trava: Bom ponto de entrada | todas | 4% | 0,071% (92, acerto 57%) | −0,031% (1663, acerto 43%) | 0,018% (68, acerto 57%) | −0,056% (1344, acerto 45%) |
| O que fazer sem a trava: Bom ponto de entrada | pré | 3% | −0,017% (24, acerto 54%) | −0,029% (583, acerto 46%) | 0,028% (17, acerto 71%) | −0,048% (489, acerto 46%) |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 5% | 0,114% (53, acerto 57%) | −0,013% (779, acerto 44%) | −0,005% (45, acerto 53%) | −0,046% (646, acerto 47%) |
| O que fazer sem a trava: Bom ponto de entrada | pós | 4% | 0,048% (18, acerto 56%) | −0,071% (324, acerto 37%) | −0,026% (14, acerto 43%) | −0,098% (238, acerto 38%) |
| O que fazer sem a trava: Comprar no recuo | todas | 9% | −0,060% (65, acerto 57%) | 0,017% (609, acerto 50%) | −0,123% (60, acerto 45%) | 0,008% (538, acerto 49%) |
| O que fazer sem a trava: Comprar no recuo | pré | 13% | −0,061% (29, acerto 59%) | 0,098% (167, acerto 53%) | −0,247% (29, acerto 41%) | 0,070% (150, acerto 48%) |
| O que fazer sem a trava: Comprar no recuo | pregão | 9% | −0,100% (30, acerto 50%) | −0,027% (275, acerto 47%) | −0,024% (28, acerto 43%) | −0,040% (248, acerto 48%) |
| O que fazer sem a trava: Comprar no recuo | pós | 5% | 0,129% (7, acerto 86%) | 0,010% (167, acerto 51%) | 0,059% (4, acerto 75%) | 0,025% (140, acerto 51%) |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 9% | 0,081% (302, acerto 54%) | −0,007% (2811, acerto 48%) | 0,080% (234, acerto 49%) | −0,027% (2338, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 10% | 0,085% (108, acerto 48%) | 0,018% (934, acerto 48%) | −0,050% (93, acerto 42%) | 0,019% (771, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 10% | 0,086% (157, acerto 55%) | −0,019% (1311, acerto 49%) | 0,161% (121, acerto 50%) | −0,056% (1135, acerto 48%) |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 6% | 0,075% (39, acerto 67%) | −0,022% (586, acerto 44%) | 0,138% (31, acerto 65%) | −0,000% (477, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | todas | 6% | −0,050% (76, acerto 51%) | −0,008% (1319, acerto 47%) | 0,009% (63, acerto 54%) | 0,012% (1100, acerto 47%) |
| O que fazer sem a trava: Entrar ou recompor | pré | 5% | −0,051% (20, acerto 50%) | 0,038% (381, acerto 49%) | 0,044% (18, acerto 56%) | 0,065% (329, acerto 44%) |
| O que fazer sem a trava: Entrar ou recompor | pregão | 6% | −0,003% (53, acerto 47%) | −0,018% (755, acerto 48%) | 0,051% (47, acerto 47%) | 0,005% (635, acerto 50%) |
| O que fazer sem a trava: Entrar ou recompor | pós | 5% | −0,487% (8, acerto 63%) | −0,059% (195, acerto 39%) | −0,737% (6, acerto 67%) | −0,046% (156, acerto 44%) |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 5% | 0,019% (90, acerto 56%) | −0,039% (1545, acerto 43%) | 0,001% (71, acerto 54%) | −0,065% (1254, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 4% | −0,017% (24, acerto 54%) | −0,043% (544, acerto 45%) | 0,020% (19, acerto 63%) | −0,073% (464, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 5% | 0,023% (50, acerto 54%) | −0,023% (719, acerto 43%) | −0,035% (43, acerto 51%) | −0,050% (597, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 5% | 0,048% (18, acerto 56%) | −0,066% (303, acerto 38%) | −0,044% (15, acerto 40%) | −0,110% (223, acerto 41%) |
| O que fazer (tela, com trava): Comprar no recuo | todas | 8% | −0,006% (54, acerto 59%) | 0,010% (605, acerto 49%) | −0,089% (49, acerto 45%) | 0,001% (532, acerto 48%) |
| O que fazer (tela, com trava): Comprar no recuo | pré | 12% | 0,019% (24, acerto 63%) | 0,073% (163, acerto 52%) | −0,186% (24, acerto 38%) | 0,046% (146, acerto 48%) |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 8% | −0,070% (24, acerto 50%) | −0,031% (276, acerto 47%) | −0,014% (22, acerto 45%) | −0,046% (248, acerto 47%) |
| O que fazer (tela, com trava): Comprar no recuo | pós | 5% | 0,129% (7, acerto 86%) | 0,019% (167, acerto 51%) | 0,059% (4, acerto 75%) | 0,033% (141, acerto 51%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 12% | 0,061% (401, acerto 54%) | −0,002% (2985, acerto 48%) | 0,072% (284, acerto 48%) | −0,024% (2428, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 12% | 0,026% (130, acerto 48%) | 0,023% (991, acerto 48%) | −0,098% (102, acerto 40%) | 0,008% (800, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 14% | 0,084% (216, acerto 56%) | −0,003% (1397, acerto 49%) | 0,137% (150, acerto 47%) | −0,044% (1176, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 8% | 0,069% (57, acerto 61%) | −0,038% (623, acerto 43%) | 0,028% (48, acerto 60%) | −0,022% (499, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 6% | 0,048% (62, acerto 53%) | −0,016% (1279, acerto 47%) | 0,083% (50, acerto 60%) | 0,017% (1056, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 6% | 0,064% (17, acerto 53%) | 0,012% (370, acerto 48%) | 0,123% (13, acerto 69%) | 0,059% (320, acerto 44%) |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 6% | 0,055% (44, acerto 50%) | −0,024% (734, acerto 48%) | 0,051% (39, acerto 49%) | 0,013% (607, acerto 50%) |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 5% | 0,059% (7, acerto 71%) | −0,043% (188, acerto 40%) | 0,210% (4, acerto 75%) | −0,053% (150, acerto 41%) |
| O que fazer sem a trava: Reduzir no repique | todas | 65% | 0,051% (1404, acerto 56%) | 0,028% (725, acerto 50%) | 0,069% (1255, acerto 55%) | 0,072% (570, acerto 56%) |
| O que fazer sem a trava: Reduzir no repique | pré | 74% | 0,038% (442, acerto 56%) | −0,034% (148, acerto 48%) | 0,097% (399, acerto 56%) | 0,026% (128, acerto 57%) |
| O que fazer sem a trava: Reduzir no repique | pregão | 64% | 0,085% (689, acerto 58%) | 0,068% (379, acerto 53%) | 0,060% (621, acerto 53%) | 0,112% (299, acerto 58%) |
| O que fazer sem a trava: Reduzir no repique | pós | 56% | −0,008% (279, acerto 53%) | −0,006% (201, acerto 48%) | 0,050% (252, acerto 57%) | 0,004% (157, acerto 50%) |
| O que fazer sem a trava: Reduzir posição | todas | 9% | 0,008% (278, acerto 52%) | 0,022% (2973, acerto 53%) | 0,054% (246, acerto 52%) | 0,050% (2477, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pré | 8% | 0,133% (74, acerto 61%) | 0,020% (943, acerto 53%) | 0,184% (70, acerto 61%) | 0,073% (810, acerto 55%) |
| O que fazer sem a trava: Reduzir posição | pregão | 11% | −0,117% (173, acerto 49%) | 0,029% (1599, acerto 53%) | 0,053% (165, acerto 50%) | 0,043% (1337, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pós | 7% | 0,322% (33, acerto 48%) | 0,005% (446, acerto 48%) | −0,190% (30, acerto 40%) | −0,018% (382, acerto 45%) |
| O que fazer sem a trava: Subir o stop | todas | 15% | 0,119% (358, acerto 56%) | −0,038% (1920, acerto 46%) | 0,128% (341, acerto 57%) | −0,047% (1750, acerto 48%) |
| O que fazer sem a trava: Subir o stop | pré | 16% | 0,044% (144, acerto 51%) | −0,035% (733, acerto 51%) | 0,042% (140, acerto 57%) | −0,027% (681, acerto 52%) |
| O que fazer sem a trava: Subir o stop | pregão | 15% | 0,123% (180, acerto 54%) | −0,037% (932, acerto 43%) | 0,108% (173, acerto 50%) | −0,051% (859, acerto 46%) |
| O que fazer sem a trava: Subir o stop | pós | 12% | 0,551% (38, acerto 89%) | −0,041% (265, acerto 40%) | 0,682% (33, acerto 88%) | −0,040% (233, acerto 42%) |
| O que fazer (tela, com trava): Reduzir no repique | todas | 65% | 0,051% (1404, acerto 56%) | 0,028% (725, acerto 50%) | 0,069% (1255, acerto 55%) | 0,072% (570, acerto 56%) |
| O que fazer (tela, com trava): Reduzir no repique | pré | 74% | 0,038% (442, acerto 56%) | −0,034% (148, acerto 48%) | 0,097% (399, acerto 56%) | 0,026% (128, acerto 57%) |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 64% | 0,085% (689, acerto 58%) | 0,068% (379, acerto 53%) | 0,060% (621, acerto 53%) | 0,112% (299, acerto 58%) |
| O que fazer (tela, com trava): Reduzir no repique | pós | 56% | −0,008% (279, acerto 53%) | −0,006% (201, acerto 48%) | 0,050% (252, acerto 57%) | 0,004% (157, acerto 50%) |
| O que fazer (tela, com trava): Reduzir posição | todas | 9% | 0,008% (278, acerto 52%) | 0,022% (2973, acerto 53%) | 0,054% (246, acerto 52%) | 0,050% (2477, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pré | 8% | 0,133% (74, acerto 61%) | 0,020% (943, acerto 53%) | 0,184% (70, acerto 61%) | 0,073% (810, acerto 55%) |
| O que fazer (tela, com trava): Reduzir posição | pregão | 11% | −0,117% (173, acerto 49%) | 0,029% (1599, acerto 53%) | 0,053% (165, acerto 50%) | 0,043% (1337, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pós | 7% | 0,322% (33, acerto 48%) | 0,005% (446, acerto 48%) | −0,190% (30, acerto 40%) | −0,018% (382, acerto 45%) |
| O que fazer (tela, com trava): Subir o stop | todas | 15% | 0,119% (358, acerto 56%) | −0,038% (1920, acerto 46%) | 0,128% (341, acerto 57%) | −0,047% (1750, acerto 48%) |
| O que fazer (tela, com trava): Subir o stop | pré | 16% | 0,044% (144, acerto 51%) | −0,035% (733, acerto 51%) | 0,042% (140, acerto 57%) | −0,027% (681, acerto 52%) |
| O que fazer (tela, com trava): Subir o stop | pregão | 15% | 0,123% (180, acerto 54%) | −0,037% (932, acerto 43%) | 0,108% (173, acerto 50%) | −0,051% (859, acerto 46%) |
| O que fazer (tela, com trava): Subir o stop | pós | 12% | 0,551% (38, acerto 89%) | −0,041% (265, acerto 40%) | 0,682% (33, acerto 88%) | −0,040% (233, acerto 42%) |
| Entrada ✅: sim | todas | 4% | −0,028% (142, acerto 51%) | −0,018% (2916, acerto 44%) | −0,051% (105, acerto 54%) | −0,035% (2278, acerto 46%) |
| Entrada ✅: sim | pré | 3% | −0,022% (37, acerto 49%) | −0,007% (1038, acerto 48%) | 0,048% (29, acerto 66%) | −0,023% (823, acerto 49%) |
| Entrada ✅: sim | pregão | 4% | −0,063% (81, acerto 52%) | −0,012% (1339, acerto 44%) | −0,135% (65, acerto 49%) | −0,035% (1099, acerto 46%) |
| Entrada ✅: sim | pós | 4% | 0,075% (26, acerto 54%) | −0,057% (584, acerto 36%) | 0,016% (20, acerto 45%) | −0,072% (422, acerto 39%) |
| Divergência hot: sim | todas | 15% | 0,067% (497, acerto 49%) | −0,024% (2850, acerto 48%) | −0,008% (445, acerto 46%) | −0,061% (2593, acerto 48%) |
| Divergência hot: sim | pré | 13% | 0,109% (139, acerto 53%) | 0,015% (909, acerto 47%) | −0,007% (124, acerto 44%) | −0,059% (825, acerto 48%) |
| Divergência hot: sim | pregão | 18% | 0,074% (301, acerto 48%) | −0,042% (1396, acerto 49%) | 0,028% (288, acerto 47%) | −0,078% (1312, acerto 49%) |
| Divergência hot: sim | pós | 10% | −0,059% (62, acerto 45%) | −0,045% (563, acerto 45%) | −0,081% (57, acerto 44%) | −0,040% (505, acerto 46%) |

## O que NÃO foi testado

- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.
- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.
- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).
- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.
- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.
- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).
