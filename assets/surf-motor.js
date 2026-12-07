// Motor "Surf" da Watchlist (puro). Plano WATCHLIST SURF v2 (07/12/2026), com os números do estudo APROVADO
// (docs/ESTUDO-TENDENCIA-CURTA.md, `trendRead`): tendência = |t| ≥ 2 e VR(6) ≥ 1,1 nas últimas 36 barras de 5 min
// do pregão de hoje; saída em 60 min; custo 10 pb ida e volta. Contexto diário (MM50 + força vs SPY em 20 pregões)
// só em MODO SOMBRA (estado "sombra"); stop = referência de risco (hipótese H4). Pré-registro: docs/SURF-PREREG.md.
// Material educacional; não é recomendação de investimento.
import { TREND, trendRead } from "./trend-id.js";

export const SURF = Object.freeze({
  ver: "surf-2.0.0",
  from: 12 * 60 + 30, // 36 barras de 5 min do pregão só existem a partir de 12:30 NY
  to: 15 * 60, // leituras do estudo: até 15:00 NY
  advMin: 20e6, // giro mínimo US$/dia
  spreadMax: 10, // pb; sem bid/ask, ignora
  nearT: 1.5, // ARMANDO: t entre 1,5 e 2 com VR ok, ou VR entre 1,0 e 1,1 com t ok
  nearVr: 1.0,
  kR: 0.5, // R = 0,5 × movimento diário médio (14 pregões)
});

/** Contexto diário com fechamentos ATÉ ONTEM. closes/spy = arrays (mais antigo primeiro). */
export function dailyCtx(closes, spy) {
  const c = (closes ?? []).filter((x) => x > 0);
  const s = (spy ?? []).filter((x) => x > 0);
  if (c.length < 51 || s.length < 21) return "INDEFINIDO";
  const last = c.at(-1);
  const ma50 = c.slice(-50).reduce((a, b) => a + b, 0) / 50;
  const r20 = last / c.at(-21) - 1;
  const s20 = s.at(-1) / s.at(-21) - 1;
  const above = last > ma50;
  const strong = r20 > s20;
  return above && strong ? "ALTA" : !above && !strong ? "QUEDA" : "NEUTRO";
}

/** R = kR × média de |Δfechamento| dos últimos 14 pregões (a base diária só tem fechamentos; ATR aproximado). */
export function riskR(closes, k = SURF.kR) {
  const c = (closes ?? []).filter((x) => x > 0).slice(-15);
  if (c.length < 15) return null;
  let s = 0;
  for (let i = 1; i < c.length; i++) s += Math.abs(c[i] - c[i - 1]);
  return (k * s) / 14;
}

/** Estado pelas regras do funil (puro). mode "A" = publicado; "A+CTX" = sombra. */
export function classify({ rd, liq, ctx, mode }) {
  if (!liq.ok) return { estado: liq.estado, motivo: liq.motivo };
  if (!rd) return { estado: "SEM_LEITURA", motivo: "dados insuficientes" };
  const at = Math.abs(rd.t);
  const dir = Math.sign(rd.t);
  const full = at >= TREND.tMin && rd.vr >= TREND.vrUp;
  const favor = (ctx === "ALTA" && dir > 0) || (ctx === "QUEDA" && dir < 0);
  const against = (ctx === "ALTA" && dir < 0) || (ctx === "QUEDA" && dir > 0);
  if (mode === "A+CTX" && full && against) return { estado: "EVITAR", motivo: "contra o diário" };
  if (full) {
    if (mode === "A" || favor) return { estado: "PRONTO", motivo: "tendência de 3 h limpa" };
    return { estado: "ARMANDO", motivo: "sem contexto diário" };
  }
  const near =
    (at >= SURF.nearT && at < TREND.tMin && rd.vr >= TREND.vrUp) ||
    (at >= TREND.tMin && rd.vr >= SURF.nearVr && rd.vr < TREND.vrUp);
  if (near) return { estado: "ARMANDO", motivo: at < TREND.tMin ? `t ${at.toFixed(1)} (pede 2,0)` : `VR ${rd.vr.toFixed(2)} (pede 1,10)` }; // prettier-ignore
  return { estado: "NEUTRO", motivo: "sem tendência limpa" };
}

/** Higiene de sessão e liquidez. */
export function liquidity({ nyMin, adv, spreadBp, nBars }) {
  if (nyMin == null || nyMin < 9 * 60 + 30 || nyMin >= 16 * 60) return { ok: false, estado: "EVITAR", motivo: "fora do pregão regular" }; // prettier-ignore
  if (nyMin < SURF.from) return { ok: false, estado: "SEM_LEITURA", motivo: "janela de 3 h só às 12:30 NY" }; // prettier-ignore
  if ((nBars ?? 0) < TREND.n + 1) return { ok: false, estado: "SEM_LEITURA", motivo: "sem barras de 5 min suficientes" }; // prettier-ignore
  if (nyMin > SURF.to) return { ok: false, estado: "EVITAR", motivo: "fim do dia (após 15:00)" };
  if (adv != null && adv < SURF.advMin)
    return { ok: false, estado: "EVITAR", motivo: "pouco giro (< US$ 20 mi)" };
  if (spreadBp != null && spreadBp > SURF.spreadMax)
    return { ok: false, estado: "EVITAR", motivo: "spread largo" };
  return { ok: true };
}

/** Leitura completa de um ativo. c = fechamentos de 5 min do pregão de hoje. */
export function surfRead({ c, nyMin, adv = null, spreadBp = null, closesD = null, spyD = null }) {
  const rd = c?.length ? trendRead(c) : null;
  const ctx = dailyCtx(closesD, spyD);
  const liq = liquidity({ nyMin, adv, spreadBp, nBars: c?.length ?? 0 });
  const pub = classify({ rd, liq, ctx, mode: "A" });
  const sh = classify({ rd, liq, ctx, mode: "A+CTX" });
  const dir = rd && Math.abs(rd.t) >= TREND.tMin ? Math.sign(rd.t) : 0;
  const r = riskR(closesD);
  const entry = c?.length ? c.at(-1) : null;
  return {
    ver: SURF.ver,
    estado: pub.estado,
    motivo: pub.motivo,
    sombra: sh.estado,
    motivoSombra: sh.motivo,
    dir,
    ctx,
    t: rd?.t ?? null,
    vr: rd?.vr ?? null,
    entry,
    r,
    stop: entry != null && r != null && dir ? entry - dir * r : null,
  };
}

const RANK = { PRONTO: 0, ARMANDO: 1, NEUTRO: 2, SEM_LEITURA: 3, EVITAR: 4 };
/** Ordem: estado, depois |t| decrescente, depois VR. */
export function surfCmp(a, b) {
  const ra = a ? RANK[a.estado] : 9;
  const rb = b ? RANK[b.estado] : 9;
  if (ra !== rb) return ra - rb;
  return Math.abs(b?.t ?? 0) - Math.abs(a?.t ?? 0) || (b?.vr ?? 0) - (a?.vr ?? 0);
}
