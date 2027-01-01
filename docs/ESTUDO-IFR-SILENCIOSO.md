# Estudo silencioso do IFR inteligente (modo sombra)

Gerado em 2027-01-01 por `scripts/rsi-silent-study.mjs` (resumo em `data/rsi-silent-study.json`, registros em `data/rsi-silent-journal.json`). Não muda tela, aviso nem regra.

## Conclusão

- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho.
- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): 1943 compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min 0,042% e em 60 min 0,037% (negativo = a trava evitou perda).
- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes 564 com excesso médio 0,043% × coerentes 7057 com −0,012%.
- **Instabilidade**: o "O que fazer" troca 42,1 vezes por ativo por pregão (pré 14,4, pregão 19,7, pós 8,0); cada indicação dura em mediana 15 min e 45% duram 10 min ou menos.
- **Atraso — Entrada ✅: sim**: 43% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,20 ATR e a maior queda 4,14 ATR.
- **Atraso — O que fazer sem a trava: Bom ponto de entrada**: 43% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,32 ATR e a maior queda 4,37 ATR.
- **Atraso — O que fazer sem a trava: Comprar: alta confirmada**: 32% chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é 3,09 ATR e a maior queda 3,40 ATR.
- Custo de ida e volta usado: 0,193% (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).

## Dados e regras

- Fonte: Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=10d nesta rodada). Período 2026-09-23 a 2026-12-31 (68 pregões completos, com pré e pós); validação de 2026-11-25 em diante.
- Ativos (20): AAPL, AMD, AMZN, ARKK, GLD, IWM, META, MSFT, NVDA, QQQ, SMH, SOXL, SPY, SQQQ, TLT, TQQQ, TSLA, XLE, XLF, XLK. Registros (barras em que algo mudou na tela): 70521. Testes (Bonferroni): 890.
- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.

## Por variável (todas as sessões)

Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).

| Indicação | Dir. | n | 15 min | 30 min | 60 min | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito |
|---|---|---|---|---|---|---|---|---|---|---|
| Composto: 25 a 50 | ↑ | 10362 | −0,009% | −0,012% | −0,018% | −0,019% | −0,191% | 48% | 1,000 | reprovado |
| Composto: −25 a 25 | info | 44274 | 0,003% | 0,007% | 0,008% | 0,005% | −0,067% | 48% | – | info |
| Composto: −50 a −25 | ↓ | 7067 | 0,019% | 0,037% | 0,046% | 0,080% | 0,150% | 53% | 1,000 | reprovado |
| Composto: ≤ −50 | ↓ | 3337 | −0,014% | 0,007% | 0,003% | 0,065% | 0,097% | 50% | 1,000 | reprovado |
| Composto: ≥ 50 | ↑ | 5481 | 0,000% | 0,017% | 0,009% | 0,019% | 0,031% | 49% | 1,000 | reprovado |
| Correção: 30–50 | contra/a favor do lado | 4720 | −0,030% | −0,056% | −0,062% | −0,054% | −0,011% | 47% | 1,000 | reprovado |
| Correção: 50–70 | contra/a favor do lado | 119 | −0,055% | −0,023% | −0,069% | −0,100% | 0,115% | 49% | 1,000 | reprovado |
| Correção: < 30 | contra/a favor do lado | 65682 | 0,001% | −0,003% | −0,002% | 0,005% | 0,096% | 51% | 1,000 | reprovado |
| Entrada ✅: sim | ↑ | 5486 | −0,008% | −0,011% | −0,026% | −0,031% | −0,056% | 47% | 1,000 | reprovado |
| Exaustão: 30–50 | contra/a favor do lado | 4209 | 0,022% | 0,040% | 0,053% | 0,063% | 0,132% | 52% | 1,000 | reprovado |
| Exaustão: 50–70 | contra/a favor do lado | 131 | 0,026% | −0,024% | 0,032% | 0,009% | −0,083% | 49% | 1,000 | reprovado |
| Exaustão: < 30 | contra/a favor do lado | 66180 | 0,002% | −0,002% | 0,002% | 0,008% | 0,100% | 51% | 1,000 | reprovado |
| Divergência hot: sim | ↑ | 4371 | −0,001% | −0,004% | −0,046% | −0,028% | −0,131% | 48% | 1,000 | reprovado |
| Momento: 25 a 50 | ↑ | 14027 | −0,010% | −0,009% | −0,008% | −0,004% | −0,088% | 47% | 1,000 | reprovado |
| Momento: −25 a 25 | info | 34699 | 0,000% | −0,001% | 0,005% | 0,015% | −0,117% | 48% | – | info |
| Momento: −50 a −25 | ↓ | 10694 | −0,014% | −0,013% | −0,001% | 0,018% | 0,085% | 49% | 1,000 | reprovado |
| Momento: ≤ −50 | ↓ | 4680 | −0,035% | −0,039% | −0,039% | −0,011% | 0,093% | 49% | 1,000 | reprovado |
| Momento: ≥ 50 | ↑ | 6421 | −0,031% | −0,026% | −0,069% | −0,052% | −0,027% | 45% | 1,000 | reprovado |
| Tendência: 25 a 50 | ↑ | 5916 | 0,007% | −0,008% | −0,010% | 0,006% | −0,039% | 49% | 1,000 | reprovado |
| Tendência: −25 a 25 | info | 36322 | −0,002% | 0,006% | 0,005% | −0,005% | −0,040% | 48% | – | info |
| Tendência: −50 a −25 | ↓ | 3685 | 0,011% | 0,001% | 0,010% | 0,017% | 0,121% | 53% | 1,000 | reprovado |
| Tendência: ≤ −50 | ↓ | 10297 | 0,013% | 0,034% | 0,046% | 0,075% | 0,150% | 53% | 1,000 | reprovado |
| Tendência: ≥ 50 | ↑ | 14301 | −0,000% | 0,005% | 0,013% | 0,006% | −0,010% | 49% | 1,000 | reprovado |
| Estado: Atenção | info | 3221 | −0,001% | 0,003% | −0,007% | 0,001% | −0,018% | 48% | – | info |
| Estado: Correção | contra/a favor do lado | 4137 | 0,009% | 0,009% | 0,025% | 0,036% | 0,103% | 51% | 1,000 | reprovado |
| Estado: Deterioração | contra/a favor do lado | 4515 | 0,005% | −0,007% | −0,003% | 0,029% | 0,139% | 51% | 1,000 | reprovado |
| Estado: Normal | info | 11313 | 0,002% | 0,001% | −0,007% | −0,012% | −0,093% | 48% | – | info |
| Estado: Normalização | contra/a favor do lado | 10858 | 0,012% | 0,004% | −0,013% | −0,009% | 0,102% | 50% | 1,000 | reprovado |
| Estado: Recuperação | contra/a favor do lado | 2001 | −0,023% | −0,017% | −0,015% | −0,012% | −0,023% | 47% | 1,000 | reprovado |
| Estado: Retomada | contra/a favor do lado | 4841 | −0,001% | −0,020% | −0,032% | −0,063% | −0,117% | 47% | 1,000 | reprovado |
| Estado: Possível reversão | contra/a favor do lado | 1392 | −0,002% | 0,001% | −0,000% | −0,001% | −0,014% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Aguardar | info | 6184 | −0,002% | 0,006% | −0,001% | −0,023% | −0,151% | 47% | – | info |
| O que fazer sem a trava: Aguardar o recuo | info | 2162 | 0,005% | 0,019% | 0,026% | −0,008% | 0,044% | 52% | – | info |
| O que fazer sem a trava: Bom ponto de entrada | ↑ | 3335 | −0,006% | −0,014% | −0,035% | −0,020% | −0,044% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar no recuo | ↑ | 953 | 0,000% | 0,004% | −0,011% | 0,001% | 0,141% | 47% | 1,000 | reprovado |
| O que fazer sem a trava: Comprar: alta confirmada | ↑ | 4115 | −0,009% | 0,002% | −0,017% | 0,004% | 0,018% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Entrar ou recompor | ↑ | 2032 | −0,023% | −0,018% | −0,001% | 0,006% | 0,041% | 48% | 1,000 | reprovado |
| O que fazer sem a trava: Manter | info | 13805 | −0,004% | −0,009% | 0,013% | 0,009% | −0,110% | 48% | – | info |
| O que fazer sem a trava: Não comprar | info | 10022 | 0,004% | 0,015% | 0,004% | 0,002% | −0,083% | 49% | – | info |
| O que fazer sem a trava: Não comprar agora | info | 2408 | −0,023% | −0,024% | −0,029% | −0,041% | 0,015% | 47% | – | info |
| O que fazer sem a trava: Reduzir no repique | ↓ | 2711 | 0,023% | 0,039% | 0,069% | 0,061% | 0,158% | 55% | 1,000 | reprovado |
| O que fazer sem a trava: Reduzir posição | ↓ | 4155 | −0,013% | 0,019% | 0,039% | 0,049% | 0,218% | 51% | 1,000 | reprovado |
| O que fazer sem a trava: Subir o stop | ↓ | 2822 | −0,008% | −0,010% | −0,013% | −0,047% | −0,054% | 49% | 1,000 | reprovado |
| O que fazer (tela, com trava): Aguardar | info | 6184 | −0,002% | 0,006% | −0,001% | −0,023% | −0,151% | 47% | – | info |
| O que fazer (tela, com trava): Aguardar o recuo | info | 2162 | 0,005% | 0,019% | 0,026% | −0,008% | 0,044% | 52% | – | info |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | info | 1100 | 0,013% | 0,044% | 0,045% | 0,101% | 0,300% | 52% | – | info |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | info | 1369 | 0,055% | 0,057% | 0,039% | 0,065% | 0,073% | 52% | – | info |
| O que fazer (tela, com trava): Bom ponto de entrada | ↑ | 2869 | −0,007% | −0,024% | −0,040% | −0,045% | −0,052% | 46% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar no recuo | ↑ | 939 | 0,004% | 0,002% | −0,012% | −0,022% | 0,118% | 47% | 1,000 | reprovado |
| O que fazer (tela, com trava): Comprar: alta confirmada | ↑ | 4638 | −0,011% | 0,006% | −0,014% | 0,015% | 0,018% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Entrar ou recompor | ↑ | 2025 | −0,014% | −0,011% | 0,018% | 0,051% | 0,154% | 48% | 1,000 | reprovado |
| O que fazer (tela, com trava): Manter | info | 13805 | −0,004% | −0,009% | 0,013% | 0,009% | −0,110% | 48% | – | info |
| O que fazer (tela, com trava): Não comprar | info | 10022 | 0,004% | 0,015% | 0,004% | 0,002% | −0,083% | 49% | – | info |
| O que fazer (tela, com trava): Não comprar agora | info | 2408 | −0,023% | −0,024% | −0,029% | −0,041% | 0,015% | 47% | – | info |
| O que fazer (tela, com trava): Reduzir no repique | ↓ | 2711 | 0,023% | 0,039% | 0,069% | 0,061% | 0,158% | 55% | 1,000 | reprovado |
| O que fazer (tela, com trava): Reduzir posição | ↓ | 4155 | −0,013% | 0,019% | 0,039% | 0,049% | 0,218% | 51% | 1,000 | reprovado |
| O que fazer (tela, com trava): Subir o stop | ↓ | 2822 | −0,008% | −0,010% | −0,013% | −0,047% | −0,054% | 49% | 1,000 | reprovado |
| todoD: Aguardar | info | 1305 | 0,003% | 0,012% | 0,008% | −0,001% | 0,048% | 49% | – | info |
| todoD: Aguardar o recuo | info | 718 | 0,037% | 0,038% | 0,097% | 0,081% | 0,361% | 59% | – | info |
| todoD: Aguardar: esticado, espere recuo | info | 1100 | 0,013% | 0,044% | 0,045% | 0,101% | 0,300% | 52% | – | info |
| todoD: Aguardar: faixa de baixa | info | 128 | 0,011% | 0,053% | 0,088% | 0,111% | −0,042% | 55% | – | info |
| todoD: Aguardar: preço caindo agora | info | 121 | 0,085% | 0,191% | 0,142% | 0,179% | 0,569% | 58% | – | info |
| todoD: Aguardar: tendência curta de baixa | info | 68 | −0,029% | −0,071% | −0,073% | −0,080% | −0,052% | 41% | – | info |
| todoD: Bom ponto de entrada | ↑ | 535 | −0,011% | −0,018% | 0,010% | −0,048% | 0,552% | 52% | 1,000 | reprovado |
| todoD: Comprar no recuo | ↑ | 227 | 0,022% | 0,119% | 0,138% | 0,080% | 0,297% | 50% | 1,000 | reprovado |
| todoD: Comprar: recuo na alta | ↑ | 1171 | −0,008% | 0,003% | −0,015% | 0,046% | 0,180% | 51% | 1,000 | reprovado |
| todoD: Entrar ou recompor | ↑ | 648 | 0,013% | 0,030% | 0,083% | 0,217% | 0,677% | 56% | 1,000 | reprovado |
| todoD: Manter | info | 3310 | 0,001% | 0,007% | 0,028% | 0,059% | 0,179% | 50% | – | info |
| todoD: Não comprar | info | 3168 | 0,015% | 0,012% | −0,009% | 0,021% | 0,207% | 49% | – | info |
| todoD: Não comprar agora | info | 705 | −0,017% | 0,002% | −0,003% | −0,027% | 0,291% | 47% | – | info |
| Trava do preço: compra que a trava virou Aguardar | ↑ | 2469 | 0,034% | 0,042% | 0,037% | 0,082% | 0,099% | 52% | 1,000 | reprovado |

## Por sessão (60 min, excesso e n)

| Indicação | Pré | Pregão | Pós |
|---|---|---|---|
| Composto: 25 a 50 | 0,004% (1264) | −0,010% (1660) | −0,099% (586) |
| Composto: −25 a 25 | 0,020% (4206) | −0,010% (5155) | 0,019% (2343) |
| Composto: −50 a −25 | 0,002% (1153) | 0,106% (1673) | −0,030% (594) |
| Composto: ≤ −50 | −0,044% (570) | 0,045% (920) | −0,018% (258) |
| Composto: ≥ 50 | 0,015% (849) | 0,016% (980) | −0,067% (254) |
| Correção: 30–50 | −0,037% (460) | −0,042% (1467) | −0,142% (571) |
| Correção: 50–70 | 0,183% (6) | 0,005% (63) | −0,313% (25) |
| Correção: < 30 | −0,011% (5854) | 0,014% (7187) | −0,014% (3022) |
| Entrada ✅: sim | −0,024% (1112) | −0,022% (1298) | −0,059% (504) |
| Exaustão: 30–50 | 0,021% (856) | 0,089% (1265) | 0,063% (313) |
| Exaustão: 50–70 | −0,066% (41) | 0,153% (72) | −0,550% (8) |
| Exaustão: < 30 | −0,015% (5767) | 0,014% (7261) | −0,010% (3162) |
| Divergência hot: sim | −0,039% (1475) | −0,057% (1755) | −0,041% (630) |
| Momento: 25 a 50 | 0,002% (2649) | −0,024% (3294) | −0,009% (1213) |
| Momento: −25 a 25 | 0,014% (4346) | −0,007% (5728) | −0,001% (2590) |
| Momento: −50 a −25 | −0,020% (2305) | 0,018% (3111) | −0,030% (1112) |
| Momento: ≤ −50 | −0,052% (1351) | 0,017% (1554) | −0,169% (468) |
| Momento: ≥ 50 | −0,016% (1676) | −0,046% (1815) | −0,243% (567) |
| Tendência: 25 a 50 | 0,024% (749) | −0,038% (920) | −0,012% (317) |
| Tendência: −25 a 25 | 0,023% (3398) | −0,009% (4068) | 0,010% (1850) |
| Tendência: −50 a −25 | 0,030% (685) | 0,004% (935) | −0,013% (282) |
| Tendência: ≤ −50 | 0,013% (1201) | 0,077% (1835) | −0,007% (660) |
| Tendência: ≥ 50 | 0,015% (1251) | 0,011% (1546) | −0,037% (525) |
| Estado: Atenção | 0,018% (1006) | −0,019% (1303) | −0,039% (352) |
| Estado: Correção | 0,033% (1033) | 0,031% (1488) | 0,000% (628) |
| Estado: Deterioração | −0,003% (1573) | −0,001% (1966) | 0,021% (525) |
| Estado: Normal | 0,001% (2970) | −0,015% (3782) | −0,016% (1508) |
| Estado: Normalização | −0,029% (2602) | −0,008% (3740) | 0,005% (1529) |
| Estado: Recuperação | −0,018% (475) | −0,026% (740) | 0,008% (415) |
| Estado: Retomada | −0,021% (1135) | −0,034% (2021) | −0,016% (516) |
| Estado: Possível reversão | −0,015% (566) | 0,019% (579) | −0,014% (155) |
| O que fazer sem a trava: Aguardar | 0,001% (1860) | −0,004% (2283) | −0,025% (612) |
| O que fazer sem a trava: Aguardar o recuo | 0,042% (537) | −0,003% (717) | 0,048% (295) |
| O que fazer sem a trava: Bom ponto de entrada | −0,047% (707) | −0,012% (825) | −0,073% (314) |
| O que fazer sem a trava: Comprar no recuo | −0,007% (222) | −0,031% (309) | 0,023% (161) |
| O que fazer sem a trava: Comprar: alta confirmada | 0,010% (1114) | −0,036% (1256) | 0,007% (509) |
| O que fazer sem a trava: Entrar ou recompor | 0,031% (424) | 0,013% (773) | −0,118% (203) |
| O que fazer sem a trava: Manter | 0,039% (3007) | 0,003% (4016) | −0,010% (1630) |
| O que fazer sem a trava: Não comprar | 0,025% (2306) | −0,015% (3051) | 0,025% (1316) |
| O que fazer sem a trava: Não comprar agora | −0,026% (754) | −0,001% (831) | −0,183% (221) |
| O que fazer sem a trava: Reduzir no repique | 0,077% (707) | 0,077% (1000) | 0,034% (435) |
| O que fazer sem a trava: Reduzir posição | 0,042% (1144) | 0,047% (1668) | −0,036% (442) |
| O que fazer sem a trava: Subir o stop | 0,001% (911) | −0,025% (1134) | 0,039% (304) |
| O que fazer (tela, com trava): Aguardar | 0,001% (1860) | −0,004% (2283) | −0,025% (612) |
| O que fazer (tela, com trava): Aguardar o recuo | 0,042% (537) | −0,003% (717) | 0,048% (295) |
| O que fazer (tela, com trava): Aguardar: esticado, espere recuo | 0,083% (240) | 0,085% (329) | −0,124% (139) |
| O que fazer (tela, com trava): Aguardar: preço caindo agora | −0,027% (288) | 0,071% (588) | 0,013% (138) |
| O que fazer (tela, com trava): Bom ponto de entrada | −0,050% (630) | −0,025% (734) | −0,082% (291) |
| O que fazer (tela, com trava): Comprar no recuo | −0,014% (210) | −0,037% (301) | 0,031% (162) |
| O que fazer (tela, com trava): Comprar: alta confirmada | −0,004% (1152) | −0,025% (1326) | −0,020% (548) |
| O que fazer (tela, com trava): Entrar ou recompor | 0,039% (397) | 0,021% (725) | −0,034% (188) |
| O que fazer (tela, com trava): Manter | 0,039% (3007) | 0,003% (4016) | −0,010% (1630) |
| O que fazer (tela, com trava): Não comprar | 0,025% (2306) | −0,015% (3051) | 0,025% (1316) |
| O que fazer (tela, com trava): Não comprar agora | −0,026% (754) | −0,001% (831) | −0,183% (221) |
| O que fazer (tela, com trava): Reduzir no repique | 0,077% (707) | 0,077% (1000) | 0,034% (435) |
| O que fazer (tela, com trava): Reduzir posição | 0,042% (1144) | 0,047% (1668) | −0,036% (442) |
| O que fazer (tela, com trava): Subir o stop | 0,001% (911) | −0,025% (1134) | 0,039% (304) |
| todoD: Aguardar | 0,073% (414) | −0,016% (454) | −0,112% (115) |
| todoD: Aguardar o recuo | 0,072% (142) | 0,079% (179) | 0,174% (86) |
| todoD: Aguardar: esticado, espere recuo | 0,083% (240) | 0,085% (329) | −0,124% (139) |
| todoD: Aguardar: faixa de baixa | 0,029% (28) | 0,146% (38) | 0,057% (21) |
| todoD: Aguardar: preço caindo agora | 0,019% (31) | 0,199% (46) | 0,225% (13) |
| todoD: Aguardar: tendência curta de baixa | −0,175% (9) | −0,029% (13) | −0,026% (7) |
| todoD: Bom ponto de entrada | −0,037% (123) | 0,054% (147) | −0,131% (67) |
| todoD: Comprar no recuo | 0,231% (47) | 0,069% (49) | 0,111% (38) |
| todoD: Comprar: recuo na alta | −0,037% (174) | 0,009% (237) | −0,006% (120) |
| todoD: Entrar ou recompor | 0,083% (101) | 0,133% (175) | −0,012% (81) |
| todoD: Manter | 0,036% (689) | 0,046% (909) | −0,007% (370) |
| todoD: Não comprar | 0,055% (718) | −0,053% (873) | −0,007% (328) |
| todoD: Não comprar agora | −0,079% (204) | 0,082% (243) | −0,105% (64) |
| Trava do preço: compra que a trava virou Aguardar | 0,017% (510) | 0,075% (880) | −0,071% (266) |

## Atraso

Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.

| Indicação | Sessão | n | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE | MAE | Tardio |
|---|---|---|---|---|---|---|---|---|
| Entrada ✅: sim | todas | 5486 | 86% | 10 | 50 | 3,20 | 4,14 | 43% |
| Entrada ✅: sim | pré | 2007 | 96% | 10 | 65 | 4,25 | 5,14 | 47% |
| Entrada ✅: sim | pregão | 2384 | 90% | 10 | 45 | 2,80 | 3,89 | 45% |
| Entrada ✅: sim | pós | 1095 | 58% | 15 | 25 | 2,09 | 2,82 | 33% |
| Divergência hot: sim | todas | 4371 | 86% | 10 | 45 | 2,78 | 3,09 | 31% |
| Divergência hot: sim | pré | 1624 | 95% | 15 | 60 | 3,25 | 3,58 | 34% |
| Divergência hot: sim | pregão | 1953 | 89% | 10 | 40 | 2,59 | 2,84 | 31% |
| Divergência hot: sim | pós | 794 | 61% | 15 | 30 | 2,26 | 2,67 | 26% |
| Estado: Correção | todas | 4137 | 87% | 10 | 50 | 3,59 | 3,28 | 26% |
| Estado: Correção | pré | 1262 | 97% | 10 | 70 | 4,77 | 4,39 | 30% |
| Estado: Correção | pregão | 1927 | 90% | 10 | 50 | 3,26 | 2,95 | 26% |
| Estado: Correção | pós | 948 | 68% | 10 | 30 | 2,65 | 2,43 | 20% |
| Estado: Deterioração | todas | 4515 | 90% | 10 | 55 | 3,56 | 3,25 | 20% |
| Estado: Deterioração | pré | 1739 | 97% | 10 | 70 | 4,47 | 4,17 | 22% |
| Estado: Deterioração | pregão | 2146 | 90% | 10 | 55 | 2,96 | 2,61 | 20% |
| Estado: Deterioração | pós | 630 | 73% | 10 | 30 | 3,07 | 2,85 | 17% |
| Estado: Normalização | todas | 10858 | 88% | 10 | 55 | 3,36 | 2,97 | 17% |
| Estado: Normalização | pré | 3392 | 97% | 15 | 70 | 3,78 | 3,54 | 20% |
| Estado: Normalização | pregão | 5180 | 90% | 10 | 55 | 3,12 | 2,60 | 17% |
| Estado: Normalização | pós | 2286 | 70% | 15 | 30 | 3,29 | 2,94 | 12% |
| Estado: Recuperação | todas | 2001 | 83% | 10 | 45 | 3,13 | 3,86 | 16% |
| Estado: Recuperação | pré | 550 | 94% | 10 | 60 | 4,58 | 5,57 | 17% |
| Estado: Recuperação | pregão | 885 | 90% | 10 | 50 | 2,77 | 3,21 | 18% |
| Estado: Recuperação | pós | 566 | 62% | 15 | 30 | 2,26 | 3,18 | 11% |
| Estado: Retomada | todas | 4841 | 88% | 10 | 50 | 3,25 | 3,62 | 23% |
| Estado: Retomada | pré | 1444 | 96% | 10 | 70 | 4,62 | 5,17 | 23% |
| Estado: Retomada | pregão | 2668 | 89% | 10 | 45 | 2,67 | 3,12 | 22% |
| Estado: Retomada | pós | 729 | 74% | 10 | 20 | 2,64 | 2,31 | 24% |
| Estado: Possível reversão | todas | 1392 | 92% | 10 | 50 | 2,91 | 2,73 | 31% |
| Estado: Possível reversão | pré | 584 | 97% | 20 | 70 | 3,16 | 2,89 | 34% |
| Estado: Possível reversão | pregão | 626 | 93% | 5 | 45 | 2,78 | 2,64 | 29% |
| Estado: Possível reversão | pós | 182 | 74% | 10 | 30 | 2,51 | 2,52 | 34% |
| O que fazer sem a trava: Bom ponto de entrada | todas | 3335 | 86% | 10 | 45 | 3,32 | 4,37 | 43% |
| O que fazer sem a trava: Bom ponto de entrada | pré | 1192 | 95% | 10 | 60 | 4,30 | 5,37 | 46% |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 1471 | 91% | 10 | 45 | 2,94 | 3,98 | 45% |
| O que fazer sem a trava: Bom ponto de entrada | pós | 672 | 60% | 15 | 25 | 2,35 | 3,43 | 34% |
| O que fazer sem a trava: Comprar no recuo | todas | 953 | 83% | 10 | 45 | 3,28 | 4,66 | 10% |
| O que fazer sem a trava: Comprar no recuo | pré | 284 | 96% | 10 | 65 | 4,74 | 5,53 | 11% |
| O que fazer sem a trava: Comprar no recuo | pregão | 412 | 89% | 10 | 45 | 3,01 | 4,11 | 13% |
| O que fazer sem a trava: Comprar no recuo | pós | 257 | 60% | 10 | 30 | 2,04 | 4,58 | 5% |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 4115 | 86% | 10 | 45 | 3,09 | 3,40 | 32% |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 1524 | 94% | 15 | 65 | 3,60 | 4,17 | 35% |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 1785 | 89% | 10 | 40 | 2,81 | 3,25 | 33% |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 806 | 62% | 15 | 35 | 2,76 | 2,24 | 26% |
| O que fazer sem a trava: Entrar ou recompor | todas | 2032 | 87% | 10 | 50 | 2,97 | 4,15 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pré | 595 | 95% | 15 | 65 | 4,65 | 5,55 | 47% |
| O que fazer sem a trava: Entrar ou recompor | pregão | 1093 | 88% | 10 | 50 | 2,43 | 3,88 | 46% |
| O que fazer sem a trava: Entrar ou recompor | pós | 344 | 71% | 10 | 20 | 1,76 | 2,53 | 47% |
| O que fazer sem a trava: Reduzir no repique | todas | 2711 | 88% | 10 | 50 | 3,29 | 3,15 | 10% |
| O que fazer sem a trava: Reduzir no repique | pré | 831 | 97% | 10 | 70 | 4,31 | 4,01 | 8% |
| O que fazer sem a trava: Reduzir no repique | pregão | 1263 | 90% | 10 | 50 | 3,05 | 2,97 | 11% |
| O que fazer sem a trava: Reduzir no repique | pós | 617 | 73% | 10 | 35 | 2,34 | 2,34 | 8% |
| O que fazer sem a trava: Reduzir posição | todas | 4155 | 90% | 10 | 55 | 3,17 | 3,16 | 45% |
| O que fazer sem a trava: Reduzir posição | pré | 1394 | 98% | 15 | 75 | 4,23 | 3,91 | 47% |
| O que fazer sem a trava: Reduzir posição | pregão | 2167 | 90% | 10 | 50 | 2,69 | 2,71 | 43% |
| O que fazer sem a trava: Reduzir posição | pós | 594 | 71% | 10 | 25 | 2,41 | 3,04 | 47% |
| O que fazer sem a trava: Subir o stop | todas | 2822 | 90% | 10 | 55 | 3,54 | 3,29 | 33% |
| O que fazer sem a trava: Subir o stop | pré | 1074 | 98% | 10 | 65 | 4,61 | 4,28 | 36% |
| O que fazer sem a trava: Subir o stop | pregão | 1337 | 90% | 10 | 50 | 2,87 | 2,58 | 33% |
| O que fazer sem a trava: Subir o stop | pós | 411 | 68% | 10 | 25 | 2,88 | 2,99 | 24% |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 2869 | 86% | 10 | 45 | 3,32 | 4,45 | 37% |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 1025 | 95% | 15 | 60 | 4,21 | 5,42 | 40% |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 1246 | 90% | 10 | 40 | 2,96 | 4,15 | 39% |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 598 | 60% | 15 | 25 | 2,51 | 3,37 | 29% |
| O que fazer (tela, com trava): Comprar no recuo | todas | 939 | 83% | 10 | 45 | 3,28 | 4,73 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pré | 277 | 96% | 10 | 65 | 4,77 | 5,69 | 9% |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 400 | 89% | 10 | 45 | 3,01 | 4,20 | 13% |
| O que fazer (tela, com trava): Comprar no recuo | pós | 262 | 61% | 10 | 30 | 2,04 | 4,51 | 4% |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 4638 | 86% | 10 | 45 | 3,01 | 3,25 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 1663 | 94% | 15 | 65 | 3,63 | 4,08 | 34% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 2064 | 89% | 10 | 45 | 2,67 | 3,02 | 31% |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 911 | 62% | 15 | 35 | 2,63 | 2,22 | 25% |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 2025 | 87% | 10 | 50 | 3,15 | 4,02 | 41% |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 581 | 95% | 10 | 70 | 4,96 | 5,45 | 41% |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 1094 | 88% | 10 | 50 | 2,53 | 3,82 | 43% |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 350 | 70% | 10 | 25 | 2,06 | 2,21 | 35% |
| O que fazer (tela, com trava): Reduzir no repique | todas | 2711 | 88% | 10 | 50 | 3,29 | 3,15 | 10% |
| O que fazer (tela, com trava): Reduzir no repique | pré | 831 | 97% | 10 | 70 | 4,31 | 4,01 | 8% |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 1263 | 90% | 10 | 50 | 3,05 | 2,97 | 11% |
| O que fazer (tela, com trava): Reduzir no repique | pós | 617 | 73% | 10 | 35 | 2,34 | 2,34 | 8% |
| O que fazer (tela, com trava): Reduzir posição | todas | 4155 | 90% | 10 | 55 | 3,17 | 3,16 | 45% |
| O que fazer (tela, com trava): Reduzir posição | pré | 1394 | 98% | 15 | 75 | 4,23 | 3,91 | 47% |
| O que fazer (tela, com trava): Reduzir posição | pregão | 2167 | 90% | 10 | 50 | 2,69 | 2,71 | 43% |
| O que fazer (tela, com trava): Reduzir posição | pós | 594 | 71% | 10 | 25 | 2,41 | 3,04 | 47% |
| O que fazer (tela, com trava): Subir o stop | todas | 2822 | 90% | 10 | 55 | 3,54 | 3,29 | 33% |
| O que fazer (tela, com trava): Subir o stop | pré | 1074 | 98% | 10 | 65 | 4,61 | 4,28 | 36% |
| O que fazer (tela, com trava): Subir o stop | pregão | 1337 | 90% | 10 | 50 | 2,87 | 2,58 | 33% |
| O que fazer (tela, com trava): Subir o stop | pós | 411 | 68% | 10 | 25 | 2,88 | 2,99 | 24% |
| todoD: Bom ponto de entrada | todas | 535 | 90% | 10 | 55 | 2,66 | 4,00 | 31% |
| todoD: Bom ponto de entrada | pré | 187 | 97% | 15 | 70 | 3,57 | 6,22 | 36% |
| todoD: Bom ponto de entrada | pregão | 220 | 95% | 10 | 55 | 2,60 | 3,05 | 32% |
| todoD: Bom ponto de entrada | pós | 128 | 72% | 15 | 35 | 1,40 | 2,34 | 21% |
| todoD: Comprar no recuo | todas | 227 | 83% | 10 | 45 | 3,29 | 3,73 | 9% |
| todoD: Comprar no recuo | pré | 71 | 99% | 10 | 80 | 6,27 | 5,38 | 6% |
| todoD: Comprar no recuo | pregão | 76 | 91% | 10 | 40 | 2,17 | 3,20 | 16% |
| todoD: Comprar no recuo | pós | 80 | 61% | 10 | 35 | 1,58 | 2,70 | 5% |
| todoD: Comprar: recuo na alta | todas | 1171 | 84% | 10 | 50 | 3,02 | 3,45 | 7% |
| todoD: Comprar: recuo na alta | pré | 359 | 94% | 10 | 65 | 4,82 | 5,38 | 6% |
| todoD: Comprar: recuo na alta | pregão | 471 | 93% | 10 | 55 | 2,60 | 3,01 | 8% |
| todoD: Comprar: recuo na alta | pós | 341 | 62% | 15 | 25 | 1,64 | 1,97 | 7% |
| todoD: Entrar ou recompor | todas | 648 | 88% | 10 | 55 | 3,30 | 3,80 | 33% |
| todoD: Entrar ou recompor | pré | 175 | 95% | 10 | 70 | 5,15 | 6,61 | 29% |
| todoD: Entrar ou recompor | pregão | 310 | 93% | 10 | 60 | 2,97 | 3,01 | 40% |
| todoD: Entrar ou recompor | pós | 163 | 69% | 10 | 25 | 1,85 | 2,21 | 25% |
| Trava do preço: compra que a trava virou Aguardar | todas | 2469 | 89% | 10 | 50 | 2,72 | 3,04 | 39% |
| Trava do preço: compra que a trava virou Aguardar | pré | 734 | 96% | 10 | 65 | 4,09 | 4,48 | 44% |
| Trava do preço: compra que a trava virou Aguardar | pregão | 1296 | 91% | 10 | 50 | 2,25 | 2,53 | 35% |
| Trava do preço: compra que a trava virou Aguardar | pós | 439 | 70% | 10 | 20 | 1,83 | 2,13 | 44% |

## Incoerência: comprar com preço caindo

Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar "alta confirmada" com o preço caindo no pós). Excesso em 30 e 60 min.

| Indicação | Sessão | % incoerentes | Incoerentes 30 min | Coerentes 30 min | Incoerentes 60 min | Coerentes 60 min |
|---|---|---|---|---|---|---|
| O que fazer sem a trava: Bom ponto de entrada | todas | 4% | 0,070% (107, acerto 54%) | −0,020% (2022, acerto 45%) | 0,040% (77, acerto 60%) | −0,045% (1623, acerto 46%) |
| O que fazer sem a trava: Bom ponto de entrada | pré | 3% | −0,017% (25, acerto 52%) | −0,030% (704, acerto 46%) | 0,027% (17, acerto 71%) | −0,070% (589, acerto 45%) |
| O que fazer sem a trava: Bom ponto de entrada | pregão | 5% | 0,114% (62, acerto 56%) | 0,007% (939, acerto 47%) | 0,017% (54, acerto 56%) | −0,014% (771, acerto 50%) |
| O que fazer sem a trava: Bom ponto de entrada | pós | 5% | 0,036% (23, acerto 48%) | −0,062% (406, acerto 36%) | 0,003% (15, acerto 47%) | −0,078% (297, acerto 39%) |
| O que fazer sem a trava: Comprar no recuo | todas | 10% | −0,045% (74, acerto 58%) | 0,011% (686, acerto 49%) | −0,109% (68, acerto 47%) | 0,003% (603, acerto 48%) |
| O que fazer sem a trava: Comprar no recuo | pré | 14% | −0,042% (34, acerto 56%) | 0,084% (189, acerto 52%) | −0,215% (34, acerto 41%) | 0,045% (168, acerto 46%) |
| O que fazer sem a trava: Comprar no recuo | pregão | 9% | −0,087% (32, acerto 53%) | −0,018% (308, acerto 48%) | −0,020% (30, acerto 47%) | −0,033% (279, acerto 48%) |
| O que fazer sem a trava: Comprar no recuo | pós | 6% | 0,103% (9, acerto 89%) | −0,016% (189, acerto 49%) | 0,067% (5, acerto 80%) | 0,021% (156, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | todas | 9% | 0,080% (302, acerto 54%) | −0,007% (2811, acerto 48%) | 0,078% (234, acerto 49%) | −0,029% (2338, acerto 49%) |
| O que fazer sem a trava: Comprar: alta confirmada | pré | 10% | 0,084% (108, acerto 48%) | 0,018% (934, acerto 48%) | −0,052% (93, acerto 42%) | 0,018% (771, acerto 50%) |
| O que fazer sem a trava: Comprar: alta confirmada | pregão | 10% | 0,085% (157, acerto 55%) | −0,020% (1311, acerto 49%) | 0,159% (121, acerto 50%) | −0,057% (1135, acerto 48%) |
| O que fazer sem a trava: Comprar: alta confirmada | pós | 6% | 0,074% (39, acerto 67%) | −0,022% (586, acerto 44%) | 0,137% (31, acerto 65%) | −0,002% (477, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | todas | 6% | −0,047% (81, acerto 52%) | −0,019% (1538, acerto 47%) | −0,007% (68, acerto 53%) | −0,000% (1267, acerto 48%) |
| O que fazer sem a trava: Entrar ou recompor | pré | 5% | −0,052% (20, acerto 50%) | 0,006% (441, acerto 47%) | 0,017% (19, acerto 53%) | 0,036% (374, acerto 44%) |
| O que fazer sem a trava: Entrar ou recompor | pregão | 6% | −0,003% (56, acerto 48%) | −0,011% (864, acerto 49%) | 0,032% (50, acerto 46%) | 0,012% (723, acerto 51%) |
| O que fazer sem a trava: Entrar ou recompor | pós | 6% | −0,386% (10, acerto 60%) | −0,086% (247, acerto 41%) | −0,627% (7, acerto 71%) | −0,100% (196, acerto 41%) |
| O que fazer (tela, com trava): Bom ponto de entrada | todas | 5% | 0,025% (102, acerto 54%) | −0,028% (1796, acerto 44%) | 0,015% (78, acerto 55%) | −0,050% (1451, acerto 46%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pré | 3% | −0,017% (25, acerto 52%) | −0,040% (624, acerto 45%) | 0,014% (20, acerto 60%) | −0,075% (526, acerto 45%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pregão | 5% | 0,037% (55, acerto 56%) | −0,005% (828, acerto 45%) | −0,019% (47, acerto 53%) | −0,025% (687, acerto 48%) |
| O que fazer (tela, com trava): Bom ponto de entrada | pós | 5% | 0,035% (24, acerto 46%) | −0,058% (368, acerto 38%) | −0,028% (18, acerto 44%) | −0,086% (271, acerto 42%) |
| O que fazer (tela, com trava): Comprar no recuo | todas | 9% | −0,004% (67, acerto 58%) | 0,004% (679, acerto 49%) | −0,076% (58, acerto 47%) | −0,003% (594, acerto 47%) |
| O que fazer (tela, com trava): Comprar no recuo | pré | 13% | 0,013% (30, acerto 57%) | 0,061% (185, acerto 51%) | −0,159% (29, acerto 38%) | 0,023% (164, acerto 46%) |
| O que fazer (tela, com trava): Comprar no recuo | pregão | 7% | −0,057% (26, acerto 54%) | −0,023% (308, acerto 47%) | −0,009% (24, acerto 50%) | −0,040% (277, acerto 47%) |
| O que fazer (tela, com trava): Comprar no recuo | pós | 7% | 0,073% (12, acerto 75%) | −0,007% (187, acerto 50%) | 0,045% (6, acerto 67%) | 0,030% (156, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | todas | 12% | 0,061% (401, acerto 54%) | −0,003% (2985, acerto 48%) | 0,070% (284, acerto 48%) | −0,026% (2428, acerto 48%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pré | 12% | 0,025% (130, acerto 48%) | 0,023% (991, acerto 48%) | −0,100% (102, acerto 40%) | 0,006% (800, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pregão | 14% | 0,083% (216, acerto 56%) | −0,003% (1397, acerto 49%) | 0,136% (150, acerto 47%) | −0,046% (1176, acerto 49%) |
| O que fazer (tela, com trava): Comprar: alta confirmada | pós | 8% | 0,068% (57, acerto 61%) | −0,039% (623, acerto 43%) | 0,027% (48, acerto 60%) | −0,024% (499, acerto 47%) |
| O que fazer (tela, com trava): Entrar ou recompor | todas | 6% | 0,049% (74, acerto 54%) | −0,015% (1469, acerto 48%) | 0,070% (60, acerto 60%) | 0,014% (1196, acerto 48%) |
| O que fazer (tela, com trava): Entrar ou recompor | pré | 6% | 0,036% (18, acerto 50%) | −0,015% (425, acerto 48%) | 0,101% (14, acerto 64%) | 0,034% (363, acerto 44%) |
| O que fazer (tela, com trava): Entrar ou recompor | pregão | 6% | 0,066% (47, acerto 53%) | −0,013% (831, acerto 49%) | 0,044% (42, acerto 50%) | 0,020% (683, acerto 51%) |
| O que fazer (tela, com trava): Entrar ou recompor | pós | 8% | 0,057% (15, acerto 60%) | −0,029% (227, acerto 44%) | 0,146% (10, acerto 80%) | −0,044% (178, acerto 43%) |
| O que fazer sem a trava: Reduzir no repique | todas | 65% | 0,047% (1537, acerto 56%) | 0,032% (788, acerto 51%) | 0,067% (1372, acerto 55%) | 0,079% (615, acerto 55%) |
| O que fazer sem a trava: Reduzir no repique | pré | 73% | 0,039% (492, acerto 55%) | −0,033% (168, acerto 46%) | 0,104% (447, acerto 57%) | 0,017% (143, acerto 55%) |
| O que fazer sem a trava: Reduzir no repique | pregão | 64% | 0,074% (750, acerto 57%) | 0,076% (408, acerto 54%) | 0,050% (677, acerto 53%) | 0,131% (323, acerto 58%) |
| O que fazer sem a trava: Reduzir no repique | pós | 57% | −0,004% (301, acerto 54%) | −0,003% (216, acerto 48%) | 0,052% (268, acerto 58%) | 0,008% (166, acerto 51%) |
| O que fazer sem a trava: Reduzir posição | todas | 9% | 0,010% (295, acerto 52%) | 0,022% (3285, acerto 52%) | 0,061% (263, acerto 52%) | 0,046% (2737, acerto 52%) |
| O que fazer sem a trava: Reduzir posição | pré | 8% | 0,131% (78, acerto 62%) | 0,015% (1036, acerto 52%) | 0,183% (74, acerto 62%) | 0,061% (891, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pregão | 10% | −0,108% (185, acerto 49%) | 0,032% (1782, acerto 53%) | 0,062% (177, acerto 50%) | 0,045% (1491, acerto 53%) |
| O que fazer sem a trava: Reduzir posição | pós | 6% | 0,313% (34, acerto 47%) | −0,001% (484, acerto 47%) | −0,183% (31, acerto 39%) | −0,025% (411, acerto 44%) |
| O que fazer sem a trava: Subir o stop | todas | 15% | 0,108% (384, acerto 56%) | −0,033% (2105, acerto 46%) | 0,120% (365, acerto 57%) | −0,039% (1919, acerto 47%) |
| O que fazer sem a trava: Subir o stop | pré | 15% | 0,039% (152, acerto 51%) | −0,025% (782, acerto 52%) | 0,039% (148, acerto 57%) | −0,010% (727, acerto 52%) |
| O que fazer sem a trava: Subir o stop | pregão | 15% | 0,110% (196, acerto 54%) | −0,034% (1024, acerto 43%) | 0,100% (188, acerto 51%) | −0,050% (946, acerto 46%) |
| O que fazer sem a trava: Subir o stop | pós | 12% | 0,526% (40, acerto 90%) | −0,042% (309, acerto 40%) | 0,670% (34, acerto 88%) | −0,041% (270, acerto 42%) |
| O que fazer (tela, com trava): Reduzir no repique | todas | 65% | 0,047% (1537, acerto 56%) | 0,032% (788, acerto 51%) | 0,067% (1372, acerto 55%) | 0,079% (615, acerto 55%) |
| O que fazer (tela, com trava): Reduzir no repique | pré | 73% | 0,039% (492, acerto 55%) | −0,033% (168, acerto 46%) | 0,104% (447, acerto 57%) | 0,017% (143, acerto 55%) |
| O que fazer (tela, com trava): Reduzir no repique | pregão | 64% | 0,074% (750, acerto 57%) | 0,076% (408, acerto 54%) | 0,050% (677, acerto 53%) | 0,131% (323, acerto 58%) |
| O que fazer (tela, com trava): Reduzir no repique | pós | 57% | −0,004% (301, acerto 54%) | −0,003% (216, acerto 48%) | 0,052% (268, acerto 58%) | 0,008% (166, acerto 51%) |
| O que fazer (tela, com trava): Reduzir posição | todas | 9% | 0,010% (295, acerto 52%) | 0,022% (3285, acerto 52%) | 0,061% (263, acerto 52%) | 0,046% (2737, acerto 52%) |
| O que fazer (tela, com trava): Reduzir posição | pré | 8% | 0,131% (78, acerto 62%) | 0,015% (1036, acerto 52%) | 0,183% (74, acerto 62%) | 0,061% (891, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pregão | 10% | −0,108% (185, acerto 49%) | 0,032% (1782, acerto 53%) | 0,062% (177, acerto 50%) | 0,045% (1491, acerto 53%) |
| O que fazer (tela, com trava): Reduzir posição | pós | 6% | 0,313% (34, acerto 47%) | −0,001% (484, acerto 47%) | −0,183% (31, acerto 39%) | −0,025% (411, acerto 44%) |
| O que fazer (tela, com trava): Subir o stop | todas | 15% | 0,108% (384, acerto 56%) | −0,033% (2105, acerto 46%) | 0,120% (365, acerto 57%) | −0,039% (1919, acerto 47%) |
| O que fazer (tela, com trava): Subir o stop | pré | 15% | 0,039% (152, acerto 51%) | −0,025% (782, acerto 52%) | 0,039% (148, acerto 57%) | −0,010% (727, acerto 52%) |
| O que fazer (tela, com trava): Subir o stop | pregão | 15% | 0,110% (196, acerto 54%) | −0,034% (1024, acerto 43%) | 0,100% (188, acerto 51%) | −0,050% (946, acerto 46%) |
| O que fazer (tela, com trava): Subir o stop | pós | 12% | 0,526% (40, acerto 90%) | −0,042% (309, acerto 40%) | 0,670% (34, acerto 88%) | −0,041% (270, acerto 42%) |
| Entrada ✅: sim | todas | 4% | −0,020% (157, acerto 50%) | −0,013% (3275, acerto 45%) | −0,031% (114, acerto 56%) | −0,031% (2557, acerto 47%) |
| Entrada ✅: sim | pré | 3% | −0,022% (38, acerto 47%) | −0,010% (1159, acerto 48%) | 0,046% (29, acerto 66%) | −0,040% (923, acerto 48%) |
| Entrada ✅: sim | pregão | 4% | −0,046% (90, acerto 52%) | 0,001% (1499, acerto 46%) | −0,103% (74, acerto 51%) | −0,017% (1224, acerto 49%) |
| Entrada ✅: sim | pós | 4% | 0,062% (31, acerto 48%) | −0,053% (666, acerto 36%) | 0,035% (21, acerto 48%) | −0,064% (481, acerto 40%) |
| Divergência hot: sim | todas | 15% | 0,072% (548, acerto 50%) | −0,023% (3119, acerto 48%) | −0,008% (491, acerto 47%) | −0,060% (2840, acerto 48%) |
| Divergência hot: sim | pré | 13% | 0,104% (151, acerto 53%) | 0,013% (977, acerto 48%) | −0,009% (136, acerto 43%) | −0,063% (890, acerto 47%) |
| Divergência hot: sim | pregão | 18% | 0,080% (332, acerto 49%) | −0,038% (1526, acerto 49%) | 0,019% (317, acerto 47%) | −0,074% (1438, acerto 49%) |
| Divergência hot: sim | pós | 10% | −0,030% (71, acerto 49%) | −0,044% (634, acerto 45%) | −0,058% (63, acerto 49%) | −0,039% (564, acerto 45%) |

## O que NÃO foi testado

- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.
- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.
- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).
- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.
- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.
- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).
