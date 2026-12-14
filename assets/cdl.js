// Padrões de vela no padrão da TA-Lib (14/12/2026, pedido do usuário: "ler e identificar padrões de vela nos ativos
// da carteira; a base teórica deve estar nas skills"). A skill `ta-lib` lista os 61 CDL*; as regras abaixo são o
// porte fiel do código C oficial da TA-Lib (BSD, github.com/TA-Lib/ta-lib, src/ta_func/ta_CDL*.c) com os
// parâmetros padrão de ta_global.c (CandleSettings) e conferidas barra a barra contra o pacote TA-Lib 0.6.8
// (tests/fixtures/cdl-talib.json). Só DESCRIÇÃO: padrões foram reprovados como previsão
// (docs/ESTUDO-CANDLES-REVERSAO.md); nada aqui vira compra/venda, nota ou aviso.
//
// Velas k = { o, h, l, c } (arrays). Média de referência de um ajuste na vela j = fator × média da faixa (corpo,
// máxima−mínima ou sombras÷2) das `period` velas ANTERIORES a j (j−period … j−1); period 0 = a própria vela j.

const S = Object.freeze({
  BodyLong: { t: "body", p: 10, f: 1 },
  BodyVeryLong: { t: "body", p: 10, f: 3 },
  BodyShort: { t: "body", p: 10, f: 1 },
  BodyDoji: { t: "hl", p: 10, f: 0.1 },
  ShadowLong: { t: "body", p: 0, f: 1 },
  ShadowVeryLong: { t: "body", p: 0, f: 2 },
  ShadowShort: { t: "shadows", p: 10, f: 1 },
  ShadowVeryShort: { t: "hl", p: 10, f: 0.1 },
  Near: { t: "hl", p: 5, f: 0.2 },
  Far: { t: "hl", p: 5, f: 0.6 },
  Equal: { t: "hl", p: 5, f: 0.05 },
});
export const CDL_SETTINGS = S;

const body = (k, j) => Math.abs(k.c[j] - k.o[j]);
const hl = (k, j) => k.h[j] - k.l[j];
const upS = (k, j) => k.h[j] - Math.max(k.c[j], k.o[j]);
const loS = (k, j) => Math.min(k.c[j], k.o[j]) - k.l[j];
const white = (k, j) => k.c[j] >= k.o[j];
const color = (k, j) => (white(k, j) ? 1 : -1);
const RNG = { body, hl, shadows: (k, j) => upS(k, j) + loS(k, j) };

/** Média de referência do ajuste `set` na vela j (null se não há velas anteriores suficientes). */
export function avg(k, set, j, type = set.t) {
  const r = RNG[type];
  if (!set.p) return set.f * r(k, j);
  if (j - set.p < 0) return null;
  let s = 0;
  for (let q = j - set.p; q < j; q++) s += r(k, q);
  return (set.f * s) / set.p / (type === "shadows" ? 2 : 1);
}
// comparação com média ausente = falso (TA-Lib devolve 0 antes do lookback)
const lt = (x, a) => a != null && x < a;
const le = (x, a) => a != null && x <= a;
const gt = (x, a) => a != null && x > a;
const gapUp = (k, a, b) => Math.min(k.o[a], k.c[a]) > Math.max(k.o[b], k.c[b]); // corpo a acima do corpo b
const gapDn = (k, a, b) => Math.max(k.o[a], k.c[a]) < Math.min(k.o[b], k.c[b]);

/** Cada padrão: (k, i) → −100 | −80 | 0 | 80 | 100 (sinal = lado; 80 = versão menos estrita, como na TA-Lib). */
export const CDL = {
  doji: (k, i) => (le(body(k, i), avg(k, S.BodyDoji, i)) ? 100 : 0),
  dragonfly: (k, i) =>
    le(body(k, i), avg(k, S.BodyDoji, i)) &&
    lt(upS(k, i), avg(k, S.ShadowVeryShort, i)) &&
    gt(loS(k, i), avg(k, S.ShadowVeryShort, i))
      ? 100
      : 0,
  gravestone: (k, i) =>
    le(body(k, i), avg(k, S.BodyDoji, i)) &&
    lt(loS(k, i), avg(k, S.ShadowVeryShort, i)) &&
    gt(upS(k, i), avg(k, S.ShadowVeryShort, i))
      ? 100
      : 0,
  longLeggedDoji: (k, i) =>
    le(body(k, i), avg(k, S.BodyDoji, i)) &&
    (gt(loS(k, i), avg(k, S.ShadowLong, i)) || gt(upS(k, i), avg(k, S.ShadowLong, i)))
      ? 100
      : 0,
  rickshaw: (k, i) => {
    if (!le(body(k, i), avg(k, S.BodyDoji, i))) return 0;
    const n = avg(k, S.Near, i);
    if (n == null) return 0;
    const mid = k.l[i] + hl(k, i) / 2;
    return gt(loS(k, i), avg(k, S.ShadowLong, i)) &&
      gt(upS(k, i), avg(k, S.ShadowLong, i)) &&
      (k.o[i] <= mid + n || k.c[i] <= mid + n) &&
      (k.o[i] >= mid - n || k.c[i] >= mid - n)
      ? 100
      : 0;
  },
  takuri: (k, i) =>
    le(body(k, i), avg(k, S.BodyDoji, i)) &&
    lt(upS(k, i), avg(k, S.ShadowVeryShort, i)) &&
    gt(loS(k, i), avg(k, S.ShadowVeryLong, i))
      ? 100
      : 0,
  hammer: (k, i) => {
    const n = avg(k, S.Near, i - 1);
    return lt(body(k, i), avg(k, S.BodyShort, i)) &&
      gt(loS(k, i), avg(k, S.ShadowLong, i)) &&
      lt(upS(k, i), avg(k, S.ShadowVeryShort, i)) &&
      n != null &&
      (k.c[i] <= k.l[i - 1] + n || k.o[i] <= k.l[i - 1] + n)
      ? 100
      : 0;
  },
  hangingMan: (k, i) => {
    const n = avg(k, S.Near, i - 1);
    return lt(body(k, i), avg(k, S.BodyShort, i)) &&
      gt(loS(k, i), avg(k, S.ShadowLong, i)) &&
      lt(upS(k, i), avg(k, S.ShadowVeryShort, i)) &&
      n != null &&
      k.c[i] >= k.h[i - 1] - n &&
      k.o[i] >= k.h[i - 1] - n
      ? -100
      : 0;
  },
  invertedHammer: (k, i) =>
    gapDn(k, i, i - 1) &&
    lt(body(k, i), avg(k, S.BodyShort, i)) &&
    gt(upS(k, i), avg(k, S.ShadowLong, i)) &&
    lt(loS(k, i), avg(k, S.ShadowVeryShort, i))
      ? 100
      : 0,
  shootingStar: (k, i) =>
    gapUp(k, i, i - 1) &&
    lt(body(k, i), avg(k, S.BodyShort, i)) &&
    gt(upS(k, i), avg(k, S.ShadowLong, i)) &&
    lt(loS(k, i), avg(k, S.ShadowVeryShort, i))
      ? -100
      : 0,
  engulfing: (k, i) => {
    const { o, c } = k;
    const up =
      white(k, i) &&
      !white(k, i - 1) &&
      ((c[i] >= o[i - 1] && o[i] < c[i - 1]) || (c[i] > o[i - 1] && o[i] <= c[i - 1]));
    const dn =
      !white(k, i) &&
      white(k, i - 1) &&
      ((o[i] >= c[i - 1] && c[i] < o[i - 1]) || (o[i] > c[i - 1] && c[i] <= o[i - 1]));
    if (!up && !dn) return 0;
    return color(k, i) * (o[i] !== c[i - 1] && c[i] !== o[i - 1] ? 100 : 80);
  },
  harami: (k, i) => haramiOf(k, i, avg(k, S.BodyShort, i), le),
  haramiCross: (k, i) => haramiOf(k, i, avg(k, S.BodyDoji, i), le),
  piercing: (k, i) =>
    !white(k, i - 1) &&
    white(k, i) &&
    k.o[i] < k.l[i - 1] &&
    gt(body(k, i - 1), avg(k, S.BodyLong, i - 1)) &&
    gt(body(k, i), avg(k, S.BodyLong, i)) &&
    k.c[i] < k.o[i - 1] &&
    k.c[i] > k.c[i - 1] + body(k, i - 1) * 0.5
      ? 100
      : 0,
  darkCloud: (k, i) =>
    white(k, i - 1) &&
    !white(k, i) &&
    k.o[i] > k.h[i - 1] &&
    gt(body(k, i - 1), avg(k, S.BodyLong, i - 1)) &&
    k.c[i] > k.o[i - 1] &&
    k.c[i] < k.c[i - 1] - body(k, i - 1) * 0.5
      ? -100
      : 0,
  dojiStar: (k, i) => {
    if (!gt(body(k, i - 1), avg(k, S.BodyLong, i - 1)) || !le(body(k, i), avg(k, S.BodyDoji, i)))
      return 0;
    const w = white(k, i - 1);
    return (w && gapUp(k, i, i - 1)) || (!w && gapDn(k, i, i - 1)) ? -color(k, i - 1) * 100 : 0;
  },
  morningStar: (k, i) => starOf(k, i, 1, false),
  eveningStar: (k, i) => starOf(k, i, -1, false),
  morningDojiStar: (k, i) => starOf(k, i, 1, true),
  eveningDojiStar: (k, i) => starOf(k, i, -1, true),
  abandonedBaby: (k, i) => {
    if (i < 2) return 0;
    const top = k.l[i - 1] > k.h[i - 2] && k.h[i] < k.l[i - 1] && white(k, i - 2) && !white(k, i);
    const bot = k.h[i - 1] < k.l[i - 2] && k.l[i] > k.h[i - 1] && !white(k, i - 2) && white(k, i);
    if (!top && !bot) return 0;
    const pen = body(k, i - 2) * 0.3;
    const close = top ? k.c[i] < k.c[i - 2] - pen : k.c[i] > k.c[i - 2] + pen;
    return gt(body(k, i - 2), avg(k, S.BodyLong, i - 2)) &&
      le(body(k, i - 1), avg(k, S.BodyDoji, i - 1)) &&
      gt(body(k, i), avg(k, S.BodyShort, i)) &&
      close
      ? color(k, i) * 100
      : 0;
  },
  threeInside: (k, i) => {
    if (i < 2) return 0;
    const { o, c } = k;
    const inside =
      Math.max(o[i - 1], c[i - 1]) < Math.max(o[i - 2], c[i - 2]) &&
      Math.min(o[i - 1], c[i - 1]) > Math.min(o[i - 2], c[i - 2]);
    const third = white(k, i - 2)
      ? !white(k, i) && c[i] < o[i - 2]
      : white(k, i) && c[i] > o[i - 2];
    return inside &&
      third &&
      gt(body(k, i - 2), avg(k, S.BodyLong, i - 2)) &&
      le(body(k, i - 1), avg(k, S.BodyShort, i - 1))
      ? -color(k, i - 2) * 100
      : 0;
  },
  threeOutside: (k, i) => {
    if (i < 2) return 0;
    const { o, c } = k;
    const up = white(k, i - 1) && !white(k, i - 2) && c[i - 1] > o[i - 2] && o[i - 1] < c[i - 2] && c[i] > c[i - 1]; // prettier-ignore
    const dn = !white(k, i - 1) && white(k, i - 2) && o[i - 1] > c[i - 2] && c[i - 1] < o[i - 2] && c[i] < c[i - 1]; // prettier-ignore
    return up || dn ? color(k, i - 1) * 100 : 0;
  },
  threeWhiteSoldiers: (k, i) => {
    if (i < 2 || !(white(k, i - 2) && white(k, i - 1) && white(k, i))) return 0;
    const { o, c } = k;
    const vs = (j) => lt(upS(k, j), avg(k, S.ShadowVeryShort, j));
    const near = (j) => avg(k, S.Near, j);
    const far = (j) => avg(k, S.Far, j);
    if ([near(i - 2), near(i - 1), far(i - 2), far(i - 1)].some((x) => x == null)) return 0;
    return vs(i - 2) &&
      vs(i - 1) &&
      vs(i) &&
      c[i] > c[i - 1] &&
      c[i - 1] > c[i - 2] &&
      o[i - 1] > o[i - 2] &&
      o[i - 1] <= c[i - 2] + near(i - 2) &&
      o[i] > o[i - 1] &&
      o[i] <= c[i - 1] + near(i - 1) &&
      body(k, i - 1) > body(k, i - 2) - far(i - 2) &&
      body(k, i) > body(k, i - 1) - far(i - 1) &&
      gt(body(k, i), avg(k, S.BodyShort, i))
      ? 100
      : 0;
  },
  threeBlackCrows: (k, i) => {
    if (i < 3 || !(white(k, i - 3) && !white(k, i - 2) && !white(k, i - 1) && !white(k, i)))
      return 0;
    const { o, c, h } = k;
    const vs = (j) => lt(loS(k, j), avg(k, S.ShadowVeryShort, j));
    return o[i - 1] < o[i - 2] &&
      o[i - 1] > c[i - 2] &&
      o[i] < o[i - 1] &&
      o[i] > c[i - 1] &&
      h[i - 3] > c[i - 2] &&
      c[i - 2] > c[i - 1] &&
      c[i - 1] > c[i] &&
      vs(i - 2) &&
      vs(i - 1) &&
      vs(i)
      ? -100
      : 0;
  },
  beltHold: (k, i) => {
    if (!gt(body(k, i), avg(k, S.BodyLong, i))) return 0;
    const vs = avg(k, S.ShadowVeryShort, i);
    return (white(k, i) && lt(loS(k, i), vs)) || (!white(k, i) && lt(upS(k, i), vs)) ? color(k, i) * 100 : 0; // prettier-ignore
  },
  kicking: (k, i) => {
    if (white(k, i - 1) === white(k, i)) return 0;
    const gap = white(k, i - 1) ? k.h[i] < k.l[i - 1] : k.l[i] > k.h[i - 1];
    const maru = (j) =>
      gt(body(k, j), avg(k, S.BodyLong, j)) &&
      lt(upS(k, j), avg(k, S.ShadowVeryShort, j)) &&
      lt(loS(k, j), avg(k, S.ShadowVeryShort, j));
    return gap && maru(i - 1) && maru(i) ? color(k, i) * 100 : 0;
  },
  marubozu: (k, i) =>
    gt(body(k, i), avg(k, S.BodyLong, i)) &&
    lt(upS(k, i), avg(k, S.ShadowVeryShort, i)) &&
    lt(loS(k, i), avg(k, S.ShadowVeryShort, i))
      ? color(k, i) * 100
      : 0,
  spinningTop: (k, i) =>
    upS(k, i) > body(k, i) && loS(k, i) > body(k, i) && lt(body(k, i), avg(k, S.BodyShort, i))
      ? color(k, i) * 100
      : 0,
  highWave: (k, i) =>
    lt(body(k, i), avg(k, S.BodyShort, i)) &&
    gt(upS(k, i), avg(k, S.ShadowVeryLong, i)) &&
    gt(loS(k, i), avg(k, S.ShadowVeryLong, i))
      ? color(k, i) * 100
      : 0,
  riseFall3Methods: (k, i) => {
    if (i < 4) return 0;
    const { o, c, h, l } = k;
    const w1 = white(k, i - 4);
    if (!(w1 !== white(k, i - 3) && white(k, i - 3) === white(k, i - 2) && white(k, i - 2) === white(k, i - 1))) return 0; // prettier-ignore
    if (white(k, i - 1) === white(k, i)) return 0;
    const holds = [i - 3, i - 2, i - 1].every(
      (j) => (o[j] < h[i - 4] || c[j] < h[i - 4]) && (o[j] > l[i - 4] || c[j] > l[i - 4]),
    );
    const seq = w1 ? c[i - 2] < c[i - 3] && c[i - 1] < c[i - 2] : c[i - 3] < c[i - 2] && c[i - 2] < c[i - 1]; // prettier-ignore
    const fifth = w1 ? o[i] > c[i - 1] && c[i] > c[i - 4] : c[i - 1] > o[i] && c[i - 4] > c[i];
    return holds &&
      seq &&
      fifth &&
      gt(body(k, i - 4), avg(k, S.BodyLong, i - 4)) &&
      [i - 3, i - 2, i - 1].every((j) => lt(body(k, j), avg(k, S.BodyShort, j))) &&
      gt(body(k, i), avg(k, S.BodyLong, i))
      ? (w1 ? 1 : -1) * 100
      : 0;
  },
  tasukiGap: (k, i) => {
    if (i < 2) return 0;
    const { o, c } = k;
    const near = avg(k, S.Near, i - 1);
    const same = near != null && Math.abs(body(k, i - 1) - body(k, i)) < near;
    if (gapUp(k, i - 1, i - 2) && white(k, i - 1) && !white(k, i))
      return o[i] < c[i - 1] && o[i] > o[i - 1] && c[i] < o[i - 1] && c[i] > c[i - 2] && c[i] > o[i - 2] && same ? 100 : 0; // prettier-ignore
    if (gapDn(k, i - 1, i - 2) && !white(k, i - 1) && white(k, i))
      return o[i] < o[i - 1] && o[i] > c[i - 1] && c[i] > o[i - 1] && c[i] < c[i - 2] && c[i] < o[i - 2] && same ? -100 : 0; // prettier-ignore
    return 0;
  },
};

function haramiOf(k, i, short2, cmp) {
  if (!gt(body(k, i - 1), avg(k, S.BodyLong, i - 1)) || !cmp(body(k, i), short2)) return 0;
  const hi1 = Math.max(k.o[i - 1], k.c[i - 1]);
  const lo1 = Math.min(k.o[i - 1], k.c[i - 1]);
  const hi2 = Math.max(k.o[i], k.c[i]);
  const lo2 = Math.min(k.o[i], k.c[i]);
  const s = -color(k, i - 1);
  if (hi2 < hi1 && lo2 > lo1) return s * 100;
  if (hi2 <= hi1 && lo2 >= lo1) return s * 80;
  return 0;
}

function starOf(k, i, side, doji) {
  if (i < 2) return 0;
  const { c } = k;
  const first = side > 0 ? !white(k, i - 2) : white(k, i - 2);
  const third = side > 0 ? white(k, i) : !white(k, i);
  const gap = side > 0 ? gapDn(k, i - 1, i - 2) : gapUp(k, i - 1, i - 2);
  if (!(first && third && gap)) return 0;
  const pen = body(k, i - 2) * 0.3;
  const close = side > 0 ? c[i] > c[i - 2] + pen : c[i] < c[i - 2] - pen;
  const mid = doji ? le(body(k, i - 1), avg(k, S.BodyDoji, i - 1)) : le(body(k, i - 1), avg(k, S.BodyShort, i - 1)); // prettier-ignore
  return close &&
    gt(body(k, i - 2), avg(k, S.BodyLong, i - 2)) &&
    mid &&
    gt(body(k, i), avg(k, S.BodyShort, i))
    ? side * 100
    : 0;
}

/** Nome na tela (português) e nome TA-Lib de cada padrão; `bars` = velas que o padrão usa. */
export const CDL_INFO = {
  doji: { name: "Doji", ta: "CDLDOJI", bars: 1, neutral: true },
  dragonfly: { name: "Doji libélula", ta: "CDLDRAGONFLYDOJI", bars: 1, neutral: true },
  gravestone: { name: "Doji lápide", ta: "CDLGRAVESTONEDOJI", bars: 1, neutral: true },
  longLeggedDoji: { name: "Doji pernas longas", ta: "CDLLONGLEGGEDDOJI", bars: 1, neutral: true },
  rickshaw: { name: "Doji riquixá", ta: "CDLRICKSHAWMAN", bars: 1, neutral: true },
  takuri: { name: "Takuri", ta: "CDLTAKURI", bars: 1, neutral: true },
  hammer: { name: "Martelo", ta: "CDLHAMMER", bars: 2 },
  hangingMan: { name: "Enforcado", ta: "CDLHANGINGMAN", bars: 2 },
  invertedHammer: { name: "Martelo invertido", ta: "CDLINVERTEDHAMMER", bars: 2 },
  shootingStar: { name: "Estrela cadente", ta: "CDLSHOOTINGSTAR", bars: 2 },
  engulfing: { name: "Engolfo", ta: "CDLENGULFING", bars: 2 },
  harami: { name: "Harami", ta: "CDLHARAMI", bars: 2 },
  haramiCross: { name: "Harami cruz", ta: "CDLHARAMICROSS", bars: 2 },
  piercing: { name: "Linha de perfuração", ta: "CDLPIERCING", bars: 2 },
  darkCloud: { name: "Nuvem negra", ta: "CDLDARKCLOUDCOVER", bars: 2 },
  dojiStar: { name: "Estrela doji", ta: "CDLDOJISTAR", bars: 2 },
  morningStar: { name: "Estrela da manhã", ta: "CDLMORNINGSTAR", bars: 3 },
  eveningStar: { name: "Estrela da noite", ta: "CDLEVENINGSTAR", bars: 3 },
  morningDojiStar: { name: "Estrela doji da manhã", ta: "CDLMORNINGDOJISTAR", bars: 3 },
  eveningDojiStar: { name: "Estrela doji da noite", ta: "CDLEVENINGDOJISTAR", bars: 3 },
  abandonedBaby: { name: "Bebê abandonado", ta: "CDLABANDONEDBABY", bars: 3 },
  threeInside: { name: "Três de dentro", ta: "CDL3INSIDE", bars: 3 },
  threeOutside: { name: "Três de fora", ta: "CDL3OUTSIDE", bars: 3 },
  threeWhiteSoldiers: { name: "Três soldados brancos", ta: "CDL3WHITESOLDIERS", bars: 3 },
  threeBlackCrows: { name: "Três corvos negros", ta: "CDL3BLACKCROWS", bars: 4 },
  beltHold: { name: "Cinturão (belt hold)", ta: "CDLBELTHOLD", bars: 1 },
  kicking: { name: "Chute (kicking)", ta: "CDLKICKING", bars: 2 },
  marubozu: { name: "Marubozu", ta: "CDLMARUBOZU", bars: 1 },
  spinningTop: { name: "Pião", ta: "CDLSPINNINGTOP", bars: 1, neutral: true },
  highWave: { name: "Onda alta", ta: "CDLHIGHWAVE", bars: 1, neutral: true },
  riseFall3Methods: { name: "Três métodos", ta: "CDLRISEFALL3METHODS", bars: 5 },
  tasukiGap: { name: "Tasuki gap", ta: "CDLTASUKIGAP", bars: 3 },
};

// mais específico primeiro (doji libélula antes de doji; três de fora antes de engolfo …)
const ORDER = ["abandonedBaby", "morningDojiStar", "eveningDojiStar", "morningStar", "eveningStar", "riseFall3Methods", "threeWhiteSoldiers", "threeBlackCrows", "threeOutside", "threeInside", "tasukiGap", "kicking", "piercing", "darkCloud", "engulfing", "haramiCross", "harami", "dojiStar", "hammer", "hangingMan", "invertedHammer", "shootingStar", "beltHold", "marubozu", "takuri", "dragonfly", "gravestone", "rickshaw", "longLeggedDoji", "highWave", "spinningTop", "doji"]; // prettier-ignore
const MASK = { dragonfly: ["doji"], gravestone: ["doji"], longLeggedDoji: ["doji"], rickshaw: ["doji", "longLeggedDoji"], takuri: ["doji", "dragonfly"], haramiCross: ["harami", "doji"], morningDojiStar: ["morningStar"], eveningDojiStar: ["eveningStar"], threeOutside: [], highWave: ["spinningTop"], kicking: ["marubozu"] }; // prettier-ignore

/**
 * Padrões TA-Lib que TERMINAM na vela i (só velas fechadas devem ser passadas). Devolve
 * [{ id, name, ta, dir (−1/0/+1), strict (100 = completo, 80 = com uma ponta igual) }], do mais específico ao mais
 * genérico, sem repetir o genérico quando o específico já aparece (doji libélula esconde "doji").
 */
export function cdlAt(k, i) {
  if (!(i >= 1) || i >= k.c.length) return [];
  const hit = [];
  for (const id of ORDER) {
    const v = CDL[id](k, i);
    if (v) hit.push({ id, v });
  }
  const hidden = new Set(hit.flatMap((x) => MASK[x.id] ?? []));
  return hit
    .filter((x) => !hidden.has(x.id))
    .map(({ id, v }) => ({
      id,
      name: CDL_INFO[id].name,
      ta: CDL_INFO[id].ta,
      dir: CDL_INFO[id].neutral ? 0 : Math.sign(v),
      strict: Math.abs(v),
    }));
}
