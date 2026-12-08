import { describe, expect, it } from "vitest";
import { FT, fastTurnNow, fastTurns, sigmaAt } from "../assets/fast-turn.js";
import { fastText, reversalAlerts } from "../assets/regime-reversal.js";
import { revBannerHtml, revStripHtml } from "../assets/reversal-view.js";

// nota: sobe de 0 a 30 de 2 em 2 (σ ≈ 3), depois volta 3 e 6 pontos (perna 30 ≥ max(15, 4σ), volta 6 ≥ max(5, 2σ))
const up = [...Array.from({ length: 16 }, (_, i) => 2 * i), 27, 24];
const trail = (xs, t0 = 1_765_000_000) =>
  xs.map((s, i) => ({ t: t0 + i * 300, score: s, px: 100 + s / 10 }));

describe("virada rápida", () => {
  it("σ robusto com piso de 1 ponto", () => {
    expect(sigmaAt([0, 0, 0, 0], 3)).toBe(1);
    expect(sigmaAt([0, 5, 10, 15], 3)).toBeCloseTo(5 * 1.4826, 3);
  });
  it("acha a virada para baixo depois de perna que vale", () => {
    const ev = fastTurns(up);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ i: 17, dir: -1, iExt: 15, iPiv: 0, leg: 30, big: true });
  });
  it("perna curta não vira aviso", () => {
    expect(fastTurns([0, 2, 4, 6, 8, 10, 12, 9, 6])).toHaveLength(0);
  });
  it("leitura de agora: fresca, com o que voltou; some depois de FRESH", () => {
    const f = fastTurnNow(trail(up));
    expect(f).toMatchObject({ dir: -1, leg: 30, back: 6, extScore: 30, pivScore: 0, score: 24 });
    expect(f.pxRet).toBeCloseTo(102.4 / 103 - 1, 6);
    const late = trail(up);
    late.push({ t: late.at(-1).t + FT.FRESH + 600, score: 24, px: 102.4 });
    expect(fastTurnNow(late)).toBeNull();
  });
  it("desfeita (passou do extremo de novo) não gera texto nem aviso", () => {
    const f = fastTurnNow(trail([...up, 31]));
    expect(f?.back ?? -1).toBeLessThan(0);
    expect(fastText(f)).toBeNull();
  });
  it("aviso ⚡ sai mesmo sem estágio do radar, uma chave por perna", () => {
    const quick = fastTurnNow(trail(up));
    const r = { stage: "none", session: "pregão", quick };
    const a = reversalAlerts(r, { nowSec: quick.t });
    expect(a).toHaveLength(1);
    expect(a[0].kind).toBe("rev-fast");
    expect(a[0].title).toMatch(/⚡ Virada rápida para baixo/);
    expect(a[0].body).toMatch(/metade das vezes/);
    expect(revBannerHtml(r)).toMatch(/⚡ Virou agora para baixo/);
    expect(revStripHtml(r)).toMatch(/rvs warn quick/);
  });
});
