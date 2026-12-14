// Velas (candles) da janela do ativo: regras padrão de OHLC conferidas contra o pandas.
// tests/fixtures/ohlc-resample.json foi gerado com pandas 3.0.5 (groupby por semana W-FRI sobre data/hist/SPY.csv;
// 5 min sintéticos de 2 pregões com pré/pós agrupados em 15 e 30 min por relógio e sessão; first/max/min/last/sum).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  aggregate,
  barsToCandles,
  bodyWidth,
  candlePlugin,
  candleTip,
  candleTone,
  cleanBar,
  dailyCandles,
  markForming,
  monthOf,
  periodCandles,
  nyDate,
  pickFrame,
  sampleAt,
  weekOf,
  weeklyCandles,
  withLiveBar,
  withLiveDay,
} from "../assets/candles.js";
import { parseChart, withRolledOhlc } from "../api/history.js";
import { intradaySeries } from "../assets/asset-pop.js";

const REF = JSON.parse(readFileSync(new URL("./fixtures/ohlc-resample.json", import.meta.url)));
const close = (a, b) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 8));

describe("regras da vela", () => {
  it("cor: alta, baixa e doji", () => {
    expect(candleTone(10, 11)).toBe("up");
    expect(candleTone(11, 10)).toBe("down");
    expect(candleTone(10, 10)).toBe("flat");
  });
  it("sempre mínima ≤ corpo ≤ máxima; abertura faltando = fechamento anterior", () => {
    expect(cleanBar(10, 9, 11, 10.5)).toEqual({ o: 10, h: 10.5, l: 10, c: 10.5 }); // fonte com h/l trocados
    expect(cleanBar(null, 12, 9, 11, 10)).toEqual({ o: 10, h: 12, l: 9, c: 11 });
    expect(cleanBar(0, null, null, 11)).toEqual({ o: 11, h: 11, l: 11, c: 11 });
    expect(cleanBar(10, 12, 9, null)).toBeNull();
    expect(cleanBar(10, 12, 0, 11)).toEqual({ o: 10, h: 12, l: 10, c: 11 }); // mínima 0 não vira pavio até zero
  });
  it("largura do corpo ímpar, entre 1 e 17 px", () => {
    expect(bodyWidth(0.4)).toBe(1);
    expect(bodyWidth(10)).toBe(7);
    expect(bodyWidth(100)).toBe(17);
    expect(bodyWidth(4)).toBe(3);
    expect(bodyWidth(2)).toBe(1);
  });
  it("balão com abertura, máxima, mínima, fechamento e vela em formação", () => {
    const f = (x) => x.toFixed(2);
    const p = (x) => `${(x * 100).toFixed(2)}%`;
    expect(candleTip({ o: 10, h: 12, l: 9, c: 11, prov: true }, f, p)).toEqual([
      "Abertura 10.00",
      "Máxima 12.00",
      "Mínima 9.00",
      "Fechamento 11.00 (10.00% na vela)",
      "Vela em formação (provisória)",
    ]);
  });
});

describe("agregação = pandas (first/max/min/last/sum)", () => {
  const b = REF.bars;
  const cd = barsToCandles(
    b,
    b.t.map((_, i) => i),
  );
  for (const span of [15, 30])
    it(`5 min → ${span} min por relógio, sem juntar sessões`, () => {
      const r = REF[`m${span}`];
      const a = aggregate(cd, span * 60, b.gmt);
      expect(a.t).toEqual(r.t);
      expect(a.s).toEqual(r.s);
      close(a.o, r.o);
      close(a.h, r.h);
      close(a.l, r.l);
      close(a.c, r.c);
      close(a.v, r.v);
    });
  it("5 min → 60 min: pregão a partir das 9h30, pré e pós na hora cheia", () => {
    const r = REF.m60;
    const a = aggregate(cd, 3600, b.gmt, 570 * 60);
    expect(a.t).toEqual(r.t);
    expect(a.s).toEqual(r.s);
    close(a.o, r.o);
    close(a.h, r.h);
    close(a.l, r.l);
    close(a.c, r.c);
    close(a.v, r.v);
    const hm = a.t.filter((_, i) => a.s[i] === "reg").map((t) => new Date((t + b.gmt) * 1000).toISOString().slice(11, 16)); // prettier-ignore
    expect(hm.slice(0, 2)).toEqual(["09:30", "10:30"]);
    expect(hm.at(-1)).toBe("15:30"); // última vela do pregão: 15h30–16h (meia hora)
  });
  it("âncora 9h30 não muda 15 e 30 min", () => {
    expect(aggregate(cd, 1800, b.gmt, 570 * 60)).toEqual(aggregate(cd, 1800, b.gmt));
    expect(aggregate(cd, 900, b.gmt, 570 * 60)).toEqual(aggregate(cd, 900, b.gmt));
  });
  it("diária → mensal", () => {
    const d = REF.daily;
    const dc = dailyCandles({
      dates: d.dates,
      open: d.o,
      high: d.h,
      low: d.l,
      close: d.c,
      vol: d.v,
    });
    const m = periodCandles(dc, monthOf);
    const r = REF.monthly;
    expect(m.dates).toEqual(r.dates);
    close(m.o, r.o);
    close(m.h, r.h);
    close(m.l, r.l);
    close(m.c, r.c);
    close(m.v, r.v);
  });
  it("30 min do pregão começam às 9h30 (alinhado ao relógio da bolsa)", () => {
    const a = aggregate(cd, 1800, b.gmt);
    const hm = a.t.filter((_, i) => a.s[i] === "reg").map((t) => new Date((t + b.gmt) * 1000).toISOString().slice(11, 16)); // prettier-ignore
    expect(hm[0]).toBe("09:30");
    expect(hm.at(-1)).toBe("15:30");
  });
  it("diária → semanal (segunda a sexta)", () => {
    const d = REF.daily;
    const dc = dailyCandles({
      dates: d.dates,
      open: d.o,
      high: d.h,
      low: d.l,
      close: d.c,
      vol: d.v,
    });
    const w = weeklyCandles(dc);
    const r = REF.weekly;
    expect(w.dates).toEqual(r.dates);
    close(w.o, r.o);
    close(w.h, r.h);
    close(w.l, r.l);
    close(w.c, r.c);
    close(w.v, r.v);
    // último pregão de cada semana aponta para a data diária certa
    w.lastIdx.forEach((i, k) => expect(dc.c[i]).toBe(w.c[k]));
  });
  it("semana começa na segunda", () => {
    expect(weekOf("2026-12-14")).toBe("2026-12-14"); // segunda
    expect(weekOf("2026-12-18")).toBe("2026-12-14"); // sexta
    expect(weekOf("2026-12-20")).toBe("2026-12-14"); // domingo
  });
});

describe("vela em formação e preço ao vivo", () => {
  const cd = barsToCandles({ t: [0, 300], o: [10, 11], h: [11, 12], l: [9, 10], c: [11, 11.5], v: [5, 6], s: ["reg", "reg"] }, [0, 1]); // prettier-ignore
  it("preço dentro do período da última vela: fecha nela e estica a máxima", () => {
    const x = withLiveBar(cd, { p: 12.5, t: 420, s: "reg" }, 300);
    expect(x.c).toEqual([11, 12.5]);
    expect(x.h).toEqual([11, 12.5]);
    expect(x.l).toEqual([9, 10]);
    expect(cd.c).toEqual([11, 11.5]); // não altera a entrada
  });
  it("preço depois do período: vela nova provisória com abertura = último fechamento", () => {
    const x = withLiveBar(cd, { p: 11, t: 905, s: "reg" }, 300);
    expect(x.t.at(-1)).toBe(900);
    expect([x.o.at(-1), x.h.at(-1), x.l.at(-1), x.c.at(-1)]).toEqual([11.5, 11.5, 11, 11]);
    expect(x.prov.at(-1)).toBe(true);
  });
  it("preço de outra sessão (noite) abre vela própria", () => {
    const x = withLiveBar(cd, { p: 12, t: 400, s: "night" }, 300);
    expect(x.s.at(-1)).toBe("night");
    expect(x.c.length).toBe(3);
  });
  it("só a vela cujo período não fechou fica provisória", () => {
    expect(markForming(cd, 300, 599).prov).toEqual([false, true]);
    expect(markForming(cd, 300, 600).prov).toEqual([false, false]);
  });
});

describe("vela diária de hoje (só o pregão regular)", () => {
  const dc = dailyCandles({ dates: ["2026-12-10", "2026-12-11"], open: [10, 11], high: [11, 12], low: [9, 10], close: [10.5, 11.5] }); // prettier-ignore
  const t11 = Date.parse("2026-12-11T15:00:00-05:00") / 1000;
  const t14 = Date.parse("2026-12-14T11:00:00-05:00") / 1000;
  it("mesmo dia: fechamento = preço, faixa do dia estica máxima/mínima", () => {
    const x = withLiveDay(dc, { p: 12.4, t: t11, dh: 12.6, dl: 9.8 });
    expect([x.o[1], x.h[1], x.l[1], x.c[1]]).toEqual([11, 12.6, 9.8, 12.4]);
  });
  it("dia novo com pregão aberto: vela provisória com a abertura da 1ª barra", () => {
    const x = withLiveDay(dc, { p: 11.8, t: t14, dh: 12, dl: 11.2 }, 11.3, true);
    expect(x.dates.at(-1)).toBe("2026-12-14");
    expect([x.o[2], x.h[2], x.l[2], x.c[2], x.prov[2]]).toEqual([11.3, 12, 11.2, 11.8, true]);
  });
  it("sem abertura conhecida usa o último fechamento; cotação antiga não mexe", () => {
    expect(withLiveDay(dc, { p: 11.8, t: t14 }).o[2]).toBe(11.5);
    expect(withLiveDay(dc, { p: 99, t: t11 - 86400 })).toBe(dc);
  });
  it("futuro: domingo 18h+ de NY já é o pregão de segunda", () => {
    const sun = Date.parse("2026-12-13T21:00:00-05:00") / 1000;
    expect(withLiveDay(dc, { p: 11.8, t: sun }, null, true, true).dates.at(-1)).toBe("2026-12-14");
    expect(withLiveDay(dc, { p: 11.8, t: sun }).dates.at(-1)).toBe("2026-12-13");
  });
  it("data em Nova York", () => expect(nyDate(Date.parse("2026-12-11T04:30:00Z") / 1000)).toBe("2026-12-10")); // prettier-ignore
  it("série sem OHLC não vira vela", () => {
    expect(dailyCandles({ dates: ["2026-12-10"], close: [1] })).toBeNull();
  });
});

describe("tempo da vela e leitura dos indicadores", () => {
  it("escolhe o menor tempo em que cada vela tem ≥ 2 px", () => {
    expect(
      pickFrame(
        [
          [300, 240],
          [900, 80],
          [1800, 40],
        ],
        1100,
      ),
    ).toBe(300);
    expect(
      pickFrame(
        [
          [300, 240],
          [900, 80],
          [1800, 40],
        ],
        340,
      ),
    ).toBe(900);
    expect(
      pickFrame(
        [
          [300, 2400],
          [900, 800],
          [1800, 400],
        ],
        340,
      ),
    ).toBe(1800);
  });
  it("valor no fechamento de cada vela (último ponto com t ≤ alvo)", () => {
    expect(sampleAt([5, 10, 25], [0, 5, 10, 15, 20], [1, 2, 3, 4, 5])).toEqual([2, 3, 5]);
    expect(sampleAt([-1], [0], [1])).toEqual([null]);
  });
});

describe("intradaySeries devolve os índices das barras (velas = mesmas barras da linha)", () => {
  it("idx aponta para as barras usadas", () => {
    const j = {
      gmtoffset: 0,
      bars: { t: [0, 86400, 86700], c: [1, 2, 3], s: ["reg", "reg", "reg"] },
    };
    const s = intradaySeries(j, 1, null, 86800);
    expect(s.idx).toEqual([1, 2]);
    expect(s.close).toEqual([2, 3]);
  });
});

describe("api/history com OHLC", () => {
  const chart = {
    chart: { result: [{ meta: { exchangeTimezoneName: "America/New_York" }, timestamp: [1765375800, 1765462200], // prettier-ignore
      indicators: { quote: [{ open: [100, 102], high: [104, 105], low: [99, 101], close: [102, 104], volume: [10, 20] }], adjclose: [{ adjclose: [51, 104] }] } }] }, // prettier-ignore
  };
  it("abertura/máxima/mínima na escala do fechamento ajustado", () => {
    const p = parseChart(chart, { ohlc: true });
    expect(p.close).toEqual([51, 104]);
    expect(p.open).toEqual([50, 102]);
    expect(p.high).toEqual([52, 105]);
    expect(p.low).toEqual([49.5, 101]);
  });
  it("sem ohlc a resposta fica como antes", () => {
    expect(Object.keys(parseChart(chart))).toEqual(["dates", "close", "name"]);
  });
  it("futuro rolado: OHLC da fonte do dia na escala do fechamento rolado", () => {
    const cont = { dates: ["a", "b"], close: [10, 11], open: [9, 10], high: [11, 12], low: [8, 9] };
    const k = { dates: ["b"], close: [22], open: [20], high: [24], low: [18] };
    const r = withRolledOhlc({ dates: ["a", "b"], close: [20, 22] }, cont, k);
    expect(r.open).toEqual([18, 20]);
    expect(r.high).toEqual([22, 24]);
    expect(r.low).toEqual([16, 18]);
  });
});

describe("desenho no canvas", () => {
  const calls = [];
  const ctx = new Proxy({}, { get: (_, k) => (k in ctx2 ? ctx2[k] : (...a) => calls.push([k, ...a])), set: (_, k, v) => ((ctx2[k] = v), true) }); // prettier-ignore
  const ctx2 = {};
  const chart = {
    ctx,
    chartArea: { left: 0, right: 100, top: 0, bottom: 100 },
    scales: { x: { min: 0, max: 1, getPixelForValue: (i) => 25 + i * 50 }, y: { getPixelForValue: (v) => 100 - v } }, // prettier-ignore
  };
  it("pavio da máxima à mínima e corpo da abertura ao fechamento, na cor da vela", () => {
    const k = { o: [10, 30], h: [40, 35], l: [5, 20], c: [30, 25], s: ["reg", "post"], prov: [false, true] }; // prettier-ignore
    candlePlugin(() => k, () => ({ up: "G", down: "R", flat: "N", bg: "B" })).beforeDatasetsDraw(chart); // prettier-ignore
    const moves = calls.filter((c) => c[0] === "moveTo" || c[0] === "lineTo");
    expect(moves.slice(0, 2)).toEqual([
      ["moveTo", 25.5, 60],
      ["lineTo", 25.5, 95],
    ]); // pavio 40 → 5
    const rects = calls.filter((c) => c[0] === "fillRect");
    expect(rects[0]).toEqual(["fillRect", 25 - 8, 70, 17, 20]); // corpo 30 → 10, largura 75% de 50 limitada a 17 px, centrada no pavio
    // nenhuma vela sai da área: a de x = 75 com 17 px vai até 92 ≤ 100
    expect(rects.every((r) => r[1] >= 0 && r[1] + r[3] <= 100)).toBe(true);
    expect(calls.some((c) => c[0] === "strokeRect")).toBe(true); // a 2ª (provisória) é vazada
  });
});

describe("vela na borda", () => {
  it("a última vela encostada na borda direita fica inteira dentro da área", () => {
    const calls = [];
    const ctx = new Proxy({}, { get: (_, k) => (k === "fillStyle" || k === "strokeStyle" ? "" : (...a) => calls.push([k, ...a])), set: () => true }); // prettier-ignore
    const chart = {
      ctx,
      chartArea: { left: 10, right: 110.4, top: 0, bottom: 100 },
      scales: { x: { min: 0, max: 9, getPixelForValue: (i) => 10 + i * 11.2 }, y: { getPixelForValue: (v) => 100 - v } }, // prettier-ignore
    };
    const k = {
      o: Array(10).fill(10),
      h: Array(10).fill(40),
      l: Array(10).fill(5),
      c: Array(10).fill(30),
    };
    candlePlugin(
      () => k,
      () => ({ up: "G", down: "R", flat: "N" }),
    ).beforeDatasetsDraw(chart);
    const rects = calls.filter((c) => c[0] === "fillRect");
    expect(rects.length).toBe(10);
    for (const r of rects) {
      expect(r[1]).toBeGreaterThanOrEqual(10);
      expect(r[1] + r[3]).toBeLessThanOrEqual(110);
    }
  });
});

describe("vela de hoje já na fonte", () => {
  it("no pregão a linha de hoje que já veio no histórico segue em formação; fora dele fica sólida", () => {
    const t = Date.parse("2026-12-14T11:00:00-05:00") / 1000;
    const dc = { dates: ["2026-12-11", "2026-12-14"], o: [10, 11], h: [12, 12], l: [9, 10.5], c: [11, 11.5], v: [1, 1], prov: [false, false] }; // prettier-ignore
    const on = withLiveDay(dc, { p: 11.8, t, dh: 12.1, dl: 10.4 }, null, true);
    expect(on.prov).toEqual([false, true]);
    expect(on.c.at(-1)).toBe(11.8);
    expect(on.h.at(-1)).toBe(12.1);
    expect(withLiveDay(dc, { p: 11.8, t }, null, false).prov).toEqual([false, false]);
  });
  it("abertura repetida da véspera na fonte: vale a 1ª barra do pregão e a faixa do dia (SPY 14/12/2026)", () => {
    const t = Date.parse("2026-12-14T10:00:00-05:00") / 1000;
    const src = { dates: ["2026-12-11", "2026-12-14"], open: [702.84, 702.84], high: [711.43, 710.21], low: [702.75, 706.74], close: [705.29, 710.04] }; // prettier-ignore
    const dc = dailyCandles(src);
    expect(dc.l[1]).toBe(702.84); // cleanBar estica o pavio até a abertura errada
    const x = withLiveDay(dc, { p: 710.04, t, dh: 710.21, dl: 706.74 }, 707.1, true);
    expect([x.o[1], x.h[1], x.l[1], x.c[1], x.prov[1]]).toEqual([
      707.1,
      710.21,
      706.74,
      710.04,
      true,
    ]);
    // sem a faixa do dia na cotação: abertura certa, máx/mín da fonte esticadas por ela
    const y = withLiveDay(dc, { p: 710.04, t }, 707.1, true);
    expect([y.o[1], y.h[1], y.c[1]]).toEqual([707.1, 710.21, 710.04]);
    // futuro: a abertura da fonte (sessão das 18h) fica
    expect(withLiveDay(dc, { p: 710.04, t, dh: 710.21, dl: 706.74 }, 707.1, true, true).o[1]).toBe(
      702.84,
    );
  });
});
