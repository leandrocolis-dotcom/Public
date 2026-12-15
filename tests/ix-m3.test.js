// Motor Intraday V1 — M3 (risco da posição comprada): limite do usuário e deterioração. Testes T50–T53, T56 e o
// pedaço de T59 que cabe ao M3. Horário = FECHAMENTO do candle (relógio de NY), tick 0,01.
import { describe, expect, it } from "vitest";
import { createCycle } from "../assets/ix-cycle.js";
import { FLAG } from "../assets/ix-params.js";
import { createM3 } from "../assets/ix-m3.js";
import { M, SES, T, bar, fiveBars, flat } from "./ix-helpers.js";

const POS = { qty: 100, avg: 25, limit: 24.5 };

/** Ciclo + M3: cada candle passa por onBar e deteriorate (como o motor faz). Devolve os eventos por fechamento. */
function rig(position = POS, { halts = [], ses = SES } = {}) {
  const cyc = createCycle(SES, { halts });
  const m3 = createM3({ position, ses });
  const log = [];
  const feed = (bars) => {
    const out = [];
    for (const b of bars) {
      const r = cyc.next(b);
      if (!r.ok) throw new Error(`candle recusado: ${r.why}`);
      const ev = [...m3.onBar(r.ctx), ...m3.deteriorate(r.ctx)];
      log.push(...ev);
      out.push(...ev);
    }
    return out;
  };
  return { cyc, m3, log, feed };
}

const kinds = (ev) => ev.map((e) => `${e.kind}:${e.var}`);

describe("criação", () => {
  it("sem posição (null ou qty ≤ 0) o M3 não existe", () => {
    expect(createM3({ position: null })).toBeNull();
    expect(createM3({ position: { ...POS, qty: 0 } })).toBeNull();
    expect(createM3({ position: { ...POS, qty: -5 } })).toBeNull();
  });
  it("limite inválido (não nulo) é erro de entrada, não vira padrão", () => {
    expect(() => createM3({ position: { ...POS, limit: Number.NaN } })).toThrow();
    expect(() => createM3({ position: { ...POS, limit: -1 } })).toThrow();
  });
  it("limite null: monitor de limite inativo (caso não especificado), deterioração segue", () => {
    const { m3, feed } = rig({ ...POS, limit: null });
    expect(m3.onQuote({ p: 1, t: T("09:40") })).toEqual([]);
    feed(flat("09:31", "09:34", 25));
    const ev = feed([bar("09:35", 25, 25, 24.9, 24.9)]);
    expect(kinds(ev)).toEqual(["DETERIORACAO:a3"]);
    const s = m3.snapshot();
    expect(s).toMatchObject({ limit: null, limitActive: false, limitHit: false });
    expect(s.ne.map((x) => x.caso)).toContain("limite_ausente");
  });
});

describe("T50 — limite com cotação × só OHLC", () => {
  it("cotação intrabar toca o limite → evento imediato com horário intrabar", () => {
    const { m3, feed } = rig();
    feed(flat("09:31", "09:59", 25));
    expect(m3.onQuote({ p: 24.6, t: T("10:00") + 15 })).toEqual([]);
    const ev = m3.onQuote({ p: 24.49, t: T("10:00") + 32 });
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({
      mod: "M3",
      kind: "LIMITE",
      var: "cotacao",
      t: T("10:00") + 32,
      min: M("10:01"), // a cotação cai no candle que fecha às 10:01
      limite: 24.5,
      preco: 24.49,
      fonte: "cotacao",
      horarioIntrabar: T("10:00") + 32,
      candle: null,
      segmento: "regular",
      posicao: { qty: 100, avg: 25 },
    });
    expect(ev[0].flags).not.toContain(FLAG.NE);
    // o candle das 10:01 (coberto por cotação) não gera outro evento de limite
    const ev2 = feed([bar("10:01", 25, 25, 24.4, 24.8)]);
    expect(ev2.filter((e) => e.kind === "LIMITE")).toEqual([]);
    expect(m3.snapshot()).toMatchObject({ limitHit: true, limitT: T("10:00") + 32, limitSrc: "cotacao" }); // prettier-ignore
  });
  it("só OHLC → evento atribuído ao candle, sem horário intrabar", () => {
    const { m3, feed } = rig();
    feed(flat("09:31", "10:00", 25));
    const ev = feed([bar("10:01", 25, 25, 24.45, 24.7)]).filter((e) => e.kind === "LIMITE");
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({
      kind: "LIMITE",
      var: "ohlc",
      t: T("10:01"),
      min: M("10:01"),
      fonte: "ohlc",
      horarioIntrabar: null,
      candle: T("10:01"),
      minima: 24.45,
      preco: null,
    });
    expect(m3.snapshot()).toMatchObject({ limitHit: true, limitT: null, limitCandleT: T("10:01"), limitSrc: "ohlc" }); // prettier-ignore
  });
  it("toque exato (p = limite) dispara, marcado como caso não especificado", () => {
    const { m3 } = rig();
    const [e] = m3.onQuote({ p: 24.5, t: T("10:00") + 5 });
    expect(e.kind).toBe("LIMITE");
    expect(e.flags).toContain(FLAG.NE);
    expect(e.ne).toMatch(/toque exato/);
  });
  it("limite tocado de novo na sessão → sem novo evento (uma vez por sessão; caso não especificado)", () => {
    const { m3 } = rig();
    expect(m3.onQuote({ p: 24.4, t: T("10:00") + 5 })).toHaveLength(1);
    expect(m3.onQuote({ p: 24.8, t: T("10:00") + 20 })).toEqual([]);
    expect(m3.onQuote({ p: 24.3, t: T("10:00") + 40 })).toEqual([]);
    expect(m3.snapshot()).toMatchObject({ limitTouches: 2, limitT: T("10:00") + 5 });
    expect(m3.snapshot().ne.map((x) => x.caso)).toContain("limite_repetido");
  });
  it("cotações cobriram o candle sem tocar, mas a mínima do OHLC tocou → log sem LIMITE (caso não especificado)", () => {
    const { m3, feed } = rig();
    feed(flat("09:31", "10:00", 25));
    m3.onQuote({ p: 24.7, t: T("10:00") + 10 });
    m3.onQuote({ p: 24.6, t: T("10:00") + 50 });
    const ev = feed([bar("10:01", 24.8, 24.8, 24.45, 24.6)]);
    expect(kinds(ev)).toContain("limite_ohlc_sem_cotacao:ohlc");
    expect(ev.find((e) => e.kind === "limite_ohlc_sem_cotacao").flags).toContain(FLAG.NE);
    expect(ev.filter((e) => e.kind === "LIMITE")).toEqual([]);
    expect(m3.snapshot().limitHit).toBe(false);
  });
  it("cotação de pré-mercado conta para o limite, marcada como caso não especificado", () => {
    const { m3 } = rig();
    const [e] = m3.onQuote({ p: 24.1, t: T("08:15") });
    expect(e).toMatchObject({ kind: "LIMITE", segmento: "pre", min: null });
    expect(e.flags).toContain(FLAG.NE);
  });
  it("sem sessão conhecida, o segmento vem de `s`; desconhecido é marcado", () => {
    const m3 = createM3({ position: POS });
    const [e] = m3.onQuote({ p: 24.1, t: T("10:00"), s: "regular" });
    expect(e).toMatchObject({ segmento: "regular", min: null });
    expect(e.flags).not.toContain(FLAG.NE);
    const m3b = createM3({ position: POS });
    const [e2] = m3b.onQuote({ p: 24.1, t: T("10:00") });
    expect(e2.segmento).toBeNull();
    expect(e2.flags).toContain(FLAG.NE);
  });
  it("cotação inválida não é preço: ignorada e contada", () => {
    const { m3 } = rig();
    expect(m3.onQuote({ p: Number.NaN, t: T("10:00") })).toEqual([]);
    expect(m3.onQuote({ p: 0, t: T("10:00") })).toEqual([]);
    expect(m3.snapshot()).toMatchObject({ quotesRejected: 2, limitHit: false });
  });
});

describe("T51 — limite sem candles e sem tendência", () => {
  it("cotação dispara antes de qualquer candle (sem fita, sem ciclo)", () => {
    const m3 = createM3({ position: POS, ses: SES });
    const [e] = m3.onQuote({ p: 24.2, t: T("09:30") + 20 }); // 09:30:20 → candle do minuto 1
    expect(e).toMatchObject({ kind: "LIMITE", fonte: "cotacao", min: 1 });
  });
  it("com candles faltando: cotação dispara no buraco; OHLC dispara no 1º candle após o buraco", () => {
    const a = rig();
    a.feed(flat("09:31", "09:33", 25));
    // 09:34–09:40 sem candle
    expect(a.m3.onQuote({ p: 24.3, t: T("09:37") + 10 })[0]).toMatchObject({ kind: "LIMITE", min: M("09:38") }); // prettier-ignore

    const b = rig();
    b.feed(flat("09:31", "09:33", 25));
    const ev = b.feed([bar("09:41", 24.9, 24.9, 24.4, 24.6)]);
    expect(kinds(ev)).toEqual(["LIMITE:ohlc", "janela_incompleta:a3", "janela_incompleta:a5"]);
    expect(b.cyc.tape.bars.has(M("09:35"))).toBe(false); // nada fabricado
  });
});

// Fixture de T33 (pivôs 10:05 = 60,00 e 10:15 = 60,30; o de 10:15 confirma às 10:20): fundo ascendente 60,30.
const T33 = [
  ["10:00", { o: 60.3, h: 60.4, l: 60.2, c: 60.3 }],
  ["10:05", { o: 60.3, h: 60.5, l: 60.0, c: 60.4 }],
  ["10:10", { o: 60.4, h: 60.8, l: 60.4, c: 60.6 }],
  ["10:15", { o: 60.6, h: 60.6, l: 60.3, c: 60.5 }],
  ["10:20", { o: 60.5, h: 60.95, l: 60.45, c: 60.9 }],
];
const POS60 = { qty: 10, avg: 60.5, limit: 55 };

describe("T52 — deterioração (a) e (b) independentes de M2", () => {
  it("(a) e (b) gravadas em paralelo a partir da estrutura de 5 min, sem nenhuma entrada de M2", () => {
    const { m3, feed } = rig(POS60);
    for (const [hm, c] of T33) feed(fiveBars(hm, c));
    expect(m3.snapshot().ascLow).toMatchObject({ level: 60.3, confirmedT: T("10:20") });
    // 10:21: close 60,40 < 60,45 (menor mínima 10:18–10:20) → (a); 60,40 ≥ 60,30 → sem (b)
    const e1 = feed([bar("10:21", 60.9, 60.9, 60.38, 60.4)]);
    expect(kinds(e1)).toEqual(["DETERIORACAO:a3", "DETERIORACAO:a5"]);
    expect(e1[0]).toMatchObject({ regra: "a", n: 3, nivel: 60.45, close: 60.4, primeira: true, consecutivos: 1, shadow: false, posicao: { qty: 10, avg: 60.5 } }); // prettier-ignore
    expect(e1[1]).toMatchObject({ regra: "a", n: 5, shadow: true });
    expect(e1[0].flags).not.toContain(FLAG.NO_ASC);
    // 10:22: close 60,20 < 60,30 → (b); (a) repete (registrada, marcada como repetição)
    const e2 = feed([bar("10:22", 60.4, 60.4, 60.15, 60.2)]);
    expect(kinds(e2)).toEqual(["DETERIORACAO:a3", "DETERIORACAO:a5", "DETERIORACAO:b"]);
    expect(e2[0]).toMatchObject({ primeira: false, consecutivos: 2 });
    expect(e2[0].flags).toContain(FLAG.NE);
    expect(e2[2]).toMatchObject({ regra: "b", nivel: 60.3, close: 60.2, primeira: true, fundo: { t: T("10:15"), level: 60.3, confirmedT: T("10:20") } }); // prettier-ignore
    expect(e2[2].flags).not.toContain(FLAG.NE);
  });
  it("T37: o 5 min fecha abaixo do protegido (M2 invalidaria) e M3 registra (a) e (b) no mesmo fechamento", () => {
    const { feed } = rig(POS60);
    for (const [hm, c] of T33) feed(fiveBars(hm, c));
    feed(flat("10:21", "10:24", 60.8));
    // 10:25 fecha o 5 min completo em 60,15 < protegido 60,30 de T33
    const ev = feed([bar("10:25", 60.8, 60.8, 60.1, 60.15)]);
    expect(kinds(ev)).toEqual(["DETERIORACAO:a3", "DETERIORACAO:a5", "DETERIORACAO:b"]);
  });
  it("sem pivô disponível: só (a)", () => {
    const { m3, feed } = rig(POS60);
    feed(flat("09:31", "09:40", 60.5));
    const ev = feed([bar("09:41", 60.5, 60.5, 60.3, 60.35)]);
    expect(kinds(ev)).toEqual(["DETERIORACAO:a3", "DETERIORACAO:a5"]);
    expect(m3.snapshot().detB).toMatchObject({ active: false });
  });
});

describe("T56 — sem dois fundos ascendentes confirmados", () => {
  it("(b) inativa com flag sem_fundo_ascendente; (a) segue ativa", () => {
    const { m3, feed } = rig(POS60);
    for (const [hm, c] of T33.slice(0, 4)) feed(fiveBars(hm, c)); // só o pivô de 10:05 confirmado
    expect(m3.snapshot().ascLow).toBeNull();
    const ev = feed([bar("10:16", 60.5, 60.5, 59.9, 59.95)]);
    expect(kinds(ev)).toEqual(["DETERIORACAO:a3", "DETERIORACAO:a5"]);
    expect(ev[0].flags).toContain(FLAG.NO_ASC);
    expect(m3.snapshot().detB).toMatchObject({ active: false, flags: [FLAG.NO_ASC] });
  });
  it("fundos descendentes não contam como ascendentes", () => {
    const { m3, feed } = rig(POS60);
    const rows = [
      ["10:00", { o: 60.3, h: 60.4, l: 60.2, c: 60.3 }],
      ["10:05", { o: 60.3, h: 60.5, l: 60.0, c: 60.4 }],
      ["10:10", { o: 60.4, h: 60.8, l: 60.4, c: 60.6 }],
      ["10:15", { o: 60.6, h: 60.6, l: 59.8, c: 60.5 }],
      ["10:20", { o: 60.5, h: 60.95, l: 60.45, c: 60.9 }],
    ];
    for (const [hm, c] of rows) feed(fiveBars(hm, c));
    expect(m3.snapshot().ascLow).toBeNull();
    expect(m3.snapshot().detB.flags).toEqual([FLAG.NO_ASC]);
  });
});

describe("janela completa na deterioração (seção 1, T59)", () => {
  it("início da sessão: sem evento; minuto faltando: janela_incompleta, nada fabricado", () => {
    const { feed, cyc } = rig(POS60);
    expect(feed(flat("09:31", "09:33", 60.5))).toEqual([]); // inicio_sessao
    feed(flat("09:34", "09:36", 60.5));
    const ev = feed([bar("09:38", 60.5, 60.5, 60.0, 60.1)]); // falta 09:37
    expect(kinds(ev)).toEqual(["janela_incompleta:a3", "janela_incompleta:a5"]);
    expect(ev[0]).toMatchObject({ why: "dado_faltante", missing: [M("09:37")], shadow: false });
    expect(ev[0].flags).toContain(FLAG.WIN);
    expect(cyc.tape.bars.has(M("09:37"))).toBe(false);
  });
  it("paralisação na janela → janela_incompleta com pos_paralisacao", () => {
    const { feed } = rig(POS60, { halts: [[M("09:40"), M("09:40")]] });
    feed(flat("09:31", "09:41", 60.5));
    const ev = feed([bar("09:42", 60.5, 60.5, 60.0, 60.1)]);
    expect(ev[0]).toMatchObject({ kind: "janela_incompleta", why: "paralisacao" });
    expect(ev[0].flags).toEqual(expect.arrayContaining([FLAG.WIN, FLAG.HALT]));
  });
});

describe("T53 — ETF inverso", () => {
  it("SOXS (inverso pela tabela do app): alta do subjacente = deterioração para quem está comprado", () => {
    const m3 = createM3({ position: { ...POS, sym: "SOXS" } });
    expect(m3.snapshot()).toMatchObject({ inverse: true, underlying: "SOXX" });
    const up = m3.underlyingText(1.2);
    expect(up).toMatch(/alta do subjacente/);
    expect(up).toMatch(/deterioração para quem está comprado no ETF/);
    expect(up).toMatch(/1,20%/);
    expect(m3.underlyingText(-0.8)).toMatch(
      /queda do subjacente.*a favor de quem está comprado no ETF/,
    );
  });
  it("SOXL (não inverso): alta do subjacente não é deterioração", () => {
    const m3 = createM3({ position: { ...POS, sym: "SOXL" } });
    expect(m3.underlyingText(1.2)).not.toMatch(/deterioração/);
    expect(m3.underlyingText(-1.2)).toMatch(/deterioração/);
  });
  it("inverso informado fora da tabela; contradição com a tabela é erro", () => {
    const m3 = createM3({ position: { ...POS, inverse: true, underlying: "XYZ" } });
    expect(m3.underlyingText(2)).toMatch(/XYZ.*deterioração para quem está comprado no ETF/);
    expect(() => createM3({ position: { ...POS, sym: "SOXS", inverse: false } })).toThrow();
  });
  it("variação indisponível → texto explícito", () => {
    const m3 = createM3({ position: { ...POS, sym: "SQQQ" } });
    expect(m3.underlyingText(null)).toMatch(/indisponível/);
  });
});
