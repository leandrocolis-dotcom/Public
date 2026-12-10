// IFR inteligente — 3/5: scores (puro). Momentum (−100..+100), Regime (−100..+100), Exaustão (0..100),
// Risco de correção (0..100) e Composto (−100..+100). Pesos REGISTRADOS em 10/12/2026 (docs/IFR-INTELIGENTE.md),
// configuráveis por RSI_W; modo sombra: não bloqueia operação nem gera ordem.
import { usable } from "./rsi-calc.js";
import { bestDivergence, divergences } from "./rsi-divergence.js";

export const RSI_W = Object.freeze({
  mom: Object.freeze({ level: 0.45, slope: 0.35, accel: 0.1, cross: 0.1, m1: 0.1 }),
  regime: Object.freeze({ m5: 0.25, m15: 0.35, m60: 0.4, look: 20 }),
  exh: Object.freeze({
    extreme: 25,
    slopeLoss: 15,
    decel: 10,
    div: 20,
    noRenew: 10,
    leftExtreme: 10,
    tfLoss: 10,
  }),
  corr: Object.freeze({ exh: 0.45, ext: 15, vwap: 15, decay: 10, div15: 10, struct: 5 }),
  comp: Object.freeze({ regime: 0.45, mom: 0.35, exhPen: 0.5, divPen: 15, dispPen: 0.3 }),
});

const clip = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
const fin = (x) => Number.isFinite(x);
const vals = (f) => (f?.closed?.r ?? []).filter(fin);
const d = (r, k) => (r.length > k ? r.at(-1) - r.at(-1 - k) : 0);

/** Momentum −100..+100 no IFR 5 min confirmado (+ 1 min como complemento de 10%, se fresco). */
export function momentumScore(f5, f1 = null, w = RSI_W.mom) {
  const r = vals(f5);
  if (r.length < 8) return null;
  const level = clip((r.at(-1) - 50) / 30);
  const slope = clip(0.5 * (d(r, 1) / 6) + 0.3 * (d(r, 3) / 12) + 0.2 * (d(r, 5) / 16));
  const s1 = d(r, 1);
  const prev = (d(r.slice(0, -1), 1) + d(r.slice(0, -2), 1) + d(r.slice(0, -3), 1)) / 3;
  const accel = clip((s1 - prev) / 6);
  let cross = 0;
  for (let k = 1; k <= 3 && r.length > k; k++) {
    if (r.at(-k - 1) < 50 && r.at(-k) >= 50) cross = 1;
    if (r.at(-k - 1) > 50 && r.at(-k) <= 50) cross = -1;
  }
  const m1 = usable(f1) && fin(f1.value) ? clip((f1.value - 50) / 30) : 0;
  const score = 100 * clip(w.level * level + w.slope * slope + w.accel * accel + w.cross * cross + (usable(f1) ? w.m1 * m1 : 0)); // prettier-ignore
  return {
    score: Math.round(score),
    level,
    slope,
    accel,
    cross,
    rsi: r.at(-1),
    s1,
    s3: d(r, 3),
    s5: d(r, 5),
  };
}

export const momLabel = (s) =>
  s == null ? "sem dados" : s >= 70 ? "comprador muito forte" : s >= 30 ? "comprador" : s > -30 ? "neutro" : s > -70 ? "vendedor" : "vendedor muito forte"; // prettier-ignore

/** Nota de um tempo gráfico (−1..1): onde o IFR mora nas últimas `look` barras (faixas 40–80 / 20–60 de referência). */
export function tfRegime(f, look = RSI_W.regime.look) {
  const r = vals(f).slice(-look);
  if (r.length < 8) return null;
  const mean = r.reduce((a, b) => a + b, 0) / r.length;
  const above = r.filter((x) => x > 50).length / r.length;
  const min = Math.min(...r);
  const max = Math.max(...r);
  let band = 0;
  if (min >= 38 && mean > 52) band = 0.2; // suporte de momento em 40–50
  if (max <= 62 && mean < 48) band = -0.2; // resistência em 50–60
  return clip(0.5 * clip((mean - 50) / 20) + 0.3 * (above - 0.5) * 2 + band);
}

/** Regime −100..+100 combinando 5/15/60 min; penaliza tempos gráficos discordantes. */
export function regimeScore(frames, w = RSI_W.regime) {
  const parts = [];
  for (const k of ["m5", "m15", "m60"]) {
    const v = usable(frames[k]) || frames[k]?.ok ? tfRegime(frames[k], w.look) : null;
    if (v != null && usable(frames[k])) parts.push({ k, v, w: w[k] });
  }
  if (!parts.length) return null;
  const W = parts.reduce((a, p) => a + p.w, 0);
  const mean = parts.reduce((a, p) => a + p.v * p.w, 0) / W;
  const disp = parts.length > 1 ? Math.sqrt(parts.reduce((a, p) => a + p.w * (p.v - mean) ** 2, 0) / W) : 0; // prettier-ignore
  const signs = new Set(parts.map((p) => Math.sign(Math.round(p.v * 10))));
  const conflict = signs.has(1) && signs.has(-1);
  const score = Math.round(100 * mean * (conflict ? 1 - Math.min(0.6, disp) : 1));
  const by = Object.fromEntries(parts.map((p) => [p.k, Math.round(p.v * 100)]));
  return { score, disp, conflict, by, used: parts.map((p) => p.k) };
}

export const regimeLabel = (s) =>
  s == null ? "sem dados" : s >= 60 ? "compradora forte" : s >= 25 ? "compradora" : s > -25 ? "neutra / lateral" : s > -60 ? "vendedora" : "vendedora forte"; // prettier-ignore

/** Fase do regime: transição, deterioração, recuperação (correção/repique dentro da tendência maior). */
export function regimePhase(frames, reg) {
  const r5 = vals(frames.m5);
  if (!reg || r5.length < 6) return null;
  const big = reg.by.m60 ?? reg.by.m15 ?? 0;
  const now = r5.at(-1);
  const up3 = d(r5, 3) > 0;
  const crossedUp = r5.slice(-4, -1).some((x) => x < 50) && now >= 50;
  const crossedDn = r5.slice(-4, -1).some((x) => x > 50) && now <= 50;
  if (big >= 25 && crossedUp) return "recuperação: IFR 5 min retomou 50 com o maior comprador";
  if (big <= -25 && crossedDn)
    return "retomada vendedora: IFR 5 min perdeu 50 com o maior vendedor";
  if (big >= 25 && now < 50)
    return up3 ? "correção curta perdendo força" : "correção curta dentro de contexto comprador";
  if (big <= -25 && now > 50)
    return !up3 ? "repique perdendo força" : "repique curto dentro de contexto vendedor";
  if (reg.conflict) return "transição: tempos gráficos discordam";
  if (big >= 25 && d(r5, 5) < -10) return "deterioração do momento comprador";
  if (big <= -25 && d(r5, 5) > 10) return "deterioração do momento vendedor";
  return null;
}

/** Lado dominante: pelo regime; lateral = pelo IFR 5 min. */
export const sideOf = (reg, f5) => {
  if (reg && Math.abs(reg.score) >= 25) return Math.sign(reg.score);
  const r = vals(f5).at(-1);
  return fin(r) ? (r >= 50 ? 1 : -1) : 0;
};

/** Exaustão 0..100 do movimento do lado `side` (1 alta, −1 baixa). Itens explicam a nota. */
export function exhaustionScore(frames, div, side, w = RSI_W.exh) {
  const f5 = frames.m5;
  const r = vals(f5);
  const c = f5?.closed?.c ?? [];
  if (r.length < 12 || !side) return null;
  const x = (v) => (side > 0 ? v : 100 - v); // espelha a baixa
  const now = x(r.at(-1));
  const items = [];
  const add = (k, pts, why) => pts > 0 && items.push({ k, pts: Math.round(pts), why });
  add("extreme", Math.min(w.extreme, Math.max(0, (now - 70) / 10) * 18 + (now >= 80 ? 7 : 0)), `IFR 5 min ${side > 0 ? "acima de 70" : "abaixo de 30"}`); // prettier-ignore
  const pxSlope = (c.at(-1) / c.at(-4) - 1) * side;
  const rSlope = d(r, 3) * side;
  if (pxSlope > 0 && rSlope <= 0 && now > 60)
    add("slopeLoss", w.slopeLoss, "preço avança, IFR perde inclinação");
  const s1 = d(r, 1) * side;
  const prev = (d(r.slice(0, -1), 1) * side + d(r.slice(0, -2), 1) * side) / 2;
  if (now > 60 && s1 < prev)
    add("decel", w.decel * Math.min(1, (prev - s1) / 5), "momento desacelerando");
  const want = side > 0 ? "bear" : "bull";
  if (div && div.type === want) add("div", w.div * div.strength, `divergência ${side > 0 ? "baixista" : "altista"} ${div.cls}`); // prettier-ignore
  const r12 = r.slice(-12).map(x);
  const p12 = r.slice(-24, -12).map(x);
  const c12 = c.slice(-12).map((v) => v * side);
  const cp12 = c.slice(-24, -12).map((v) => v * side);
  if (p12.length && Math.max(...c12) > Math.max(...cp12) && Math.max(...r12) < Math.max(...p12) && now > 60) add("noRenew", w.noRenew, "IFR não renovou o extremo"); // prettier-ignore
  if (r.slice(-7, -1).map(x).some((v) => v >= 70) && now < 70) add("leftExtreme", w.leftExtreme, `IFR saiu ${side > 0 ? "de cima de 70" : "de baixo de 30"}`); // prettier-ignore
  const r15 = vals(frames.m15);
  if (usable(frames.m15) && r15.length > 3 && now > 60 && d(r15, 2) * side < 0) add("tfLoss", w.tfLoss, "IFR 15 min também enfraquece"); // prettier-ignore
  const score = Math.min(
    100,
    items.reduce((a, i) => a + i.pts, 0),
  );
  return { score, side, items };
}

export const exhLabel = (s) =>
  s == null ? "sem dados" : s >= 85 ? "extrema" : s >= 70 ? "elevada" : s >= 50 ? "em desenvolvimento" : s >= 25 ? "sinais iniciais" : "sem evidência"; // prettier-ignore

/** Cenário provável da exaustão (descritivo, sem probabilidade): consolidação, correção ou risco de reversão. */
export function exhScenario(frames, exh, div) {
  if (!exh || exh.score < 25) return null;
  const s = exh.side;
  const big = [frames.m15, frames.m60].filter(usable).map((f) => (vals(f).at(-1) - 50) * s);
  const bigOk = big.length && big.every((v) => v > 0);
  const div15 = div && div.tf === "m15" && div.type === (s > 0 ? "bear" : "bull");
  if (div15 || (big.length && big.every((v) => v < 0)))
    return "risco de reversão (tempo gráfico maior perdendo o lado)";
  return bigOk ? "consolidação ou correção curta (maior segue a favor)" : "correção";
}

/** Distância do preço à VWAP do dia em múltiplos da amplitude média da barra de 5 min. */
export function vwapStretch(f5) {
  const s = f5?.closed;
  if (!s?.c?.length || !s.v?.some((v) => v > 0)) return null;
  const lastDay = Math.floor(s.t.at(-1) / 86400);
  let pv = 0;
  let vv = 0;
  let rng = 0;
  let k = 0;
  for (let i = 0; i < s.t.length; i++) {
    if (Math.floor(s.t[i] / 86400) !== lastDay) continue;
    const tp = (s.h[i] + s.l[i] + s.c[i]) / 3;
    pv += tp * (s.v[i] || 0);
    vv += s.v[i] || 0;
    rng += s.h[i] - s.l[i];
    k++;
  }
  if (!(vv > 0) || !k) return null;
  const vwap = pv / vv;
  const atr = rng / k || 1e-9;
  return { vwap, z: (s.c.at(-1) - vwap) / atr };
}

/** Risco de correção 0..100 contra o lado dominante + estado descritivo. */
export function correctionRisk(frames, exh, div, w = RSI_W.corr) {
  const r5 = vals(frames.m5);
  if (!exh || r5.length < 8) return null;
  const s = exh.side;
  const x = (v) => (s > 0 ? v : 100 - v);
  const now = x(r5.at(-1));
  const r15 = usable(frames.m15) ? x(vals(frames.m15).at(-1)) : null;
  const r60 = usable(frames.m60) ? x(vals(frames.m60).at(-1)) : null;
  const items = [{ k: "exh", pts: Math.round(w.exh * exh.score), why: `exaustão ${exh.score}` }];
  const add = (k, pts, why) => pts > 0 && items.push({ k, pts: Math.round(pts), why });
  const extended = now >= 70 && (r15 == null || r15 >= 65);
  if (extended) add("ext", w.ext * (r15 != null && r15 >= 70 ? 1 : 0.6), "extensão em 5 e 15 min");
  const vw = vwapStretch(frames.m5);
  if (vw && vw.z * s > 2)
    add("vwap", w.vwap * Math.min(1, (vw.z * s - 2) / 3), "preço esticado da VWAP");
  if (
    r5
      .slice(-6)
      .map(x)
      .some((v) => v >= 65) &&
    d(r5, 3) * s < -5
  )
    add("decay", w.decay, "IFR caindo depois de >65");
  if (div && div.tf === "m15" && div.type === (s > 0 ? "bear" : "bull"))
    add("div15", w.div15, "divergência no 15 min");
  if (r15 != null && r15 < 50) add("struct", w.struct, "IFR 15 min já do outro lado de 50");
  const score = Math.min(
    100,
    items.reduce((a, i) => a + i.pts, 0),
  );
  // estado
  const decel = exh.items.some((i) => i.k === "decel" || i.k === "slopeLoss");
  const hasDiv = exh.items.some((i) => i.k === "div");
  const bigWith = r60 != null ? r60 > 50 : r15 != null ? r15 > 50 : false;
  let stage;
  if (now >= 70)
    stage = hasDiv ? "extensão com divergência" : decel ? "extensão com desaceleração" : "extensão sem deterioração"; // prettier-ignore
  else if (now < 50 && bigWith) {
    const turning = d(r5, 2) * s > 0 && now >= 40;
    stage = r15 != null && r15 < 50 ? "correção com risco de reversão estrutural" : turning ? "correção com possível retomada" : "correção em andamento"; // prettier-ignore
  } else if (now < 50) stage = "correção com risco de reversão estrutural";
  else stage = "sem extensão";
  return { score, items, stage, vwap: vw };
}

export const corrLabel = (s) =>
  s == null ? "sem dados" : s >= 85 ? "extremo" : s >= 70 ? "elevado" : s >= 50 ? "moderado/elevado" : s >= 25 ? "atenção" : "baixo"; // prettier-ignore

/** Composto −100..+100: direção e QUALIDADE do momento. Não é sinal de compra/venda. */
export function compositeScore(mom, reg, exh, div, w = RSI_W.comp) {
  if (!mom && !reg) return null;
  const parts = [];
  let base = 0;
  let W = 0;
  if (reg) { base += w.regime * reg.score; W += w.regime; parts.push(`regime ${reg.score} × ${w.regime}`); } // prettier-ignore
  if (mom) { base += w.mom * mom.score; W += w.mom; parts.push(`momento ${mom.score} × ${w.mom}`); } // prettier-ignore
  let v = base / W; // renormaliza: nenhum extremo isolado decide
  const side = Math.sign(v);
  if (exh && exh.side === side && exh.score > 0) {
    v *= 1 - (w.exhPen * exh.score) / 100;
    parts.push(`− exaustão ${exh.score}`);
  }
  if (div && side) {
    const against = (side > 0 && div.type === "bear") || (side < 0 && div.type === "bull");
    if (against) { v -= side * w.divPen * div.strength; parts.push(`− divergência ${div.cls}`); } // prettier-ignore
  }
  if (reg?.conflict) { v *= 1 - w.dispPen; parts.push("− tempos gráficos discordam"); } // prettier-ignore
  return { score: Math.round(clip(v, -100, 100)), parts };
}

/**
 * Leitura completa de um ativo. frames = { m1, m5, m15, m60 } de rsiFrame. Nunca inventa nota: sem 5 min
 * utilizável o resultado é { ok:false }.
 */
export function rsiRead(frames) {
  const quality = Object.fromEntries(Object.entries(frames).map(([k, f]) => [k, !f ? "sem dados" : !f.ok ? f.reason : f.stale ? "desatualizado" : "ok"])); // prettier-ignore
  const values = Object.fromEntries(Object.entries(frames).map(([k, f]) => [k, f?.ok ? { v: f.value, live: f.live, stale: !!f.stale } : null])); // prettier-ignore
  if (!frames.m5?.ok)
    return { ok: false, quality, values, reason: frames.m5?.reason ?? "sem dados de 5 min" };
  const d5 = divergences(frames.m5.closed, "m5");
  const d15 = usable(frames.m15) ? divergences(frames.m15.closed, "m15") : [];
  const div = bestDivergence(d5, d15);
  const mom = momentumScore(frames.m5, frames.m1);
  const reg = regimeScore(frames);
  const side = sideOf(reg, frames.m5);
  const exh = exhaustionScore(frames, div, side);
  const corr = correctionRisk(frames, exh, div);
  const comp = compositeScore(mom, reg, exh, div);
  const phase = regimePhase(frames, reg);
  const scenario = exhScenario(frames, exh, div);
  return { ok: true, stale: !!frames.m5.stale, quality, values, mom, reg, side, exh, corr, div, comp, phase, scenario }; // prettier-ignore
}

/**
 * Filtro de qualidade para entradas (camada do motor, modo sombra): 'favorável' | 'neutro' | 'desfavorável'
 * com os motivos. NÃO autoriza nem bloqueia operação: as regras não têm validação estatística aprovada.
 */
export function rsiFilter(read, dir = 1) {
  if (!read?.ok || read.stale)
    return { q: "sem leitura", why: ["dados insuficientes ou desatualizados"] };
  const why = [];
  let pts = 0;
  const regS = (read.reg?.score ?? 0) * dir;
  const momS = (read.mom?.score ?? 0) * dir;
  if (regS >= 25) { pts++; why.push("regime a favor"); } else if (regS <= -25) { pts -= 2; why.push("regime contra"); } // prettier-ignore
  if (momS >= 30) { pts++; why.push("momento a favor"); } else if (momS <= -30) { pts--; why.push("momento contra"); } // prettier-ignore
  if (read.exh && read.exh.side === dir && read.exh.score >= 50) { pts -= 2; why.push(`exaustão ${read.exh.score}`); } // prettier-ignore
  if (read.div && ((dir > 0 && read.div.type === "bear") || (dir < 0 && read.div.type === "bull"))) { pts--; why.push(`divergência ${read.div.cls} contra`); } // prettier-ignore
  if (read.corr && read.exh?.side === dir && read.corr.score >= 70) { pts--; why.push("risco de correção elevado"); } // prettier-ignore
  if (/possível retomada|recuperação/.test(`${read.corr?.stage} ${read.phase}`) && dir === read.side) { pts++; why.push("retomada após correção"); } // prettier-ignore
  return { q: pts >= 2 ? "favorável" : pts <= -1 ? "desfavorável" : "neutro", pts, why };
}
