// Escadinha (15/12/2026, pedido do usuário: "que a watchlist persiga a escada de alta nos ativos listados durante o
// dia e crie uma sinalização"). Puro.
// v2 (15/12/2026, pedido do usuário: "identifica quase no final do ciclo e não posso entrar; reduzir o tempo de aviso
// otimizando ao máximo os falsos positivos"). Estudo scripts/escadinha-study.mjs → docs/ESTUDO-ESCADINHA-LATENCIA.md:
// a regra v1 (≥ 7 de 9 janelas de 1 min a 5 h + 5 min a 1 h, lida no fechamento da barra de 5 min) avisava ~50 min
// depois do fundo, com ~20% da perna de alta restando (56% dos avisos com ≤ 25%). A regra E1+Fm (abaixo) avisou com
// ~1/3 da perna restando, menos avisos tardios e acerto/falso positivo (taxa) iguais ou melhores no desenvolvimento E
// na validação, mas com até 3 avisos por sessão o NÚMERO de falsos positivos quase dobrava (QA de 15/12/2026).
// Publicada a política E1F1 (1 aviso por ativo por sessão): aviso ~21 min mais perto do fundo com quase o mesmo
// ruído — NÃO passa no critério registrado (acerto no desenvolvimento 24,5% × 25,0%; falsos positivos em número +2% na
// validação, +9% no desenvolvimento; ~1 erro-padrão). Troca explícita, sujeita ao aval do usuário.
// REGRA REGISTRADA v2 (não reajustar pelo resultado):
//   barras de 1 min FECHADAS (pré, pregão e pós; relógio de negócio igual ao streak.js: vão > 30 min vale 1 barra)
//   liga    = 1, 5, 15 e 30 min subindo
//   desliga = 15 e 30 min caindo (entre os dois mantém o estado)
//   aviso   = quando liga E o QQQ sobe em 30 min no mesmo minuto (mercado a favor; nasceu sem o QQQ = sem aviso);
//             1 aviso por ativo por sessão (pré, pregão, pós); nascimento sem o QQQ a favor não gasta o aviso.
// É DESCRIÇÃO, não sinal de compra: nenhuma variante passou do custo no estudo (acerto ~26–28% com alvo 2 ATR × stop
// 1 ATR; empate ≈ 33% + custo). Não entra na Nota nem no "O que fazer" (ifr-decide.js).
import { streakOf } from "./streak.js";
import { nyClock, usSession } from "./sessions.js";

/** Regra v1 (até 15/12/2026), mantida para o estudo reproduzir a produção antiga. */
export const ESC_V1 = Object.freeze({ onMin: 7, offMax: 4, core: ["m5", "m15", "m30", "h1"] });
export const ESC_CFG = Object.freeze({
  on: [1, 5, 15, 30], // minutos que precisam estar subindo
  off: [15, 30], // os dois caindo = desliga
  mkt: "QQQ",
  mktMin: 30,
  maxSes: 1, // 1 aviso por ativo por sessão (contando só nascimentos com o QQQ a favor)
  fresh: 900, // leitura vale até 15 min depois da última barra (pré/pós têm minutos sem negócio)
  born: 150, // aviso só nasce nos 2 últimos minutos fechados (o cron pode pular 1 minuto)
});
const BAR = 60;
const GAP = 1800;
const memo = new WeakMap(); // série de 1 min → { key, tr }

/** Barras de 1 min fechadas até nowS (e até a hora da busca `asOf`, para não tomar a barra em formação). */
export function closed1m(s1, nowS, asOf = null) {
  const lim = Math.min(nowS, Number.isFinite(asOf) ? asOf : nowS);
  const t = [];
  const c = [];
  const T = s1?.t ?? [];
  const C = s1?.c ?? [];
  for (let i = 0; i < T.length; i++)
    if (T[i] % BAR === 0 && T[i] + BAR <= lim && C[i] > 0 && (!t.length || T[i] > t.at(-1))) {
      t.push(T[i]);
      c.push(C[i]);
    }
  return { t, c };
}

/** Relógio de negócio (mesma conta do streak.js com barra de 1 min). */
function bizClock(t) {
  const tau = [0];
  for (let i = 1; i < t.length; i++) {
    const dt = t[i] - t[i - 1];
    tau.push(tau[i - 1] + (dt > GAP ? BAR : Math.max(0, dt)));
  }
  return tau;
}

/** Último índice ≤ hi com tau ≤ x (−1 se nenhum). */
function idxAt(tau, x, hi) {
  let lo = 0;
  let r = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (tau[m] <= x + 1e-6) {
      r = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  return r;
}

/** Variação em `min` minutos de negócio até o índice i (null sem histórico). */
function chAt(c, tau, i, min) {
  const j = idxAt(tau, tau[i] - min * 60, i);
  return j >= 0 ? c[i] / c[j] - 1 : null;
}

/** Último índice com t ≤ x (−1 se nenhum). */
function lastAtOrBefore(t, x) {
  let lo = 0;
  let hi = t.length - 1;
  let r = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (t[m] <= x) {
      r = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  return r;
}

/** Chave da sessão (pré, pregão, pós): "AAAA-MM-DD|pre|open|post". */
export function escSesKey(endS) {
  const ms = endS * 1000 - 1000; // a barra pertence à sessão em que fechou
  return `${nyClock(ms).date}|${usSession(ms)}`;
}

/**
 * Estado minuto a minuto nas barras de 1 min fechadas (histerese desde a 1ª). q1 = barras de 1 min do QQQ.
 * Devolve { rows: [{ end, on, born, mkt, ok, ch }], births } — mkt = QQQ subindo em 30 min (null = sem barra do QQQ
 * naquele minuto); ok = ainda há aviso na sessão. Aviso = born && mkt && ok (igual a E1F1 no estudo).
 */
export function escTrack(s1, q1, nowS, asOf = null) {
  const s = closed1m(s1, nowS, asOf);
  if (!s.t.length) return { rows: [], births: [] };
  const key = `${s.t.at(-1)}|${s.t.length}|${q1?.t?.length ?? 0}|${q1?.t?.at(-1) ?? 0}`;
  const m = s1 ? memo.get(s1) : null;
  if (m && m.key === key) return m.tr;
  const q = closed1m(q1, nowS, asOf);
  const tau = bizClock(s.t);
  const qtau = bizClock(q.t);
  const rows = [];
  const births = [];
  const nSes = {};
  let on = false;
  for (let i = 0; i < s.t.length; i++) {
    const ch = {};
    for (const w of new Set([...ESC_CFG.on, ...ESC_CFG.off])) ch[w] = chAt(s.c, tau, i, w);
    const isOn = ESC_CFG.on.every((w) => ch[w] > 0);
    const isOff = ESC_CFG.off.every((w) => !(ch[w] > 0)); // sem histórico conta como "não sobe" (igual ao estudo)
    const was = on;
    on = was ? !isOff : isOn;
    const end = s.t[i] + BAR;
    let born = on && !was;
    let mkt = null;
    let ok = false;
    if (born) {
      const j = lastAtOrBefore(q.t, s.t[i]);
      const qc = j >= 0 && q.t[j] === s.t[i] ? chAt(q.c, qtau, j, ESC_CFG.mktMin) : null;
      mkt = qc == null ? null : qc > 0;
      const ses = escSesKey(end);
      const n = nSes[ses] ?? 0;
      ok = !ses.endsWith("|closed") && n < ESC_CFG.maxSes;
      if (ok && mkt) nSes[ses] = n + 1;
      births.push({ end, mkt, ok, ses, ch, px: s.c[i] });
    } else born = false;
    rows.push({ end, on, born, mkt, ok, ch });
  }
  const tr = { rows, births };
  if (s1) memo.set(s1, { key, tr });
  return tr;
}

/**
 * Leitura para a tabela: estado pela regra v2 (barras de 1 min fechadas) + estrelas da Escada de alta (9 janelas,
 * barras de 5 min + preço de agora) só para mostrar. s5 = win=rsix; s1/q1 = win=m1 do ativo e do QQQ.
 */
export function escRead(s5, nowS, live = null, s1 = null, q1 = null, asOf = null) {
  const lt = live?.at > 1e11 ? live.at / 1000 : (live?.at ?? nowS); // hora da cotação em segundos
  const now = s5?.t?.length ? streakOf(s5, live?.px > 0 ? [{ price: live.px, t: lt }] : []) : null; // prettier-ignore
  const tr = s1 ? escTrack(s1, q1, nowS, asOf ?? s1.at ?? null) : { rows: [], births: [] };
  const last = tr.rows.at(-1) ?? null;
  const fresh = !!last && nowS - last.end <= ESC_CFG.fresh;
  const on = !!(fresh && last.on);
  const b = on ? tr.births.at(-1) : null;
  return {
    on,
    stars: now?.stars ?? null,
    live: now?.stars ?? null,
    res: now?.res ?? null,
    ch: now?.ch ?? null,
    onAt: b?.end ?? null,
    mkt: b ? b.mkt : null,
    sent: b ? b.mkt && b.ok : null, // nasceu com aviso (QQQ a favor e dentro do limite de reaviso)
    m30: last?.ch?.[30] ?? null,
  };
}

const pctTxt = (x) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(2)}%`; // prettier-ignore

/** Texto do aviso (ação descritiva, sem "comprar"). b = nascimento ({ ch, px }). */
export function escAlertText(sym, b, px = null) {
  const p = Number.isFinite(px) ? px : b?.px;
  const pTxt = Number.isFinite(p) ? ` Preço US$ ${p.toFixed(2)}.` : "";
  const m30 = b?.ch?.[30];
  const up = Number.isFinite(m30) ? ` Em 30 min: ${pctTxt(m30)}.` : "";
  return {
    title: `🪜 ${sym} subindo em escadinha`,
    body: `Sobe em 1, 5, 15 e 30 min, com o Nasdaq (QQQ) a favor.${up} Aviso cedo da subida (1 por sessão): só descreve, não é sinal de compra aprovado (no estudo, ~6 em 10 voltam 1 ATR antes de andar 2).${pTxt}`, // prettier-ignore
  };
}

/** Ativos vigiados: carteira + todos os ativos das listas da Watchlist (só EUA). */
export function escSyms(prefs = {}, held = [], lists = []) {
  if (prefs.escAlert === false) return [];
  const all = [...held, ...lists.flatMap((l) => l.syms ?? [])].map((s) =>
    String(s).toUpperCase().trim(),
  );
  return [...new Set(all)].filter((s) => s && !/[.=^]/.test(s));
}

/** Aviso que nasceu nos 2 últimos minutos fechados. Chave com o minuto do nascimento (1 por sessão). */
export function escAlerts(sym, s1, q1, nowS, px = null, asOf = null) {
  const tr = escTrack(s1, q1, nowS, asOf ?? s1?.at ?? null);
  const out = [];
  for (const b of tr.births) {
    if (!b.mkt || !b.ok || nowS - b.end >= ESC_CFG.born) continue;
    const { title, body } = escAlertText(sym, b, px);
    out.push({ key: `esc|${sym}|${b.ses}|${b.end}`, ev: "esc", title, body, end: b.end });
  }
  return out.slice(-1);
}

/** Avisos de escadinha de um usuário (push com o app fechado): carteira + listas, sem repetir o já enviado. */
export function escPushAlerts({
  prefs = {},
  held = [],
  lists = [],
  series1 = {},
  quotes = {},
  nowS,
  regular,
  sent = new Set(),
  asOf = null,
}) {
  // prettier-ignore
  const out = [];
  const q1 = series1[ESC_CFG.mkt];
  for (const sym of escSyms(prefs, held, lists)) {
    const q = quotes[sym];
    const px = !regular && q?.xp > 0 ? q.xp : q?.p > 0 ? q.p : null;
    for (const a of escAlerts(sym, series1[sym], q1, nowS, px, asOf)) {
      if (sent.has(a.key)) continue;
      out.push({
        key: a.key,
        title: a.title,
        body: a.body,
        tag: `esc-${sym}`,
        url: "./?tab=alloc",
      });
    }
  }
  return out;
}
