// Estudo silencioso (modo sombra): pré, pós e noite × pregão regular, por regime e nota do pêndulo
// (docs/ESTUDO-SESSOES.md). Lê só o diário que já existe (data/pend-accuracy-journal.json: nota do pêndulo de 1 dia
// e SPY desde o fechamento em desvios, a cada 5 min, com pré/pós/noite) e a base diária data/hist/SPY.csv (MM50/
// MM200). Não muda nota, pesos, telas nem avisos. Uso: node scripts/session-study.mjs [--json]
// Material educacional; não é recomendação de investimento.
import { readFile, writeFile } from "node:fs/promises";
import { decorate, unpackJournal } from "./pend-accuracy-study.mjs";
import { zoneIdx } from "../assets/pend-accuracy.js";
import { updateNotes } from "../assets/lab-notes.js";

const ROOT = new URL("../", import.meta.url);
const ZONES = ["Defesa forte", "Defesa", "Neutro", "Risco", "Risco forte"];
const SES_ORDER = ["post", "night", "pre", "reg"];

// ---------- estatística ----------
export const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export const sd = (a) => {
  if (a.length < 2) return null;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
};
export function corr(x, y) {
  const n = x.length;
  if (n < 3) return null;
  const mx = mean(x);
  const my = mean(y);
  let a = 0;
  let b = 0;
  let c = 0;
  for (let i = 0; i < n; i++) {
    a += (x[i] - mx) * (y[i] - my);
    b += (x[i] - mx) ** 2;
    c += (y[i] - my) ** 2;
  }
  return b && c ? a / Math.sqrt(b * c) : null;
}
/** t da correlação (H0: r = 0) e p bicaudal aproximado pela normal (n pequeno: só orientação). */
export function corrT(r, n) {
  if (r == null || n < 4) return { t: null, p: null };
  const t = (r * Math.sqrt(n - 2)) / Math.sqrt(Math.max(1e-12, 1 - r * r));
  return { t, p: pNorm(t) };
}
export function pNorm(z) {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return 1 - erf;
}
/** Acerto de sinal com teste binomial (normal) contra 50%. */
export function hitRate(pairs) {
  const v = pairs.filter(([a, b]) => a && b);
  if (!v.length) return { n: 0, hit: null, p: null };
  const k = v.filter(([a, b]) => Math.sign(a) === Math.sign(b)).length;
  const n = v.length;
  return { n, hit: k / n, p: pNorm((k - n / 2) / Math.sqrt(n / 4)) };
}
/** OLS y ~ x1 + x2 (com intercepto): coeficientes e t (para "a nota agrega além do SPY?"). */
export function ols2(y, x1, x2) {
  const n = y.length;
  if (n < 6) return null;
  const X = y.map((_, i) => [1, x1[i], x2[i]]);
  const XtX = [0, 1, 2].map((a) => [0, 1, 2].map((b) => X.reduce((s, r) => s + r[a] * r[b], 0)));
  const Xty = [0, 1, 2].map((a) => X.reduce((s, r, i) => s + r[a] * y[i], 0));
  const inv = inv3(XtX);
  if (!inv) return null;
  const beta = inv.map((r) => r.reduce((s, v, j) => s + v * Xty[j], 0));
  const res = y.map((v, i) => v - X[i].reduce((s, x, j) => s + x * beta[j], 0));
  const s2 = res.reduce((s, e) => s + e * e, 0) / (n - 3);
  const se = inv.map((r, i) => Math.sqrt(Math.max(0, s2 * r[i])));
  const ssTot = y.reduce((s, v) => s + (v - mean(y)) ** 2, 0);
  return {
    beta,
    t: beta.map((b, i) => b / se[i]),
    r2: 1 - res.reduce((s, e) => s + e * e, 0) / ssTot,
    n,
  };
}
function inv3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  return [
    [A, -(b * i - c * h), b * f - c * e],
    [B, a * i - c * g, -(a * f - c * d)],
    [C, -(a * h - b * g), a * e - b * d],
  ].map((r) => r.map((v) => v / det));
}

// ---------- ciclos ----------
/**
 * Ciclo de referência D = pós de D (16h–20h) → noite (20h–4h, futuros) → pré de D+1 (4h–9h30) → pregão de D+1.
 * O z (SPY desde o fechamento de D, em desvios diários) não zera dentro do ciclo, então as pernas são diferenças.
 */
export function buildCycles(pts) {
  const by = new Map();
  for (const p of pts) {
    if (!p.ses) continue;
    if (!by.has(p.day)) by.set(p.day, []);
    by.get(p.day).push(p);
  }
  const out = [];
  for (const [day, arr] of [...by.entries()].sort()) {
    const ses = Object.fromEntries(SES_ORDER.map((s) => [s, arr.filter((p) => p.ses === s)]));
    const last = (s) => ses[s].at(-1) ?? null;
    const first = (s) => ses[s][0] ?? null;
    const reg = ses.reg;
    if (reg.length < 60) continue; // pregão incompleto (meio pregão, hoje ainda aberto): fora
    const zPost = last("post")?.z ?? 0;
    const zNight = last("night")?.z ?? zPost;
    const zPre = last("pre")?.z ?? zNight;
    const open = first("reg");
    const close = last("reg");
    const at = (hhmm) => reg.find((p) => nyHM(p.t) >= hhmm) ?? null;
    const p1030 = at(1030);
    const tradeDay = nyDate(open.t);
    const zones = arr.map((p) => zoneIdx(p.s));
    out.push({
      day,
      tradeDay,
      dow: new Date(`${tradeDay}T12:00:00Z`).getUTCDay(),
      post: zPost,
      night: zNight - zPost,
      pre: zPre - zNight,
      ext: open.z, // fechamento de D → abertura de D+1 (pós + noite + pré)
      firstHour: (p1030?.z ?? open.z) - open.z,
      afterFirst: close.z - (p1030?.z ?? open.z),
      intra: close.z - open.z,
      total: close.z,
      s: {
        postEnd: last("post")?.s ?? null,
        preStart: first("pre")?.s ?? null,
        open: open.s,
        h1030: p1030?.s ?? null,
        close: close.s,
      },
      zoneOpen: zoneIdx(open.s),
      zoneClose: zoneIdx(close.s),
      zoneChanges: Object.fromEntries(
        SES_ORDER.map((s) => [s, changes(ses[s].map((p) => zoneIdx(p.s)))]),
      ),
      zones,
      pts: arr,
    });
  }
  return out;
}
const changes = (zs) => zs.reduce((n, z, i) => n + (i && z !== zs[i - 1] ? 1 : 0), 0);
const NY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function nyParts(t) {
  return Object.fromEntries(NY.formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]));
}
const nyHM = (t) => {
  const p = nyParts(t);
  return Number(p.hour) * 100 + Number(p.minute);
};
const nyDate = (t) => {
  const p = nyParts(t);
  return `${p.year}-${p.month}-${p.day}`;
};

/** Contexto diário de D: SPY contra MM50 e MM200 (alta = acima das duas; baixa = abaixo das duas). */
export function trendContext(csv) {
  const rows = csv
    .trim()
    .split("\n")
    .slice(1)
    .map((l) => l.split(","));
  const dates = rows.map((r) => r[0]);
  const c = rows.map((r) => Number(r[4]));
  const ma = (i, n) => (i + 1 >= n ? mean(c.slice(i + 1 - n, i + 1)) : null);
  const m = new Map();
  dates.forEach((d, i) => {
    const m50 = ma(i, 50);
    const m200 = ma(i, 200);
    const st = m50 == null || m200 == null ? null : c[i] > m50 && c[i] > m200 ? "alta" : c[i] < m50 && c[i] < m200 ? "baixa" : "misto"; // prettier-ignore
    m.set(d, { st, d50: m50 ? c[i] / m50 - 1 : null, d200: m200 ? c[i] / m200 - 1 : null });
  });
  return m;
}

/** Trocas de faixa do pêndulo e o que o SPY fez depois (no sentido da troca), por sessão. */
export function zoneEvents(cycles, horizons = [6, 12]) {
  const ev = [];
  for (const cy of cycles) {
    const a = cy.pts;
    for (let i = 1; i < a.length; i++) {
      const z0 = zoneIdx(a[i - 1].s);
      const z1 = zoneIdx(a[i].s);
      if (z0 === z1) continue;
      const dir = Math.sign(z1 - z0);
      const fwd = Object.fromEntries(
        horizons.map((h) => [h, a[i + h] ? dir * (a[i + h].z - a[i].z) : null]),
      );
      const toClose = dir * (a.at(-1).z - a[i].z);
      // confirmada = a faixa nova (ou além) aguenta 30 min
      const hold = a.slice(i, i + 7);
      const conf = hold.length === 7 && hold.every((p) => dir * (zoneIdx(p.s) - z0) > 0);
      ev.push({ ses: a[i].ses, dir, fwd, toClose, conf, cross0: z0 === 2 || z1 === 2 });
    }
  }
  return ev;
}

// ---------- relatório ----------
const r2 = (x, d = 2) =>
  x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d;
const pc = (x) => (x == null ? "—" : `${Math.round(x * 100)}%`);
const f = (x, d = 2) => (x == null ? "—" : r2(x, d).toFixed(d));

export function analyze(cycles, ctx) {
  const n = cycles.length;
  const k = (key) => cycles.map((c) => c[key]);
  const share = ["post", "night", "pre", "intra"].map((s) => {
    const v = k(s);
    return { s, mean: mean(v), sd: sd(v), absMean: mean(v.map(Math.abs)), varShare: null };
  });
  const totVar = share.reduce((s, x) => s + (x.sd ?? 0) ** 2, 0);
  share.forEach((x) => (x.varShare = (x.sd ?? 0) ** 2 / totVar));

  // 1) o fora do pregão anuncia o pregão?
  const cont = {
    extVsIntra: { ...corrT(corr(k("ext"), k("intra")), n), r: corr(k("ext"), k("intra")), hit: hitRate(cycles.map((c) => [c.ext, c.intra])) }, // prettier-ignore
    preVsIntra: {
      r: corr(k("pre"), k("intra")),
      hit: hitRate(cycles.map((c) => [c.pre, c.intra])),
    },
    postVsNextExt: {
      r: corr(
        k("post"),
        k("night").map((x, i) => x + cycles[i].pre),
      ),
    },
    intraVsNextExt: null,
    firstHourVsRest: { r: corr(k("firstHour"), k("afterFirst")), hit: hitRate(cycles.map((c) => [c.firstHour, c.afterFirst])) }, // prettier-ignore
  };
  const lagPairs = cycles.slice(1).map((c, i) => [cycles[i].intra, c.ext]);
  cont.intraVsNextExt = {
    r: corr(
      lagPairs.map((x) => x[0]),
      lagPairs.map((x) => x[1]),
    ),
    hit: hitRate(lagPairs),
  };

  // 2) quanto o pêndulo captura
  const sOpen = cycles.map((c) => c.s.open);
  const cap = {
    sOpenVsExt: corr(sOpen, k("ext")), // contemporâneo: a nota já conta o que andou à noite
    sOpenVsIntra: { r: corr(sOpen, k("intra")), ...corrT(corr(sOpen, k("intra")), n), hit: hitRate(cycles.map((c) => [Math.abs(c.s.open) >= 20 ? c.s.open : 0, c.intra])) }, // prettier-ignore
    sOpenBeyondSpy: ols2(k("intra"), k("ext"), sOpen),
    s1030VsAfter: (() => {
      const v = cycles.filter((c) => c.s.h1030 != null);
      const r = corr(
        v.map((c) => c.s.h1030),
        v.map((c) => c.afterFirst),
      );
      return { r, ...corrT(r, v.length), n: v.length, hit: hitRate(v.map((c) => [Math.abs(c.s.h1030) >= 20 ? c.s.h1030 : 0, c.afterFirst])) }; // prettier-ignore
    })(),
    sCloseVsNextExt: (() => {
      const pr = cycles.slice(1).map((c, i) => [cycles[i].s.close, c.ext]);
      const r = corr(
        pr.map((x) => x[0]),
        pr.map((x) => x[1]),
      );
      return { r, ...corrT(r, pr.length), hit: hitRate(pr.map(([a, b]) => [Math.abs(a) >= 20 ? a : 0, b])) }; // prettier-ignore
    })(),
    sPreStartVsPre: (() => {
      const v = cycles.filter((c) => c.s.preStart != null);
      return {
        r: corr(
          v.map((c) => c.s.preStart),
          v.map((c) => c.pre),
        ),
        n: v.length,
      };
    })(),
    // contemporâneo dentro de cada sessão: correlação nota × z por ponto
    pointCorr: Object.fromEntries(
      SES_ORDER.map((s) => {
        const p = cycles.flatMap((c) => c.pts.filter((x) => x.ses === s));
        return [
          s,
          {
            r: corr(
              p.map((x) => x.s),
              p.map((x) => x.z),
            ),
            n: p.length,
          },
        ];
      }),
    ),
  };

  // 3) por cenário: faixa da abertura e tendência diária
  const byZoneOpen = ZONES.map((label, i) => {
    const v = cycles.filter((c) => c.zoneOpen === i);
    return { label, n: v.length, ext: mean(v.map((c) => c.ext)), intra: mean(v.map((c) => c.intra)), up: v.length ? v.filter((c) => c.intra > 0).length / v.length : null, rev: v.length ? v.filter((c) => c.ext && c.intra && Math.sign(c.ext) !== Math.sign(c.intra)).length / v.length : null }; // prettier-ignore
  });
  const byTrend = ["alta", "misto", "baixa"].map((st) => {
    const v = cycles.filter((c) => ctx.get(c.day)?.st === st);
    return { st, n: v.length, post: mean(v.map((c) => c.post)), night: mean(v.map((c) => c.night)), pre: mean(v.map((c) => c.pre)), intra: mean(v.map((c) => c.intra)), r: corr(v.map((c) => c.s.open), v.map((c) => c.intra)), contR: corr(v.map((c) => c.ext), v.map((c) => c.intra)) }; // prettier-ignore
  });
  const bySign = [
    ["Nota de abertura ≥ +20 (risco)", (c) => c.s.open >= 20],
    ["Nota entre −20 e +20 (neutro)", (c) => Math.abs(c.s.open) < 20],
    ["Nota de abertura ≤ −20 (defesa)", (c) => c.s.open <= -20],
  ].map(([label, fn]) => {
    const v = cycles.filter(fn);
    return { label, n: v.length, ext: mean(v.map((c) => c.ext)), intra: mean(v.map((c) => c.intra)), up: v.length ? v.filter((c) => c.intra > 0).length / v.length : null, rev: v.length ? v.filter((c) => c.ext && c.intra && Math.sign(c.ext) !== Math.sign(c.intra)).length / v.length : null }; // prettier-ignore
  });

  // 4) trocas de faixa
  const ev = zoneEvents(cycles);
  const evBy = ["post", "night", "pre", "reg"].map((s) => {
    const v = ev.filter((e) => e.ses === s);
    const c = v.filter((e) => e.conf);
    const m = (arr, h) => mean(arr.map((e) => e.fwd[h]).filter((x) => x != null));
    return { s, n: v.length, conf: v.length ? c.length / v.length : null, f30: m(v, 6), f60: m(v, 12), f60conf: m(c, 12), close: mean(v.map((e) => e.toClose)), hitClose: v.length ? v.filter((e) => e.toClose > 0).length / v.length : null, perCycle: v.length / n }; // prettier-ignore
  });
  // regime do dia virou (faixa no fechamento muda de sinal/lado do neutro) → o dia seguinte
  const flips = [];
  for (let i = 1; i < cycles.length; i++) {
    const a = Math.sign(cycles[i - 1].s.close >= 20 ? 1 : cycles[i - 1].s.close <= -20 ? -1 : 0);
    const b = Math.sign(cycles[i].s.open >= 20 ? 1 : cycles[i].s.open <= -20 ? -1 : 0);
    if (a !== b && b !== 0) flips.push({ day: cycles[i].tradeDay, to: b, ext: cycles[i].ext, intra: cycles[i].intra, follow: Math.sign(cycles[i].intra) === b }); // prettier-ignore
  }

  // 5) semana
  const weeks = new Map();
  for (const c of cycles) {
    const d = new Date(`${c.tradeDay}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const w = d.toISOString().slice(0, 10);
    if (!weeks.has(w)) weeks.set(w, []);
    weeks.get(w).push(c);
  }
  const wk = [...weeks.entries()].map(([w, v]) => ({
    w,
    n: v.length,
    ext: v.reduce((s, c) => s + c.ext, 0),
    intra: v.reduce((s, c) => s + c.intra, 0),
    sMean: mean(v.map((c) => c.s.close)),
    sOpenMean: mean(v.map((c) => c.s.open)),
  }));
  const dow = [1, 2, 3, 4, 5].map((d) => {
    const v = cycles.filter((c) => c.dow === d);
    return { d, n: v.length, ext: mean(v.map((c) => c.ext)), intra: mean(v.map((c) => c.intra)), absExt: mean(v.map((c) => Math.abs(c.ext))), absIntra: mean(v.map((c) => Math.abs(c.intra))) }; // prettier-ignore
  });
  const wkPairs = wk.slice(1).map((x, i) => [wk[i].sMean, x.ext + x.intra]);
  const week = {
    rows: wk,
    dow,
    sameWeek: corr(
      wk.map((x) => x.sMean),
      wk.map((x) => x.ext + x.intra),
    ),
    nextWeek: corr(
      wkPairs.map((x) => x[0]),
      wkPairs.map((x) => x[1]),
    ),
    extShare: wk.reduce((s, x) => s + x.ext, 0),
    intraShare: wk.reduce((s, x) => s + x.intra, 0),
  };

  return { n, from: cycles[0]?.tradeDay, to: cycles.at(-1)?.tradeDay, share, cont, cap, byZoneOpen, byTrend, bySign, evBy, flips, week }; // prettier-ignore
}

export function reportMd(a, meta) {
  const L = [];
  const sesN = { post: "Pós (16h–20h)", night: "Noite (20h–4h, futuros)", pre: "Pré (4h–9h30)", intra: "Pregão (9h30–16h)", reg: "Pregão (9h30–16h)" }; // prettier-ignore
  L.push(`# Estudo: pré, pós e noite × pregão, por regime e pêndulo (modo sombra)`);
  L.push("");
  L.push(`Gerado em ${meta.at} por \`scripts/session-study.mjs\` a partir de \`data/pend-accuracy-journal.json\` (nota do pêndulo de 1 dia e SPY a cada 5 min, mesma regra da Início) e \`data/hist/SPY.csv\`. **${a.n} ciclos completos** (pregões de ${a.from} a ${a.to}). Unidade: desvios diários do SPY (σ de 250 pregões; 1 σ ≈ ${meta.sigPct} no período). Ciclo = pós de D → noite → pré de D+1 → pregão de D+1. Não muda nota, pesos, telas nem avisos. Amostra pequena: p-valores são só orientação (sem correção por múltiplos testes). Material educacional; não é recomendação de investimento.`); // prettier-ignore
  L.push("");
  L.push("## 1. Onde o SPY anda");
  L.push("");
  L.push("| Sessão | Média (σ) | Média do tamanho (σ) | Desvio (σ) | Parte da variância |");
  L.push("|---|---|---|---|---|");
  for (const x of a.share) L.push(`| ${sesN[x.s]} | ${f(x.mean)} | ${f(x.absMean)} | ${f(x.sd)} | ${pc(x.varShare)} |`); // prettier-ignore
  L.push("");
  L.push("## 2. O fora do pregão anuncia o pregão?");
  L.push("");
  const c = a.cont;
  L.push("| Relação | Correlação | Mesmo sinal | n | p (sinal) |");
  L.push("|---|---|---|---|---|");
  L.push(`| Fechamento→abertura (pós+noite+pré) × pregão | ${f(c.extVsIntra.r)} | ${pc(c.extVsIntra.hit.hit)} | ${c.extVsIntra.hit.n} | ${f(c.extVsIntra.hit.p, 3)} |`); // prettier-ignore
  L.push(`| Só o pré × pregão | ${f(c.preVsIntra.r)} | ${pc(c.preVsIntra.hit.hit)} | ${c.preVsIntra.hit.n} | ${f(c.preVsIntra.hit.p, 3)} |`); // prettier-ignore
  L.push(`| Pregão de ontem × fechamento→abertura seguinte | ${f(c.intraVsNextExt.r)} | ${pc(c.intraVsNextExt.hit.hit)} | ${c.intraVsNextExt.hit.n} | ${f(c.intraVsNextExt.hit.p, 3)} |`); // prettier-ignore
  L.push(`| Pós × noite+pré seguintes | ${f(c.postVsNextExt.r)} | — | — | — |`);
  L.push(`| 1ª hora (9h30–10h30) × resto do pregão | ${f(c.firstHourVsRest.r)} | ${pc(c.firstHourVsRest.hit.hit)} | ${c.firstHourVsRest.hit.n} | ${f(c.firstHourVsRest.hit.p, 3)} |`); // prettier-ignore
  L.push("");
  L.push("## 3. Quanto o pêndulo captura");
  L.push("");
  const k = a.cap;
  L.push(
    "**Ao mesmo tempo** (a nota acompanha o SPY em cada sessão; correlação nota × z por ponto de 5 min):",
  );
  L.push("");
  L.push("| Sessão | Correlação | Pontos |");
  L.push("|---|---|---|");
  for (const [s, v] of Object.entries(k.pointCorr)) L.push(`| ${sesN[s]} | ${f(v.r)} | ${v.n} |`);
  L.push("");
  L.push(
    `Nota na abertura × fechamento→abertura: correlação ${f(k.sOpenVsExt)} (a nota já incorpora a noite).`,
  );
  L.push("");
  L.push("**À frente** (a nota antecipa o que vem?):");
  L.push("");
  L.push("| Leitura → o que vem | Correlação | t | Acerto de sinal (|nota| ≥ 20) | n |");
  L.push("|---|---|---|---|---|");
  L.push(`| Nota às 9h30 → pregão | ${f(k.sOpenVsIntra.r)} | ${f(k.sOpenVsIntra.t)} | ${pc(k.sOpenVsIntra.hit.hit)} | ${k.sOpenVsIntra.hit.n} |`); // prettier-ignore
  L.push(`| Nota às 10h30 → 10h30–16h | ${f(k.s1030VsAfter.r)} | ${f(k.s1030VsAfter.t)} | ${pc(k.s1030VsAfter.hit.hit)} | ${k.s1030VsAfter.hit.n} |`); // prettier-ignore
  L.push(`| Nota no fechamento → fechamento→abertura seguinte | ${f(k.sCloseVsNextExt.r)} | ${f(k.sCloseVsNextExt.t)} | ${pc(k.sCloseVsNextExt.hit.hit)} | ${k.sCloseVsNextExt.hit.n} |`); // prettier-ignore
  const o = k.sOpenBeyondSpy;
  if (o) L.push(`\nPregão ~ fechamento→abertura + nota às 9h30 (a nota agrega além do próprio SPY?): coef. do SPY ${f(o.beta[1], 3)} (t ${f(o.t[1])}), coef. da nota ${f(o.beta[2], 4)} por ponto (t ${f(o.t[2])}), R² ${f(o.r2)}, n ${o.n}.`); // prettier-ignore
  L.push("");
  L.push("## 4. Por cenário");
  L.push("");
  L.push("**Pela nota do pêndulo na abertura:**");
  L.push("");
  L.push("| Cenário | Dias | Fech.→abertura (σ) | Pregão (σ) | Pregão em alta |");
  L.push("|---|---|---|---|---|");
  for (const x of a.bySign)
    L.push(`| ${x.label} | ${x.n} | ${f(x.ext)} | ${f(x.intra)} | ${pc(x.up)} |`);
  L.push("");
  L.push(
    "| Faixa na abertura | Dias | Fech.→abertura (σ) | Pregão (σ) | Pregão em alta | Pregão contra a abertura |",
  );
  L.push("|---|---|---|---|---|---|");
  for (const x of a.byZoneOpen) if (x.n) L.push(`| ${x.label} | ${x.n} | ${f(x.ext)} | ${f(x.intra)} | ${pc(x.up)} | ${pc(x.rev)} |`); // prettier-ignore
  L.push("");
  L.push("**Pela tendência diária do SPY (MM50 e MM200, no fechamento de D):**");
  L.push("");
  L.push(
    "| Tendência | Dias | Pós | Noite | Pré | Pregão | Nota 9h30 × pregão | Fech.→abertura × pregão |",
  );
  L.push("|---|---|---|---|---|---|---|---|");
  for (const x of a.byTrend) if (x.n) L.push(`| ${x.st} | ${x.n} | ${f(x.post)} | ${f(x.night)} | ${f(x.pre)} | ${f(x.intra)} | ${f(x.r)} | ${f(x.contR)} |`); // prettier-ignore
  L.push("");
  L.push("## 5. Quando o regime muda");
  L.push("");
  L.push(
    "Troca de faixa da nota (5 faixas) e o SPY depois, no sentido da troca (σ; positivo = o mercado seguiu a troca). Confirmada = a faixa nova se mantém 30 min.",
  );
  L.push("");
  L.push(
    "| Sessão da troca | Trocas | Por ciclo | Confirmadas | +30 min | +60 min | +60 min (confirmadas) | Até o fechamento | Seguiu até o fechamento |",
  );
  L.push("|---|---|---|---|---|---|---|---|---|");
  for (const x of a.evBy) L.push(`| ${sesN[x.s]} | ${x.n} | ${f(x.perCycle, 1)} | ${pc(x.conf)} | ${f(x.f30)} | ${f(x.f60)} | ${f(x.f60conf)} | ${f(x.close)} | ${pc(x.hitClose)} |`); // prettier-ignore
  L.push("");
  const fl = a.flips;
  L.push(`**Virada de lado entre fechamento e abertura** (nota no fechamento de D em um lado do neutro ±20 e na abertura de D+1 no outro lado): ${fl.length} casos; o pregão seguiu o lado novo em ${pc(fl.length ? fl.filter((x) => x.follow).length / fl.length : null)}.`); // prettier-ignore
  if (fl.length) {
    L.push("");
    L.push("| Pregão | Virou para | Fech.→abertura (σ) | Pregão (σ) | Seguiu |");
    L.push("|---|---|---|---|---|");
    for (const x of fl) L.push(`| ${x.day} | ${x.to > 0 ? "risco" : "defesa"} | ${f(x.ext)} | ${f(x.intra)} | ${x.follow ? "sim" : "não"} |`); // prettier-ignore
  }
  L.push("");
  L.push("## 6. Semanas e dias da semana");
  L.push("");
  const w = a.week;
  L.push(`Soma no período: fechamento→abertura ${f(w.extShare)} σ × pregão ${f(w.intraShare)} σ. Nota média da semana (no fechamento) × SPY da mesma semana: ${f(w.sameWeek)}; × semana seguinte: ${f(w.nextWeek)} (${w.rows.length} semanas).`); // prettier-ignore
  L.push("");
  L.push(
    "| Semana (seg.) | Pregões | Fech.→abertura (σ) | Pregão (σ) | Nota média no fechamento |",
  );
  L.push("|---|---|---|---|---|");
  for (const x of w.rows)
    L.push(`| ${x.w} | ${x.n} | ${f(x.ext)} | ${f(x.intra)} | ${f(x.sMean, 0)} |`);
  L.push("");
  const DN = ["", "seg", "ter", "qua", "qui", "sex"];
  L.push("| Dia | n | Fech.→abertura (σ) | Pregão (σ) | Tamanho fech.→abertura | Tamanho pregão |");
  L.push("|---|---|---|---|---|---|");
  for (const x of w.dow) L.push(`| ${DN[x.d]} | ${x.n} | ${f(x.ext)} | ${f(x.intra)} | ${f(x.absExt)} | ${f(x.absIntra)} |`); // prettier-ignore
  L.push("");
  L.push("## Leitura");
  L.push("");
  for (const s of meta.takeaways) L.push(`- ${s}`);
  L.push("");
  return L.join("\n");
}

async function main() {
  const j = JSON.parse(await readFile(new URL("data/pend-accuracy-journal.json", ROOT), "utf8"));
  const pts = decorate(unpackJournal(j));
  const cycles = buildCycles(pts);
  const ctx = trendContext(await readFile(new URL("data/hist/SPY.csv", ROOT), "utf8"));
  const a = analyze(cycles, ctx);
  if (process.argv.includes("--json")) {
    const { flips, ...rest } = a;
    console.log(JSON.stringify({ ...rest, flips: flips.length }, null, 1));
    return;
  }
  const takeaways = JSON.parse(
    await readFile(new URL("data/session-study-notes.json", ROOT), "utf8").catch(() => "[]"),
  );
  const csv = await readFile(new URL("data/hist/SPY.csv", ROOT), "utf8");
  const cl = csv
    .trim()
    .split("\n")
    .slice(1)
    .map((l) => Number(l.split(",")[4]))
    .slice(-251);
  const sig = `${(sd(cl.slice(1).map((v, i) => v / cl[i] - 1)) * 100).toFixed(2).replace(".", ",")}%`;
  await writeFile(new URL("data/session-study.json", ROOT), JSON.stringify({ at: new Date().toISOString(), ...a, flips: a.flips }, null, 1)); // prettier-ignore
  await writeFile(new URL("docs/ESTUDO-SESSOES.md", ROOT), reportMd(a, { at: new Date().toISOString().slice(0, 10), sigPct: sig, takeaways })); // prettier-ignore
  const notesUrl = new URL("data/lab-notes.json", ROOT);
  const prevNotes = JSON.parse(await readFile(notesUrl, "utf8").catch(() => "null"));
  const board = updateNotes(prevNotes, a, new Date().toISOString().slice(0, 10));
  await writeFile(notesUrl, JSON.stringify(board, null, 1));
  console.log(
    `ciclos ${a.n} (${a.from} a ${a.to}) → docs/ESTUDO-SESSOES.md + data/lab-notes.json (${board.notes.length} notas)`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) main();
