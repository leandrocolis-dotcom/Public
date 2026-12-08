// Motor de sinais, análise intradiária (hoje no pregão): fases do dia, placar e plano. Funções puras.
import * as T from "./ta.js";
import { sessionInfo } from "./sessions.js";
import { num, pct, pctU } from "./format.js";
import { buildPlan, summarize, verdictOf, vote } from "./ta-signals-base.js";

const { clamp, isNum } = T;

// ───────────────────────── análise intradiária (hoje no pregão) ─────────────────────────

const NY_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
}); // prettier-ignore
const BRT_FMT = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
}); // prettier-ignore

/** { date: "AAAA-MM-DD", min: minutos desde 00:00 em Nova York } de um horário Unix (segundos). */
export function nyParts(sec) {
  const p = Object.fromEntries(
    NY_FMT.formatToParts(new Date(sec * 1000)).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
export const brtClock = (sec) => BRT_FMT.format(new Date(sec * 1000));

const OPEN = 9 * 60 + 30;
const CLOSE = 16 * 60;

/** Fases do pregão (horário de Nova York) com a orientação para quem opera. `min` em minutos NY. */
const PHASES = [
  { id: "pre", from: 0, to: OPEN, name: "Antes da abertura", tip: "O mercado ainda não abriu. Use esse tempo para ler o quadro diário.", good: false },
  { id: "open", from: OPEN, to: 10 * 60, name: "Abertura (primeiros 30 min)", tip: "Movimentos bruscos e muitos falsos sinais. Espere a faixa de abertura se formar antes de entrar.", good: false },
  { id: "morning", from: 10 * 60, to: 11 * 60 + 30, name: "Manhã (melhor janela)", tip: "Volume alto e tendência do dia se definindo: a melhor janela para entradas a favor do movimento.", good: true },
  { id: "lunch", from: 11 * 60 + 30, to: 14 * 60, name: "Almoço (mais calmo)", tip: "Volume cai e o preço costuma andar de lado. Sinais de rompimento falham mais; prefira esperar.", good: false },
  { id: "afternoon", from: 14 * 60, to: 15 * 60 + 30, name: "Tarde (retomada)", tip: "O volume volta e a tendência da manhã costuma ser retomada ou revertida.", good: true },
  { id: "close", from: 15 * 60 + 30, to: CLOSE, name: "Fechamento (última meia hora)", tip: "Volume e oscilação sobem. Evite abrir posição nova sem folga: o dia acaba e não dá tempo de corrigir.", good: false },
  { id: "post", from: CLOSE, to: 24 * 60, name: "Pregão encerrado", tip: "O dia acabou. Os dados abaixo mostram a última sessão completa.", good: false },
]; // prettier-ignore
/** Fase do pregão; `closeMin` = minuto de fechamento (13:00 nos pregões encurtados). */
export const phaseAt = (min, closeMin = CLOSE) => {
  if (min >= closeMin) return PHASES.at(-1);
  if (min >= Math.max(OPEN, closeMin - 30)) return PHASES.find((p) => p.id === "close");
  return PHASES.find((p) => min >= p.from && min < p.to) ?? PHASES[0];
};

// Calendário da NYSE: regra única em assets/sessions.js (também usada pelo robô de cotações).
export { sessionInfo };

/**
 * Agrupa barras de 5 min (arrays t,o,h,l,c,v) em sessões regulares (09:30-16:00 NY).
 * Retorna [{ date, idx: [posições] }] em ordem cronológica.
 */
export function splitSessions(bars) {
  const map = new Map();
  bars.t.forEach((t, i) => {
    const { date, min } = nyParts(t);
    if (min < OPEN || min >= CLOSE) return;
    if (!map.has(date)) map.set(date, []);
    map.get(date).push(i);
  });
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([date, idx]) => ({ date, idx }));
}

/**
 * Leitura do pregão. `bars`: { t (s), o, h, l, c, v } de 5 min, vários dias. `now` em segundos (padrão: agora).
 * Retorna null se não houver sessão suficiente.
 */
/** Séries e níveis do pregão de hoje (e do anterior) usados pelas regras intradiárias; null se não houver barras suficientes. */
function intradayContext(bars, now) {
  const sessions = splitSessions(bars);
  if (!sessions.length) return null;
  const today = sessions.at(-1);
  const prev = sessions.at(-2) ?? null;
  const ti = today.idx;
  const info = sessionInfo(today.date);
  if (ti.length < 3) return null;
  const pick = (k, idx) => idx.map((i) => bars[k][i]);
  const all = sessions.flatMap((s) => s.idx);
  const sess = all.map((i) => nyParts(bars.t[i]).date);
  const H = pick("h", all);
  const L = pick("l", all);
  const C = pick("c", all);
  const V = pick("v", all);
  const n = all.length;
  const off = n - ti.length; // posição de hoje dentro das séries concatenadas
  const lastI = n - 1;
  const c = C[lastI];
  const lastT = bars.t[ti.at(-1)];
  const live =
    now - lastT < 15 * 60 && nyParts(now).date === today.date && nyParts(now).min < info.closeMin;
  const nowMin = live ? nyParts(now).min : nyParts(lastT).min;
  const phase = live ? phaseAt(nowMin, info.closeMin) : PHASES.at(-1);

  const vw = T.vwapSessions(H, L, C, V, sess);
  const e9 = T.ema(C, 9);
  const e21 = T.ema(C, 21);
  const r = T.rsi(C, 14);
  const a = T.atr(H, L, C, 14);
  const unit = (a[lastI] ?? c * 0.001) * Math.sqrt(6); // oscilação típica de ~30 min
  const dayO = bars.o[ti[0]];
  const dayH = Math.max(...pick("h", ti));
  const dayL = Math.min(...pick("l", ti));
  const prevClose = prev ? bars.c[prev.idx.at(-1)] : null;
  const prevH = prev ? Math.max(...pick("h", prev.idx)) : null;
  const prevL = prev ? Math.min(...pick("l", prev.idx)) : null;
  const piv = prev ? T.pivotsClassic(prevH, prevL, prevClose) : null;
  const orBars = ti.filter((i) => nyParts(bars.t[i]).min < OPEN + 30);
  const orDone = nowMin >= OPEN + 30 || ti.length > orBars.length;
  const orH = Math.max(...pick("h", orBars));
  const orL = Math.min(...pick("l", orBars));
  const hasVol = T.hasVolume(V);
  const orEndBrt = brtClock(bars.t[ti[0]] + 30 * 60); // fim da faixa de abertura, em horário de Brasília

  // volume acumulado de hoje contra a média das sessões anteriores no mesmo horário
  let relVol = null;
  if (hasVol && prev) {
    const k = ti.length;
    const cum = (idx) => idx.slice(0, k).reduce((s, i) => s + bars.v[i], 0);
    const hist = sessions
      .slice(0, -1)
      .filter((s) => s.idx.length >= k)
      .map((s) => cum(s.idx));
    if (hist.length) relVol = cum(ti) / (hist.reduce((x, y) => x + y, 0) / hist.length);
  }

  const todayH = H.slice(off);
  const todayL = L.slice(off);
  const sw = T.swings(todayH, todayL, 2).map((s) => ({ ...s, i: s.i + off }));
  const dow = T.dowStructure(sw);
  return {
    bars,
    sessions,
    today,
    prev,
    ti,
    info,
    pick,
    all,
    sess,
    H,
    L,
    C,
    V,
    n,
    off,
    lastI,
    c,
    lastT,
    live,
    nowMin,
    phase,
    vw,
    e9,
    e21,
    r,
    unit,
    dayO,
    dayH,
    dayL,
    prevClose,
    prevH,
    prevL,
    piv,
    orBars,
    orDone,
    orH,
    orL,
    hasVol,
    orEndBrt,
    relVol,
    todayH,
    todayL,
    sw,
    dow,
  };
}

/** Votos intradiários: VWAP, faixa de abertura, médias, RSI, volume, estrutura e níveis do dia anterior. */
function intradayVotes(k) {
  const {
    lastI,
    c,
    vw,
    e9,
    e21,
    r,
    unit,
    dayO,
    prevClose,
    prevH,
    prevL,
    orDone,
    orH,
    orL,
    orEndBrt,
    relVol,
    dow,
  } = k;
  const votes = [];
  const v = (id, dir, w, title, text, tip = id) =>
    votes.push(vote("hoje", id, dir, w, title, text, tip));
  const vwapNow = vw.vwap[lastI];
  const dv = (c - vwapNow) / unit;
  v("vwap", clamp(dv * 1.5), 25,
    c > vwapNow ? "Preço acima da VWAP (preço médio do dia)" : "Preço abaixo da VWAP (preço médio do dia)",
    `A VWAP (${num(vwapNow)}) é o preço médio pago por todos os negócios de hoje, ponderado pelo volume; grandes investidores a usam como referência. ${c > vwapNow ? "Estar acima significa que, em média, quem comprou hoje está no lucro: os compradores estão no controle" : "Estar abaixo significa que, em média, quem comprou hoje está no prejuízo: os vendedores estão no controle"}.`,
    "vwap"); // prettier-ignore
  if (!orDone) {
    v(
      "orb",
      0,
      15,
      "Faixa de abertura ainda se formando",
      `Os primeiros 30 minutos do pregão (até as ${orEndBrt} de Brasília) definem a faixa do dia: máxima ${num(orH)} e mínima ${num(orL)} até agora. Só vale agir quando o preço sair dela.`,
      "orb",
    );
  } else if (c > orH) {
    v(
      "orb",
      relVol && relVol < 0.8 ? 0.5 : 1,
      15,
      "Rompeu a faixa de abertura para cima",
      `O preço passou da máxima dos primeiros 30 minutos (${num(orH)}): os compradores venceram a briga da abertura${relVol && relVol >= 1.2 ? ", com volume acima do normal" : ""}.`,
      "orb",
    );
  } else if (c < orL) {
    v(
      "orb",
      relVol && relVol < 0.8 ? -0.5 : -1,
      15,
      "Rompeu a faixa de abertura para baixo",
      `O preço caiu abaixo da mínima dos primeiros 30 minutos (${num(orL)}): os vendedores venceram a briga da abertura${relVol && relVol >= 1.2 ? ", com volume acima do normal" : ""}.`,
      "orb",
    );
  } else {
    v(
      "orb",
      0,
      15,
      "Preço dentro da faixa de abertura",
      `O preço segue entre ${num(orL)} e ${num(orH)} (faixa dos primeiros 30 minutos): ainda não há vencedor. Rompimentos para fora dessa faixa são os sinais mais confiáveis do dia.`,
      "orb",
    );
  }
  if (isNum(e21[lastI])) {
    const up = e9[lastI] > e21[lastI];
    v("ema", up ? 0.8 : -0.8, 15,
      up ? "Médias curtas apontando para cima (5 min)" : "Médias curtas apontando para baixo (5 min)",
      `No gráfico de 5 minutos, a média rápida (9) está ${up ? "acima" : "abaixo"} da média lenta (21): o impulso dos últimos minutos é de ${up ? "alta" : "baixa"}.`, "ema");
  } // prettier-ignore
  v("dow", dow.trend === "up" ? 1 : dow.trend === "down" ? -1 : 0, 15,
    dow.trend === "up" ? "Topos e fundos mais altos hoje" : dow.trend === "down" ? "Topos e fundos mais baixos hoje" : "Sem direção clara hoje",
    dow.trend === "up" ? "Ao longo do dia, cada recuo termina mais alto que o anterior: o dia é de alta."
      : dow.trend === "down" ? "Ao longo do dia, cada repique termina mais baixo que o anterior: o dia é de baixa."
        : "Os topos e fundos de hoje ainda não mostram uma direção.", "dow"); // prettier-ignore
  if (prevH != null) {
    let d = 0;
    let t = "Dentro da faixa de ontem";
    let x = `O preço está entre a mínima (${num(prevL)}) e a máxima (${num(prevH)}) de ontem.`;
    if (c > prevH)
      [d, t, x] = [
        0.8,
        "Acima da máxima de ontem",
        `O preço superou a máxima de ontem (${num(prevH)}): os compradores dominam também na visão de 2 dias.`,
      ];
    if (c < prevL)
      [d, t, x] = [
        -0.8,
        "Abaixo da mínima de ontem",
        `O preço caiu abaixo da mínima de ontem (${num(prevL)}): os vendedores dominam também na visão de 2 dias.`,
      ];
    v("prevday", d, 10, t, x, "pivot");
  }
  if (prevClose != null) {
    const gap = dayO / prevClose - 1;
    if (Math.abs(gap) >= 0.003) {
      const filled = gap > 0 ? c < prevClose : c > prevClose;
      const holding = gap > 0 ? c > dayO : c < dayO;
      const d = filled ? -Math.sign(gap) * 0.8 : holding ? Math.sign(gap) * 0.6 : 0;
      v(
        "gap",
        d,
        10,
        `${gap > 0 ? "Abriu em alta" : "Abriu em queda"} (${pct(gap)}) e ${filled ? "já fechou o buraco" : holding ? "está segurando" : "está perdendo força"}`,
        `O ativo abriu ${pctU(gap)} ${gap > 0 ? "acima" : "abaixo"} do fechamento de ontem (${num(prevClose)}). ${filled ? "O preço voltou ao fechamento de ontem: o impulso da abertura se esgotou, sinal contrário ao do buraco" : holding ? "O preço mantém o ganho da abertura: o impulso continua" : "O preço devolveu parte do movimento da abertura"}.`,
        "gap",
      );
    }
  }
  if (isNum(r[lastI])) {
    const x = r[lastI];
    const d = x > 78 ? -0.5 : x < 22 ? 0.5 : (x - 50) / 50;
    v(
      "rsi5",
      d,
      10,
      x > 78
        ? "RSI de 5 min muito alto (esticado no curto prazo)"
        : x < 22
          ? "RSI de 5 min muito baixo (esticado no curto prazo)"
          : x > 55
            ? "RSI de 5 min com força compradora"
            : x < 45
              ? "RSI de 5 min com força vendedora"
              : "RSI de 5 min neutro",
      `O RSI de 5 minutos está em ${num(x, 0)}. ${x > 78 ? "O preço subiu rápido demais nos últimos minutos: perseguir agora é arriscado" : x < 22 ? "O preço caiu rápido demais nos últimos minutos: pode haver um repique" : "Sem extremos no curto prazo."}`,
      "rsi",
    );
  }
  if (relVol != null) {
    const dayMove = Math.sign(c - dayO);
    v(
      "relvol",
      relVol >= 1.3 ? dayMove * 0.8 : relVol < 0.7 ? 0 : dayMove * 0.2,
      10,
      relVol >= 1.3
        ? "Volume bem acima do normal para este horário"
        : relVol < 0.7
          ? "Volume fraco para este horário"
          : "Volume normal para este horário",
      `Até agora negociou-se ${num(relVol, 1)}x o volume habitual deste horário. ${relVol >= 1.3 ? "Movimento com muita gente participando: mais confiável" : relVol < 0.7 ? "Pouca gente participando: movimentos têm mais chance de ser falsos" : "Participação normal."}`,
      "relvol",
    );
  }
  return votes;
}

export function analyzeIntraday(bars, { now = Date.now() / 1000 } = {}) {
  const k = intradayContext(bars, now);
  if (!k) return null;
  const {
    today,
    prev,
    ti,
    pick,
    off,
    lastI,
    c,
    lastT,
    live,
    nowMin,
    phase,
    vw,
    e9,
    e21,
    r,
    unit,
    dayO,
    dayH,
    dayL,
    prevClose,
    prevH,
    prevL,
    piv,
    orDone,
    orH,
    orL,
    orEndBrt,
    relVol,
  } = k;
  const votes = intradayVotes(k);
  const vwapNow = vw.vwap[lastI];
  const dv = (c - vwapNow) / unit;
  const sum = summarize(votes);
  const verdict = verdictOf(sum.score);
  const dir = sum.score >= 20 ? 1 : sum.score <= -20 ? -1 : 0;

  // timing
  const extended = Math.abs(dv) > 2.2 || (isNum(r[lastI]) && (r[lastI] > 78 || r[lastI] < 22));
  const backTo =
    dir > 0 ? Math.max(vwapNow, e21[lastI] ?? vwapNow) : Math.min(vwapNow, e21[lastI] ?? vwapNow);
  let timing = {
    status: "none",
    text: "Sem direção clara hoje: melhor esperar o preço decidir.",
    zone: null,
  };
  if (dir !== 0) {
    if (live && phase.id === "open")
      timing = {
        status: "wait",
        text: `A abertura é a hora mais instável. Espere a faixa de abertura se formar (até as ${orEndBrt} de Brasília).`,
        zone: null,
      };
    else if (extended)
      timing = {
        status: "wait",
        text: `O preço já andou rápido demais ${dir > 0 ? "para cima" : "para baixo"}. Espere voltar perto de ${num(backTo)} (VWAP/média) para entrar com risco menor.`,
        zone: [
          Math.min(backTo, backTo + dir * 0.3 * unit),
          Math.max(backTo, backTo + dir * 0.3 * unit),
        ],
      };
    else if (live && (phase.id === "lunch" || phase.id === "close"))
      timing = { status: "wait", text: `${phase.name}: ${phase.tip}`, zone: null };
    else
      timing = {
        status: "enter",
        text: "O preço está perto da VWAP e a favor do dia: zona razoável para entrar.",
        zone: null,
      };
  }

  const supports = [vwapNow, orL, prevL, piv?.s1, piv?.s2, dayL]
    .filter((x) => isNum(x) && x < c)
    .sort((p, q) => q - p);
  const resistances = [orH, prevH, piv?.r1, piv?.r2, dayH]
    .filter((x) => isNum(x) && x > c)
    .sort((p, q) => p - q);
  let plan = null;
  if (dir !== 0) {
    const entryPrice =
      timing.status === "wait" && timing.zone ? (timing.zone[0] + timing.zone[1]) / 2 : c;
    plan = buildPlan({
      dir,
      price: entryPrice,
      unit,
      supports,
      resistances,
      stopMin: 0.8,
      stopMax: 2.5,
    });
  }

  return {
    live,
    date: today.date,
    prevDate: prev?.date ?? null,
    lastT,
    phase,
    nowMin,
    price: c,
    unit,
    votes,
    ...sum,
    verdict,
    dir,
    timing,
    plan,
    levels: {
      dayV: pick("v", ti).reduce((x, y) => x + y, 0),
      vwap: vwapNow,
      orH: orDone || ti.length > 6 ? orH : null,
      orL: orDone || ti.length > 6 ? orL : null,
      prevH,
      prevL,
      prevClose,
      dayH,
      dayL,
      dayO,
      pivots: piv,
    },
    relVol,
    src: bars,
    series: {
      idx: ti, vwap: vw.vwap.slice(off), vwapUp: vw.up.slice(off), vwapLo: vw.lo.slice(off),
      ema9: e9.slice(off), ema21: e21.slice(off), rsi: r.slice(off),
    }, // prettier-ignore
  };
}
