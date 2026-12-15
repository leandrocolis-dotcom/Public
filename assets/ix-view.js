// Motor Intraday V1 com o app ABERTO: roda o MESMO motor do push (assets/ix-engine.js) nos ativos da lista aberta na
// tabela "IFR inteligente" e devolve o resumo da coluna "Motor intraday" (assets/ix-summary.js).
// Barras: api/intraday?win=ix (1 min de hoje com pré e pós), pela central bars-hub (vence a cada minuto). Mostra o
// trecho de agora (pré 4:00–9:30, pregão, pós até 20:00; cada um uma instância própria do motor, 15/12/2026).
// Cada ativo guarda o motor da sessão e recebe só as barras novas (streaming); se uma barra antiga mudou ou o dia
// virou, refaz do zero (replay). Mesmo motor e mesma ordem → mesmos eventos do servidor (paridade, T49).
// Abertura oficial: entra quando a cotação a traz (`ro`), dali em diante (T15). Sem push daqui: o push sai só do
// servidor (Edge Function push → ix-push.js), para não avisar duas vezes.
import { barsKey, useBars } from "./bars-hub.js";
import { hubQuote } from "./quote-hub.js";
import { hooks, state } from "./state.js";
import { createEngine } from "./ix-engine.js";
import { nyDateOf, positionOf, segmentsFor } from "./ix-feed.js";
import { ixSummary } from "./ix-summary.js";

const CHUNK = 40;
const memo = new Map(); // sym → { date, seg, eng, ts: [t das barras dadas], openDone }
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

/** Motor do ativo no trecho de agora, atualizado até agora (ou null sem barras / sem pregão hoje). */
function engineFor(sym, series, nowS) {
  const seg = segmentsFor(series, nowS).at(-1);
  if (!seg?.ses?.open) return null;
  const { ses, bars } = seg;
  const reg = ses.seg === "regular";
  let m = memo.get(sym);
  const same = m && m.date === ses.date && m.seg === ses.seg && m.ts.every((t, i) => bars[i]?.t === t); // prettier-ignore
  if (!same) {
    const pos = heldOf(sym);
    const q = hubQuote(sym);
    m = {
      date: ses.date,
      seg: ses.seg,
      eng: createEngine({ sym, ses, prevClose: reg ? (q?.pc ?? null) : null, position: pos ? positionOf(pos, allocOf(sym)) : null }), // prettier-ignore
      ts: [],
      openDone: !reg,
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

/** Leitura de outro dia (madrugada, fim de semana): rótulo com a data "dd/mm" para não parecer de hoje. */
function dated(sum, date, today) {
  if (!date || date === today) return sum;
  const dm = `${date.slice(8, 10)}/${date.slice(5, 7)}`;
  return { ...sum, label: `${dm} · ${sum.label}`, lines: [`Leitura de ${dm} (último trecho com velas).`, ...sum.lines] }; // prettier-ignore
}

/** Resumo por ativo { sym: ixSummary } para os ativos mostrados; { loading } enquanto as barras chegam. */
export function ixLive(syms, now = Date.now()) {
  const out = {};
  if (!syms.length) return out;
  const nowS = Math.floor(now / 1000);
  const today = nyDateOf(nowS);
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
      ? dated(ixSummary(eng.log, eng.snapshot()), eng.snapshot().date, today)
      : { key: "na", label: loading ? "…" : "–", tone: "dim", lines: [loading ? "Carregando as barras de 1 min…" : "Sem pregão hoje ou sem barras de 1 min (o motor roda no pré, no pregão e no pós)."], t: null }; // prettier-ignore
  }
  return out;
}
