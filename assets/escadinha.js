// Escadinha (15/12/2026, pedido do usuário: "que a watchlist persiga a escada de alta nos ativos listados durante o
// dia e crie uma sinalização"). Puro. Usa a Escada de alta (streak.js: 9 janelas de 1 min a 5 h, em tempo de
// negócio) lida SÓ no fechamento de cada barra de 5 min (pré, pregão e pós, barras api/intraday?win=rsix).
// REGRA REGISTRADA (não reajustar pelo resultado):
//   liga  = ≥ 7 de 9 janelas subindo E 5 min, 15 min, 30 min e 1 h subindo (a subida é de agora, não de horas atrás)
//   desliga = ≤ 4 janelas subindo (histerese: entre 5 e 6 mantém o estado anterior)
//   aviso = quando liga numa barra fechada; no máximo 1 vez por ativo por sessão (pré, pregão, pós) e por dia.
// É DESCRIÇÃO, não sinal de compra: a escada foi testada como entrada e reprovada (docs/ESTUDO-ESCADA.md). Não entra
// na Nota nem no "O que fazer" (ifr-decide.js).
import { streakOf } from "./streak.js";
import { nyClock, usSession } from "./sessions.js";

export const ESC_CFG = Object.freeze({ onMin: 7, offMax: 4, core: ["m5", "m15", "m30", "h1"], replay: 24 }); // prettier-ignore
const BAR = 300;
const KEEP = 100; // barras usadas por leitura: 5 h de janela + vãos (vão > 30 min vale 1 barra) com folga
const memo = new WeakMap(); // série → { end0, tr }: a trilha só muda quando fecha barra nova

/** Liga? (precisa de todas as janelas centrais subindo). */
export const escOnRule = (s) => !!s && s.stars >= ESC_CFG.onMin && ESC_CFG.core.every((k) => s.up[k]); // prettier-ignore
/** Desliga? */
export const escOffRule = (s) => !s || s.stars <= ESC_CFG.offMax;

/** Série só com as barras que fecharam até endS. */
function cutTo(s5, endS) {
  const t = s5?.t ?? [];
  let n = t.length;
  while (n > 0 && t[n - 1] + BAR > endS) n--;
  const a = Math.max(0, n - KEEP);
  return { t: t.slice(a, n), c: (s5.c ?? []).slice(a, n) };
}

/**
 * Estado barra a barra das últimas `n` barras fechadas até nowS (histerese desde a 1ª). Devolve lista de
 * { end, on, born, st } (born = ligou nesta barra); barra sem negócio (ativo parado) não conta.
 */
export function escTrack(s5, nowS, n = ESC_CFG.replay) {
  if (!s5?.t?.length) return [];
  const end0 = Math.floor(nowS / BAR) * BAR;
  const m = memo.get(s5);
  if (m && m.end0 === end0 && m.n === n) return m.tr;
  const out = [];
  let on = false;
  for (let k = n - 1; k >= 0; k--) {
    const end = end0 - k * BAR;
    const s = cutTo(s5, end);
    if (!s.t.length || s.t.at(-1) + BAR !== end) continue; // sem barra fechando aqui
    const st = streakOf(s);
    const was = on;
    on = was ? !escOffRule(st) : escOnRule(st);
    out.push({ end, on, born: on && !was && out.length > 0, st });
  }
  memo.set(s5, { end0, n, tr: out });
  return out;
}

/** Leitura para a tabela: estado confirmado (barras fechadas) + estrelas com o preço de agora. */
export function escRead(s5, nowS, live = null) {
  const tr = escTrack(s5, nowS);
  const last = tr.at(-1) ?? null;
  const fresh = last && nowS * 1000 - last.end * 1000 <= 20 * 60_000;
  const lt = live?.at > 1e11 ? live.at / 1000 : (live?.at ?? nowS); // hora da cotação em segundos
  const now = s5?.t?.length ? streakOf(cutTo(s5, Infinity), live?.px > 0 ? [{ price: live.px, t: lt }] : []) : null; // prettier-ignore
  const onAt = last?.on ? (tr.findLast((x) => x.born)?.end ?? null) : null;
  const on = !!(fresh && last?.on);
  // ligada: estrelas da barra fechada que confirmou (coerente com o selo); `live` = janelas subindo agora
  return { on, stars: on ? last.st.stars : (now?.stars ?? last?.st?.stars ?? null), live: now?.stars ?? null, res: now?.res ?? null, ch: now?.ch ?? null, onAt }; // prettier-ignore
}

/** Chave da sessão (1 aviso por ativo por sessão): "AAAA-MM-DD|pre|open|post". */
export function escSesKey(endS) {
  const ms = endS * 1000 - 1000; // a barra pertence à sessão em que fechou
  return `${nyClock(ms).date}|${usSession(ms)}`;
}

const pctTxt = (x) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(2)}%`; // prettier-ignore

/** Texto do aviso (ação descritiva, sem "comprar"). */
export function escAlertText(sym, st, px = null) {
  const p = Number.isFinite(px) ? ` Preço US$ ${px.toFixed(2)}.` : "";
  const h1 = st?.ch?.h1;
  const up = Number.isFinite(h1) ? ` Em 1 h: ${pctTxt(h1)}.` : "";
  return {
    title: `🪜 ${sym} subindo em escadinha`,
    body: `Sobe em ${st?.stars ?? "?"} de 9 janelas (1 min a 5 h), com 5 min a 1 h para cima.${up} Só descreve o movimento: a escada não foi aprovada como sinal de compra.${p}`,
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

/**
 * Avisos de escadinha que nasceram nas 2 últimas barras fechadas (o cron pode pular 1 minuto). Chave com a sessão:
 * pendulo_push_sent (servidor) ou o estado do aparelho garantem 1 por sessão.
 */
export function escAlerts(sym, s5, nowS, px = null) {
  const tr = escTrack(s5, nowS);
  const end0 = Math.floor(nowS / BAR) * BAR;
  const out = [];
  for (const x of tr) {
    if (!x.born || end0 - x.end >= 2 * BAR) continue;
    const ses = escSesKey(x.end);
    if (ses.endsWith("|closed")) continue;
    const { title, body } = escAlertText(sym, x.st, px);
    out.push({ key: `esc|${sym}|${ses}`, ev: "esc", title, body, end: x.end });
  }
  return out.slice(-1);
}

/** Avisos de escadinha de um usuário (push com o app fechado): carteira + listas, sem repetir o já enviado. */
export function escPushAlerts({
  prefs = {},
  held = [],
  lists = [],
  series = {},
  quotes = {},
  nowS,
  regular,
  sent = new Set(),
}) {
  // prettier-ignore
  const out = [];
  for (const sym of escSyms(prefs, held, lists)) {
    const q = quotes[sym];
    const px = !regular && q?.xp > 0 ? q.xp : q?.p > 0 ? q.p : null;
    for (const a of escAlerts(sym, series[sym], nowS, px)) {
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
