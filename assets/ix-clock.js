// Motor Intraday V1 — núcleo de tempo, janelas e dados faltantes (seção 1 da spec). Puro; teste tests/ix-clock.test.js.
//
// Regras (spec V1, 14/12/2026):
// - candle identificado pelo horário de FECHAMENTO (t, epoch em s); minuto da sessão = minutos entre a abertura
//   regular e o fechamento (09:30–09:31 ET = minuto 1);
// - janelas em tempo de relógio; regra com "N candles anteriores" exige os N minutos consecutivos presentes, senão
//   não emite (o chamador registra janela_incompleta com a regra avaliada); nada de outro trecho entra
//   (pré, pregão e pós são instâncias separadas, ver sessionOf);
// - nunca fabricar candle; candle provisório nunca entra (addBar recusa);
// - 5 min = agregado do MESMO fluxo de 1 min, blocos alinhados a 09:30; completo só com os 5 de 1 min;
// - paralisação (lista de faixas de minutos informada pelo feed) não estende janela: janela que a toca é incompleta.
//   O Yahoo não informa paralisação: sem fonte, a lista fica vazia e o buraco vira só "dado faltante" [NE].
import { atrOf } from "./candle-read.js";
import { OPEN, PRE, sessionInfo } from "./sessions.js";
import { IX_CFG } from "./ix-params.js";

const NY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Deslocamento (s) de Nova York no instante t (s): local − UTC. */
function nyOffset(t) {
  const p = Object.fromEntries(NY.formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]));
  const loc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) / 1000;
  return loc - t;
}

/** Epoch (s) de AAAA-MM-DD hh:mm no relógio de Nova York (com horário de verão). */
export function nyEpoch(date, hh, mm = 0) {
  const [y, m, d] = date.split("-").map(Number);
  const naive = Date.UTC(y, m - 1, d, hh, mm) / 1000;
  let t = naive - nyOffset(naive);
  t = naive - nyOffset(t); // segunda passada acerta a virada do horário de verão
  return t;
}

/** Hora local de NY "HH:MM" de um epoch (s). */
export function nyHM(t) {
  const p = Object.fromEntries(NY.formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]));
  return `${p.hour}:${p.minute}`;
}

/**
 * Sessão de uma data: { date, seg, openT, closeT, closeMin (minutos do trecho), tick, open }.
 * seg = "regular" (9:30 → fechamento; 390 ou 210 min), "pre" (4:00 → 9:30; 330 min) ou "post" (fechamento → fim do
 * pós; 240 min). Pré e pós (pedido do usuário, 15/12/2026) são instâncias SEPARADAS do motor: minuto 1 = 1º minuto do
 * trecho, fita, blocos de 5 min, ATR e estados próprios; nada passa de um trecho para outro (a spec V1 só falava do
 * regular, que segue igual). Pregão encurtado vem do calendário único (assets/sessions.js).
 */
export function sessionOf(date, { tick = IX_CFG.tick, closeMin = null, seg = "regular" } = {}) {
  const info = sessionInfo(date);
  const regLen = info.closeMin - OPEN;
  if (seg === "pre") {
    const openT = nyEpoch(date, PRE / 60, 0);
    const len = closeMin ?? OPEN - PRE;
    return { date, seg, openT, closeT: openT + len * 60, closeMin: len, tick, open: info.open };
  }
  if (seg === "post") {
    const openT = nyEpoch(date, 9, 30) + regLen * 60;
    const len = closeMin ?? info.postEnd - info.closeMin;
    return { date, seg, openT, closeT: openT + len * 60, closeMin: len, tick, open: info.open };
  }
  const len = closeMin ?? regLen;
  const openT = nyEpoch(date, 9, 30);
  return {
    date,
    seg: "regular",
    openT,
    closeT: openT + len * 60,
    closeMin: len,
    tick,
    open: info.open,
  };
}

/** Trecho ("pre" | "regular" | "post") do candle que FECHA em t numa data, ou null fora dos três. */
export function segOfClose(t, date) {
  for (const seg of ["pre", "regular", "post"]) {
    const s = sessionOf(date, { seg });
    if (t > s.openT && t <= s.closeT) return seg;
  }
  return null;
}

/** Minuto da sessão do candle que FECHA em t (1 = 09:30–09:31). Não inteiro = fora do relógio de 1 min. */
export const minuteOf = (t, ses) => (t - ses.openT) / 60;
/** Fechamento (s) do candle do minuto m. */
export const tOfMinute = (m, ses) => ses.openT + m * 60;

/**
 * Fita de candles de 1 min FECHADOS do pregão regular de uma sessão. Mutável por dentro (desempenho), mas o
 * resultado só depende da ordem de chegada: replay = mesma sequência de addBar → mesmo estado.
 * halts = [[deMinuto, atéMinuto], ...] (paralisação informada pelo feed; inclusive).
 */
export function makeTape(ses, { halts = [] } = {}) {
  return {
    ses,
    bars: new Map(),
    reasons: new Map(),
    halts: halts.map(([a, b]) => [a, b]),
    last: 0,
  };
}

const fin = (x) => typeof x === "number" && Number.isFinite(x);

/**
 * Entrada de um candle de 1 min { t (fechamento), o, h, l, c, v?, prov? }. Devolve { ok, min, why }.
 * Recusa (sem fabricar nada): provisório, fora do relógio, pré/pós-mercado, repetido ou atrasado (minuto anterior
 * ao último já processado: nunca reescrever o que já foi avaliado), OHLC inválido.
 */
export function addBar(tape, bar) {
  if (bar?.prov) return { ok: false, why: "provisorio" };
  const min = minuteOf(bar.t, tape.ses);
  if (!Number.isInteger(min)) return { ok: false, why: "desalinhado" };
  if (min < 1) return { ok: false, min, why: "pre_mercado" };
  if (min > tape.ses.closeMin) return { ok: false, min, why: "pos_mercado" };
  if (![bar.o, bar.h, bar.l, bar.c].every((x) => fin(x) && x > 0)) return { ok: false, min, why: "ohlc_invalido" }; // prettier-ignore
  if (min <= tape.last)
    return { ok: false, min, why: tape.bars.has(min) ? "repetido" : "atrasado" };
  const k = { t: bar.t, min, o: bar.o, h: Math.max(bar.h, bar.o, bar.c), l: Math.min(bar.l, bar.o, bar.c), c: bar.c, v: fin(bar.v) ? bar.v : 0 }; // prettier-ignore
  tape.bars.set(min, k);
  tape.last = min;
  return { ok: true, min, bar: k };
}

/** Motivo de um minuto sem candle, quando o feed permite distinguir ("sem_negocio" | "dado_ausente"). Só log. */
export function markMissing(tape, min, reason) {
  if (reason === "sem_negocio" || reason === "dado_ausente") tape.reasons.set(min, reason);
}

/** Algum minuto de [a, b] dentro de paralisação? */
export const haltIn = (tape, a, b) => tape.halts.some(([x, y]) => x <= b && y >= a);

/**
 * Os n minutos de relógio ANTERIORES ao minuto `min` (min−n … min−1). { ok, bars, missing, why }:
 * why = "inicio_sessao" (a janela cairia no pré: não é falta de dado, a regra ainda não é elegível),
 * "dado_faltante" (minuto sem candle) ou "paralisacao". ok só com todos presentes.
 */
export function windowBefore(tape, min, n) {
  const a = min - n;
  if (a < 1) return { ok: false, bars: [], missing: [], why: "inicio_sessao" };
  const bars = [];
  const missing = [];
  for (let m = a; m < min; m++) {
    const k = tape.bars.get(m);
    if (k) bars.push(k);
    else missing.push(m);
  }
  if (haltIn(tape, a, min - 1)) return { ok: false, bars, missing, why: "paralisacao" };
  if (missing.length) return { ok: false, bars, missing, why: "dado_faltante" };
  return { ok: true, bars, missing, why: null };
}

export const maxHigh = (bars) => bars.reduce((a, k) => Math.max(a, k.h), -Infinity);
export const minLow = (bars) => bars.reduce((a, k) => Math.min(a, k.l), Infinity);

/** Bloco de 5 min do minuto m (1..5 → 1; 6..10 → 2). O bloco k fecha no minuto 5k. */
export const blockOf = (m) => Math.ceil(m / 5);

/**
 * Candle de 5 min do bloco k agregado dos candles de 1 min da fita: { k, t, min, o, h, l, c, v, n, complete,
 * halt } ou null sem nenhum candle de 1 min. complete = os 5 presentes e sem paralisação no bloco.
 * Incompleto não cria pivô, não monta escada e não sobe protegido (quem decide é o chamador).
 */
export function fiveOf(tape, k) {
  const ks = [];
  for (let m = 5 * k - 4; m <= 5 * k; m++) {
    const b = tape.bars.get(m);
    if (b) ks.push(b);
  }
  if (!ks.length) return null;
  const halt = haltIn(tape, 5 * k - 4, 5 * k);
  return {
    k,
    t: tOfMinute(5 * k, tape.ses),
    min: 5 * k,
    o: ks[0].o,
    h: maxHigh(ks),
    l: minLow(ks),
    c: ks.at(-1).c,
    v: ks.reduce((a, b) => a + b.v, 0),
    n: ks.length,
    complete: ks.length === 5 && !halt,
    halt,
  };
}

/** ATR de Wilder (n) de uma lista de candles { h, l, c } em ordem (reaproveita atrOf do app). null = indisponível. */
export function atrList(list, n = IX_CFG.atrN) {
  if (list.length < 2) return null;
  return atrOf({ h: list.map((k) => k.h), l: list.map((k) => k.l), c: list.map((k) => k.c) }, n);
}

/**
 * ATR de 1 min até o minuto `min` (inclusive), só pregão regular de hoje. Candles faltantes são pulados (o TR usa o
 * fechamento do candle presente anterior) [NE: a spec não diz como tratar buraco no ATR]; gap = houve buraco.
 */
export function atr1m(tape, min, n = IX_CFG.atrN) {
  const list = [];
  let gap = false;
  for (let m = 1; m <= min; m++) {
    const k = tape.bars.get(m);
    if (k) list.push(k);
    else if (list.length) gap = true;
  }
  return { atr: atrList(list, n), gap };
}

/**
 * Arredonda para BAIXO ao tick (stop simulado). A tolerância de 1e-9 evita que 23,97 vire 23,96 por erro de
 * ponto flutuante; o resultado volta com as casas do tick.
 */
export function floorTick(x, tick = IX_CFG.tick) {
  const dec = Math.max(0, Math.round(-Math.log10(tick)));
  return +(Math.floor(x / tick + 1e-9) * tick).toFixed(dec);
}
export function ceilTick(x, tick = IX_CFG.tick) {
  const dec = Math.max(0, Math.round(-Math.log10(tick)));
  return +(Math.ceil(x / tick - 1e-9) * tick).toFixed(dec);
}

/**
 * Cobertura até o minuto `upTo`: { expected, valid, pct, reasons: { sem_negocio, dado_ausente, desconhecido } }.
 * Os sinais bloqueados por janela_incompleta são contados pelo motor (CoverageLog).
 */
export function coverage(tape, upTo = tape.last) {
  const reasons = { sem_negocio: 0, dado_ausente: 0, desconhecido: 0 };
  let valid = 0;
  for (let m = 1; m <= upTo; m++) {
    if (tape.bars.has(m)) valid++;
    else reasons[tape.reasons.get(m) ?? "desconhecido"]++;
  }
  return { expected: upTo, valid, pct: upTo ? valid / upTo : null, reasons };
}

/** Evento padrão dos logs: { mod, var, kind, t, min, flags, ...campos }. */
export function mkEvent(mod, variant, kind, t, min, fields = {}, flags = []) {
  return { mod, var: variant, kind, t, min, ...fields, flags: [...new Set(flags)] };
}
