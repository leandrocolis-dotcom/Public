// Motor Intraday V1 — seção 1 (tempo, janelas, dados faltantes) e estrutura de 5 min (pivô/escada).
import { describe, expect, it } from "vitest";
import {
  addBar,
  atr1m,
  coverage,
  fiveOf,
  floorTick,
  makeTape,
  markMissing,
  minuteOf,
  sessionOf,
  windowBefore,
} from "../assets/ix-clock.js";
import { escadaAt, lastAscendingLow, makeStruct, onFive } from "../assets/ix-struct.js";
import { M, SES, T, addMin, bar, fiveBars, flat } from "./ix-helpers.js";

const feed = (tape, bars) => bars.map((b) => addBar(tape, b));

describe("relógio da sessão", () => {
  it("09:30–09:31 é o minuto 1; 16:00 é o 390", () => {
    expect(minuteOf(T("09:31"), SES)).toBe(1);
    expect(minuteOf(T("16:00"), SES)).toBe(390);
    expect(SES.closeMin).toBe(390);
  });
  it("horário de verão: 01/07/2026 abre às 13:30 UTC", () => {
    expect(new Date(sessionOf("2026-07-01").openT * 1000).toISOString()).toBe(
      "2026-07-01T13:30:00.000Z",
    );
  });
  it("pregão encurtado (24/12/2026) tem 210 minutos", () => {
    expect(sessionOf("2026-12-24").closeMin).toBe(210);
  });
});

describe("fita de 1 min", () => {
  it("T23: candle provisório não entra", () => {
    const tape = makeTape(SES);
    expect(addBar(tape, { ...bar("09:31", 10, 10, 10, 10), prov: true })).toMatchObject({ ok: false, why: "provisorio" }); // prettier-ignore
    expect(tape.bars.size).toBe(0);
  });
  it("pré-mercado nunca entra", () => {
    const tape = makeTape(SES);
    expect(addBar(tape, bar("09:30", 10, 10, 10, 10)).why).toBe("pre_mercado");
  });
  it("candle atrasado/repetido não reescreve o que já foi processado", () => {
    const tape = makeTape(SES);
    feed(tape, [bar("09:31", 10, 10, 10, 10), bar("09:33", 10, 10, 10, 10)]);
    expect(addBar(tape, bar("09:32", 10, 10, 10, 10)).why).toBe("atrasado");
    expect(addBar(tape, bar("09:33", 11, 11, 11, 11)).why).toBe("repetido");
    expect(tape.bars.get(3).c).toBe(10);
  });
  it("T59: minuto sem candle não é fabricado; motivo e cobertura registrados", () => {
    const tape = makeTape(SES);
    feed(
      tape,
      flat("09:31", "09:35", 10).filter((b) => b.t !== T("09:33")),
    );
    markMissing(tape, 3, "sem_negocio");
    expect(tape.bars.has(3)).toBe(false);
    const cov = coverage(tape, 5);
    expect(cov).toMatchObject({
      expected: 5,
      valid: 4,
      reasons: { sem_negocio: 1, dado_ausente: 0 },
    });
    expect(cov.pct).toBeCloseTo(0.8);
  });
});

describe("janela completa obrigatória", () => {
  it("3 minutos anteriores presentes → ok; primeiro elegível é o 4º minuto", () => {
    const tape = makeTape(SES);
    feed(tape, flat("09:31", "09:34", 10));
    expect(windowBefore(tape, 3, 3)).toMatchObject({ ok: false, why: "inicio_sessao" });
    expect(windowBefore(tape, 4, 3).ok).toBe(true);
  });
  it("T22 (núcleo): faltando 09:37, janela de 09:39 incompleta", () => {
    const tape = makeTape(SES);
    feed(
      tape,
      flat("09:31", "09:39", 25).filter((b) => b.t !== T("09:37")),
    );
    const w = windowBefore(tape, M("09:39"), 3);
    expect(w).toMatchObject({ ok: false, why: "dado_faltante", missing: [M("09:37")] });
  });
  it("paralisação dentro da janela → incompleta mesmo com candles", () => {
    const tape = makeTape(SES, { halts: [[5, 5]] });
    feed(tape, flat("09:31", "09:40", 10));
    expect(windowBefore(tape, 7, 3).why).toBe("paralisacao");
    expect(windowBefore(tape, 9, 3).ok).toBe(true);
  });
});

describe("5 min agregado do 1 min", () => {
  it("bloco alinhado a 09:30, completo com os 5", () => {
    const tape = makeTape(SES);
    feed(tape, fiveBars("09:35", { o: 10, h: 10.5, l: 9.8, c: 10.2 }));
    expect(fiveOf(tape, 1)).toMatchObject({ k: 1, t: T("09:35"), o: 10, h: 10.5, l: 9.8, c: 10.2, n: 5, complete: true }); // prettier-ignore
  });
  it("T44: faltando um minuto → incompleto, não cria pivô nem escada", () => {
    const tape = makeTape(SES);
    const st = makeStruct();
    const spec = [
      ["09:35", { o: 50.3, h: 50.5, l: 50.2, c: 50.3 }],
      ["09:40", { o: 50.3, h: 50.4, l: 50.0, c: 50.2 }],
      ["09:45", { o: 50.2, h: 50.6, l: 50.1, c: 50.5 }],
    ];
    let res = null;
    for (const [hm, c] of spec) {
      feed(tape, fiveBars(hm, c, hm === "09:45" ? [1] : []));
      res = onFive(st, tape, fiveOf(tape, M(hm) / 5));
    }
    expect(fiveOf(tape, 3).complete).toBe(false);
    expect(res.low).toBeNull();
    expect(st.lowPiv).toHaveLength(0);
  });
});

describe("pivôs e escada", () => {
  const run = (rows, halts = []) => {
    const tape = makeTape(SES, { halts });
    const st = makeStruct();
    const out = [];
    for (const [hm, c] of rows) {
      feed(tape, fiveBars(hm, c));
      out.push(onFive(st, tape, fiveOf(tape, M(hm) / 5)));
    }
    return { tape, st, out };
  };
  it("T34: empate de mínimas 50,20/50,00/50,00/50,10 → um único pivô, no 2º candle", () => {
    const lows = [50.2, 50.0, 50.0, 50.1];
    const { st } = run(
      lows.map((l, i) => [addMin("10:00", 5 * i), { o: l + 0.2, h: l + 0.3, l, c: l + 0.2 }]),
    );
    expect(st.lowPiv).toHaveLength(1);
    expect(st.lowPiv[0]).toMatchObject({ t: T("10:05"), level: 50.0 });
  });
  it("T31: escada 11:05/11:10/11:15 → nível 40,00", () => {
    const { st, tape } = run([
      ["11:05", { o: 40.1, h: 40.2, l: 40.0, c: 40.15 }],
      ["11:10", { o: 40.15, h: 40.3, l: 40.08, c: 40.25 }],
      ["11:15", { o: 40.25, h: 40.4, l: 40.15, c: 40.35 }],
    ]);
    expect(escadaAt(st, tape, M("11:15") / 5)).toMatchObject({ ok: true, level: 40.0 });
  });
  it("T46/T58: paralisação entre C2 e C3 → sem escada e sem pivô", () => {
    const rows = [
      ["11:05", { o: 40.1, h: 40.2, l: 40.0, c: 40.15 }],
      ["11:10", { o: 40.15, h: 40.3, l: 39.9, c: 40.25 }],
      ["11:15", { o: 40.25, h: 40.4, l: 40.15, c: 40.35 }],
    ];
    const { st, tape } = run(rows, [[M("11:11"), M("11:11")]]);
    expect(escadaAt(st, tape, M("11:15") / 5).ok).toBe(false);
    expect(st.lowPiv).toHaveLength(0);
  });
  it("T33: fundos 10:05 (60,00) e 10:15 (60,30) confirmados; último ascendente = 60,30", () => {
    const { st } = run([
      ["10:00", { o: 60.3, h: 60.4, l: 60.2, c: 60.3 }],
      ["10:05", { o: 60.3, h: 60.5, l: 60.0, c: 60.4 }],
      ["10:10", { o: 60.4, h: 60.8, l: 60.4, c: 60.6 }],
      ["10:15", { o: 60.6, h: 60.6, l: 60.3, c: 60.5 }],
      ["10:20", { o: 60.5, h: 60.95, l: 60.45, c: 60.9 }],
    ]);
    expect(st.lowPiv.map((p) => p.level)).toEqual([60.0, 60.3]);
    expect(lastAscendingLow(st)).toMatchObject({ level: 60.3, confirmedT: T("10:20") });
  });
});

describe("ATR e tick", () => {
  it("T2: 24,00 − max(0,01; 0,025) arredondado para baixo = 23,97", () => {
    expect(floorTick(24 - Math.max(0.01, 0.05 * 0.5))).toBe(23.97);
    expect(floorTick(24 - Math.max(0.01, 0.05 * 1))).toBe(23.95);
    expect(floorTick(24 - Math.max(0.01, 0.05 * 3))).toBe(23.85);
  });
  it("ATR de 1 min indisponível com menos de 2 candles", () => {
    const tape = makeTape(SES);
    feed(tape, [bar("09:31", 10, 10.2, 9.9, 10)]);
    expect(atr1m(tape, 1).atr).toBeNull();
  });
});
