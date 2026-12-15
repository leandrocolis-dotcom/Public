# Especificação V1 – Motor Intraday: Abertura (M1), Tendência (M2) e Risco (M3)

Texto do usuário (14/12/2026), copiado sem alteração de regra. [V1] = implementar; [HIPÓTESE] = parâmetro
configurável ou variante só em sombra (log, sem push); [FORA] = não implementar. Onde a spec não cobre um caso:
registrar no log com flag `caso_nao_especificado` e reportar ao usuário, nunca decidir em silêncio.

## 0. PRINCÍPIOS GERAIS [V1]

- Só alertas. Sem ordens automáticas, escalonamento de posição ou novo score.
- M1, M2 e a deterioração de M3 usam SOMENTE candles fechados. Candles provisórios nunca entram em regra.
- O limite de risco do usuário (M3) é o único monitor que reage a preço em tempo real.
- VWAP, IFR, divergências, failure swing, RVOL, score, qualidade, alinhamento e estrutura 30/60 são CONTEXTO gravado no instante do evento. Não liberam nem bloqueiam alertas.
- Reaproveitar cálculos existentes quando forem equivalentes. ATR de 1 min e ATR de 5 min são calculados separadamente; cada evento registra qual foi usado.
- Streaming e replay produzem eventos idênticos com os mesmos dados e a mesma ordem de chegada. OHLC sozinho não reproduz horário intrabar; não prometer isso.
- O replay usa apenas a informação disponível na hora (inclusive a abertura proxy, se a oficial chegou depois). Nunca reescrever eventos emitidos.
- ETF alavancado/inverso: sinal e execução simulada no próprio ETF; se o subjacente estiver fechado, proxy setorial apenas como contexto (flag subjacente_fechado). Prêmio/desconto sem referência contemporânea confiável = "indisponível". Não multiplicar retorno do índice.
- Universo por data inclui ativos depois deslistados; preços ajustados por splits/grupamentos.

## 1. TEMPO, JANELAS E DADOS FALTANTES [V1]

- Cada candle é identificado pelo HORÁRIO DE FECHAMENTO. Minuto da sessão = minutos entre a abertura regular e o fechamento do candle (09:30–09:31 ET = minuto 1).
- Todas as janelas são em tempo de relógio, não em contagem de candles.
- Janela completa obrigatória: qualquer regra que dependa de "N candles anteriores" exige os N minutos de relógio consecutivos presentes. Se faltar algum, NÃO emitir o sinal; registrar evento janela_incompleta com a regra que teria sido avaliada. Vale para A/B/D, gradual, EMERGENTE, SOB_PRESSAO e deterioração.
- Minuto sem candle: nunca fabricar candle (nem repetindo o fechamento anterior). Quando o feed permitir distinguir, registrar o motivo como "sem_negocio" ou "dado_ausente", só no log. [HIPÓTESE] Avaliar na V2 se minutos "sem_negocio" podem contar como candle válido em ativos pouco líquidos.
- Candle de 5 min: agregado a partir do mesmo fluxo de candles de 1 min fechados, em blocos alinhados a 09:30. É "completo" só com os 5 candles de 1 min presentes. Candle de 5 min incompleto NÃO cria pivô, NÃO monta escada e NÃO sobe protegido.
- Invalidação no 5 min: candle de 5 min COMPLETO fechando abaixo de um protegido já registrado invalida, sem precisar reconstruir pivôs. Candle de 5 min incompleto fechando abaixo do protegido → evento invalidacao_pendente (log + card), sem transição de estado. Resolução no próximo 5 min completo: fecha abaixo do protegido → INVALIDADA; fecha acima → evento pendente_descartada (log + card). M3 continua ativo durante a pendência.
- Paralisação: não estende janelas; não fabricar candles; nenhuma escada ou pivô atravessa paralisação. Retomar quando houver histórico consecutivo suficiente. Eventos cuja janela tocou paralisação recebem flag pos_paralisacao.
- Início da sessão: nada do pré-mercado entra em nenhuma janela. [Adendo 15/12/2026, pedido do usuário: o pré (4:00–9:30) e o pós (16:00–20:00) rodam como sessões PRÓPRIAS, só M2 e M3, com as mesmas regras; ver `docs/MOTOR-INTRADAY.md`.]
- A falta de candles NUNCA desativa o limite de risco do usuário.
- Sem novos EMERGENTE nos últimos 15 min da sessão. Todos os estados encerram no fechamento regular e não passam para o dia seguinte.
- Publicação: uma transição de 5 min só é publicada quando o candle de 1 min correspondente ao fechamento foi processado.
- Cobertura: registrar por ativo/sessão o % de minutos com candle válido e quantos sinais foram bloqueados por janela_incompleta.

## 2. M1 – ALERTA DE ABERTURA

### 2.1 Referências [V1]

- prev_close ajustado; open_ref + origem (oficial | proxy_primeiro_candle) + horário de disponibilidade.
- GAP_BAIXA: open_ref vs prev_close. Recuperação = (close − open_ref) / (prev_close − open_ref). Alvo fixo = prev_close.
- QUEDA_POS_ABERTURA: open_ref vs min_corrente. Recuperação = (close − min_corrente) / (open_ref − min_corrente). Alvo fixo = open_ref.
- Os dois tipos são calculados e registrados separadamente; nunca escolher retroativamente o de melhor R/R.
- Máxima do opening range: referência adicional exibida; duração em configuração; "em formação" até a janela fechar; nunca entra em alertas anteriores ao fechamento da janela.

### 2.2 Qualificação e janela [V1]

- Choque ≥ 2% [HIPÓTESE: limiar adaptativo por percentil/ATR roda em sombra], qualificável com fechamentos até o minuto 20, usando a mínima conhecida em cada fechamento.
- Novos alertas até o fechamento do minuto 60, inclusive.
- A/B/D e gradual exigem os 3 minutos de relógio consecutivos anteriores ao candle do sinal, da sessão regular → primeiro disparo possível no 4º minuto. Choque qualificado antes disso: registrar horário e flag choque_antes_da_janela_minima, sem descartar o episódio.

### 2.3 Variantes [V1]

- Mínima de referência (para "não tocar a mínima" em A/B/gradual) = min_corrente do tipo de episódio.
- A: close > maior máxima dos 3 candles anteriores; recuperação ≥ 20%; o candle do sinal não toca a mínima de referência.
- B: igual a A, após 3 candles sem tocar a mínima (o 3º pode ser o candle do sinal). Toque exato reinicia a contagem.
- D: low do candle estritamente < min_anterior; close > maior máxima dos 3 anteriores; recuperação ≥ 20% (na queda pós-abertura, com a nova mínima).
- Recuperação gradual (rótulo próprio, não conta como A): ≥ 3 candles fechados após a mínima de referência sem tocá-la e recuperação ≥ 20%, sem rompimento. Nova mínima reinicia a contagem. Se houver rompimento no mesmo candle, classificar como A/B/D.
- C (fundo mais alto + rompimento): só "confirmação em observação", sem push.

### 2.4 Ordem em cada fechamento de 1 min [V1]

1. invalidar alertas anteriores → 2) min_anterior = min_corrente; atualizar min_corrente e qualificação → 3) avaliar A/B/D/gradual → 4) gravar eventos.
   Se o mesmo candle invalida e qualifica D: invalidação primeiro, depois D (se houver tentativa).

### 2.5 Mínima congelada, invalidação, stop e tentativas [V1]

- min_congelada:
  - A e B: min_corrente no fechamento do candle do alerta (após o passo 2 da ordem acima).
  - D: mínima do próprio candle do alerta.
- Invalidação do padrão: candle fechado posterior com low estritamente < min_congelada. Toque exato não invalida.
- Stop simulado = min_congelada − folga; folga = max(1 tick, 0,05 × ATR 1 min congelado) [HIPÓTESE: 0,05]. Sem ATR: 1 tick + flag atr_indisponivel. Arredondar para baixo ao tick.
- Invalidação NÃO encerra a operação simulada; saída simulada só por alvo, stop ou horizonte de 30 min.
- Até 2 tentativas por (tipo × variante × timeframe); a 2ª só após invalidar a 1ª. 3º sinal = suprimido, registrado como sinal bruto.
- 2ª tentativa com a 1ª simulação aberta: duas simulações independentes, sobreposição registrada; comparação principal por episódio usa só a 1ª.

## 3. M2 – TENDÊNCIA (pregão inteiro, com ou sem choque)

### 3.1 Definições estruturais (5 min completos) [V1]

- Pivô de fundo em t: low[t] < low[t−1] e low[t] <= low[t+1]. Só existe após o fechamento de t+1. Os três candles (t−1, t, t+1) precisam estar completos e consecutivos, sem paralisação entre eles. Espelho para topo: high[t] > high[t−1] e high[t] >= high[t+1].
- Topo entre os fundos: maior máxima dos candles de 5 min do 1º ao 2º fundo, incluindo ambos.
- Confirmação por PIVÔ: dois fundos confirmados, o 2º mais alto que o 1º, ambos dentro dos últimos 30 min de relógio [HIPÓTESE: 45 min em sombra; 15 min só log], e fechamento de 5 min > topo entre eles. Protegido = 2º fundo.
- Confirmação por ESCADA: exatamente três candles completos e consecutivos C1, C2, C3 com low(C1) < low(C2) < low(C3), high(C1) < high(C2) < high(C3) e close(C3) > high(C1). Protegido = low(C1).
- A janela de 30 min limita só a BUSCA de pivôs. Tendência confirmada vale até invalidação ou fim do pregão.
- Pivô e escada podem confirmar sem EMERGENTE prévio.
- Empate no mesmo fechamento (pivô e escada): uma única confirmação; protegido = nível do pivô; nível da escada gravado em paralelo. Não trocar depois.

### 3.2 Estados (alta; baixa é espelhada) [V1]

SEM_TENDENCIA (ausência de evidência, não lateralização)
→ EMERGENTE: close de 1 min > maior máxima dos 5 min anteriores (janela completa → primeiro disparo possível no minuto 6). Guarda base_emergente = menor mínima desses 5 min, max_emergente e t_emergente.
EMERGENTE (candidato, não tendência)
→ CONFIRMADA: por pivô ou escada.
→ FALHOU: close de 1 min < base_emergente → SEM_TENDENCIA.
→ EXPIRADA: 30 min de relógio sem confirmação → SEM_TENDENCIA.
Novos rompimentos com EMERGENTE ativo só atualizam max_emergente; sem evento.
CONFIRMADA (guarda protegido, motivo PIVO|ESCADA, t_confirmacao)

- Continuidade: novo avanço não gera novo EMERGENTE. O protegido só sobe:
  - pivô: novo fundo confirmado mais alto que o protegido + fechamento de 5 min acima do topo entre o protegido e esse fundo → protegido = novo fundo;
  - escada: nova janela de 3 candles consecutivos satisfaz a regra completa → protegido = low(C1 da nova janela). Máxima nova com fechamento fraco não sobe o protegido;
  - nunca desce.
- Subestado SOB_PRESSAO (1 min): close < menor mínima dos 5 min anteriores [HIPÓTESE: variante 3 min em sombra].
  Sai com close de 1 min > maior máxima dos 5 min anteriores, ou quando o protegido sobe.
- Com alta confirmada, M2 não avalia baixa emergente; rompimento de baixa no 1 min vira SOB_PRESSAO.
  → INVALIDADA: close de 5 min completo < protegido → SEM_TENDENCIA. Não declarar baixa automaticamente.
- Contexto exibido: "minutos desde o último avanço". [HIPÓTESE] rótulo "sem avanço há X min" após 45 min.

### 3.3 Rearme [V1]

- Não emitir FALHOU/EXPIRADA e novo EMERGENTE na mesma direção no mesmo fechamento.
- Trava de rearme: novo EMERGENTE após FALHOU/EXPIRADA só com close > max_emergente anterior OU após 10 min de relógio. [HIPÓTESE: valor 10 e a própria trava; parâmetro configurável, testado contra "sem trava"]

### 3.4 Variantes em sombra [HIPÓTESE]

- Emergente-10 e Donchian-20 (close > maior máxima dos 20 min anteriores), cada um com máquina de estados, base, expiração e rearme PRÓPRIOS. Não herdam estado do Emergente-5. Sem push.

## 4. M3 – RISCO DA POSIÇÃO COMPRADA [V1]

- Existe só quando o usuário informa uma posição. Independente de M1 e M2.
- Limite de risco do usuário: avaliado a cada cotação; ativo mesmo sem candles, pivô ou tendência.
- Deterioração no fechamento de 1 min, duas regras gravadas em paralelo:
  (a) close < menor mínima dos 3 min anteriores [HIPÓTESE: 5 min em paralelo];
  (b) close < último fundo ascendente confirmado = o pivô de fundo de 5 min confirmado mais recente que seja mais alto que o pivô de fundo confirmado anterior, dentro da sessão. Existe independentemente do estado de M2. Se não houver, (b) fica inativa com flag sem_fundo_ascendente; (a) continua funcionando.
- ETF inverso: indicar explicitamente que alta do subjacente = deterioração para quem está comprado no ETF.

## 5. PRECEDÊNCIA NO MESMO TIMESTAMP [V1]

0. M3 limite ao vivo (fora do ciclo, por cotação).
1. M1: invalidações.
2. M2 5 min: confirmar pivôs → atualizar escada → invalidação do protegido (ou pendência) → confirmação/continuidade.
3. M2 1 min: FALHOU/EXPIRADA → EMERGENTE → SOB_PRESSAO/saída. Se o 5 min invalidou neste timestamp, NÃO emitir SOB_PRESSAO.
4. M1: atualizar mínima; avaliar A/B/D/gradual.
5. M3: deterioração no fechamento (pode registrar mesmo quando M2 invalidou).
6. Gravar eventos e consolidar card/push.

## 6. CARD, PUSH E DEDUPLICAÇÃO [V1]

- Um card por ativo/sessão com três linhas: Abertura | Tendência | Risco. Não sobrescreve os cenários existentes; mostra estado, horário da transição, nível protegido e motivo (ex.: "Alta confirmada (pivô) no 5 min, sob pressão no 1 min; fundo protegido 50,20 intacto"). Funciona com qualquer score.
- Push: A/B/D (consolidado), EMERGENTE, CONFIRMADA, INVALIDADA e eventos de M3.
- Sem push (só card/log): SOB_PRESSAO, SAIU_PRESSAO, FALHOU, EXPIRADA, subida do protegido, invalidacao_pendente, pendente_descartada, janela_incompleta, variantes em sombra.
- A e B no mesmo fechamento: dois registros, um push "A+B". Variante posterior com notificação ativa: atualiza o card, sem push. Rearme após invalidação pode gerar push.
- A/B/D e EMERGENTE na mesma direção com alerta de abertura ativo e dentro da janela de deduplicação: atualiza o card, sem novo push; eventos separados no log. Janela = 10 min [HIPÓTESE].
- Card Comprador: "Invalidação do padrão" e "Stop simulado" exibidos separadamente; "R/R indicativo no fechamento do sinal" e, depois, "R/R na entrada simulada". Nunca preencher preço futuro no evento original.
- A deduplicação visual não altera denominadores nem registros.

## 7. LOG [V1]

- Estado do alerta (ativo | invalidado | suprimido | expirado) separado do resultado da simulação (pendente | sem_entrada | sem_entrada_para_alvo | alvo | stop | tempo | tempo_truncado | ambiguo).
- AlertLog M1: ativo, data, timeframe, tipo, variante, minuto, open_ref + origem + disponibilidade, prev_close, min_anterior, min_corrente, min_congelada, tick, ATR 1m congelado, stop, preço do sinal, entrada simulada, alvo, R inicial ($ e ATR), contexto, flags, estados.
- TrendLog M2: módulo/variante, transição, horário, motivo (PIVO|ESCADA|ambos), níveis do pivô e da escada, protegido antes/depois, base_emergente, max_emergente, ATR 1m e 5m congelados, contexto, flags (janela_incompleta, pos_paralisacao, invalidacao_pendente, pendente_descartada).
- RiskLog M3: limite (horário intrabar se houver cotações; candle se só OHLC), deterioração (a)/(b), flag sem_fundo_ascendente, posição de referência.
- EpisodeLog: elegível, qualificação, choque antes da janela mínima, variantes que alertaram, sem alerta.
- CoverageLog: % de minutos válidos por ativo/sessão, sinais bloqueados por janela_incompleta, motivo (sem_negocio | dado_ausente) quando disponível.

## 8. PLANO DE BACKTEST [HIPÓTESE – nada aqui é resultado]

Fora da V1 (só hipóteses registradas). Pontos usados pela simulação do M1: entrada na abertura do candle seguinte
(com OHLC), nunca no fechamento que gerou o alerta; alvo e stop no mesmo candle com OHLC = ambíguo com cenários
pessimista e otimista; horizonte de 30 min que ultrapassa o fechamento = sair no fechamento regular,
sim_result = tempo_truncado.

## 9. FORA DE ESCOPO [FORA]

Ordens automáticas; escalonamento de posição; score como gatilho; novo score; regressão logística; filtro de notícias; A/B/D fora da janela de abertura; baixa automática após invalidação de alta; push de SOB_PRESSAO; contar minutos "sem_negocio" como candle válido.

## 10. TESTES DE ACEITAÇÃO [V1] (fixtures explícitos; horário = fechamento do candle; tick 0,01)

Base comum de M1, salvo indicação: prev_close 29,00; open_ref oficial 29,00 (sem GAP_BAIXA); choque qualificado.

### M1

- T1 V: máximas 09:34–09:38 = 28,00 / 26,80 / 25,10 / 24,95 / 25,05; mínima do episódio 24,00 às 09:38. 09:39: low 24,30, close 25,20 → A dispara às 09:39 (25,20 > 25,10; recuperação 24%); min_congelada 24,00. B não (sem 3 candles de estabilização). D não (sem nova mínima). Emergente-5 não (precisa fechar > 28,00).
- T2 Repique falso: T1 com ATR 1 min congelado = 0,50 → folga = max(0,01; 0,025) = 0,025 → stop simulado 23,97 (arredondado para baixo). 09:40: open 25,10, low 23,90 → A invalidado às 09:40 (23,90 < 24,00); entrada simulada 25,10; stop atingido no mesmo candle → sim_result = stop; R realizado ≤ −1R conforme o preço de execução simulado; min_corrente 23,90; tentativas de A = 1.
- T2b Mesmo cenário com ATR 1 min = 3,00 → folga 0,15 → stop 23,85 → padrão invalidado, stop não atingido, simulação segue.
- T3 D: máximas 09:35–09:37 = 25,10 / 24,95 / 25,05; min_corrente 24,30. 09:38: low 24,00, close 25,20 → só D; recuperação 24% com a nova mínima; min_congelada 24,00.
- T4 Após o alerta de T3, candle com low exatamente 24,00 → não invalida; reinicia estabilização de B.
- T5 Candle com low < min_congelada que fecha qualificando D → invalidação registrada antes do novo D.
- T6 3º sinal da mesma variante/tipo/timeframe → suprimido e registrado.
- T7 Abertura do candle seguinte < min_congelada → sem_entrada; alerta contado.
- T8 Entrada simulada ≥ alvo → sem_entrada_para_alvo; alerta contado.
- T9 Alvo e stop no mesmo candle (OHLC) → ambiguo, com os dois cenários.
- T10 Gradual: 3 candles após a mínima sem tocá-la, recuperação ≥ 20%, sem rompimento → rótulo gradual, não conta como A.
- T11 Rompimento no candle que completaria a gradual → classificado como A/B/D.
- T12 Nova mínima durante a contagem gradual → contagem reiniciada.
- T13 Choque no 2º candle e rompimento no 3º → choque registrado, sem A/B/D; 4º candle é o primeiro elegível.
- T14 Condição satisfeita no fechamento do minuto 60 → aceita; só no minuto 61 → rejeitada, episódio expirado.
- T15 Abertura oficial chega após alerta com proxy → alerta preservado; replay reproduz a mesma sequência.
- T16 Alerta antes de fechar o opening range → máxima final ausente do snapshot e do cálculo.
- T17 A e B no mesmo fechamento → dois registros, um push; B mais tarde com A ativo → card atualizado, sem push.
- T18 min_congelada 24,00, ATR 1 min 1,00 → stop 23,95; candle com low 23,98 → padrão invalidado, stop não atingido, simulação segue.
- T19 ATR indisponível → folga 1 tick, flag atr_indisponivel, stop arredondado para baixo.
- T20 Candle satisfaz QUEDA_POS_ABERTURA e não GAP_BAIXA → só um registro, sem troca de referência.
- T21 2ª tentativa com a 1ª simulação aberta → duas simulações, sobreposição registrada.
- T22 Faltando o candle de 09:37 em T1 → sem A às 09:39; evento janela_incompleta.
- T23 Candle provisório que satisfaria A → nenhum alerta até fechar.
- T24 Score e qualidade baixos com A satisfeita → alerta emitido normalmente.
- T54 Alerta A com min_corrente 24,00 → min_congelada 24,00; candle posterior com low 24,00 → não invalida.

### M2

- T30 Lateralização: range 30,00–30,40 de 10:00 a 10:20; a máxima 30,40 ocorre no candle que fecha às 10:05 (dentro da janela Donchian-20 de 10:01–10:20); máximas 10:16–10:20 ≤ 30,25; menor mínima de 10:16–10:20 = 30,08. 10:21 close 30,30 → EMERGENTE (Emergente-5), base_emergente 30,08; Donchian-20 sem evento (precisa > 30,40). 10:23 close 30,05 → FALHOU.
- T31 Escada: 5 min 11:05 / 11:10 / 11:15 com lows 40,00 / 40,08 / 40,15, highs 40,20 / 40,30 / 40,40, close de 11:15 = 40,35 → CONFIRMADA (ESCADA) às 11:15, protegido 40,00, sem EMERGENTE prévio exigido.
- T32 Escada sobe: T31 + 11:20 low 40,22, high 40,48, close 40,45 → protegido 40,08. Depois 11:25 low 40,30, high 40,55, close 40,32 (< high de 11:15 = 40,40) → protegido não sobe.
- T33 Pivô: 5 min lows 10:00 / 10:05 / 10:10 / 10:15 = 60,20 / 60,00 / 60,40 / 60,30; highs 10:05 / 10:10 / 10:15 = 60,50 / 60,80 / 60,60. 10:20: low 60,45, high 60,95, close 60,90 → no fechamento de 10:20 confirma o fundo de 10:15 e rompe 60,80 → CONFIRMADA (PIVO) às 10:20, protegido 60,30. Sem confirmação por escada.
- T34 Empate de pivô: lows 50,20 / 50,00 / 50,00 / 50,10 → um único pivô, no 2º candle.
- T35 Pivô e escada no mesmo fechamento → uma confirmação; protegido = nível do pivô; nível da escada gravado.
- T36 Pressão: alta confirmada, protegido 50,20. 14:12 close de 1 min < 50,55 (menor mínima de 14:07–14:11) → SOB_PRESSAO no card, sem push. 14:15 5 min com low 50,35 → alta intacta. 14:18 close > maior máxima dos 5 min anteriores → SAIU_PRESSAO. Variante de 3 min só no log.
- T37 No mesmo timestamp, o 5 min fecha < protegido e o 1 min satisfaria SOB_PRESSAO → só INVALIDADA; sem SOB_PRESSAO; M3 pode registrar deterioração.
- T38 Alta confirmada e rompimento de baixa no 1 min → SOB_PRESSAO, nunca baixa emergente.
- T39 Protegido nunca desce, mesmo com novo fundo confirmado mais baixo que não invalida.
- T40 EMERGENTE sem confirmação por 30 min de relógio → EXPIRADA.
- T41 FALHOU e novo rompimento no mesmo fechamento → nenhum EMERGENTE nesse fechamento.
- T42 Trava: após FALHOU, rompimento abaixo de max_emergente antes de 10 min → sem EMERGENTE; após 10 min → permitido.
- T43 Donchian-20 em estado próprio: Emergente-5 travado não impede evento do Donchian-20 em sombra, e vice-versa.
- T44 5 min incompleto (falta um minuto) → não cria pivô nem escada; registra janela_incompleta.
- T45 5 min completo fecha < protegido sem pivôs reconstruíveis → INVALIDADA. 5 min incompleto fecha < protegido → invalidacao_pendente, sem transição.
- T46 Paralisação entre C2 e C3 → sem escada; retoma com 3 candles consecutivos após a reabertura.
- T47 Rompimento nos últimos 15 min → sem EMERGENTE; estados encerram no fechamento.
- T48 A às 09:39 e EMERGENTE na mesma direção dentro da janela de deduplicação → card atualizado, sem novo push; eventos separados.
- T49 Streaming vs replay com 5 min agregado do mesmo fluxo de 1 min → eventos idênticos.
- T55 5 min incompleto fecha < protegido; próximo 5 min completo fecha > protegido → pendente_descartada; estado CONFIRMADA mantido.
- T57 Rompimento de 1 min no minuto 5 → sem EMERGENTE (janela de 5 min incompleta); no minuto 6 → elegível.
- T58 Pivô cujo candle t−1, t ou t+1 está incompleto ou atravessa paralisação → pivô não formado.

### M3

- T50 Com cotações: preço intrabar toca o limite → evento imediato com horário. Só OHLC → evento atribuído ao candle, sem horário intrabar.
- T51 Limite dispara mesmo com candles faltantes e sem tendência confirmada.
- T52 Deterioração (a) e (b) registradas independentemente do estado de M2; sem pivô disponível, só (a).
- T53 ETF inverso: alta do subjacente exibida como deterioração para quem está comprado no ETF.
- T56 Sem dois fundos ascendentes confirmados na sessão → (b) inativa com flag sem_fundo_ascendente; (a) segue ativa.

### Geral

- T59 Minuto sem candle → nenhum candle fabricado; motivo registrado (sem_negocio | dado_ausente) quando o feed permitir; CoverageLog atualizado.
