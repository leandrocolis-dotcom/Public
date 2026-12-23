# Estudo silencioso do IFR inteligente (modo sombra)

Gerado em 2026-12-23 por `scripts/rsi-silent-study.mjs` (resumo em `data/rsi-silent-study.json`, registros em `data/rsi-silent-journal.json`). Não muda tela, aviso nem regra.

## Conclusão

- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho.
- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): 1620 compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min 0,050% e em 60 min 0,051% (negativo = a trava evitou perda).
- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes 539 com excesso médio 0,043% × coerentes 6518 com −0,012%.
- **Instabilidade**: o "O que fazer" troca 41,7 vezes por ativo por pregão (pré 14,3, pregão 19,6, pós 7,8); cada indicação dura em mediana 15 min e 44% duram 10 min ou menos.
- **Atraso — Entrada ✅: sim**: 43% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,23 ATR e a maior queda 4,20 ATR.
- **Atraso — O que fazer sem a trava: Bom ponto de entrada**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,39 ATR e a maior queda 4,51 ATR.
- **Atraso — O que fazer sem a trava: Comprar: alta confirmada**: 32% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,09 ATR e a maior queda 3,40 ATR.
- Custo de ida e volta usado: 0,193% (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).

## Dados e regras

- Fonte: Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=10d nesta rodada). Período 2026-09-23 a 2026-12-22 (63 pregões completos, com pré e pós); validação de 2026-11-20 em diante.
- Ativos (20): AAPL, AMD, AMZN, ARKK, GLD, IWM, META, MSFT, NVDA, QQQ, SMH, SOXL, SPY, SQQQ, TLT, TQQQ, TSLA, XLE, XLF, XLK. Registros (barras em que algo mudou na tela): 64648. Testes (Bonferroni): 890.
- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.

## Por variável (todas as sessões)

Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).

| Indicação | Dir. | n | 15 min | 30 min | 60 min | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito |
|---|---|---|---|---|---|---|---|---|---|---|
| Composto: 25 a 50 | ↑ | 9240 | −0,009% | −0,012% | −0,019% | −0,017% | −0,184% | 48% | 1,000 | reprovado |
| Composto: −25 a 25 | info | 41026 | 0,003% | 0,007% | 0,007% | 0,004% | −0,062% | 49% | – | info |
| Composto: −50 a −25 | ↓ | 6489 | 0,018% | 0,038% | 0,046% | 0,082% | 0,164% | 53% | 1,000 | reprovado |
| Composto: ≤ −50 | ↓ | 3150 | −0,013% | 0,010% | 0,003% | 0,069% | 0,089% | 51% | 1,000 | reprovado |
| Composto: ≥ 50 | ↑ | 4743 | 0,003% | 0,021% | 0,011% | 0,030% | 0,070% | 48% | 1,000 | reprovado |
| Correção: 30–50 | contra/a favor do lado | 4303 | −0,034% | −0,062% | −0,070% | −0,058% | −0,017% | 47% | 1,000 | reprovado |
| Correção: 50–70 | contra/a favor do lado | 112 | −0,061% | −0,023% | −0,073% | −0,105% | 0,121% | 49% | 1,000 | reprovado |
| Correção: < 30 | contra/a favor do lado | 60233 | 0,001% | −0,004% | −0,002% | 0,005% | 0,094% | 51% | 1,000 | reprovado |
| Entrada ✅: sim | ↑ | 4990 | −0,010% | −0,015% | −0,030% | −0,038% | −0,055% | 47% | 1,000 | reprovado |
| Exaustão: 30–50 | contra/a favor do lado | 3976 | 0,023% | 0,044% | 0,059% | 0,063% | 0,144% | 52% | 1,000 | reprovado |
| Exaustão: 50–70 | contra/a favor do lado | 124 | 0,025% | −0,029% | 0,026% | 0,004% | −0,146% | 46% | 1,000 | reprovado |
| Exaustão: < 30 | contra/a favor do lado | 60547 | 0,001% | −0,002% | 0,004% | 0,008% | 0,098% | 51% | 1,000 | reprovado |
| Divergência hot: sim | ↑ | 4058 | −0,001% | −0,005% | −0,046% | −0,028% | −0,134% | 48% | 1,000 | reprovado |
| Momento: 25 a 50 | ↑ | 12822 | −0,011% | −0,011% | −0,009% | −0,007% | −0,081% | 46% | 1,000 | reprovado |
| Momento: −25 a 25 | info | 31705 | 0,001% | 0,001% | 0,007% | 0,018% | −0,112% | 49% | – | info |
| Momento: −50 a −25 | ↓ | 9871 | −0,013% | −0,012% | −0,000% | 0,016% | 0,090% | 50% | 1,000 | reprovado |
| Momento: ≤ −50 | ↓ | 4309 | −0,032% | −0,036% | −0,036% | −0,013% | 0,111% | 49% | 1,000 | reprovado |
| Momento: ≥ 50 | ↑ | 5941 | −0,031% | −0,027% | −0,072% | −0,054% | −0,014% | 45% | 1,000 | reprovado |
| Tendência: 25 a 50 | ↑ | 5428 | 0,006% | −0,010% | −0,012% | −0,001% | −0,056% | 48% | 1,000 | reprovado |
| Tendência: −25 a 25 | info | 33713 | −0,000% | 0,007% | 0,004% | −0,002% | −0,034% | 48% | – | info |
| Tendência: −50 a −25 | ↓ | 3377 | 0,009% | −0,002% | 0,002% | −0,001% | 0,125% | 52% | 1,000 | reprovado |
| Tendência: ≤ −50 | ↓ | 9588 | 0,013% | 0,034% | 0,047% | 0,073% | 0,158% | 53% | 1,000 | reprovado |
| Tendência: ≥ 50 | ↑ | 12542 | 0,000% | 0,003% | 0,012% | 0,014% | 0,007% | 48% | 1,000 | reprovado |
| Estado: Atenção | info | 3026 | −0,004% | 0,001% | −0,011% | 0,000% | −0,027% | 48% | – | info |
| Estado: Correção | contra/a favor do lado | 3807 | 0,013% | 0,012% | 0,028% | 0,040% | 0,100% | 51% | 1,000 | reprovado |
| Estado: Deterioração | contra/a favor do lado | 4171 | 0,004% | −0,009% | −0,007% | 0,028% | 0,142% | 51% | 1,000 | reprovado |
| Estado: Normal | info | 10507 | 0,003% | 0,002% | −0,007% | −0,010% | −0,096% | 48% | – | info |
| Estado: Normalização | contra/a favor do lado | 10100 | 0,011% | 0,004% | −0,015% | −0,013% | 0,099% | 50% | 1,000 | reprovado |
| Estado: Recuperação | contra/a favor do lado | 1863 | −0,021% | −0,018% | −0,015% | −0,007% | 0,002% | 47% | 1,000 | reprovado |
| Estado: Retomada | contra/a favor do lado | 4405 | −0,001% | −0,020% | −0,034% | −0,063% | −0,123% | 47% | 1,000 | reprovado |
| Estado: Possível reversão | contra/a favor do lado | 1292 | −0,003% | −0,004% | −0,007% | −0,022% | −0,008% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Aguardar | info | 5729 | −0,003% | 0,006% | 0,001% | −0,020% | −0,160% | 47% | – | info |
| O que fazer sem a trava: Aguardar o recuo | info | 1932 | −0,002% | 0,012% | 0,016% | −0,013% | 0,055% | 51% | – | info |
| O que fazer sem a trava: Bom ponto de entrada | ↑ | 2839 | −0,009% | −0,021% | −0,042% | −0,030% | −0,046% | 46% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar no recuo | ↑ | 858 | 0,006% | 0,008% | −0,009% | 0,011% | 0,179% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar: alta confirmada | ↑ | 4115 | −0,009% | 0,003% | −0,016% | 0,007% | 0,031% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Entrar ou recompor | ↑ | 1771 | −0,021% | −0,013% | 0,005% | 0,016% | 0,083% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Manter | info | 12624 | −0,003% | −0,010% | 0,014% | 0,010% | −0,109% | 48% | – | info |
| O que fazer sem a trava: Não comprar | info | 9312 | 0,005% | 0,017% | 0,004% | 0,004% | −0,091% | 49% | – | info |
| O que fazer sem a trava: Não comprar agora | info | 2192 | −0,024% | −0,025% | −0,036% | −0,049% | 0,033% | 47% | – | info |
| O que fazer sem a trava: Reduzir no repique | ↓ | 2482 | 0,024% | 0,039% | 0,068% | 0,064% | 0,165% | 55% | 1,000 | reprovado |
| O que fazer sem a trava: Reduzir posição | ↓ | 3798 | −0,013% | 0,019% | 0,040% | 0,048% | 0,236% | 52% | 1,000 | reprovado |
| O que fazer sem a trava: Subir o stop | ↓ | 2627 | −0,009% | −0,012% | −0,018% | −0,052% | −0,071% | 49% | 1,000 | reprovado |
| O que fazer (tela, com trava): Aguardar | info | 5729 | −0,003% | 0,006% | 0,001% | −0,020% | −0,160% | 47% | – | info |
| O que fazer (tela, com trava): Aguardar o recuo | info | 1932 | −0,002% | 0,012% | 0,016% | −0,013% | 0,055% | 51% | – | info |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | info | 686 | 0,026% | 0,068% | 0,094% | 0,161% | 0,523% | 54% | – | info |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | info | 1335 | 0,055% | 0,054% | 0,041% | 0,079% | 0,109% | 52% | – | info |
| O que fazer (tela, com trava): Bom ponto de entrada | ↑ | 2558 | −0,011% | −0,032% | −0,049% | −0,060% | −0,044% | 45% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar no recuo | ↑ | 844 | 0,010% | 0,007% | −0,010% | −0,012% | 0,154% | 47% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar: alta confirmada | ↑ | 4638 | −0,011% | 0,006% | −0,013% | 0,018% | 0,032% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Entrar ou recompor | ↑ | 1785 | −0,018% | −0,012% | 0,018% | 0,051% | 0,195% | 47% | 1,000 | reprovado |
| O que fazer (tela, com trava): Manter | info | 12624 | −0,003% | −0,010% | 0,014% | 0,010% | −0,109% | 48% | – | info |
| O que fazer (tela, com trava): Não comprar | info | 9312 | 0,005% | 0,017% | 0,004% | 0,004% | −0,091% | 49% | – | info |
| O que fazer (tela, com trava): Não comprar agora | info | 2192 | −0,024% | −0,025% | −0,036% | −0,049% | 0,033% | 47% | – | info |
| O que fazer (tela, com trava): Reduzir no repique | ↓ | 2482 | 0,024% | 0,039% | 0,068% | 0,064% | 0,165% | 55% | 1,000 | reprovado |
| O que fazer (tela, com trava): Reduzir posição | ↓ | 3798 | −0,013% | 0,019% | 0,040% | 0,048% | 0,236% | 52% | 1,000 | reprovado |
| O que fazer (tela, com trava): Subir o stop | ↓ | 2627 | −0,009% | −0,012% | −0,018% | −0,052% | −0,071% | 49% | 1,000 | reprovado |
| todoD: Aguardar | info | 849 | −0,001% | 0,015% | 0,019% | 0,014% | 0,017% | 49% | – | info |
| todoD: Aguardar o recuo | info | 468 | 0,016% | 0,007% | 0,081% | 0,097% | 0,559% | 59% | – | info |
| todoD: Aguardar: esticado, espere recuo | info | 686 | 0,026% | 0,068% | 0,094% | 0,161% | 0,523% | 54% | – | info |
| todoD: Aguardar: faixa de baixa | info | 72 | −0,028% | 0,078% | 0,086% | 0,035% | −0,275% | 52% | – | info |
| todoD: Aguardar: preço caindo agora | info | 87 | 0,088% | 0,179% | 0,186% | 0,377% | 1,061% | 61% | – | info |
| todoD: Aguardar: tendência curta de baixa | info | 45 | −0,029% | −0,067% | −0,051% | −0,067% | −0,040% | 48% | – | info |
| todoD: Bom ponto de entrada | ↑ | 294 | −0,033% | −0,064% | −0,007% | −0,118% | 0,943% | 52% | 1,000 | reprovado |
| todoD: Comprar no recuo | ↑ | 147 | 0,078% | 0,202% | 0,228% | 0,191% | 0,594% | 56% | 1,000 | reprovado |
| todoD: Comprar: recuo na alta | ↑ | 798 | −0,000% | 0,021% | 0,011% | 0,085% | 0,390% | 54% | 1,000 | reprovado |
| todoD: Entrar ou recompor | ↑ | 418 | 0,008% | 0,041% | 0,104% | 0,290% | 1,134% | 55% | 1,000 | reprovado |
| todoD: Manter | info | 2086 | 0,008% | 0,005% | 0,039% | 0,083% | 0,261% | 51% | – | info |
| todoD: Não comprar | info | 2031 | 0,016% | 0,018% | 0,005% | 0,049% | 0,303% | 50% | – | info |
| todoD: Não comprar agora | info | 487 | −0,019% | 0,006% | −0,024% | −0,067% | 0,509% | 47% | – | info |
| Trava do preço: compra que a trava virou Aguardar | ↑ | 2021 | 0,042% | 0,050% | 0,051% | 0,101% | 0,139% | 52% | 1,000 | reprovado |

## Por sessão (60 min, excesso e n)

| Indicação | Pré | Pregão | Pós |
|---|---|---|---|
| Composto: 25 a 50 | 0,013% (1153) | −0,016% (1530) | −0,110% (525) |
| Composto: −25 a 25 | 0,021% (3907) | −0,013% (4790) | 0,019% (2167) |
| Composto: −50 a −25 | 0,004% (1062) | 0,100% (1536) | −0,019% (558) |
| Composto: ≤ −50 | −0,034% (538) | 0,039% (861) | −0,016% (243) |
| Composto: ≥ 50 | 0,028% (768) | 0,010% (883) | −0,079% (216) |
| Correção: 30–50 | −0,036% (434) | −0,049% (1337) | −0,162% (522) |
| Correção: 50–70 | 0,185% (6) | 0,005% (57) | −0,312% (25) |
| Correção: < 30 | −0,011% (5428) | 0,015% (6653) | −0,015% (2783) |
| Entrada ✅: sim | −0,020% (1018) | −0,032% (1187) | −0,061% (461) |
| Exaustão: 30–50 | 0,032% (819) | 0,092% (1181) | 0,073% (288) |
| Exaustão: 50–70 | −0,083% (38) | 0,155% (68) | −0,549% (8) |
| Exaustão: < 30 | −0,015% (5340) | 0,015% (6720) | −0,011% (2914) |
| Divergência hot: sim | −0,038% (1394) | −0,056% (1622) | −0,044% (573) |
| Momento: 25 a 50 | 0,006% (2460) | −0,030% (3056) | −0,003% (1114) |
| Momento: −25 a 25 | 0,018% (4019) | −0,007% (5286) | −0,001% (2390) |
| Momento: −50 a −25 | −0,021% (2139) | 0,021% (2880) | −0,031% (1028) |
| Momento: ≤ −50 | −0,049% (1261) | 0,013% (1426) | −0,149% (430) |
| Momento: ≥ 50 | −0,013% (1573) | −0,050% (1670) | −0,257% (509) |
| Tendência: 25 a 50 | 0,025% (682) | −0,042% (862) | −0,013% (298) |
| Tendência: −25 a 25 | 0,022% (3173) | −0,009% (3774) | 0,014% (1707) |
| Tendência: −50 a −25 | 0,026% (622) | −0,010% (863) | −0,017% (261) |
| Tendência: ≤ −50 | 0,019% (1124) | 0,075% (1702) | −0,010% (631) |
| Tendência: ≥ 50 | 0,022% (1138) | 0,003% (1413) | −0,042% (462) |
| Estado: Atenção | 0,012% (958) | −0,024% (1223) | −0,025% (329) |
| Estado: Correção | 0,030% (949) | 0,037% (1380) | 0,008% (586) |
| Estado: Deterioração | −0,009% (1458) | −0,003% (1816) | 0,022% (489) |
| Estado: Normal | 0,002% (2771) | −0,016% (3510) | −0,014% (1396) |
| Estado: Normalização | −0,033% (2432) | −0,011% (3459) | 0,006% (1421) |
| Estado: Recuperação | −0,017% (445) | −0,027% (686) | 0,007% (391) |
| Estado: Retomada | −0,024% (1040) | −0,035% (1840) | −0,016% (469) |
| Estado: Possível reversão | −0,020% (515) | 0,008% (544) | −0,016% (151) |
| O que fazer sem a trava: Aguardar | −0,003% (1716) | 0,000% (2115) | −0,015% (587) |
| O que fazer sem a trava: Aguardar o recuo | 0,032% (489) | −0,013% (651) | 0,031% (268) |
| O que fazer sem a trava: Bom ponto de entrada | −0,044% (613) | −0,028% (714) | −0,079% (271) |
| O que fazer sem a trava: Comprar no recuo | 0,003% (203) | −0,035% (282) | 0,024% (146) |
| O que fazer sem a trava: Comprar: alta confirmada | 0,011% (1114) | −0,035% (1256) | 0,008% (509) |
| O que fazer sem a trava: Entrar ou recompor | 0,053% (379) | 0,009% (694) | −0,100% (174) |
| O que fazer sem a trava: Manter | 0,043% (2764) | 0,003% (3693) | −0,009% (1509) |
| O que fazer sem a trava: Não comprar | 0,024% (2154) | −0,011% (2839) | 0,018% (1228) |
| O que fazer sem a trava: Não comprar agora | −0,022% (710) | −0,012% (756) | −0,215% (195) |
| O que fazer sem a trava: Reduzir no repique | 0,074% (641) | 0,078% (928) | 0,032% (413) |
| O que fazer sem a trava: Reduzir posição | 0,051% (1042) | 0,043% (1523) | −0,033% (419) |
| O que fazer sem a trava: Subir o stop | −0,012% (857) | −0,025% (1053) | 0,046% (274) |
| O que fazer (tela, com trava): Aguardar | −0,003% (1716) | 0,000% (2115) | −0,015% (587) |
| O que fazer (tela, com trava): Aguardar o recuo | 0,032% (489) | −0,013% (651) | 0,031% (268) |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | 0,147% (153) | 0,126% (199) | −0,078% (92) |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | −0,028% (277) | 0,075% (574) | 0,010% (136) |
| O que fazer (tela, com trava): Bom ponto de entrada | −0,048% (569) | −0,045% (649) | −0,090% (255) |
| O que fazer (tela, com trava): Comprar no recuo | −0,005% (191) | −0,040% (276) | 0,032% (147) |
| O que fazer (tela, com trava): Comprar: alta confirmada | −0,003% (1152) | −0,024% (1326) | −0,018% (548) |
| O que fazer (tela, com trava): Entrar ou recompor | 0,057% (357) | 0,013% (657) | −0,039% (165) |
| O que fazer (tela, com trava): Manter | 0,043% (2764) | 0,003% (3693) | −0,009% (1509) |
| O que fazer (tela, com trava): Não comprar | 0,024% (2154) | −0,011% (2839) | 0,018% (1228) |
| O que fazer (tela, com trava): Não comprar agora | −0,022% (710) | −0,012% (756) | −0,215% (195) |
| O que fazer (tela, com trava): Reduzir no repique | 0,074% (641) | 0,078% (928) | 0,032% (413) |
| O que fazer (tela, com trava): Reduzir posição | 0,051% (1042) | 0,043% (1523) | −0,033% (419) |
| O que fazer (tela, com trava): Subir o stop | −0,012% (857) | −0,025% (1053) | 0,046% (274) |
| todoD: Aguardar | 0,084% (270) | 0,000% (286) | −0,081% (90) |
| todoD: Aguardar o recuo | 0,041% (95) | 0,055% (113) | 0,156% (58) |
| todoD: Aguardar: esticado, espere recuo | 0,147% (153) | 0,126% (199) | −0,078% (92) |
| todoD: Aguardar: faixa de baixa | 0,187% (16) | −0,033% (17) | 0,124% (11) |
| todoD: Aguardar: preço caindo agora | 0,011% (20) | 0,288% (32) | 0,192% (11) |
| todoD: Aguardar: tendência curta de baixa | −0,189% (4) | −0,028% (13) | 0,013% (4) |
| todoD: Bom ponto de entrada | −0,013% (71) | −0,003% (78) | −0,205% (42) |
| todoD: Comprar no recuo | 0,341% (35) | 0,163% (33) | 0,156% (25) |
| todoD: Comprar: recuo na alta | −0,001% (127) | 0,033% (160) | 0,017% (77) |
| todoD: Entrar ou recompor | 0,163% (63) | 0,150% (111) | −0,019% (60) |
| todoD: Manter | 0,050% (446) | 0,066% (585) | −0,014% (247) |
| todoD: Não comprar | 0,099% (456) | −0,045% (547) | −0,029% (216) |
| todoD: Não comprar agora | −0,080% (158) | 0,068% (168) | −0,207% (38) |
| Trava do preço: compra que a trava virou Aguardar | 0,028% (415) | 0,082% (748) | −0,039% (219) |

## Atraso

Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.

| Indicação | Sessão | n | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE | MAE | Tardio |
|---|---|---|---|---|---|---|---|---|
| Entrada ✅: sim | todas | 4990 | 85% | 10 | 45 | 3,23 | 4,20 | 43% |
| Entrada ✅: sim | pré | 1830 | 96% | 10 | 65 | 4,32 | 4,97 | 46% |
| Entrada ✅: sim | pregão | 2168 | 89% | 10 | 45 | 2,77 | 4,12 | 44% |
| Entrada ✅: sim | pós | 992 | 57% | 15 | 25 | 2,19 | 2,90 | 33% |
| Divergência hot: sim | todas | 4058 | 86% | 10 | 45 | 2,76 | 3,10 | 31% |
| Divergência hot: sim | pré | 1539 | 94% | 15 | 55 | 3,22 | 3,57 | 34% |
| Divergência hot: sim | pregão | 1807 | 89% | 10 | 45 | 2,55 | 2,88 | 32% |
| Divergência hot: sim | pós | 712 | 61% | 15 | 30 | 2,26 | 2,63 | 25% |
| Estado: Correção | todas | 3807 | 87% | 10 | 50 | 3,59 | 3,28 | 26% |
| Estado: Correção | pré | 1161 | 97% | 10 | 70 | 4,67 | 4,38 | 31% |
| Estado: Correção | pregão | 1789 | 91% | 10 | 50 | 3,26 | 2,94 | 26% |
| Estado: Correção | pós | 857 | 68% | 10 | 30 | 2,77 | 2,47 | 19% |
| Estado: Deterioração | todas | 4171 | 91% | 10 | 55 | 3,54 | 3,26 | 20% |
| Estado: Deterioração | pré | 1609 | 97% | 10 | 75 | 4,48 | 4,15 | 22% |
| Estado: Deterioração | pregão | 1983 | 90% | 10 | 55 | 2,95 | 2,62 | 20% |
| Estado: Deterioração | pós | 579 | 73% | 10 | 25 | 2,92 | 2,99 | 16% |
| Estado: Normalização | todas | 10100 | 88% | 10 | 55 | 3,37 | 2,98 | 17% |
| Estado: Normalização | pré | 3185 | 97% | 15 | 70 | 3,78 | 3,55 | 20% |
| Estado: Normalização | pregão | 4795 | 90% | 10 | 55 | 3,10 | 2,60 | 17% |
| Estado: Normalização | pós | 2120 | 69% | 15 | 30 | 3,35 | 3,00 | 13% |
| Estado: Recuperação | todas | 1863 | 83% | 15 | 45 | 3,17 | 3,86 | 16% |
| Estado: Recuperação | pré | 517 | 93% | 10 | 60 | 4,65 | 5,48 | 17% |
| Estado: Recuperação | pregão | 824 | 90% | 10 | 50 | 2,73 | 3,31 | 18% |
| Estado: Recuperação | pós | 522 | 62% | 15 | 30 | 2,37 | 3,10 | 11% |
| Estado: Retomada | todas | 4405 | 89% | 10 | 50 | 3,27 | 3,62 | 23% |
| Estado: Retomada | pré | 1320 | 96% | 10 | 70 | 4,63 | 5,15 | 24% |
| Estado: Retomada | pregão | 2435 | 89% | 10 | 45 | 2,68 | 3,15 | 22% |
| Estado: Retomada | pós | 650 | 75% | 10 | 25 | 2,71 | 2,24 | 24% |
| Estado: Possível reversão | todas | 1292 | 92% | 10 | 50 | 2,81 | 2,79 | 31% |
| Estado: Possível reversão | pré | 531 | 97% | 20 | 70 | 3,12 | 2,94 | 35% |
| Estado: Possível reversão | pregão | 590 | 93% | 5 | 45 | 2,60 | 2,70 | 29% |
| Estado: Possível reversão | pós | 171 | 74% | 10 | 30 | 2,59 | 2,64 | 34% |
| O que fazer sem a trava: Bom ponto de entrada | todas | 2839 | 85% | 10 | 45 | 3,39 | 4,51 | 42% |
| O que fazer sem a trava: Bom ponto de entrada | pré | 1015 | 96% | 10 | 60 | 4,43 | 5,11 | 43% |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 1255 | 89% | 10 | 40 | 2,91 | 4,39 | 44% |
| O que fazer sem a trava: Bom ponto de entrada | pós | 569 | 58% | 15 | 25 | 2,56 | 3,69 | 35% |
| O que fazer sem a trava: Comprar no recuo | todas | 858 | 84% | 10 | 45 | 3,41 | 4,71 | 10% |
| O que fazer sem a trava: Comprar no recuo | pré | 255 | 96% | 10 | 65 | 4,90 | 5,41 | 11% |
| O que fazer sem a trava: Comprar no recuo | pregão | 379 | 89% | 10 | 45 | 3,07 | 4,29 | 13% |
| O que fazer sem a trava: Comprar no recuo | pós | 224 | 61% | 10 | 30 | 2,21 | 4,62 | 4% |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 4115 | 86% | 10 | 45 | 3,09 | 3,40 | 32% |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 1524 | 94% | 15 | 65 | 3,60 | 4,17 | 35% |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 1785 | 89% | 10 | 40 | 2,81 | 3,25 | 33% |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 806 | 62% | 15 | 35 | 2,76 | 2,24 | 26% |
| O que fazer sem a trava: Entrar ou recompor | todas | 1771 | 88% | 10 | 50 | 3,04 | 4,05 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pré | 518 | 96% | 15 | 70 | 4,85 | 5,11 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pregão | 968 | 88% | 10 | 45 | 2,39 | 3,99 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pós | 285 | 73% | 10 | 25 | 1,93 | 2,31 | 48% |
| O que fazer sem a trava: Reduzir no repique | todas | 2482 | 89% | 10 | 50 | 3,29 | 3,13 | 10% |
| O que fazer sem a trava: Reduzir no repique | pré | 752 | 97% | 10 | 70 | 4,29 | 3,98 | 8% |
| O que fazer sem a trava: Reduzir no repique | pregão | 1170 | 91% | 10 | 50 | 3,06 | 2,94 | 11% |
| O que fazer sem a trava: Reduzir no repique | pós | 560 | 74% | 10 | 35 | 2,41 | 2,36 | 8% |
| O que fazer sem a trava: Reduzir posição | todas | 3798 | 90% | 10 | 55 | 3,21 | 3,17 | 45% |
| O que fazer sem a trava: Reduzir posição | pré | 1271 | 98% | 15 | 80 | 4,35 | 3,89 | 47% |
| O que fazer sem a trava: Reduzir posição | pregão | 1978 | 91% | 10 | 50 | 2,67 | 2,74 | 43% |
| O que fazer sem a trava: Reduzir posição | pós | 549 | 72% | 10 | 30 | 2,51 | 3,05 | 47% |
| O que fazer sem a trava: Subir o stop | todas | 2627 | 90% | 10 | 55 | 3,46 | 3,32 | 33% |
| O que fazer sem a trava: Subir o stop | pré | 1009 | 97% | 10 | 65 | 4,51 | 4,30 | 36% |
| O que fazer sem a trava: Subir o stop | pregão | 1250 | 90% | 10 | 50 | 2,85 | 2,58 | 34% |
| O que fazer sem a trava: Subir o stop | pós | 368 | 67% | 10 | 25 | 2,58 | 3,17 | 23% |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 2558 | 85% | 10 | 40 | 3,39 | 4,56 | 39% |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 919 | 95% | 10 | 60 | 4,29 | 5,20 | 41% |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 1118 | 89% | 10 | 40 | 2,95 | 4,45 | 41% |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 521 | 59% | 15 | 25 | 2,71 | 3,60 | 30% |
| O que fazer (tela, com trava): Comprar no recuo | todas | 844 | 84% | 10 | 45 | 3,41 | 4,76 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pré | 248 | 96% | 10 | 65 | 4,94 | 5,51 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 368 | 90% | 10 | 45 | 3,10 | 4,37 | 12% |
| O que fazer (tela, com trava): Comprar no recuo | pós | 228 | 62% | 10 | 30 | 2,20 | 4,55 | 4% |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 4638 | 86% | 10 | 45 | 3,01 | 3,25 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 1663 | 94% | 15 | 65 | 3,63 | 4,08 | 34% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 2064 | 89% | 10 | 45 | 2,67 | 3,02 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 911 | 62% | 15 | 35 | 2,63 | 2,22 | 25% |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 1785 | 87% | 10 | 50 | 3,10 | 3,94 | 43% |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 510 | 96% | 10 | 70 | 5,15 | 5,04 | 42% |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 977 | 88% | 10 | 45 | 2,35 | 3,93 | 44% |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 298 | 71% | 10 | 25 | 1,97 | 2,05 | 38% |
| O que fazer (tela, com trava): Reduzir no repique | todas | 2482 | 89% | 10 | 50 | 3,29 | 3,13 | 10% |
| O que fazer (tela, com trava): Reduzir no repique | pré | 752 | 97% | 10 | 70 | 4,29 | 3,98 | 8% |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 1170 | 91% | 10 | 50 | 3,06 | 2,94 | 11% |
| O que fazer (tela, com trava): Reduzir no repique | pós | 560 | 74% | 10 | 35 | 2,41 | 2,36 | 8% |
| O que fazer (tela, com trava): Reduzir posição | todas | 3798 | 90% | 10 | 55 | 3,21 | 3,17 | 45% |
| O que fazer (tela, com trava): Reduzir posição | pré | 1271 | 98% | 15 | 80 | 4,35 | 3,89 | 47% |
| O que fazer (tela, com trava): Reduzir posição | pregão | 1978 | 91% | 10 | 50 | 2,67 | 2,74 | 43% |
| O que fazer (tela, com trava): Reduzir posição | pós | 549 | 72% | 10 | 30 | 2,51 | 3,05 | 47% |
| O que fazer (tela, com trava): Subir o stop | todas | 2627 | 90% | 10 | 55 | 3,46 | 3,32 | 33% |
| O que fazer (tela, com trava): Subir o stop | pré | 1009 | 97% | 10 | 65 | 4,51 | 4,30 | 36% |
| O que fazer (tela, com trava): Subir o stop | pregão | 1250 | 90% | 10 | 50 | 2,85 | 2,58 | 34% |
| O que fazer (tela, com trava): Subir o stop | pós | 368 | 67% | 10 | 25 | 2,58 | 3,17 | 23% |
| todoD: Bom ponto de entrada | todas | 294 | 89% | 15 | 45 | 2,53 | 4,11 | 33% |
| todoD: Bom ponto de entrada | pré | 100 | 100% | 10 | 55 | 3,87 | 4,74 | 40% |
| todoD: Bom ponto de entrada | pregão | 114 | 91% | 15 | 40 | 2,06 | 4,52 | 35% |
| todoD: Bom ponto de entrada | pós | 80 | 71% | 20 | 30 | 1,49 | 2,67 | 23% |
| todoD: Comprar no recuo | todas | 147 | 88% | 10 | 55 | 4,11 | 3,55 | 7% |
| todoD: Comprar no recuo | pré | 50 | 100% | 10 | 75 | 7,43 | 5,24 | 4% |
| todoD: Comprar no recuo | pregão | 51 | 98% | 15 | 60 | 2,63 | 3,33 | 12% |
| todoD: Comprar no recuo | pós | 46 | 63% | 10 | 35 | 1,83 | 1,74 | 4% |
| todoD: Comprar: recuo na alta | todas | 798 | 88% | 10 | 55 | 3,43 | 3,45 | 6% |
| todoD: Comprar: recuo na alta | pré | 273 | 96% | 15 | 70 | 5,28 | 4,99 | 6% |
| todoD: Comprar: recuo na alta | pregão | 325 | 94% | 10 | 65 | 2,87 | 3,11 | 6% |
| todoD: Comprar: recuo na alta | pós | 200 | 65% | 15 | 30 | 1,74 | 1,85 | 9% |
| todoD: Entrar ou recompor | todas | 418 | 89% | 10 | 55 | 3,13 | 3,32 | 36% |
| todoD: Entrar ou recompor | pré | 106 | 99% | 10 | 80 | 6,15 | 5,51 | 31% |
| todoD: Entrar ou recompor | pregão | 198 | 93% | 10 | 60 | 2,43 | 3,01 | 44% |
| todoD: Entrar ou recompor | pós | 114 | 72% | 10 | 30 | 1,49 | 1,77 | 26% |
| Trava do preço: compra que a trava virou Aguardar | todas | 2021 | 89% | 10 | 50 | 2,65 | 2,79 | 34% |
| Trava do preço: compra que a trava virou Aguardar | pré | 578 | 95% | 10 | 65 | 4,24 | 4,08 | 37% |
| Trava do preço: compra que a trava virou Aguardar | pregão | 1081 | 91% | 10 | 50 | 2,13 | 2,41 | 30% |
| Trava do preço: compra que a trava virou Aguardar | pós | 362 | 74% | 10 | 30 | 1,69 | 1,86 | 41% |

## Incoerência: comprar com preço caindo

Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar "alta confirmada" com o preço caindo no pós). Excesso em 30 e 60 min.

| Indicação | Sessão | % incoerentes | Incoerentes 30 min | Coerentes 30 min | Incoerentes 60 min | Coerentes 60 min |
|---|---|---|---|---|---|---|
| O que fazer sem a trava: Bom ponto de entrada | todas | 4% | 0,071% (95, acerto 56%) | −0,029% (1728, acerto 43%) | 0,023% (71, acerto 58%) | −0,054% (1395, acerto 45%) |
| O que fazer sem a trava: Bom ponto de entrada | pré | 3% | −0,017% (24, acerto 54%) | −0,034% (599, acerto 46%) | 0,027% (17, acerto 71%) | −0,069% (504, acerto 45%) |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 5% | 0,106% (55, acerto 55%) | −0,005% (804, acerto 44%) | −0,005% (47, acerto 53%) | −0,030% (667, acerto 48%) |
| O que fazer sem a trava: Bom ponto de entrada | pós | 4% | 0,063% (19, acerto 58%) | −0,067% (349, acerto 37%) | 0,004% (15, acerto 47%) | −0,085% (254, acerto 39%) |
| O que fazer sem a trava: Comprar no recuo | todas | 9% | −0,059% (66, acerto 58%) | 0,017% (622, acerto 50%) | −0,123% (61, acerto 44%) | 0,007% (551, acerto 48%) |
| O que fazer sem a trava: Comprar no recuo | pré | 14% | −0,058% (30, acerto 60%) | 0,095% (172, acerto 52%) | −0,242% (30, acerto 40%) | 0,062% (155, acerto 47%) |
| O que fazer sem a trava: Comprar no recuo | pregão | 9% | −0,100% (30, acerto 50%) | −0,026% (281, acerto 47%) | −0,024% (28, acerto 43%) | −0,036% (254, acerto 48%) |
| O que fazer sem a trava: Comprar no recuo | pós | 5% | 0,129% (7, acerto 86%) | 0,008% (169, acerto 50%) | 0,059% (4, acerto 75%) | 0,023% (142, acerto 51%) |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 9% | 0,080% (302, acerto 54%) | −0,007% (2811, acerto 48%) | 0,079% (234, acerto 49%) | −0,028% (2338, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 10% | 0,085% (108, acerto 48%) | 0,018% (934, acerto 48%) | −0,051% (93, acerto 42%) | 0,019% (771, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 10% | 0,085% (157, acerto 55%) | −0,020% (1311, acerto 49%) | 0,160% (121, acerto 50%) | −0,056% (1135, acerto 48%) |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 6% | 0,074% (39, acerto 67%) | −0,022% (586, acerto 44%) | 0,137% (31, acerto 65%) | −0,001% (477, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | todas | 6% | −0,050% (76, acerto 51%) | −0,013% (1357, acerto 47%) | 0,008% (63, acerto 54%) | 0,005% (1127, acerto 47%) |
| O que fazer sem a trava: Entrar ou recompor | pré | 5% | −0,051% (20, acerto 50%) | 0,034% (388, acerto 48%) | 0,043% (18, acerto 56%) | 0,058% (335, acerto 43%) |
| O que fazer sem a trava: Entrar ou recompor | pregão | 6% | −0,003% (53, acerto 47%) | −0,019% (772, acerto 48%) | 0,051% (47, acerto 47%) | 0,006% (647, acerto 51%) |
| O que fazer sem a trava: Entrar ou recompor | pós | 5% | −0,487% (8, acerto 63%) | −0,078% (209, acerto 40%) | −0,738% (6, acerto 67%) | −0,077% (168, acerto 43%) |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 5% | 0,022% (92, acerto 55%) | −0,038% (1584, acerto 43%) | 0,008% (73, acerto 55%) | −0,061% (1284, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 4% | −0,017% (24, acerto 54%) | −0,043% (553, acerto 45%) | 0,019% (19, acerto 63%) | −0,074% (472, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 5% | 0,023% (50, acerto 54%) | −0,021% (731, acerto 43%) | −0,036% (43, acerto 51%) | −0,045% (606, acerto 46%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 5% | 0,061% (20, acerto 55%) | −0,063% (321, acerto 38%) | −0,009% (17, acerto 47%) | −0,096% (236, acerto 42%) |
| O que fazer (tela, com trava): Comprar no recuo | todas | 8% | −0,013% (56, acerto 59%) | 0,010% (618, acerto 49%) | −0,090% (50, acerto 44%) | 0,000% (545, acerto 48%) |
| O que fazer (tela, com trava): Comprar no recuo | pré | 12% | 0,002% (26, acerto 62%) | 0,071% (168, acerto 51%) | −0,183% (25, acerto 36%) | 0,038% (151, acerto 47%) |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 7% | −0,071% (24, acerto 50%) | −0,030% (282, acerto 47%) | −0,014% (22, acerto 45%) | −0,042% (254, acerto 48%) |
| O que fazer (tela, com trava): Comprar no recuo | pós | 5% | 0,129% (7, acerto 86%) | 0,017% (169, acerto 51%) | 0,059% (4, acerto 75%) | 0,031% (143, acerto 50%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 12% | 0,061% (401, acerto 54%) | −0,002% (2985, acerto 48%) | 0,072% (284, acerto 48%) | −0,024% (2428, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 12% | 0,026% (130, acerto 48%) | 0,023% (991, acerto 48%) | −0,098% (102, acerto 40%) | 0,007% (800, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 14% | 0,084% (216, acerto 56%) | −0,003% (1397, acerto 49%) | 0,137% (150, acerto 47%) | −0,045% (1176, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 8% | 0,068% (57, acerto 61%) | −0,038% (623, acerto 43%) | 0,028% (48, acerto 60%) | −0,023% (499, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 6% | 0,055% (66, acerto 55%) | −0,017% (1312, acerto 47%) | 0,085% (53, acerto 60%) | 0,014% (1079, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 6% | 0,064% (17, acerto 53%) | 0,009% (377, acerto 48%) | 0,123% (13, acerto 69%) | 0,052% (326, acerto 44%) |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 6% | 0,058% (45, acerto 51%) | −0,026% (748, acerto 48%) | 0,055% (40, acerto 50%) | 0,010% (617, acerto 50%) |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 7% | 0,089% (10, acerto 70%) | −0,036% (201, acerto 42%) | 0,206% (6, acerto 83%) | −0,049% (159, acerto 42%) |
| O que fazer sem a trava: Reduzir no repique | todas | 65% | 0,051% (1417, acerto 57%) | 0,029% (732, acerto 51%) | 0,069% (1265, acerto 55%) | 0,071% (576, acerto 56%) |
| O que fazer sem a trava: Reduzir no repique | pré | 73% | 0,037% (445, acerto 56%) | −0,032% (151, acerto 48%) | 0,095% (402, acerto 55%) | 0,027% (131, acerto 57%) |
| O que fazer sem a trava: Reduzir no repique | pregão | 64% | 0,085% (695, acerto 58%) | 0,068% (382, acerto 53%) | 0,062% (627, acerto 53%) | 0,111% (301, acerto 57%) |
| O que fazer sem a trava: Reduzir no repique | pós | 57% | −0,006% (283, acerto 54%) | −0,005% (202, acerto 48%) | 0,051% (254, acerto 57%) | 0,005% (158, acerto 51%) |
| O que fazer sem a trava: Reduzir posição | todas | 9% | 0,008% (281, acerto 52%) | 0,022% (3016, acerto 53%) | 0,050% (249, acerto 51%) | 0,050% (2513, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pré | 8% | 0,127% (75, acerto 60%) | 0,020% (955, acerto 53%) | 0,182% (71, acerto 61%) | 0,073% (820, acerto 55%) |
| O que fazer sem a trava: Reduzir posição | pregão | 11% | −0,114% (175, acerto 49%) | 0,029% (1620, acerto 54%) | 0,048% (167, acerto 50%) | 0,043% (1356, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pós | 7% | 0,322% (33, acerto 48%) | 0,002% (456, acerto 48%) | −0,190% (30, acerto 40%) | −0,021% (389, acerto 45%) |
| O que fazer sem a trava: Subir o stop | todas | 15% | 0,116% (363, acerto 56%) | −0,037% (1957, acerto 46%) | 0,122% (346, acerto 57%) | −0,046% (1782, acerto 48%) |
| O que fazer sem a trava: Subir o stop | pré | 16% | 0,044% (145, acerto 51%) | −0,033% (740, acerto 52%) | 0,040% (141, acerto 57%) | −0,027% (688, acerto 52%) |
| O que fazer sem a trava: Subir o stop | pregão | 16% | 0,119% (184, acerto 54%) | −0,036% (951, acerto 43%) | 0,100% (177, acerto 50%) | −0,050% (876, acerto 47%) |
| O que fazer sem a trava: Subir o stop | pós | 12% | 0,552% (38, acerto 89%) | −0,042% (276, acerto 39%) | 0,682% (33, acerto 88%) | −0,042% (241, acerto 41%) |
| O que fazer (tela, com trava): Reduzir no repique | todas | 65% | 0,051% (1417, acerto 57%) | 0,029% (732, acerto 51%) | 0,069% (1265, acerto 55%) | 0,071% (576, acerto 56%) |
| O que fazer (tela, com trava): Reduzir no repique | pré | 73% | 0,037% (445, acerto 56%) | −0,032% (151, acerto 48%) | 0,095% (402, acerto 55%) | 0,027% (131, acerto 57%) |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 64% | 0,085% (695, acerto 58%) | 0,068% (382, acerto 53%) | 0,062% (627, acerto 53%) | 0,111% (301, acerto 57%) |
| O que fazer (tela, com trava): Reduzir no repique | pós | 57% | −0,006% (283, acerto 54%) | −0,005% (202, acerto 48%) | 0,051% (254, acerto 57%) | 0,005% (158, acerto 51%) |
| O que fazer (tela, com trava): Reduzir posição | todas | 9% | 0,008% (281, acerto 52%) | 0,022% (3016, acerto 53%) | 0,050% (249, acerto 51%) | 0,050% (2513, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pré | 8% | 0,127% (75, acerto 60%) | 0,020% (955, acerto 53%) | 0,182% (71, acerto 61%) | 0,073% (820, acerto 55%) |
| O que fazer (tela, com trava): Reduzir posição | pregão | 11% | −0,114% (175, acerto 49%) | 0,029% (1620, acerto 54%) | 0,048% (167, acerto 50%) | 0,043% (1356, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pós | 7% | 0,322% (33, acerto 48%) | 0,002% (456, acerto 48%) | −0,190% (30, acerto 40%) | −0,021% (389, acerto 45%) |
| O que fazer (tela, com trava): Subir o stop | todas | 15% | 0,116% (363, acerto 56%) | −0,037% (1957, acerto 46%) | 0,122% (346, acerto 57%) | −0,046% (1782, acerto 48%) |
| O que fazer (tela, com trava): Subir o stop | pré | 16% | 0,044% (145, acerto 51%) | −0,033% (740, acerto 52%) | 0,040% (141, acerto 57%) | −0,027% (688, acerto 52%) |
| O que fazer (tela, com trava): Subir o stop | pregão | 16% | 0,119% (184, acerto 54%) | −0,036% (951, acerto 43%) | 0,100% (177, acerto 50%) | −0,050% (876, acerto 47%) |
| O que fazer (tela, com trava): Subir o stop | pós | 12% | 0,552% (38, acerto 89%) | −0,042% (276, acerto 39%) | 0,682% (33, acerto 88%) | −0,042% (241, acerto 41%) |
| Entrada ✅: sim | todas | 4% | −0,027% (145, acerto 51%) | −0,017% (2981, acerto 44%) | −0,046% (108, acerto 55%) | −0,034% (2329, acerto 47%) |
| Entrada ✅: sim | pré | 3% | −0,022% (37, acerto 49%) | −0,010% (1054, acerto 48%) | 0,047% (29, acerto 66%) | −0,036% (838, acerto 48%) |
| Entrada ✅: sim | pregão | 5% | −0,064% (83, acerto 51%) | −0,007% (1364, acerto 45%) | −0,130% (67, acerto 49%) | −0,026% (1120, acerto 47%) |
| Entrada ✅: sim | pós | 4% | 0,085% (27, acerto 56%) | −0,055% (609, acerto 36%) | 0,035% (21, acerto 48%) | −0,066% (438, acerto 40%) |
| Divergência hot: sim | todas | 15% | 0,067% (505, acerto 49%) | −0,023% (2889, acerto 48%) | −0,007% (452, acerto 46%) | −0,060% (2630, acerto 48%) |
| Divergência hot: sim | pré | 13% | 0,107% (141, acerto 52%) | 0,014% (921, acerto 47%) | −0,007% (126, acerto 44%) | −0,062% (837, acerto 47%) |
| Divergência hot: sim | pregão | 18% | 0,073% (306, acerto 48%) | −0,041% (1414, acerto 49%) | 0,028% (292, acerto 48%) | −0,074% (1330, acerto 49%) |
| Divergência hot: sim | pós | 10% | −0,057% (63, acerto 46%) | −0,043% (572, acerto 45%) | −0,081% (57, acerto 44%) | −0,039% (513, acerto 46%) |

## O que NÃO foi testado

- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.
- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.
- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).
- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.
- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.
- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).
