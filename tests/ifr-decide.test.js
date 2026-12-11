import { describe, expect, it } from "vitest";
import { decide, rsiBand } from "../assets/ifr-decide.js";
import { swingRead, swingTrades } from "../assets/ifr-swing.js";
import { rsi } from "../assets/chart-ta.js";
import { rsiFrame, withOlderHours, WARM_K } from "../assets/rsi-calc.js";
import { RANK_W } from "../assets/ifr-rank.js";

const fr = (r) => ({ ok: true, closed: { r } });
const read = (o = {}) => ({ ok: true, side: 1, reg: { score: 40 }, mom: { score: 30 }, exh: { score: 10 }, corr: { score: 10 }, values: { m5: { v: 55 } }, ...o }); // prettier-ignore

describe("faixa do IFR (Cardwell/Brown)", () => {
  it("alta: IFR 15 min entre ~40 e 80; recuo a 40–55 virando para cima = pull", () => {
    const r15 = Array.from({ length: 32 }, (_, i) => 50 + 25 * Math.sin(i / 3) * 0.9); // 27,5–72,5? ajusta abaixo
    const up = r15.map((x) => Math.max(42, x));
    const b = rsiBand({ m15: fr(up), m5: fr([44, 48]) });
    expect(b.key).toBe("up");
    expect(b.pull).toBe(true);
    expect(rsiBand({ m15: fr(up), m5: fr([48, 44]) }).pull).toBe(false); // caindo ainda
  });
  it("baixa: IFR 15 min entre ~20 e 60; repique a 55–68 virando para baixo = rally", () => {
    const dn = Array.from({ length: 32 }, (_, i) => 35 + 20 * Math.sin(i / 3)); // 15–55
    const b = rsiBand({ m15: fr(dn), m5: fr([62, 58]) });
    expect(b.key).toBe("down");
    expect(b.rally).toBe(true);
  });
  it("60 min aquecido discordando vira transição; 60 min em aquecimento é ignorado", () => {
    const up = Array.from({ length: 32 }, (_, i) => (i % 2 ? 45 : 70));
    const dn = Array.from({ length: 30 }, (_, i) => (i % 2 ? 30 : 55));
    expect(rsiBand({ m15: fr(up), m60: { ...fr(dn), warming: false } }).key).toBe("trans");
    expect(rsiBand({ m15: fr(up), m60: { ...fr(dn), warming: true } }).key).toBe("up");
  });
  it("sem barras suficientes = null", () => expect(rsiBand({ m15: fr([50, 55]) })).toBeNull());
});

describe("decisão única (nota e O que fazer coerentes)", () => {
  const buy = { label: "Bom ponto de entrada", tone: "buy", tip: "x" };
  it("compra com nota < 55 vira 'Aguardar: sinais mistos'", () => {
    const weak = read({ side: 1, reg: { score: -60 }, mom: { score: -50 }, exh: { score: 80 }, corr: { score: 80 } }); // prettier-ignore
    const d = decide({ read: weak, held: false }, buy);
    expect(d.rank.score).toBeLessThan(55);
    expect(d.todo).toMatchObject({ label: "Aguardar: sinais mistos", tone: "wait", blocked: buy.label }); // prettier-ignore
  });
  it("compra com nota boa segue compra; faixa de baixa segura compra sem nota forte", () => {
    const d = decide({ read: read(), tr: { key: "up" }, held: false }, buy);
    expect(d.todo.tone).toBe("buy");
    const band = { key: "down", lo: 20, hi: 58 };
    const d2 = decide({ read: read(), band, held: false }, buy);
    if (d2.rank.score < 70) expect(d2.todo.label).toBe("Aguardar: faixa de baixa");
  });
  it("recuo na alta vira compra quando a nota sustenta e o preço não cai", () => {
    const band = { key: "up", lo: 42, hi: 75, r5: 47, pull: true };
    const hold = { label: "Manter", tone: "hold", tip: "x" };
    const d = decide({ read: read(), band, tr: { key: "up" }, held: false }, hold);
    expect(d.todo).toMatchObject({ label: "Comprar: recuo na alta", tone: "buy" });
    const d2 = decide({ read: read(), band, live: { falling: true }, held: false }, hold);
    expect(d2.todo.tone).not.toBe("buy");
  });
  it("proteger só para quem tem; repique na baixa protege quem tem", () => {
    const sell = { label: "Reduzir posição", tone: "sell", tip: "x" };
    expect(decide({ read: read(), held: false }, sell).todo).toMatchObject({ label: "Não comprar", tone: "wait" }); // prettier-ignore
    expect(decide({ read: read(), held: true }, sell).todo.tone).toBe("sell");
    const band = { key: "down", lo: 22, hi: 60, r5: 60, rally: true };
    const hold = { label: "Manter", tone: "hold", tip: "x" };
    expect(decide({ read: read(), band, held: true }, hold).todo.label).toBe("Proteger: repique na baixa"); // prettier-ignore
  });
  it("pêndulo é secundário: só aviso no balão, não troca a ação", () => {
    const d = decide({ read: read(), tr: { key: "up" }, mkt: -70, held: false }, buy);
    const d0 = decide({ read: read(), tr: { key: "up" }, mkt: 0, held: false }, buy);
    expect(d.todo.tone).toBe(d0.todo.tone);
    expect(d.todo.tip).toMatch(/Mercado na defesa/);
    expect(d0.rank.score - d.rank.score).toBeLessThanOrEqual(RANK_W.mkt); // peso pequeno
  });
  it("divergência sozinha não compra (só alerta no balão)", () => {
    const hold = { label: "Manter", tone: "hold", tip: "x" };
    const div = { dir: 1, hot: true, what: "virada para cima", score: 1 };
    const d = decide({ read: read(), div, held: false }, hold);
    expect(d.todo.tone).toBe("hold");
    expect(d.todo.tip).toMatch(/só alerta/);
  });
  it("não compra contra a tendência curta de baixa; com ▲ e sem compra, explica no balão", () => {
    const d = decide({ read: read(), tr: { key: "down" }, held: false }, buy);
    expect(d.todo).toMatchObject({ label: "Aguardar: tendência curta de baixa", tone: "wait" });
    const hold = { label: "Não comprar", tone: "wait", tip: "x" };
    expect(decide({ read: read(), tr: { key: "up" }, held: false }, hold).todo.tip).toMatch(/Tendência curta ▲/); // prettier-ignore
  });
  it("pesos da nota somam 100", () => {
    expect(Object.values(RANK_W).reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe("aquecimento do IFR de 60 min", () => {
  it("barras antigas de 60 min (h60) entram antes das montadas e aproximam o IFR da série longa", () => {
    // 60 pregões sintéticos de 7 barras de 60 min; os 5 últimos em barras de 5 min
    const g = -5 * 3600;
    const day0 = 20000; // dias desde 1970 (uma segunda qualquer)
    const hours = [];
    let p = 100;
    for (let d = 0; d < 60; d++)
      for (let h = 0; h < 7; h++) {
        p *= 1 + 0.004 * Math.sin(d * 1.7 + h * 0.9) + 0.0015 * Math.cos(d * 0.37);
        hours.push({ t: (day0 + d) * 86400 + (570 + 60 * h) * 60 - g, c: p });
      }
    const old = hours.slice(0, 55 * 7);
    const recent = hours.slice(55 * 7);
    const b5 = { t: [], h: [], l: [], c: [], v: [], g };
    for (const x of recent) {
      const nBars = x === recent.find((y) => Math.floor((y.t + g) / 86400) === Math.floor((x.t + g) / 86400) && y.t > x.t - 1) ? 12 : 12; // prettier-ignore
      for (let k = 0; k < nBars; k++) {
        const t = x.t + k * 300;
        const m = Math.floor(((t + g) % 86400) / 60);
        if (m >= 960) break;
        b5.t.push(t);
        b5.h.push(x.c);
        b5.l.push(x.c);
        b5.c.push(x.c);
        b5.v.push(1);
      }
    }
    const nowS = recent.at(-1).t + 3 * 3600;
    const short = rsiFrame(b5, "m60", nowS, { regular: false });
    const h60 = { t: old.map((x) => x.t), o: old.map((x) => x.c), h: old.map((x) => x.c), l: old.map((x) => x.c), c: old.map((x) => x.c), v: old.map(() => 1) }; // prettier-ignore
    const long = rsiFrame({ ...b5, h60 }, "m60", nowS, { regular: false });
    const truth = rsi(
      hours.map((x) => x.c),
      14,
    ).at(-1);
    expect(short.warming).toBe(true);
    expect(long.warming).toBe(false);
    expect(long.closed.c.length).toBeGreaterThan(WARM_K * 14);
    expect(Math.abs(long.value - truth)).toBeLessThan(0.5);
    expect(Math.abs(long.value - truth)).toBeLessThanOrEqual(Math.abs(short.value - truth));
  });
  it("sem h60 volta igual", () => {
    const full = { t: [1], o: [1], h: [1], l: [1], c: [1], v: [1], end: [2], parts: [1] };
    expect(withOlderHours(full, null)).toBe(full);
  });
});

describe("swing de 2 a 5 pregões (IFR 2 diário)", () => {
  const up = Array.from({ length: 260 }, (_, i) => 100 + i * 0.2);
  it("queda curta acima da MM200 = comprar; abaixo da MM200 = fora", () => {
    const prior = [...up, up.at(-1) - 2, up.at(-1) - 4];
    const s = swingRead(prior, up.at(-1) - 6, { final: true });
    expect(s.key).toBe("buy");
    expect(s.r2).toBeLessThan(10);
    expect(s.label).toMatch(/2–5 pregões/);
    const dn = Array.from({ length: 260 }, (_, i) => 200 - i * 0.3);
    expect(swingRead(dn, dn.at(-1) - 1).key).toBe("below");
  });
  it("antes do fechamento é prévia (⋯)", () => {
    const prior = [...up, up.at(-1) - 2, up.at(-1) - 4];
    expect(swingRead(prior, up.at(-1) - 6, { final: false }).label).toMatch(/⋯/);
  });
  it("histórico curto = sem dados", () => expect(swingRead([1, 2, 3], 4).key).toBe("nodata"));
  it("operações sem sobreposição e saída em até 5 pregões", () => {
    const c = [];
    for (let i = 0; i < 400; i++) c.push(100 + i * 0.1 + 3 * Math.sin(i / 2.3));
    const tr = swingTrades(c);
    expect(tr.length).toBeGreaterThan(0);
    for (let k = 0; k < tr.length; k++) {
      expect(tr[k].j - tr[k].i).toBeLessThanOrEqual(5);
      if (k) expect(tr[k].i).toBeGreaterThanOrEqual(tr[k - 1].j);
    }
  });
});
