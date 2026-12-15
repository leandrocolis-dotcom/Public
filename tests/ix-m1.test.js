// Motor Intraday V1 — M1 (alerta de abertura): testes de aceitação T1–T24 e T54 da seção 10 da spec.
// Base comum, salvo indicação: prev_close 29,00; open_ref oficial 29,00 (sem GAP_BAIXA); choque qualificado.
import { describe, expect, it } from "vitest";
import { IX_CFG, FLAG } from "../assets/ix-params.js";
import { createCycle } from "../assets/ix-cycle.js";
import { nyHM } from "../assets/ix-clock.js";
import { createM1 } from "../assets/ix-m1.js";
import { M, SES, T, bar, flat } from "./ix-helpers.js";

const OREF = { px: 29, origem: "oficial", disponivelT: T("09:30") };

/**
 * Roda o ciclo + M1 na ordem do motor (invalidate → evaluate). atr = { "HH:MM": valor } injeta o ATR 1 min daquele
 * fechamento; refs = { "HH:MM": { openRef, prevClose } } troca as referências a partir daquele fechamento.
 */
function run(
  bars,
  { openRef = OREF, prevClose = 29, cfg = IX_CFG, atr = {}, refs = {}, extra = {} } = {},
) {
  const cyc = createCycle(SES, { cfg });
  const m1 = createM1({ cfg });
  const evs = [];
  const refused = [];
  let ctx = null;
  let cur = { openRef, prevClose };
  for (const b of bars) {
    cur = refs[nyHM(b.t)] ?? cur;
    const r = cyc.next(b, cur);
    if (!r.ok) {
      refused.push(r);
      continue;
    }
    ctx = r.ctx;
    const hm = nyHM(ctx.t);
    if (hm in atr) ctx.atr1 = { atr: atr[hm], gap: false };
    Object.assign(ctx, extra);
    evs.push(...m1.invalidate(ctx), ...m1.evaluate(ctx));
  }
  return { evs, m1, ctx, refused, cyc };
}

const at = (evs, hm) => evs.filter((e) => e.t === T(hm));
const kinds = (evs, kind) => evs.filter((e) => e.kind === kind);
const alerts = (evs, hm) => kinds(hm ? at(evs, hm) : evs, "ALERTA");
const vars = (evs) => evs.map((e) => e.var);

// T1: máximas 09:34–09:38 = 28,00 / 26,80 / 25,10 / 24,95 / 25,05; mínima 24,00 às 09:38.
const BASE_T1 = [
  bar("09:31", 29.0, 29.0, 28.4, 28.5), // choque (29 − 28,40)/29 = 2,07%
  bar("09:32", 28.5, 28.6, 28.1, 28.2),
  bar("09:33", 28.2, 28.3, 27.9, 28.0),
  bar("09:34", 28.0, 28.0, 26.9, 27.0),
  bar("09:35", 26.8, 26.8, 25.2, 25.3),
  bar("09:36", 25.1, 25.1, 24.6, 24.7),
  bar("09:37", 24.7, 24.95, 24.5, 24.9),
  bar("09:38", 24.9, 25.05, 24.0, 24.4),
];
const T1_SIG = bar("09:39", 24.4, 25.3, 24.3, 25.2);
const T1 = [...BASE_T1, T1_SIG];

describe("M1 — variantes A/B/D", () => {
  it("T1 V: A às 09:39 (25,20 > 25,10; recuperação 24%), min_congelada 24,00; sem B nem D", () => {
    const { evs } = run(T1);
    const q = kinds(evs, "QUALIFICADO");
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ tipo: "QUEDA_POS_ABERTURA", min: 1 });
    expect(q[0].flags).toContain(FLAG.EARLY_SHOCK);
    const a = alerts(evs);
    expect(vars(a)).toEqual(["A"]);
    expect(a[0]).toMatchObject({
      t: T("09:39"),
      min: M("09:39"),
      tipo: "QUEDA_POS_ABERTURA",
      tf: "1m",
      min_congelada: 24,
      min_corrente: 24,
      min_anterior: 24,
      preco_sinal: 25.2,
      alvo: 29,
      maior_maxima_janela: 25.1,
      estado: "ativo",
      tentativa: 1,
      push: true,
      open_ref: { px: 29, origem: "oficial", disponivelT: T("09:30") },
      prev_close: 29,
      tick: 0.01,
    });
    expect(a[0].recuperacao).toBeCloseTo(0.24, 10);
    // nunca preço futuro no evento original
    expect(a[0]).not.toHaveProperty("entrada");
  });

  it("T3 D: nova mínima 24,00 às 09:38 com close 25,20 → só D; recuperação 24% com a nova mínima", () => {
    const bars = [
      bar("09:31", 29.0, 29.0, 28.4, 28.5),
      bar("09:32", 28.5, 28.6, 27.0, 27.1),
      bar("09:33", 27.1, 27.2, 25.5, 25.6),
      bar("09:34", 25.6, 25.7, 24.3, 24.5),
      bar("09:35", 24.5, 25.1, 24.4, 25.0),
      bar("09:36", 24.9, 24.95, 24.5, 24.6),
      bar("09:37", 24.6, 25.05, 24.45, 24.9),
      bar("09:38", 24.9, 25.3, 24.0, 25.2),
    ];
    const { evs } = run(bars);
    const a = alerts(evs);
    expect(vars(a)).toEqual(["D"]);
    expect(a[0]).toMatchObject({ t: T("09:38"), min_anterior: 24.3, min_corrente: 24, min_congelada: 24 }); // prettier-ignore
    expect(a[0].recuperacao).toBeCloseTo(0.24, 10);
  });

  it("T4: depois do D de T3, low exatamente 24,00 → não invalida e reinicia a estabilização de B", () => {
    const bars = [
      bar("09:31", 29.0, 29.0, 28.4, 28.5),
      bar("09:32", 28.5, 28.6, 27.0, 27.1),
      bar("09:33", 27.1, 27.2, 25.5, 25.6),
      bar("09:34", 25.6, 25.7, 24.3, 24.5),
      bar("09:35", 24.5, 25.1, 24.4, 25.0),
      bar("09:36", 24.9, 24.95, 24.5, 24.6),
      bar("09:37", 24.6, 25.05, 24.45, 24.9),
      bar("09:38", 24.9, 25.3, 24.0, 25.2),
      bar("09:39", 25.2, 25.25, 24.0, 25.0),
    ];
    const { evs, m1 } = run(bars);
    expect(kinds(evs, "INVALIDADO")).toHaveLength(0);
    const s = m1.snapshot();
    expect(s.alertas[0]).toMatchObject({ var: "D", estado: "ativo" });
    expect(s.sessao.estabilizacao).toBe(0);
  });

  it("T54: A com min_corrente 24,00 → min_congelada 24,00; low posterior 24,00 não invalida", () => {
    const { evs, m1 } = run([...T1, bar("09:40", 25.2, 25.25, 24.0, 25.1)]);
    expect(alerts(evs)[0].min_congelada).toBe(24);
    expect(kinds(evs, "INVALIDADO")).toHaveLength(0);
    expect(m1.snapshot().alertas[0].estado).toBe("ativo");
  });

  it("T5: low < min_congelada que fecha qualificando D → invalidação registrada antes do novo D", () => {
    const { evs } = run([...T1, bar("09:40", 25.1, 25.45, 23.8, 25.4)]);
    const k = at(evs, "09:40").map((e) => `${e.kind}:${e.var}`);
    expect(k.indexOf("INVALIDADO:A")).toBeGreaterThanOrEqual(0);
    expect(k.indexOf("ALERTA:D")).toBeGreaterThan(k.indexOf("INVALIDADO:A"));
    expect(alerts(evs, "09:40")[0]).toMatchObject({ min_congelada: 23.8, min_anterior: 24 });
  });

  it("T6: 3º sinal da mesma variante/tipo/timeframe → suprimido e registrado", () => {
    const bars = [
      ...T1, // A nº 1 às 09:39 (min_congelada 24,00)
      bar("09:40", 24.4, 24.45, 23.5, 23.6), // invalida A1
      bar("09:41", 23.6, 24.0, 23.55, 23.9),
      bar("09:42", 23.9, 24.1, 23.7, 24.0),
      bar("09:43", 24.0, 24.7, 23.9, 24.65), // A nº 2 (24,65 > 24,45; rec 20,9%)
      bar("09:44", 23.9, 23.95, 23.4, 23.45), // invalida A2
      bar("09:45", 23.45, 23.6, 23.42, 23.55),
      bar("09:46", 23.55, 23.7, 23.45, 23.6),
      bar("09:47", 23.6, 24.6, 23.5, 24.55), // 3º sinal de A
    ];
    const { evs, m1 } = run(bars);
    const aA = alerts(evs).filter((e) => e.var === "A");
    expect(aA.map((e) => [nyHM(e.t), e.tentativa])).toEqual([
      ["09:39", 1],
      ["09:43", 2],
    ]);
    const sup = kinds(evs, "SUPRIMIDO").filter((e) => e.var === "A");
    expect(sup).toHaveLength(1);
    expect(sup[0]).toMatchObject({ t: T("09:47"), estado: "suprimido", tentativa: 3, push: false });
    const s = m1.snapshot();
    expect(s.alertas.filter((x) => x.var === "A").map((x) => x.estado)).toEqual([
      "invalidado",
      "invalidado",
      "suprimido",
    ]);
    expect(s.simulacoes.filter((x) => x.var === "A")).toHaveLength(2); // suprimido não simula
  });

  it("T13: choque no 2º candle e rompimento no 3º → choque registrado, sem A/B/D; 4º candle elegível", () => {
    const bars = [
      bar("09:31", 29.0, 29.0, 28.8, 28.85),
      bar("09:32", 28.85, 28.9, 28.0, 28.1), // choque 3,4%
      bar("09:33", 28.1, 29.15, 28.2, 29.1), // romperia
      bar("09:34", 29.1, 29.25, 28.5, 29.2), // 29,20 > 29,15
    ];
    const { evs } = run(bars);
    const q = kinds(evs, "QUALIFICADO")[0];
    expect(q).toMatchObject({ t: T("09:32"), min: 2 });
    expect(q.flags).toContain(FLAG.EARLY_SHOCK);
    expect(at(evs, "09:33").filter((e) => e.kind !== "OPENING_RANGE")).toHaveLength(0);
    expect(kinds(evs, FLAG.WIN)).toHaveLength(0);
    expect(vars(alerts(evs, "09:34"))).toContain("A");
  });

  it("T14: condição no fechamento do minuto 60 → aceita; só no 61 → rejeitada, episódio expirado", () => {
    const pre = [...BASE_T1, ...flat("09:39", "10:29", 24.8)]; // rec 16%: nada dispara
    const ok = run([...pre, bar("10:30", 24.8, 25.25, 24.9, 25.2)]);
    expect(M("10:30")).toBe(60);
    expect(vars(alerts(ok.evs))).toContain("A");
    expect(alerts(ok.evs).every((e) => e.min === 60)).toBe(true);

    const late = run([...pre, ...flat("10:30", "10:30", 24.8), bar("10:31", 24.8, 25.25, 24.9, 25.2)]); // prettier-ignore
    expect(alerts(late.evs)).toHaveLength(0);
    const ep = kinds(late.evs, "EPISODIO").filter((e) => e.tipo === "QUEDA_POS_ABERTURA");
    expect(ep).toHaveLength(1);
    expect(ep[0]).toMatchObject({ t: T("10:31"), estado: "expirado", sem_alerta: true });
  });

  it("T20: satisfaz QUEDA_POS_ABERTURA e não GAP_BAIXA → um registro, alvo = open_ref", () => {
    const { evs } = run(T1, { prevClose: 30 }); // gap 29 vs 30 = 3,3%: GAP_BAIXA também qualificado
    expect(
      kinds(evs, "QUALIFICADO")
        .map((e) => e.tipo)
        .sort(),
    ).toEqual(["GAP_BAIXA", "QUEDA_POS_ABERTURA"]);
    const a = alerts(evs);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ tipo: "QUEDA_POS_ABERTURA", alvo: 29, var: "A" });
  });

  it("T22: faltando 09:37 em T1 → sem A às 09:39; evento janela_incompleta com a regra", () => {
    const { evs } = run(T1.filter((b) => b.t !== T("09:37")));
    expect(alerts(evs)).toHaveLength(0);
    const w = kinds(at(evs, "09:39"), FLAG.WIN);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ motivo: "dado_faltante", faltantes: [M("09:37")] });
    expect(w[0].regras).toEqual(["A", "B", "D", "gradual"]);
    expect(w[0].flags).toContain(FLAG.WIN);
  });

  it("T23: candle provisório que satisfaria A → nenhum alerta até fechar", () => {
    const { evs, refused } = run([...BASE_T1, { ...T1_SIG, prov: true }]);
    expect(refused[0].why).toBe("provisorio");
    expect(alerts(evs)).toHaveLength(0);
    expect(vars(alerts(run(T1).evs))).toEqual(["A"]);
  });

  it("T24: score e qualidade baixos com A satisfeita → alerta emitido normalmente", () => {
    const { evs } = run(T1, { extra: { score: 5, qualidade: "baixa" } });
    expect(vars(alerts(evs))).toEqual(["A"]);
  });
});

describe("M1 — recuperação gradual", () => {
  it("T10: 3 candles após a mínima sem tocá-la, rec ≥ 20%, sem rompimento → gradual, não A", () => {
    const bars = [
      ...BASE_T1,
      bar("09:39", 24.4, 24.9, 24.3, 24.8),
      bar("09:40", 24.8, 25.0, 24.5, 24.95),
      bar("09:41", 24.95, 25.04, 24.7, 25.02), // 25,02 ≤ 25,05; rec 20,4%
    ];
    const { evs } = run(bars);
    const a = alerts(evs);
    expect(vars(a)).toEqual(["gradual"]);
    expect(a[0]).toMatchObject({ t: T("09:41"), min_congelada: 24 });
  });

  it("T11: rompimento no candle que completaria a gradual → A/B, sem gradual", () => {
    const bars = [
      ...BASE_T1,
      bar("09:39", 24.4, 24.9, 24.3, 24.8),
      bar("09:40", 24.8, 25.0, 24.5, 24.95),
      bar("09:41", 24.95, 25.15, 24.7, 25.1), // 25,10 > 25,05
    ];
    const { evs } = run(bars);
    expect(vars(alerts(evs)).sort()).toEqual(["A", "B"]);
  });

  it("T12: nova mínima durante a contagem gradual → contagem reiniciada", () => {
    const bars = [
      ...BASE_T1,
      bar("09:39", 24.4, 24.9, 24.3, 24.8),
      bar("09:40", 24.8, 24.85, 23.9, 24.5), // nova mínima
      bar("09:41", 24.5, 25.04, 24.4, 25.02), // rec 22%, mas só 1 candle após a mínima
      bar("09:42", 25.0, 25.04, 24.8, 25.0),
      bar("09:43", 25.0, 25.03, 24.85, 25.0), // 3º candle após 23,90
    ];
    const { evs } = run(bars);
    expect(alerts(evs, "09:41")).toHaveLength(0);
    expect(vars(alerts(evs))).toEqual(["gradual"]);
    expect(alerts(evs)[0]).toMatchObject({ t: T("09:43"), min_congelada: 23.9 });
  });
});

describe("M1 — stop, invalidação e simulação", () => {
  const sim = (evs, ev) => kinds(evs, "SIM").filter((e) => e.evento === ev);

  it("T2 repique falso: ATR 0,50 → stop 23,97; invalidado às 09:40 e stop no mesmo candle", () => {
    const { evs, m1 } = run([...T1, bar("09:40", 25.1, 25.15, 23.9, 24.0)], { atr: { "09:39": 0.5 } }); // prettier-ignore
    const a = alerts(evs)[0];
    expect(a).toMatchObject({ atr1m: 0.5, atr_usado: "atr1m", folga: 0.025, stop: 23.97 });
    expect(a.r_inicial).toBeCloseTo(25.2 - 23.97, 10);
    expect(a.r_inicial_atr).toBeCloseTo((25.2 - 23.97) / 0.5, 10);
    expect(a.rr_indicativo).toBeCloseTo((29 - 25.2) / (25.2 - 23.97), 10);
    const inv = kinds(evs, "INVALIDADO");
    expect(inv).toHaveLength(1);
    expect(inv[0]).toMatchObject({ t: T("09:40"), alerta: a.id, low: 23.9 });
    expect(sim(evs, "entrada")[0]).toMatchObject({ t: T("09:40"), alerta: a.id, entrada: 25.1 });
    const out = sim(evs, "saida")[0];
    expect(out).toMatchObject({ resultado: "stop", saida: 23.97, alerta: a.id });
    expect(out.r_realizado).toBeLessThanOrEqual(-1 + 1e-9);
    const s = m1.snapshot();
    expect(s.sessao.min_corrente).toBe(23.9);
    expect(s.alertas.filter((x) => x.var === "A")).toHaveLength(1);
    expect(s.simulacoes[0].resultado).toBe("stop");
    // o alerta original não foi reescrito
    expect(a).not.toHaveProperty("entrada");
    expect(a.estado).toBe("ativo");
  });

  it("T2b: ATR 3,00 → folga 0,15 → stop 23,85: padrão invalidado, stop não atingido, simulação segue", () => {
    const { evs, m1 } = run([...T1, bar("09:40", 25.1, 25.15, 23.9, 24.0)], { atr: { "09:39": 3 } }); // prettier-ignore
    expect(alerts(evs)[0]).toMatchObject({ folga: 0.15, stop: 23.85 });
    expect(kinds(evs, "INVALIDADO")).toHaveLength(1);
    expect(sim(evs, "saida")).toHaveLength(0);
    expect(m1.snapshot().simulacoes[0]).toMatchObject({ resultado: "pendente", fase: "em_curso", entrada: 25.1 }); // prettier-ignore
  });

  it("T18: min_congelada 24,00, ATR 1,00 → stop 23,95; low 23,98 invalida sem atingir o stop", () => {
    const { evs, m1 } = run([...T1, bar("09:40", 25.1, 25.15, 23.98, 24.5)], { atr: { "09:39": 1 } }); // prettier-ignore
    expect(alerts(evs)[0].stop).toBe(23.95);
    expect(kinds(evs, "INVALIDADO")).toHaveLength(1);
    expect(m1.snapshot().simulacoes[0]).toMatchObject({ resultado: "pendente", fase: "em_curso" });
  });

  it("T19: ATR indisponível → folga 1 tick, flag atr_indisponivel, stop arredondado para baixo", () => {
    const { evs } = run(T1, { atr: { "09:39": null } });
    const a = alerts(evs)[0];
    expect(a).toMatchObject({ atr1m: null, atr_usado: null, folga: 0.01, stop: 23.99 });
    expect(a.r_inicial_atr).toBeNull();
    expect(a.flags).toContain(FLAG.NO_ATR);
  });

  it("T7: abertura do candle seguinte < min_congelada → sem_entrada; alerta contado", () => {
    const { evs, m1 } = run([...T1, bar("09:40", 23.95, 24.1, 23.9, 24.0)]);
    expect(sim(evs, "sem_entrada")[0]).toMatchObject({ resultado: "sem_entrada", abertura: 23.95 });
    const s = m1.snapshot();
    expect(s.alertas).toHaveLength(1);
    expect(s.simulacoes[0].resultado).toBe("sem_entrada");
  });

  it("T8: entrada simulada ≥ alvo → sem_entrada_para_alvo; alerta contado", () => {
    const { evs, m1 } = run([...T1, bar("09:40", 29.0, 29.1, 28.9, 29.0)]);
    expect(sim(evs, "sem_entrada_para_alvo")).toHaveLength(1);
    expect(m1.snapshot().alertas).toHaveLength(1);
    expect(m1.snapshot().simulacoes[0].resultado).toBe("sem_entrada_para_alvo");
  });

  it("T9: alvo e stop no mesmo candle (OHLC) → ambiguo, com os dois cenários", () => {
    const { evs } = run([...T1, bar("09:40", 25.1, 29.1, 23.9, 25.0)], { atr: { "09:39": 0.5 } });
    const out = sim(evs, "saida")[0];
    expect(out.resultado).toBe("ambiguo");
    expect(out.cenarios.pessimista).toMatchObject({ resultado: "stop", saida: 23.97 });
    expect(out.cenarios.otimista).toMatchObject({ resultado: "alvo", saida: 29 });
    expect(out.cenarios.pessimista.r_realizado).toBeCloseTo(-1, 10);
    expect(out.cenarios.otimista.r_realizado).toBeCloseTo((29 - 25.1) / (25.1 - 23.97), 10);
  });

  it("entrada no candle seguinte e R/R na entrada simulada no evento SIM (nunca no alerta)", () => {
    const { evs } = run([...T1, bar("09:40", 25.3, 25.5, 25.0, 25.4)], { atr: { "09:39": 0.5 } });
    const e = sim(evs, "entrada")[0];
    expect(e).toMatchObject({ entrada: 25.3, stop: 23.97, alvo: 29 });
    expect(e.rr_entrada).toBeCloseTo((29 - 25.3) / (25.3 - 23.97), 10);
    expect(e.r_entrada).toBeCloseTo(25.3 - 23.97, 10);
  });

  it("horizonte de 30 min → resultado tempo no fechamento do 30º minuto após o alerta", () => {
    const bars = [...T1, ...flat("09:40", "10:15", 25.3)];
    const { evs } = run(bars, { atr: { "09:39": 0.5 } });
    const out = sim(evs, "saida")[0];
    expect(out).toMatchObject({ resultado: "tempo", t: T("10:09"), saida: 25.3 });
  });

  it("fechamento regular com simulação aberta → tempo_truncado no último fechamento", () => {
    const ses = { ...SES, closeMin: M("09:50"), closeT: T("09:50") };
    const cyc = createCycle(ses);
    const m1 = createM1();
    const evs = [];
    let ctx = null;
    for (const b of [...T1, ...flat("09:40", "09:50", 25.3)]) {
      const r = cyc.next(b, { openRef: OREF, prevClose: 29 });
      ctx = r.ctx;
      evs.push(...m1.invalidate(ctx), ...m1.evaluate(ctx));
    }
    const fin = m1.finish(ctx);
    const out = kinds(fin, "SIM").find((e) => e.evento === "saida");
    expect(out).toMatchObject({ resultado: "tempo_truncado", saida: 25.3, t: T("09:50") });
    expect(kinds(fin, "EXPIRADO").map((e) => e.alerta)).toContain(alerts(evs)[0].id);
    expect(m1.snapshot().alertas[0].estado).toBe("expirado");
    expect(m1.finish(ctx)).toEqual([]);
  });

  it("T21: 2ª tentativa com a 1ª simulação aberta → duas simulações, sobreposição registrada", () => {
    const bars = [
      ...T1,
      bar("09:40", 25.1, 25.15, 23.9, 24.0), // invalida A1; stop 23,85 não atingido
      bar("09:41", 24.1, 24.5, 23.95, 24.4),
      bar("09:42", 24.4, 24.8, 24.2, 24.7),
      bar("09:43", 24.7, 25.3, 24.6, 25.2), // A2: 25,20 > 25,15; rec 25,5%
    ];
    const { evs, m1 } = run(bars, { atr: { "09:39": 3 } });
    const aA = alerts(evs).filter((e) => e.var === "A");
    expect(aA.map((e) => e.tentativa)).toEqual([1, 2]);
    const s = m1.snapshot();
    const sims = s.simulacoes.filter((x) => x.var === "A");
    expect(sims).toHaveLength(2);
    expect(sims[0]).toMatchObject({ principal: true, fase: "em_curso" });
    expect(sims[1]).toMatchObject({ principal: false, sobreposicao: [sims[0].id] });
    expect(aA[1].sobreposicao).toEqual([sims[0].id]);
  });
});

describe("M1 — opening range", () => {
  it("sem duração configurada → não calcula e registra caso_nao_especificado uma vez", () => {
    const { evs, m1 } = run(T1);
    const or = kinds(evs, "OPENING_RANGE");
    expect(or).toHaveLength(1);
    expect(or[0].flags).toContain(FLAG.NE);
    expect(m1.snapshot().opening_range).toMatchObject({ estado: "nao_configurado", max: null });
    expect(alerts(evs)[0]).toMatchObject({ or_max: null, or_estado: "nao_configurado" });
  });

  it("T16: alerta antes de fechar o opening range → máxima final ausente do alerta e do snapshot dele", () => {
    const cfg = { ...IX_CFG, m1: { ...IX_CFG.m1, orMin: 15 } };
    const { evs, m1 } = run([...T1, ...flat("09:40", "09:46", 24.6)], { cfg });
    const a = alerts(evs)[0];
    expect(a).toMatchObject({ or_max: null, or_estado: "em_formacao" });
    const s = m1.snapshot();
    expect(s.opening_range).toMatchObject({ estado: "fechado", max: 29 });
    expect(s.alertas[0]).toMatchObject({ or_max: null, or_estado: "em_formacao" });
  });
});

describe("M1 — casos não especificados e variante C", () => {
  it("open_ref muda de proxy para oficial: alerta emitido preservado; evento com caso_nao_especificado", () => {
    const proxy = { px: 28.9, origem: "proxy_primeiro_candle", disponivelT: T("09:31") };
    const { evs, m1 } = run([...T1, bar("09:40", 25.2, 25.25, 24.1, 25.0)], {
      openRef: proxy,
      refs: { "09:40": { openRef: OREF, prevClose: 29 } },
    });
    const a = alerts(evs)[0];
    expect(a).toMatchObject({ t: T("09:39"), alvo: 28.9, open_ref: proxy });
    const ch = kinds(evs, "OPEN_REF_ALTERADA");
    expect(ch).toHaveLength(1);
    expect(ch[0]).toMatchObject({ t: T("09:40"), antes: { openRef: proxy }, depois: { openRef: OREF } }); // prettier-ignore
    expect(ch[0].flags).toContain(FLAG.NE);
    expect(m1.snapshot().alertas[0]).toMatchObject({ open_ref: proxy, alvo: 28.9 });
  });

  it("C: fundo mais alto + rompimento → confirmação em observação, sem push e sem simulação", () => {
    const bars = [
      ...BASE_T1, // mínima 24,00 às 09:38 (máxima 25,05)
      bar("09:39", 24.4, 24.6, 24.3, 24.5),
      bar("09:40", 24.5, 24.55, 24.2, 24.3), // fundo mais alto 24,20
      bar("09:41", 24.3, 24.7, 24.25, 24.65),
      bar("09:42", 24.65, 25.1, 24.5, 25.08), // 25,08 > 25,05
      bar("09:43", 25.08, 25.2, 25.0, 25.15),
    ];
    const { evs, m1 } = run(bars);
    const c = kinds(evs, "OBSERVACAO");
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ var: "C", t: T("09:42"), confirmacao: "em_observacao", push: false, fundo_mais_alto: 24.2, topo: 25.05 }); // prettier-ignore
    expect(c[0].flags).toContain(FLAG.NE);
    expect(m1.snapshot().simulacoes.some((s) => s.var === "C")).toBe(false);
  });

  it("janela com paralisação → janela_incompleta com flag pos_paralisacao", () => {
    const cyc = createCycle(SES, { halts: [[M("09:37"), M("09:37")]] });
    const m1 = createM1();
    const evs = [];
    for (const b of T1.filter((x) => x.t !== T("09:37"))) {
      const r = cyc.next(b, { openRef: OREF, prevClose: 29 });
      evs.push(...m1.invalidate(r.ctx), ...m1.evaluate(r.ctx));
    }
    const w = kinds(at(evs, "09:39"), FLAG.WIN)[0];
    expect(w.motivo).toBe("paralisacao");
    expect(w.flags).toEqual(expect.arrayContaining([FLAG.WIN, FLAG.HALT]));
    expect(alerts(evs)).toHaveLength(0);
  });
});
