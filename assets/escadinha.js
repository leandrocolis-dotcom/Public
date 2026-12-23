// Escadinha = ativo subindo de forma QUASE CONTÍNUA na última hora e AINDA com momentum. Puro.
// v3 (23/12/2026, pedido do usuário: "há muitos falsos positivos; reestruture para refletir ativos subindo de forma
// quase que contínua na última hora e que ainda tenham momentum"). Por que a v2 errava: ligava com QUALQUER alta (> 0)
// em 1, 5, 15 e 30 min, nunca olhava a hora inteira, o tamanho nem a regularidade, e só desligava com 15 E 30 min
// caindo (ativo de lado ou já virado seguia com 🪜). A v2 ganhava ~20 min de antecedência; a v3 troca isso por
// qualidade: exige a hora feita, então avisa DEPOIS. Estudo scripts/escadinha-hora-study.mjs →
// docs/ESTUDO-ESCADINHA-HORA.md.
// REGRA REGISTRADA v3 em 23/12/2026, ANTES do estudo (não reajustar pelo resultado). Barras de 1 min FECHADAS (pré,
// pregão e pós), janela = últimos 60 min SEGUIDOS (vão > 30 min dentro dela = sem leitura: salto da noite não é
// subida) com ≥ 20 barras:
//   continuidade: alta da hora ≥ 0,2% (custo de ida e volta no BTG); R² da reta do log do preço ≥ 0,80; ≥ 5 dos 6
//                 degraus de 10 min subindo; maior recuo no caminho ≤ 35% da alta da hora
//   momentum:     15 min subindo a ≥ metade do ritmo da hora; 5 min sem cair; devolveu ≤ 20% da alta desde o topo
//   desliga:      15 min parou de subir, OU devolveu > 35% da alta, OU a hora perdeu a forma (R² < 0,65, < 4 degraus
//                 ou alta < 0,1%), OU sem leitura
//   adendo (mesmo dia): eram 40 barras; ETF alavancado pouco negociado (LABU, ~34 por hora no pregão) ficava sem
//                 leitura. Mudou pela cobertura, não pelo resultado do estudo.
//   aviso:        quando liga E o QQQ sobe em 30 min no mesmo minuto; 1 por ativo por sessão (pré, pregão, pós);
//                 nascimento sem o QQQ a favor não gasta o aviso.
// É DESCRIÇÃO, não sinal de compra. Não entra na Nota nem no "O que fazer" (ifr-decide.js).
import { nyClock, usSession } from "./sessions.js";

/** Regra v1 (até 15/12/2026), mantida para o estudo de latência reproduzir a produção antiga. */
export const ESC_V1 = Object.freeze({ onMin: 7, offMax: 4, core: ["m5", "m15", "m30", "h1"] });
export const ESC_CFG = Object.freeze({
  win: 60, // minutos da janela
  minBars: 20, // barras de 1 min com negócio na janela (ralo demais não tem forma para ler)
  slack: 5, // a barra de 60 min atrás pode ter até 65 min
  steps: 6, // degraus de 10 min
  on: { gain: 0.002, r2: 0.8, ups: 5, dd: 0.35, give: 0.2, pace: 0.5 },
  off: { gain: 0.001, r2: 0.65, ups: 4, give: 0.35 },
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
 * Forma da última hora no índice i. Devolve null sem 60 min seguidos de negócio ou com barras de menos; senão
 * { r60, r15, r5, r2, ups, dd, give }: dd = maior recuo no caminho e give = devolução desde o topo, os dois em fração
 * da alta da hora (Infinity se a hora não subiu).
 */
export function hourShape(t, c, tau, i, cfg = ESC_CFG) {
  const j = idxAt(tau, tau[i] - cfg.win * 60, i);
  if (j < 0 || i - j < cfg.minBars) return null;
  // ativo ralo: sem barra perto de 60 min atrás, a "hora" seria outra coisa
  if (tau[i] - tau[j] > (cfg.win + cfg.slack) * 60) return null;
  // o relógio de negócio encolhe vãos > 30 min (noite, fim de semana): janela que atravessa um deles não vale
  if (t[i] - t[j] - (tau[i] - tau[j]) > 1) return null;
  const n = i - j + 1;
  let mx = 0;
  let my = 0;
  for (let k = j; k <= i; k++) {
    mx += tau[k] - tau[j];
    my += Math.log(c[k] / c[j]);
  }
  mx /= n;
  my /= n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  let peak = c[j];
  let drop = 0;
  for (let k = j; k <= i; k++) {
    const x = tau[k] - tau[j] - mx;
    const y = Math.log(c[k] / c[j]) - my;
    sxy += x * y;
    sxx += x * x;
    syy += y * y;
    if (c[k] > peak) peak = c[k];
    drop = Math.max(drop, peak - c[k]);
  }
  const step = (cfg.win * 60) / cfg.steps;
  let ups = 0;
  let prev = c[j];
  for (let k = cfg.steps - 1; k >= 0; k--) {
    const p = c[idxAt(tau, tau[i] - k * step, i)];
    if (p > prev) ups++;
    prev = p;
  }
  const gain = c[i] - c[j];
  return {
    r60: c[i] / c[j] - 1,
    r15: chAt(c, tau, i, 15),
    r5: chAt(c, tau, i, 5),
    r2: syy > 0 && sxx > 0 ? (sxy * sxy) / (sxx * syy) : 0,
    ups,
    dd: gain > 0 ? drop / gain : Infinity,
    give: gain > 0 ? (peak - c[i]) / gain : Infinity,
  };
}

/** Exigências da regra para LIGAR, na ordem em que a tela explica o que falta: { chave: cumpriu? }. */
export function escChecks(h, cfg = ESC_CFG) {
  const o = cfg.on;
  return {
    gain: h.r60 >= o.gain,
    ups: h.ups >= o.ups,
    r2: h.r2 >= o.r2,
    dd: h.dd <= o.dd,
    mom: h.r15 > 0 && h.r15 / 15 >= (o.pace * h.r60) / cfg.win && h.r5 >= 0,
    give: h.give <= o.give,
  };
}
const isOnAt = (h, cfg) => !!h && Object.values(escChecks(h, cfg)).every(Boolean);
/** Continua ligada? (histerese: a forma pode piorar um pouco; perder o momentum desliga na hora) */
function staysOn(h, cfg) {
  const o = cfg.off;
  return !!h && h.r15 > 0 && h.give <= o.give && h.r60 >= o.gain && h.r2 >= o.r2 && h.ups >= o.ups;
}

/**
 * Estado minuto a minuto nas barras de 1 min fechadas (histerese desde a 1ª). q1 = barras de 1 min do QQQ.
 * Devolve { rows: [{ end, on, born, mkt, ok, h }], births } — h = hourShape; mkt = QQQ subindo em 30 min (null = sem
 * barra do QQQ naquele minuto); ok = ainda há aviso na sessão. Aviso = born && mkt && ok. `cfg` só muda no estudo.
 */
export function escTrack(s1, q1, nowS, asOf = null, cfg = ESC_CFG) {
  const s = closed1m(s1, nowS, asOf);
  if (!s.t.length) return { rows: [], births: [] };
  const key = `${s.t.at(-1)}|${s.t.length}|${q1?.t?.length ?? 0}|${q1?.t?.at(-1) ?? 0}`;
  const m = s1 && cfg === ESC_CFG ? memo.get(s1) : null;
  if (m && m.key === key) return m.tr;
  const q = closed1m(q1, nowS, asOf);
  const tau = bizClock(s.t);
  const qtau = bizClock(q.t);
  const rows = [];
  const births = [];
  const nSes = {};
  let on = false;
  for (let i = 0; i < s.t.length; i++) {
    const h = hourShape(s.t, s.c, tau, i, cfg);
    const was = on;
    on = was ? staysOn(h, cfg) : isOnAt(h, cfg);
    const end = s.t[i] + BAR;
    const born = on && !was;
    let mkt = null;
    let ok = false;
    if (born) {
      const j = lastAtOrBefore(q.t, s.t[i]);
      const qc = j >= 0 && q.t[j] === s.t[i] ? chAt(q.c, qtau, j, cfg.mktMin) : null;
      mkt = qc == null ? null : qc > 0;
      const ses = escSesKey(end);
      const n = nSes[ses] ?? 0;
      ok = !ses.endsWith("|closed") && n < cfg.maxSes;
      if (ok && mkt) nSes[ses] = n + 1;
      // acesa já na 1ª leitura possível: a série começa ali, a hora real em que ligou pode ser antes
      const cut = !rows.at(-1)?.h;
      births.push({ end, cut, mkt, ok, ses, h, px: s.c[i], i });
    }
    rows.push({ end, on, born, mkt, ok, h });
  }
  const tr = { rows, births };
  if (s1 && cfg === ESC_CFG) memo.set(s1, { key, tr });
  return tr;
}

/** O que falta para ligar, em linguagem direta (mesma ordem de escChecks). */
const MISS = {
  gain: "a hora não subiu pelo menos 0,2%",
  ups: "menos de 5 dos 6 degraus de 10 min subiram",
  r2: "subida irregular (longe de uma reta)",
  dd: "recuo grande no caminho",
  mom: "perdeu ritmo nos últimos 5 a 15 min",
  give: "já devolveu parte da alta",
};

/** Leitura para a tabela (barras de 1 min fechadas): estado, desde quando, forma da hora e o que falta. */
export function escRead(s1, q1, nowS, asOf = null) {
  const tr = s1 ? escTrack(s1, q1, nowS, asOf ?? s1.at ?? null) : { rows: [], births: [] };
  const last = tr.rows.at(-1) ?? null;
  const fresh = !!last && nowS - last.end <= ESC_CFG.fresh;
  const on = !!(fresh && last.on);
  const h = fresh ? last.h : null;
  const b = on ? tr.births.at(-1) : null;
  const ck = h ? escChecks(h) : {};
  return {
    on,
    h,
    onAt: b?.end ?? null,
    cut: !!b?.cut, // ligou antes do que a série mostra (hora e aviso do nascimento desconhecidos)
    mkt: b ? b.mkt : null,
    sent: b ? b.mkt && b.ok : null, // nasceu com aviso (QQQ a favor e dentro do limite de reaviso)
    miss: Object.keys(ck).filter((k) => !ck[k]).map((k) => MISS[k]), // prettier-ignore
  };
}

/** Valor para ordenar a coluna: ligadas na frente (a que mais subiu na hora primeiro), depois nº de degraus. */
export const escSort = (e) => (e?.on ? 100 + (e.h?.r60 ?? 0) * 100 : (e?.h?.ups ?? -1));

/** Célula da coluna, igual na aba IFR e na Watchlist: { on, main, small, tip }; null = sem leitura. */
export function escCellData(e) {
  if (!e?.h) return null;
  const { h } = e;
  const hour = `Última hora: ${pctTxt(h.r60)}, ${h.ups} de 6 degraus de 10 min subindo, regularidade ${Math.round(h.r2 * 100)}%. Últimos 15 min: ${pctTxt(h.r15)}.`; // prettier-ignore
  if (!e.on) return { on: false, main: `${h.ups}/6`, small: "", tip: `Sem escadinha: ${e.miss.join("; ") || "perdeu a forma há pouco"}. ${hour}` }; // prettier-ignore
  const why = e.cut ? "" : e.sent ? "Ligou com o QQQ a favor (avisa 1 vez por sessão)." : e.mkt === false ? "Sem aviso: o QQQ não subia em 30 min." : e.mkt == null ? "Sem aviso: sem barra do QQQ naquele minuto." : "Sem aviso: já avisou este ativo nesta sessão."; // prettier-ignore
  const hm = e.onAt ? new Date(e.onAt * 1000).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : ""; // prettier-ignore
  return { on: true, main: "🪜", small: `${pctTxt(h.r60)}`, tip: `Subindo quase sem parar na última hora e ainda com força${hm ? `; ${e.cut ? "acesa pelo menos desde" : "ligou às"} ${hm} (Brasília)` : ""}. ${hour}${why ? ` ${why}` : ""} Só descreve; não é sinal de compra.` }; // prettier-ignore
}

const pctTxt = (x) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(2)}%`; // prettier-ignore

/** Texto do aviso (ação descritiva, sem "comprar"). b = nascimento ({ h, px }). */
export function escAlertText(sym, b, px = null) {
  const p = Number.isFinite(px) ? px : b?.px;
  const pTxt = Number.isFinite(p) ? ` Preço US$ ${p.toFixed(2)}.` : "";
  const h = b?.h;
  const up = h ? `Subiu ${pctTxt(h.r60)} na última hora, ${h.ups} de 6 degraus de 10 min para cima, e segue com força (${pctTxt(h.r15)} em 15 min). ` : ""; // prettier-ignore
  return {
    title: `🪜 ${sym} subindo em escadinha`,
    body: `${up}Nasdaq (QQQ) a favor. 1 aviso por sessão; só descreve, não é sinal de compra aprovado.${pTxt}`, // prettier-ignore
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

/** Aviso que nasceu nos 2 últimos minutos fechados. Chave por sessão, sem o minuto: a janela de 330 barras
 * esquece o nascimento da manhã, e só a chave garante 1 aviso por ativo por sessão. */
export function escAlerts(sym, s1, q1, nowS, px = null, asOf = null) {
  const tr = escTrack(s1, q1, nowS, asOf ?? s1?.at ?? null);
  const out = [];
  for (const b of tr.births) {
    if (!b.mkt || !b.ok || nowS - b.end >= ESC_CFG.born) continue;
    const { title, body } = escAlertText(sym, b, px);
    out.push({ key: `esc|${sym}|${b.ses}`, ev: "esc", title, body, end: b.end });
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
