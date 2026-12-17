import { describe, expect, it } from "vitest";
import { checkSnapshot } from "../scripts/btg-snapshot.mjs";

const asOf = "2026-11-22T21:48:39.601Z";
const now = Date.parse(asOf) + 60000;
const base = () => ({
  asOf,
  unsupported: null,
  fx: { ptax: 5.8883, date: "2026-11-18" },
  onshore: { total: 100, items: [{ name: "CDB", value: 100, date: "2026-11-19" }] },
  offshore: {
    totalUsd: 1100,
    investedUsd: 1000,
    cashUsd: 100,
    totalBrl: 6477,
    positions: [{ sym: "SOXS", qty: 10, avg: 90, price: 100, value: 1000, cost: 900 }],
  },
});
const change = (fn) => {
  const s = base();
  fn(s);
  return checkSnapshot(s, now);
};

describe("conferência da foto do BTG", () => {
  it("aceita foto coerente e grava só os campos permitidos", () => {
    const r = checkSnapshot({ ...base(), account: "123" }, now);
    expect(r.ok).toBe(true);
    expect(r.snap.account).toBeUndefined();
    expect(r.snap.offshore.positions[0].cost).toBe(900);
  });
  it("recusa número transcrito errado", () => {
    expect(change((s) => (s.offshore.positions[0].qty = 100)).ok).toBe(false);
    expect(change((s) => (s.offshore.positions[0].avg = 9)).ok).toBe(false);
    expect(change((s) => (s.offshore.cashUsd = 500)).ok).toBe(false);
    expect(change((s) => (s.onshore.total = 200)).ok).toBe(false);
  });
  it("recusa leitura parcial, antiga, ticker inválido e posição não suportada", () => {
    expect(change((s) => (s.offshore.positions = [])).ok).toBe(false);
    expect(change((s) => (s.asOf = "2026-11-20T00:00:00Z")).ok).toBe(false);
    expect(change((s) => (s.offshore.positions[0].sym = "A;DROP")).ok).toBe(false);
    expect(change((s) => (s.unsupported = "opção")).ok).toBe(false);
  });
  it("valor aplicado do Brasil é opcional e não pode ser negativo", () => {
    const r = change((s) => (s.onshore.items[0].cost = 90));
    expect(r.snap.onshore.items[0].cost).toBe(90);
    expect(
      change((s) => (s.onshore.items[0].cost = null)).snap.onshore.items[0].cost,
    ).toBeUndefined();
    expect(change((s) => (s.onshore.items[0].cost = -1)).ok).toBe(false);
  });
});

// Montador (01/12/2026): respostas cruas da MCP do BTG → foto completa → SQL. Valores sintéticos (repositório público).
import { readFileSync } from "node:fs";
import { buildSnapshot, snapshotSql } from "../scripts/btg-snapshot.mjs";
const fx = (f) => readFileSync(new URL(`./fixtures/btg/${f}.json`, import.meta.url), "utf8");
const UID = "00000000-0000-0000-0000-000000000001";
const NOW = Date.parse("2026-12-01T17:40:00Z");

describe("montador da foto do BTG", () => {
  it("monta Brasil (uma linha por aquisição de CDB, título público, fundo, trânsito) e exterior ativo a ativo", () => {
    const raw = buildSnapshot(fx("pos"), fx("rf"), fx("fn"));
    expect(raw.onshore.items.map((i) => i.name)).toEqual([
      "BANCO X CDB CDI 100% 2028-11-21",
      "BANCO X CDB CDI 100% 2028-11-24",
      "Tesouro IPCA+ 2035 (NTNB) IPCA+7,89%",
      "Fundo Y",
      "Saldo em conta + valores em trânsito",
    ]);
    expect(raw.onshore.items.at(-1).value).toBe(100);
    expect(raw.offshore.positions.map((p) => p.sym)).toEqual(["AAA", "BBB"]);
    expect(raw.offshore.cashUsd).toBe(100);
    expect(raw.fx).toEqual({ ptax: 5.5358, date: "2026-11-30" });
  });
  it("bloco de renda fixa sem id (formato do BTG desde 16/12/2026) acha pelo tipo de ativo", () => {
    const rf = JSON.parse(fx("rf"));
    for (const s of rf.summary ?? []) delete s.id;
    const a = buildSnapshot(fx("pos"), fx("rf"), fx("fn"));
    const b = buildSnapshot(fx("pos"), JSON.stringify(rf), fx("fn"));
    expect(b.onshore.items).toEqual(a.onshore.items);
  });
  it("previdência (PGBL) vira linhas próprias, fora da sobra do saldo", () => {
    const fn = JSON.stringify({ positionDate: "2026-12-01T03:00:00.000Z", totalAmount: 0, summary: [{ name: "Previdência", positionValue: 60, assets: { pension: { corporatePensionInformations: [{ fundType: "PGBL", pensionPositions: [{ fundName: "Prev A", grossAssetValue: 40, assetCostPrice: 39, positionDate: "2026-11-28T00:00:00.000-0300" }, { fundName: "Prev B", grossAssetValue: 20, positionDate: "2026-11-28T00:00:00.000-0300" }] }], pensionInformations: [], externalPensionInformations: [] } } }] }); // prettier-ignore
    const base = buildSnapshot(fx("pos"), fx("rf"), fx("fn"));
    const raw = buildSnapshot(fx("pos"), fx("rf"), fn);
    expect(raw.onshore.items.filter((i) => i.name.startsWith("PGBL"))).toEqual([
      { name: "PGBL · Prev A", value: 40, date: "2026-11-28", cost: 39 },
      { name: "PGBL · Prev B", value: 20, date: "2026-11-28" },
    ]);
    const rest = (r) => r.onshore.items.find((i) => i.name.startsWith("Saldo"))?.value ?? 0;
    expect(rest(base) - rest(raw)).toBeCloseTo(
      60 - (base.onshore.items.find((i) => i.name === "Fundo Y")?.value ?? 0),
      2,
    );
  });
  it("com get_balances, separa valores em trânsito do saldo em conta", () => {
    const bal = { investment: { balance: { statementAccount: { transitAmount: 60 } } } };
    const raw = buildSnapshot(fx("pos"), fx("rf"), fx("fn"), bal);
    expect(raw.onshore.items.slice(-2)).toEqual([
      { name: "Valores em trânsito", value: 60, date: "2026-12-01" },
      { name: "Saldo em conta", value: 40, date: "2026-12-01" },
    ]);
    expect(snapshotSql(UID, fx("pos"), fx("rf"), fx("fn"), NOW, bal).ok).toBe(true);
  });
  it("gera o SQL só com foto conferida", () => {
    const r = snapshotSql(UID, fx("pos"), fx("rf"), fx("fn"), NOW);
    expect(r.ok).toBe(true);
    expect(r.sql).toMatch(
      /^select public\.pendulo_btg_apply\('0{8}-0{4}-0{4}-0{4}-0{11}1'::uuid, \$snap\$\{/,
    );
    expect(JSON.parse(r.sql.split("$snap$")[1]).offshore.positions).toHaveLength(2);
  });
  it("recusa foto que não fecha, usuário inválido e resposta ilegível", () => {
    const pos = JSON.parse(fx("pos"));
    pos.balances[1].totalAmount = 5000; // investido + caixa ≠ total
    expect(snapshotSql(UID, pos, fx("rf"), fx("fn"), NOW).ok).toBe(false);
    expect(snapshotSql("x", fx("pos"), fx("rf"), fx("fn"), NOW).why).toBe("usuário inválido");
    expect(snapshotSql(UID, "{", fx("rf"), fx("fn"), NOW).ok).toBe(false);
  });
  it("posição vendida ou opções viram recusa explícita", () => {
    const pos = JSON.parse(fx("pos"));
    pos.marketSummary.markets[0].detail[0].asset.offShoreEquities.equityPositions.etf.assets[0].side =
      "S";
    expect(snapshotSql(UID, pos, fx("rf"), fx("fn"), NOW).why).toMatch(/não suportada/);
  });
});
