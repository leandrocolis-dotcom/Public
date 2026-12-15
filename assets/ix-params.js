// Parâmetros do Motor Intraday V1 (M1 abertura, M2 tendência, M3 risco). Spec "V1 – Motor Intraday", 14/12/2026.
// [V1] = regra da spec. [HIPÓTESE] = valor configurável / variante que roda só em sombra (log, sem push).
// [NE] = a spec não fixou o valor: usado o padrão do app e registrado como caso_nao_especificado.
// Não reajustar pelo resultado de backtest sem ordem do usuário.

export const IX_CFG = Object.freeze({
  tick: 0.01, // [V1] testes; ações < US$ 1 usam 0,0001 [NE]
  atrN: 14, // [NE] período do ATR de 1 e 5 min = ATR 14 de Wilder do app (atrOf em candle-read.js)
  m1: Object.freeze({
    shockPct: 0.02, // [V1] choque ≥ 2% [HIPÓTESE: limiar adaptativo em sombra]
    shockMaxMin: 20, // [V1] qualificável com fechamentos até o minuto 20
    alertMaxMin: 60, // [V1] novos alertas até o fechamento do minuto 60, inclusive
    lookback: 3, // [V1] 3 minutos de relógio anteriores ao candle do sinal
    recovMin: 0.2, // [V1] recuperação ≥ 20%
    stabilizeN: 3, // [V1] B: 3 candles sem tocar a mínima
    gradualN: 3, // [V1] gradual: ≥ 3 candles fechados após a mínima
    slackAtrK: 0.05, // [HIPÓTESE] folga do stop = max(1 tick, 0,05 × ATR 1 min congelado)
    maxTries: 2, // [V1] até 2 tentativas por (tipo × variante × timeframe)
    horizonMin: 30, // [V1] horizonte da simulação
    orMin: null, // [NE] duração do opening range: "em configuração", sem valor na spec (pendente com o usuário). Variante C e push da gradual também sem definição na spec: C = observação sem push; gradual sem push
  }),
  m2: Object.freeze({
    emergN: 5, // [V1] Emergente-5
    expireMin: 30, // [V1] EXPIRADA após 30 min sem confirmação
    pivotSearchMin: 30, // [V1] busca de pivôs [HIPÓTESE: 45 em sombra; 15 só log]
    pressureN: 5, // [V1] SOB_PRESSAO = close < menor mínima dos 5 min anteriores [HIPÓTESE: 3 em sombra]
    rearmLock: true, // [HIPÓTESE] trava de rearme (testada contra "sem trava")
    rearmMin: 10, // [HIPÓTESE] valor da trava
    noNewLastMin: 15, // [V1] sem novos EMERGENTE nos últimos 15 min
    staleAdvanceMin: 45, // [HIPÓTESE] rótulo "sem avanço há X min"
  }),
  m3: Object.freeze({
    deterioN: 3, // [V1] (a) close < menor mínima dos 3 min anteriores [HIPÓTESE: 5 em paralelo]
  }),
  shadow: Object.freeze({
    emerg10: 10, // [HIPÓTESE] Emergente-10, máquina própria
    donchian20: 20, // [HIPÓTESE] Donchian-20, máquina própria
    pivotSearch45: 45, // [HIPÓTESE] busca de pivôs 45 min em sombra
    pivotSearch15: 15, // [HIPÓTESE] busca de pivôs 15 min só log
    pressure3: 3, // [HIPÓTESE] SOB_PRESSAO de 3 min só log
    deterio5: 5, // [HIPÓTESE] deterioração (a) de 5 min em paralelo
  }),
  dedupMin: 10, // [HIPÓTESE] janela de deduplicação do push
});

/** Flags e tipos comuns dos logs (seção 7). */
export const FLAG = Object.freeze({
  NE: "caso_nao_especificado",
  WIN: "janela_incompleta",
  HALT: "pos_paralisacao",
  PEND: "invalidacao_pendente",
  DISC: "pendente_descartada",
  NO_ATR: "atr_indisponivel",
  EARLY_SHOCK: "choque_antes_da_janela_minima",
  NO_ASC: "sem_fundo_ascendente",
  UNDER_CLOSED: "subjacente_fechado",
});
