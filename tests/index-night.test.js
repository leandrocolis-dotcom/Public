import { describe, expect, it } from "vitest";
import {
  barBeta,
  estSession,
  fillEstRsi,
  inNight,
  withFutureNight,
  withNightEstimate,
} from "../assets/index-night.js";
import { addPrint } from "../assets/night-trail.js";
import { intradaySeries } from "../assets/asset-pop.js";

// segunda 14/12/2026 em NY (UTC−5): 15:58 e 15:59 = últimas barras do índice
const NY = -18000;
const at = (iso) => Date.parse(iso) / 1000;
const idx = {
  symbol: "^NDX",
  gmtoffset: NY,
  bars: {
    t: [at("2026-12-14T20:58:00Z"), at("2026-12-14T20:59:00Z")],
    o: [100, 100],
    h: [100, 100],
    l: [100, 100],
    c: [100, 100],
    v: [0, 0],
    s: ["reg", "reg"],
  },
};
// futuro com base de +1% sobre o índice: 101 no fechamento, sobe 1% à noite (meio do pregão fica fora)
const fut = {
  gmtoffset: NY,
  bars: {
    t: [
      "2026-12-14T18:00:00Z",
      "2026-12-14T20:59:00Z",
      "2026-12-14T23:00:00Z",
      "2026-12-15T07:59:00Z",
    ].map(at),
    c: [99, 101, 101.505, 102.01],
  },
};

describe("noite do índice pelo futuro", () => {
  it("sessão pelo horário de NY; fim de semana fica fora", () => {
    expect(estSession(at("2026-12-15T07:00:00Z"), NY)).toBe("pre"); // 2:00 NY
    expect(estSession(at("2026-12-14T23:00:00Z"), NY)).toBe("post"); // 18:00 NY
    expect(estSession(at("2026-12-14T18:00:00Z"), NY)).toBe(null); // 13:00 NY = pregão
    expect(estSession(at("2026-12-13T23:30:00Z"), NY)).toBe(null); // domingo 18:30 NY
  });

  it("preenche o vão depois do fechamento, tirando a base (âncora = fechamento do índice)", () => {
    const m = withFutureNight(idx, fut, null, "NQ=F");
    expect(m.est).toBe("NQ=F");
    expect(m.bars.t).toHaveLength(4);
    expect(m.bars.s).toEqual(["reg", "reg", "post", "pre"]);
    expect(m.bars.c[2]).toBeCloseTo(100.5, 6);
    expect(m.bars.c[3]).toBeCloseTo(101, 6);
  });

  it("último vão ancorado no preço grande estimado pelo futuro (fim da linha = cotação)", () => {
    const live = { p: 100.8, t: at("2026-12-15T07:59:30Z"), offSrc: "fut", offFut: "NQ=F" };
    const m = withFutureNight(idx, fut, live, "NQ=F");
    expect(m.bars.c.at(-1)).toBeCloseTo(100.8, 6);
    // cotação que não veio do futuro: âncora volta ao fechamento
    const m2 = withFutureNight(idx, fut, { ...live, offSrc: "post" }, "NQ=F");
    expect(m2.bars.c.at(-1)).toBeCloseTo(101, 6);
  });

  it("sem futuro (ou sem barra perto do fechamento) devolve o índice como está", () => {
    expect(withFutureNight(idx, null)).toBe(idx);
    const longe = { gmtoffset: NY, bars: { t: [at("2026-12-14T19:00:00Z"), at("2026-12-15T07:00:00Z")], c: [1, 2] } }; // prettier-ignore
    expect(withFutureNight(idx, longe, null, "NQ=F")).toBe(idx);
  });

  it("1D de madrugada: o gráfico segue do fechamento até agora, sem 'noite' no ponto ao vivo", () => {
    const m = withFutureNight(idx, fut, null, "NQ=F");
    const live = { p: 101.2, pc: 100, t: at("2026-12-15T08:05:00Z") };
    const s = intradaySeries(m, 1, live, at("2026-12-15T08:05:00Z"));
    expect(s.t[0]).toBe(at("2026-12-14T23:00:00Z")); // pós da véspera (estimado)
    expect(s.sess).toEqual(["post", "pre", "pre"]);
    expect(s.close.at(-1)).toBe(101.2);
  });
});

describe("noite de ação/ETF (20h–4h NY) pelos negócios noturnos + futuro", () => {
  const eq = {
    symbol: "SOXL",
    gmtoffset: NY,
    bars: {
      t: [at("2026-12-15T00:55:00Z"), at("2026-12-15T09:00:00Z")], // 19:55 NY (pós) e 4:00 NY (pré)
      o: [30, 31],
      h: [30, 31],
      l: [30, 31],
      c: [30, 31],
      v: [0, 0],
      s: ["post", "pre"],
    },
  };
  const nq = {
    gmtoffset: NY,
    bars: {
      t: [
        "2026-12-15T00:55:00Z",
        "2026-12-15T02:00:00Z",
        "2026-12-15T05:00:00Z",
        "2026-12-15T07:00:00Z",
      ].map(at),
      c: [100, 101, 99, 100],
    },
  };

  it("inNight: 20h–24h dom–qui, 0h–4h seg–sex", () => {
    expect(inNight(at("2026-12-15T02:00:00Z"), NY)).toBe(true); // seg 21h
    expect(inNight(at("2026-12-15T08:00:00Z"), NY)).toBe(true); // ter 3h
    expect(inNight(at("2026-12-15T09:30:00Z"), NY)).toBe(false); // ter 4h30
    expect(inNight(at("2026-12-12T02:00:00Z"), NY)).toBe(false); // sexta 21h
  });

  it("passa EXATAMENTE pelos preços reais (pós, negócio da noite, pré) e segue o futuro × k entre eles", () => {
    const m = withNightEstimate(eq, nq, 3, [[at("2026-12-15T05:00:00Z"), 29]]);
    expect(m.nightEst).toBe("fut");
    const c = (iso) => m.bars.c[m.bars.t.indexOf(at(iso))];
    expect(c("2026-12-15T00:55:00Z")).toBe(30);
    expect(c("2026-12-15T05:00:00Z")).toBeCloseTo(29, 9); // negócio real
    expect(c("2026-12-15T09:00:00Z")).toBe(31);
    // 21h: futuro +1% × 3 = +3% sobre 30 = 30,9, mais a correção em reta até o ponto real
    const raw = 30 * 1.03;
    const resid5 = 29 - 30 * (1 + 3 * -0.01);
    const w = (at("2026-12-15T02:00:00Z") - at("2026-12-15T00:55:00Z")) / (at("2026-12-15T05:00:00Z") - at("2026-12-15T00:55:00Z")); // prettier-ignore
    expect(c("2026-12-15T02:00:00Z")).toBeCloseTo(raw + w * resid5, 9);
    expect(m.bars.s.filter((x) => x === "night")).toHaveLength(3);
  });

  it("sem futuro: só os pontos reais da noite; sem nada, devolve como está", () => {
    const m = withNightEstimate(eq, null, 1, [[at("2026-12-15T05:00:00Z"), 29]]);
    expect(m.nightEst).toBe("real");
    expect(m.bars.c).toEqual([30, 29, 31]);
    expect(withNightEstimate({ ...eq, bars: { ...eq.bars, t: [eq.bars.t[0]], c: [30], s: ["post"] } }, null, 1, [])).toBeTruthy(); // prettier-ignore
  });

  it("trilha: grava só preço novo (ou a cada 5 min) e esquece o que tem mais de 14 h", () => {
    let tr = addPrint({}, "SOXL", 1000, 30);
    tr = addPrint(tr, "SOXL", 1060, 30); // igual e < 5 min: não grava
    tr = addPrint(tr, "SOXL", 1120, 30.5);
    expect(tr.SOXL).toEqual([
      [1000, 30],
      [1120, 30.5],
    ]);
    tr = addPrint(tr, "TQQQ", 1000 + 15 * 3600, 50, 1000 + 15 * 3600);
    expect(tr.SOXL).toBeUndefined();
    expect(tr.TQQQ).toHaveLength(1);
  });
});

describe("beta do ativo contra o futuro nas barras do pregão", () => {
  it("ativo que anda 3x o futuro dá k = 3 e r = 1; menos de 30 pares = null", () => {
    const t = Array.from({ length: 40 }, (_, i) => 1000 + i * 300);
    const fc = t.map((_, i) => 100 * (1 + 0.001 * Math.sin(i)));
    const ac = [50];
    for (let i = 1; i < t.length; i++) ac.push(ac[i - 1] * (1 + 3 * (fc[i] / fc[i - 1] - 1)));
    const b = barBeta({ bars: { t, c: ac } }, { bars: { t, c: fc } });
    expect(b.k).toBeCloseTo(3, 9);
    expect(b.r).toBeCloseTo(1, 9);
    expect(
      barBeta({ bars: { t: t.slice(0, 10), c: ac.slice(0, 10) } }, { bars: { t, c: fc } }),
    ).toBeNull();
  });
});

describe("IFR nas barras estimadas", () => {
  it("completa só onde o motor não tem valor e a barra é estimada; mantém prov", () => {
    const eng = [55, null, null, 60];
    eng.prov = [null, null, null, 61];
    const out = fillEstRsi(eng, [50, 51, 52, 53], [0, 1, 0, 0]);
    expect([...out]).toEqual([55, 51, null, 60]);
    expect(out.prov).toEqual(eng.prov);
    expect(fillEstRsi(eng, [1, 2, 3, 4], [0, 0, 0, 0])).toBe(eng);
  });
});
