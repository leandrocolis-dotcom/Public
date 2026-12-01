import { describe, expect, it } from "vitest";
import { checkFlowLive, checkLive } from "../assets/checks.js";

// 01/12/2026, pré-mercado: o canal manda `t` com o horário do pré de hoje, `p` = fechamento de 30/11 e `pc` = de 27/11.
const seam = (series, dates, q) =>
  checkLive(
    { count: 1, total: 1, quotes: { QQQ: q } },
    { dates, series: { QQQ: series } },
    { nowSec: 1796124656 },
  ).find((x) => x.label === "Cotação ao vivo emenda com a base");
// modo Off: p/t = pré de hoje, regP/regT = fechamento regular de 30/11 (assets/offmarket.js)
const PRE = { p: 665.71, t: 1796124602, regP: 658.15, regT: 1796072401, pc: 650.99, ms: "PRE" };

describe("emenda da cotação com a base no pré-mercado", () => {
  it("base já com o último pregão: pc compara com o penúltimo (antes acusava 1,09%)", () => {
    expect(
      seam([633.93, 650.99, 658.15], ["2026-11-25", "2026-11-27", "2026-11-30"], PRE).level,
    ).toBe("ok");
  });
  it("base sem o último pregão: pc compara com o último da base", () => {
    expect(
      seam([617.1, 633.93, 650.99], ["2026-11-24", "2026-11-25", "2026-11-27"], PRE).level,
    ).toBe("ok");
  });
  it("cotação crua (sem modo Off) com t do fechamento regular", () => {
    const raw = { p: 658.15, pc: 650.99, t: 1796072401, ms: "PRE" };
    expect(
      seam([633.93, 650.99, 658.15], ["2026-11-25", "2026-11-27", "2026-11-30"], raw).level,
    ).toBe("ok");
  });
  it("dado errado na base continua acusado", () => {
    expect(
      seam([633.93, 640.0, 658.15], ["2026-11-25", "2026-11-27", "2026-11-30"], PRE).level,
    ).toBe("warn");
  });
});

describe("futuros: o fechamento anterior vira às 18h de NY", () => {
  const flow = {
    dates: ["2026-11-25", "2026-11-27", "2026-11-30"],
    close: { "HE=F": [49.925, 50.975, 52.725] },
  };
  // 01/12/2026 06:40 NY; último negócio 30/11 14:00 NY; pc do Yahoo já é o ajuste de 30/11
  const live = { quotes: { "HE=F": { p: 52.9, pc: 52.73, t: 1796065200 } } };
  it("pc = ajuste do último pregão da base: sem aviso", () => {
    const r = checkFlowLive(flow, live, [], 1796125656).find((x) => x.label === "Variação do dia igual em todas as telas"); // prettier-ignore
    expect(r.level).toBe("ok");
  });
});
