import { describe, expect, it } from "vitest";
import { liveMove, quotePx, screenTodo } from "../assets/rsi-live.js";
import { orderGroups } from "../assets/ui.js";

const read = {
  ok: true,
  side: 1,
  values: { m5: { v: 55 } },
  exh: { score: 10 },
  corr: { score: 10 },
};
const hot = { hot: true, label: "Altista oculta forte", what: "tendência confirmada" };

describe("IFR com o preço ao vivo (10/12/2026)", () => {
  it("pré/pós: usa o preço estendido mais novo; no pregão, o regular", () => {
    expect(quotePx({ p: 100, t: 10, xp: 98, xk: "post", xt: 20 })).toEqual({ px: 98, ses: "post", at: 20 }); // prettier-ignore
    expect(quotePx({ p: 100, t: 30, xp: 98, xk: "pre", xt: 20 })).toEqual({ px: 100, ses: "reg", at: 30 }); // prettier-ignore
    expect(quotePx({ p: 100 })).toMatchObject({ px: 100, ses: "reg" });
    expect(quotePx(null)).toBeNull();
  });

  it("caindo = queda ≥ max(0,5 ATR, 0,3%) contra 3 barras atrás", () => {
    const closes = [100, 100.2, 100.1, 100, 99.9];
    expect(liveMove(99.9, closes, 0.4)).toMatchObject({ ref: 100.1, falling: false }); // −0,2 < 0,30 (0,3% de 100,1)
    expect(liveMove(99.7, closes, 0.4).falling).toBe(true);
    expect(liveMove(100.5, closes, 0.4).rising).toBe(true);
    expect(liveMove(100, [1, 2], 0.4)).toBeNull();
  });

  it("divergência forte NÃO vira compra sozinha (11/12/2026, research: só alerta)", () => {
    const free = screenTodo(read, null, false, hot, null);
    expect(free.label).not.toBe("Comprar: alta confirmada");
  });

  it("caso NVDA: compra com o preço caindo agora vira 'Aguardar: preço caindo agora'", () => {
    const free = screenTodo(read, null, true, hot, null);
    expect(free).toMatchObject({ tone: "buy" });
    const live = liveMove(99, [100, 100, 100, 100], 0.3);
    const t = screenTodo(read, null, true, hot, live);
    expect(t).toMatchObject({ label: "Aguardar: preço caindo agora", tone: "wait", blocked: free.label }); // prettier-ignore
    expect(t.tip).toMatch(/caiu −1\.0%/);
  });

  it("venda/proteção nunca é travada pelo preço", () => {
    const live = liveMove(99, [100, 100, 100, 100], 0.3);
    const t = screenTodo({ ...read, side: 1 }, "EXAUSTAO", false, null, live);
    expect(t.tone).toBe("sell");
  });
});

describe("ordem das seções do dock", () => {
  const G = [{ id: "home" }, { id: "ifr" }, { id: "market" }, { id: "wallet" }];
  it("segue a ordem salva; seção nova vai para o fim", () => {
    expect(orderGroups(G, ["wallet", "home"]).map((g) => g.id)).toEqual(["wallet", "home", "ifr", "market"]); // prettier-ignore
    expect(orderGroups(G, undefined).map((g) => g.id)).toEqual(["home", "ifr", "market", "wallet"]);
    expect(orderGroups(G, ["x", "ifr"]).map((g) => g.id)).toEqual(["ifr", "home", "market", "wallet"]); // prettier-ignore
  });
});

describe("regras de 11/12/2026: histerese e sem compra tardia", () => {
  it("liveMove marca esticado com alta ≥ 1 ATR em 30 min", async () => {
    const { liveMove } = await import("../assets/rsi-live.js");
    const closes = [100, 100.2, 100.4, 100.6, 100.8, 101];
    expect(liveMove(101.2, closes, 1).late).toBe(true);
    expect(liveMove(100.5, closes, 1).late).toBe(false);
  });
  it("screenTodo troca compra por espera quando esticado; venda não é travada", async () => {
    const { screenTodo } = await import("../assets/rsi-live.js");
    const read = { ok: true, side: 1 };
    const div = { hot: true, label: "x", what: "y" };
    // compra vinda do ✅ (a divergência não compra mais sozinha)
    expect(screenTodo(read, null, true, div, { late: true, up30: 0.012 }).label).toBe(
      "Aguardar: esticado, espere recuo",
    );
    expect(screenTodo(read, null, true, div, { late: false }).tone).toBe("buy");
  });
  it("steadyTodo só troca após 2 barras; proteger troca na hora", async () => {
    const { steadyTodo } = await import("../assets/rsi-live.js");
    const A = { label: "Manter", tone: "hold" },
      B = { label: "Comprar", tone: "buy" },
      S = { label: "Proteger", tone: "sell" };
    let r = steadyTodo(null, A, 0);
    r = steadyTodo(r.mem, B, 300);
    expect(r.todo.label).toBe("Manter");
    expect(r.todo.pending).toBe("Comprar");
    r = steadyTodo(r.mem, B, 300);
    expect(r.todo.label).toBe("Manter");
    r = steadyTodo(r.mem, B, 600);
    expect(r.todo.label).toBe("Comprar");
    r = steadyTodo(r.mem, S, 900);
    expect(r.todo.label).toBe("Proteger");
  });
});
