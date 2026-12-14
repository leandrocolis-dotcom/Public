// Motor Intraday V1 — ciclo de cada fechamento de 1 min: atualiza a fita, fecha os blocos de 5 min devidos, confirma
// pivôs e monta o contexto `ctx` que M1, M2 e M3 recebem. Usado pelo motor (ix-engine.js) e pelos testes: streaming e
// replay passam pelo MESMO código, então a mesma sequência de candles dá o mesmo ctx. Puro.
//
// ctx = {
//   ses, tape, struct, cfg,
//   t, min, bar,          // candle de 1 min que acabou de fechar (já na fita)
//   fives: [{ c5, piv }], // blocos de 5 min publicados AGORA (fiveOf + onFive), em ordem; normalmente 0 ou 1
//   atr1: { atr, gap },   // ATR 1 min até este candle (inclusive); gap = houve buraco no cálculo [NE]
//   atr5,                 // ATR dos candles de 5 min COMPLETOS publicados até agora (null = indisponível)
//   openRef,              // { px, origem: "oficial" | "proxy_primeiro_candle", disponivelT } conhecido AGORA, ou null
//   prevClose,            // fechamento anterior ajustado
// }
// Publicação (seção 1): o bloco k é publicado no candle do minuto 5k. Se o candle 5k faltar, o bloco sai no primeiro
// candle seguinte, incompleto, com `late: true` [NE: a spec não diz quando publicar um bloco cujo fechamento faltou].
import { IX_CFG } from "./ix-params.js";
import { addBar, atr1m, atrList, fiveOf, makeTape } from "./ix-clock.js";
import { makeStruct, onFive } from "./ix-struct.js";

export function createCycle(ses, { halts = [], cfg = IX_CFG } = {}) {
  const tape = makeTape(ses, { halts });
  const struct = makeStruct();
  const done5 = { k: 0 };
  const complete5 = [];
  return {
    tape,
    struct,
    /** Processa um candle de 1 min. Devolve { ok: false, why, bar } (recusado) ou { ok: true, ctx }. */
    next(bar, { openRef = null, prevClose = null } = {}) {
      const r = addBar(tape, bar);
      if (!r.ok) return { ok: false, why: r.why, min: r.min, bar };
      const min = r.min;
      const fives = [];
      for (let k = done5.k + 1; k <= Math.floor(min / 5); k++) {
        const c5 = fiveOf(tape, k);
        if (!c5) continue;
        if (5 * k < min) c5.late = true;
        const piv = onFive(struct, tape, c5);
        if (c5.complete) complete5.push(c5);
        fives.push({ c5, piv });
      }
      done5.k = Math.max(done5.k, Math.floor(min / 5));
      const ctx = {
        ses,
        tape,
        struct,
        cfg,
        t: r.bar.t,
        min,
        bar: r.bar,
        fives,
        atr1: atr1m(tape, min, cfg.atrN),
        atr5: atrList(complete5, cfg.atrN),
        openRef,
        prevClose,
      };
      return { ok: true, ctx };
    },
  };
}
