import { describe, expect, it } from "vitest";
import { ifrPass, normIfrF, zoneKey, sideKey } from "../assets/ifr-filter.js";

const row = (side, v5, v60) => ({
  sym: "AAA",
  todo: { tone: "buy" },
  read: { side, values: { m5: { v: v5 }, m60: { v: v60 } } },
});

describe("filtros Movimento e janelas do IFR", () => {
  it("classifica faixa e lado", () => {
    expect(zoneKey(row(1, 25), "m5")).toBe("lo");
    expect(zoneKey(row(1, 45), "m5")).toBe("mid");
    expect(zoneKey(row(1, 65), "m5")).toBe("hi");
    expect(zoneKey(row(1, 75), "m5")).toBe("ob");
    expect(zoneKey(row(1, 50), "m15")).toBe("na");
    expect(sideKey(row(-1))).toBe("down");
    expect(sideKey(row(0))).toBe("none");
  });
  it("filtra e combina", () => {
    const f = normIfrF({ side: ["up"], m5: ["hi", "ob"], m60: ["hi"] });
    expect(ifrPass(row(1, 65, 60), f)).toBe(true);
    expect(ifrPass(row(-1, 65, 60), f)).toBe(false);
    expect(ifrPass(row(1, 40, 60), f)).toBe(false);
    expect(ifrPass(row(1, 40, 60), f, "m5")).toBe(true);
  });
});
