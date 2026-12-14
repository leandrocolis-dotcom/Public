// Velas (candles) da janela do ativo, pelas regras padrão de OHLC. Contas puras (testadas em tests/candles.test.js);
// o desenho no Chart.js fica em candlePlugin (fim do arquivo).
//
// Regras:
// - corpo = abertura → fechamento; pavio = mínima → máxima; sempre mín ≤ min(abertura, fechamento) ≤ max(...) ≤ máx;
// - alta = fechamento > abertura (verde), baixa = fechamento < abertura (vermelho), empate = doji (cor neutra);
// - agregar barras: abertura = a 1ª, máxima = a maior, mínima = a menor, fechamento = a última, volume = soma;
//   nunca junta barras de sessões diferentes (pré, pregão, pós, noite) nem de dias diferentes;
// - abertura que a fonte não deu (nula ou ≤ 0) = fechamento da barra anterior (sem anterior: o próprio fechamento);
// - barra em formação (o período ainda não fechou) = provisória: desenhada vazada, muda até fechar;
// - vela diária só do pregão regular: preço de pré/pós/noite não mexe na vela do dia.

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const pos = (x) => fin(x) && x > 0;

/** Uma vela coerente a partir de valores da fonte (ou null sem fechamento válido). prevC = fechamento anterior. */
export function cleanBar(o, h, l, c, prevC = null) {
  if (!pos(c)) return null;
  const oo = pos(o) ? o : pos(prevC) ? prevC : c;
  const hh = Math.max(pos(h) ? h : c, oo, c);
  const ll = Math.min(pos(l) ? l : c, oo, c);
  return { o: oo, h: hh, l: ll, c };
}

/** Alta ("up"), baixa ("down") ou doji ("flat", fechamento = abertura). */
export const candleTone = (o, c) => (c > o ? "up" : c < o ? "down" : "flat");

const empty = () => ({ t: [], o: [], h: [], l: [], c: [], v: [], s: [], last: [], prov: [] });

/**
 * Velas das barras intraday b = { t, o, h, l, c, v, s? } nos índices idx (os mesmos da série de linha).
 * Devolve { t, o, h, l, c, v, s, last (t da última barra nativa da vela), prov }.
 */
export function barsToCandles(b, idx) {
  const out = empty();
  for (const i of idx ?? []) {
    const k = cleanBar(b.o?.[i], b.h?.[i], b.l?.[i], b.c?.[i], out.c.at(-1));
    if (!k) continue;
    out.t.push(b.t[i]);
    out.o.push(k.o);
    out.h.push(k.h);
    out.l.push(k.l);
    out.c.push(k.c);
    out.v.push(fin(b.v?.[i]) && b.v[i] > 0 ? b.v[i] : 0);
    out.s.push(b.s?.[i] ?? "reg");
    out.last.push(b.t[i]);
    out.prov.push(false);
  }
  return out;
}

/**
 * Agrupa velas em períodos de `span` segundos alinhados ao relógio da bolsa (gmt = deslocamento em s), sem juntar
 * sessões nem dias. t de cada vela = início do período. regAnchor (s depois da meia-noite local) = início das velas
 * do pregão regular: 9h30 nas ações/ETFs dos EUA (a vela de 60 min vai de 9h30 a 10h30, como no padrão do mercado);
 * 0 = alinhado à hora cheia (futuros, moedas, cripto). Com 15 e 30 min as duas âncoras dão o mesmo resultado.
 */
export function aggregate(cd, span, gmt = 0, regAnchor = 0) {
  const out = empty();
  let key = null;
  for (let i = 0; i < cd.t.length; i++) {
    const off = cd.s[i] === "reg" ? regAnchor : 0;
    const slot = Math.floor((cd.t[i] + gmt - off) / span);
    const k = `${slot}|${cd.s[i]}`;
    if (k !== key) {
      key = k;
      out.t.push(slot * span + off - gmt);
      out.o.push(cd.o[i]);
      out.h.push(cd.h[i]);
      out.l.push(cd.l[i]);
      out.c.push(cd.c[i]);
      out.v.push(cd.v[i]);
      out.s.push(cd.s[i]);
      out.last.push(cd.last[i]);
      out.prov.push(!!cd.prov[i]);
    } else {
      const j = out.t.length - 1;
      out.h[j] = Math.max(out.h[j], cd.h[i]);
      out.l[j] = Math.min(out.l[j], cd.l[i]);
      out.c[j] = cd.c[i];
      out.v[j] += cd.v[i];
      out.last[j] = cd.last[i];
      out.prov[j] = out.prov[j] || !!cd.prov[i];
    }
  }
  return out;
}

/**
 * Preço ao vivo na última vela intraday. live = { p, t, s } (s = sessão do preço). Dentro do período da última
 * vela (mesma sessão): fecha nela e estica máxima/mínima. Depois dele: vela nova em formação (abertura = último
 * fechamento, a abertura real do período não chega com uma cotação só). step = duração da barra (s).
 */
export function withLiveBar(cd, live, step, gmt = 0) {
  if (!pos(live?.p) || !fin(live?.t) || !cd.t.length) return cd;
  const out = { ...cd, t: [...cd.t], o: [...cd.o], h: [...cd.h], l: [...cd.l], c: [...cd.c], v: [...cd.v], s: [...cd.s], last: [...cd.last], prov: [...cd.prov] }; // prettier-ignore
  const j = out.t.length - 1;
  const ses = live.s ?? out.s[j];
  if (live.t < out.t[j]) return cd;
  if (live.t < out.t[j] + step && ses === out.s[j]) {
    out.c[j] = live.p;
    out.h[j] = Math.max(out.h[j], live.p);
    out.l[j] = Math.min(out.l[j], live.p);
    out.last[j] = Math.max(out.last[j], live.t);
    return out;
  }
  const start = Math.floor((live.t + gmt) / step) * step - gmt;
  const o = out.c[j];
  out.t.push(start);
  out.o.push(o);
  out.h.push(Math.max(o, live.p));
  out.l.push(Math.min(o, live.p));
  out.c.push(live.p);
  out.v.push(0);
  out.s.push(ses);
  out.last.push(live.t);
  out.prov.push(true);
  return out;
}

/** Marca como provisória a última vela cujo período ainda não fechou (nowS em s). */
export function markForming(cd, step, nowS) {
  const j = cd.t.length - 1;
  if (j < 0 || !(nowS < cd.t[j] + step)) return cd;
  const prov = [...cd.prov];
  prov[j] = true;
  return { ...cd, prov };
}

/** Velas diárias da série { dates, open?, high?, low?, close, vol? } (sem OHLC = null: o gráfico fica em linha). */
export function dailyCandles(d) {
  if (!d?.dates?.length || !d.open?.length || !d.high?.length || !d.low?.length) return null;
  const out = { dates: [], o: [], h: [], l: [], c: [], v: [], prov: [] };
  for (let i = 0; i < d.dates.length; i++) {
    const k = cleanBar(d.open[i], d.high[i], d.low[i], d.close[i], out.c.at(-1));
    if (!k) continue;
    out.dates.push(d.dates[i]);
    out.o.push(k.o);
    out.h.push(k.h);
    out.l.push(k.l);
    out.c.push(k.c);
    out.v.push(fin(d.vol?.[i]) ? d.vol[i] : 0);
    out.prov.push(false);
  }
  return out.dates.length ? out : null;
}

/** Data (AAAA-MM-DD) no fuso de Nova York de um instante em s. */
export const nyDate = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(t * 1000)); // prettier-ignore

/**
 * Vela de hoje pela cotação REGULAR q = { p, t, dh, dl } (preço do pregão; pré/pós/noite não entram na vela
 * diária). Mesmo dia da última vela: fechamento = preço e máxima/mínima esticadas pela faixa do dia. Dia novo: vela
 * com abertura = openHint (1ª barra do pregão, se houver) ou o último fechamento; provisória se `forming` (pregão
 * aberto). fut = futuro contínuo (XX=F), cujo pregão começa às 18h de NY da véspera. Pura.
 */
export function withLiveDay(dc, q, openHint = null, forming = true, fut = false) {
  if (!dc?.dates?.length || !pos(q?.p) || !fin(q?.t)) return dc;
  // futuro: a sessão que abre às 18h de NY é o pregão do dia seguinte (domingo à noite = segunda)
  const day = nyDate(fut ? q.t + 6 * 3600 : q.t);
  const last = dc.dates.at(-1);
  if (day < last) return dc;
  const copy = { dates: [...dc.dates], o: [...dc.o], h: [...dc.h], l: [...dc.l], c: [...dc.c], v: [...dc.v], prov: [...dc.prov] }; // prettier-ignore
  const dh = pos(q.dh) ? q.dh : q.p;
  const dl = pos(q.dl) ? q.dl : q.p;
  if (day === last) {
    const j = copy.dates.length - 1;
    copy.c[j] = q.p;
    if (!fut && pos(openHint)) {
      // a fonte às vezes repete na linha de hoje a abertura da véspera (SPY 14/12/2026: abertura 702,84 com
      // mínima 706,74, pavio falso): vale a 1ª barra do pregão; com a faixa do dia na cotação, ela manda
      copy.o[j] = openHint;
      const full = pos(q.dh) && pos(q.dl);
      copy.h[j] = Math.max(full ? q.dh : copy.h[j], openHint, q.p);
      copy.l[j] = Math.min(full ? q.dl : copy.l[j], openHint, q.p);
    } else {
      copy.h[j] = Math.max(copy.h[j], dh, q.p);
      copy.l[j] = Math.min(copy.l[j], dl, q.p);
    }
    copy.prov[j] = copy.prov[j] || !!forming; // a fonte já traz a linha de hoje: segue em formação no pregão
    return copy;
  }
  const o = pos(openHint) ? openHint : copy.c.at(-1);
  copy.dates.push(day);
  copy.o.push(o);
  copy.h.push(Math.max(o, dh, q.p));
  copy.l.push(Math.min(o, dl, q.p));
  copy.c.push(q.p);
  copy.v.push(0);
  copy.prov.push(!!forming);
  return copy;
}

/** Segunda-feira (AAAA-MM-DD) da semana de uma data. */
export function weekOf(date) {
  const d = new Date(`${String(date).slice(0, 10)}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // 0 = segunda
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

/** Velas semanais das diárias (semana de segunda a sexta). */
export const weeklyCandles = (dc) => periodCandles(dc, weekOf);

/** Mês (AAAA-MM) de uma data. */
export const monthOf = (date) => String(date).slice(0, 7);

/**
 * Velas semanais (segunda a sexta) ou mensais das diárias: abertura do 1º pregão, máxima/mínima do período,
 * fechamento do último, volume somado. dates = 1º pregão de cada período; lastIdx = índice diário do último pregão.
 */
export function periodCandles(dc, keyOf) {
  const out = { dates: [], o: [], h: [], l: [], c: [], v: [], prov: [], lastIdx: [] };
  let key = null;
  for (let i = 0; i < (dc?.dates?.length ?? 0); i++) {
    const k = keyOf(dc.dates[i]);
    if (k !== key) {
      key = k;
      out.dates.push(dc.dates[i]);
      out.o.push(dc.o[i]);
      out.h.push(dc.h[i]);
      out.l.push(dc.l[i]);
      out.c.push(dc.c[i]);
      out.v.push(dc.v[i]);
      out.prov.push(!!dc.prov[i]);
      out.lastIdx.push(i);
    } else {
      const j = out.dates.length - 1;
      out.h[j] = Math.max(out.h[j], dc.h[i]);
      out.l[j] = Math.min(out.l[j], dc.l[i]);
      out.c[j] = dc.c[i];
      out.v[j] += dc.v[i];
      out.prov[j] = out.prov[j] || !!dc.prov[i];
      out.lastIdx[j] = i;
    }
  }
  return out;
}

/** Largura do corpo em px para o espaço entre velas (≈ 70% do passo, entre 1 e 18 px). */
export const bodyWidth = (slot) => {
  // ímpar: corpo centrado no pavio de 1 px, em pixel inteiro (nítido); com 4 px de espaço já tem 3 px de corpo
  const w = Math.max(1, Math.min(17, Math.floor(slot * 0.75)));
  return w % 2 ? w : w - 1;
};

/** Texto do balão de uma vela (O/M/m/F e variação sobre a abertura). fmt = formatador de número. */
export function candleTip(k, fmt, pctFmt) {
  if (!k || !pos(k.c)) return [];
  const ch = pos(k.o) ? k.c / k.o - 1 : null;
  return [
    `Abertura ${fmt(k.o)}`,
    `Máxima ${fmt(k.h)}`,
    `Mínima ${fmt(k.l)}`,
    `Fechamento ${fmt(k.c)}${ch == null ? "" : ` (${pctFmt(ch)} na vela)`}`,
    ...(k.prov ? ["Vela em formação (provisória)"] : []),
  ];
}

/**
 * Plugin do Chart.js que desenha as velas atrás das linhas (médias, Bollinger, referência). get() devolve
 * { o, h, l, c, s, prov, fade(i) } alinhados aos rótulos do eixo X; colors() = { up, down, flat }.
 * Pré/pós/noite com 55% de opacidade; vela provisória vazada.
 */
export function candlePlugin(get, colors) {
  return {
    id: "candles",
    beforeDatasetsDraw(chart) {
      const k = get();
      const { x: sx, y: sy } = chart.scales;
      const a = chart.chartArea;
      if (!k?.c?.length || !sx || !sy || !a) return;
      const col = colors();
      const lo = Math.max(0, Math.floor(sx.min ?? 0));
      const hi = Math.min(k.c.length - 1, Math.ceil(sx.max ?? k.c.length - 1));
      const count = Math.max(1, hi - lo + 1);
      const slot = (a.right - a.left) / count;
      const w = bodyWidth(slot);
      const c = chart.ctx;
      c.save();
      c.beginPath();
      c.rect(a.left, a.top, a.right - a.left, a.bottom - a.top);
      c.clip();
      for (let i = lo; i <= hi; i++) {
        if (!pos(k.c[i])) continue;
        const tone = candleTone(k.o[i], k.c[i]);
        const color = col[tone];
        const ext = k.s && k.s[i] && k.s[i] !== "reg";
        c.globalAlpha = k.fade?.(i) ? 0.22 : ext ? 0.55 : 1;
        // corpo inteiro dentro da área (a 1ª e a última vela não saem cortadas pela borda)
        const x = Math.min(Math.max(Math.round(sx.getPixelForValue(i)), Math.ceil(a.left) + (w - 1) / 2), Math.floor(a.right) - (w + 1) / 2); // prettier-ignore
        const yo = sy.getPixelForValue(k.o[i]);
        const yc = sy.getPixelForValue(k.c[i]);
        const top = Math.min(yo, yc);
        const hgt = Math.max(1, Math.abs(yc - yo));
        c.strokeStyle = color;
        c.fillStyle = color;
        c.lineWidth = 1;
        // pavio (máxima → mínima), em meio pixel para ficar nítido
        c.beginPath();
        c.moveTo(x + 0.5, sy.getPixelForValue(k.h[i]));
        c.lineTo(x + 0.5, sy.getPixelForValue(k.l[i]));
        c.stroke();
        const left = x - (w - 1) / 2;
        if (k.prov?.[i] && w >= 3) {
          c.fillStyle = col.bg ?? "transparent";
          c.fillRect(left, top, w, hgt);
          c.strokeRect(left + 0.5, top + 0.5, Math.max(1, w - 1), Math.max(1, hgt - 1));
        } else c.fillRect(left, top, w, hgt);
      }
      c.globalAlpha = 1;
      c.restore();
    },
  };
}

/**
 * Tempo de vela de uma janela de período: o 1º de `frames` ([chave, nº de velas]) em que cada vela ganha pelo
 * menos minSlot px na largura `width`; nenhum cabe = o último (o mais longo).
 */
export function pickFrame(frames, width, minSlot = 2) {
  for (const [k, n] of frames) if (n > 0 && width / n >= minSlot) return k;
  return frames.at(-1)?.[0] ?? null;
}

/** Valores de uma série (srcT → srcV) no instante de cada vela (último ponto com t ≤ alvo). Pura. */
export function sampleAt(times, srcT, srcV) {
  const out = [];
  let j = 0;
  for (const t of times) {
    while (j + 1 < srcT.length && srcT[j + 1] <= t) j++;
    out.push(srcT.length && srcT[j] <= t ? (srcV[j] ?? null) : null);
  }
  return out;
}
