import { describe, expect, it } from "vitest";
import { BR_OPEN, brazilTable, brokerView, onshoreGroups } from "../assets/btg.js";

describe("previdência agrupada na carteira Brasil", () => {
  it("junta os fundos do PGBL numa linha com soma e mantém os outros produtos", () => {
    const items = [
      { name: "CDB X", value: 500, cost: 480, wLocal: 0.5 },
      { name: "PGBL · Prev A", value: 300, cost: 290, wLocal: 0.3, date: "2026-12-14" },
      { name: "PGBL · Prev B", value: 200, cost: 210, wLocal: 0.2, date: "2026-12-15" },
    ];
    const g = onshoreGroups(items);
    expect(g.map((x) => x.name)).toEqual(["CDB X", "Previdência PGBL"]);
    const p = g[1];
    expect([p.value, p.cost, p.pl, p.date, p.kids.map((k) => k.name)]).toEqual([500, 500, 0, "2026-12-15", ["Prev A", "Prev B"]]); // prettier-ignore
    expect(p.wLocal).toBeCloseTo(0.5, 10);
  });
  it("sem aplicado em algum fundo, o grupo não inventa rendimento", () => {
    const g = onshoreGroups([{ name: "PGBL · A", value: 1, cost: 1 }, { name: "PGBL · B", value: 1 }]); // prettier-ignore
    expect([g[0].cost, g[0].pl]).toEqual([null, null]);
  });
  it("custo zero com saldo (foto já gravada) não vira rendimento; custo pelas cotas leva o aviso", () => {
    const view = (items) => brokerView({ asOf: "2026-12-24T12:00:00Z", summary: { fx: { ptax: 5 }, onshore: { total: 300, items }, offshore: { totalUsd: 10, totalBrl: 50, investedUsd: 0, cashUsd: 10, positions: [] } } }); // prettier-ignore
    const v = view([{ name: "PGBL · A", value: 200, cost: 0 }, { name: "CDB", value: 100, cost: 90 }]); // prettier-ignore
    expect(v.items[0]).toMatchObject({ cost: null, pl: null });
    expect(v.onPL).toBe(10);
    const e = view([{ name: "PGBL · A", value: 205, cost: 200, costEst: true }, { name: "PGBL · B", value: 95, cost: 95 }]); // prettier-ignore
    expect(onshoreGroups(e.items)[0].pl).toBe(5);
    BR_OPEN.add("PGBL");
    expect(brazilTable(e).match(/calculado pelas cotas/g).length).toBeGreaterThan(0);
    BR_OPEN.clear();
  });
});
