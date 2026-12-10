import { describe, expect, it } from "vitest";
import { nextSessSel, selReturn, sessReturns, sessSpan } from "../assets/sess-window.js";

// 1D: pós da véspera, pré, pregão, pós de hoje (+ ponto ao vivo da noite)
const sess = ["post", "post", "pre", "pre", "reg", "reg", "reg", "post", "night"];
const close = [101, 102, 103, 104, 105, 106, 110, 111, 99];

describe("janelas de sessão do 1D", () => {
  it("seleção: só combinações contínuas", () => {
    expect(nextSessSel([], "pre")).toEqual(["pre"]);
    expect(nextSessSel(["pre"], "reg")).toEqual(["pre", "reg"]);
    expect(nextSessSel(["reg"], "post")).toEqual(["reg", "post"]);
    expect(nextSessSel(["pre"], "post")).toEqual(["post"]); // pré + pós não
    expect(nextSessSel(["pre", "reg"], "post")).toEqual(["post"]); // os três não
    expect(nextSessSel(["pre", "reg"], "pre")).toEqual(["reg"]);
  });

  it("recorte: trecho mais recente, sem o pós da véspera", () => {
    expect(sessSpan(sess, ["pre"])).toEqual({ min: 2, max: 3 });
    expect(sessSpan(sess, ["pre", "reg"])).toEqual({ min: 2, max: 6 });
    expect(sessSpan(sess, ["reg", "post"])).toEqual({ min: 4, max: 8 });
    expect(sessSpan(sess, [])).toBe(null);
  });

  it("rentabilidade: pré e pregão contra o fechamento anterior, pós contra o fechamento de hoje", () => {
    const r = sessReturns(close, sess, 100);
    expect(r.pre).toBeCloseTo(0.04, 6);
    expect(r.reg).toBeCloseTo(0.1, 6);
    expect(r.post).toBeCloseTo(99 / 110 - 1, 6); // ponto da noite conta como pós
    expect(selReturn(r, ["reg", "post"])).toBeCloseTo(-0.01, 6);
    expect(selReturn(r, ["pre", "reg"])).toBeCloseTo(0.1, 6);
  });

  it("no pré, sem pregão ainda: pós e combinação com pós vazios", () => {
    const r = sessReturns([101, 103], ["post", "pre"], 100);
    expect(r.pre).toBeCloseTo(0.03, 6);
    expect(r.reg).toBe(null);
    expect(r.post).toBe(null);
  });
});
