// Carteira › Raio X (15/12/2026, pedido do usuário: "watchlist de velas" com o gráfico de velas e a curva do IFR
// mapeada para ver o momento de entrar nos ativos que ele acompanha no dia). Puro: recebe as velas de um tempo
// ({ t, o, h, l, c, s, prov } de assets/candle-read.js) e devolve o mapa da curva do IFR 14 e o HTML do gráfico.
// IFR só nas velas FECHADAS (Wilder, mesma conta de chart-ta.js); a vela em formação entra como trecho tracejado
// provisório. Divergências e failure swings pelos módulos do IFR inteligente (parâmetros registrados em 10/12/2026).
// Descrição, não sinal: nenhum evento daqui foi aprovado como previsão (docs/ESTUDO-IFR-SILENCIOSO.md).
import { rsi } from "./chart-ta.js";
import { DIV_LABEL, divergences } from "./rsi-divergence.js";
import { failureSwings } from "./rsi-failure.js";

export const RX_TF = [
  { id: "m1", label: "1 min" },
  { id: "m5", label: "5 min" },
  { id: "m30", label: "30 min" },
  { id: "m60", label: "1 hora" },
  { id: "d1", label: "Diário" },
];
export const RX_N = 60; // velas no gráfico (padrão)
export const RX_NMIN = 15; // zoom máximo
/** Janela visível [s, e) com n velas e off velas escondidas à direita (arrastar para o passado). */
export function rxSpan(len, n = RX_N, off = 0) {
  const nn = Math.max(Math.min(RX_NMIN, len), Math.min(len, Math.round(n) || RX_N));
  const o = Math.max(0, Math.min(len - nn, Math.round(off) || 0));
  return { s: len - o - nn, e: len - o, n: nn, off: o };
}
export const RX_MAX = 20; // ativos na lista
const fin = (x) => Number.isFinite(x);

/** Zona do IFR (faixas fixas 30/50/70). */
export function rxZone(v) {
  if (!fin(v)) return { id: "na", text: "sem leitura", tone: "" };
  if (v >= 70) return { id: "ob", text: "sobrecompra (≥ 70)", tone: "dn" };
  if (v >= 50) return { id: "hi", text: "acima de 50 (compradores)", tone: "up" };
  if (v > 30) return { id: "lo", text: "abaixo de 50 (vendedores)", tone: "dn" };
  return { id: "os", text: "sobrevenda (≤ 30)", tone: "up" };
}

/**
 * Mapa da curva do IFR 14 de uma série de velas. Devolve { r (IFR por vela, null na provisória), prov (IFR da vela
 * em formação), v, slope, zone, inZone, band, events: [{ i, kind, text, tone }], divs, fs } ou null sem velas.
 */
export function rsiMap(cd, atr = null) {
  if (!cd?.c?.length) return null;
  const n = cd.c.length;
  const ci = [];
  for (let i = 0; i < n; i++) if (!cd.prov?.[i]) ci.push(i);
  const cc = ci.map((i) => cd.c[i]);
  const rc = rsi(cc, 14);
  const r = new Array(n).fill(null);
  ci.forEach((i, j) => (r[i] = rc[j]));
  let prov = null;
  const lastProv = cd.prov?.[n - 1] ? n - 1 : null;
  if (lastProv != null && cc.length > 14) prov = rsi([...cc, cd.c[n - 1]], 14).at(-1);
  const mk = rsiMarks(r, cd, atr, ci);
  if (mk.k < 0) return { r, prov, v: null, slope: 0, zone: rxZone(null), inZone: 0, band: null, events: [], divs: [], fs: [] }; // prettier-ignore
  const { k, band, events, divs, fs } = mk;
  const v = rc.at(-1);
  const v3 = rc.at(-4);
  const slope = fin(v3) ? v - v3 : 0;
  const zone = rxZone(v);
  let inZone = 0;
  for (let j = rc.length - 1; j >= k && rxZone(rc[j]).id === zone.id; j--) inZone++;
  return { r, prov, v, slope, zone, inZone, band, events, divs, fs };
}

/** Faixa de oscilação de Cardwell/Brown num trecho de IFR (30 velas): alta = entre 40 e 80, baixa = 20 a 60. */
function bandOf(seg) {
  const tail = seg.filter(fin);
  if (tail.length < 15) return null;
  const lo = Math.min(...tail);
  const hi = Math.max(...tail);
  if (lo >= 40) return { id: "bull", text: `faixa de alta: IFR entre ${Math.round(lo)} e ${Math.round(hi)} (recuos param em 40–50)`, tone: "up" }; // prettier-ignore
  if (hi <= 60) return { id: "bear", text: `faixa de baixa: IFR entre ${Math.round(lo)} e ${Math.round(hi)} (repiques param em 50–60)`, tone: "dn" }; // prettier-ignore
  return {
    id: "mix",
    text: `sem faixa definida: IFR entre ${Math.round(lo)} e ${Math.round(hi)}`,
    tone: "",
  };
}

/**
 * Marcas da curva do IFR (as do Raio X), para qualquer gráfico: r = IFR por barra (null = sem ponto), px = { t, h?, l?,
 * c } alinhado a r (sem h/l usa o fechamento), ci = barras usadas (padrão: as que têm IFR e não estão em skip, ex.
 * vela em formação ou noite estimada; buracos de sessão somem). roll = faixa de alta/baixa das 30 velas até cada
 * vela (gráfico longo), em vez das 30 últimas para a série inteira (Raio X).
 * Devolve { k, band, events, divs, fs } com índices de r. Mesmas regras do rsiMap (é ele que chama).
 */
export function rsiMarks(r, px, atr = null, ci = null, { skip = null, roll = false } = {}) {
  if (!ci) {
    ci = [];
    for (let i = 0; i < (r?.length ?? 0); i++) if (fin(r[i]) && !skip?.[i]) ci.push(i);
  }
  const rc = ci.map((i) => (fin(r[i]) ? r[i] : null));
  const cc = ci.map((i) => px.c[i]);
  const k = rc.findIndex(fin);
  if (k < 0) return { k, band: null, events: [], divs: [], fs: [] };
  // faixa de oscilação de Cardwell/Brown nas últimas 30 velas fechadas: alta = IFR entre 40 e 80, baixa = 20 a 60
  const band = bandOf(rc.slice(-30));
  // eventos da curva, na ordem do tempo (índices da série completa)
  const events = [];
  for (let j = k + 1; j < rc.length; j++) {
    const a = rc[j - 1];
    const b = rc[j];
    if (!fin(a) || !fin(b)) continue;
    const i = ci[j];
    if (a < 50 && b >= 50)
      events.push({ i, kind: "x50up", text: "cruzou 50 para cima", tone: "up" });
    if (a >= 50 && b < 50)
      events.push({ i, kind: "x50dn", text: "cruzou 50 para baixo", tone: "dn" });
    if (a <= 30 && b > 30)
      events.push({ i, kind: "os-out", text: "saiu da sobrevenda", tone: "up" });
    if (a > 30 && b <= 30)
      events.push({ i, kind: "os-in", text: "entrou em sobrevenda", tone: "dn" });
    if (a < 70 && b >= 70)
      events.push({ i, kind: "ob-in", text: "entrou em sobrecompra", tone: "up" });
    if (a >= 70 && b < 70)
      events.push({ i, kind: "ob-out", text: "saiu da sobrecompra", tone: "dn" });
    // recuo na faixa de alta: IFR desceu a 40–55 e virou para cima (vale e alta na vela seguinte)
    const p = rc[j - 2];
    const bj = roll ? bandOf(rc.slice(Math.max(0, j - 29), j + 1)) : band; // gráfico longo: a faixa daquele trecho
    if (bj?.id === "bull" && fin(p) && a < p && b > a && a >= 40 && a <= 55)
      events.push({ i, kind: "pullback", text: "recuo na faixa de alta virou para cima", tone: "up" }); // prettier-ignore
    if (bj?.id === "bear" && fin(p) && a > p && b < a && a >= 50 && a <= 65)
      events.push({ i, kind: "bounce", text: "repique na faixa de baixa virou para baixo", tone: "dn" }); // prettier-ignore
  }
  // divergências e failure swings só nas fechadas; índices voltam para a série completa
  const s = { t: ci.map((i) => px.t?.[i] ?? i), h: px.h ? ci.map((i) => px.h[i]) : cc, l: px.l ? ci.map((i) => px.l[i]) : cc, c: cc, r: rc }; // prettier-ignore
  let divs = [];
  let fs = [];
  try {
    divs = divergences(s, "rx", undefined, atr).map((d) => ({
      ...d,
      i1: ci[d.i1],
      i2: ci[d.i2],
      px1: d.type === "bear" || d.type === "hbear" ? s.h[d.i1] : s.l[d.i1],
      px2: d.type === "bear" || d.type === "hbear" ? s.h[d.i2] : s.l[d.i2],
      text: `divergência ${DIV_LABEL[d.type]} ${d.cls}`,
      tone: d.type === "bull" || d.type === "hbull" ? "up" : "dn",
    }));
    const f = failureSwings(s, "rx");
    fs = [f.bull, f.bear]
      .filter((x) => x && x.state !== "invalidado")
      .map((x) => {
        const off = k; // failureSwings corta os nulos do começo: o índice 0 dele é o 1º IFR válido
        const at = (q) => (q == null ? null : ci[q + off]);
        return { ...x, A: at(x.A), B: at(x.B), C: at(x.C), conf: at(x.conf), text: `failure swing ${x.kind === "bull" ? "comprador" : "vendedor"} ${x.state}`, tone: x.kind === "bull" ? "up" : "dn" }; // prettier-ignore
      });
  } catch {
    divs = [];
    fs = []; // série curta: sem divergência, nunca inventada
  }
  return { k, band, events, divs, fs };
}

const f1 = (x) => (fin(x) ? String(Math.round(x)) : "–");

/** Linhas do mapa (texto curto, mais relevante primeiro). hhmm(t) formata a hora da vela. */
export function rsiMapLines(m, cd, hhmm) {
  if (!m) return [];
  if (!fin(m.v)) return [{ text: "IFR 14 precisa de 15 velas fechadas neste tempo", tone: "" }];
  const dir = m.slope > 1 ? "subindo" : m.slope < -1 ? "caindo" : "estável";
  const out = [
    { text: `IFR ${f1(m.v)} ${dir} (${m.slope >= 0 ? "+" : ""}${f1(m.slope)} em 3 velas) · ${m.zone.text} há ${m.inZone} vela${m.inZone > 1 ? "s" : ""}${fin(m.prov) ? ` · agora ${f1(m.prov)} (vela aberta)` : ""}`, tone: m.zone.tone }, // prettier-ignore
  ];
  if (m.band) out.push({ text: m.band.text, tone: m.band.tone });
  for (const d of m.divs.slice(0, 2))
    out.push({ text: `${d.text} (${hhmm(cd.t[d.i1])} → ${hhmm(cd.t[d.i2])})`, tone: d.tone });
  for (const x of m.fs) out.push({ text: `${x.text}${x.conf != null ? ` às ${hhmm(cd.t[x.conf])}` : ""}`, tone: x.tone }); // prettier-ignore
  const last = (kinds) => [...m.events].reverse().find((e) => kinds.includes(e.kind));
  for (const e of [last(["x50up", "x50dn"]), last(["os-out", "os-in", "ob-in", "ob-out"]), last(["pullback", "bounce"])]) // prettier-ignore
    if (e) out.push({ text: `${e.text} às ${hhmm(cd.t[e.i])} (${cd.t.length - 1 - e.i === 1 ? "1 vela" : `${cd.t.length - 1 - e.i} velas`} atrás)`, tone: e.tone }); // prettier-ignore
  return out;
}

export const MARK = { x50up: "↑", x50dn: "↓", "os-out": "▲", "os-in": "▽", "ob-in": "△", "ob-out": "▼", pullback: "★", bounce: "✕" }; // prettier-ignore
const pct = (x) => `${Math.max(0, Math.min(100, x)).toFixed(2)}%`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); // prettier-ignore

/**
 * Gráfico do Raio X: velas (painel de cima) + curva do IFR 14 com zonas 30/50/70 (painel de baixo), as últimas
 * n velas. SVG esticado (preserveAspectRatio none, traço que não escala) e rótulos/marcas em HTML por %, para
 * ficar legível em qualquer largura. fmt(preço), hhmm(t).
 */
export function rxChartHtml(
  cd,
  m,
  { n = RX_N, off = 0, key = "", fmt = String, hhmm = String } = {},
) {
  if (!cd?.t?.length)
    return `<div class="rx-ch rx-empty"><p class="muted">carregando velas…</p></div>`;
  const sp = rxSpan(cd.t.length, n, off);
  const { s, e } = sp;
  const len = e - s;
  const W = len * 10;
  const H = Math.max(...cd.h.slice(s, e));
  const L = Math.min(...cd.l.slice(s, e));
  const span = H - L || 1;
  const yP = (v) => 4 + (92 * (H - v)) / span; // 0–100 do painel de preço
  const yR = (v) => 100 - v; // IFR 0–100
  const xc = (i) => (i - s) * 10 + 5;
  const xp = (i) => ((i - s + 0.5) / len) * 100;
  let g = "";
  for (let i = s; i < e; i++) {
    const cls = cd.c[i] > cd.o[i] ? "u" : cd.c[i] < cd.o[i] ? "d" : "f";
    const top = yP(Math.max(cd.o[i], cd.c[i]));
    const bh = Math.max(0.6, yP(Math.min(cd.o[i], cd.c[i])) - top);
    g += `<g class="${cls}${cd.prov?.[i] ? " p" : ""}${cd.s?.[i] && cd.s[i] !== "reg" ? " x" : ""}"><line x1="${xc(i)}" x2="${xc(i)}" y1="${yP(cd.h[i]).toFixed(2)}" y2="${yP(cd.l[i]).toFixed(2)}"/><rect x="${xc(i) - 3}" y="${top.toFixed(2)}" width="6" height="${bh.toFixed(2)}"/></g>`; // prettier-ignore
  }
  const inWin = (i) => i != null && i >= s && i < e;
  const dP = (m?.divs ?? []).filter((d) => inWin(d.i1) && inWin(d.i2)).map((d) => `<line class="rx-div ${d.tone}" x1="${xc(d.i1)}" x2="${xc(d.i2)}" y1="${yP(d.px1).toFixed(2)}" y2="${yP(d.px2).toFixed(2)}"/>`).join(""); // prettier-ignore
  const last = cd.c[e - 1];
  const pLab = `<span class="rx-lab" style="top:${pct(yP(H))}">${esc(fmt(H))}</span><span class="rx-lab" style="top:${pct(yP(L))}">${esc(fmt(L))}</span><span class="rx-lab rx-last" style="top:${pct(yP(last))}">${esc(fmt(last))}</span>`; // prettier-ignore
  // curva do IFR: fechadas em linha cheia, vela aberta tracejada
  const pts = [];
  for (let i = s; i < e; i++) if (fin(m?.r?.[i])) pts.push(`${xc(i)},${yR(m.r[i]).toFixed(2)}`); // prettier-ignore
  const lastC = [...(m?.r ?? [])]
    .map((x, i) => (fin(x) ? i : -1))
    .filter((i) => i >= 0)
    .at(-1);
  const provSeg = sp.off === 0 && fin(m?.prov) && lastC != null && inWin(lastC) ? `<polyline class="rx-rsi p" points="${xc(lastC)},${yR(m.r[lastC]).toFixed(2)} ${xc(cd.t.length - 1)},${yR(m.prov).toFixed(2)}"/>` : ""; // prettier-ignore
  const dR = (m?.divs ?? []).filter((d) => inWin(d.i1) && inWin(d.i2)).map((d) => `<line class="rx-div ${d.tone}" x1="${xc(d.i1)}" x2="${xc(d.i2)}" y1="${yR(m.r[d.i1]).toFixed(2)}" y2="${yR(m.r[d.i2]).toFixed(2)}"/>`).join(""); // prettier-ignore
  const zones = `<rect class="rx-zob" x="0" y="0" width="${W}" height="30"/><rect class="rx-zos" x="0" y="70" width="${W}" height="30"/><line class="rx-g" x1="0" x2="${W}" y1="30" y2="30"/><line class="rx-g m" x1="0" x2="${W}" y1="50" y2="50"/><line class="rx-g" x1="0" x2="${W}" y1="70" y2="70"/>`; // prettier-ignore
  const marks = (m?.events ?? []).filter((e) => inWin(e.i)).map((e) => `<span class="rx-mk ${e.tone}" style="left:${pct(xp(e.i))};top:${pct(yR(m.r[e.i]))}" title="${esc(`${e.text} · ${hhmm(cd.t[e.i])}`)}">${MARK[e.kind]}</span>`); // prettier-ignore
  for (const x of m?.fs ?? [])
    if (inWin(x.conf ?? x.C)) { const i = x.conf ?? x.C; marks.push(`<span class="rx-mk fs ${x.tone}" style="left:${pct(xp(i))};top:${pct(yR(m.r[i]))}" title="${esc(x.text)}">FS</span>`); } // prettier-ignore
  const rNow = sp.off ? m?.r?.[e - 1] : fin(m?.prov) ? m.prov : m?.v;
  const fixed = [70, 50, 30].filter((z) => !fin(rNow) || Math.abs(rNow - z) >= 7); // valor atual tapa o fixo perto dele
  const rLab = `${fixed.map((z) => `<span class="rx-lab" style="top:${100 - z}%">${z}</span>`).join("")}${fin(rNow) ? `<span class="rx-lab rx-last" style="top:${pct(yR(rNow))}">${Math.round(rNow)}</span>` : ""}`; // prettier-ignore
  const mid = s + Math.floor(len / 2);
  const xLab = `<span>${esc(hhmm(cd.t[s]))}</span><span>${esc(hhmm(cd.t[mid]))}</span><span>${esc(hhmm(cd.t[e - 1]))}</span>`; // prettier-ignore
  const tools = `<div class="rx-tools" data-no-swipe><button type="button" data-rxz="out" aria-label="Afastar (mais velas)" title="Afastar">−</button><button type="button" data-rxz="in" aria-label="Aproximar (menos velas)" title="Aproximar">+</button><button type="button" data-rxz="reset" aria-label="Voltar ao padrão" title="Voltar ao padrão (últimas ${RX_N})"${sp.n === Math.min(RX_N, cd.t.length) && !sp.off ? " disabled" : ""}>↺</button><span class="rx-cnt">${len} de ${cd.t.length}${sp.off ? ` · ${sp.off} atrás` : ""}</span></div>`; // prettier-ignore
  return `<div class="rx-ch" data-rxk="${esc(key)}" data-no-swipe>${tools}<div class="rx-p"><svg viewBox="0 0 ${W} 100" preserveAspectRatio="none" aria-hidden="true">${g}${dP}</svg>${pLab}</div><div class="rx-r"><svg viewBox="0 0 ${W} 100" preserveAspectRatio="none" aria-hidden="true">${zones}${dR}<polyline class="rx-rsi" points="${pts.join(" ")}"/>${provSeg}</svg>${rLab}${marks.join("")}<span class="rx-tag">IFR 14</span></div><div class="rx-x">${xLab}</div></div>`; // prettier-ignore
}

// ---------- Painel de decisão do Raio X (16/12/2026, pedido do usuário: "muito texto, pouco visual") ----------
// Só reorganiza o que o motor já mede (score, alinhamento, 4 tempos, IFR, níveis): nenhum sinal novo, nenhum peso novo.

/** Veredito em uma palavra pelo score direcional e pelo alinhamento (as mesmas faixas ±20/±60 da aba Velas). */
export function rxVerdict(score, alignLevel) {
  if (!Number.isFinite(score)) return { key: "na", word: "Sem leitura", tone: "flat" };
  if (alignLevel === "conflict") return { key: "wait", word: "Aguardar", sub: "tempos em conflito", tone: "warn" }; // prettier-ignore
  if (score >= 60)
    return { key: "buy2", word: "Compradores", sub: "no controle, forte", tone: "up" };
  if (score >= 20)
    return { key: "buy", word: "Compradores", sub: "levemente à frente", tone: "up" };
  if (score <= -60)
    return { key: "sell2", word: "Vendedores", sub: "no controle, forte", tone: "dn" };
  if (score <= -20)
    return { key: "sell", word: "Vendedores", sub: "levemente à frente", tone: "dn" };
  return { key: "wait", word: "Aguardar", sub: "sem direção clara", tone: "warn" };
}

/** Posição (0–100 %) de cada nível numa régua de preço; null fora/ausente. */
export function rxLadder(levels) {
  const xs = levels.map((l) => l.v).filter(fin);
  if (xs.length < 2) return [];
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.002 || 1;
  return levels
    .filter((l) => fin(l.v))
    .map((l) => ({ ...l, x: ((l.v - (lo - pad)) / (hi - lo + 2 * pad)) * 100 }))
    .sort((a, b) => a.x - b.x);
}
