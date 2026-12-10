import { describe, expect, it } from "vitest";
import { regPart, resample, rsiFramesOf, tailInfo, withTail } from "../assets/rsi-calc.js";

// NY no inverno: gmtoffset −5 h. Dia 0 do epoch "local" = 1970-01-01; barras de 5 min.
const G = -5 * 3600;
const at = (day, min) => day * 86400 + min * 60 - G;

/** Barras de 5 min de `from` a `to` (minutos NY) num dia, com sessão pela hora. */
function day(d, from, to, p0, step = 0.1) {
  const b = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
  let p = p0;
  for (let m = from; m < to; m += 5) {
    p += Math.sin(m / 17) * step;
    b.t.push(at(d, m));
    b.o.push(p);
    b.h.push(p + 0.05);
    b.l.push(p - 0.05);
    b.c.push(p);
    b.v.push(1000);
    b.s.push(m < 570 ? "pre" : m >= 960 ? "post" : "reg");
  }
  return b;
}
const cat = (...xs) => {
  const o = { g: G };
  for (const k of ["t", "o", "h", "l", "c", "v", "s"]) o[k] = xs.flatMap((x) => x[k]);
  return o;
};

// 5 pregões de 4:00 a 20:00, o último encerrado às 20:00 (pós completo)
const bars = cat(...[1, 2, 3, 4, 5].map((d) => day(d, 240, 1200, 100 + d)));

describe("IFR com pré e pós (10/12/2026)", () => {
  it("regPart = só o regular; withTail = regular + pós/pré depois do último pregão", () => {
    const r = regPart(bars);
    expect(new Set(r.s)).toEqual(new Set(["reg"]));
    expect(r.t.length).toBe(5 * 78);
    const w = withTail(bars);
    expect(w.t.length).toBe(5 * 78 + 48); // pós do último dia (16h–20h = 48 barras)
    expect(w.s.at(-1)).toBe("post");
    expect(tailInfo(bars)).toMatchObject({ ses: "post", n: 48 });
    expect(tailInfo(regPart(bars))).toBeNull();
  });

  it("no pregão o resultado é o mesmo de antes (pré/pós fora da conta)", () => {
    const nowS = at(5, 1200);
    const a = rsiFramesOf(bars, null, nowS, { regular: false });
    const old = rsiFramesOf(regPart(bars), null, nowS, { regular: false });
    expect(a.m5.value).toBe(old.m5.value);
    expect(a.m60.value).toBe(old.m60.value);
  });

  it("fora do pregão o IFR anda com o preço do pós", () => {
    const nowS = at(5, 1200);
    const up = cat(bars);
    // pós do último dia sobe forte: o IFR de 5 min com a cauda tem de ficar acima do só-regular
    const k = up.s.indexOf("post", up.s.lastIndexOf("reg") - 1);
    for (let i = k, p = up.c[k - 1]; i < up.t.length; i++) up.c[i] = p += 0.2;
    const reg = rsiFramesOf(up, null, nowS, { regular: false });
    const ext = rsiFramesOf(up, null, nowS, { regular: false, ext: true });
    expect(ext.m5.value).toBeGreaterThan(90);
    expect(ext.m5.value).not.toBe(reg.m5.value);
    expect(ext.m5.last).toBeGreaterThan(reg.m5.last);
  });

  it("barras de 15/60 min do pós começam às 16h e não se juntam com o regular", () => {
    const x = resample(withTail(bars), 60);
    const mins = x.t.map((t) => Math.floor(((t + G) % 86400) / 60));
    expect(mins.slice(-4)).toEqual([960, 1020, 1080, 1140]); // 16h, 17h, 18h, 19h
    expect(mins.at(-5)).toBe(930); // última do regular 15h30–16h (meia barra)
    const pre = resample({ ...day(6, 240, 570, 105), g: G }, 60);
    const pm = pre.t.map((t) => Math.floor(((t + G) % 86400) / 60));
    expect(pm.at(-1)).toBe(510); // pré alinhado para trás a partir das 9h30: 8h30–9h30
    expect(pre.end.at(-1)).toBe(at(6, 570));
  });

  it("série sem marca de sessão (win=rsi antigo) segue igual", () => {
    const old = regPart(bars);
    delete old.s;
    expect(withTail(old)).toBe(old);
    expect(regPart(old)).toBe(old);
  });
});
