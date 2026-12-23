import { describe, expect, it } from "vitest";
import { SPD, speedAt, speedChip, speedRank, speedRead, speedTip } from "../assets/ifr-speed.js";
import { ifrPass, normIfrF, setRng } from "../assets/ifr-filter.js";

const T0 = Date.UTC(2026, 11, 15, 14, 30) / 1000;
const ser = (n, px) => {
  const t = [...Array(n).keys()].map((i) => T0 + i * 60);
  return { t, c: t.map((_, i) => px(i)) };
};
const now = (n) => T0 + n * 60 + 5;
const exp = (pctH) => (i) => 100 * (1 + pctH / 100) ** (i / 60); // sobe pctH% por hora, sem ruído

describe("Velocidade (ranking de quem sobe mais rápido)", () => {
  it("ritmo em % por hora confere com a conta direta; reta perfeita = regularidade 100%", () => {
    const x = speedRead(ser(100, exp(2)), now(100));
    expect(x.pctH).toBeCloseTo(2, 6);
    expect(x.r2).toBeCloseTo(1, 6);
    expect(x.v).toBeCloseTo(2, 6);
    expect(x.acc).toBe(0);
  });
  it("salto único perde para subida firme de mesmo tamanho", () => {
    const firm = speedRead(ser(100, exp(2)), now(100));
    const jump = speedRead(
      ser(100, (i) => (i < 95 ? 100 : 101)),
      now(100),
    );
    expect(jump.v).toBeLessThan(firm.v);
    expect(jump.r2).toBeLessThan(0.6);
  });
  it("acelerando ↑, perdendo força ↓, caindo é negativa e sem seta", () => {
    const at = (px) => speedRead(ser(100, px), now(100));
    expect(at((i) => (i < 89 ? exp(1)(i) : exp(1)(89) * 1.001 ** (i - 89))).acc).toBe(1);
    expect(at((i) => (i < 89 ? exp(3)(i) : exp(3)(89))).acc).toBe(-1);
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
      { sym: "E", spd: { v: 0.04 } }, // parado não ganha posição
    ];
    expect([...speedRank(rows)]).toEqual([["B", 1], ["A", 2]]); // prettier-ignore
    expect(speedRank([]).size).toBe(0);
  });
  it("sem barras, poucas barras, salto da noite e leitura velha (> 15 min) = sem leitura", () => {
    expect(speedRead(null, now(1))).toBe(null);
    expect(speedRead(ser(8, exp(1)), now(8))).toBe(null);
    expect(speedRead(ser(100, exp(1)), now(100) + 1000)).toBe(null);
    const s = ser(60, exp(1));
    for (let i = 0; i < 10; i++) {
      s.t.push(T0 + 15 * 3600 + i * 60);
      s.c.push(110 + i);
    }
    expect(speedAt(s.t, s.c, s.t.length - 1)).toBe(null);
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
  const base = { v: 0.6, pctH: 0.8, r2: 0.75, acc: 0, x: 1.2 };
  it("texto e cor de quem sobe, cai e está parado", () => {
    expect(chip(base)).toMatchObject({ text: "+0.60%/h", tone: "pos" });
    expect(chip({ ...base, acc: 1 }).text).toBe("+0.60%/h ↑ acelerando");
    expect(chip({ ...base, acc: -1 }).text).toBe("+0.60%/h ↓ perdendo força");
    expect(chip({ ...base, v: 0.01 })).toMatchObject({ text: "+0.01%/h parado", tone: "" });
    expect(chip({ ...base, v: -0.6 }).tone).toBe("neg");
    expect(chip({ ...base, v: -0.6 }).text).toMatch(/caindo$/);
  });
  it("sem leitura diz o motivo e nunca inventa número", () => {
    expect(chip(null, "loading").text).toBe("calculando…");
    expect(chip(null, "error").tip).toMatch(/não chegaram/);
    expect(chip(null)).toMatchObject({ text: "sem leitura", tone: "" });
  });
  it("o balão é o mesmo da tabela, só sem a posição na lista", () => {
    expect(speedTip(base, 2)).toMatch(/^2º mais rápido desta lista\. Últimos 30 min/);
    expect(speedChip(base).tip).toBe(speedTip(base));
    expect(chip(base).tip).toMatch(
      /^Subindo\. Últimos 30 min: ritmo de \+0\.80% por hora × regularidade 75% = \+0\.60\. É 1\.2x/,
    );
  });
  it("B3 (~15 min de atraso) tem prazo próprio; o padrão continua 15 min", () => {
    const s = ser(100, exp(2));
    const late = now(100) + 16 * 60;
    expect(speedRead(s, late)).toBeNull();
    expect(speedRead(s, late, null, SPD.freshBr).v).toBeCloseTo(2, 6);
    expect(speedRead(s, now(100) + 30 * 60, null, SPD.freshBr)).toBeNull();
  });
});
