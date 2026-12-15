// Motor Intraday V1 — orquestra M1 (abertura), M2 (tendência) e M3 (risco) com a precedência da seção 5 da spec
// (docs/MOTOR-INTRADAY-SPEC-V1.md). Puro: sem rede, sem relógio, sem aleatório. Teste tests/ix-engine.test.js.
//
// Paridade streaming × replay (seção 0, T49): o app ao vivo e o replay chamam o MESMO `feed` com a mesma sequência de
// itens ({ type: "bar" | "quote" | "open", ... }) na mesma ordem de chegada → eventos idênticos. OHLC sozinho não
// reproduz horário intrabar (o limite do M3 por candle sai sem horário). Evento emitido nunca é reescrito: a abertura
// oficial que chega depois só vale dali em diante (T15).
//
// Precedência em cada fechamento de 1 min:
//   0. M3 limite (por cotação, fora do ciclo; pelo OHLC do candle quando nenhuma cotação o cobriu)
//   1. M1 invalidações (e avanço das simulações)
//   2. M2 5 min: pivôs (já no ciclo) → escada → invalidação/pendência → confirmação/continuidade
//   3. M2 1 min: FALHOU/EXPIRADA → EMERGENTE → SOB_PRESSAO/saída (sem SOB_PRESSAO se o 5 min invalidou agora)
//   4. M1: atualizar mínima; avaliar A/B/D/gradual
//   5. M3: deterioração no fechamento
//   6. carimbar (seq, ativo, data, contexto) e consolidar card/push (ix-notify.js)
import { IX_CFG, FLAG } from "./ix-params.js";
import { createCycle } from "./ix-cycle.js";
import { coverage } from "./ix-clock.js";
import { createM1 } from "./ix-m1.js";
import { createM2 } from "./ix-m2.js";
import { createM3 } from "./ix-m3.js";

/** Instâncias do M2: a principal (push) e as variantes em sombra, cada uma com estado próprio (seção 3.4, T43). */
export const M2_VARIANTS = [
  { id: "E5", trigger: { kind: "emerg", n: 5 }, search: 30, shadow: false, pressureShadowN: 3 },
  { id: "E10", trigger: { kind: "emerg", n: 10 }, search: 30, shadow: true, pressureShadowN: null },
  {
    id: "D20",
    trigger: { kind: "donchian", n: 20 },
    search: 30,
    shadow: true,
    pressureShadowN: null,
  },
  {
    id: "E5-S45",
    trigger: { kind: "emerg", n: 5 },
    search: 45,
    shadow: true,
    pressureShadowN: null,
  },
  {
    id: "E5-S15",
    trigger: { kind: "emerg", n: 5 },
    search: 15,
    shadow: true,
    pressureShadowN: null,
  },
];

/**
 * Motor de UM ativo numa sessão. opts = { sym, ses, cfg, prevClose, position, halts, ctxSnap, m2Variants }.
 * position = { qty, avg, limit, inverse, underlying } ou null (sem M3). ctxSnap(ctx, evento) → objeto de contexto
 * (VWAP, IFR, score…) gravado no evento; só pode usar o que já existia no instante (quem chama garante).
 */
export function createEngine({
  sym,
  ses,
  cfg = IX_CFG,
  prevClose = null,
  position = null,
  halts = [],
  ctxSnap = null,
  m2Variants = M2_VARIANTS,
}) {
  // pré/pós (15/12/2026): só M2 e M3. M1 é o repique da ABERTURA do pregão regular e não existe fora dele.
  const ext = !!ses.seg && ses.seg !== "regular";
  const cycle = createCycle(ses, { halts, cfg });
  const m1 = createM1({ cfg });
  const m2 = m2Variants.map((v) => ({ v, m: createM2({ cfg, ...v }) }));
  const m3 =
    position && position.qty > 0 ? createM3({ cfg, position: { ...position, sym }, ses }) : null;
  let openRef = null;
  let lastCtx = null; // contexto do último fechamento aceito (ATR congelado para o encerramento)
  let seq = 0;
  let finished = false;
  const log = [];
  const refused = [];
  const blocked = { total: 0, byRule: {} };

  const stamp = (ctx, list) => {
    for (const e of list) {
      e.seq = ++seq;
      e.sym = sym;
      e.date = ses.date;
      if (ext) e.seg = ses.seg;
      if (ctxSnap && ctx) e.ctx = ctxSnap(ctx, e);
      if (e.kind === FLAG.WIN) {
        blocked.total++;
        const r = `${e.mod}:${e.rule ?? e.var}`;
        blocked.byRule[r] = (blocked.byRule[r] ?? 0) + 1;
      }
      log.push(e);
    }
    return list;
  };

  /** Abertura oficial (ou proxy) conhecida a partir de agora. Nunca reescreve o que já foi emitido (T15). */
  function onOpen({ px, t, origem = "oficial" }) {
    if (!(px > 0)) return [];
    if (openRef?.origem === "oficial") return [];
    openRef = { px, origem, disponivelT: t };
    return stamp(null, [
      { mod: "ENG", var: "open", kind: "OPEN_REF", t, min: null, ...openRef, flags: [] },
    ]);
  }

  function onBar(bar) {
    if (finished) return [];
    // proxy da abertura = abertura do 1º candle do pregão, disponível no fechamento dele (seção 2.1)
    const r = cycle.next(bar, { openRef, prevClose });
    if (!r.ok) {
      if (r.why !== "provisorio") refused.push({ t: bar.t, why: r.why });
      return [];
    }
    const ctx = r.ctx;
    lastCtx = ctx;
    if (!ext && !openRef && ctx.min === 1) {
      openRef = { px: ctx.bar.o, origem: "proxy_primeiro_candle", disponivelT: ctx.t };
      ctx.openRef = openRef;
    } else if (!ext && !openRef && ctx.min > 1 && !refused.some((x) => x.why === "sem_open")) {
      refused.push({ t: ctx.t, why: "sem_open" }); // 1º candle faltou: sem proxy [NE]
    }
    const out = [];
    if (m3) out.push(...m3.onBar(ctx)); // 0
    if (!ext) out.push(...m1.invalidate(ctx)); // 1
    const inv = new Map();
    for (const { v, m } of m2) {
      const r5 = m.step5(ctx); // 2
      inv.set(v.id, r5.invalidated);
      out.push(...r5.events);
    }
    for (const { v, m } of m2) out.push(...m.step1(ctx, { invalidatedNow: inv.get(v.id) })); // 3
    if (!ext) out.push(...m1.evaluate(ctx)); // 4
    if (m3) out.push(...m3.deteriorate(ctx)); // 5
    return stamp(ctx, out); // 6
  }

  function onQuote(q) {
    if (!m3 || finished) return [];
    return stamp(null, m3.onQuote(q));
  }

  /** Fim do trecho (pré, pregão ou pós): todos os estados encerram (não passam para o trecho seguinte). */
  function finish() {
    if (finished) return [];
    finished = true;
    const ctx = {
      ses,
      tape: cycle.tape,
      struct: cycle.struct,
      cfg,
      t: ses.closeT,
      min: ses.closeMin,
      fives: [],
      bar: null,
      atr1: lastCtx?.atr1 ?? { atr: null, gap: false },
      atr5: lastCtx?.atr5 ?? null,
      openRef,
      prevClose,
    };
    const out = [...(ext ? [] : m1.finish(ctx)), ...m2.flatMap(({ m }) => m.finish(ctx))];
    return stamp(null, out);
  }

  /** Item do fluxo: { type: "bar", bar } | { type: "quote", q } | { type: "open", px, t, origem } | { type: "close" }. */
  function feed(item) {
    if (item.type === "bar") return onBar(item.bar);
    if (item.type === "quote") return onQuote(item.q);
    if (item.type === "open") return onOpen(item);
    if (item.type === "close") return finish();
    throw new Error(`item desconhecido: ${item.type}`);
  }

  return {
    feed,
    onBar,
    onQuote,
    onOpen,
    finish,
    log,
    /** CoverageLog (seção 7). */
    coverage: () => ({
      sym,
      date: ses.date,
      seg: ses.seg ?? "regular",
      ...coverage(cycle.tape, cycle.tape.last),
      blocked: { ...blocked, byRule: { ...blocked.byRule } },
      refused: [...refused],
    }),
    snapshot: () => ({
      sym,
      date: ses.date,
      seg: ses.seg ?? "regular",
      openRef,
      m1: m1.snapshot(),
      m2: Object.fromEntries(m2.map(({ v, m }) => [v.id, m.snapshot()])),
      m3: m3?.snapshot() ?? null,
    }),
  };
}

/** Replay: o mesmo motor alimentado pela mesma sequência → os mesmos eventos (T49). */
export function replay(opts, items) {
  const eng = createEngine(opts);
  for (const it of items) eng.feed(it);
  return eng;
}
