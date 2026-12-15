// Motor Intraday V1 — integração (seções 5, 6 e 0 da spec): precedência, consolidação do push, paridade
// streaming × replay (T49), abertura oficial depois do proxy (T15) e o caminho do servidor (ix-push.js).
import { describe, expect, it } from "vitest";
import { createEngine, replay } from "../assets/ix-engine.js";
import { createNotifier, pushable } from "../assets/ix-notify.js";
import { evKey, ixPushAlerts } from "../assets/ix-push.js";
import { SES, T, bar } from "./ix-helpers.js";
import { T1, T45_BARS, neutral } from "./ix-fixtures.js";

const items = (bars) => bars.map((b) => ({ type: "bar", bar: b }));
const strip = (log) => JSON.parse(JSON.stringify(log));

describe("T49 paridade streaming × replay", () => {
  it("mesma sequência de itens → eventos idênticos (inclusive seq e flags)", () => {
    const seq = [...items([...T1, ...neutral("09:40", "10:30", 25.2)]), { type: "close" }];
    const live = createEngine({ sym: "XYZ", ses: SES, prevClose: 29 });
    const got = [];
    for (const it of seq) got.push(...live.feed(it));
    const rep = replay({ sym: "XYZ", ses: SES, prevClose: 29 }, seq);
    expect(strip(got)).toEqual(strip(rep.log));
    expect(rep.log.length).toBeGreaterThan(0);
    expect(rep.log.some((e) => e.mod === "M1" && e.kind === "ALERTA" && e.var === "A")).toBe(true);
  });
});

describe("encerramento no fechamento regular", () => {
  it("tendência confirmada → ENCERRADA no close, com o ATR do último fechamento (sem erro)", () => {
    const eng = createEngine({ sym: "XYZ", ses: SES, prevClose: 40.1 });
    for (const it of items(T45_BARS().slice(0, -5))) eng.feed(it);
    expect(eng.snapshot().m2.E5.state).toBe("CONFIRMADA");
    const out = eng.feed({ type: "close" });
    const enc = out.find((e) => e.mod === "M2" && e.var === "E5" && e.kind === "ENCERRADA");
    expect(enc).toMatchObject({ t: SES.closeT });
    expect(enc).toHaveProperty("atr1m");
    expect(eng.feed({ type: "close" })).toEqual([]);
  });
});

describe("T15 abertura oficial depois do proxy", () => {
  it("proxy no 1º candle; oficial às 09:40 não reescreve o alerta das 09:39", () => {
    const eng = createEngine({ sym: "XYZ", ses: SES, prevClose: 29 });
    for (const it of items(T1)) eng.feed(it);
    const a = eng.log.find((e) => e.mod === "M1" && e.kind === "ALERTA");
    expect(a).toBeTruthy();
    const before = JSON.stringify(a);
    expect(eng.snapshot().openRef.origem).toBe("proxy_primeiro_candle");
    const ev = eng.feed({ type: "open", px: 29.4, t: T("09:40"), origem: "oficial" });
    expect(ev[0]).toMatchObject({ kind: "OPEN_REF", origem: "oficial", px: 29.4 });
    eng.feed({ type: "bar", bar: bar("09:40", 25.2, 25.3, 25.1, 25.2) });
    expect(JSON.stringify(eng.log.find((e) => e.seq === a.seq))).toBe(before);
    expect(eng.snapshot().openRef.origem).toBe("oficial");
    // 2ª oficial é ignorada
    expect(eng.feed({ type: "open", px: 30, t: T("09:41"), origem: "oficial" })).toEqual([]);
  });
});

describe("T37 precedência: INVALIDADA do 5 min, sem SOB_PRESSAO; M3 avalia no mesmo fechamento", () => {
  it("11:20: INVALIDADA (E5) e deterioração do M3 com posição", () => {
    const eng = createEngine({ sym: "XYZ", ses: SES, prevClose: 40.1, position: { qty: 10, avg: 40, limit: 35 } }); // prettier-ignore
    for (const it of items(T45_BARS())) eng.feed(it);
    const at = eng.log.filter((e) => e.t === T("11:20"));
    const e5 = at.filter((e) => e.mod === "M2" && e.var === "E5");
    expect(e5.map((e) => e.kind)).toContain("INVALIDADA");
    expect(e5.map((e) => e.kind)).not.toContain("SOB_PRESSAO");
    expect(at.some((e) => e.mod === "M3" && e.kind === "DETERIORACAO")).toBe(true);
    // ordem: M3 deterioração depois do M2 (passo 5 após o passo 2)
    const iInv = at.findIndex((e) => e.kind === "INVALIDADA" && e.var === "E5");
    const iDet = at.findIndex((e) => e.mod === "M3" && e.kind === "DETERIORACAO");
    expect(iDet).toBeGreaterThan(iInv);
  });
});

const ev = (o) => ({ seq: Math.random(), t: T("09:39"), flags: [], ...o });

describe("push e deduplicação (seção 6)", () => {
  it("T17: A e B no mesmo fechamento → um push A+B; B depois com A ativo → só card", () => {
    const n = createNotifier({ sym: "XYZ", date: SES.date });
    const r1 = n.take([ev({ mod: "M1", var: "A", kind: "ALERTA", id: "a1" }), ev({ mod: "M1", var: "B", kind: "ALERTA", id: "b1" })]); // prettier-ignore
    expect(r1.pushes).toHaveLength(1);
    expect(r1.pushes[0].key).toContain("M1.ALERTA.A+M1.ALERTA.B");
    const r2 = n.take([ev({ mod: "M1", var: "D", kind: "ALERTA", id: "d1", t: T("09:45") })]);
    expect(r2.pushes).toHaveLength(0);
    expect(r2.cardOnly[0].why).toBe("alerta_de_abertura_ativo");
    // invalidação de todos → novo alerta volta a ter push
    n.take([ev({ mod: "M1", kind: "INVALIDADO", alertId: "a1" }), ev({ mod: "M1", kind: "INVALIDADO", alertId: "b1" }), ev({ mod: "M1", kind: "EXPIRADO", alertId: "d1" })]); // prettier-ignore
    expect(n.take([ev({ mod: "M1", var: "A", kind: "ALERTA", id: "a2", t: T("09:50") })]).pushes).toHaveLength(1); // prettier-ignore
  });
  it("T48: A às 09:39 e EMERGENTE de alta dentro de 10 min com A ativo → só card", () => {
    const n = createNotifier({ sym: "XYZ", date: SES.date });
    n.take([ev({ mod: "M1", var: "A", kind: "ALERTA", id: "a1" })]);
    const r = n.take([ev({ mod: "M2", var: "E5", kind: "EMERGENTE", dir: "alta", t: T("09:45") })]);
    expect(r.pushes).toHaveLength(0);
    expect(r.cardOnly[0].why).toBe("dedup_abertura");
  });
  it("tendência: push só da alta e só da instância principal; sombra e SOB_PRESSAO sem push", () => {
    expect(pushable({ mod: "M2", var: "E5", kind: "CONFIRMADA", dir: "alta" })).toBe(true);
    expect(pushable({ mod: "M2", var: "E5", kind: "CONFIRMADA", dir: "baixa" })).toBe(false);
    expect(pushable({ mod: "M2", var: "D20", kind: "EMERGENTE", dir: "alta", shadow: true })).toBe(false); // prettier-ignore
    expect(pushable({ mod: "M2", var: "E5", kind: "SOB_PRESSAO", dir: "alta" })).toBe(false);
    expect(pushable({ mod: "M2", var: "E5", kind: "ENCERRADA", dir: "alta" })).toBe(false);
  });
  it("deterioração: push só na 1ª de cada sequência; sombra nunca", () => {
    expect(pushable({ mod: "M3", var: "a", kind: "DETERIORACAO", primeira: true })).toBe(true);
    expect(pushable({ mod: "M3", var: "a", kind: "DETERIORACAO", primeira: false })).toBe(false);
    expect(pushable({ mod: "M3", var: "a5", kind: "DETERIORACAO", primeira: true, shadow: true })).toBe(false); // prettier-ignore
  });
});

/** Série do Yahoo (t = INÍCIO da barra) a partir de candles do teste (t = fechamento). */
const yahoo = (bars) => ({
  t: bars.map((b) => b.t - 60),
  o: bars.map((b) => b.o),
  h: bars.map((b) => b.h),
  l: bars.map((b) => b.l),
  c: bars.map((b) => b.c),
  v: bars.map((b) => b.v),
});

describe("servidor (ix-push.js): replay a cada minuto, só eventos frescos, chave estável", () => {
  const series = { XYZ: yahoo(T1) };
  const quotes = { XYZ: { pc: 29, ro: null } };
  it("logo após o fechamento das 09:39: push do A; chave repetida não reenvia", () => {
    const nowS = T("09:39") + 25;
    const r = ixPushAlerts({ syms: ["XYZ"], series, quotes, nowS });
    expect(r.alerts).toHaveLength(1);
    expect(r.alerts[0].title).toMatch(/XYZ/);
    const r2 = ixPushAlerts({ syms: ["XYZ"], series, quotes, nowS, sent: new Set([r.alerts[0].key]) }); // prettier-ignore
    expect(r2.alerts).toHaveLength(0);
    expect(new Set(r.log.map((x) => x.ev_key)).size).toBe(r.log.length);
    expect(r.cov[0]).toMatchObject({ sym: "XYZ", day: SES.date });
  });
  it("barra ainda não assentada (< 20 s do fechamento) fica de fora; aviso velho (> 3 min) não sai", () => {
    expect(ixPushAlerts({ syms: ["XYZ"], series, quotes, nowS: T("09:39") + 10 }).alerts).toHaveLength(0); // prettier-ignore
    expect(ixPushAlerts({ syms: ["XYZ"], series, quotes, nowS: T("09:39") + 5 * 60 }).alerts).toHaveLength(0); // prettier-ignore
  });
  it("prefs.ixPush false → sem aviso, registro continua", () => {
    const r = ixPushAlerts({ syms: ["XYZ"], series, quotes, nowS: T("09:39") + 25, prefs: { ixPush: false } }); // prettier-ignore
    expect(r.alerts).toHaveLength(0);
    expect(r.log.length).toBeGreaterThan(0);
  });
  it("evKey estável e distinto para entrada e saída da simulação no mesmo candle", () => {
    const a = { sym: "X", date: "d", mod: "M1", var: "A", kind: "SIM", t: 1, id: "s1:entrada" };
    expect(evKey(a)).not.toBe(evKey({ ...a, id: "s1:saida" }));
    expect(evKey(a)).toBe(evKey({ ...a }));
  });
});
