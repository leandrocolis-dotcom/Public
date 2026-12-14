// Latência dos preços (11/12/2026, pedido do usuário): quantos segundos, em média, o preço que chega ao app
// está atrasado em relação ao último negócio no mercado. Puro, exceto o registro em memória `lagLog`.
// Conta: chegada no aparelho − horário do último negócio da cotação (t do pregão ou xt do pré/pós).
// Só ativos muito líquidos dos EUA (negociam a cada instante: o horário do último negócio ≈ "agora" na bolsa),
// só com o mercado deles aberto, e a mediana do pacote (um ativo parado não puxa a média).
// Divide em fonte (robô buscou − negócio: atraso do Yahoo + ciclo de 15 s do robô) e entrega (robô → aparelho).
import { symOpen } from "./sessions.js";

export const LAG_REF = ["SPY", "QQQ", "IWM", "DIA", "NVDA", "AAPL", "MSFT", "TSLA", "AMZN", "META", "TQQQ", "SOXL", "SQQQ"]; // prettier-ignore
export const LAG_KEEP = 20; // pacotes na média (~5 min com o canal de 15 s)
export const LAG_MAX_AGE = 10 * 60_000; // amostra mais velha sai da média
const CAP = 30 * 60; // atraso acima de 30 min = ativo parado, não latência

const med = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Uma amostra de um pacote: { at, lag, src, net, n } em segundos, ou null (mercado fechado/sem referência). */
export function lagSample(quotes, now = Date.now(), fetchedAt = null) {
  const lags = [];
  for (const s of LAG_REF) {
    const q = quotes?.[s];
    if (!q || !symOpen(s, now)) continue;
    const t = Math.max(q.t ?? 0, q.xt ?? 0);
    if (!(t > 0)) continue;
    const lag = now / 1000 - t;
    if (lag >= -5 && lag <= CAP) lags.push(Math.max(0, lag));
  }
  if (!lags.length) return null;
  const lag = med(lags);
  const f = Date.parse(fetchedAt ?? "");
  const net = Number.isFinite(f) ? Math.max(0, Math.min(lag, now / 1000 - f / 1000)) : null;
  return { at: now, lag, src: net == null ? null : lag - net, net, n: lags.length };
}

/** Junta a amostra ao registro (mais nova no fim), descartando as velhas. */
export function pushLag(log, s, now = Date.now()) {
  const keep = (log ?? []).filter((x) => now - x.at < LAG_MAX_AGE);
  if (s) keep.push(s);
  return keep.slice(-LAG_KEEP);
}

/** Resumo para a tela: { avg, last, src, net, n, age } (segundos) ou null. */
export function lagSummary(log, now = Date.now()) {
  const v = (log ?? []).filter((x) => now - x.at < LAG_MAX_AGE);
  if (!v.length) return null;
  const mean = (k) => {
    const a = v.map((x) => x[k]).filter((x) => x != null);
    return a.length ? a.reduce((p, c) => p + c, 0) / a.length : null;
  };
  const last = v[v.length - 1];
  return { avg: mean("lag"), last: last.lag, src: mean("src"), net: mean("net"), n: v.length, age: (now - last.at) / 1000 }; // prettier-ignore
}

/** Tom: ok ≤ 20 s, atenção ≤ 60 s, ruim acima. */
export const lagTone = (s) => (s == null ? "off" : s <= 20 ? "ok" : s <= 60 ? "warn" : "bad");

const secTxt = (s) => (s < 100 ? `${Math.round(s)}s` : `${Math.round(s / 60)}min`);

/** Chip ⏱ Ns + texto do balão. Sem amostra: "⏱ –" (mercado dos EUA fechado ou sem canal). */
export function lagChip(sum) {
  if (!sum) return { text: "–", tone: "off", tip: "Latência dos preços: sem leitura agora (mercado dos EUA fechado ou canal sem pacote recente)." }; // prettier-ignore
  const tip = [
    `Latência média dos preços: ~${secTxt(sum.avg)} (últimos ${sum.n} pacotes, ~5 min).`,
    `Último pacote: ${secTxt(sum.last)}, chegou há ${secTxt(sum.age)}.`,
    sum.src != null ? `Fonte (Yahoo: direto no aparelho ou pelo robô a cada 5 s): ~${secTxt(sum.src)} · entrega até o aparelho: ~${secTxt(sum.net)}.` : null, // prettier-ignore
    "Conta: chegada no aparelho − horário do último negócio de ativos muito líquidos (SPY, QQQ, NVDA…), mediana por pacote. Ativo pouco negociado pode estar mais atrasado. Depende do relógio do aparelho estar certo.", // prettier-ignore
  ].filter(Boolean);
  return { text: secTxt(sum.avg), tone: lagTone(sum.avg), tip: tip.join("\n") };
}

// registro em memória (só o aparelho, não vai à nuvem)
let lagLog = [];
export function noteLag(quotes, fetchedAt = null, now = Date.now()) {
  lagLog = pushLag(lagLog, lagSample(quotes, now, fetchedAt), now);
}
export const lagNow = (now = Date.now()) => lagSummary(lagLog, now);
