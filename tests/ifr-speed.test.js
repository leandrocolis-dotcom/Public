import { describe, expect, it } from "vitest";
import {
  SPD,
  SPD_V1,
  speedAt,
  speedChip,
  speedRank,
  speedRead,
  speedTip,
} from "../assets/ifr-speed.js";
import { ifrPass, normIfrF, setRng } from "../assets/ifr-filter.js";

const T0 = Date.UTC(2026, 11, 15, 14, 30) / 1000;
const ser = (n, px) => {
  const t = [...Array(n).keys()].map((i) => T0 + i * 60);
  return { t, c: t.map((_, i) => px(i)) };
};
const now = (n) => T0 + n * 60 + 5;
const exp = (pctH) => (i) => 100 * (1 + pctH / 100) ** (i / 60); // sobe pctH% por hora, sem ruído

describe("Velocidade (ranking de quem sobe mais rápido)", () => {
  it("ritmo em % por minuto confere com a conta direta; reta perfeita = regularidade 100%", () => {
    const x = speedRead(ser(100, exp(2)), now(100));
    expect(x.pctM).toBeCloseTo((1.02 ** (1 / 60) - 1) * 100, 6); // 2%/h em % por minuto
    expect(x.r2).toBeCloseTo(1, 6);
    expect(x.v).toBeCloseTo(x.pctM, 6);
    expect(x.acc).toBe(0);
  });
  it("salto único perde para subida firme de mesmo tamanho", () => {
    const firm = speedRead(ser(100, exp(2)), now(100));
    const jump = speedRead(
      ser(100, (i) => (i < 97 ? 100 : 101)),
      now(100),
    );
    expect(jump.v).toBeLessThan(jump.pctM);
    expect(firm.v).toBeCloseTo(firm.pctM, 6);
    expect(jump.r2).toBeLessThan(0.75);
  });
  it("acelerando ↑, perdendo força ↓, caindo é negativa e sem seta", () => {
    const at = (px) => speedRead(ser(100, px), now(100));
    expect(at((i) => (i < 96 ? exp(1)(i) : exp(1)(96) * 1.002 ** (i - 96))).acc).toBe(1);
    expect(at((i) => (i < 96 ? exp(3)(i) : exp(3)(96))).acc).toBe(-1);
    const dn = at(exp(-2));
    expect(dn.v).toBeLessThan(0);
    expect(dn.acc).toBe(0);
  });
  it("posição só entre os que sobem, do mais rápido ao mais lento", () => {
    const rows = [
      { sym: "A", spd: { v: 1 } },
      { sym: "B", spd: { v: 3 } },
      { sym: "C", spd: { v: -2 } },
      { sym: "D", spd: null },
      { sym: "E", spd: { v: 0.004 } }, // parado não ganha posição
    ];
    expect([...speedRank(rows)]).toEqual([["B", 1], ["A", 2]]); // prettier-ignore
    expect(speedRank([]).size).toBe(0);
  });
  it("sem barras, poucas barras, salto da noite e leitura velha (> 15 min) = sem leitura", () => {
    expect(speedRead(null, now(1))).toBe(null);
    expect(speedRead(ser(4, exp(1)), now(4))).toBe(null);
    expect(speedRead(ser(100, exp(1)), now(100) + 1000)).toBe(null);
    const s = ser(60, exp(1));
    for (let i = 0; i < 5; i++) {
      s.t.push(T0 + 15 * 3600 + i * 60);
      s.c.push(110 + i);
    }
    expect(speedAt(s.t, s.c, s.t.length - 1)).toBe(null);
  });
  it("janela curta: quem começou a andar há 8 min já lidera, e a regra de 30 min ainda não via", () => {
    const late = ser(100, (i) => (i < 92 ? 100 : 100 * 1.001 ** (i - 91))); // parado e depois 0,1%/min
    const old = ser(100, exp(1.5)); // sobe devagar há muito tempo
    expect(speedAt(late.t, late.c, 99).v).toBeGreaterThan(3 * speedAt(old.t, old.c, 99).v);
    expect(speedAt(late.t, late.c, 99, SPD_V1).r2).toBeLessThan(0.6);
  });
  it("filtro gravado em %/h (formato antigo) vira %/min uma vez só", () => {
    const old = normIfrF({ rng: { spd: [0.6, null], rank: [60, null] } });
    expect(old.rng).toEqual({ spd: [0.01, null], rank: [60, null] });
    expect(normIfrF(old).rng).toEqual(old.rng); // já convertido: não divide de novo
    expect(normIfrF(JSON.parse(JSON.stringify(setRng(old, "spd", 0, "0.05")))).rng.spd).toEqual([0.05, null]); // prettier-ignore
  });
  it("filtro por faixa: só quem anda acima do mínimo", () => {
    const f = setRng(normIfrF({}), "spd", 0, "1.5");
    expect(f.rng.spd).toEqual([1.5, null]);
    expect(ifrPass({ sym: "A", spd: { v: 2 } }, f)).toBe(true);
    expect(ifrPass({ sym: "B", spd: { v: 1 } }, f)).toBe(false);
    expect(ifrPass({ sym: "C", spd: null }, f)).toBe(false);
  });
});

describe("Ficha Velocidade na janela do ativo", () => {
  // vírgula ou ponto conforme a preferência de números: o teste aceita os dois
  const dot = (c) => ({
    ...c,
    text: c.text.replace(",", "."),
    tip: c.tip.replace(/(\d),(\d)/g, "$1.$2"),
  });
  const chip = (x, st) => dot(speedChip(x, st));
  const base = { v: 0.06, pctM: 0.08, r2: 0.75, acc: 0, x: 1.2 };
  it("texto e cor de quem sobe, cai e está parado", () => {
    expect(chip(base)).toMatchObject({ text: "+0.060%/min", tone: "pos" });
    expect(chip({ ...base, acc: 1 }).text).toBe("+0.060%/min ↑ acelerando");
    expect(chip({ ...base, acc: -1 }).text).toBe("+0.060%/min ↓ perdendo força");
    expect(chip({ ...base, v: 0.001 })).toMatchObject({ text: "+0.001%/min parado", tone: "" });
    expect(chip({ ...base, v: -0.06 }).tone).toBe("neg");
    expect(chip({ ...base, v: -0.06 }).text).toMatch(/caindo$/);
  });
  it("sem leitura diz o motivo e nunca inventa número", () => {
    expect(chip(null, "loading").text).toBe("calculando…");
    expect(chip(null, "error").tip).toMatch(/não chegaram/);
    expect(chip(null)).toMatchObject({ text: "sem leitura", tone: "" });
  });
  it("o balão é o mesmo da tabela, só sem a posição na lista", () => {
    expect(speedTip(base, 2)).toMatch(/^2º mais rápido desta lista\. Últimos 10 min/);
    expect(speedChip(base).tip).toBe(speedTip(base));
    expect(chip(base).tip).toMatch(
      /^Subindo\. Últimos 10 min: ritmo de \+0\.080% por minuto × regularidade 75% = \+0\.060\. É 1\.2x/,
    );
  });
  it("B3 (~15 min de atraso) tem prazo próprio; o padrão continua 15 min", () => {
    const s = ser(100, exp(2));
    const late = now(100) + 16 * 60;
    expect(speedRead(s, late)).toBeNull();
    expect(speedRead(s, late, null, SPD.freshBr).v).toBeCloseTo((1.02 ** (1 / 60) - 1) * 100, 6);
    expect(speedRead(s, now(100) + 30 * 60, null, SPD.freshBr)).toBeNull();
  });
});
