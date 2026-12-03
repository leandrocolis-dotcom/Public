# Erros nos dados: como corrigimos (diagnóstico de 20/11/2026)

## Mapa das correções (da fonte à tela)

| Camada            | Onde                                                         | O que corrige                                                                                                                             |
| ----------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Robô da base      | `scripts/update_prices.py` → `data/prices.json`, `flow.json` | Ativo sem dado repete o último preço e fica marcado (`last_real`); câmbio `=X` recua 1 dia (`fix_fx_dates`)                               |
| Robô da base      | `scripts/price_guard.py` (novo, 20/11)                       | A base nunca anda para trás: calendário mais curto não é gravado; ativo dos EUA que perdeu o último pregão mantém o valor publicado       |
| Robô da base      | `scripts/fut-adjust.mjs`                                     | Futuro contínuo trocado pelo contrato vigente (contínuo congelado, salto falso na rolagem); barra da noite descartada (`isEveningFutBar`) |
| Robô da base      | `scripts/update-hist.mjs` (`mergeBars`)                      | Fechamento antigo que mudou > tolerância = desdobramento: baixa os 2 anos de novo                                                         |
| Antes de publicar | `scripts/verify-data.mjs`                                    | Formato, datas, lacunas, saltos > 10 desvios, motor recalculado: erro (✗) impede o commit                                                 |
| App               | `assets/live.js` (`overlay`)                                 | Último pregão recebe o preço ao vivo; ponto anterior vira o `pc` oficial da cotação (se a diferença < 25%); split detectado e reescalado  |
| App               | `assets/live-feed.js` (`mergeLive`)                          | Pacote mais velho que o dado que o app já tem não sobrescreve                                                                             |
| App               | Laboratório › Verificação (`assets/checks.js`)               | Mostra o que divergiu: base × cotação, Yahoo × Nasdaq, variações > 15%, posições sem preço                                                |

Ver também `docs/COERENCIA.md` (variação do dia igual em todas as telas) e `docs/FUTUROS.md`.

## Diagnóstico de 20/11/2026 (cotações das 13:35 UTC × base publicada)

1. **Corrigido: a base perdia o último pregão à noite.** As rodadas do cron que o GitHub atrasa para depois da
   meia-noite UTC recebiam do Yahoo o histórico sem o pregão do dia. Em 40 publicações (03 a 20/11), 7 noites
   tiraram o último pregão de 183 a 194 ativos (ex.: 05/11 01:00 UTC, de 04/11 voltou a 03/11) e em 20/11 02:26
   UTC 36 ETFs voltaram a repetir o preço de 18/11 no lugar do de 19/11 (MTUM 65,21 em vez de 63,90). Na tela o
   app escondia o erro (preço ao vivo e fechamento anterior oficial por cima); robôs e estudos que leem a base
   gravavam o dado velho por horas. Correção: `scripts/price_guard.py`, testado nos dois casos reais.
2. **Aberto: bolsas da Ásia com data deslocada.** `^HSI`, `^TWII`, `^AXJO` guardam o fechamento local de 19/11 na
   linha de 18/11 e, na de 19/11, o preço do meio da sessão de 20/11 capturado na rodada da noite. O dia mostrado
   no app está certo (vem da cotação: `localMove` no regime e `pc` no overlay); o erro fica na série histórica
   (médias e desvios dessas razões). Precisa conferir a data das barras no Yahoo (fuso) antes de mexer, como foi
   feito com o câmbio.
3. **Aberto: `^MERV` parado desde 16/10/2026.** A cotação do Yahoo não atualiza há 35 dias e o ativo não tem
   histórico no `flow.json`; o quadro "Bolsas Américas" mostra um preço velho.
4. **Corrigido: falso alarme na Verificação:** UVIX (+24%) aparece em "variações acima de 15% sem alavancagem" porque o
   pacote do canal não traz o nome e o UVIX não estava em `KNOWN_LEVERAGED` (corrigido: UVIX 2x e SVIX inverso).
5. **Esperado, não é erro:** futuros de boi e porco (`LE=F`, `HE=F`: último negócio × ajuste oficial) e cripto
   (referência de 24 h × fechamento UTC) divergem da base todo dia; o app usa o `pc` oficial na tela.

## 02/12/2026: pêndulo "favorável ao risco" de madrugada com os futuros em queda

Relato do usuário (05:45 de Brasília, 03:45 de NY): Início com +23 "levemente favorável ao risco" e o histórico de
1h entre +24 e +35, enquanto futuros e demais métricas mostravam aversão desde o fechamento de 01/12. Medido com
barras de 5 min e o motor do app: a nota do dia certa ficou entre −4 e −9 a noite toda. Três defeitos, todos
corrigidos na origem, com testes que falham no código antigo:

1. **`regimeAt` (`assets/regime-history.js`) com a base sem o fechamento de referência** usava calado o anterior:
   de madrugada, com a base parada em 30/11 (robô do fechamento atrasado ou cópia velha no aparelho), a nota somava
   o pregão inteiro de 01/12 (alta) e dava +38 a +40. Agora reconstrói o fechamento de referência pela barra de cada
   ativo no fechamento de NY (sem barra, a razão fica de fora): −6 a −13 com a base velha. Afetava o histórico
   "Como andou o regime", a velocidade do humor, o radar de virada e os avisos 🧭/🔄 do servidor toda noite até o
   robô publicar.
2. **`overlay` (`assets/live.js`) no modo Off depois da meia-noite** gravava como "ontem" o `pc` do Yahoo (que até a
   abertura ainda é o de dois pregões atrás) e apagava o pregão de 01/12 da base do app (SPY 739,05 → 732,92). Agora
   o anterior da linha de agora é o fechamento regular (`regP`) e, se a base não tem esse pregão, ele entra como
   linha própria. Vale para `flow.json` e `prices.json` no app.
3. **Lote de barras do pêndulo cortado** (`api/intraday.js`): o pêndulo pede 42 símbolos, o limite era 40 e a
   chave em ordem alfabética deixava `^VIX` e `^VIX3M` por último: o VIX nunca chegava às janelas 1h/3h/5h, ao
   histórico, à velocidade e ao radar (bloco "VIX e vol" parado em +8 com o VIX subindo, cerca de +10 pontos
   falsos de risco). Limite 48 e excedente agora aparece em `missing` (nunca some calado); teste garante que o
   pêndulo cabe no lote.

Depois (03:55 de NY): nota do dia −9 e janela de 1h −22 "levemente defensivo", iguais com a base nova ou velha, e a
tela bate com o cálculo no mesmo instante. Em aberto (decisão do usuário): de madrugada, o "dia" da carteira e das
telas é `p / pc`, e o `pc` do Yahoo ainda é de dois pregões atrás; mostra o pregão de ontem + noite (desenho atual,
espelha o Investing à noite).

## 03/12/2026: bolsas da Ásia com o último pregão repetindo a véspera

- **Sintoma:** em `data/flow.json`, toda rodada do fechamento gravava o último pregão de Nikkei, Kospi, Hang Seng, Taiex e Nifty igual ao anterior (02/12: Nikkei 60.355 de 01/12 no lugar de 60.632). A Europa saía certa.
- **Causa:** o yfinance carimba a última barra com a data LOCAL da bolsa. O fechamento roda às 21–23 h UTC, quando na Ásia já é o dia seguinte: a barra saía datada amanhã, fora do calendário do SPY, e o `ffill` repetia a véspera. Prova: às 17:57 UTC de 02/12 o Nifty (23:27 em Mumbai) saiu certo e o Nikkei (02:57 do dia 03 em Tóquio) não.
- **Correção:** `fix_ahead_dates` em `scripts/update_prices.py`: faltando o valor no último pregão de NY e havendo UMA barra no dia seguinte, ela volta para o último pregão. Bolsa em feriado local fica sem valor (o `ffill` segue valendo). Limite: na rodada de reserva de 01:13 UTC, com Tóquio já negociando, uma sessão genuína de hoje sem barra de ontem seria puxada para ontem (só acontece se ontem não houve barra).
- **Efeito na tela:** `sinceNyClose` usa esse fechamento para tirar o que NY andou depois da sessão local; com a véspera repetida, a bolsa aberta da Ásia era corrigida pela variação errada.
