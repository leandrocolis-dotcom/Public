// MTFA: score, alinhamento, cenário, VWAP, RVOL, IFR por faixa, níveis, qualidade, simulador, subjacente, alertas.
import { describe, expect, it } from "vitest";
import {
  alignment,
  dayMarks,
  dirScore,
  mtfaEvents,
  priceMap,
  riskSim,
  rsiZone,
  rvolBand,
  rvolCum,
  scenario,
  scoreBand,
  setupQuality,
  signalOf,
  tradeStats,
  underlyingCtx,
  vwapOf,
} from "../assets/mtfa.js";

describe("score direcional", () => {
  it("exemplo do pedido: +12,5 − 15 − 17,5 − 10 = −30", () => {
    const r = dirScore({ m60: 0.5, m30: -0.5, m5: -0.5, m1: -1 });
    expect(r.score).toBe(-30);
    expect(scoreBand(r.score)).toBe("sell");
  });
  it("faixas nos limites", () => {
    expect(scoreBand(60)).toBe("strongBuy");
    expect(scoreBand(59.9)).toBe("buy");
    expect(scoreBand(20)).toBe("buy");
    expect(scoreBand(19.9)).toBe("neutral");
    expect(scoreBand(-19.9)).toBe("neutral");
    expect(scoreBand(-20)).toBe("sell");
    expect(scoreBand(-60)).toBe("strongSell");
    expect(scoreBand(null)).toBe("na");
  });
  it("pesos editados que não somam 100: score segue em −100..+100", () => {
    const w = { m60: 100, m30: 30, m5: 35, m1: 10 };
    expect(dirScore({ m60: 1, m30: 1, m5: 1, m1: 1 }, w).score).toBe(100);
    expect(dirScore({ m60: 1, m30: 0, m5: 0, m1: 0 }, w).score).toBeCloseTo(57.1, 1);
  });
  it("tempo sem leitura fica fora; classe vem do controle das velas", () => {
    expect(dirScore({ m60: null, m30: 1, m5: 1, m1: null }).used).toBe(2);
    expect(signalOf({ ok: true, ctl: "lsell" })).toBe(-0.5);
    expect(signalOf({ ok: false })).toBeNull();
  });
});

describe("alinhamento", () => {
  it("sem direção sem dividir por zero", () => {
    const { contrib, score } = dirScore({ m60: 0, m30: 0, m5: 0, m1: 0 });
    expect(alignment(contrib, score).label).toBe("Sem direção");
  });
  it("todos comprando = forte; exemplo −30 = conflito", () => {
    const a = dirScore({ m60: 1, m30: 1, m5: 0.5, m1: 1 });
    expect(alignment(a.contrib, a.score).level).toBe("strong");
    const b = dirScore({ m60: 0.5, m30: -0.5, m5: -0.5, m1: -1 });
    const al = alignment(b.contrib, b.score);
    expect(al.pct).toBe(55); // 30 / 55
    expect(al.agree).toBe(3);
    expect(al.active).toBe(4);
  });
});

describe("cenário (tabela registrada)", () => {
  const c = (a, b, d, e) => scenario({ m60: a, m30: b, m5: d, m1: e }).id;
  it("as 5 linhas do pedido", () => {
    expect(c(1, 1, -1, -1)).toBe("pullback");
    expect(c(-1, -1, 1, 1)).toBe("bounce");
    expect(c(1, 1, 1, 1)).toBe("alignUp");
    expect(c(0, 0, -1, -1)).toBe("shortDn");
    expect(c(1, -1, 1, -1)).toBe("conflict");
  });
});

// velas sintéticas de 5 min: 2 dias anteriores + hoje
const day = (t) => (t < 200 ? "2026-12-10" : t < 400 ? "2026-12-11" : "2026-12-14");
const minOf = (t) => 570 + (t % 200);
function mk() {
  const cd = { t: [], o: [], h: [], l: [], c: [], v: [], s: [], prov: [] };
  for (const base of [0, 200, 400])
    for (let k = 0; k < 6; k++) {
      const t = base + k * 5;
      cd.t.push(t);
      cd.o.push(10);
      cd.h.push(11);
      cd.l.push(9);
      cd.c.push(10 + (base === 400 ? k * 0.1 : 0));
      cd.v.push(base === 400 ? 200 : 100);
      cd.s.push("reg");
      cd.prov.push(false);
    }
  return cd;
}

describe("VWAP, RVOL e marcos", () => {
  it("VWAP do dia só com velas de hoje", () => {
    const v = vwapOf(mk(), { dayOf: day, day: "2026-12-14", px: 10.5, atr: 0.5 });
    expect(v.w).toBeCloseTo((10 + 10.1 + 10.2 + 10.3 + 10.4 + 10.5) / 6 / 3 + 20 / 3, 6);
    expect(v.above).toBe(true);
    expect(v.slope).toBe(1);
  });
  it("RVOL = 2x (200 contra 100 até o mesmo minuto); N/D com < 2 dias", () => {
    expect(rvolCum(mk(), { dayOf: day, minOf, day: "2026-12-14", minNow: 590 })).toBe(2);
    expect(rvolCum(mk(), { dayOf: day, minOf, day: "2026-12-11", minNow: 590 })).toBeNull();
    expect(rvolBand(2)).toBe("excepcional");
    expect(rvolBand(0.69)).toBe("baixo");
    expect(rvolBand(null)).toBe("N/D");
  });
  it("abertura, fechamento anterior, gap e faixa de abertura em formação", () => {
    const m = dayMarks(mk(), { dayOf: day, minOf, day: "2026-12-14", minNow: 580 });
    expect(m.open).toBe(10);
    expect(m.prevClose).toBe(10);
    expect(m.gap).toBe(0);
    expect(m.or15.forming).toBe(true);
    expect(m.or5.forming).toBe(false);
  });
});

describe("IFR por faixa", () => {
  it("limites", () => {
    expect(rsiZone(70).id).toBe("ib");
    expect(rsiZone(60).id).toBe("fb");
    expect(rsiZone(55).id).toBe("pb");
    expect(rsiZone(50).id).toBe("eq");
    expect(rsiZone(45).id).toBe("ps");
    expect(rsiZone(40).id).toBe("fs");
    expect(rsiZone(30).id).toBe("is");
  });
});

describe("mapa de níveis", () => {
  it("agrupa níveis próximos e mede distância em ATR", () => {
    const m = priceMap({ frames: {}, px: 10, atr: 0.2, vwap: { w: 10.4, ext: false }, marks: { open: 10.41, prevClose: 9.5 } }); // prettier-ignore
    expect(m.length).toBe(2);
    expect(m[0].srcs).toEqual(["abertura", "VWAP"]);
    expect(m[1].atr).toBeCloseTo(-2.5, 6);
  });
});

describe("qualidade e simulador", () => {
  it("sem ATR ou R/R = indeterminada; ausente não pontua", () => {
    const q = setupQuality({ side: 1, align: { pct: 100 }, score: 80, reads: {}, vwap: null, rvol: null, sig: {}, rr: null, atr: null }); // prettier-ignore
    expect(q.missing).toBe(true);
    expect(q.f.volume).toBe(0);
    expect(q.f.alinhamento).toBe(20);
  });
  it("compra: risco 0,5 → 20 ações com 1% de 1.000; níveis inválidos recusados", () => {
    const r = riskSim({
      side: "long",
      entry: 10,
      stop: 9.5,
      target: 11,
      capital: 1000,
      riskPct: 1,
    });
    expect(r.qty).toBe(20);
    expect(r.rr).toBe(2);
    expect(riskSim({ side: "long", entry: 10, stop: 10.5, target: 11 }).err).toBeTruthy();
    expect(riskSim({ side: "short", entry: 10, stop: 10.5, target: 9, capital: 1000, riskPct: 1 }).qty).toBe(20); // prettier-ignore
  });
});

describe("subjacente, alertas e backtest", () => {
  it("SOXS inverte o sinal do subjacente; VIX conta ao contrário", () => {
    const up = { SOXX: 1, SMH: 1, QQQ: 1 };
    expect(underlyingCtx("SOXL", (s) => up[s]).net).toBe(1);
    expect(underlyingCtx("SOXS", (s) => up[s]).net).toBe(-1);
    expect(underlyingCtx("TQQQ", (s) => ({ QQQ: 1, "^VIX": 1 })[s]).net).toBe(0);
    expect(underlyingCtx("AAPL", () => 1)).toBeNull();
  });
  it("eventos só na mudança de estado", () => {
    const a = { band: "neutral", vwapAbove: false, px: 9.9, res: 10, sup: 9 };
    const b = { band: "buy", vwapAbove: true, px: 10.1, res: 10, sup: 9 };
    expect(mtfaEvents(a, b).map((e) => e.kind)).toEqual(["viés", "VWAP", "rompimento"]);
    expect(mtfaEvents(b, b)).toEqual([]);
  });
  it("métricas: acerto, expectância, profit factor e queda máxima", () => {
    const s = tradeStats([1, -0.5, 2, -1]);
    expect(s.hit).toBe(0.5);
    expect(s.exp).toBe(0.375);
    expect(s.pf).toBe(2);
    expect(s.maxDD).toBe(-1);
  });
});
