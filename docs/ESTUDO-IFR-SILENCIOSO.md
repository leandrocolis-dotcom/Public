# Estudo silencioso do IFR inteligente (modo sombra)

Gerado em 2026-12-31 por `scripts/rsi-silent-study.mjs` (resumo em `data/rsi-silent-study.json`, registros em `data/rsi-silent-journal.json`). Não muda tela, aviso nem regra.

## Conclusão

- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho.
- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): 1919 compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min 0,042% e em 60 min 0,036% (negativo = a trava evitou perda).
- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes 564 com excesso médio 0,043% × coerentes 7018 com −0,012%.
- **Instabilidade**: o "O que fazer" troca 42,1 vezes por ativo por pregão (pré 14,4, pregão 19,7, pós 8,0); cada indicação dura em mediana 15 min e 45% duram 10 min ou menos.
- **Atraso — Entrada ✅: sim**: 43% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,21 ATR e a maior queda 4,15 ATR.
- **Atraso — O que fazer sem a trava: Bom ponto de entrada**: 43% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,33 ATR e a maior queda 4,38 ATR.
- **Atraso — O que fazer sem a trava: Comprar: alta confirmada**: 32% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,09 ATR e a maior queda 3,40 ATR.
- Custo de ida e volta usado: 0,193% (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).

## Dados e regras

- Fonte: Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=10d nesta rodada). Período 2026-09-23 a 2026-12-30 (67 pregões completos, com pré e pós); validação de 2026-11-24 em diante.
- Ativos (20): AAPL, AMD, AMZN, ARKK, GLD, IWM, META, MSFT, NVDA, QQQ, SMH, SOXL, SPY, SQQQ, TLT, TQQQ, TSLA, XLE, XLF, XLK. Registros (barras em que algo mudou na tela): 69523. Testes (Bonferroni): 890.
- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.

## Por variável (todas as sessões)

Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).

| Indicação | Dir. | n | 15 min | 30 min | 60 min | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito |
|---|---|---|---|---|---|---|---|---|---|---|
| Composto: 25 a 50 | ↑ | 10288 | −0,009% | −0,012% | −0,018% | −0,020% | −0,194% | 49% | 1,000 | reprovado |
| Composto: −25 a 25 | info | 43634 | 0,003% | 0,006% | 0,008% | 0,005% | −0,061% | 49% | – | info |
| Composto: −50 a −25 | ↓ | 6872 | 0,018% | 0,037% | 0,044% | 0,079% | 0,141% | 53% | 1,000 | reprovado |
| Composto: ≤ −50 | ↓ | 3271 | −0,012% | 0,009% | 0,004% | 0,068% | 0,095% | 50% | 1,000 | reprovado |
| Composto: ≥ 50 | ↑ | 5458 | 0,000% | 0,017% | 0,009% | 0,018% | 0,028% | 49% | 1,000 | reprovado |
| Correção: 30–50 | contra/a favor do lado | 4652 | −0,032% | −0,057% | −0,064% | −0,056% | −0,012% | 47% | 1,000 | reprovado |
| Correção: 50–70 | contra/a favor do lado | 116 | −0,055% | −0,024% | −0,071% | −0,101% | 0,114% | 49% | 1,000 | reprovado |
| Correção: < 30 | contra/a favor do lado | 64755 | 0,001% | −0,003% | −0,002% | 0,005% | 0,092% | 50% | 1,000 | reprovado |
| Entrada ✅: sim | ↑ | 5462 | −0,008% | −0,012% | −0,027% | −0,032% | −0,057% | 47% | 1,000 | reprovado |
| Exaustão: 30–50 | contra/a favor do lado | 4135 | 0,022% | 0,042% | 0,053% | 0,060% | 0,128% | 52% | 1,000 | reprovado |
| Exaustão: 50–70 | contra/a favor do lado | 130 | 0,024% | −0,028% | 0,032% | 0,011% | −0,088% | 48% | 1,000 | reprovado |
| Exaustão: < 30 | contra/a favor do lado | 65257 | 0,002% | −0,002% | 0,003% | 0,008% | 0,095% | 51% | 1,000 | reprovado |
| Divergência hot: sim | ↑ | 4316 | −0,001% | −0,005% | −0,046% | −0,029% | −0,128% | 47% | 1,000 | reprovado |
| Momento: 25 a 50 | ↑ | 13889 | −0,010% | −0,009% | −0,008% | −0,004% | −0,082% | 47% | 1,000 | reprovado |
| Momento: −25 a 25 | info | 34169 | 0,000% | −0,001% | 0,006% | 0,014% | −0,112% | 49% | – | info |
| Momento: −50 a −25 | ↓ | 10510 | −0,013% | −0,013% | −0,001% | 0,018% | 0,081% | 49% | 1,000 | reprovado |
| Momento: ≤ −50 | ↓ | 4593 | −0,035% | −0,039% | −0,039% | −0,012% | 0,090% | 49% | 1,000 | reprovado |
| Momento: ≥ 50 | ↑ | 6362 | −0,031% | −0,027% | −0,070% | −0,052% | −0,026% | 45% | 1,000 | reprovado |
| Tendência: 25 a 50 | ↑ | 5866 | 0,007% | −0,009% | −0,011% | 0,003% | −0,040% | 48% | 1,000 | reprovado |
| Tendência: −25 a 25 | info | 35779 | −0,002% | 0,006% | 0,005% | −0,004% | −0,035% | 48% | – | info |
| Tendência: −50 a −25 | ↓ | 3588 | 0,010% | 0,000% | 0,008% | 0,014% | 0,116% | 53% | 1,000 | reprovado |
| Tendência: ≤ −50 | ↓ | 10066 | 0,013% | 0,034% | 0,045% | 0,074% | 0,143% | 53% | 1,000 | reprovado |
| Tendência: ≥ 50 | ↑ | 14224 | −0,000% | 0,005% | 0,012% | 0,006% | −0,011% | 49% | 1,000 | reprovado |
| Estado: Atenção | info | 3172 | −0,003% | 0,001% | −0,009% | 0,001% | −0,019% | 48% | – | info |
| Estado: Correção | contra/a favor do lado | 4075 | 0,008% | 0,009% | 0,024% | 0,036% | 0,097% | 51% | 1,000 | reprovado |
| Estado: Deterioração | contra/a favor do lado | 4440 | 0,006% | −0,007% | −0,004% | 0,029% | 0,136% | 51% | 1,000 | reprovado |
| Estado: Normal | info | 11151 | 0,002% | 0,001% | −0,007% | −0,012% | −0,092% | 48% | – | info |
| Estado: Normalização | contra/a favor do lado | 10698 | 0,012% | 0,004% | −0,014% | −0,010% | 0,098% | 50% | 1,000 | reprovado |
| Estado: Recuperação | contra/a favor do lado | 1981 | −0,023% | −0,017% | −0,017% | −0,012% | −0,019% | 47% | 1,000 | reprovado |
| Estado: Retomada | contra/a favor do lado | 4743 | −0,001% | −0,020% | −0,031% | −0,063% | −0,113% | 47% | 1,000 | reprovado |
| Estado: Possível reversão | contra/a favor do lado | 1380 | −0,003% | 0,001% | −0,000% | −0,004% | −0,015% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Aguardar | info | 6076 | −0,003% | 0,005% | −0,001% | −0,024% | −0,147% | 47% | – | info |
| O que fazer sem a trava: Aguardar o recuo | info | 2140 | 0,005% | 0,018% | 0,024% | −0,010% | 0,039% | 52% | – | info |
| O que fazer sem a trava: Bom ponto de entrada | ↑ | 3311 | −0,006% | −0,014% | −0,036% | −0,021% | −0,046% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar no recuo | ↑ | 945 | −0,001% | 0,003% | −0,010% | −0,000% | 0,144% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar: alta confirmada | ↑ | 4115 | −0,009% | 0,002% | −0,017% | 0,003% | 0,018% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Entrar ou recompor | ↑ | 2011 | −0,022% | −0,019% | −0,002% | 0,004% | 0,037% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Manter | info | 13569 | −0,004% | −0,009% | 0,013% | 0,010% | −0,105% | 48% | – | info |
| O que fazer sem a trava: Não comprar | info | 9857 | 0,004% | 0,015% | 0,003% | 0,001% | −0,077% | 48% | – | info |
| O que fazer sem a trava: Não comprar agora | info | 2373 | −0,023% | −0,024% | −0,029% | −0,040% | 0,015% | 47% | – | info |
| O que fazer sem a trava: Reduzir no repique | ↓ | 2651 | 0,023% | 0,040% | 0,068% | 0,060% | 0,149% | 55% | 1,000 | reprovado |
| O que fazer sem a trava: Reduzir posição | ↓ | 4062 | −0,013% | 0,019% | 0,039% | 0,049% | 0,215% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Subir o stop | ↓ | 2791 | −0,008% | −0,010% | −0,012% | −0,046% | −0,052% | 49% | 1,000 | reprovado |
| O que fazer (tela, com trava): Aguardar | info | 6076 | −0,003% | 0,005% | −0,001% | −0,024% | −0,147% | 47% | – | info |
| O que fazer (tela, com trava): Aguardar o recuo | info | 2140 | 0,005% | 0,018% | 0,024% | −0,010% | 0,039% | 52% | – | info |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | info | 1073 | 0,013% | 0,044% | 0,046% | 0,102% | 0,308% | 52% | – | info |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | info | 1364 | 0,055% | 0,056% | 0,037% | 0,062% | 0,070% | 51% | – | info |
| O que fazer (tela, com trava): Bom ponto de entrada | ↑ | 2857 | −0,008% | −0,025% | −0,040% | −0,046% | −0,054% | 46% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar no recuo | ↑ | 931 | 0,003% | 0,001% | −0,012% | −0,023% | 0,121% | 46% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar: alta confirmada | ↑ | 4638 | −0,011% | 0,006% | −0,014% | 0,015% | 0,018% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Entrar ou recompor | ↑ | 2008 | −0,014% | −0,011% | 0,016% | 0,048% | 0,150% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Manter | info | 13569 | −0,004% | −0,009% | 0,013% | 0,010% | −0,105% | 48% | – | info |
| O que fazer (tela, com trava): Não comprar | info | 9857 | 0,004% | 0,015% | 0,003% | 0,001% | −0,077% | 48% | – | info |
| O que fazer (tela, com trava): Não comprar agora | info | 2373 | −0,023% | −0,024% | −0,029% | −0,040% | 0,015% | 47% | – | info |
| O que fazer (tela, com trava): Reduzir no repique | ↓ | 2651 | 0,023% | 0,040% | 0,068% | 0,060% | 0,149% | 55% | 1,000 | reprovado |
| O que fazer (tela, com trava): Reduzir posição | ↓ | 4062 | −0,013% | 0,019% | 0,039% | 0,049% | 0,215% | 51% | 1,000 | reprovado |
| O que fazer (tela, com trava): Subir o stop | ↓ | 2791 | −0,008% | −0,010% | −0,012% | −0,046% | −0,052% | 49% | 1,000 | reprovado |
| todoD: Aguardar | info | 1197 | −0,001% | 0,007% | 0,009% | −0,001% | 0,088% | 49% | – | info |
| todoD: Aguardar o recuo | info | 697 | 0,038% | 0,038% | 0,093% | 0,079% | 0,363% | 59% | – | info |
| todoD: Aguardar: esticado, espere recuo | info | 1073 | 0,013% | 0,044% | 0,046% | 0,102% | 0,308% | 52% | – | info |
| todoD: Aguardar: faixa de baixa | info | 118 | −0,003% | 0,029% | 0,077% | 0,079% | −0,078% | 52% | – | info |
| todoD: Aguardar: preço caindo agora | info | 116 | 0,087% | 0,181% | 0,126% | 0,149% | 0,556% | 57% | – | info |
| todoD: Aguardar: tendência curta de baixa | info | 68 | −0,029% | −0,071% | −0,074% | −0,080% | −0,052% | 41% | – | info |
| todoD: Bom ponto de entrada | ↑ | 525 | −0,012% | −0,023% | 0,012% | −0,051% | 0,559% | 52% | 1,000 | reprovado |
| todoD: Comprar no recuo | ↑ | 224 | 0,024% | 0,133% | 0,152% | 0,102% | 0,331% | 50% | 1,000 | reprovado |
| todoD: Comprar: recuo na alta | ↑ | 1143 | −0,009% | 0,006% | −0,016% | 0,045% | 0,176% | 50% | 1,000 | reprovado |
| todoD: Entrar ou recompor | ↑ | 634 | 0,014% | 0,030% | 0,081% | 0,214% | 0,683% | 56% | 1,000 | reprovado |
| todoD: Manter | info | 3059 | 0,003% | 0,007% | 0,034% | 0,069% | 0,228% | 50% | – | info |
| todoD: Não comprar | info | 2908 | 0,013% | 0,012% | −0,008% | 0,025% | 0,260% | 49% | – | info |
| todoD: Não comprar agora | info | 669 | −0,018% | 0,004% | −0,001% | −0,021% | 0,316% | 48% | – | info |
| Trava do preço: compra que a trava virou Aguardar | ↑ | 2437 | 0,034% | 0,042% | 0,036% | 0,080% | 0,098% | 52% | 1,000 | reprovado |

## Por sessão (60 min, excesso e n)

| Indicação | Pré | Pregão | Pós |
|---|---|---|---|
| Composto: 25 a 50 | 0,004% (1253) | −0,010% (1652) | −0,099% (583) |
| Composto: −25 a 25 | 0,021% (4152) | −0,010% (5081) | 0,019% (2301) |
| Composto: −50 a −25 | 0,000% (1117) | 0,103% (1627) | −0,030% (590) |
| Composto: ≤ −50 | −0,038% (557) | 0,043% (902) | −0,018% (257) |
| Composto: ≥ 50 | 0,016% (842) | 0,015% (978) | −0,068% (253) |
| Correção: 30–50 | −0,038% (452) | −0,043% (1441) | −0,142% (571) |
| Correção: 50–70 | 0,183% (6) | 0,004% (61) | −0,313% (25) |
| Correção: < 30 | −0,011% (5773) | 0,014% (7076) | −0,015% (2976) |
| Entrada ✅: sim | −0,024% (1104) | −0,024% (1295) | −0,060% (502) |
| Exaustão: 30–50 | 0,026% (837) | 0,087% (1235) | 0,063% (313) |
| Exaustão: 50–70 | −0,066% (41) | 0,154% (71) | −0,550% (8) |
| Exaustão: < 30 | −0,014% (5686) | 0,014% (7155) | −0,010% (3116) |
| Divergência hot: sim | −0,039% (1458) | −0,057% (1730) | −0,043% (623) |
| Momento: 25 a 50 | 0,004% (2619) | −0,025% (3264) | −0,008% (1201) |
| Momento: −25 a 25 | 0,015% (4282) | −0,007% (5641) | −0,001% (2553) |
| Momento: −50 a −25 | −0,020% (2271) | 0,018% (3061) | −0,030% (1094) |
| Momento: ≤ −50 | −0,048% (1333) | 0,015% (1515) | −0,170% (460) |
| Momento: ≥ 50 | −0,014% (1661) | −0,048% (1797) | −0,244% (564) |
| Tendência: 25 a 50 | 0,022% (741) | −0,039% (917) | −0,013% (314) |
| Tendência: −25 a 25 | 0,023% (3362) | −0,009% (3999) | 0,010% (1812) |
| Tendência: −50 a −25 | 0,026% (665) | 0,004% (914) | −0,013% (278) |
| Tendência: ≤ −50 | 0,013% (1171) | 0,075% (1790) | −0,007% (658) |
| Tendência: ≥ 50 | 0,014% (1242) | 0,010% (1541) | −0,037% (523) |
| Estado: Atenção | 0,016% (990) | −0,022% (1280) | −0,039% (351) |
| Estado: Correção | 0,029% (1011) | 0,032% (1471) | 0,001% (624) |
| Estado: Deterioração | −0,005% (1545) | −0,001% (1937) | 0,021% (520) |
| Estado: Normal | 0,000% (2935) | −0,016% (3724) | −0,015% (1479) |
| Estado: Normalização | −0,029% (2568) | −0,010% (3679) | 0,005% (1507) |
| Estado: Recuperação | −0,017% (470) | −0,029% (733) | 0,007% (411) |
| Estado: Retomada | −0,022% (1115) | −0,032% (1978) | −0,017% (514) |
| Estado: Possível reversão | −0,017% (557) | 0,021% (577) | −0,014% (154) |
| O que fazer sem a trava: Aguardar | 0,001% (1825) | −0,005% (2243) | −0,024% (608) |
| O que fazer sem a trava: Aguardar o recuo | 0,039% (533) | −0,005% (709) | 0,048% (293) |
| O que fazer sem a trava: Bom ponto de entrada | −0,046% (699) | −0,015% (822) | −0,074% (312) |
| O que fazer sem a trava: Comprar no recuo | −0,004% (220) | −0,032% (304) | 0,022% (160) |
| O que fazer sem a trava: Comprar: alta confirmada | 0,010% (1114) | −0,037% (1256) | 0,006% (509) |
| O que fazer sem a trava: Entrar ou recompor | 0,031% (423) | 0,012% (764) | −0,119% (202) |
| O que fazer sem a trava: Manter | 0,040% (2959) | 0,004% (3949) | −0,009% (1605) |
| O que fazer sem a trava: Não comprar | 0,023% (2273) | −0,017% (2999) | 0,024% (1292) |
| O que fazer sem a trava: Não comprar agora | −0,026% (744) | −0,000% (814) | −0,183% (221) |
| O que fazer sem a trava: Reduzir no repique | 0,070% (687) | 0,078% (985) | 0,035% (433) |
| O que fazer sem a trava: Reduzir posição | 0,045% (1120) | 0,045% (1631) | −0,035% (441) |
| O que fazer sem a trava: Subir o stop | 0,000% (903) | −0,024% (1121) | 0,040% (300) |
| O que fazer (tela, com trava): Aguardar | 0,001% (1825) | −0,005% (2243) | −0,024% (608) |
| O que fazer (tela, com trava): Aguardar o recuo | 0,039% (533) | −0,005% (709) | 0,048% (293) |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | 0,091% (232) | 0,083% (318) | −0,126% (138) |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | −0,027% (288) | 0,069% (585) | 0,012% (138) |
| O que fazer (tela, com trava): Bom ponto de entrada | −0,048% (624) | −0,027% (731) | −0,083% (289) |
| O que fazer (tela, com trava): Comprar no recuo | −0,011% (208) | −0,038% (296) | 0,030% (161) |
| O que fazer (tela, com trava): Comprar: alta confirmada | −0,004% (1152) | −0,026% (1326) | −0,020% (548) |
| O que fazer (tela, com trava): Entrar ou recompor | 0,038% (395) | 0,019% (718) | −0,034% (188) |
| O que fazer (tela, com trava): Manter | 0,040% (2959) | 0,004% (3949) | −0,009% (1605) |
| O que fazer (tela, com trava): Não comprar | 0,023% (2273) | −0,017% (2999) | 0,024% (1292) |
| O que fazer (tela, com trava): Não comprar agora | −0,026% (744) | −0,000% (814) | −0,183% (221) |
| O que fazer (tela, com trava): Reduzir no repique | 0,070% (687) | 0,078% (985) | 0,035% (433) |
| O que fazer (tela, com trava): Reduzir posição | 0,045% (1120) | 0,045% (1631) | −0,035% (441) |
| O que fazer (tela, com trava): Subir o stop | 0,000% (903) | −0,024% (1121) | 0,040% (300) |
| todoD: Aguardar | 0,085% (379) | −0,023% (414) | −0,111% (111) |
| todoD: Aguardar o recuo | 0,066% (139) | 0,075% (171) | 0,177% (84) |
| todoD: Aguardar: esticado, espere recuo | 0,091% (232) | 0,083% (318) | −0,126% (138) |
| todoD: Aguardar: faixa de baixa | 0,035% (26) | 0,123% (31) | 0,057% (21) |
| todoD: Aguardar: preço caindo agora | 0,018% (31) | 0,171% (43) | 0,225% (13) |
| todoD: Aguardar: tendência curta de baixa | −0,175% (9) | −0,029% (13) | −0,027% (7) |
| todoD: Bom ponto de entrada | −0,023% (118) | 0,045% (145) | −0,136% (65) |
| todoD: Comprar no recuo | 0,252% (46) | 0,089% (48) | 0,110% (37) |
| todoD: Comprar: recuo na alta | −0,038% (171) | 0,010% (236) | −0,010% (114) |
| todoD: Entrar ou recompor | 0,082% (99) | 0,130% (170) | −0,012% (81) |
| todoD: Manter | 0,042% (641) | 0,055% (842) | −0,005% (342) |
| todoD: Não comprar | 0,062% (663) | −0,053% (800) | −0,012% (302) |
| todoD: Não comprar agora | −0,080% (194) | 0,091% (226) | −0,106% (64) |
| Trava do preço: compra que a trava virou Aguardar | 0,019% (502) | 0,071% (869) | −0,072% (265) |

## Atraso

Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.

| Indicação | Sessão | n | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE | MAE | Tardio |
|---|---|---|---|---|---|---|---|---|
| Entrada ✅: sim | todas | 5462 | 86% | 10 | 50 | 3,21 | 4,15 | 43% |
| Entrada ✅: sim | pré | 1997 | 96% | 15 | 65 | 4,26 | 5,14 | 47% |
| Entrada ✅: sim | pregão | 2376 | 90% | 10 | 45 | 2,80 | 3,90 | 44% |
| Entrada ✅: sim | pós | 1089 | 58% | 15 | 25 | 2,10 | 2,82 | 33% |
| Divergência hot: sim | todas | 4316 | 86% | 10 | 45 | 2,77 | 3,08 | 31% |
| Divergência hot: sim | pré | 1606 | 95% | 15 | 60 | 3,25 | 3,58 | 34% |
| Divergência hot: sim | pregão | 1927 | 89% | 10 | 40 | 2,59 | 2,85 | 31% |
| Divergência hot: sim | pós | 783 | 61% | 15 | 30 | 2,18 | 2,61 | 26% |
| Estado: Correção | todas | 4075 | 87% | 10 | 50 | 3,58 | 3,27 | 26% |
| Estado: Correção | pré | 1238 | 97% | 10 | 70 | 4,74 | 4,38 | 30% |
| Estado: Correção | pregão | 1901 | 90% | 10 | 50 | 3,26 | 2,93 | 27% |
| Estado: Correção | pós | 936 | 68% | 10 | 30 | 2,66 | 2,45 | 20% |
| Estado: Deterioração | todas | 4440 | 90% | 10 | 55 | 3,57 | 3,25 | 20% |
| Estado: Deterioração | pré | 1704 | 97% | 10 | 70 | 4,49 | 4,18 | 22% |
| Estado: Deterioração | pregão | 2114 | 90% | 10 | 55 | 2,96 | 2,61 | 20% |
| Estado: Deterioração | pós | 622 | 73% | 10 | 30 | 3,10 | 2,88 | 17% |
| Estado: Normalização | todas | 10698 | 88% | 10 | 55 | 3,36 | 2,97 | 17% |
| Estado: Normalização | pré | 3352 | 97% | 15 | 70 | 3,79 | 3,54 | 20% |
| Estado: Normalização | pregão | 5094 | 90% | 10 | 55 | 3,10 | 2,60 | 17% |
| Estado: Normalização | pós | 2252 | 70% | 15 | 30 | 3,29 | 2,94 | 12% |
| Estado: Recuperação | todas | 1981 | 83% | 15 | 45 | 3,13 | 3,86 | 16% |
| Estado: Recuperação | pré | 544 | 94% | 10 | 65 | 4,61 | 5,54 | 17% |
| Estado: Recuperação | pregão | 876 | 90% | 10 | 50 | 2,74 | 3,24 | 18% |
| Estado: Recuperação | pós | 561 | 62% | 15 | 30 | 2,27 | 3,19 | 11% |
| Estado: Retomada | todas | 4743 | 89% | 10 | 50 | 3,26 | 3,64 | 23% |
| Estado: Retomada | pré | 1416 | 96% | 10 | 70 | 4,63 | 5,21 | 24% |
| Estado: Retomada | pregão | 2607 | 89% | 10 | 45 | 2,68 | 3,14 | 22% |
| Estado: Retomada | pós | 720 | 74% | 10 | 20 | 2,66 | 2,32 | 24% |
| Estado: Possível reversão | todas | 1380 | 92% | 10 | 50 | 2,88 | 2,72 | 32% |
| Estado: Possível reversão | pré | 575 | 97% | 20 | 65 | 3,10 | 2,87 | 34% |
| Estado: Possível reversão | pregão | 624 | 93% | 5 | 45 | 2,78 | 2,64 | 29% |
| Estado: Possível reversão | pós | 181 | 74% | 10 | 30 | 2,52 | 2,53 | 34% |
| O que fazer sem a trava: Bom ponto de entrada | todas | 3311 | 86% | 10 | 45 | 3,33 | 4,38 | 43% |
| O que fazer sem a trava: Bom ponto de entrada | pré | 1182 | 96% | 10 | 60 | 4,33 | 5,37 | 45% |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 1463 | 91% | 10 | 45 | 2,94 | 3,99 | 45% |
| O que fazer sem a trava: Bom ponto de entrada | pós | 666 | 60% | 15 | 25 | 2,36 | 3,45 | 34% |
| O que fazer sem a trava: Comprar no recuo | todas | 945 | 83% | 10 | 45 | 3,28 | 4,68 | 10% |
| O que fazer sem a trava: Comprar no recuo | pré | 282 | 96% | 10 | 65 | 4,78 | 5,50 | 11% |
| O que fazer sem a trava: Comprar no recuo | pregão | 407 | 89% | 10 | 45 | 2,99 | 4,15 | 13% |
| O que fazer sem a trava: Comprar no recuo | pós | 256 | 59% | 10 | 30 | 2,04 | 4,60 | 5% |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 4115 | 86% | 10 | 45 | 3,09 | 3,40 | 32% |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 1524 | 94% | 15 | 65 | 3,60 | 4,17 | 35% |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 1785 | 89% | 10 | 40 | 2,81 | 3,25 | 33% |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 806 | 62% | 15 | 35 | 2,76 | 2,24 | 26% |
| O que fazer sem a trava: Entrar ou recompor | todas | 2011 | 87% | 10 | 50 | 2,98 | 4,17 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pré | 593 | 95% | 15 | 65 | 4,65 | 5,57 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pregão | 1079 | 88% | 10 | 50 | 2,42 | 3,91 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pós | 339 | 71% | 10 | 20 | 1,77 | 2,55 | 47% |
| O que fazer sem a trava: Reduzir no repique | todas | 2651 | 88% | 10 | 50 | 3,27 | 3,15 | 10% |
| O que fazer sem a trava: Reduzir no repique | pré | 808 | 97% | 10 | 70 | 4,25 | 4,01 | 8% |
| O que fazer sem a trava: Reduzir no repique | pregão | 1238 | 90% | 10 | 50 | 3,05 | 2,94 | 11% |
| O que fazer sem a trava: Reduzir no repique | pós | 605 | 73% | 10 | 35 | 2,35 | 2,37 | 8% |
| O que fazer sem a trava: Reduzir posição | todas | 4062 | 90% | 10 | 55 | 3,18 | 3,17 | 45% |
| O que fazer sem a trava: Reduzir posição | pré | 1362 | 98% | 15 | 75 | 4,24 | 3,90 | 47% |
| O que fazer sem a trava: Reduzir posição | pregão | 2112 | 91% | 10 | 50 | 2,71 | 2,72 | 43% |
| O que fazer sem a trava: Reduzir posição | pós | 588 | 71% | 10 | 30 | 2,41 | 3,06 | 47% |
| O que fazer sem a trava: Subir o stop | todas | 2791 | 90% | 10 | 55 | 3,54 | 3,30 | 33% |
| O que fazer sem a trava: Subir o stop | pré | 1063 | 98% | 10 | 65 | 4,62 | 4,29 | 36% |
| O que fazer sem a trava: Subir o stop | pregão | 1323 | 90% | 10 | 50 | 2,85 | 2,58 | 33% |
| O que fazer sem a trava: Subir o stop | pós | 405 | 68% | 10 | 25 | 2,91 | 3,03 | 24% |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 2857 | 85% | 10 | 45 | 3,32 | 4,45 | 37% |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 1019 | 95% | 10 | 60 | 4,22 | 5,42 | 40% |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 1242 | 90% | 10 | 40 | 2,96 | 4,16 | 39% |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 596 | 60% | 15 | 25 | 2,52 | 3,37 | 29% |
| O que fazer (tela, com trava): Comprar no recuo | todas | 931 | 83% | 10 | 45 | 3,28 | 4,74 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pré | 275 | 96% | 10 | 70 | 4,82 | 5,67 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 395 | 89% | 10 | 45 | 2,99 | 4,24 | 13% |
| O que fazer (tela, com trava): Comprar no recuo | pós | 261 | 61% | 10 | 30 | 2,04 | 4,53 | 4% |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 4638 | 86% | 10 | 45 | 3,01 | 3,25 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 1663 | 94% | 15 | 65 | 3,63 | 4,08 | 34% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 2064 | 89% | 10 | 45 | 2,67 | 3,02 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 911 | 62% | 15 | 35 | 2,63 | 2,22 | 25% |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 2008 | 87% | 10 | 50 | 3,16 | 4,04 | 41% |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 579 | 95% | 10 | 70 | 4,96 | 5,46 | 40% |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 1082 | 89% | 10 | 50 | 2,53 | 3,83 | 43% |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 347 | 69% | 10 | 25 | 2,07 | 2,22 | 35% |
| O que fazer (tela, com trava): Reduzir no repique | todas | 2651 | 88% | 10 | 50 | 3,27 | 3,15 | 10% |
| O que fazer (tela, com trava): Reduzir no repique | pré | 808 | 97% | 10 | 70 | 4,25 | 4,01 | 8% |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 1238 | 90% | 10 | 50 | 3,05 | 2,94 | 11% |
| O que fazer (tela, com trava): Reduzir no repique | pós | 605 | 73% | 10 | 35 | 2,35 | 2,37 | 8% |
| O que fazer (tela, com trava): Reduzir posição | todas | 4062 | 90% | 10 | 55 | 3,18 | 3,17 | 45% |
| O que fazer (tela, com trava): Reduzir posição | pré | 1362 | 98% | 15 | 75 | 4,24 | 3,90 | 47% |
| O que fazer (tela, com trava): Reduzir posição | pregão | 2112 | 91% | 10 | 50 | 2,71 | 2,72 | 43% |
| O que fazer (tela, com trava): Reduzir posição | pós | 588 | 71% | 10 | 30 | 2,41 | 3,06 | 47% |
| O que fazer (tela, com trava): Subir o stop | todas | 2791 | 90% | 10 | 55 | 3,54 | 3,30 | 33% |
| O que fazer (tela, com trava): Subir o stop | pré | 1063 | 98% | 10 | 65 | 4,62 | 4,29 | 36% |
| O que fazer (tela, com trava): Subir o stop | pregão | 1323 | 90% | 10 | 50 | 2,85 | 2,58 | 33% |
| O que fazer (tela, com trava): Subir o stop | pós | 405 | 68% | 10 | 25 | 2,91 | 3,03 | 24% |
| todoD: Bom ponto de entrada | todas | 525 | 90% | 10 | 55 | 2,68 | 4,01 | 30% |
| todoD: Bom ponto de entrada | pré | 182 | 97% | 15 | 70 | 3,64 | 6,24 | 36% |
| todoD: Bom ponto de entrada | pregão | 217 | 94% | 10 | 55 | 2,60 | 3,08 | 31% |
| todoD: Bom ponto de entrada | pós | 126 | 71% | 15 | 30 | 1,41 | 2,36 | 21% |
| todoD: Comprar no recuo | todas | 224 | 83% | 10 | 45 | 3,34 | 3,69 | 9% |
| todoD: Comprar no recuo | pré | 70 | 100% | 10 | 85 | 6,42 | 5,21 | 6% |
| todoD: Comprar no recuo | pregão | 75 | 92% | 10 | 40 | 2,20 | 3,18 | 16% |
| todoD: Comprar no recuo | pós | 79 | 61% | 10 | 35 | 1,57 | 2,75 | 5% |
| todoD: Comprar: recuo na alta | todas | 1143 | 85% | 10 | 50 | 3,00 | 3,44 | 7% |
| todoD: Comprar: recuo na alta | pré | 356 | 94% | 10 | 65 | 4,81 | 5,37 | 6% |
| todoD: Comprar: recuo na alta | pregão | 468 | 93% | 10 | 60 | 2,62 | 3,01 | 8% |
| todoD: Comprar: recuo na alta | pós | 319 | 63% | 10 | 25 | 1,50 | 1,88 | 6% |
| todoD: Entrar ou recompor | todas | 634 | 88% | 10 | 55 | 3,33 | 3,83 | 33% |
| todoD: Entrar ou recompor | pré | 173 | 95% | 10 | 70 | 5,16 | 6,65 | 28% |
| todoD: Entrar ou recompor | pregão | 301 | 94% | 10 | 60 | 3,00 | 3,02 | 41% |
| todoD: Entrar ou recompor | pós | 160 | 69% | 10 | 25 | 1,87 | 2,23 | 25% |
| Trava do preço: compra que a trava virou Aguardar | todas | 2437 | 89% | 10 | 50 | 2,73 | 3,04 | 39% |
| Trava do preço: compra que a trava virou Aguardar | pré | 725 | 96% | 10 | 65 | 4,11 | 4,48 | 44% |
| Trava do preço: compra que a trava virou Aguardar | pregão | 1277 | 91% | 10 | 50 | 2,25 | 2,53 | 34% |
| Trava do preço: compra que a trava virou Aguardar | pós | 435 | 71% | 10 | 25 | 1,84 | 2,13 | 44% |

## Incoerência: comprar com preço caindo

Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar "alta confirmada" com o preço caindo no pós). Excesso em 30 e 60 min.

| Indicação | Sessão | % incoerentes | Incoerentes 30 min | Coerentes 30 min | Incoerentes 60 min | Coerentes 60 min |
|---|---|---|---|---|---|---|
| O que fazer sem a trava: Bom ponto de entrada | todas | 4% | 0,070% (107, acerto 54%) | −0,021% (2006, acerto 45%) | 0,039% (77, acerto 60%) | −0,047% (1611, acerto 46%) |
| O que fazer sem a trava: Bom ponto de entrada | pré | 3% | −0,018% (25, acerto 52%) | −0,030% (697, acerto 46%) | 0,026% (17, acerto 71%) | −0,069% (582, acerto 45%) |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 5% | 0,114% (62, acerto 56%) | 0,005% (934, acerto 47%) | 0,016% (54, acerto 56%) | −0,017% (768, acerto 50%) |
| O que fazer sem a trava: Bom ponto de entrada | pós | 5% | 0,036% (23, acerto 48%) | −0,062% (402, acerto 36%) | 0,002% (15, acerto 47%) | −0,079% (295, acerto 39%) |
| O que fazer sem a trava: Comprar no recuo | todas | 10% | −0,045% (74, acerto 58%) | 0,010% (679, acerto 49%) | −0,109% (68, acerto 47%) | 0,004% (596, acerto 47%) |
| O que fazer sem a trava: Comprar no recuo | pré | 14% | −0,042% (34, acerto 56%) | 0,090% (188, acerto 53%) | −0,215% (34, acerto 41%) | 0,050% (167, acerto 46%) |
| O que fazer sem a trava: Comprar no recuo | pregão | 9% | −0,087% (32, acerto 53%) | −0,024% (303, acerto 47%) | −0,020% (30, acerto 47%) | −0,034% (274, acerto 47%) |
| O que fazer sem a trava: Comprar no recuo | pós | 6% | 0,103% (9, acerto 89%) | −0,017% (188, acerto 48%) | 0,067% (5, acerto 80%) | 0,020% (155, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 9% | 0,080% (302, acerto 54%) | −0,007% (2811, acerto 48%) | 0,078% (234, acerto 49%) | −0,029% (2338, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 10% | 0,084% (108, acerto 48%) | 0,018% (934, acerto 48%) | −0,052% (93, acerto 42%) | 0,018% (771, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 10% | 0,085% (157, acerto 55%) | −0,020% (1311, acerto 49%) | 0,159% (121, acerto 50%) | −0,058% (1135, acerto 48%) |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 6% | 0,074% (39, acerto 67%) | −0,022% (586, acerto 44%) | 0,136% (31, acerto 65%) | −0,002% (477, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | todas | 6% | −0,048% (81, acerto 52%) | −0,019% (1522, acerto 47%) | −0,007% (68, acerto 53%) | −0,001% (1256, acerto 47%) |
| O que fazer sem a trava: Entrar ou recompor | pré | 5% | −0,052% (20, acerto 50%) | 0,006% (439, acerto 47%) | 0,016% (19, acerto 53%) | 0,036% (373, acerto 44%) |
| O que fazer sem a trava: Entrar ou recompor | pregão | 6% | −0,003% (56, acerto 48%) | −0,011% (853, acerto 49%) | 0,032% (50, acerto 46%) | 0,010% (714, acerto 51%) |
| O que fazer sem a trava: Entrar ou recompor | pós | 6% | −0,386% (10, acerto 60%) | −0,086% (244, acerto 41%) | −0,628% (7, acerto 71%) | −0,101% (195, acerto 41%) |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 5% | 0,025% (102, acerto 54%) | −0,030% (1786, acerto 44%) | 0,014% (78, acerto 55%) | −0,050% (1441, acerto 46%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 3% | −0,018% (25, acerto 52%) | −0,040% (619, acerto 45%) | 0,014% (20, acerto 60%) | −0,072% (521, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 5% | 0,037% (55, acerto 56%) | −0,008% (825, acerto 45%) | −0,019% (47, acerto 53%) | −0,028% (684, acerto 48%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 5% | 0,034% (24, acerto 46%) | −0,058% (366, acerto 37%) | −0,028% (18, acerto 44%) | −0,087% (269, acerto 42%) |
| O que fazer (tela, com trava): Comprar no recuo | todas | 9% | −0,004% (67, acerto 58%) | 0,003% (672, acerto 49%) | −0,076% (58, acerto 47%) | −0,002% (587, acerto 47%) |
| O que fazer (tela, com trava): Comprar no recuo | pré | 13% | 0,013% (30, acerto 57%) | 0,067% (184, acerto 52%) | −0,160% (29, acerto 38%) | 0,027% (163, acerto 46%) |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 7% | −0,057% (26, acerto 54%) | −0,029% (303, acerto 47%) | −0,010% (24, acerto 50%) | −0,041% (272, acerto 47%) |
| O que fazer (tela, com trava): Comprar no recuo | pós | 7% | 0,073% (12, acerto 75%) | −0,008% (186, acerto 49%) | 0,044% (6, acerto 67%) | 0,029% (155, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 12% | 0,061% (401, acerto 54%) | −0,003% (2985, acerto 48%) | 0,070% (284, acerto 48%) | −0,026% (2428, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 12% | 0,025% (130, acerto 48%) | 0,023% (991, acerto 48%) | −0,100% (102, acerto 40%) | 0,006% (800, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 14% | 0,083% (216, acerto 56%) | −0,003% (1397, acerto 49%) | 0,135% (150, acerto 47%) | −0,046% (1176, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 8% | 0,068% (57, acerto 61%) | −0,039% (623, acerto 43%) | 0,026% (48, acerto 60%) | −0,024% (499, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 6% | 0,049% (74, acerto 54%) | −0,015% (1456, acerto 48%) | 0,070% (60, acerto 60%) | 0,013% (1187, acerto 48%) |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 6% | 0,036% (18, acerto 50%) | −0,016% (423, acerto 48%) | 0,100% (14, acerto 64%) | 0,034% (361, acerto 44%) |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 6% | 0,066% (47, acerto 53%) | −0,013% (822, acerto 49%) | 0,044% (42, acerto 50%) | 0,018% (676, acerto 51%) |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 8% | 0,057% (15, acerto 60%) | −0,028% (225, acerto 44%) | 0,146% (10, acerto 80%) | −0,044% (178, acerto 43%) |
| O que fazer sem a trava: Reduzir no repique | todas | 65% | 0,049% (1504, acerto 56%) | 0,034% (774, acerto 51%) | 0,065% (1342, acerto 55%) | 0,080% (610, acerto 55%) |
| O que fazer sem a trava: Reduzir no repique | pré | 73% | 0,040% (474, acerto 56%) | −0,029% (165, acerto 47%) | 0,092% (429, acerto 56%) | 0,019% (142, acerto 55%) |
| O que fazer sem a trava: Reduzir no repique | pregão | 64% | 0,079% (739, acerto 57%) | 0,078% (400, acerto 54%) | 0,054% (667, acerto 53%) | 0,130% (318, acerto 58%) |
| O que fazer sem a trava: Reduzir no repique | pós | 57% | −0,007% (297, acerto 54%) | −0,003% (213, acerto 49%) | 0,053% (266, acerto 58%) | 0,008% (166, acerto 51%) |
| O que fazer sem a trava: Reduzir posição | todas | 9% | 0,010% (293, acerto 52%) | 0,021% (3207, acerto 52%) | 0,059% (261, acerto 52%) | 0,046% (2679, acerto 52%) |
| O que fazer sem a trava: Reduzir posição | pré | 8% | 0,126% (77, acerto 61%) | 0,015% (1010, acerto 52%) | 0,182% (73, acerto 62%) | 0,065% (870, acerto 54%) |
| O que fazer sem a trava: Reduzir posição | pregão | 11% | −0,106% (184, acerto 49%) | 0,032% (1734, acerto 53%) | 0,060% (176, acerto 50%) | 0,043% (1455, acerto 52%) |
| O que fazer sem a trava: Reduzir posição | pós | 6% | 0,313% (34, acerto 47%) | −0,001% (480, acerto 47%) | −0,183% (31, acerto 39%) | −0,024% (410, acerto 44%) |
| O que fazer sem a trava: Subir o stop | todas | 15% | 0,109% (379, acerto 56%) | −0,033% (2082, acerto 46%) | 0,121% (361, acerto 57%) | −0,039% (1898, acerto 47%) |
| O que fazer sem a trava: Subir o stop | pré | 15% | 0,038% (149, acerto 50%) | −0,026% (776, acerto 52%) | 0,038% (145, acerto 57%) | −0,011% (722, acerto 52%) |
| O que fazer sem a trava: Subir o stop | pregão | 15% | 0,111% (195, acerto 54%) | −0,033% (1011, acerto 43%) | 0,100% (187, acerto 51%) | −0,048% (934, acerto 46%) |
| O que fazer sem a trava: Subir o stop | pós | 12% | 0,540% (39, acerto 90%) | −0,042% (305, acerto 40%) | 0,670% (34, acerto 88%) | −0,041% (266, acerto 42%) |
| O que fazer (tela, com trava): Reduzir no repique | todas | 65% | 0,049% (1504, acerto 56%) | 0,034% (774, acerto 51%) | 0,065% (1342, acerto 55%) | 0,080% (610, acerto 55%) |
| O que fazer (tela, com trava): Reduzir no repique | pré | 73% | 0,040% (474, acerto 56%) | −0,029% (165, acerto 47%) | 0,092% (429, acerto 56%) | 0,019% (142, acerto 55%) |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 64% | 0,079% (739, acerto 57%) | 0,078% (400, acerto 54%) | 0,054% (667, acerto 53%) | 0,130% (318, acerto 58%) |
| O que fazer (tela, com trava): Reduzir no repique | pós | 57% | −0,007% (297, acerto 54%) | −0,003% (213, acerto 49%) | 0,053% (266, acerto 58%) | 0,008% (166, acerto 51%) |
| O que fazer (tela, com trava): Reduzir posição | todas | 9% | 0,010% (293, acerto 52%) | 0,021% (3207, acerto 52%) | 0,059% (261, acerto 52%) | 0,046% (2679, acerto 52%) |
| O que fazer (tela, com trava): Reduzir posição | pré | 8% | 0,126% (77, acerto 61%) | 0,015% (1010, acerto 52%) | 0,182% (73, acerto 62%) | 0,065% (870, acerto 54%) |
| O que fazer (tela, com trava): Reduzir posição | pregão | 11% | −0,106% (184, acerto 49%) | 0,032% (1734, acerto 53%) | 0,060% (176, acerto 50%) | 0,043% (1455, acerto 52%) |
| O que fazer (tela, com trava): Reduzir posição | pós | 6% | 0,313% (34, acerto 47%) | −0,001% (480, acerto 47%) | −0,183% (31, acerto 39%) | −0,024% (410, acerto 44%) |
| O que fazer (tela, com trava): Subir o stop | todas | 15% | 0,109% (379, acerto 56%) | −0,033% (2082, acerto 46%) | 0,121% (361, acerto 57%) | −0,039% (1898, acerto 47%) |
| O que fazer (tela, com trava): Subir o stop | pré | 15% | 0,038% (149, acerto 50%) | −0,026% (776, acerto 52%) | 0,038% (145, acerto 57%) | −0,011% (722, acerto 52%) |
| O que fazer (tela, com trava): Subir o stop | pregão | 15% | 0,111% (195, acerto 54%) | −0,033% (1011, acerto 43%) | 0,100% (187, acerto 51%) | −0,048% (934, acerto 46%) |
| O que fazer (tela, com trava): Subir o stop | pós | 12% | 0,540% (39, acerto 90%) | −0,042% (305, acerto 40%) | 0,670% (34, acerto 88%) | −0,041% (266, acerto 42%) |
| Entrada ✅: sim | todas | 4% | −0,020% (157, acerto 50%) | −0,013% (3259, acerto 45%) | −0,031% (114, acerto 56%) | −0,032% (2545, acerto 47%) |
| Entrada ✅: sim | pré | 3% | −0,022% (38, acerto 47%) | −0,010% (1152, acerto 48%) | 0,046% (29, acerto 66%) | −0,039% (916, acerto 48%) |
| Entrada ✅: sim | pregão | 4% | −0,046% (90, acerto 52%) | −0,000% (1494, acerto 46%) | −0,104% (74, acerto 51%) | −0,019% (1221, acerto 49%) |
| Entrada ✅: sim | pós | 4% | 0,062% (31, acerto 48%) | −0,053% (662, acerto 35%) | 0,034% (21, acerto 48%) | −0,064% (479, acerto 40%) |
| Divergência hot: sim | todas | 15% | 0,072% (535, acerto 50%) | −0,023% (3084, acerto 48%) | −0,005% (480, acerto 46%) | −0,060% (2808, acerto 48%) |
| Divergência hot: sim | pré | 13% | 0,103% (148, acerto 53%) | 0,013% (967, acerto 47%) | −0,005% (133, acerto 44%) | −0,063% (881, acerto 47%) |
| Divergência hot: sim | pregão | 18% | 0,082% (324, acerto 49%) | −0,038% (1508, acerto 49%) | 0,023% (310, acerto 47%) | −0,074% (1420, acerto 49%) |
| Divergência hot: sim | pós | 10% | −0,035% (69, acerto 48%) | −0,045% (627, acerto 45%) | −0,063% (61, acerto 48%) | −0,040% (559, acerto 45%) |

## O que NÃO foi testado

- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.
- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.
- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).
- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.
- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.
- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).
