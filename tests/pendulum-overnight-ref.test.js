import { describe, expect, it } from "vitest";
import { applyLiveToFlow } from "../assets/live.js";
import { REGIME_SYMS, regimeAt } from "../assets/regime-history.js";

// Madrugada de 02/12/2026 (03:45 de NY), modo Off: a cotação do SPY transformada traz o preço implícito de agora,
// o fechamento regular de 01/12 em regP/regT e, no pc, ainda o de 30/11 (o Yahoo só troca na abertura).
const T_NOW = Date.parse("2026-12-02T08:45:00Z") / 1000;
const T_REG = Date.parse("2026-12-01T21:00:00Z") / 1000;
const SPY = { p: 736.56, t: T_NOW, pc: 732.92, regP: 739.05, regT: T_REG, offSrc: "fut" };

describe("base do app no modo Off depois da meia-noite (overlay)", () => {
  it("base até 01/12: a linha de hoje tem como anterior o fechamento de 01/12, não o de 30/11", () => {
    const flow = {
      dates: ["2026-11-27", "2026-11-30", "2026-12-01"],
      close: { SPY: [728.32, 732.92, 739.05] },
    };
    const { table } = applyLiveToFlow(flow, { quotes: { SPY } });
    expect(table.dates.slice(-2)).toEqual(["2026-12-01", "2026-12-02"]);
    expect(table.close.SPY.slice(-3)).toEqual([732.92, 739.05, 736.56]); // antes: 01/12 virava 732,92
  });
  it("base parada em 30/11 (cópia velha): entra a linha de 01/12 com o fechamento regular", () => {
    const flow = {
      dates: ["2026-11-27", "2026-11-30"],
      close: { SPY: [728.32, 732.92], QQQ: [650.99, 658.15] },
    };
    const QQQ = { p: 669.21, t: T_REG, pc: 658.15, regP: 669.21, regT: T_REG, offSrc: "reg" }; // sem preço agora
    const { table } = applyLiveToFlow(flow, { quotes: { SPY, QQQ } });
    expect(table.dates.slice(-3)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(table.close.SPY.slice(-3)).toEqual([732.92, 739.05, 736.56]);
    expect(table.close.QQQ.slice(-3)).toEqual([658.15, 669.21, 669.21]); // repete o fechamento de 01/12
  });
});

describe("nota do dia com a base sem o fechamento de referência (regimeAt)", () => {
  // 40 pregões sintéticos para todas as pernas; em 01/12 tudo sobe 1% (dia de alta) e de madrugada cai 0,5%
  const days = [];
  for (let d = new Date("2026-10-06T12:00:00Z"); days.length < 41; d.setUTCDate(d.getUTCDate() + 1))
    if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10));
  const full = days.slice(0, 40).concat(["2026-12-01"]).slice(-41);
  const syms = REGIME_SYMS.filter((s) => !/=F$|^E[WZ]|^INDA/.test(s));
  const wave = (i, k) => 100 * (1 + 0.01 * Math.sin(i * 1.7 + k));
  const close = Object.fromEntries(
    syms.map((s, k) => [
      s,
      full.map((_, i) => (i === full.length - 1 ? wave(i - 1, k) * 1.01 : wave(i, k))),
    ]),
  );
  const series = Object.fromEntries(
    syms.map((s) => {
      const c1 = close[s].at(-1);
      return [s, { t: [T_REG - 300, T_NOW - 300, T_NOW], c: [c1, c1 * 0.995, c1 * 0.995] }];
    }),
  );
  const fullDaily = { dates: full, close };
  const staleDaily = {
    dates: full.slice(0, -1),
    close: Object.fromEntries(Object.entries(close).map(([k, v]) => [k, v.slice(0, -1)])),
  };
  it("reconstrói o fechamento de 01/12 pelas barras: mesma nota que com a base completa", () => {
    const a = regimeAt(T_NOW, fullDaily, series);
    const b = regimeAt(T_NOW, staleDaily, series);
    expect(a.score).toBeLessThan(0); // queda de madrugada = defesa
    expect(b.score).toBe(a.score); // antes: a alta de 01/12 entrava e virava "risco"
  });
});
