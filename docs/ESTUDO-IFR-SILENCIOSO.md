# Estudo silencioso do IFR inteligente (modo sombra)

Gerado em 2026-12-18 por `scripts/rsi-silent-study.mjs` (resumo em `data/rsi-silent-study.json`, registros em `data/rsi-silent-journal.json`). Não muda tela, aviso nem regra.

## Conclusão

- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho.
- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): 1325 compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min 0,054% e em 60 min 0,053% (negativo = a trava evitou perda).
- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes 523 com excesso médio 0,044% × coerentes 6005 com −0,014%.
- **Instabilidade**: o "O que fazer" troca 41,2 vezes por ativo por pregão (pré 14,2, pregão 19,4, pós 7,6); cada indicação dura em mediana 15 min e 44% duram 10 min ou menos.
- **Atraso — Entrada ✅: sim**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,27 ATR e a maior queda 4,23 ATR.
- **Atraso — O que fazer sem a trava: Bom ponto de entrada**: 42% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,50 ATR e a maior queda 4,61 ATR.
- **Atraso — O que fazer sem a trava: Comprar: alta confirmada**: 32% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,09 ATR e a maior queda 3,40 ATR.
- Custo de ida e volta usado: 0,193% (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).

## Dados e regras

- Fonte: Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=10d nesta rodada). Período 2026-09-23 a 2026-12-17 (60 pregões completos, com pré e pós); validação de 2026-11-18 em diante.
- Ativos (20): AAPL, AMD, AMZN, ARKK, GLD, IWM, META, MSFT, NVDA, QQQ, SMH, SOXL, SPY, SQQQ, TLT, TQQQ, TSLA, XLE, XLF, XLK. Registros (barras em que algo mudou na tela): 60357. Testes (Bonferroni): 870.
- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.

## Por variável (todas as sessões)

Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).

| Indicação | Dir. | n | 15 min | 30 min | 60 min | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito |
|---|---|---|---|---|---|---|---|---|---|---|
| Composto: 25 a 50 | ↑ | 7834 | −0,011% | −0,017% | −0,028% | −0,033% | −0,222% | 47% | 1,000 | reprovado |
| Composto: −25 a 25 | info | 39122 | 0,002% | 0,006% | 0,004% | 0,001% | −0,073% | 48% | – | info |
| Composto: −50 a −25 | ↓ | 6324 | 0,017% | 0,034% | 0,042% | 0,072% | 0,153% | 53% | 1,000 | reprovado |
| Composto: ≤ −50 | ↓ | 3080 | −0,013% | 0,011% | 0,003% | 0,065% | 0,059% | 51% | 1,000 | reprovado |
| Composto: ≥ 50 | ↑ | 3997 | 0,007% | 0,026% | 0,010% | 0,029% | 0,061% | 47% | 1,000 | reprovado |
| Correção: 30–50 | contra/a favor do lado | 3840 | −0,038% | −0,068% | −0,077% | −0,064% | −0,017% | 46% | 1,000 | reprovado |
| Correção: 50–70 | contra/a favor do lado | 107 | −0,066% | −0,025% | −0,074% | −0,100% | 0,147% | 48% | 1,000 | reprovado |
| Correção: < 30 | contra/a favor do lado | 56410 | 0,001% | −0,004% | −0,002% | 0,006% | 0,106% | 51% | 1,000 | reprovado |
| Entrada ✅: sim | ↑ | 4620 | −0,012% | −0,018% | −0,033% | −0,051% | −0,102% | 46% | 1,000 | reprovado |
| Exaustão: 30–50 | contra/a favor do lado | 3495 | 0,022% | 0,045% | 0,060% | 0,067% | 0,158% | 52% | 1,000 | reprovado |
| Exaustão: 50–70 | contra/a favor do lado | 119 | 0,027% | −0,031% | 0,028% | 0,002% | −0,132% | 45% | 1,000 | reprovado |
| Exaustão: < 30 | contra/a favor do lado | 56742 | 0,002% | −0,002% | 0,005% | 0,010% | 0,109% | 51% | 1,000 | reprovado |
| Divergência hot: sim | ↑ | 3888 | −0,001% | −0,005% | −0,046% | −0,023% | −0,137% | 47% | 1,000 | reprovado |
| Momento: 25 a 50 | ↑ | 11895 | −0,012% | −0,013% | −0,009% | −0,008% | −0,096% | 46% | 1,000 | reprovado |
| Momento: −25 a 25 | info | 29478 | 0,001% | 0,001% | 0,006% | 0,017% | −0,126% | 48% | – | info |
| Momento: −50 a −25 | ↓ | 9379 | −0,013% | −0,012% | 0,001% | 0,021% | 0,098% | 50% | 1,000 | reprovado |
| Momento: ≤ −50 | ↓ | 4110 | −0,031% | −0,039% | −0,035% | −0,011% | 0,108% | 49% | 1,000 | reprovado |
| Momento: ≥ 50 | ↑ | 5495 | −0,035% | −0,029% | −0,076% | −0,054% | −0,035% | 44% | 1,000 | reprovado |
| Tendência: 25 a 50 | ↑ | 4822 | 0,006% | −0,009% | −0,011% | −0,005% | −0,107% | 48% | 1,000 | reprovado |
| Tendência: −25 a 25 | info | 32427 | −0,001% | 0,007% | 0,002% | −0,003% | −0,044% | 48% | – | info |
| Tendência: −50 a −25 | ↓ | 3313 | 0,009% | −0,003% | 0,001% | −0,005% | 0,098% | 52% | 1,000 | reprovado |
| Tendência: ≤ −50 | ↓ | 9364 | 0,012% | 0,033% | 0,045% | 0,065% | 0,159% | 53% | 1,000 | reprovado |
| Tendência: ≥ 50 | ↑ | 10431 | 0,002% | 0,003% | 0,010% | 0,007% | −0,014% | 47% | 1,000 | reprovado |
| Estado: Atenção | info | 2845 | −0,004% | 0,001% | −0,009% | 0,007% | −0,031% | 47% | – | info |
| Estado: Correção | contra/a favor do lado | 3567 | 0,013% | 0,011% | 0,032% | 0,040% | 0,103% | 52% | 1,000 | reprovado |
| Estado: Deterioração | contra/a favor do lado | 3939 | 0,004% | −0,011% | −0,011% | 0,028% | 0,153% | 51% | 1,000 | reprovado |
| Estado: Normal | info | 10060 | 0,003% | 0,002% | −0,008% | −0,012% | −0,106% | 48% | – | info |
| Estado: Normalização | contra/a favor do lado | 9657 | 0,012% | 0,004% | −0,015% | −0,014% | 0,109% | 50% | 1,000 | reprovado |
| Estado: Recuperação | contra/a favor do lado | 1731 | −0,025% | −0,023% | −0,019% | −0,012% | 0,011% | 46% | 1,000 | reprovado |
| Estado: Retomada | contra/a favor do lado | 4113 | 0,002% | −0,019% | −0,033% | −0,068% | −0,137% | 46% | 1,000 | reprovado |
| Estado: Possível reversão | contra/a favor do lado | 1227 | −0,001% | −0,005% | −0,005% | −0,017% | 0,012% | 52% | 1,000 | reprovado |
| O que fazer sem a trava: Aguardar | info | 5488 | −0,002% | 0,006% | 0,002% | −0,021% | −0,176% | 47% | – | info |
| O que fazer sem a trava: Aguardar o recuo | info | 1719 | −0,003% | 0,014% | 0,006% | −0,022% | 0,024% | 50% | – | info |
| O que fazer sem a trava: Bom ponto de entrada | ↑ | 2469 | −0,014% | −0,028% | −0,052% | −0,054% | −0,114% | 45% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar no recuo | ↑ | 740 | 0,000% | −0,009% | −0,027% | −0,004% | 0,155% | 45% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar: alta confirmada | ↑ | 4115 | −0,008% | 0,004% | −0,013% | 0,013% | 0,062% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Entrar ou recompor | ↑ | 1505 | −0,024% | −0,014% | 0,001% | 0,014% | 0,065% | 46% | 1,000 | reprovado |
| O que fazer sem a trava: Manter | info | 11911 | −0,005% | −0,011% | 0,014% | 0,010% | −0,120% | 48% | – | info |
| O que fazer sem a trava: Não comprar | info | 8996 | 0,004% | 0,018% | 0,003% | 0,001% | −0,100% | 48% | – | info |
| O que fazer sem a trava: Não comprar agora | info | 1989 | −0,023% | −0,021% | −0,031% | −0,044% | 0,012% | 47% | – | info |
| O que fazer sem a trava: Reduzir no repique | ↓ | 2408 | 0,022% | 0,037% | 0,066% | 0,057% | 0,140% | 55% | 1,000 | reprovado |
| O que fazer sem a trava: Reduzir posição | ↓ | 3640 | −0,014% | 0,019% | 0,041% | 0,053% | 0,259% | 52% | 1,000 | reprovado |
| O que fazer sem a trava: Subir o stop | ↓ | 2462 | −0,008% | −0,015% | −0,017% | −0,053% | −0,066% | 50% | 1,000 | reprovado |
| O que fazer (tela, com trava): Aguardar | info | 5488 | −0,002% | 0,006% | 0,002% | −0,021% | −0,176% | 47% | – | info |
| O que fazer (tela, com trava): Aguardar o recuo | info | 1719 | −0,003% | 0,014% | 0,006% | −0,022% | 0,024% | 50% | – | info |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | info | 303 | 0,044% | 0,115% | 0,137% | 0,206% | 0,429% | 51% | – | info |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | info | 1300 | 0,050% | 0,049% | 0,033% | 0,078% | 0,104% | 51% | – | info |
| O que fazer (tela, com trava): Bom ponto de entrada | ↑ | 2327 | −0,015% | −0,038% | −0,060% | −0,075% | −0,108% | 44% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar no recuo | ↑ | 723 | 0,006% | −0,011% | −0,030% | −0,032% | 0,129% | 44% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar: alta confirmada | ↑ | 4638 | −0,010% | 0,008% | −0,010% | 0,024% | 0,062% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Entrar ou recompor | ↑ | 1517 | −0,021% | −0,016% | 0,013% | 0,047% | 0,164% | 46% | 1,000 | reprovado |
| O que fazer (tela, com trava): Manter | info | 11911 | −0,005% | −0,011% | 0,014% | 0,010% | −0,120% | 48% | – | info |
| O que fazer (tela, com trava): Não comprar | info | 8996 | 0,004% | 0,018% | 0,003% | 0,001% | −0,100% | 48% | – | info |
| O que fazer (tela, com trava): Não comprar agora | info | 1989 | −0,023% | −0,021% | −0,031% | −0,044% | 0,012% | 47% | – | info |
| O que fazer (tela, com trava): Reduzir no repique | ↓ | 2408 | 0,022% | 0,037% | 0,066% | 0,057% | 0,140% | 55% | 1,000 | reprovado |
| O que fazer (tela, com trava): Reduzir posição | ↓ | 3640 | −0,014% | 0,019% | 0,041% | 0,053% | 0,259% | 52% | 1,000 | reprovado |
| O que fazer (tela, com trava): Subir o stop | ↓ | 2462 | −0,008% | −0,015% | −0,017% | −0,053% | −0,066% | 50% | 1,000 | reprovado |
| todoD: Aguardar | info | 608 | 0,002% | 0,005% | 0,009% | −0,042% | −0,348% | 45% | – | info |
| todoD: Aguardar o recuo | info | 187 | −0,013% | 0,021% | 0,046% | 0,040% | 0,479% | 55% | – | info |
| todoD: Aguardar: esticado, espere recuo | info | 303 | 0,044% | 0,115% | 0,137% | 0,206% | 0,429% | 51% | – | info |
| todoD: Aguardar: faixa de baixa | info | 44 | −0,045% | 0,087% | 0,044% | −0,025% | −0,530% | 45% | – | info |
| todoD: Aguardar: preço caindo agora | info | 52 | −0,037% | 0,112% | 0,010% | 0,381% | 0,955% | 56% | – | info |
| todoD: Aguardar: tendência curta de baixa | info | 12 | −0,074% | −0,127% | −0,120% | −0,275% | −0,556% | 33% | – | info |
| todoD: Bom ponto de entrada | ↑ | 129 | −0,132% | −0,211% | −0,152% | −0,220% | 0,927% | 45% | 1,000 | reprovado |
| todoD: Comprar no recuo | ↑ | 37 | 0,197% | 0,304% | 0,364% | 0,298% | 0,427% | 36% | 1,000 | reprovado |
| todoD: Comprar: recuo na alta | ↑ | 274 | 0,002% | −0,064% | −0,176% | −0,210% | −0,120% | 41% | 1,000 | reprovado |
| todoD: Entrar ou recompor | ↑ | 161 | 0,006% | 0,058% | 0,137% | 0,459% | 1,396% | 54% | 1,000 | reprovado |
| todoD: Manter | info | 1328 | −0,007% | −0,003% | 0,019% | 0,067% | 0,060% | 48% | – | info |
| todoD: Não comprar | info | 1416 | 0,011% | 0,018% | −0,025% | 0,017% | 0,133% | 48% | – | info |
| todoD: Não comprar agora | info | 280 | −0,005% | 0,053% | 0,005% | −0,076% | 0,402% | 46% | – | info |
| Trava do preço: compra que a trava virou Aguardar | ↑ | 1603 | 0,047% | 0,054% | 0,053% | 0,101% | 0,119% | 51% | 1,000 | reprovado |

## Por sessão (60 min, excesso e n)

| Indicação | Pré | Pregão | Pós |
|---|---|---|---|
| Composto: 25 a 50 | 0,013% (1049) | −0,031% (1368) | −0,144% (439) |
| Composto: −25 a 25 | 0,027% (3722) | −0,018% (4581) | 0,014% (2081) |
| Composto: −50 a −25 | 0,001% (1034) | 0,095% (1498) | −0,024% (546) |
| Composto: ≤ −50 | −0,036% (522) | 0,041% (841) | −0,017% (237) |
| Composto: ≥ 50 | 0,032% (700) | 0,008% (771) | −0,125% (161) |
| Correção: 30–50 | −0,034% (395) | −0,053% (1246) | −0,182% (481) |
| Correção: 50–70 | 0,185% (6) | 0,004% (56) | −0,310% (25) |
| Correção: < 30 | −0,016% (5160) | 0,019% (6333) | −0,016% (2644) |
| Entrada ✅: sim | −0,012% (958) | −0,050% (1102) | −0,064% (410) |
| Exaustão: 30–50 | 0,022% (747) | 0,098% (1100) | 0,088% (262) |
| Exaustão: 50–70 | −0,086% (36) | 0,161% (66) | −0,547% (8) |
| Exaustão: < 30 | −0,017% (5083) | 0,021% (6393) | −0,010% (2758) |
| Divergência hot: sim | −0,033% (1339) | −0,058% (1552) | −0,049% (544) |
| Momento: 25 a 50 | 0,014% (2334) | −0,039% (2880) | −0,001% (1012) |
| Momento: −25 a 25 | 0,021% (3807) | −0,010% (5010) | −0,003% (2255) |
| Momento: −50 a −25 | −0,029% (2038) | 0,027% (2752) | −0,025% (981) |
| Momento: ≤ −50 | −0,053% (1201) | 0,015% (1370) | −0,132% (416) |
| Momento: ≥ 50 | −0,008% (1483) | −0,064% (1548) | −0,271% (457) |
| Tendência: 25 a 50 | 0,042% (612) | −0,049% (810) | −0,019% (272) |
| Tendência: −25 a 25 | 0,025% (3042) | −0,017% (3621) | 0,015% (1656) |
| Tendência: −50 a −25 | 0,023% (611) | −0,010% (847) | −0,019% (258) |
| Tendência: ≤ −50 | 0,019% (1097) | 0,073% (1668) | −0,016% (617) |
| Tendência: ≥ 50 | 0,024% (1041) | −0,004% (1246) | −0,065% (368) |
| Estado: Atenção | 0,025% (884) | −0,030% (1159) | −0,023% (310) |
| Estado: Correção | 0,026% (895) | 0,043% (1302) | 0,019% (553) |
| Estado: Deterioração | −0,021% (1387) | −0,002% (1714) | 0,023% (461) |
| Estado: Normal | 0,005% (2635) | −0,021% (3366) | −0,014% (1334) |
| Estado: Normalização | −0,040% (2328) | −0,006% (3303) | 0,003% (1351) |
| Estado: Recuperação | −0,013% (415) | −0,032% (638) | −0,001% (372) |
| Estado: Retomada | −0,018% (991) | −0,040% (1729) | −0,007% (417) |
| Estado: Possível reversão | −0,018% (486) | 0,009% (523) | −0,007% (145) |
| O que fazer sem a trava: Aguardar | 0,005% (1632) | −0,006% (2039) | −0,015% (574) |
| O que fazer sem a trava: Aguardar o recuo | 0,042% (446) | −0,029% (585) | −0,002% (240) |
| O que fazer sem a trava: Bom ponto de entrada | −0,035% (553) | −0,061% (629) | −0,091% (220) |
| O que fazer sem a trava: Comprar no recuo | 0,008% (179) | −0,064% (242) | −0,006% (129) |
| O que fazer sem a trava: Comprar: alta confirmada | 0,014% (1114) | −0,032% (1256) | 0,011% (509) |
| O que fazer sem a trava: Entrar ou recompor | 0,064% (345) | −0,012% (613) | −0,095% (126) |
| O que fazer sem a trava: Manter | 0,050% (2617) | −0,005% (3498) | −0,008% (1418) |
| O que fazer sem a trava: Não comprar | 0,027% (2069) | −0,017% (2735) | 0,021% (1204) |
| O que fazer sem a trava: Não comprar agora | −0,023% (641) | −0,010% (689) | −0,195% (170) |
| O que fazer sem a trava: Reduzir no repique | 0,071% (618) | 0,076% (906) | 0,028% (402) |
| O que fazer sem a trava: Reduzir posição | 0,051% (992) | 0,044% (1467) | −0,031% (405) |
| O que fazer sem a trava: Subir o stop | −0,020% (815) | −0,019% (984) | 0,054% (248) |
| O que fazer (tela, com trava): Aguardar | 0,005% (1632) | −0,006% (2039) | −0,015% (574) |
| O que fazer (tela, com trava): Aguardar o recuo | 0,042% (446) | −0,029% (585) | −0,002% (240) |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | 0,295% (94) | 0,047% (90) | −0,118% (34) |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | −0,028% (269) | 0,064% (561) | 0,001% (133) |
| O que fazer (tela, com trava): Bom ponto de entrada | −0,058% (528) | −0,056% (598) | −0,087% (212) |
| O que fazer (tela, com trava): Comprar no recuo | −0,007% (167) | −0,068% (237) | 0,002% (130) |
| O que fazer (tela, com trava): Comprar: alta confirmada | 0,000% (1152) | −0,021% (1326) | −0,015% (548) |
| O que fazer (tela, com trava): Entrar ou recompor | 0,068% (328) | −0,001% (582) | −0,066% (124) |
| O que fazer (tela, com trava): Manter | 0,050% (2617) | −0,005% (3498) | −0,008% (1418) |
| O que fazer (tela, com trava): Não comprar | 0,027% (2069) | −0,017% (2735) | 0,021% (1204) |
| O que fazer (tela, com trava): Não comprar agora | −0,023% (641) | −0,010% (689) | −0,195% (170) |
| O que fazer (tela, com trava): Reduzir no repique | 0,071% (618) | 0,076% (906) | 0,028% (402) |
| O que fazer (tela, com trava): Reduzir posição | 0,051% (992) | 0,044% (1467) | −0,031% (405) |
| O que fazer (tela, com trava): Subir o stop | −0,020% (815) | −0,019% (984) | 0,054% (248) |
| todoD: Aguardar | 0,170% (186) | −0,091% (210) | −0,110% (77) |
| todoD: Aguardar o recuo | 0,086% (52) | −0,001% (50) | −0,013% (28) |
| todoD: Aguardar: esticado, espere recuo | 0,295% (94) | 0,047% (90) | −0,118% (34) |
| todoD: Aguardar: faixa de baixa | 0,184% (14) | −0,035% (14) | −0,240% (3) |
| todoD: Aguardar: preço caindo agora | −0,027% (12) | 0,015% (19) | 0,055% (8) |
| todoD: Aguardar: tendência curta de baixa | −0,194% (2) | −0,227% (2) | 0,060% (2) |
| todoD: Bom ponto de entrada | −0,151% (36) | −0,097% (39) | −0,208% (11) |
| todoD: Comprar no recuo | 0,891% (13) | −0,197% (5) | −0,042% (10) |
| todoD: Comprar: recuo na alta | −0,013% (55) | −0,376% (56) | −0,111% (35) |
| todoD: Entrar ou recompor | 0,309% (36) | 0,144% (39) | −0,140% (21) |
| todoD: Manter | 0,079% (299) | −0,003% (387) | −0,031% (154) |
| todoD: Não comprar | 0,127% (316) | −0,128% (371) | −0,050% (163) |
| todoD: Não comprar agora | −0,152% (89) | 0,124% (99) | 0,040% (13) |
| Trava do preço: compra que a trava virou Aguardar | 0,056% (353) | 0,062% (637) | −0,032% (161) |

## Atraso

Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.

| Indicação | Sessão | n | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE | MAE | Tardio |
|---|---|---|---|---|---|---|---|---|
| Entrada ✅: sim | todas | 4620 | 85% | 10 | 45 | 3,27 | 4,23 | 42% |
| Entrada ✅: sim | pré | 1735 | 96% | 10 | 65 | 4,30 | 5,01 | 46% |
| Entrada ✅: sim | pregão | 2014 | 89% | 10 | 45 | 2,80 | 4,11 | 44% |
| Entrada ✅: sim | pós | 871 | 54% | 15 | 25 | 2,28 | 2,89 | 32% |
| Divergência hot: sim | todas | 3888 | 86% | 10 | 45 | 2,73 | 3,10 | 31% |
| Divergência hot: sim | pré | 1480 | 94% | 15 | 55 | 3,22 | 3,55 | 34% |
| Divergência hot: sim | pregão | 1732 | 89% | 10 | 45 | 2,47 | 2,87 | 31% |
| Divergência hot: sim | pós | 676 | 60% | 15 | 30 | 2,29 | 2,68 | 25% |
| Estado: Correção | todas | 3567 | 88% | 10 | 50 | 3,62 | 3,26 | 25% |
| Estado: Correção | pré | 1087 | 97% | 10 | 70 | 4,65 | 4,41 | 30% |
| Estado: Correção | pregão | 1690 | 91% | 10 | 50 | 3,29 | 2,93 | 25% |
| Estado: Correção | pós | 790 | 69% | 10 | 30 | 2,85 | 2,35 | 17% |
| Estado: Deterioração | todas | 3939 | 91% | 10 | 60 | 3,60 | 3,26 | 20% |
| Estado: Deterioração | pré | 1532 | 97% | 10 | 75 | 4,48 | 4,15 | 22% |
| Estado: Deterioração | pregão | 1866 | 91% | 10 | 55 | 3,03 | 2,64 | 20% |
| Estado: Deterioração | pós | 541 | 75% | 10 | 25 | 3,05 | 2,84 | 15% |
| Estado: Normalização | todas | 9657 | 88% | 10 | 55 | 3,40 | 2,99 | 17% |
| Estado: Normalização | pré | 3045 | 97% | 15 | 70 | 3,82 | 3,55 | 20% |
| Estado: Normalização | pregão | 4598 | 91% | 10 | 55 | 3,13 | 2,60 | 17% |
| Estado: Normalização | pós | 2014 | 70% | 15 | 30 | 3,37 | 3,03 | 13% |
| Estado: Recuperação | todas | 1731 | 83% | 15 | 45 | 3,06 | 3,89 | 16% |
| Estado: Recuperação | pré | 480 | 93% | 10 | 60 | 4,64 | 5,49 | 18% |
| Estado: Recuperação | pregão | 765 | 89% | 10 | 50 | 2,64 | 3,33 | 19% |
| Estado: Recuperação | pós | 486 | 63% | 15 | 30 | 2,12 | 3,15 | 11% |
| Estado: Retomada | todas | 4113 | 89% | 10 | 45 | 3,29 | 3,64 | 22% |
| Estado: Retomada | pré | 1259 | 96% | 10 | 65 | 4,66 | 5,11 | 23% |
| Estado: Retomada | pregão | 2281 | 88% | 10 | 45 | 2,67 | 3,15 | 21% |
| Estado: Retomada | pós | 573 | 74% | 10 | 20 | 2,77 | 2,32 | 21% |
| Estado: Possível reversão | todas | 1227 | 93% | 10 | 50 | 2,86 | 2,78 | 31% |
| Estado: Possível reversão | pré | 502 | 97% | 20 | 65 | 3,16 | 2,89 | 33% |
| Estado: Possível reversão | pregão | 567 | 93% | 5 | 45 | 2,64 | 2,69 | 29% |
| Estado: Possível reversão | pós | 158 | 75% | 10 | 30 | 2,71 | 2,74 | 34% |
| O que fazer sem a trava: Bom ponto de entrada | todas | 2469 | 85% | 10 | 40 | 3,50 | 4,61 | 42% |
| O que fazer sem a trava: Bom ponto de entrada | pré | 920 | 95% | 10 | 60 | 4,42 | 5,20 | 43% |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 1101 | 89% | 10 | 40 | 2,98 | 4,41 | 44% |
| O que fazer sem a trava: Bom ponto de entrada | pós | 448 | 54% | 15 | 20 | 2,84 | 3,89 | 34% |
| O que fazer sem a trava: Comprar no recuo | todas | 740 | 83% | 10 | 45 | 3,42 | 4,93 | 10% |
| O que fazer sem a trava: Comprar no recuo | pré | 224 | 95% | 10 | 65 | 4,83 | 5,44 | 11% |
| O que fazer sem a trava: Comprar no recuo | pregão | 322 | 88% | 10 | 45 | 3,17 | 4,53 | 11% |
| O que fazer sem a trava: Comprar no recuo | pós | 194 | 61% | 15 | 30 | 2,16 | 5,00 | 5% |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 4115 | 86% | 10 | 45 | 3,09 | 3,40 | 32% |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 1524 | 94% | 15 | 65 | 3,60 | 4,17 | 35% |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 1785 | 89% | 10 | 40 | 2,81 | 3,25 | 33% |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 806 | 62% | 15 | 35 | 2,76 | 2,24 | 26% |
| O que fazer sem a trava: Entrar ou recompor | todas | 1505 | 87% | 10 | 45 | 3,17 | 4,14 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pré | 467 | 96% | 10 | 70 | 5,00 | 5,04 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pregão | 835 | 87% | 10 | 45 | 2,40 | 4,08 | 45% |
| O que fazer sem a trava: Entrar ou recompor | pós | 203 | 69% | 10 | 20 | 2,08 | 2,23 | 48% |
| O que fazer sem a trava: Reduzir no repique | todas | 2408 | 89% | 10 | 50 | 3,28 | 3,07 | 10% |
| O que fazer sem a trava: Reduzir no repique | pré | 725 | 97% | 10 | 70 | 4,22 | 4,00 | 8% |
| O que fazer sem a trava: Reduzir no repique | pregão | 1142 | 91% | 10 | 50 | 3,08 | 2,91 | 11% |
| O que fazer sem a trava: Reduzir no repique | pós | 541 | 74% | 10 | 35 | 2,43 | 2,13 | 8% |
| O que fazer sem a trava: Reduzir posição | todas | 3640 | 90% | 10 | 55 | 3,25 | 3,14 | 45% |
| O que fazer sem a trava: Reduzir posição | pré | 1211 | 98% | 15 | 80 | 4,39 | 3,89 | 46% |
| O que fazer sem a trava: Reduzir posição | pregão | 1906 | 91% | 10 | 50 | 2,71 | 2,70 | 43% |
| O que fazer sem a trava: Reduzir posição | pós | 523 | 72% | 10 | 30 | 2,56 | 3,03 | 47% |
| O que fazer sem a trava: Subir o stop | todas | 2462 | 90% | 10 | 55 | 3,53 | 3,31 | 33% |
| O que fazer sem a trava: Subir o stop | pré | 964 | 97% | 10 | 65 | 4,51 | 4,30 | 36% |
| O que fazer sem a trava: Subir o stop | pregão | 1169 | 91% | 10 | 55 | 2,93 | 2,59 | 34% |
| O que fazer sem a trava: Subir o stop | pós | 329 | 69% | 10 | 25 | 2,76 | 2,95 | 23% |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 2327 | 85% | 10 | 40 | 3,44 | 4,65 | 40% |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 856 | 95% | 10 | 60 | 4,24 | 5,32 | 41% |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 1038 | 89% | 10 | 40 | 3,00 | 4,45 | 42% |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 433 | 55% | 15 | 20 | 2,91 | 3,77 | 33% |
| O que fazer (tela, com trava): Comprar no recuo | todas | 723 | 83% | 10 | 45 | 3,42 | 4,98 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pré | 214 | 95% | 10 | 65 | 4,86 | 5,55 | 10% |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 315 | 88% | 10 | 45 | 3,20 | 4,59 | 11% |
| O que fazer (tela, com trava): Comprar no recuo | pós | 194 | 61% | 10 | 30 | 2,15 | 4,99 | 4% |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 4638 | 86% | 10 | 45 | 3,01 | 3,25 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 1663 | 94% | 15 | 65 | 3,63 | 4,08 | 34% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 2064 | 89% | 10 | 45 | 2,67 | 3,02 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 911 | 62% | 15 | 35 | 2,63 | 2,22 | 25% |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 1517 | 87% | 10 | 50 | 3,24 | 4,05 | 44% |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 464 | 96% | 10 | 70 | 5,31 | 5,02 | 44% |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 846 | 87% | 10 | 45 | 2,39 | 3,95 | 44% |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 207 | 68% | 10 | 25 | 2,08 | 2,20 | 45% |
| O que fazer (tela, com trava): Reduzir no repique | todas | 2408 | 89% | 10 | 50 | 3,28 | 3,07 | 10% |
| O que fazer (tela, com trava): Reduzir no repique | pré | 725 | 97% | 10 | 70 | 4,22 | 4,00 | 8% |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 1142 | 91% | 10 | 50 | 3,08 | 2,91 | 11% |
| O que fazer (tela, com trava): Reduzir no repique | pós | 541 | 74% | 10 | 35 | 2,43 | 2,13 | 8% |
| O que fazer (tela, com trava): Reduzir posição | todas | 3640 | 90% | 10 | 55 | 3,25 | 3,14 | 45% |
| O que fazer (tela, com trava): Reduzir posição | pré | 1211 | 98% | 15 | 80 | 4,39 | 3,89 | 46% |
| O que fazer (tela, com trava): Reduzir posição | pregão | 1906 | 91% | 10 | 50 | 2,71 | 2,70 | 43% |
| O que fazer (tela, com trava): Reduzir posição | pós | 523 | 72% | 10 | 30 | 2,56 | 3,03 | 47% |
| O que fazer (tela, com trava): Subir o stop | todas | 2462 | 90% | 10 | 55 | 3,53 | 3,31 | 33% |
| O que fazer (tela, com trava): Subir o stop | pré | 964 | 97% | 10 | 65 | 4,51 | 4,30 | 36% |
| O que fazer (tela, com trava): Subir o stop | pregão | 1169 | 91% | 10 | 55 | 2,93 | 2,59 | 34% |
| O que fazer (tela, com trava): Subir o stop | pós | 329 | 69% | 10 | 25 | 2,76 | 2,95 | 23% |
| todoD: Bom ponto de entrada | todas | 129 | 87% | 15 | 40 | 2,30 | 3,98 | 36% |
| todoD: Bom ponto de entrada | pré | 54 | 100% | 10 | 60 | 3,01 | 5,94 | 38% |
| todoD: Bom ponto de entrada | pregão | 59 | 85% | 15 | 30 | 2,00 | 2,77 | 39% |
| todoD: Bom ponto de entrada | pós | 16 | 50% | 20 | 20 | 0,92 | 1,68 | 19% |
| todoD: Comprar no recuo | todas | 37 | 81% | 10 | 40 | 5,02 | 3,40 | 11% |
| todoD: Comprar no recuo | pré | 16 | 100% | 5 | 75 | 9,65 | 4,98 | 6% |
| todoD: Comprar no recuo | pós | 13 | 54% | 10 | 15 | 1,31 | 2,16 | 0% |
| todoD: Comprar: recuo na alta | todas | 274 | 81% | 10 | 40 | 3,58 | 4,83 | 6% |
| todoD: Comprar: recuo na alta | pré | 96 | 98% | 15 | 60 | 5,93 | 5,64 | 7% |
| todoD: Comprar: recuo na alta | pregão | 99 | 87% | 10 | 50 | 3,14 | 5,97 | 1% |
| todoD: Comprar: recuo na alta | pós | 79 | 54% | 10 | 15 | 1,16 | 2,29 | 13% |
| todoD: Entrar ou recompor | todas | 161 | 88% | 10 | 80 | 4,44 | 3,18 | 41% |
| todoD: Entrar ou recompor | pré | 60 | 98% | 10 | 95 | 7,99 | 5,66 | 37% |
| todoD: Entrar ou recompor | pregão | 71 | 89% | 10 | 65 | 2,86 | 1,61 | 44% |
| todoD: Entrar ou recompor | pós | 30 | 63% | 15 | 30 | 0,88 | 1,86 | 43% |
| Trava do preço: compra que a trava virou Aguardar | todas | 1603 | 89% | 10 | 50 | 2,66 | 2,69 | 26% |
| Trava do preço: compra que a trava virou Aguardar | pré | 479 | 94% | 10 | 65 | 4,19 | 3,86 | 30% |
| Trava do preço: compra que a trava virou Aguardar | pregão | 886 | 90% | 10 | 50 | 2,08 | 2,29 | 22% |
| Trava do preço: compra que a trava virou Aguardar | pós | 238 | 72% | 10 | 30 | 1,75 | 1,85 | 34% |

## Incoerência: comprar com preço caindo

Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar "alta confirmada" com o preço caindo no pós). Excesso em 30 e 60 min.

| Indicação | Sessão | % incoerentes | Incoerentes 30 min | Coerentes 30 min | Incoerentes 60 min | Coerentes 60 min |
|---|---|---|---|---|---|---|
| O que fazer sem a trava: Bom ponto de entrada | todas | 5% | 0,068% (87, acerto 57%) | −0,035% (1501, acerto 42%) | 0,008% (65, acerto 55%) | −0,064% (1215, acerto 44%) |
| O que fazer sem a trava: Bom ponto de entrada | pré | 4% | −0,015% (24, acerto 54%) | −0,027% (533, acerto 46%) | 0,030% (17, acerto 71%) | −0,057% (449, acerto 45%) |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 5% | 0,097% (51, acerto 55%) | −0,019% (709, acerto 43%) | −0,021% (43, acerto 51%) | −0,064% (586, acerto 46%) |
| O que fazer sem a trava: Bom ponto de entrada | pós | 4% | 0,086% (15, acerto 67%) | −0,082% (279, acerto 37%) | −0,030% (13, acerto 38%) | −0,096% (205, acerto 38%) |
| O que fazer sem a trava: Comprar no recuo | todas | 10% | −0,061% (61, acerto 57%) | −0,002% (538, acerto 46%) | −0,151% (56, acerto 43%) | −0,010% (476, acerto 45%) |
| O que fazer sem a trava: Comprar no recuo | pré | 14% | −0,066% (28, acerto 57%) | 0,098% (150, acerto 51%) | −0,278% (28, acerto 39%) | 0,081% (134, acerto 48%) |
| O que fazer sem a trava: Comprar no recuo | pregão | 9% | −0,102% (27, acerto 52%) | −0,053% (238, acerto 42%) | −0,043% (25, acerto 40%) | −0,067% (217, acerto 43%) |
| O que fazer sem a trava: Comprar no recuo | pós | 6% | 0,131% (7, acerto 86%) | −0,020% (150, acerto 47%) | 0,063% (4, acerto 75%) | −0,009% (125, acerto 47%) |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 9% | 0,082% (302, acerto 54%) | −0,005% (2811, acerto 48%) | 0,082% (234, acerto 49%) | −0,025% (2338, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 10% | 0,086% (108, acerto 48%) | 0,020% (934, acerto 48%) | −0,047% (93, acerto 42%) | 0,022% (771, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 10% | 0,087% (157, acerto 55%) | −0,018% (1311, acerto 49%) | 0,164% (121, acerto 50%) | −0,053% (1135, acerto 48%) |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 6% | 0,076% (39, acerto 67%) | −0,020% (586, acerto 44%) | 0,140% (31, acerto 65%) | 0,002% (477, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | todas | 6% | −0,052% (73, acerto 51%) | −0,013% (1155, acerto 46%) | 0,010% (62, acerto 53%) | 0,000% (977, acerto 45%) |
| O que fazer sem a trava: Entrar ou recompor | pré | 5% | −0,059% (19, acerto 47%) | 0,047% (350, acerto 49%) | 0,047% (18, acerto 56%) | 0,070% (303, acerto 45%) |
| O que fazer sem a trava: Entrar ou recompor | pregão | 7% | 0,000% (51, acerto 47%) | −0,029% (666, acerto 46%) | 0,053% (45, acerto 44%) | −0,017% (568, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | pós | 6% | −0,485% (8, acerto 63%) | −0,081% (148, acerto 37%) | −0,733% (6, acerto 67%) | −0,063% (120, acerto 42%) |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 5% | 0,013% (85, acerto 56%) | −0,043% (1431, acerto 42%) | −0,004% (67, acerto 52%) | −0,074% (1163, acerto 44%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 4% | −0,015% (24, acerto 54%) | −0,044% (508, acerto 44%) | 0,022% (19, acerto 63%) | −0,088% (434, acerto 44%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 5% | 0,002% (48, acerto 52%) | −0,025% (674, acerto 42%) | −0,053% (41, acerto 49%) | −0,056% (557, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 4% | 0,086% (15, acerto 67%) | −0,082% (268, acerto 37%) | −0,030% (13, acerto 38%) | −0,092% (197, acerto 39%) |
| O que fazer (tela, com trava): Comprar no recuo | todas | 8% | −0,004% (50, acerto 60%) | −0,011% (535, acerto 46%) | −0,120% (45, acerto 42%) | −0,019% (471, acerto 45%) |
| O que fazer (tela, com trava): Comprar no recuo | pré | 13% | 0,016% (23, acerto 61%) | 0,064% (146, acerto 49%) | −0,222% (23, acerto 35%) | 0,044% (130, acerto 47%) |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 7% | −0,070% (21, acerto 52%) | −0,056% (240, acerto 42%) | −0,037% (19, acerto 42%) | −0,070% (218, acerto 43%) |
| O que fazer (tela, com trava): Comprar no recuo | pós | 6% | 0,131% (7, acerto 86%) | −0,010% (150, acerto 48%) | 0,063% (4, acerto 75%) | 0,000% (126, acerto 47%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 12% | 0,063% (401, acerto 54%) | −0,000% (2985, acerto 48%) | 0,075% (284, acerto 48%) | −0,021% (2428, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 12% | 0,027% (130, acerto 48%) | 0,025% (991, acerto 48%) | −0,095% (102, acerto 40%) | 0,010% (800, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 14% | 0,086% (216, acerto 56%) | −0,001% (1397, acerto 49%) | 0,140% (150, acerto 47%) | −0,042% (1176, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 8% | 0,070% (57, acerto 61%) | −0,037% (623, acerto 43%) | 0,031% (48, acerto 60%) | −0,020% (499, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 6% | 0,039% (57, acerto 53%) | −0,021% (1136, acerto 46%) | 0,079% (47, acerto 57%) | 0,008% (947, acerto 46%) |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 5% | 0,073% (15, acerto 53%) | 0,022% (346, acerto 49%) | 0,132% (12, acerto 67%) | 0,064% (298, acerto 45%) |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 7% | 0,041% (41, acerto 49%) | −0,036% (652, acerto 46%) | 0,043% (37, acerto 46%) | −0,004% (545, acerto 48%) |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 6% | 0,060% (7, acerto 71%) | −0,067% (147, acerto 37%) | 0,213% (4, acerto 75%) | −0,075% (120, acerto 39%) |
| O que fazer sem a trava: Reduzir no repique | todas | 65% | 0,049% (1376, acerto 56%) | 0,025% (707, acerto 51%) | 0,065% (1233, acerto 54%) | 0,072% (554, acerto 56%) |
| O que fazer sem a trava: Reduzir no repique | pré | 74% | 0,035% (430, acerto 55%) | −0,046% (141, acerto 49%) | 0,095% (390, acerto 55%) | 0,015% (121, acerto 56%) |
| O que fazer sem a trava: Reduzir no repique | pregão | 64% | 0,083% (680, acerto 58%) | 0,065% (371, acerto 53%) | 0,057% (614, acerto 53%) | 0,117% (292, acerto 58%) |
| O que fazer sem a trava: Reduzir no repique | pós | 56% | −0,009% (272, acerto 54%) | −0,005% (198, acerto 48%) | 0,045% (246, acerto 58%) | 0,004% (155, acerto 51%) |
| O que fazer sem a trava: Reduzir posição | todas | 9% | −0,014% (273, acerto 52%) | 0,024% (2901, acerto 53%) | 0,057% (241, acerto 52%) | 0,051% (2416, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pré | 8% | 0,131% (74, acerto 61%) | 0,020% (913, acerto 53%) | 0,181% (70, acerto 61%) | 0,076% (783, acerto 56%) |
| O que fazer sem a trava: Reduzir posição | pregão | 11% | −0,156% (168, acerto 48%) | 0,032% (1564, acerto 54%) | 0,062% (159, acerto 51%) | 0,042% (1308, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pós | 7% | 0,320% (33, acerto 48%) | 0,004% (439, acerto 49%) | −0,194% (30, acerto 40%) | −0,018% (375, acerto 46%) |
| O que fazer sem a trava: Subir o stop | todas | 15% | 0,112% (347, acerto 56%) | −0,039% (1824, acerto 46%) | 0,123% (330, acerto 56%) | −0,047% (1662, acerto 48%) |
| O que fazer sem a trava: Subir o stop | pré | 15% | 0,023% (139, acerto 50%) | −0,041% (705, acerto 51%) | 0,023% (135, acerto 56%) | −0,033% (653, acerto 52%) |
| O que fazer sem a trava: Subir o stop | pregão | 16% | 0,125% (174, acerto 54%) | −0,033% (884, acerto 44%) | 0,112% (167, acerto 50%) | −0,046% (817, acerto 47%) |
| O que fazer sem a trava: Subir o stop | pós | 13% | 0,550% (38, acerto 89%) | −0,044% (245, acerto 40%) | 0,679% (33, acerto 88%) | −0,042% (215, acerto 43%) |
| O que fazer (tela, com trava): Reduzir no repique | todas | 65% | 0,049% (1376, acerto 56%) | 0,025% (707, acerto 51%) | 0,065% (1233, acerto 54%) | 0,072% (554, acerto 56%) |
| O que fazer (tela, com trava): Reduzir no repique | pré | 74% | 0,035% (430, acerto 55%) | −0,046% (141, acerto 49%) | 0,095% (390, acerto 55%) | 0,015% (121, acerto 56%) |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 64% | 0,083% (680, acerto 58%) | 0,065% (371, acerto 53%) | 0,057% (614, acerto 53%) | 0,117% (292, acerto 58%) |
| O que fazer (tela, com trava): Reduzir no repique | pós | 56% | −0,009% (272, acerto 54%) | −0,005% (198, acerto 48%) | 0,045% (246, acerto 58%) | 0,004% (155, acerto 51%) |
| O que fazer (tela, com trava): Reduzir posição | todas | 9% | −0,014% (273, acerto 52%) | 0,024% (2901, acerto 53%) | 0,057% (241, acerto 52%) | 0,051% (2416, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pré | 8% | 0,131% (74, acerto 61%) | 0,020% (913, acerto 53%) | 0,181% (70, acerto 61%) | 0,076% (783, acerto 56%) |
| O que fazer (tela, com trava): Reduzir posição | pregão | 11% | −0,156% (168, acerto 48%) | 0,032% (1564, acerto 54%) | 0,062% (159, acerto 51%) | 0,042% (1308, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pós | 7% | 0,320% (33, acerto 48%) | 0,004% (439, acerto 49%) | −0,194% (30, acerto 40%) | −0,018% (375, acerto 46%) |
| O que fazer (tela, com trava): Subir o stop | todas | 15% | 0,112% (347, acerto 56%) | −0,039% (1824, acerto 46%) | 0,123% (330, acerto 56%) | −0,047% (1662, acerto 48%) |
| O que fazer (tela, com trava): Subir o stop | pré | 15% | 0,023% (139, acerto 50%) | −0,041% (705, acerto 51%) | 0,023% (135, acerto 56%) | −0,033% (653, acerto 52%) |
| O que fazer (tela, com trava): Subir o stop | pregão | 16% | 0,125% (174, acerto 54%) | −0,033% (884, acerto 44%) | 0,112% (167, acerto 50%) | −0,046% (817, acerto 47%) |
| O que fazer (tela, com trava): Subir o stop | pós | 13% | 0,550% (38, acerto 89%) | −0,044% (245, acerto 40%) | 0,679% (33, acerto 88%) | −0,042% (215, acerto 43%) |
| Entrada ✅: sim | todas | 4% | −0,033% (137, acerto 52%) | −0,019% (2754, acerto 44%) | −0,058% (102, acerto 53%) | −0,037% (2149, acerto 46%) |
| Entrada ✅: sim | pré | 3% | −0,020% (37, acerto 49%) | −0,004% (988, acerto 48%) | 0,050% (29, acerto 66%) | −0,026% (783, acerto 49%) |
| Entrada ✅: sim | pregão | 5% | −0,078% (79, acerto 51%) | −0,014% (1269, acerto 44%) | −0,149% (63, acerto 48%) | −0,044% (1039, acerto 46%) |
| Entrada ✅: sim | pós | 3% | 0,104% (23, acerto 61%) | −0,061% (539, acerto 35%) | 0,015% (19, acerto 42%) | −0,068% (389, acerto 39%) |
| Divergência hot: sim | todas | 15% | 0,063% (486, acerto 48%) | −0,022% (2763, acerto 47%) | −0,012% (435, acerto 45%) | −0,058% (2511, acerto 48%) |
| Divergência hot: sim | pré | 13% | 0,109% (137, acerto 52%) | 0,020% (885, acerto 47%) | 0,030% (122, acerto 43%) | −0,057% (802, acerto 48%) |
| Divergência hot: sim | pregão | 18% | 0,068% (295, acerto 47%) | −0,042% (1353, acerto 48%) | 0,019% (282, acerto 46%) | −0,075% (1270, acerto 49%) |
| Divergência hot: sim | pós | 9% | −0,073% (59, acerto 44%) | −0,046% (542, acerto 45%) | −0,145% (55, acerto 42%) | −0,038% (486, acerto 45%) |

## O que NÃO foi testado

- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.
- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.
- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).
- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.
- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.
- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).
