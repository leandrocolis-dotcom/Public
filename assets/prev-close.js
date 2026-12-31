// Fechamento anterior conferido (31/12/2026, pedido do usuário: "a variação dos índices não bate").
// O campo regularMarketPreviousClose do Yahoo às vezes não vira quando a sessão nova começa: em 31/12/2026 todos os
// futuros da CME e as bolsas de Hong Kong, China, Taiwan, Índia e Austrália seguiam com o fechamento de 29/12, e a
// variação do dia somava dois pregões (NQ −1,28% no app × −0,6% real). As barras diárias do próprio Yahoo traziam o
// ajuste certo de 30/12 (27.819,25, o mesmo do Investing).
// Regra: só troca com PROVA — o pc é igual ao fechamento de um pregão MAIS VELHO que o anterior à sessão da cotação.
// Fora disso fica o do Yahoo (ações e ETFs trazem o ajuste de dividendo no dia "ex"; câmbio fecha às 17h de NY e a
// barra diária dele é de outro horário: nenhum dos dois entra aqui). Puro, sem rede.

import { sessionInfo } from "./sessions.js";

const FMT = new Map();
function clock(sec, tz) {
  const zone = tz || "America/New_York";
  if (!FMT.has(zone))
    FMT.set(
      zone,
      new Intl.DateTimeFormat("en-CA", {
        timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
      }),
    ); // prettier-ignore
  const p = Object.fromEntries(
    FMT.get(zone)
      .formatToParts(new Date(sec * 1000))
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

/**
 * Base da variação do dia no modo Off: preço de um dia NOVO (pré de hoje contra o pregão de ontem) mede contra o
 * último fechamento regular (regP), porque o pc ainda é o de dois pregões atrás; nos demais casos, o pc.
 */
export function dayBase(q) {
  const day = (t) => clock(t, null).date;
  if (q?.regP > 0 && q.regT > 0 && (q.offT ?? q.t) > 0 && day(q.offT ?? q.t) > day(q.regT))
    return q.regP;
  return q?.pc > 0 ? q.pc : null;
}

const isFut = (sym) => /=F$|\.(NYM|CME|CBT|CMX|NYB)$/.test(sym);
/** Quem é conferido: índices, bolsas da China e futuros. */
export const pcChecked = (sym) => /^\^/.test(sym) || /\.(SS|SZ)$/.test(sym) || isFut(sym);

const near = (a, b) => Math.abs(a / b - 1) < 1e-4;

/**
 * bars = { tz, t: [s], c: [fechamento] } (barras diárias). q = { p, t, pc }.
 * Índice PARADO na fonte (Euro Stoxx, 31/12/2026: hora andando, preço e barra de hoje iguais ao fechamento de ontem,
 * bolsa "CLOSED"): devolve { t } da última sessão de verdade, para a tela não dizer que o preço é de hoje.
 * Devolve null (o pc do Yahoo vale) ou { pc, from } com o fechamento certo; pc: null = provado velho, mas o
 * fechamento certo ainda não está nas barras (melhor sem variação do que a de dois pregões).
 */
export function fixPrevClose(sym, q, bars) {
  if (!pcChecked(sym) || !(q?.pc > 0) || !(q.t > 0) || !bars?.t?.length) return null;
  const fut = isFut(sym);
  // sessão da cotação: no futuro, a que abre às 18:00 de NY já é a do dia seguinte
  const session = clock(q.t + (fut ? 6 * 3600 : 0), fut ? null : bars.tz).date;
  const days = [];
  let hole = null; // pregão anterior sem fechamento nas barras: "eve" (barra da noite no lugar) ou "null"
  bars.t.forEach((t, i) => {
    const k = clock(t, bars.tz);
    if (k.date >= session) return;
    // futuro depois das 18:00: a barra carimbada à noite é a sessão NOVA e tomou o lugar do ajuste do dia
    // (domingo e feriado não têm ajuste: a barra da noite só é ignorada)
    const eve = fut && k.hour >= 17;
    if (eve && !sessionInfo(k.date).open) return;
    hole = eve ? "eve" : bars.c[i] > 0 ? null : "null";
    if (!hole) days.push({ date: k.date, c: bars.c[i] });
  });
  const last = days.at(-1);
  if (!last || hole === "null") return null; // sem prova: fica o do Yahoo
  if (hole) return near(q.pc, last.c) ? { pc: null, from: last.date } : null;
  const lastT = bars.t[bars.t.findLastIndex((t) => clock(t, bars.tz).date === last.date)];
  if (!fut && q.ms === "CLOSED" && q.p === last.c) {
    const today = bars.t.findLastIndex((t) => clock(t, bars.tz).date === session);
    const before = days.at(-2);
    if (today >= 0 && bars.c[today] === last.c && before)
      return { t: lastT, pc: before.c, from: null };
  }
  if (near(q.pc, last.c)) return null;
  const old = days.slice(0, -1).findLast((d) => near(q.pc, d.c));
  return old ? { pc: last.c, from: old.date } : null;
}
