import { describe, expect, it } from "vitest";
import { rsi, resample, rsiFrame } from "../assets/rsi-calc.js";
import { divergences, pivots } from "../assets/rsi-divergence.js";
import { momentumScore, rsiFilter, rsiRead } from "../assets/rsi-scores.js";
import { rsiNarrative, rsiTransitions } from "../assets/rsi-alerts.js";

const G = -18000; // NY no inverno
const DAY0 = Math.floor(Date.UTC(2026, 11, 7) / 86400); // segunda
/** Barras de 5 min do regular em `days` pregões, preços de f(i). */
function bars(f, days = 5) {
  const b = { t: [], h: [], l: [], c: [], v: [], g: G };
  let i = 0;
  for (let d = 0; d < days; d++)
    for (let k = 0; k < 78; k++) {
      const c = f(i++);
      b.t.push((DAY0 + d) * 86400 + (570 + 5 * k) * 60 - G);
      b.c.push(c);
      b.h.push(c * 1.001);
      b.l.push(c * 0.999);
      b.v.push(1000);
    }
  return b;
}
const endOf = (b) => b.t.at(-1) + 300;

describe("IFR de Wilder", () => {
  it("bate o exemplo clássico (Wilder, 14 períodos)", () => {
    const c = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.0, 46.03, 46.41, 46.22, 45.64]; // prettier-ignore
    const r = rsi(c, 14);
    expect(r[13]).toBeNull();
    expect(r[14]).toBeCloseTo(70.46, 1);
    expect(r[15]).toBeCloseTo(66.25, 1);
  });
});

describe("tempos gráficos", () => {
  it("monta 15 e 60 min alinhados à abertura", () => {
    const b = bars((i) => 100 + i * 0.01, 1);
    expect(resample(b, 15).t.length).toBe(26);
    expect(resample(b, 60).t.length).toBe(7); // 6 horas cheias + 15h30–16h
  });
  it("barra ainda aberta fica fora do confirmado", () => {
    const b = bars((i) => 100 + Math.sin(i / 5), 2);
    const now = b.t.at(-1) + 120; // 2 min dentro da última barra
    const f = rsiFrame(b, "m5", now);
    expect(f.closed.c.length).toBe(b.c.length - 1);
    expect(f.live).not.toBe(f.value);
  });
  it("sem barras suficientes = indisponível, sem nota inventada", () => {
    const b = bars((i) => 100 + i, 1);
    b.t = b.t.slice(0, 10);
    b.c = b.c.slice(0, 10);
    const f = rsiFrame(b, "m5", endOf(b));
    expect(f.ok).toBe(false);
    expect(rsiRead({ m5: f }).ok).toBe(false);
  });
  it("desatualizado no pregão", () => {
    const b = bars((i) => 100 + Math.sin(i), 2);
    const f = rsiFrame(b, "m5", endOf(b) + 3600);
    expect(f.stale).toBe(true);
  });
});

describe("scores", () => {
  const up = bars((i) => 100 * Math.exp(i * 0.002 + 0.003 * Math.sin(i / 3)));
  const now = endOf(up);
  const fr = (b) => ({ m5: rsiFrame(b, "m5", now), m15: rsiFrame(b, "m15", now), m60: rsiFrame(b, "m60", now) }); // prettier-ignore
  it("alta forte = momento e regime compradores", () => {
    const r = rsiRead(fr(up));
    expect(r.ok).toBe(true);
    expect(r.reg.score).toBeGreaterThan(25);
    expect(r.side).toBe(1);
    expect(r.comp.score).toBeGreaterThan(0);
    expect(rsiNarrative(r)).toMatch(/comprador/);
  });
  it("queda = simétrico", () => {
    const dn = bars((i) => 100 * Math.exp(-i * 0.002 + 0.003 * Math.sin(i / 3)));
    const r = rsiRead(fr(dn));
    expect(r.reg.score).toBeLessThan(-25);
    expect(rsiFilter(r, 1).q).toBe("desfavorável");
  });
  it("momento −100..100", () => {
    const m = momentumScore(rsiFrame(up, "m5", now));
    expect(Math.abs(m.score)).toBeLessThanOrEqual(100);
  });
});

describe("divergência", () => {
  it("pivô só confirmado com barras à direita", () => {
    expect(pivots([1, 2, 3, 5, 4, 3], "h")).toEqual([3]);
    expect(pivots([1, 2, 3, 5, 4], "h")).toEqual([]);
  });
  it("detecta baixista: preço topo mais alto, IFR topo mais baixo", () => {
    const c = [1, 2, 3, 9, 4, 3, 2, 2, 2, 3, 4, 10, 5, 4, 3];
    const r = [50, 55, 60, 80, 60, 55, 50, 50, 50, 55, 60, 70, 55, 50, 48];
    const d = divergences({ t: c.map((_, i) => i), h: c, l: c, c, r });
    expect(d[0].type).toBe("bear");
    expect(d[0].confirmed).toBe(true);
  });
});

describe("avisos", () => {
  const read = (r5, extra = {}) => ({ ok: true, stale: false, side: 1, values: { m5: { v: r5 } }, mom: { rsi: r5, s3: 0, score: 40 }, reg: { score: 40 }, exh: { score: 0, items: [] }, corr: { score: 0, stage: "sem extensão" }, ...extra }); // prettier-ignore
  it("transição de estado + cooldown + reativação", () => {
    let s = {};
    let o = rsiTransitions("NVDA", read(72), s, 0);
    expect(o.alerts.map((a) => a.ev)).toContain("ob");
    s = o.next;
    o = rsiTransitions("NVDA", read(73), s, 60_000);
    expect(o.alerts.filter((a) => a.ev === "ob")).toHaveLength(0); // mesmo estado: não repete
    s = o.next;
    o = rsiTransitions("NVDA", read(60), s, 120_000); // saiu
    s = o.next;
    o = rsiTransitions("NVDA", read(72), s, 40 * 60_000); // voltou depois do cooldown
    expect(o.alerts.map((a) => a.ev)).toContain("ob");
  });
  it("dados desatualizados não avisam", () => {
    expect(rsiTransitions("X", { ...read(85), stale: true }, {}, 0).alerts).toHaveLength(0);
  });
});
