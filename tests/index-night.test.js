import { describe, expect, it } from "vitest";
import { estSession, withFutureNight } from "../assets/index-night.js";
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
