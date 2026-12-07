import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as snap from "../supabase/functions/btg-build/snapshot.mjs";

// A btg-build leva o montador dentro da função (07/12/2026): a cópia precisa ser igual a scripts/btg-snapshot.mjs
describe("montador embutido na btg-build", () => {
  it("é cópia de scripts/btg-snapshot.mjs (sem o trecho de linha de comando)", () => {
    const body = (f) => readFileSync(f, "utf8").split("\nif (typeof process")[0].trim();
    const emb = body("supabase/functions/btg-build/snapshot.mjs").split("\n").slice(3).join("\n");
    expect(emb).toBe(body("scripts/btg-snapshot.mjs"));
  });
  it("exporta o que a btg-build usa", () => {
    for (const k of ["checkSnapshot", "buildSnapshot", "snapshotSql", "fetchPtax"])
      expect(typeof snap[k]).toBe("function");
  });
});
