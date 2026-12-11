import { describe, expect, it } from "vitest";
import { exitAt } from "../scripts/intraday-tp-study.mjs";

describe("estudo entrada → alvo intradiário", () => {
  const b = {
    c: [100, 100.2, 101, 100.5],
    h: [100, 100.4, 101.2, 100.6],
    l: [100, 99.9, 100.8, 100.4],
  };
  it("alvo, stop (stop vence empate) e fechamento", () => {
    expect(exitAt(b, 0, 0.01, null)).toMatchObject({ r: 0.01, why: "alvo", k: 2 });
    expect(exitAt(b, 0, 0.01, 0.001)).toMatchObject({ r: -0.001, why: "stop", k: 1 });
    expect(exitAt(b, 0, 0.05, null).why).toBe("fech");
  });
});
