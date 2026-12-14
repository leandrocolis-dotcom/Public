import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CDL, cdlAt } from "../assets/cdl.js";

// gabarito: pacote TA-Lib oficial (Python, parâmetros padrão) sobre velas reais diárias/5 min e uma série sintética
// com gaps (tests/fixtures/cdl-talib.json, gerado em 14/12/2026)
const FIX = JSON.parse(readFileSync(new URL("./fixtures/cdl-talib.json", import.meta.url)));
const SKIP = 20; // antes disso a TA-Lib não calcula (lookback)

describe("padrões de vela = TA-Lib barra a barra", () => {
  for (const id of Object.keys(CDL))
    it(id, () => {
      const diff = [];
      let n = 0;
      for (const set of FIX.sets) {
        const k = { o: set.o, h: set.h, l: set.l, c: set.c };
        const want = new Map((set.hits[id] ?? []).map(([i, v]) => [i, v]));
        for (let i = SKIP; i < k.c.length; i++) {
          const got = CDL[id](k, i);
          const exp = want.get(i) ?? 0;
          if (exp) n++;
          if (got !== exp) diff.push(`${set.name}#${i}: ${got} × ${exp}`);
        }
      }
      expect(diff.slice(0, 5)).toEqual([]);
      expect(n).toBeGreaterThan(0);
    });
});

describe("cdlAt", () => {
  it("lista o específico e esconde o genérico", () => {
    const set = FIX.sets.find((s) => s.name === "synthetic");
    const k = { o: set.o, h: set.h, l: set.l, c: set.c };
    const tk = new Set(set.hits.takuri.map(([j]) => j));
    const [i] = set.hits.dragonfly.find(([j]) => j > SKIP && !tk.has(j));
    const ids = cdlAt(k, i).map((p) => p.id);
    expect(ids).toContain("dragonfly");
    expect(ids).not.toContain("doji");
  });
});
