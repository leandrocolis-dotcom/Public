// Motor de risco de reversão profunda (puro, sem rede). Pedido do usuário em 30/11/2026, a partir do "Reversal
// Risk Engine" sugerido: separar "perdeu força" de "está virando" na tendência do dia de um ativo.
// Insumo: barras de 5 min com pré/pós da central (api/intraday?prepost=1: { t (s), o, h, l, c, v, s }).
// O que NÃO temos e como foi trocado (docs/MOTOR-REVERSAO.md):
//   • fita de negócios/CVD: o Yahoo não diz quem agrediu. Pressão estimada = Σ CLV × volume, CLV = posição do
//     fechamento na barra (−1 na mínima, +1 na máxima). Só no pregão regular (pré/pós vêm sem volume).
//   • livro de ofertas: absorção = "esforço sem resultado" (volume alto com corpo pequeno ou sem avanço).
// Pesos REGISTRADOS antes do estudo (scripts/reversal-risk-study.mjs); não ajustar pelo resultado.
import { OPEN, PRE, nyClock } from "./sessions.js";
import { tradingDay } from "./ls-clock.js";

const fin = (x) => typeof x === "number" && Number.isFinite(x);

export const RR = Object.freeze({
  n: 12, // janela da tendência: 12 barras de 5 min = 1 hora
  erTrend: 0.3, // eficiência direcional mínima para existir tendência a reverter
  weights: Object.freeze({
    sweep: 20,
    vwap: 20,
    flow: 15,
    absorb: 15,
    struct: 10,
    erDrop: 10,
    noProg: 10,
  }),
  levels: Object.freeze({ medio: 30, alto: 55, confirmado: 75 }),
});

export const RR_LABEL = Object.freeze({
  sweep: "Varrida de liquidez",
  vwap: "Perdeu a VWAP",
  flow: "Pressão divergente",
  absorb: "Absorção",
  struct: "Quebra de estrutura",
  erDrop: "Eficiência caindo",
  noProg: "Volatilidade sem avanço",
});

/** Índices das barras do dia de trading de `ms` (pré + regular + pós) até `ms`. */
function todayIdx(bars, ms) {
  const day = tradingDay(ms);
  const out = [];
  for (let i = 0; i < (bars?.t?.length ?? 0); i++) {
    const t = bars.t[i] * 1000;
    if (t > ms) break;
    if (!fin(bars.c?.[i]) || !fin(bars.h?.[i]) || !fin(bars.l?.[i])) continue;
    if (tradingDay(t) === day && nyClock(t).min >= PRE) out.push(i);
  }
  return out;
}

/** Eficiência direcional (Kaufman): |deslocamento| ÷ caminho percorrido, de 0 a 1. */
export function efficiency(closes) {
  if (closes.length < 2) return null;
  let path = 0;
  for (let i = 1; i < closes.length; i++) path += Math.abs(closes[i] - closes[i - 1]);
  return path > 0 ? Math.abs(closes.at(-1) - closes[0]) / path : 0;
}

const clv = (h, l, c) => (h > l ? (c - l - (h - c)) / (h - l) : 0);
const median = (xs) => {
  const s = xs.filter(fin).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

/**
 * Leitura do risco de reversão da tendência do dia em `ms`.
 * Devolve null sem barras suficientes; senão { dir, er, persistence, score, level, parts, volume, at }.
 *  dir: +1 alta, −1 baixa, 0 sem tendência (score null: não há o que reverter).
 *  persistence: −100 a +100 (eficiência × direção × concordância com a VWAP).
 *  parts: [{ id, label, w, s (0 a 1), why }] só dos componentes medidos (sem volume, os de volume saem e os pesos
 *  se redistribuem). level: baixo | medio | alto | confirmado (alto + perdeu a VWAP + quebra de estrutura).
 */
export function reversalRisk(bars, ms, p = RR) {
  const idx = todayIdx(bars, ms);
  const n = p.n;
  if (idx.length < n + 1) return null;
  const w = idx.slice(-(n + 1));
  const o = w.map((i) => bars.o?.[i] ?? bars.c[i]);
  const h = w.map((i) => bars.h[i]);
  const l = w.map((i) => bars.l[i]);
  const c = w.map((i) => bars.c[i]);
  const s = w.map((i) => bars.s?.[i] ?? "reg");
  const v = w.map((i, k) => (s[k] === "reg" && fin(bars.v?.[i]) && bars.v[i] > 0 ? bars.v[i] : 0));
  const at = bars.t[w.at(-1)] * 1000;

  // VWAP do pregão regular (antes da abertura: média por tempo das barras do dia, como o resto do app)
  const reg = idx.filter(
    (i) => (bars.s?.[i] ?? "reg") === "reg" && nyClock(bars.t[i] * 1000).min >= OPEN,
  );
  let pv = 0;
  let vol = 0;
  for (const i of reg) {
    const vv = fin(bars.v?.[i]) && bars.v[i] > 0 ? bars.v[i] : 0;
    pv += ((bars.h[i] + bars.l[i] + bars.c[i]) / 3) * vv;
    vol += vv;
  }
  const base = reg.length ? reg : idx;
  const vwap = vol > 0 ? pv / vol : base.reduce((a, i) => a + bars.c[i], 0) / base.length;

  const net = c.at(-1) - c[0];
  const er = efficiency(c);
  // tendência = direção da hora até 3 barras atrás (a virada recente não pode apagar a tendência que ela vira)
  const core = c.slice(0, n - 2);
  const erCore = efficiency(core);
  const dir = erCore >= p.erTrend ? Math.sign(core.at(-1) - core[0]) : 0;
  const side = Math.sign(c.at(-1) - vwap);
  const persistence = Math.round(Math.max(-100, Math.min(100, 100 * er * Math.sign(net) * (side === Math.sign(net) ? 1 : 0.5)))); // prettier-ignore
  if (!dir)
    return {
      dir: 0,
      er,
      persistence,
      score: null,
      level: "sem",
      parts: [],
      volume: vol > 0,
      at,
      vwap,
    };

  const ranges = h.map((x, k) => x - l[k]);
  const avgR = ranges.reduce((a, x) => a + x, 0) / ranges.length || 1e-9;
  const ext = (k) => (dir > 0 ? h[k] : -l[k]); // extremo a favor da tendência
  const px = (k) => dir * c[k];
  const parts = [];
  const add = (id, sv, why) => parts.push({ id, label: RR_LABEL[id], w: p.weights[id], s: Math.max(0, Math.min(1, sv)), why }); // prettier-ignore

  // 1) varrida de liquidez: nas 3 últimas barras, passou do extremo da hora e fechou de volta para dentro
  let sweep = 0;
  for (let k = n - 2; k <= n; k++) {
    const prior = Math.max(...Array.from({ length: k }, (_, j) => ext(j)));
    if (ext(k) > prior && dir * c[k] < prior) {
      const back = (prior - dir * c[k]) / Math.max(ranges[k], 1e-9);
      sweep = Math.max(sweep, 0.5 + 0.5 * Math.min(1, back));
    }
  }
  add(
    "sweep",
    sweep,
    sweep ? "rompeu a máxima/mínima da hora e voltou para dentro" : "sem rompimento falho",
  );

  // 2) perdeu a VWAP: 2 fechamentos do lado errado depois de a hora ter andado do lado certo
  const wrong = (k) => dir * (c[k] - vwap) < 0;
  const wasRight = c.slice(0, n - 1).some((x) => dir * (x - vwap) > 0);
  const vw = wasRight && wrong(n) ? (wrong(n - 1) ? 1 : 0.5) : 0;
  add("vwap", vw, vw === 1 ? "2 fechamentos do outro lado da VWAP" : vw ? "fechou do outro lado da VWAP" : "segue do lado da tendência"); // prettier-ignore

  // 3) pressão divergente (CVD estimado): preço no extremo da hora com a pressão das últimas 6 barras contra
  const hasVol = v.slice(-6).filter((x) => x > 0).length >= 4;
  if (hasVol) {
    const press = (a, b) => {
      let x = 0;
      for (let k = a; k < b; k++) x += clv(h[k], l[k], c[k]) * v[k];
      return x;
    };
    const late = press(n - 5, n + 1);
    const early = press(0, n - 5);
    const tot = v.reduce((a, x) => a + x, 0) || 1;
    const nearExt =
      Math.max(...c.slice(-3).map((x) => dir * x)) >=
      Math.max(...c.map((x) => dir * x)) - 0.25 * avgR;
    const fade = dir * late < 0 ? Math.min(1, (-dir * late) / (0.15 * tot)) : dir * early > 0 && dir * late < 0.3 * dir * early ? 0.4 : 0; // prettier-ignore
    const f = nearExt ? fade : fade * 0.5;
    add(
      "flow",
      f,
      f
        ? "preço perto do extremo, pressão estimada (fechamento × volume) virando contra"
        : "pressão a favor",
    );

    // 4) absorção: volume ≥ 2× a mediana com corpo pequeno ou sem avanço a favor
    const med = median(v.filter((x) => x > 0)) ?? 0;
    let ab = 0;
    for (let k = n - 2; k <= n; k++) {
      if (!(med > 0 && v[k] >= 2 * med)) continue;
      const body = Math.abs(c[k] - o[k]) / Math.max(ranges[k], 1e-9);
      const prog = dir * (c[k] - c[k - 1]);
      if (body <= 0.3 || prog <= 0.2 * avgR) ab = Math.max(ab, Math.min(1, v[k] / (3 * med)));
    }
    add("absorb", ab, ab ? "volume alto sem o preço andar a favor" : "sem esforço sem resultado");
  }

  // 5) quebra de estrutura: fechou além do último fundo (alta) / topo (baixa) formado na hora
  let pivot = null;
  for (let k = n - 2; k >= 1; k--) {
    const y = dir > 0 ? l[k] : -h[k];
    const y0 = dir > 0 ? l[k - 1] : -h[k - 1];
    const y1 = dir > 0 ? l[k + 1] : -h[k + 1];
    if (y <= y0 && y <= y1) {
      pivot = y;
      break;
    }
  }
  const st = fin(pivot) && px(n) < pivot ? 1 : 0;
  add(
    "struct",
    st,
    st ? `fechou além do último ${dir > 0 ? "fundo" : "topo"} da hora` : "estrutura mantida",
  );

  // 6) eficiência caindo: últimas 6 barras com menos da metade da eficiência das 6 anteriores (que tinham tendência)
  const erA = efficiency(c.slice(0, 7));
  const erB = efficiency(c.slice(6));
  const drop =
    erA >= 0.4 && Math.sign(c[6] - c[0]) === dir ? Math.max(0, 1 - erB / (0.5 * erA)) : 0;
  add("erDrop", drop, drop ? `eficiência de ${Math.round(erA * 100)}% para ${Math.round(erB * 100)}%` : "eficiência mantida"); // prettier-ignore

  // 7) volatilidade sem avanço: amplitude das 3 últimas ≥ 1,5× a média da hora e quase nada a favor
  const r3 = (ranges[n] + ranges[n - 1] + ranges[n - 2]) / 3;
  const prog3 = dir * (c[n] - c[n - 3]);
  const np = r3 >= 1.5 * avgR && prog3 <= 0.25 * 3 * r3 ? Math.min(1, r3 / (2 * avgR)) : 0;
  add("noProg", np, np ? "barras maiores sem andar a favor" : "amplitude normal");

  const wsum = parts.reduce((a, x) => a + x.w, 0);
  const score = Math.round((100 * parts.reduce((a, x) => a + x.w * x.s, 0)) / wsum);
  const L = p.levels;
  const on = (id) => (parts.find((x) => x.id === id)?.s ?? 0) >= 1;
  const level = score >= L.confirmado && on("vwap") && on("struct") ? "confirmado" : score >= L.alto ? "alto" : score >= L.medio ? "medio" : "baixo"; // prettier-ignore
  return { dir, er, persistence, score, level, parts, volume: hasVol, at, vwap };
}

const LEVEL_TXT = {
  baixo: "baixo",
  medio: "médio",
  alto: "alto",
  confirmado: "virada confirmada",
  sem: "sem tendência",
};

/** Linha curta para a tela: "SOXX · tendência de alta · risco de reversão alto (62) · perdeu a vwap, …". */
export function reversalLine(sym, r) {
  if (!r) return null;
  if (!r.dir) return { tone: "flat", text: `${sym}: sem tendência clara na última hora (eficiência ${Math.round(r.er * 100)}%)` }; // prettier-ignore
  const on = r.parts
    .filter((x) => x.s >= 0.5)
    .map((x) => x.label[0].toLowerCase() + x.label.slice(1));
  const tone =
    r.level === "confirmado" || r.level === "alto" ? "warn" : r.level === "medio" ? "mid" : "flat";
  return { tone, level: r.level, score: r.score, text: `${sym} · tendência de ${r.dir > 0 ? "alta" : "baixa"} · risco de reversão ${LEVEL_TXT[r.level]} (${r.score})${on.length ? ` · ${on.join(", ")}` : ""}${r.volume ? "" : " · sem volume (pré/pós)"}` }; // prettier-ignore
}
