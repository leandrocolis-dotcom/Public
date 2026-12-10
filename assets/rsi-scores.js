// IFR inteligente — 3/5: scores (puro). Momentum (−100..+100), Regime (−100..+100), Exaustão (0..100),
// Risco de correção (0..100) e Composto (−100..+100). v2 em 10/12/2026 (2º pedido do usuário): camada preço + IFR
// (assets/rsi-price.js) filtra o que é só suavização de Wilder; ATR/VWAP/gap em assets/rsi-context.js; failure swings
// em assets/rsi-failure.js; multitempo em assets/rsi-mtf.js; cenários em assets/rsi-scenarios.js.
// Pesos REGISTRADOS (docs/IFR-INTELIGENTE.md), configuráveis por RSI_W; modo sombra: não bloqueia nem gera ordem.
import { atrSeries, priceContext } from "./rsi-context.js";
import { usable } from "./rsi-calc.js";
import { bestDivergence, divergences, formingDivergence } from "./rsi-divergence.js";
import { bestFailureSwing, failureSwings } from "./rsi-failure.js";
import { mtfRead } from "./rsi-mtf.js";
import { priceRsi, prVsSide } from "./rsi-price.js";

export const RSI_W = Object.freeze({
  mom: Object.freeze({ level: 0.35, slope: 0.3, accel: 0.1, cross: 0.1, coh: 0.1, persist: 0.05, m1: 0.05 }), // prettier-ignore
  regime: Object.freeze({ m5: 0.25, m15: 0.35, m60: 0.4, look: 20, sdLook: 60 }),
  exh: Object.freeze({
    extreme: 25,
    slopeLoss: 15,
    decel: 10,
    div: 20,
    fs: 15,
    noRenew: 10,
    leftExtreme: 10,
    tfLoss: 10,
  }),
  corr: Object.freeze({ exh: 0.45, ext: 15, vwap: 15, decay: 10, div15: 10, struct: 5, volx: 10 }),
  comp: Object.freeze({ regime: 0.45, mom: 0.35, exhPen: 0.5, divPen: 15, fsPen: 10, dispPen: 0.3 }), // prettier-ignore
});

const clip = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
const fin = (x) => Number.isFinite(x);
const vals = (f) => (f?.closed?.r ?? []).filter(fin);
const d = (r, k) => (r.length > k ? r.at(-1) - r.at(-1 - k) : 0);
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

/** Inclinação (pontos de IFR por barra) por mínimos quadrados nas últimas k barras. */
export function slopeOf(r, k = 5) {
  const y = r.slice(-k);
  if (y.length < 3) return 0;
  const mx = (y.length - 1) / 2;
  const my = mean(y);
  let a = 0;
  let b = 0;
  y.forEach((v, i) => { a += (i - mx) * (v - my); b += (i - mx) ** 2; }); // prettier-ignore
  return a / b;
}

/**
 * Momentum −100..+100 no IFR 5 min confirmado. Nível, variação 1/3/5/10 barras, aceleração, cruzamentos de 50/30/70,
 * permanência em extremos, coerência com 15/60 min e o 1 min (complemento). Pesos renormalizados pelos presentes.
 * Momento ≠ sustentabilidade: força agora, não quanto dura.
 */
export function momentumScore(f5, f1 = null, w = RSI_W.mom, frames = null) {
  const r = vals(f5);
  if (r.length < 8) return null;
  const level = clip((r.at(-1) - 50) / 30);
  const slope = clip(0.4 * (d(r, 1) / 6) + 0.3 * (d(r, 3) / 12) + 0.2 * (d(r, 5) / 16) + 0.1 * (d(r, 10) / 24)); // prettier-ignore
  const s1 = d(r, 1);
  const prev = (d(r.slice(0, -1), 1) + d(r.slice(0, -2), 1) + d(r.slice(0, -3), 1)) / 3;
  const accel = clip((s1 - prev) / 6);
  let cross = 0;
  const crosses = [];
  for (let k = 3; k >= 1; k--) {
    const a = r.at(-k - 1);
    const b = r.at(-k);
    if (a < 50 && b >= 50) { cross = 1; crosses.push("↑50"); } // prettier-ignore
    if (a > 50 && b <= 50) { cross = -1; crosses.push("↓50"); } // prettier-ignore
    if (a < 70 && b >= 70) { cross = clip(cross + 0.5); crosses.push("↑70"); } // prettier-ignore
    if (a > 70 && b <= 70) { cross = clip(cross - 0.5); crosses.push("↓70"); } // prettier-ignore
    if (a > 30 && b <= 30) { cross = clip(cross - 0.5); crosses.push("↓30"); } // prettier-ignore
    if (a < 30 && b >= 30) { cross = clip(cross + 0.5); crosses.push("↑30"); } // prettier-ignore
  }
  const last10 = r.slice(-10);
  const persist =
    (last10.filter((x) => x >= 70).length - last10.filter((x) => x <= 30).length) / 10;
  const parts = [
    [w.level, level],
    [w.slope, slope],
    [w.accel, accel],
    [w.cross, cross],
    [w.persist, persist],
  ];
  // coerência: os tempos maiores apontam para o mesmo lado do 5 min? (15 min pela inclinação, 60 min pelo nível)
  let coh = null;
  if (frames) {
    const dir5 = Math.sign(level + slope) || 1;
    const sig = [];
    if (usable(frames.m15) && vals(frames.m15).length > 3) sig.push(Math.sign(d(vals(frames.m15), 2)) || 0); // prettier-ignore
    if (usable(frames.m60) && vals(frames.m60).length) sig.push(Math.sign(vals(frames.m60).at(-1) - 50)); // prettier-ignore
    if (sig.length) {
      coh = mean(sig.map((x) => x * dir5));
      parts.push([w.coh, coh * dir5]);
    }
  }
  const m1 = usable(f1) && fin(f1.value) ? clip((f1.value - 50) / 30) : null;
  if (m1 != null) parts.push([w.m1, m1]);
  const W = parts.reduce((a, [x]) => a + x, 0);
  const score = (100 * parts.reduce((a, [x, v]) => a + x * v, 0)) / W;
  return {
    score: Math.round(clip(score, -100, 100)),
    level,
    slope,
    accel,
    cross,
    crosses,
    persist,
    coh,
    rsi: r.at(-1),
    s1,
    s3: d(r, 3),
    s5: d(r, 5),
    s10: d(r, 10),
    incl: slopeOf(r, 5),
  };
}

export const momLabel = (s) =>
  s == null ? "sem dados" : s >= 70 ? "comprador muito forte" : s >= 30 ? "comprador" : s > -30 ? "neutro" : s > -70 ? "vendedor" : "vendedor muito forte"; // prettier-ignore

/**
 * Regime de um tempo gráfico com faixas ADAPTATIVAS: as faixas clássicas (alta 40–80 com suporte em 40–50; baixa
 * 20–60 com resistência em 50–60) são escaladas pelo desvio do próprio IFR do ativo nas últimas `sdLook` barras
 * (sd entre 6 e 20; com sd = 10, suporte ≈ 40, resistência ≈ 60, extremos ≈ 70/30). Range shift: a janela anterior
 * morava numa faixa e a atual mudou de faixa (alta: passou de 50 + 1,5·sd e os recuos seguram 50 − 0,5·sd).
 */
export function tfRegimeInfo(f, look = RSI_W.regime.look, sdLook = RSI_W.regime.sdLook) {
  const all = vals(f);
  const r = all.slice(-look);
  if (r.length < 8) return null;
  const hist = all.slice(-sdLook);
  const m0 = mean(hist);
  const sd = clip(Math.sqrt(mean(hist.map((x) => (x - m0) ** 2))), 6, 20);
  const m = mean(r);
  const above = r.filter((x) => x > 50).length / r.length;
  const min = Math.min(...r);
  const max = Math.max(...r);
  const sup = 50 - sd;
  const res = 50 + sd;
  let crosses = 0;
  for (let i = 1; i < r.length; i++) if ((r[i - 1] - 50) * (r[i] - 50) < 0) crosses++;
  let kind = "transição";
  let band = 0;
  if (min >= sup - 2 && m > 50 + 0.2 * sd) { kind = "alta"; band = 0.2; } // prettier-ignore
  else if (max <= res + 2 && m < 50 - 0.2 * sd) { kind = "baixa"; band = -0.2; } // prettier-ignore
  else if (Math.abs(m - 50) < 0.3 * sd && crosses >= 3) kind = "lateral";
  // range shift (janela anterior × atual)
  const prev = all.slice(-2 * look, -look);
  let shift = null;
  if (prev.length >= 8) {
    const pm = mean(prev);
    const recent = r.slice(-8);
    if (Math.max(...prev) <= res + 2 && pm < 50 && max >= 50 + 1.5 * sd && Math.min(...recent) >= 50 - 0.5 * sd) shift = "bull"; // prettier-ignore
    else if (Math.min(...prev) >= sup - 2 && pm > 50 && min <= 50 - 1.5 * sd && Math.max(...recent) <= 50 + 0.5 * sd) shift = "bear"; // prettier-ignore
  }
  const v = clip(0.5 * clip((m - 50) / (2 * sd)) + 0.3 * (above - 0.5) * 2 + band + (shift === "bull" ? 0.1 : shift === "bear" ? -0.1 : 0)); // prettier-ignore
  return { v, kind, shift, sd, sup, res, mean: m, crosses };
}

/** Nota de um tempo gráfico (−1..1) — compatível com a v1. */
export const tfRegime = (f, look = RSI_W.regime.look) => tfRegimeInfo(f, look)?.v ?? null;

/** Regime −100..+100 combinando 5/15/60 min; penaliza tempos gráficos discordantes. */
export function regimeScore(frames, w = RSI_W.regime) {
  const parts = [];
  for (const k of ["m5", "m15", "m60"]) {
    if (!usable(frames[k])) continue;
    const info = tfRegimeInfo(frames[k], w.look, w.sdLook);
    if (info) parts.push({ k, v: info.v, w: w[k], info });
  }
  if (!parts.length) return null;
  const W = parts.reduce((a, p) => a + p.w, 0);
  const mn = parts.reduce((a, p) => a + p.v * p.w, 0) / W;
  const disp = parts.length > 1 ? Math.sqrt(parts.reduce((a, p) => a + p.w * (p.v - mn) ** 2, 0) / W) : 0; // prettier-ignore
  const signs = new Set(parts.map((p) => Math.sign(Math.round(p.v * 10))));
  const conflict = signs.has(1) && signs.has(-1);
  const score = Math.round(100 * mn * (conflict ? 1 - Math.min(0.6, disp) : 1));
  const by = Object.fromEntries(parts.map((p) => [p.k, Math.round(p.v * 100)]));
  const kinds = Object.fromEntries(parts.map((p) => [p.k, p.info.kind]));
  const shifts = Object.fromEntries(parts.filter((p) => p.info.shift).map((p) => [p.k, p.info.shift])); // prettier-ignore
  return { score, disp, conflict, by, kinds, shifts, used: parts.map((p) => p.k) };
}

export const regimeLabel = (s) =>
  s == null ? "sem dados" : s >= 60 ? "compradora forte" : s >= 25 ? "compradora" : s > -25 ? "neutra / lateral" : s > -60 ? "vendedora" : "vendedora forte"; // prettier-ignore

/**
 * Fase do regime: transição, deterioração, recuperação (correção/repique dentro da tendência maior).
 * "Deterioração" exige o PREÇO andando contra (pr.px); IFR caindo com preço lateral é normalização.
 */
export function regimePhase(frames, reg, pr = null) {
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
  const pxOk = (dir) => !pr || pr.px === dir; // sem a camada de preço (v1), mantém a regra antiga
  if (big >= 25 && d(r5, 5) < -10) return pxOk(-1) ? "deterioração do momento comprador" : "normalização do momento comprador (preço sem queda)"; // prettier-ignore
  if (big <= -25 && d(r5, 5) > 10) return pxOk(1) ? "deterioração do momento vendedor" : "normalização do momento vendedor (preço sem alta)"; // prettier-ignore
  return null;
}

/** Lado dominante: pelo regime; lateral = pelo IFR 5 min. */
export const sideOf = (reg, f5) => {
  if (reg && Math.abs(reg.score) >= 25) return Math.sign(reg.score);
  const r = vals(f5).at(-1);
  return fin(r) ? (r >= 50 ? 1 : -1) : 0;
};

/**
 * Exaustão 0..100 do movimento do lado `side` (1 alta, −1 baixa). Itens explicam a nota. Com a camada de preço
 * (`pr`): desaceleração/perda de inclinação só contam com o PREÇO ainda avançando; saída do extremo com preço lateral
 * é normalização (não soma); IFR extremo com preço acelerando (estendido e saudável) conta metade do extremo.
 * `category` distingue: sem exaustão / com normalização / com desaceleração / com divergência / múltiplas confirmações.
 */
export function exhaustionScore(frames, div, side, w = RSI_W.exh, pr = null, fs = null) {
  const f5 = frames.m5;
  const r = vals(f5);
  const c = f5?.closed?.c ?? [];
  if (r.length < 12 || !side) return null;
  const x = (v) => (side > 0 ? v : 100 - v); // espelha a baixa
  const now = x(r.at(-1));
  const items = [];
  const add = (k, pts, why) => pts > 0 && items.push({ k, pts: Math.round(pts), why });
  const norm = !!pr?.normalization;
  const adv = !pr || pr.px === side; // preço ainda avançando a favor do lado
  const healthy = !!(pr?.healthy && pr.extreme === side);
  const ext = Math.min(w.extreme, Math.max(0, (now - 70) / 10) * 18 + (now >= 80 ? 7 : 0));
  add("extreme", healthy ? ext / 2 : ext, `IFR 5 min ${side > 0 ? "acima de 70" : "abaixo de 30"}${healthy ? " (preço acelerando: estendido, ainda saudável)" : ""}`); // prettier-ignore
  const pxSlope = (c.at(-1) / c.at(-4) - 1) * side;
  const rSlope = d(r, 3) * side;
  if (adv && pxSlope > 0 && rSlope <= 0 && now > 60)
    add("slopeLoss", w.slopeLoss, "preço avança, IFR perde inclinação");
  const s1 = d(r, 1) * side;
  const prev = (d(r.slice(0, -1), 1) * side + d(r.slice(0, -2), 1) * side) / 2;
  if (adv && now > 60 && (s1 < prev || pr?.exhWarn))
    add("decel", w.decel * (pr?.exhWarn ? 1 : Math.min(1, (prev - s1) / 5)), pr?.exhWarn ? "preço perdendo aceleração no extremo" : "momento desacelerando com preço ainda avançando"); // prettier-ignore
  const want = side > 0 ? "bear" : "bull";
  if (div && div.type === want) add("div", w.div * div.strength, `divergência ${side > 0 ? "baixista" : "altista"} ${div.cls}`); // prettier-ignore
  if (fs?.confirmed && fs.kind === want) add("fs", w.fs * fs.strength, `failure swing ${side > 0 ? "de baixa" : "de alta"} confirmado (${fs.tf === "m15" ? "15" : "5"} min)`); // prettier-ignore
  const r12 = r.slice(-12).map(x);
  const p12 = r.slice(-24, -12).map(x);
  const c12 = c.slice(-12).map((v) => v * side);
  const cp12 = c.slice(-24, -12).map((v) => v * side);
  if (p12.length && Math.max(...c12) > Math.max(...cp12) && Math.max(...r12) < Math.max(...p12) && now > 60) add("noRenew", w.noRenew, "preço renovou o extremo, IFR não"); // prettier-ignore
  const left =
    r
      .slice(-7, -1)
      .map(x)
      .some((v) => v >= 70) && now < 70;
  if (left && !norm && (!pr || pr.px === -side)) add("leftExtreme", w.leftExtreme, `IFR saiu ${side > 0 ? "de cima de 70" : "de baixo de 30"} com o preço voltando`); // prettier-ignore
  const r15 = vals(frames.m15);
  if (!norm && (!pr || pr.px !== 0) && usable(frames.m15) && r15.length > 3 && now > 60 && d(r15, 2) * side < 0) add("tfLoss", w.tfLoss, "IFR 15 min também enfraquece"); // prettier-ignore
  const score = Math.min(
    100,
    items.reduce((a, i) => a + i.pts, 0),
  );
  // categoria
  const has = (k) => items.some((i) => i.k === k);
  const confirms = ["div", "fs", "decel", "slopeLoss", "noRenew", "tfLoss"].filter(has).length;
  const zone = side > 0 ? "sobrecompra" : "sobrevenda";
  const inZone = now >= 70 || (left && now >= 60);
  let category = null;
  if (confirms >= 3 && score >= 50) category = "exaustão com múltiplas confirmações";
  else if (inZone || score >= 25) {
    category = has("div") || has("fs") ? `${zone} com divergência` : has("decel") || has("slopeLoss") ? `${zone} com desaceleração` : norm ? `${zone} com normalização` : `${zone} sem exaustão`; // prettier-ignore
    if (!inZone) category = category.replace(zone, "movimento");
  }
  return { score, side, items, category, healthy, normalized: norm };
}

export const exhLabel = (s) =>
  s == null ? "sem dados" : s >= 85 ? "extrema" : s >= 70 ? "elevada" : s >= 50 ? "em desenvolvimento" : s >= 25 ? "sinais iniciais" : "sem evidência"; // prettier-ignore

/** Desfechos possíveis da exaustão (descritivo, sem probabilidade): exaustão ≠ reversão. */
export function exhScenario(frames, exh, div) {
  if (!exh || exh.score < 25) return null;
  const s = exh.side;
  const big = [frames.m15, frames.m60].filter(usable).map((f) => (vals(f).at(-1) - 50) * s);
  const bigOk = big.length && big.every((v) => v > 0);
  const div15 = div && div.tf === "m15" && div.type === (s > 0 ? "bear" : "bull");
  if (div15 || (big.length && big.every((v) => v < 0)))
    return "risco de reversão (tempo gráfico maior perdendo o lado); continuidade ainda possível";
  return bigOk ? "continuidade, consolidação ou correção curta (maior segue a favor)" : "consolidação ou correção"; // prettier-ignore
}

/** v1: distância à VWAP em amplitude média de 5 min (mantida para compatibilidade; a v2 usa ATR em rsi-context). */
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
    pv += ((s.h[i] + s.l[i] + s.c[i]) / 3) * (s.v[i] || 0);
    vv += s.v[i] || 0;
    rng += s.h[i] - s.l[i];
    k++;
  }
  if (!(vv > 0) || !k) return null;
  const vwap = pv / vv;
  return { vwap, z: (s.c.at(-1) - vwap) / (rng / k || 1e-9) };
}

export const STAGES = Object.freeze({
  A: "extensão sem deterioração",
  B: "extensão com normalização",
  C: "extensão com desaceleração",
  D: "extensão com divergência",
  E: "correção curta em andamento",
  F: "correção com possível retomada",
  G: "correção com risco de reversão estrutural",
  "-": "sem extensão",
});

/**
 * Risco de correção 0..100 contra o lado dominante + estágio A–G. Com a camada de preço: "IFR caindo depois de >65"
 * só conta com o preço caindo; queda com expansão de volatilidade soma; VWAP medida em ATR de Wilder.
 */
export function correctionRisk(frames, exh, div, w = RSI_W.corr, pr = null, ctx = null, fs = null) {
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
  const z = ctx?.vwap ? ctx.vwap.dist : vwapStretch(frames.m5)?.z;
  if (fin(z) && z * s > 2)
    add("vwap", w.vwap * Math.min(1, (z * s - 2) / 3), `preço a ${Math.abs(z).toFixed(1)} ATR da VWAP`); // prettier-ignore
  const falling = !pr || pr.px === -s; // preço andando contra o lado
  if (
    falling &&
    r5
      .slice(-6)
      .map(x)
      .some((v) => v >= 65) &&
    d(r5, 3) * s < -5
  )
    add("decay", w.decay, "IFR caindo depois de >65 com o preço voltando");
  if (div && div.tf === "m15" && div.type === (s > 0 ? "bear" : "bull"))
    add("div15", w.div15, "divergência no 15 min");
  if (r15 != null && r15 < 50) add("struct", w.struct, "IFR 15 min já do outro lado de 50");
  if (ctx?.vol?.kind === "expansão" && pr?.px === -s) add("volx", w.volx, `volta com expansão de volatilidade (ATR ${ctx.vol.ratio.toFixed(1)}× o normal)`); // prettier-ignore
  const score = Math.min(
    100,
    items.reduce((a, i) => a + i.pts, 0),
  );
  // estágio A–G
  const decel = exh.items.some((i) => i.k === "decel" || i.k === "slopeLoss") || !!pr?.exhWarn;
  const hasDiv = exh.items.some((i) => i.k === "div" || i.k === "fs");
  const bigWith = r60 != null ? r60 > 50 : r15 != null ? r15 > 50 : false;
  const below = ctx?.vwap ? ctx.vwap.side === -s : false;
  const recentLow = r5
    .slice(-7, -1)
    .map(x)
    .some((v) => v < 50);
  let key;
  if (
    now >= 70 ||
    (pr?.normalization &&
      r5
        .slice(-7, -1)
        .map(x)
        .some((v) => v >= 70) &&
      now >= 55)
  ) {
    key = hasDiv ? "D" : decel ? "C" : pr?.normalization ? "B" : "A";
  } else if (now < 50) {
    const structural = r15 != null && r15 < 50 && (r60 == null || r60 < 50 || below || hasDiv || (fs?.confirmed && fs.kind === (s > 0 ? "bear" : "bull"))); // prettier-ignore
    const turning = d(r5, 2) * s > 0 && now >= 40 && (!pr || pr.px !== -s);
    key = !bigWith || structural ? "G" : turning ? "F" : "E";
  } else if (recentLow && d(r5, 2) * s > 0 && bigWith) key = "F";
  else key = "-";
  return { score, items, key, stage: STAGES[key], vwap: ctx?.vwap ?? null };
}

export const corrLabel = (s) =>
  s == null ? "sem dados" : s >= 85 ? "extremo" : s >= 70 ? "elevado" : s >= 50 ? "moderado/elevado" : s >= 25 ? "atenção" : "baixo"; // prettier-ignore

/**
 * Composto −100..+100: direção e QUALIDADE do momento. Não é sinal de compra/venda. Sem dupla contagem: divergência e
 * failure swing só penalizam se já não estão dentro da exaustão.
 */
export function compositeScore(mom, reg, exh, div, w = RSI_W.comp, fs = null) {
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
  const inExh = (k) => exh?.side === side && exh.items.some((i) => i.k === k);
  if (div && side && !inExh("div")) {
    const against = (side > 0 && div.type === "bear") || (side < 0 && div.type === "bull");
    if (against) { v -= side * w.divPen * div.strength; parts.push(`− divergência ${div.cls}`); } // prettier-ignore
  }
  if (fs?.confirmed && side && !inExh("fs") && fs.kind === (side > 0 ? "bear" : "bull")) {
    v -= side * w.fsPen * fs.strength;
    parts.push("− failure swing contra");
  }
  if (reg?.conflict) { v *= 1 - w.dispPen; parts.push("− tempos gráficos discordam"); } // prettier-ignore
  return { score: Math.round(clip(v, -100, 100)), parts };
}

/**
 * Leitura completa de um ativo. frames = { m1, m5, m15, m60 } de rsiFrame. Nunca inventa nota: sem 5 min
 * utilizável o resultado é { ok:false }. Cenários e estado ficam fora (rsi-scenarios.js / rsi-state.js).
 */
export function rsiRead(frames) {
  const quality = Object.fromEntries(Object.entries(frames).map(([k, f]) => [k, !f ? "sem dados" : !f.ok ? f.reason : f.stale ? "desatualizado" : "ok"])); // prettier-ignore
  const values = Object.fromEntries(Object.entries(frames).map(([k, f]) => [k, f?.ok ? { v: f.value, live: f.live, stale: !!f.stale } : null])); // prettier-ignore
  if (!frames.m5?.ok)
    return { ok: false, quality, values, reason: frames.m5?.reason ?? "sem dados de 5 min" };
  const g = frames.m5.g ?? 0;
  const ctx = priceContext(frames.m5, g);
  const atr5 = ctx?.ok ? ctx.atr : null;
  const s15 = frames.m15?.closed;
  const atr15 = usable(frames.m15) ? atrSeries(s15.h, s15.l, s15.c).at(-1) : null;
  const d5 = divergences(frames.m5.closed, "m5", undefined, atr5);
  const d15 = usable(frames.m15) ? divergences(s15, "m15", undefined, atr15) : [];
  const div = bestDivergence(d5, d15);
  const divForming = div ? null : formingDivergence(frames.m5.closed, "m5");
  const fs = bestFailureSwing(failureSwings(frames.m5.closed, "m5"), usable(frames.m15) ? failureSwings(s15, "m15") : null); // prettier-ignore
  const pr = ctx?.ok ? priceRsi(frames.m5, ctx) : null;
  const mom = momentumScore(frames.m5, frames.m1, RSI_W.mom, frames);
  const reg = regimeScore(frames);
  const side = sideOf(reg, frames.m5);
  const exh = exhaustionScore(frames, div, side, RSI_W.exh, pr, fs);
  const corr = correctionRisk(frames, exh, div, RSI_W.corr, pr, ctx?.ok ? ctx : null, fs);
  const comp = compositeScore(mom, reg, exh, div, RSI_W.comp, fs);
  const phase = regimePhase(frames, reg, pr);
  const scenario = exhScenario(frames, exh, div);
  const mtf = mtfRead(frames);
  const c5 = frames.m5.closed.c;
  return {
    ok: true,
    stale: !!frames.m5.stale,
    bar: frames.m5.last,
    price: c5.at(-1),
    quality,
    values,
    ctx: ctx?.ok ? ctx : null,
    ctxReason: ctx?.ok ? null : (ctx?.reason ?? "sem contexto de preço"),
    pr,
    prSide: prVsSide(pr, side),
    mom,
    reg,
    side,
    exh,
    corr,
    div,
    divForming,
    fs,
    comp,
    phase,
    scenario,
    mtf,
    hist5: frames.m5.closed.r.slice(-12),
  };
}

/**
 * Filtro de qualidade para entradas (camada do motor, modo OBSERVACIONAL): 'favorável' | 'neutro' | 'desfavorável'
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
  if (read.fs?.confirmed && read.fs.kind === (dir > 0 ? "bear" : "bull")) { pts--; why.push("failure swing contra"); } // prettier-ignore
  if (read.corr && read.exh?.side === dir && read.corr.score >= 70) { pts--; why.push("risco de correção elevado"); } // prettier-ignore
  if (/possível retomada|recuperação/.test(`${read.corr?.stage} ${read.phase}`) && dir === read.side) { pts++; why.push("retomada após correção"); } // prettier-ignore
  return { q: pts >= 2 ? "favorável" : pts <= -1 ? "desfavorável" : "neutro", pts, why };
}
