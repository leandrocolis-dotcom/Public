// Motor Intraday no pré e no pós (pedido do usuário, 15/12/2026): cada trecho é uma instância própria do motor
// (minuto 1 = início do trecho), só M2 e M3; o pregão regular segue igual. Dados sintéticos.
import { describe, expect, it } from "vitest";
import { createEngine } from "../assets/ix-engine.js";
import { nyEpoch, segOfClose, sessionOf } from "../assets/ix-clock.js";
import { closedBars, segmentsFor } from "../assets/ix-feed.js";
import { ixPushAlerts } from "../assets/ix-push.js";
import { ixSummary } from "../assets/ix-summary.js";
import { ixWindow } from "../api/push-alerts.js";
import { DATE, SES } from "./ix-helpers.js";
import { T45_BARS } from "./ix-fixtures.js";

const PRE = sessionOf(DATE, { seg: "pre" });
const POST = sessionOf(DATE, { seg: "post" });
const shift = (bars, ses) => bars.map((b) => ({ ...b, t: b.t - SES.openT + ses.openT }));
const items = (bars) => bars.map((b) => ({ type: "bar", bar: b }));
const m2Kinds = (log, ses) =>
  log.filter((e) => e.mod === "M2" && e.var === "E5").map((e) => `${(e.t - ses.openT) / 60} ${e.kind} ${e.dir ?? ""}`); // prettier-ignore
/** Série da API (t = INÍCIO da barra) a partir de candles com t = fechamento. */
const series = (bars) => ({
  t: bars.map((b) => b.t - 60),
  o: bars.map((b) => b.o),
  h: bars.map((b) => b.h),
  l: bars.map((b) => b.l),
  c: bars.map((b) => b.c),
  v: bars.map((b) => b.v),
});

describe("relógio dos trechos", () => {
  it("pré 4:00–9:30 (330 min), pregão 9:30–16:00, pós 16:00–20:00 (240 min)", () => {
    expect(PRE).toMatchObject({ seg: "pre", openT: nyEpoch(DATE, 4, 0), closeT: SES.openT, closeMin: 330 }); // prettier-ignore
    expect(SES.seg).toBe("regular");
    expect(POST).toMatchObject({ seg: "post", openT: SES.closeT, closeT: nyEpoch(DATE, 20, 0), closeMin: 240 }); // prettier-ignore
  });
  it("pregão encurtado (24/12): pós 13:00–17:00", () => {
    const p = sessionOf("2026-12-24", { seg: "post" });
    expect(p.openT).toBe(nyEpoch("2026-12-24", 13, 0));
    expect(p.closeMin).toBe(240);
  });
  it("trecho pelo fechamento do candle", () => {
    expect(segOfClose(nyEpoch(DATE, 4, 1), DATE)).toBe("pre");
    expect(segOfClose(nyEpoch(DATE, 9, 30), DATE)).toBe("pre");
    expect(segOfClose(nyEpoch(DATE, 9, 31), DATE)).toBe("regular");
    expect(segOfClose(nyEpoch(DATE, 16, 0), DATE)).toBe("regular");
    expect(segOfClose(nyEpoch(DATE, 16, 1), DATE)).toBe("post");
    expect(segOfClose(nyEpoch(DATE, 20, 0), DATE)).toBe("post");
    expect(segOfClose(nyEpoch(DATE, 20, 1), DATE)).toBe(null);
  });
});

describe("motor no pré e no pós", () => {
  const regular = createEngine({ sym: "XYZ", ses: SES, prevClose: 40.1 });
  for (const it of items(T45_BARS())) regular.feed(it);
  for (const ses of [PRE, POST]) {
    it(`${ses.seg}: mesmas velas → mesma tendência (M2) do pregão, sem M1, eventos com seg`, () => {
      const eng = createEngine({ sym: "XYZ", ses });
      for (const it of items(shift(T45_BARS(), ses))) eng.feed(it);
      expect(m2Kinds(eng.log, ses)).toEqual(m2Kinds(regular.log, SES));
      expect(m2Kinds(eng.log, ses).some((x) => x.includes("CONFIRMADA alta"))).toBe(true);
      expect(eng.log.some((e) => e.mod === "M1")).toBe(false);
      expect(eng.log.filter((e) => e.mod !== "ENG").every((e) => e.seg === ses.seg)).toBe(true);
      expect(eng.snapshot().seg).toBe(ses.seg);
      const open = createEngine({ sym: "XYZ", ses });
      for (const it of items(shift(T45_BARS().slice(0, -5), ses))) open.feed(it);
      expect(open.snapshot().m2.E5.state).toBe("CONFIRMADA");
      const fin = open.feed({ type: "close" });
      expect(fin.find((e) => e.var === "E5" && e.kind === "ENCERRADA")).toMatchObject({ t: ses.closeT }); // prettier-ignore
    });
  }
  it("pregão regular sem `seg` nos eventos (registro igual ao de antes)", () => {
    expect(regular.log.every((e) => !("seg" in e))).toBe(true);
  });
  it("M3 com posição no pós: deterioração com segmento do trecho", () => {
    const eng = createEngine({ sym: "XYZ", ses: POST, position: { qty: 10, avg: 39, limit: 39.95 } }); // prettier-ignore
    const out = [];
    for (const it of items(shift(T45_BARS(), POST))) out.push(...eng.feed(it));
    const lim = out.find((e) => e.mod === "M3" && e.kind === "LIMITE");
    expect(lim).toMatchObject({ segmento: "post" });
  });
});

describe("feed: barras do dia separadas por trecho", () => {
  const pre = shift(T45_BARS(), PRE);
  const reg = T45_BARS().slice(0, 30);
  it("segmentsFor devolve pré e pregão em ordem, cada um com as suas velas", () => {
    const segs = segmentsFor(series([...pre, ...reg]), reg.at(-1).t + 30);
    expect(segs.map((x) => x.ses.seg)).toEqual(["pre", "regular"]);
    expect(segs[0].bars).toHaveLength(pre.length);
    expect(segs[1].bars).toHaveLength(30);
  });
  it("barra do Yahoo com início fora do minuto (19:59:58) vai para o minuto; repetida sai", () => {
    const s = { t: [nyEpoch(DATE, 19, 58), nyEpoch(DATE, 19, 59) - 2, nyEpoch(DATE, 19, 59) + 58], o: [1, 1, 1], h: [1, 1, 1], l: [1, 1, 1], c: [1, 1, 1], v: [1, 1, 1] }; // prettier-ignore
    expect(closedBars(s, nyEpoch(DATE, 21, 0)).map((b) => b.t)).toEqual([nyEpoch(DATE, 19, 59), nyEpoch(DATE, 20, 0)]); // prettier-ignore
  });
});

describe("vela em formação (início fora do minuto)", () => {
  it("no meio do trecho fica de fora mesmo com resposta velha; só a última vela do trecho entra", () => {
    const s = { t: [nyEpoch(DATE, 9, 5), nyEpoch(DATE, 9, 6) + 22], o: [1, 1], h: [1, 1], l: [1, 1], c: [1, 1], v: [1, 1] }; // prettier-ignore
    expect(closedBars(s, nyEpoch(DATE, 9, 30)).map((b) => b.t)).toEqual([nyEpoch(DATE, 9, 6)]);
  });
});

describe("push e coluna no pré/pós", () => {
  const pre = shift(T45_BARS(), PRE);
  const conf = createEngine({ sym: "XYZ", ses: PRE });
  for (const it of items(pre)) conf.feed(it);
  const tConf = conf.log.find((e) => e.mod === "M2" && e.var === "E5" && e.kind === "CONFIRMADA").t; // prettier-ignore
  it("aviso da alta confirmada no pré, com o selo · pré", () => {
    const r = ixPushAlerts({ syms: ["XYZ"], series: { XYZ: series(pre) }, quotes: {}, nowS: tConf + 25 }); // prettier-ignore
    const a = r.alerts.find((x) => /confirmada/.test(x.title));
    expect(a?.title).toMatch(/· pré$/);
    expect(r.cov).toHaveLength(0); // cobertura gravada só do pregão regular (1 linha por dia)
    expect(r.log.length).toBeGreaterThan(0);
  });
  it("coluna: rótulo com o trecho", () => {
    expect(ixSummary(conf.log, conf.snapshot()).label).toMatch(/^Pré · /);
  });
  it("janela do push: 4:00 até 6 min depois das 20:00; madrugada e fim de semana fora", () => {
    const at = (d, h, m) => nyEpoch(d, h, m) * 1000;
    expect(ixWindow(at(DATE, 3, 59))).toBe(false);
    expect(ixWindow(at(DATE, 4, 0))).toBe(true);
    expect(ixWindow(at(DATE, 12, 0))).toBe(true);
    expect(ixWindow(at(DATE, 19, 59))).toBe(true);
    expect(ixWindow(at(DATE, 20, 0))).toBe(true);
    expect(ixWindow(at(DATE, 20, 5))).toBe(true);
    expect(ixWindow(at(DATE, 20, 6))).toBe(false);
    expect(ixWindow(at("2026-12-13", 10, 0))).toBe(false);
  });
});
