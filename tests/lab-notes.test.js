import { describe, expect, it } from "vitest";
import { HYPS, judgeAll, updateNotes } from "../assets/lab-notes.js";
import { guideNow } from "../assets/lab-notes-view.js";

const base = (o = {}) => ({
  n: 47,
  from: "2026-09-30",
  to: "2026-12-07",
  cont: {
    extVsIntra: { r: 0.01, hit: { n: 47, hit: 0.53 } },
    intraVsNextExt: { r: -0.33, hit: { n: 46 } },
  },
  cap: {
    sOpenVsIntra: { hit: { n: 32, hit: 0.66, p: 0.08 } },
    pointCorr: { reg: { r: 0.83 }, post: { r: 0.57 } },
  },
  bySign: [{}, { n: 15, rev: 0.73, intra: -0.68 }, {}],
  evBy: [{ s: "reg", n: 166, conf: 0.36, f60conf: 0.2 }],
  ...o,
});

describe("quadro de notas", () => {
  it("julga as 6 hipóteses com texto de orientação", () => {
    const h = judgeAll(base());
    expect(h).toHaveLength(HYPS.length);
    expect(h.every((x) => x.guide && x.now)).toBe(true);
    expect(h.find((x) => x.id === "H1").st).toBe("up");
  });
  it("primeira rodada semeia notas e registra cada hipótese uma vez", () => {
    const b = updateNotes(null, base(), "2026-12-08");
    expect(b.notes.filter((n) => n.kind === "registro")).toHaveLength(6);
    const again = updateNotes(b, base(), "2026-12-09");
    expect(again.notes).toHaveLength(b.notes.length);
  });
  it("mudança de status e marco de 60 pregões viram nota nova", () => {
    const b = updateNotes(null, base(), "2026-12-08");
    const a2 = base({
      n: 62,
      cap: { ...base().cap, sOpenVsIntra: { hit: { n: 61, hit: 0.5, p: 0.9 } } },
    });
    const c = updateNotes(b, a2, "2027-01-10");
    const add = c.notes.slice(b.notes.length);
    expect(add.some((n) => n.t.startsWith("H1: Se confirmando → Reprovada"))).toBe(true);
    expect(add.some((n) => n.k === "n60")).toBe(true);
  });
  it("direcionamento só traz confirmadas e se confirmando", () => {
    const g = guideNow([{ st: "no" }, { st: "up", id: "a" }, { st: "ok", id: "b" }, { st: "obs" }]);
    expect(g.map((x) => x.id)).toEqual(["b", "a"]);
  });
});
