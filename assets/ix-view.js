// Motor Intraday V1 com o app ABERTO: roda o MESMO motor do push (assets/ix-engine.js) nos ativos da lista aberta na
// tabela "IFR inteligente" e devolve o resumo da coluna "Motor intraday" (assets/ix-summary.js).
// Barras: api/intraday?win=ix (1 min do pregão regular de hoje), pela central bars-hub (vence a cada minuto).
// Cada ativo guarda o motor da sessão e recebe só as barras novas (streaming); se uma barra antiga mudou ou o dia
// virou, refaz do zero (replay). Mesmo motor e mesma ordem → mesmos eventos do servidor (paridade, T49).
// Abertura oficial: entra quando a cotação a traz (`ro`), dali em diante (T15). Sem push daqui: o push sai só do
// servidor (Edge Function push → ix-push.js), para não avisar duas vezes.
import { barsKey, useBars } from "./bars-hub.js";
import { hubQuote } from "./quote-hub.js";
import { hooks, state } from "./state.js";
import { createEngine } from "./ix-engine.js";
import { closedBars, positionOf, sessionFor } from "./ix-feed.js";
import { ixSummary } from "./ix-summary.js";

const CHUNK = 40;
const memo = new Map(); // sym → { date, eng, ts: [t das barras dadas], openDone }
const rerender = () => hooks.render();

function allocOf(sym) {
  try {
    return JSON.parse(localStorage.getItem("pendulo.alloc") ?? "{}")?.[`a.${sym}`] ?? null;
  } catch {
    return null;
  }
}

function heldOf(sym) {
  const r = (state.valuation?.rows ?? []).find((x) => x.sym === sym && x.qty > 0);
  return r ? { qty: r.qty, avg: r.avg ?? r.pm ?? null } : null;
}

/** Motor do ativo atualizado até agora (ou null sem barras / sem pregão hoje). */
function engineFor(sym, series, nowS) {
  const bars = closedBars(series, nowS);
  if (!bars.length) return null;
  const ses = sessionFor(series, nowS);
  if (!ses?.open) return null;
  let m = memo.get(sym);
  const same = m && m.date === ses.date && m.ts.every((t, i) => bars[i]?.t === t);
  if (!same) {
    const pos = heldOf(sym);
    const q = hubQuote(sym);
    m = {
      date: ses.date,
      eng: createEngine({ sym, ses, prevClose: q?.pc ?? null, position: pos ? positionOf(pos, allocOf(sym)) : null }), // prettier-ignore
      ts: [],
      openDone: false,
    };
    memo.set(sym, m);
  }
  for (let i = m.ts.length; i < bars.length; i++) {
    const ro = hubQuote(sym)?.ro;
    if (!m.openDone && ro > 0 && i === bars.length - 1) {
      m.eng.feed({ type: "open", px: ro, t: bars[i].t, origem: "oficial" });
      m.openDone = true;
    }
    m.eng.feed({ type: "bar", bar: bars[i] });
    m.ts.push(bars[i].t);
  }
  if (nowS >= ses.closeT) m.eng.finish();
  return m.eng;
}

/** Resumo por ativo { sym: ixSummary } para os ativos mostrados; { loading } enquanto as barras chegam. */
export function ixLive(syms, now = Date.now()) {
  const out = {};
  if (!syms.length) return out;
  const nowS = Math.floor(now / 1000);
  const series = {};
  let loading = false;
  const list = [...new Set(syms)].sort();
  for (let k = 0; k < list.length; k += CHUNK) {
    const e = useBars(barsKey({ symbols: list.slice(k, k + CHUNK), win: "ix" }), { bg: true, onUpdate: rerender }); // prettier-ignore
    Object.assign(series, e.data?.series ?? {});
    loading ||= !e.data && (e.loading || !e.err);
  }
  for (const sym of syms) {
    const s = series[sym];
    const eng = s ? engineFor(sym, s, nowS) : null;
    out[sym] = eng
      ? ixSummary(eng.log, eng.snapshot())
      : { key: "na", label: loading ? "…" : "–", tone: "dim", lines: [loading ? "Carregando as barras de 1 min…" : "Sem pregão hoje ou sem barras de 1 min."], t: null }; // prettier-ignore
  }
  return out;
}
