// Início: pêndulo ao vivo (hora do dado, janelas em horas, variação, velocidade do humor, fim de semana). Extraído de home-view.js.
// Início: o cockpit do dia. Em uma tela: a sessão de NY, o pulso do mercado, a carteira, o fluxo, a agenda e as
// manchetes. Só lê o estado; não busca nada novo.
// Partes de cálculo puras e testadas: sessionLine, pulseTiles, agendaNext, portfolioBrief, pendulumReading,
// sparkPath, donutArcs, regimeWord. Direção visual: docs/design/measured-equilibrium-philosophy.md.
import { esc, num } from "./format.js";
import { hooks } from "./state.js";
import { barsKey, useBars } from "./bars-hub.js";
import {
  MOVE_HOURS,
  REGIME_SYMS,
  regimeMoves,
  regimeOver,
  moodSpeed,
  pushTrail,
} from "./regime-history.js";
import { WK_SYMS, weekendGap, weekendPulse } from "./weekend-pulse.js";
import { pendulumReading } from "./home-view.js";

export const HMS = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit" }); // prettier-ignore

/** Hora (s) do dado mais novo entre os ativos do regime (pregão ou pré/pós). */
export function regimeDataTime(quotes) {
  let t = 0;
  for (const s of REGIME_SYMS) {
    const q = quotes?.[s];
    t = Math.max(t, q?.regT ?? 0, q?.t ?? 0, q?.xt ?? 0);
  }
  return t || null;
}

/**
 * Quanto a nota andou na última hora: nota agora × 60 min atrás pela MESMA conta (barras de 5 min + preço ao
 * vivo), a dos avisos de mudança de regime. Pede as barras à central (revalida a cada barra) e redesenha quando
 * chegam. null sem barras.
 */
export let hourMemo = { bars: null, quotes: null, hours: null, val: null };
/** Pêndulo das últimas 1h/3h/5h (regimeOver). Pede as barras de 5 min à central; null até elas chegarem. */
export function hourRegime(flow, quotes, hours, nowMs = Date.now()) {
  if (!flow?.close) return null;
  const e = useBars(barsKey({ symbols: REGIME_SYMS, win: "short" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
  const bars = e?.data?.series;
  if (!bars) return null;
  if (hourMemo.bars !== bars || hourMemo.quotes !== quotes || hourMemo.hours !== hours) {
    let val = null;
    try {
      val = regimeOver({ daily: { dates: flow.dates, close: flow.close }, series: bars, quotes, nowSec: nowMs / 1000, hours }); // prettier-ignore
    } catch {
      val = null;
    }
    hourMemo = { bars, quotes, hours, val };
  }
  return hourMemo.val;
}

export const moveMemo = new Map(); // passos ("1,3,5", "0.083…,0.25,…") → { bars, quotes, val }: 1D, janelas curtas e pílula
/** Variação da nota do dia nos passos `hours` (padrão 1h, 3h e 5h; pontos) pela conta dos avisos. null sem barras. */
export function regimeMovesNow(flow, quotes, nowMs = Date.now(), hours = MOVE_HOURS) {
  if (!flow?.close) return null;
  const e = useBars(barsKey({ symbols: REGIME_SYMS, win: "short" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
  const bars = e?.data?.series;
  if (!bars) return null;
  const key = hours.join(",");
  const m = moveMemo.get(key);
  if (m && m.bars === bars && m.quotes === quotes) return m.val;
  let val = null;
  try {
    val = regimeMoves({ daily: { dates: flow.dates, close: flow.close }, series: bars, quotes, nowSec: nowMs / 1000, hours }); // prettier-ignore
  } catch {
    val = null;
  }
  moveMemo.set(key, { bars, quotes, val });
  return val;
}
/** Quanto a nota andou na última hora (pontos), a conta dos avisos de mudança de regime. */
export function regimeMove(flow, quotes, nowMs = Date.now()) {
  return regimeMovesNow(flow, quotes, nowMs)?.[1] ?? null;
}

/** Rótulo de um passo em horas: 0,25 → "15 min", 3 → "3h". */
export const stepLabel = (h) => (h < 1 ? `${Math.round(h * 60)} min` : `${h}h`);

/** Faixa "Variação da nota: 1h ▲ 4 · 3h ▼ 2 · 5h ▲ 10" (puro); `steps` em horas (janelas curtas: 15 min…). */
export function movesHtml(m, steps = MOVE_HOURS) {
  if (!m || steps.every((h) => m[h] == null)) return "";
  const chip = (h) => {
    const v = m[h] == null ? null : Math.round(m[h]);
    const cls = v > 0 ? "up" : v < 0 ? "dn" : "";
    const txt = v == null ? "—" : `${v > 0 ? "▲" : v < 0 ? "▼" : "="} ${Math.abs(v)}`;
    return `<span class="hm-pmv ${cls}"><small>${stepLabel(h)}</small> ${txt}</span>`;
  };
  const ago = steps
    .map(stepLabel)
    .join(", ")
    .replace(/, ([^,]+)$/, " e $1");
  return `<span class="hm-pmoves" title="Quanto a nota do dia (o humor) andou (pontos, −100 a +100) desde ${ago} atrás: a mesma conta dos avisos de mudança de regime e da velocidade do humor, em qualquer janela. ▲ rumo ao risco, ▼ rumo à defesa."><small>Variação da nota</small> ${steps.map(chip).join("")}</span>`;
}

/** Faixa "Velocidade do humor ▲ 0.8 pts/min · acelerando · 4 de 5 trechos" (puro). */
export const SPEED_TXT = { parado: "parado", acelerando: "acelerando", freando: "freando", constante: "ritmo constante" }; // prettier-ignore
export function speedHtml(sp) {
  if (!sp) return "";
  const cls = sp.side > 0 ? "up" : sp.side < 0 ? "dn" : "";
  const arrow = sp.pace > 0.05 ? "▲" : sp.pace < -0.05 ? "▼" : "=";
  const st = sp.state === "virando" ? `virando${sp.side > 0 ? " para a defesa" : " para o risco"}` : SPEED_TXT[sp.state]; // prettier-ignore
  const firm = sp.agree == null ? "" : ` · ${sp.agree} de ${sp.n} trechos`;
  const r = (x) => (x == null ? "—" : `${x > 0 ? "+" : ""}${num(x, 1)}`);
  const segs = (sp.seg ?? []).map((x) => `${x.from}–${x.to} min ${r(x.rate)}`).join(" · ");
  const last = sp.coarse ? "últimos 5 min" : "último minuto";
  const before = sp.coarse ? "de 5 a 15 min" : "de 1 a 5 min";
  const tip = `Velocidade do humor: quanto a nota do dia (a mesma dos chips de variação, dos avisos de mudança de regime e do radar de virada) anda por MINUTO. Ritmo = variação em 5 min (${r(sp.pace)} pts/min); ${last} ${r(sp.fast)} pts/min × ${before} ${r(sp.slow)} pts/min. Acelerando/freando = diferença de 0,3 pt/min ou mais a favor/contra o ritmo; virando = o trecho recente já anda 0,3 pt/min ou mais contra o ritmo; parado = ritmo abaixo de 0,3 pt/min. Trechos (pts/min): ${segs}.${sp.coarse ? " Medindo: o ponto de 1 min aparece depois de 1 a 3 min com o app aberto (a trilha grava a nota a cada atualização de preço); até lá, só barras de 5 min." : ""} Leitura em modo sombra.`; // prettier-ignore
  return `<span class="hm-pspeed ${cls} st-${sp.state}${sp.conf ? ` cf-${sp.conf}` : ""}" title="${esc(tip)}"><small>Velocidade do humor</small> <b>${arrow} ${num(Math.abs(sp.pace), 1)} pts/min</b> · ${st}${firm}${sp.coarse ? " · medindo" : ""}</span>`; // prettier-ignore
}

// Trilha da nota do dia para a velocidade em minutos: um ponto a cada atualização (no máximo a cada 10 s), últimos
// 20 min; fica no aparelho (pendulo.moodTrail) para sobreviver a um recarregar. Não é edição: não vai para a nuvem.
export const TRAIL_KEY = "pendulo.moodTrail";
export let moodTrail = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(TRAIL_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
})();
export let speedMemo = { bars: null, quotes: null, at: 0, val: null };
/** Velocidade do humor agora (moodSpeed, em minutos), pelas barras de 5 min e pela trilha. null sem barras. */
export function speedNow(flow, quotes, nowMs = Date.now()) {
  if (!flow?.close) return null;
  const e = useBars(barsKey({ symbols: REGIME_SYMS, win: "short" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
  const bars = e?.data?.series;
  if (!bars) return null;
  if (speedMemo.bars !== bars || speedMemo.quotes !== quotes || nowMs - speedMemo.at >= 10_000) {
    let val = null;
    const nowSec = nowMs / 1000;
    try {
      val = moodSpeed({ daily: { dates: flow.dates, close: flow.close }, series: bars, quotes, nowSec, trail: moodTrail }); // prettier-ignore
    } catch {
      val = null;
    }
    if (Number.isFinite(val?.now)) {
      moodTrail = pushTrail(moodTrail, nowSec, val.now);
      try {
        localStorage.setItem(TRAIL_KEY, JSON.stringify(moodTrail));
      } catch {
        /* armazenamento cheio ou bloqueado: a trilha segue só na memória */
      }
    }
    speedMemo = { bars, quotes, at: nowMs, val };
  }
  return speedMemo.val;
}

/**
 * Fim de semana: no vão entre o fechamento de sexta e a volta do câmbio/futuros (domingo à noite), a agulha
 * passa a ser a prévia pelo cripto (assets/weekend-pulse.js); a nota de sexta fica como agulha fantasma.
 * Fora do vão devolve a leitura como veio. Pede as barras de 30 min do cripto à central e redesenha quando chegam.
 */
export let wkMemo = { bars: null, quotes: null, flow: null, val: null };
export function weekendLayer(read, flow, quotes, nowMs = Date.now()) {
  if (!read || !flow?.close || !weekendGap(quotes, nowMs / 1000)) return read;
  const e = useBars(barsKey({ symbols: WK_SYMS, win: "long" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
  const bars = e?.data?.series;
  if (!bars) return { ...read, session: `${read.session} · fim de semana, lendo o cripto…` };
  if (wkMemo.bars !== bars || wkMemo.quotes !== quotes || wkMemo.flow !== flow) {
    let val = null;
    try {
      val = weekendPulse({ quotes, series: bars, close: flow.close, nowSec: nowMs / 1000 });
    } catch {
      val = null;
    }
    wkMemo = { bars, quotes, flow, val };
  }
  const wk = wkMemo.val;
  if (!wk) return read;
  const b = pendulumReading({ n: 1, on: wk.score > 0 ? 1 : 0, strength: { score: wk.score, raw: wk.score }, verdict: "" }); // prettier-ignore
  return {
    ...read,
    score: b.score,
    angle: b.angle,
    zone: b.zone,
    label: b.label,
    depth: b.depth,
    breadth: "",
    outliers: [],
    ghost: read.angle,
    fri: read.score,
    weekend: wk,
    feed: "fim de semana: Bitcoin e Ether (24/7); bolsas e futuros fechados",
    warn: wk.crash
      ? "Queda forte do cripto no fim de semana: no estudo de 2017–2026, a segunda abriu em média −1,0% e fechou em queda 71% das vezes"
      : read.warn,
    at: wk.at,
    move: null,
    moves: null,
    session:
      "Fim de semana · prévia da abertura de segunda pelo cripto (bolsa, futuros e câmbio fechados)",
  };
}

/** Quando foi a medição, discreto: "medido sáb 21/11 14:32". */
export const AT_FMT = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); // prettier-ignore
export function measuredAt(sec) {
  if (!(sec > 0)) return "";
  const p = Object.fromEntries(AT_FMT.formatToParts(new Date(sec * 1000)).map((x) => [x.type, x.value])); // prettier-ignore
  return `${p.weekday.replace(".", "")} ${p.day}/${p.month} ${p.hour}:${p.minute}`;
}

/**
 * VIX para a escala da Início (assets/vix-scale.js) na janela do pêndulo `hk`: valor agora (horas estendidas da
 * Cboe quando mais novo que o pregão), referência da janela (1h/3h/5h: barras de 5 min; 1D: fechamento anterior;
 * 5D/1M/3M: fechamentos) e ontem/1 sem/1 mês. null sem cotação.
 */
export function vixWindow(flow, quotes, hk, nowMs = Date.now(), dashH = {}, hours = {}) {
  const q = quotes?.["^VIX"];
  const ext = Number.isFinite(q?.gp) && (q.gt ?? 0) > (q.t ?? 0);
  const v = ext ? q.gp : (q?.p ?? flow?.close?.["^VIX"]?.at(-1));
  if (!Number.isFinite(v)) return null;
  const cl = flow?.close?.["^VIX"] ?? [];
  const back = (n) => (cl.length > n ? cl[cl.length - 1 - n] : null);
  const pc = Number.isFinite(q?.pc) ? q.pc : back(0);
  let ref = null;
  if (hours[hk]) {
    const e = useBars(barsKey({ symbols: REGIME_SYMS, win: "short" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
    const s = e?.data?.series?.["^VIX"];
    const t0 = nowMs / 1000 - hours[hk] * 3600;
    if (s?.t?.length) {
      let i = -1;
      for (let k = 0; k < s.t.length && s.t[k] <= t0; k++) i = k;
      ref = i >= 0 ? s.c[i] : null;
    }
  } else if (hk === "1d") ref = pc;
  else if (dashH[hk]) ref = back(dashH[hk]);
  return {
    v,
    ref,
    src: ext ? "Cboe · horas estendidas" : "Cboe",
    fixed: { ontem: pc, sem: back(5), mes: back(21) },
  };
}
