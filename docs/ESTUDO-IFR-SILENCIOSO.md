# Estudo silencioso do IFR inteligente (modo sombra)

Gerado em 2026-12-29 por `scripts/rsi-silent-study.mjs` (resumo em `data/rsi-silent-study.json`, registros em `data/rsi-silent-journal.json`). Não muda tela, aviso nem regra.

## Conclusão

- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho.
- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): 1807 compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min 0,042% e em 60 min 0,037% (negativo = a trava evitou perda).
- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes 554 com excesso médio 0,041% × coerentes 6852 com −0,011%.
- **Instabilidade**: o "O que fazer" troca 42,0 vezes por ativo por pregão (pré 14,3, pregão 19,7, pós 8,0); cada indicação dura em mediana 15 min e 45% duram 10 min ou menos.
- **Atraso — Entrada ✅: sim**: 43% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,20 ATR e a maior queda 4,14 ATR.
- **Atraso — O que fazer sem a trava: Bom ponto de entrada**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,32 ATR e a maior queda 4,37 ATR.
- **Atraso — O que fazer sem a trava: Comprar: alta confirmada**: 32% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,09 ATR e a maior queda 3,40 ATR.
- Custo de ida e volta usado: 0,193% (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).

## Dados e regras

- Fonte: Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=10d nesta rodada). Período 2026-09-23 a 2026-12-28 (65 pregões completos, com pré e pós); validação de 2026-11-23 em diante.
- Ativos (20): AAPL, AMD, AMZN, ARKK, GLD, IWM, META, MSFT, NVDA, QQQ, SMH, SOXL, SPY, SQQQ, TLT, TQQQ, TSLA, XLE, XLF, XLK. Registros (barras em que algo mudou na tela): 67395. Testes (Bonferroni): 890.
- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.

## Por variável (todas as sessões)

Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).

| Indicação | Dir. | n | 15 min | 30 min | 60 min | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito |
|---|---|---|---|---|---|---|---|---|---|---|
| Composto: 25 a 50 | ↑ | 9995 | −0,009% | −0,011% | −0,017% | −0,014% | −0,163% | 49% | 1,000 | reprovado |
| Composto: −25 a 25 | info | 42282 | 0,003% | 0,008% | 0,008% | 0,005% | −0,045% | 49% | – | info |
| Composto: −50 a −25 | ↓ | 6626 | 0,019% | 0,039% | 0,046% | 0,083% | 0,145% | 53% | 1,000 | reprovado |
| Composto: ≤ −50 | ↓ | 3180 | −0,011% | 0,012% | 0,008% | 0,078% | 0,110% | 50% | 1,000 | reprovado |
| Composto: ≥ 50 | ↑ | 5312 | 0,001% | 0,018% | 0,011% | 0,024% | 0,067% | 49% | 1,000 | reprovado |
| Correção: 30–50 | contra/a favor do lado | 4515 | −0,030% | −0,057% | −0,064% | −0,054% | −0,016% | 47% | 1,000 | reprovado |
| Correção: 50–70 | contra/a favor do lado | 113 | −0,059% | −0,026% | −0,079% | −0,111% | 0,104% | 48% | 1,000 | reprovado |
| Correção: < 30 | contra/a favor do lado | 62767 | 0,001% | −0,004% | −0,002% | 0,006% | 0,076% | 50% | 1,000 | reprovado |
| Entrada ✅: sim | ↑ | 5314 | −0,009% | −0,013% | −0,029% | −0,034% | −0,043% | 47% | 1,000 | reprovado |
| Exaustão: 30–50 | contra/a favor do lado | 4067 | 0,020% | 0,041% | 0,055% | 0,061% | 0,130% | 51% | 1,000 | reprovado |
| Exaustão: 50–70 | contra/a favor do lado | 127 | 0,023% | −0,029% | 0,028% | 0,005% | −0,111% | 48% | 1,000 | reprovado |
| Exaustão: < 30 | contra/a favor do lado | 63200 | 0,002% | −0,002% | 0,003% | 0,008% | 0,080% | 51% | 1,000 | reprovado |
| Divergência hot: sim | ↑ | 4189 | −0,001% | −0,006% | −0,047% | −0,030% | −0,121% | 48% | 1,000 | reprovado |
| Momento: 25 a 50 | ↑ | 13479 | −0,011% | −0,010% | −0,009% | −0,005% | −0,069% | 47% | 1,000 | reprovado |
| Momento: −25 a 25 | info | 33106 | 0,001% | 0,000% | 0,006% | 0,016% | −0,097% | 49% | – | info |
| Momento: −50 a −25 | ↓ | 10151 | −0,014% | −0,014% | −0,001% | 0,018% | 0,069% | 49% | 1,000 | reprovado |
| Momento: ≤ −50 | ↓ | 4446 | −0,035% | −0,039% | −0,039% | −0,011% | 0,087% | 48% | 1,000 | reprovado |
| Momento: ≥ 50 | ↑ | 6213 | −0,032% | −0,028% | −0,072% | −0,055% | −0,011% | 45% | 1,000 | reprovado |
| Tendência: 25 a 50 | ↑ | 5704 | 0,007% | −0,009% | −0,012% | 0,001% | −0,016% | 49% | 1,000 | reprovado |
| Tendência: −25 a 25 | info | 34662 | −0,001% | 0,008% | 0,005% | −0,002% | −0,017% | 48% | – | info |
| Tendência: −50 a −25 | ↓ | 3460 | 0,011% | 0,001% | 0,007% | 0,010% | 0,108% | 52% | 1,000 | reprovado |
| Tendência: ≤ −50 | ↓ | 9746 | 0,014% | 0,035% | 0,049% | 0,079% | 0,144% | 53% | 1,000 | reprovado |
| Tendência: ≥ 50 | ↑ | 13823 | 0,000% | 0,005% | 0,014% | 0,013% | 0,034% | 49% | 1,000 | reprovado |
| Estado: Atenção | info | 3105 | −0,002% | 0,002% | −0,009% | −0,000% | −0,018% | 48% | – | info |
| Estado: Correção | contra/a favor do lado | 3960 | 0,010% | 0,010% | 0,025% | 0,037% | 0,088% | 51% | 1,000 | reprovado |
| Estado: Deterioração | contra/a favor do lado | 4307 | 0,005% | −0,008% | −0,006% | 0,030% | 0,129% | 50% | 1,000 | reprovado |
| Estado: Normal | info | 10832 | 0,002% | 0,001% | −0,007% | −0,012% | −0,079% | 48% | – | info |
| Estado: Normalização | contra/a favor do lado | 10400 | 0,011% | 0,003% | −0,015% | −0,012% | 0,081% | 50% | 1,000 | reprovado |
| Estado: Recuperação | contra/a favor do lado | 1925 | −0,023% | −0,018% | −0,018% | −0,012% | −0,012% | 47% | 1,000 | reprovado |
| Estado: Retomada | contra/a favor do lado | 4571 | −0,002% | −0,021% | −0,036% | −0,065% | −0,106% | 47% | 1,000 | reprovado |
| Estado: Possível reversão | contra/a favor do lado | 1340 | −0,004% | −0,001% | −0,003% | −0,010% | −0,032% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Aguardar | info | 5894 | −0,002% | 0,006% | −0,000% | −0,021% | −0,139% | 48% | – | info |
| O que fazer sem a trava: Aguardar o recuo | info | 2083 | 0,003% | 0,018% | 0,024% | −0,008% | 0,071% | 52% | – | info |
| O que fazer sem a trava: Bom ponto de entrada | ↑ | 3163 | −0,008% | −0,017% | −0,039% | −0,022% | −0,026% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar no recuo | ↑ | 912 | −0,001% | 0,009% | −0,008% | 0,009% | 0,172% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar: alta confirmada | ↑ | 4115 | −0,009% | 0,001% | −0,018% | 0,000% | 0,010% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Entrar ou recompor | ↑ | 1931 | −0,020% | −0,013% | 0,001% | 0,015% | 0,069% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Manter | info | 13106 | −0,003% | −0,009% | 0,014% | 0,010% | −0,090% | 49% | – | info |
| O que fazer sem a trava: Não comprar | info | 9530 | 0,005% | 0,016% | 0,003% | 0,000% | −0,073% | 49% | – | info |
| O que fazer sem a trava: Não comprar agora | info | 2321 | −0,023% | −0,024% | −0,031% | −0,043% | 0,032% | 48% | – | info |
| O que fazer sem a trava: Reduzir no repique | ↓ | 2559 | 0,025% | 0,042% | 0,070% | 0,062% | 0,147% | 55% | 1,000 | reprovado |
| O que fazer sem a trava: Reduzir posição | ↓ | 3904 | −0,012% | 0,021% | 0,042% | 0,050% | 0,211% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Subir o stop | ↓ | 2722 | −0,009% | −0,011% | −0,016% | −0,048% | −0,068% | 49% | 1,000 | reprovado |
| O que fazer (tela, com trava): Aguardar | info | 5894 | −0,002% | 0,006% | −0,000% | −0,021% | −0,139% | 48% | – | info |
| O que fazer (tela, com trava): Aguardar o recuo | info | 2083 | 0,003% | 0,018% | 0,024% | −0,008% | 0,071% | 52% | – | info |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | info | 926 | 0,018% | 0,048% | 0,054% | 0,147% | 0,517% | 51% | – | info |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | info | 1352 | 0,056% | 0,054% | 0,039% | 0,072% | 0,098% | 52% | – | info |
| O que fazer (tela, com trava): Bom ponto de entrada | ↑ | 2777 | −0,008% | −0,027% | −0,043% | −0,050% | −0,030% | 46% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar no recuo | ↑ | 898 | 0,003% | 0,008% | −0,010% | −0,013% | 0,149% | 47% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar: alta confirmada | ↑ | 4638 | −0,012% | 0,005% | −0,016% | 0,011% | 0,010% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Entrar ou recompor | ↑ | 1932 | −0,015% | −0,009% | 0,016% | 0,051% | 0,182% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Manter | info | 13106 | −0,003% | −0,009% | 0,014% | 0,010% | −0,090% | 49% | – | info |
| O que fazer (tela, com trava): Não comprar | info | 9530 | 0,005% | 0,016% | 0,003% | 0,000% | −0,073% | 49% | – | info |
| O que fazer (tela, com trava): Não comprar agora | info | 2321 | −0,023% | −0,024% | −0,031% | −0,043% | 0,032% | 48% | – | info |
| O que fazer (tela, com trava): Reduzir no repique | ↓ | 2559 | 0,025% | 0,042% | 0,070% | 0,062% | 0,147% | 55% | 1,000 | reprovado |
| O que fazer (tela, com trava): Reduzir posição | ↓ | 3904 | −0,012% | 0,021% | 0,042% | 0,050% | 0,211% | 51% | 1,000 | reprovado |
| O que fazer (tela, com trava): Subir o stop | ↓ | 2722 | −0,009% | −0,011% | −0,016% | −0,048% | −0,068% | 49% | 1,000 | reprovado |
| todoD: Aguardar | info | 1015 | 0,006% | 0,019% | 0,028% | 0,039% | 0,220% | 51% | – | info |
| todoD: Aguardar o recuo | info | 640 | 0,039% | 0,040% | 0,105% | 0,111% | 0,577% | 60% | – | info |
| todoD: Aguardar: esticado, espere recuo | info | 926 | 0,018% | 0,048% | 0,054% | 0,147% | 0,517% | 51% | – | info |
| todoD: Aguardar: faixa de baixa | info | 92 | −0,013% | 0,069% | 0,088% | 0,096% | −0,094% | 52% | – | info |
| todoD: Aguardar: preço caindo agora | info | 104 | 0,108% | 0,189% | 0,183% | 0,346% | 1,019% | 61% | – | info |
| todoD: Aguardar: tendência curta de baixa | info | 61 | −0,034% | −0,062% | −0,071% | −0,071% | −0,039% | 38% | – | info |
| todoD: Bom ponto de entrada | ↑ | 473 | −0,012% | −0,026% | 0,013% | −0,043% | 0,833% | 52% | 1,000 | reprovado |
| todoD: Comprar no recuo | ↑ | 200 | 0,025% | 0,149% | 0,171% | 0,142% | 0,462% | 52% | 1,000 | reprovado |
| todoD: Comprar: recuo na alta | ↑ | 1033 | −0,001% | 0,016% | 0,005% | 0,087% | 0,356% | 53% | 1,000 | reprovado |
| todoD: Entrar ou recompor | ↑ | 564 | 0,013% | 0,047% | 0,091% | 0,260% | 0,960% | 56% | 1,000 | reprovado |
| todoD: Manter | info | 2591 | 0,008% | 0,015% | 0,049% | 0,102% | 0,411% | 52% | – | info |
| todoD: Não comprar | info | 2431 | 0,016% | 0,021% | 0,007% | 0,050% | 0,451% | 51% | – | info |
| todoD: Não comprar agora | info | 615 | −0,015% | 0,007% | 0,000% | −0,021% | 0,479% | 49% | – | info |
| Trava do preço: compra que a trava virou Aguardar | ↑ | 2278 | 0,038% | 0,042% | 0,037% | 0,094% | 0,139% | 51% | 1,000 | reprovado |

## Por sessão (60 min, excesso e n)

| Indicação | Pré | Pregão | Pós |
|---|---|---|---|
| Composto: 25 a 50 | 0,007% (1196) | −0,009% (1631) | −0,103% (576) |
| Composto: −25 a 25 | 0,020% (4032) | −0,009% (4924) | 0,019% (2227) |
| Composto: −50 a −25 | 0,006% (1090) | 0,103% (1566) | −0,030% (565) |
| Composto: ≤ −50 | −0,032% (542) | 0,045% (870) | −0,011% (247) |
| Composto: ≥ 50 | 0,021% (810) | 0,015% (963) | −0,070% (249) |
| Correção: 30–50 | −0,044% (445) | −0,045% (1388) | −0,133% (563) |
| Correção: 50–70 | 0,182% (6) | −0,005% (58) | −0,315% (25) |
| Correção: < 30 | −0,010% (5606) | 0,012% (6871) | −0,012% (2880) |
| Entrada ✅: sim | −0,027% (1058) | −0,026% (1274) | −0,062% (489) |
| Exaustão: 30–50 | 0,030% (831) | 0,092% (1206) | 0,045% (306) |
| Exaustão: 50–70 | −0,071% (40) | 0,152% (69) | −0,551% (8) |
| Exaustão: < 30 | −0,014% (5519) | 0,012% (6946) | −0,008% (3021) |
| Divergência hot: sim | −0,041% (1424) | −0,055% (1673) | −0,044% (602) |
| Momento: 25 a 50 | 0,002% (2536) | −0,024% (3194) | −0,009% (1169) |
| Momento: −25 a 25 | 0,015% (4154) | −0,005% (5479) | −0,003% (2478) |
| Momento: −50 a −25 | −0,020% (2205) | 0,018% (2949) | −0,027% (1056) |
| Momento: ≤ −50 | −0,046% (1299) | 0,014% (1461) | −0,174% (442) |
| Momento: ≥ 50 | −0,017% (1617) | −0,050% (1760) | −0,238% (549) |
| Tendência: 25 a 50 | 0,021% (711) | −0,039% (900) | −0,015% (312) |
| Tendência: −25 a 25 | 0,021% (3270) | −0,006% (3872) | 0,012% (1753) |
| Tendência: −50 a −25 | 0,032% (644) | −0,005% (883) | −0,014% (261) |
| Tendência: ≤ −50 | 0,018% (1148) | 0,079% (1726) | −0,005% (637) |
| Tendência: ≥ 50 | 0,017% (1194) | 0,011% (1519) | −0,040% (515) |
| Estado: Atenção | 0,013% (976) | −0,021% (1246) | −0,035% (345) |
| Estado: Correção | 0,031% (983) | 0,034% (1433) | 0,001% (607) |
| Estado: Deterioração | −0,006% (1496) | −0,004% (1876) | 0,023% (510) |
| Estado: Normal | −0,000% (2855) | −0,014% (3620) | −0,017% (1436) |
| Estado: Normalização | −0,030% (2504) | −0,014% (3573) | 0,008% (1464) |
| Estado: Recuperação | −0,023% (459) | −0,028% (710) | 0,004% (399) |
| Estado: Retomada | −0,027% (1076) | −0,035% (1906) | −0,025% (492) |
| Estado: Possível reversão | −0,016% (540) | 0,013% (561) | −0,013% (152) |
| O que fazer sem a trava: Aguardar | −0,003% (1774) | −0,000% (2162) | −0,022% (597) |
| O que fazer sem a trava: Aguardar o recuo | 0,040% (517) | −0,004% (693) | 0,045% (287) |
| O que fazer sem a trava: Bom ponto de entrada | −0,052% (653) | −0,017% (801) | −0,077% (299) |
| O que fazer sem a trava: Comprar no recuo | −0,004% (212) | −0,028% (295) | 0,023% (155) |
| O que fazer sem a trava: Comprar: alta confirmada | 0,008% (1114) | −0,038% (1256) | 0,005% (509) |
| O que fazer sem a trava: Entrar ou recompor | 0,035% (397) | 0,013% (747) | −0,103% (196) |
| O que fazer sem a trava: Manter | 0,040% (2856) | 0,006% (3823) | −0,010% (1561) |
| O que fazer sem a trava: Não comprar | 0,021% (2220) | −0,014% (2893) | 0,022% (1245) |
| O que fazer sem a trava: Não comprar agora | −0,028% (726) | 0,001% (796) | −0,185% (219) |
| O que fazer sem a trava: Reduzir no repique | 0,073% (666) | 0,080% (955) | 0,034% (419) |
| O que fazer sem a trava: Reduzir posição | 0,050% (1086) | 0,047% (1557) | −0,029% (423) |
| O que fazer sem a trava: Subir o stop | −0,007% (871) | −0,027% (1098) | 0,043% (294) |
| O que fazer (tela, com trava): Aguardar | −0,003% (1774) | −0,000% (2162) | −0,022% (597) |
| O que fazer (tela, com trava): Aguardar o recuo | 0,040% (517) | −0,004% (693) | 0,045% (287) |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | 0,086% (186) | 0,092% (287) | −0,098% (124) |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | −0,029% (283) | 0,072% (579) | 0,009% (138) |
| O que fazer (tela, com trava): Bom ponto de entrada | −0,052% (599) | −0,029% (717) | −0,086% (279) |
| O que fazer (tela, com trava): Comprar no recuo | −0,011% (200) | −0,033% (288) | 0,029% (157) |
| O que fazer (tela, com trava): Comprar: alta confirmada | −0,005% (1152) | −0,027% (1326) | −0,022% (548) |
| O que fazer (tela, com trava): Entrar ou recompor | 0,044% (372) | 0,017% (705) | −0,038% (183) |
| O que fazer (tela, com trava): Manter | 0,040% (2856) | 0,006% (3823) | −0,010% (1561) |
| O que fazer (tela, com trava): Não comprar | 0,021% (2220) | −0,014% (2893) | 0,022% (1245) |
| O que fazer (tela, com trava): Não comprar agora | −0,028% (726) | 0,001% (796) | −0,185% (219) |
| O que fazer (tela, com trava): Reduzir no repique | 0,073% (666) | 0,080% (955) | 0,034% (419) |
| O que fazer (tela, com trava): Reduzir posição | 0,050% (1086) | 0,047% (1557) | −0,029% (423) |
| O que fazer (tela, com trava): Subir o stop | −0,007% (871) | −0,027% (1098) | 0,043% (294) |
| todoD: Aguardar | 0,084% (328) | 0,015% (333) | −0,096% (100) |
| todoD: Aguardar o recuo | 0,078% (124) | 0,088% (155) | 0,182% (78) |
| todoD: Aguardar: esticado, espere recuo | 0,086% (186) | 0,092% (287) | −0,098% (124) |
| todoD: Aguardar: faixa de baixa | 0,087% (20) | 0,086% (27) | 0,088% (14) |
| todoD: Aguardar: preço caindo agora | 0,029% (26) | 0,273% (37) | 0,221% (13) |
| todoD: Aguardar: tendência curta de baixa | −0,211% (6) | −0,029% (13) | −0,027% (7) |
| todoD: Bom ponto de entrada | −0,036% (97) | 0,054% (136) | −0,145% (60) |
| todoD: Comprar no recuo | 0,265% (42) | 0,121% (42) | 0,117% (35) |
| todoD: Comprar: recuo na alta | −0,015% (145) | 0,041% (209) | −0,015% (106) |
| todoD: Entrar ou recompor | 0,112% (78) | 0,141% (157) | −0,018% (77) |
| todoD: Manter | 0,046% (537) | 0,083% (716) | −0,004% (299) |
| todoD: Não comprar | 0,083% (561) | −0,038% (646) | −0,020% (254) |
| todoD: Não comprar agora | −0,090% (175) | 0,108% (208) | −0,108% (62) |
| Trava do preço: compra que a trava virou Aguardar | 0,008% (452) | 0,074% (836) | −0,057% (251) |

## Atraso

Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.

| Indicação | Sessão | n | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE | MAE | Tardio |
|---|---|---|---|---|---|---|---|---|
| Entrada ✅: sim | todas | 5314 | 86% | 10 | 50 | 3,20 | 4,14 | 43% |
| Entrada ✅: sim | pré | 1906 | 96% | 10 | 65 | 4,27 | 5,10 | 47% |
| Entrada ✅: sim | pregão | 2348 | 90% | 10 | 45 | 2,80 | 3,91 | 44% |
| Entrada ✅: sim | pós | 1060 | 57% | 15 | 25 | 2,12 | 2,86 | 32% |
| Divergência hot: sim | todas | 4189 | 86% | 10 | 45 | 2,76 | 3,09 | 31% |
| Divergência hot: sim | pré | 1570 | 95% | 15 | 60 | 3,24 | 3,57 | 34% |
| Divergência hot: sim | pregão | 1862 | 89% | 10 | 45 | 2,58 | 2,84 | 32% |
| Divergência hot: sim | pós | 757 | 61% | 15 | 30 | 2,21 | 2,66 | 26% |
| Estado: Correção | todas | 3960 | 87% | 10 | 50 | 3,58 | 3,26 | 26% |
| Estado: Correção | pré | 1204 | 97% | 10 | 70 | 4,68 | 4,37 | 30% |
| Estado: Correção | pregão | 1857 | 90% | 10 | 50 | 3,26 | 2,92 | 27% |
| Estado: Correção | pós | 899 | 68% | 10 | 30 | 2,71 | 2,43 | 20% |
| Estado: Deterioração | todas | 4307 | 90% | 10 | 55 | 3,55 | 3,26 | 20% |
| Estado: Deterioração | pré | 1652 | 97% | 10 | 75 | 4,46 | 4,16 | 22% |
| Estado: Deterioração | pregão | 2047 | 90% | 10 | 55 | 2,94 | 2,62 | 20% |
| Estado: Deterioração | pós | 608 | 73% | 10 | 30 | 3,13 | 2,92 | 16% |
| Estado: Normalização | todas | 10400 | 88% | 10 | 55 | 3,36 | 2,99 | 17% |
| Estado: Normalização | pré | 3268 | 97% | 15 | 70 | 3,77 | 3,54 | 20% |
| Estado: Normalização | pregão | 4949 | 90% | 10 | 55 | 3,10 | 2,63 | 17% |
| Estado: Normalização | pós | 2183 | 70% | 15 | 30 | 3,35 | 2,99 | 12% |
| Estado: Recuperação | todas | 1925 | 83% | 10 | 45 | 3,13 | 3,88 | 16% |
| Estado: Recuperação | pré | 532 | 94% | 10 | 60 | 4,61 | 5,54 | 17% |
| Estado: Recuperação | pregão | 850 | 90% | 10 | 50 | 2,72 | 3,26 | 18% |
| Estado: Recuperação | pós | 543 | 62% | 15 | 30 | 2,31 | 3,20 | 11% |
| Estado: Retomada | todas | 4571 | 89% | 10 | 50 | 3,25 | 3,65 | 23% |
| Estado: Retomada | pré | 1365 | 96% | 10 | 70 | 4,62 | 5,17 | 24% |
| Estado: Retomada | pregão | 2517 | 89% | 10 | 45 | 2,67 | 3,16 | 23% |
| Estado: Retomada | pós | 689 | 74% | 10 | 20 | 2,62 | 2,37 | 25% |
| Estado: Possível reversão | todas | 1340 | 92% | 10 | 50 | 2,86 | 2,76 | 31% |
| Estado: Possível reversão | pré | 557 | 97% | 20 | 65 | 3,09 | 2,91 | 35% |
| Estado: Possível reversão | pregão | 607 | 93% | 5 | 45 | 2,74 | 2,67 | 29% |
| Estado: Possível reversão | pós | 176 | 74% | 10 | 30 | 2,54 | 2,59 | 35% |
| O que fazer sem a trava: Bom ponto de entrada | todas | 3163 | 86% | 10 | 45 | 3,32 | 4,37 | 42% |
| O que fazer sem a trava: Bom ponto de entrada | pré | 1091 | 96% | 10 | 60 | 4,34 | 5,32 | 44% |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 1435 | 91% | 10 | 45 | 2,93 | 4,01 | 44% |
| O que fazer sem a trava: Bom ponto de entrada | pós | 637 | 59% | 15 | 25 | 2,40 | 3,53 | 33% |
| O que fazer sem a trava: Comprar no recuo | todas | 912 | 84% | 10 | 45 | 3,31 | 4,71 | 10% |
| O que fazer sem a trava: Comprar no recuo | pré | 270 | 96% | 10 | 65 | 4,77 | 5,50 | 10% |
| O que fazer sem a trava: Comprar no recuo | pregão | 394 | 90% | 10 | 45 | 3,05 | 4,19 | 13% |
| O que fazer sem a trava: Comprar no recuo | pós | 248 | 60% | 10 | 30 | 2,09 | 4,66 | 5% |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 4115 | 86% | 10 | 45 | 3,09 | 3,40 | 32% |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 1524 | 94% | 15 | 65 | 3,60 | 4,17 | 35% |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 1785 | 89% | 10 | 40 | 2,81 | 3,25 | 33% |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 806 | 62% | 15 | 35 | 2,76 | 2,24 | 26% |
| O que fazer sem a trava: Entrar ou recompor | todas | 1931 | 87% | 10 | 50 | 2,98 | 4,09 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pré | 546 | 96% | 15 | 70 | 4,76 | 5,30 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pregão | 1058 | 88% | 10 | 50 | 2,42 | 3,91 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pós | 327 | 71% | 10 | 20 | 1,82 | 2,56 | 47% |
| O que fazer sem a trava: Reduzir no repique | todas | 2559 | 89% | 10 | 50 | 3,27 | 3,12 | 10% |
| O que fazer sem a trava: Reduzir no repique | pré | 783 | 97% | 10 | 70 | 4,23 | 3,99 | 8% |
| O que fazer sem a trava: Reduzir no repique | pregão | 1204 | 90% | 10 | 50 | 3,03 | 2,91 | 11% |
| O que fazer sem a trava: Reduzir no repique | pós | 572 | 73% | 10 | 35 | 2,40 | 2,34 | 9% |
| O que fazer sem a trava: Reduzir posição | todas | 3904 | 90% | 10 | 55 | 3,21 | 3,16 | 45% |
| O que fazer sem a trava: Reduzir posição | pré | 1321 | 98% | 15 | 75 | 4,29 | 3,88 | 47% |
| O que fazer sem a trava: Reduzir posição | pregão | 2022 | 91% | 10 | 50 | 2,71 | 2,73 | 43% |
| O que fazer sem a trava: Reduzir posição | pós | 561 | 72% | 10 | 30 | 2,48 | 3,02 | 47% |
| O que fazer sem a trava: Subir o stop | todas | 2722 | 89% | 10 | 55 | 3,50 | 3,30 | 33% |
| O que fazer sem a trava: Subir o stop | pré | 1026 | 97% | 10 | 65 | 4,52 | 4,28 | 36% |
| O que fazer sem a trava: Subir o stop | pregão | 1298 | 90% | 10 | 50 | 2,86 | 2,59 | 34% |
| O que fazer sem a trava: Subir o stop | pós | 398 | 68% | 10 | 25 | 2,95 | 3,05 | 24% |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 2777 | 85% | 10 | 45 | 3,33 | 4,46 | 37% |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 973 | 95% | 10 | 60 | 4,23 | 5,41 | 41% |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 1226 | 90% | 10 | 40 | 2,97 | 4,17 | 39% |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 578 | 60% | 15 | 25 | 2,56 | 3,44 | 28% |
| O que fazer (tela, com trava): Comprar no recuo | todas | 898 | 84% | 10 | 45 | 3,32 | 4,77 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pré | 263 | 96% | 10 | 65 | 4,80 | 5,67 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 381 | 90% | 10 | 45 | 3,08 | 4,28 | 13% |
| O que fazer (tela, com trava): Comprar no recuo | pós | 254 | 61% | 10 | 30 | 2,09 | 4,58 | 4% |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 4638 | 86% | 10 | 45 | 3,01 | 3,25 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 1663 | 94% | 15 | 65 | 3,63 | 4,08 | 34% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 2064 | 89% | 10 | 45 | 2,67 | 3,02 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 911 | 62% | 15 | 35 | 2,63 | 2,22 | 25% |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 1932 | 87% | 10 | 50 | 3,18 | 3,97 | 41% |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 536 | 96% | 10 | 70 | 5,10 | 5,22 | 41% |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 1060 | 89% | 10 | 50 | 2,53 | 3,86 | 43% |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 336 | 68% | 10 | 25 | 2,08 | 2,27 | 36% |
| O que fazer (tela, com trava): Reduzir no repique | todas | 2559 | 89% | 10 | 50 | 3,27 | 3,12 | 10% |
| O que fazer (tela, com trava): Reduzir no repique | pré | 783 | 97% | 10 | 70 | 4,23 | 3,99 | 8% |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 1204 | 90% | 10 | 50 | 3,03 | 2,91 | 11% |
| O que fazer (tela, com trava): Reduzir no repique | pós | 572 | 73% | 10 | 35 | 2,40 | 2,34 | 9% |
| O que fazer (tela, com trava): Reduzir posição | todas | 3904 | 90% | 10 | 55 | 3,21 | 3,16 | 45% |
| O que fazer (tela, com trava): Reduzir posição | pré | 1321 | 98% | 15 | 75 | 4,29 | 3,88 | 47% |
| O que fazer (tela, com trava): Reduzir posição | pregão | 2022 | 91% | 10 | 50 | 2,71 | 2,73 | 43% |
| O que fazer (tela, com trava): Reduzir posição | pós | 561 | 72% | 10 | 30 | 2,48 | 3,02 | 47% |
| O que fazer (tela, com trava): Subir o stop | todas | 2722 | 89% | 10 | 55 | 3,50 | 3,30 | 33% |
| O que fazer (tela, com trava): Subir o stop | pré | 1026 | 97% | 10 | 65 | 4,52 | 4,28 | 36% |
| O que fazer (tela, com trava): Subir o stop | pregão | 1298 | 90% | 10 | 50 | 2,86 | 2,59 | 34% |
| O que fazer (tela, com trava): Subir o stop | pós | 398 | 68% | 10 | 25 | 2,95 | 3,05 | 24% |
| todoD: Bom ponto de entrada | todas | 473 | 91% | 10 | 55 | 2,67 | 3,92 | 31% |
| todoD: Bom ponto de entrada | pré | 149 | 100% | 15 | 70 | 3,66 | 6,23 | 38% |
| todoD: Bom ponto de entrada | pregão | 208 | 95% | 10 | 65 | 2,63 | 3,05 | 31% |
| todoD: Bom ponto de entrada | pós | 116 | 72% | 15 | 35 | 1,42 | 2,47 | 20% |
| todoD: Comprar no recuo | todas | 200 | 85% | 10 | 50 | 3,45 | 3,84 | 8% |
| todoD: Comprar no recuo | pré | 62 | 100% | 10 | 80 | 6,48 | 5,72 | 3% |
| todoD: Comprar no recuo | pregão | 62 | 97% | 15 | 55 | 2,49 | 3,15 | 15% |
| todoD: Comprar no recuo | pós | 76 | 62% | 10 | 35 | 1,62 | 2,80 | 5% |
| todoD: Comprar: recuo na alta | todas | 1033 | 86% | 10 | 50 | 3,13 | 3,36 | 6% |
| todoD: Comprar: recuo na alta | pré | 310 | 97% | 15 | 70 | 5,10 | 5,25 | 6% |
| todoD: Comprar: recuo na alta | pregão | 425 | 95% | 10 | 65 | 2,79 | 2,97 | 7% |
| todoD: Comprar: recuo na alta | pós | 298 | 62% | 10 | 25 | 1,52 | 1,88 | 6% |
| todoD: Entrar ou recompor | todas | 564 | 88% | 10 | 55 | 3,40 | 3,57 | 34% |
| todoD: Entrar ou recompor | pré | 132 | 99% | 10 | 80 | 5,78 | 6,05 | 27% |
| todoD: Entrar ou recompor | pregão | 280 | 95% | 10 | 60 | 3,06 | 3,05 | 41% |
| todoD: Entrar ou recompor | pós | 152 | 67% | 10 | 25 | 1,86 | 2,31 | 26% |
| Trava do preço: compra que a trava virou Aguardar | todas | 2278 | 89% | 10 | 50 | 2,71 | 2,96 | 37% |
| Trava do preço: compra que a trava virou Aguardar | pré | 635 | 95% | 10 | 65 | 4,13 | 4,34 | 41% |
| Trava do preço: compra que a trava virou Aguardar | pregão | 1232 | 92% | 10 | 50 | 2,24 | 2,52 | 34% |
| Trava do preço: compra que a trava virou Aguardar | pós | 411 | 71% | 10 | 25 | 1,92 | 2,11 | 43% |

## Incoerência: comprar com preço caindo

Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar "alta confirmada" com o preço caindo no pós). Excesso em 30 e 60 min.

| Indicação | Sessão | % incoerentes | Incoerentes 30 min | Coerentes 30 min | Incoerentes 60 min | Coerentes 60 min |
|---|---|---|---|---|---|---|
| O que fazer sem a trava: Bom ponto de entrada | todas | 4% | 0,068% (104, acerto 55%) | −0,024% (1916, acerto 44%) | 0,034% (75, acerto 60%) | −0,050% (1540, acerto 46%) |
| O que fazer sem a trava: Bom ponto de entrada | pré | 3% | −0,018% (25, acerto 52%) | −0,036% (644, acerto 45%) | 0,026% (17, acerto 71%) | −0,076% (541, acerto 44%) |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 5% | 0,112% (59, acerto 58%) | 0,003% (915, acerto 47%) | 0,014% (51, acerto 57%) | −0,019% (750, acerto 50%) |
| O que fazer sem a trava: Bom ponto de entrada | pós | 5% | 0,035% (23, acerto 48%) | −0,064% (384, acerto 37%) | 0,001% (15, acerto 47%) | −0,082% (282, acerto 39%) |
| O que fazer sem a trava: Comprar no recuo | todas | 10% | −0,053% (70, acerto 59%) | 0,018% (657, acerto 50%) | −0,120% (64, acerto 45%) | 0,007% (578, acerto 48%) |
| O que fazer sem a trava: Comprar no recuo | pré | 14% | −0,058% (31, acerto 58%) | 0,092% (181, acerto 52%) | −0,239% (31, acerto 39%) | 0,053% (162, acerto 46%) |
| O que fazer sem a trava: Comprar no recuo | pregão | 9% | −0,088% (32, acerto 53%) | −0,020% (293, acerto 48%) | −0,022% (30, acerto 47%) | −0,029% (265, acerto 49%) |
| O que fazer sem a trava: Comprar no recuo | pós | 6% | 0,113% (8, acerto 88%) | 0,005% (183, acerto 50%) | 0,058% (4, acerto 75%) | 0,022% (151, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 9% | 0,079% (302, acerto 54%) | −0,008% (2811, acerto 48%) | 0,076% (234, acerto 49%) | −0,031% (2338, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 10% | 0,083% (108, acerto 48%) | 0,017% (934, acerto 48%) | −0,054% (93, acerto 42%) | 0,016% (771, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 10% | 0,084% (157, acerto 55%) | −0,021% (1311, acerto 49%) | 0,157% (121, acerto 50%) | −0,059% (1135, acerto 48%) |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 6% | 0,073% (39, acerto 67%) | −0,023% (586, acerto 44%) | 0,135% (31, acerto 65%) | −0,004% (477, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | todas | 6% | −0,057% (78, acerto 51%) | −0,012% (1468, acerto 47%) | 0,002% (65, acerto 54%) | 0,001% (1215, acerto 47%) |
| O que fazer sem a trava: Entrar ou recompor | pré | 5% | −0,053% (20, acerto 50%) | 0,024% (409, acerto 48%) | 0,040% (18, acerto 56%) | 0,040% (352, acerto 43%) |
| O que fazer sem a trava: Entrar ou recompor | pregão | 6% | −0,014% (54, acerto 46%) | −0,012% (837, acerto 49%) | 0,037% (48, acerto 46%) | 0,011% (699, acerto 51%) |
| O que fazer sem a trava: Entrar ou recompor | pós | 6% | −0,429% (9, acerto 67%) | −0,073% (236, acerto 41%) | −0,631% (7, acerto 71%) | −0,084% (189, acerto 41%) |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 5% | 0,019% (100, acerto 54%) | −0,031% (1728, acerto 44%) | 0,006% (77, acerto 55%) | −0,053% (1397, acerto 46%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 4% | −0,018% (25, acerto 52%) | −0,043% (588, acerto 45%) | 0,014% (20, acerto 60%) | −0,078% (499, acerto 44%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 5% | 0,027% (53, acerto 57%) | −0,009% (812, acerto 45%) | −0,027% (45, acerto 53%) | −0,029% (672, acerto 48%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 6% | 0,034% (24, acerto 46%) | −0,059% (352, acerto 38%) | −0,029% (18, acerto 44%) | −0,090% (259, acerto 42%) |
| O que fazer (tela, com trava): Comprar no recuo | todas | 9% | −0,010% (63, acerto 59%) | 0,011% (651, acerto 49%) | −0,086% (54, acerto 44%) | 0,001% (571, acerto 48%) |
| O que fazer (tela, com trava): Comprar no recuo | pré | 12% | 0,001% (27, acerto 59%) | 0,068% (177, acerto 51%) | −0,182% (26, acerto 35%) | 0,030% (158, acerto 46%) |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 8% | −0,058% (26, acerto 54%) | −0,025% (293, acerto 47%) | −0,011% (24, acerto 50%) | −0,035% (264, acerto 48%) |
| O que fazer (tela, com trava): Comprar no recuo | pós | 7% | 0,077% (11, acerto 73%) | 0,014% (182, acerto 51%) | 0,033% (5, acerto 60%) | 0,029% (152, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 12% | 0,060% (401, acerto 54%) | −0,003% (2985, acerto 48%) | 0,068% (284, acerto 48%) | −0,027% (2428, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 12% | 0,024% (130, acerto 48%) | 0,022% (991, acerto 48%) | −0,102% (102, acerto 40%) | 0,005% (800, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 14% | 0,082% (216, acerto 56%) | −0,004% (1397, acerto 49%) | 0,134% (150, acerto 47%) | −0,048% (1176, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 8% | 0,067% (57, acerto 61%) | −0,040% (623, acerto 43%) | 0,024% (48, acerto 60%) | −0,026% (499, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 6% | 0,043% (70, acerto 53%) | −0,013% (1409, acerto 48%) | 0,076% (57, acerto 60%) | 0,012% (1151, acerto 48%) |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 6% | 0,036% (18, acerto 50%) | 0,000% (397, acerto 48%) | 0,099% (14, acerto 64%) | 0,040% (340, acerto 44%) |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 6% | 0,056% (45, acerto 51%) | −0,016% (807, acerto 49%) | 0,052% (40, acerto 50%) | 0,015% (665, acerto 51%) |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 8% | 0,064% (13, acerto 62%) | −0,030% (219, acerto 43%) | 0,153% (9, acerto 78%) | −0,048% (174, acerto 41%) |
| O que fazer sem a trava: Reduzir no repique | todas | 65% | 0,053% (1454, acerto 56%) | 0,032% (755, acerto 51%) | 0,069% (1300, acerto 55%) | 0,076% (592, acerto 55%) |
| O que fazer sem a trava: Reduzir no repique | pré | 73% | 0,040% (459, acerto 56%) | −0,030% (160, acerto 48%) | 0,096% (417, acerto 55%) | 0,024% (136, acerto 56%) |
| O que fazer sem a trava: Reduzir no repique | pregão | 64% | 0,086% (715, acerto 57%) | 0,075% (392, acerto 53%) | 0,060% (645, acerto 53%) | 0,120% (310, acerto 57%) |
| O que fazer sem a trava: Reduzir no repique | pós | 56% | −0,007% (286, acerto 53%) | −0,004% (206, acerto 48%) | 0,053% (257, acerto 58%) | 0,006% (161, acerto 50%) |
| O que fazer sem a trava: Reduzir posição | todas | 9% | 0,009% (286, acerto 52%) | 0,023% (3084, acerto 52%) | 0,053% (254, acerto 52%) | 0,051% (2573, acerto 52%) |
| O que fazer sem a trava: Reduzir posição | pré | 8% | 0,128% (75, acerto 60%) | 0,019% (984, acerto 53%) | 0,186% (71, acerto 61%) | 0,072% (848, acerto 54%) |
| O que fazer sem a trava: Reduzir posição | pregão | 11% | −0,111% (180, acerto 49%) | 0,032% (1655, acerto 53%) | 0,050% (172, acerto 50%) | 0,046% (1385, acerto 52%) |
| O que fazer sem a trava: Reduzir posição | pós | 6% | 0,324% (33, acerto 48%) | 0,004% (461, acerto 48%) | −0,185% (30, acerto 40%) | −0,017% (393, acerto 45%) |
| O que fazer sem a trava: Subir o stop | todas | 15% | 0,113% (372, acerto 56%) | −0,035% (2032, acerto 46%) | 0,124% (354, acerto 57%) | −0,044% (1850, acerto 47%) |
| O que fazer sem a trava: Subir o stop | pré | 16% | 0,044% (147, acerto 51%) | −0,027% (751, acerto 52%) | 0,040% (143, acerto 57%) | −0,018% (697, acerto 52%) |
| O que fazer sem a trava: Subir o stop | pregão | 15% | 0,114% (190, acerto 54%) | −0,036% (993, acerto 43%) | 0,103% (182, acerto 51%) | −0,053% (916, acerto 46%) |
| O que fazer sem a trava: Subir o stop | pós | 12% | 0,541% (39, acerto 90%) | −0,042% (298, acerto 40%) | 0,672% (34, acerto 88%) | −0,039% (260, acerto 42%) |
| O que fazer (tela, com trava): Reduzir no repique | todas | 65% | 0,053% (1454, acerto 56%) | 0,032% (755, acerto 51%) | 0,069% (1300, acerto 55%) | 0,076% (592, acerto 55%) |
| O que fazer (tela, com trava): Reduzir no repique | pré | 73% | 0,040% (459, acerto 56%) | −0,030% (160, acerto 48%) | 0,096% (417, acerto 55%) | 0,024% (136, acerto 56%) |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 64% | 0,086% (715, acerto 57%) | 0,075% (392, acerto 53%) | 0,060% (645, acerto 53%) | 0,120% (310, acerto 57%) |
| O que fazer (tela, com trava): Reduzir no repique | pós | 56% | −0,007% (286, acerto 53%) | −0,004% (206, acerto 48%) | 0,053% (257, acerto 58%) | 0,006% (161, acerto 50%) |
| O que fazer (tela, com trava): Reduzir posição | todas | 9% | 0,009% (286, acerto 52%) | 0,023% (3084, acerto 52%) | 0,053% (254, acerto 52%) | 0,051% (2573, acerto 52%) |
| O que fazer (tela, com trava): Reduzir posição | pré | 8% | 0,128% (75, acerto 60%) | 0,019% (984, acerto 53%) | 0,186% (71, acerto 61%) | 0,072% (848, acerto 54%) |
| O que fazer (tela, com trava): Reduzir posição | pregão | 11% | −0,111% (180, acerto 49%) | 0,032% (1655, acerto 53%) | 0,050% (172, acerto 50%) | 0,046% (1385, acerto 52%) |
| O que fazer (tela, com trava): Reduzir posição | pós | 6% | 0,324% (33, acerto 48%) | 0,004% (461, acerto 48%) | −0,185% (30, acerto 40%) | −0,017% (393, acerto 45%) |
| O que fazer (tela, com trava): Subir o stop | todas | 15% | 0,113% (372, acerto 56%) | −0,035% (2032, acerto 46%) | 0,124% (354, acerto 57%) | −0,044% (1850, acerto 47%) |
| O que fazer (tela, com trava): Subir o stop | pré | 16% | 0,044% (147, acerto 51%) | −0,027% (751, acerto 52%) | 0,040% (143, acerto 57%) | −0,018% (697, acerto 52%) |
| O que fazer (tela, com trava): Subir o stop | pregão | 15% | 0,114% (190, acerto 54%) | −0,036% (993, acerto 43%) | 0,103% (182, acerto 51%) | −0,053% (916, acerto 46%) |
| O que fazer (tela, com trava): Subir o stop | pós | 12% | 0,541% (39, acerto 90%) | −0,042% (298, acerto 40%) | 0,672% (34, acerto 88%) | −0,039% (260, acerto 42%) |
| Entrada ✅: sim | todas | 4% | −0,023% (154, acerto 51%) | −0,015% (3169, acerto 45%) | −0,037% (112, acerto 56%) | −0,034% (2474, acerto 47%) |
| Entrada ✅: sim | pré | 3% | −0,023% (38, acerto 47%) | −0,013% (1099, acerto 48%) | 0,045% (29, acerto 66%) | −0,043% (875, acerto 47%) |
| Entrada ✅: sim | pregão | 4% | −0,053% (87, acerto 53%) | −0,002% (1475, acerto 46%) | −0,111% (71, acerto 52%) | −0,021% (1203, acerto 49%) |
| Entrada ✅: sim | pós | 4% | 0,061% (31, acerto 48%) | −0,054% (644, acerto 36%) | 0,033% (21, acerto 48%) | −0,066% (466, acerto 40%) |
| Divergência hot: sim | todas | 15% | 0,070% (521, acerto 50%) | −0,024% (2989, acerto 48%) | −0,001% (466, acerto 47%) | −0,061% (2723, acerto 48%) |
| Divergência hot: sim | pré | 13% | 0,102% (145, acerto 53%) | 0,013% (944, acerto 47%) | −0,008% (130, acerto 44%) | −0,064% (860, acerto 47%) |
| Divergência hot: sim | pregão | 18% | 0,082% (314, acerto 49%) | −0,040% (1458, acerto 49%) | 0,036% (300, acerto 49%) | −0,075% (1373, acerto 49%) |
| Divergência hot: sim | pós | 10% | −0,052% (67, acerto 46%) | −0,047% (605, acerto 45%) | −0,078% (59, acerto 46%) | −0,040% (540, acerto 46%) |

## O que NÃO foi testado

- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.
- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.
- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).
- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.
- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.
- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).
