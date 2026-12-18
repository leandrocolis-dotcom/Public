import { describe, expect, it } from "vitest";
import { regimePub, zoneOf } from "../assets/regime-pub.js";

const pair = {
  now: { score: 37.6, blocks: { eq: 52.2, cls: 30, vol: -12 } },
  past: { score: 21.2 },
  trail: [{ score: 10 }, { score: null }, { score: 120 }, { score: 37.6 }],
};

describe("regimePub (widget do iPhone)", () => {
  it("monta nota, faixa, 1 h, módulos e trilha com a régua da Início", () => {
    const p = regimePub(pair, { nowSec: 1_800_000_000, ses: "open" });
    expect(p).toMatchObject({
      v: 1,
      t: 1_800_000_000,
      ses: "open",
      score: 38,
      zone: "rk",
      label: "Risco",
      d1h: 17,
      blocks: { eq: 52, cls: 30, vol: -12 },
    });
    expect(p.at).toBe(new Date(1_800_000_000_000).toISOString());
  });

  it("não leva nada da carteira (só as chaves públicas)", () => {
    const p = regimePub({ ...pair, holdings: [{ sym: "X" }], pnl: 1 });
    expect(Object.keys(p).sort()).toEqual(
      ["at", "blocks", "d1h", "label", "score", "ses", "t", "v", "zone"].sort(),
    );
  });

  it("sem nota devolve null; sem 1 h, d1h null", () => {
    expect(regimePub(null)).toBeNull();
    expect(regimePub({ now: { score: NaN } })).toBeNull();
    expect(regimePub({ now: { score: -70 } }).d1h).toBeNull();
  });

  it("faixas nas fronteiras", () => {
    expect(zoneOf(-61).key).toBe("dfx");
    expect(zoneOf(-20).key).toBe("nt");
    expect(zoneOf(19).key).toBe("nt");
    expect(zoneOf(20).key).toBe("rk");
    expect(zoneOf(100).key).toBe("rkx");
  });
});
