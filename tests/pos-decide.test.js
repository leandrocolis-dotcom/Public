import { describe, expect, it } from "vitest";
import {
  POS_KEYS,
  belowDayStop,
  nowPillar,
  posDecide,
  riskPillar,
  steadyPos,
  trendPillar,
} from "../assets/pos-decide.js";

// Linha mínima do IFR (ifrRow): ok, nota e "o que fazer"
const ifr = (o = {}) => ({ read: { ok: true, stale: false, price: 100, bar: 1000 }, rank: { score: 62 }, todo: { label: "Manter", tone: "hold" }, alarm: false, ...o }); // prettier-ignore
const up = {
  band: { key: "up", r5: 50 },
  tr: { key: "up" },
  sig: { m60: 1, m30: 0.5, m5: 0.5, m1: 0 },
};
const base = (o = {}) => ({ ifr: ifr(), px: 100, close: 100, live: { px: 100, falling: false, late: false }, vwap: { w: 99, above: true, distAtr: 0.5 }, rsi5: 55, dayStop: { stop: 97, k: 2 }, lossStop: 85, ...up, ...o }); // prettier-ignore

describe("pilar Tendência", () => {
  it("3 votos de alta = alta 3/3", () => {
    const t = trendPillar(up);
    expect(t.dir).toBe(1);
    expect(t.agree).toBe(3);
  });
  it("2 a favor e 1 contra = indefinida", () => {
    expect(trendPillar({ ...up, tr: { key: "down" } }).dir).toBe(0);
  });
  it("2 a favor e 1 neutro = alta", () => {
    expect(trendPillar({ ...up, tr: { key: "none" } }).dir).toBe(1);
  });
  it("menos de 2 fontes com leitura = sem leitura (fail-closed)", () => {
    expect(trendPillar({ band: null, sig: { m60: 1 }, tr: { key: "wait" } }).dir).toBe(null);
  });
  it("velas 60+30 somando ≤ 0,4 não votam", () => {
    const t = trendPillar({ band: null, sig: { m60: 0.5, m30: -0.5 }, tr: { key: "up" } });
    expect(t.votes[1].v).toBe(0);
    expect(t.dir).toBe(0);
  });
});

describe("pilar Agora", () => {
  it("vela de 5 min compradora e preço firme = a favor", () => {
    expect(nowPillar({ sig: { m5: 0.5 }, live: { falling: false } }).dir).toBe(1);
  });
  it("preço caindo derruba a vela neutra para contra", () => {
    expect(nowPillar({ sig: { m5: 0 }, live: { falling: true, d: -0.01 } }).dir).toBe(-1);
  });
  it("recuo na alta do IFR conta a favor com vela neutra", () => {
    expect(nowPillar({ sig: { m5: 0 }, band: { pull: true, r5: 48 }, live: {} }).dir).toBe(1);
  });
  it("esticado por IFR 5 min ≥ 70, VWAP ≥ 2 ATR ou alta tardia", () => {
    const n = nowPillar({ sig: { m5: 1 }, live: { late: true }, vwap: { w: 90, above: true, distAtr: 2.5 }, rsi5: 75 }); // prettier-ignore
    expect(n.stretch).toHaveLength(3);
  });
});

describe("pilar Risco (precedência)", () => {
  it("R1 limite de perda vence tudo", () => {
    expect(riskPillar({ px: 80, lossStop: 85, dayStop: { stop: 90 }, alarm: true }).code).toBe(
      "R1",
    );
  });
  it("stop do dia lê o fechamento da vela, não o tique", () => {
    expect(belowDayStop({ px: 98, close: 98, dayStop: { stop: 97 } })).toBe(false);
    // QA 2ª rodada: preço de agora no/abaixo do stop também conta (a tela mostrava o stop acima do preço)
    expect(belowDayStop({ px: 96, close: 98, dayStop: { stop: 97 } })).toBe(true);
    expect(belowDayStop({ px: 97, close: 98, dayStop: { stop: 97 } })).toBe(true);
    expect(belowDayStop({ px: 98, close: 96.5, dayStop: { stop: 97 } })).toBe(true);
  });
  it("abaixo do stop do dia só trava compra, sem alerta de risco", () => {
    const d = posDecide(base({ close: 96.5, dayStop: { stop: 97, k: 2 } }));
    expect(d.risk).toBe(null);
    expect(d.key).toBe("hold");
    expect(d.blocked).toMatch(/stop do dia/);
    expect(d.urgent).toBe(false);
  });
  it("QA falha 1: queda forte vale mesmo abaixo do stop do dia", () => {
    const d = posDecide({ ifr: { read: { ok: true, stale: false, price: 438.98, bar: 1 }, rank: { score: 36 }, todo: { label: "Proteger: queda forte", tone: "sell" }, alarm: true }, band: { key: "trans", r5: 45 }, tr: { key: "none" }, sig: { m60: 0, m30: 0.5, m5: 0 }, live: { px: 438.9, falling: false }, px: 438.9, close: 438.98, lossStop: 380, dayStop: { stop: 442.3, k: 2 } }); // prettier-ignore
    expect(d.key).toBe("trim");
    expect(d.risk.code).toBe("R3");
  });
  it("QA falha 2: plano nunca sugere stop acima do preço", () => {
    const d = posDecide(base({ px: 637.49, close: 637.5, dayStop: { stop: 648.74, k: 2 }, lossStop: 500, sig: { ...up.sig, m5: 0 } })); // prettier-ignore
    expect(d.key).toBe("hold");
    expect(d.plan).not.toMatch(/Proteção: stop do dia/);
    expect(d.plan).toMatch(/abaixo do stop do dia/);
  });
  it("R4 só trava compra", () => {
    const r = riskPillar({ px: 100, pnlStop: true });
    expect(r.code).toBe("R4");
    expect(r.key).toBe(null);
  });
});

describe("matriz Tendência × Agora", () => {
  it("alta + a favor + nota ≥ 55 = Comprar mais", () => {
    expect(posDecide(base()).key).toBe("add");
  });
  it("alta + a favor com nota < 55 = Manter com o motivo", () => {
    const d = posDecide(base({ ifr: ifr({ rank: { score: 40 } }) }));
    expect(d.key).toBe("hold");
    expect(d.blocked).toMatch(/nota/);
  });
  it("IFR mandando proteger bloqueia a compra", () => {
    const d = posDecide(
      base({ ifr: ifr({ todo: { label: "Proteger: repique na baixa", tone: "sell" } }) }),
    );
    expect(d.key).toBe("hold");
  });
  it("esticado não compra", () => {
    expect(posDecide(base({ rsi5: 74 })).key).toBe("hold");
  });
  it("alta + contra = Manter (recuo dentro da alta)", () => {
    const d = posDecide(base({ sig: { ...up.sig, m5: -1 } }));
    expect(d.key).toBe("hold");
    expect(d.plan).toMatch(/Recuo/);
  });
  it("sem tendência + contra = Manter, não aumentar", () => {
    const d = posDecide(base({ tr: { key: "down" }, sig: { ...up.sig, m5: -1 } }));
    expect(d.key).toBe("hold");
    expect(d.plan).toMatch(/não aumente/);
  });
  it("QA falha 4: IFR em Aguardar/Não comprar trava Comprar mais", () => {
    for (const label of ["Não comprar agora", "Aguardar o recuo", "Aguardar"]) {
      const d = posDecide(
        base({ ifr: ifr({ todo: { label, tone: "wait" }, rank: { score: 60 } }) }),
      );
      expect(d.key).toBe("hold");
      expect(d.blocked).toMatch(/IFR não confirma/);
    }
  });
  it("IFR pedindo proteção sem tendência de alta = Reduzir (não Manter)", () => {
    const d = posDecide(base({ tr: { key: "down" }, ifr: ifr({ todo: { label: "Proteger: repique na baixa", tone: "sell" } }) })); // prettier-ignore
    expect(d.key).toBe("trim");
  });
  it("baixa com 2 de 3 fontes + contra = Reduzir (Vender exige as 3)", () => {
    const dn = {
      band: { key: "trans", r5: 40 },
      tr: { key: "down" },
      sig: { m60: -1, m30: -1, m5: -1 },
    };
    expect(posDecide(base(dn)).key).toBe("trim");
  });
  it("baixa + a favor = Reduzir (use o repique)", () => {
    const dn = {
      band: { key: "down", r5: 60 },
      tr: { key: "down" },
      sig: { m60: -1, m30: -1, m5: 0.5 },
    };
    expect(posDecide(base(dn)).key).toBe("trim");
  });
  it("baixa + contra = Vender", () => {
    const dn = {
      band: { key: "down", r5: 40 },
      tr: { key: "down" },
      sig: { m60: -1, m30: -1, m5: -1 },
    };
    expect(posDecide(base(dn)).key).toBe("sell");
  });
  it("risco R1 vira Vender mesmo com tudo a favor", () => {
    const d = posDecide(base({ px: 80, lossStop: 85 }));
    expect(d.key).toBe("sell");
    expect(d.urgent).toBe(true);
  });
  it("queda forte (R3) leva Manter a Reduzir", () => {
    expect(posDecide(base({ ifr: ifr({ alarm: true }), rsi5: 75 })).key).toBe("trim");
  });
  it("limite do dia (R4) transforma Comprar mais em Manter", () => {
    const d = posDecide(base({ pnlStop: true }));
    expect(d.key).toBe("hold");
    expect(d.blocked).toMatch(/limite/);
  });
  it("dados atrasados = Sem leitura", () => {
    expect(posDecide(base({ ifr: ifr({ read: { ok: true, stale: true } }) })).key).toBe("none");
  });
  it("todas as decisões têm rótulo e tom", () => {
    for (const k of Object.keys(POS_KEYS)) expect(POS_KEYS[k].label).toBeTruthy();
  });
});

describe("histerese", () => {
  const hold = posDecide(base({ sig: { ...up.sig, m5: -1 } }));
  const add = posDecide(base());
  const T = 1_700_000_000_000;
  it("troca só na 2ª vela de 5 min fechada diferente", () => {
    let r = steadyPos(null, hold, 1000, T);
    expect(r.show.key).toBe("hold");
    r = steadyPos(r.mem, add, 1300, T + 300_000);
    expect(r.show.key).toBe("hold");
    expect(r.pending).toBe("Comprar mais");
    r = steadyPos(r.mem, add, 1300, T + 330_000); // mesma vela de novo não conta
    expect(r.show.key).toBe("hold");
    r = steadyPos(r.mem, add, 1600, T + 600_000);
    expect(r.show.key).toBe("add");
  });
  it("risco urgente troca na hora", () => {
    const r0 = steadyPos(null, add, 1000, T);
    const sell = posDecide(base({ px: 80, lossStop: 85 }));
    expect(steadyPos(r0.mem, sell, 1000, T + 1000).show.key).toBe("sell");
  });
  it("QA 2ª rodada: troca confirmada não reabre a janela de 90 s (add↔hold não pisca)", () => {
    let r = steadyPos(null, hold, 1000, T);
    r = steadyPos(r.mem, add, 1300, T + 300_000);
    r = steadyPos(r.mem, add, 1600, T + 600_000);
    expect(r.show.key).toBe("add");
    r = steadyPos(r.mem, hold, 1600, T + 630_000);
    expect(r.show.key).toBe("add");
    expect(r.pending).toBe("Manter");
  });
  it("QA falha 5: dados chegando ao abrir a tela (mesma vela, < 90 s) trocam na hora", () => {
    const r0 = steadyPos(null, hold, 1000, T);
    expect(steadyPos(r0.mem, add, 1000, T + 30_000).show.key).toBe("add");
  });
  it("QA falha 5: sem vela nova (madrugada) a nova vale após 15 min", () => {
    const r0 = steadyPos(null, hold, 1000, T);
    let r = steadyPos(r0.mem, add, 1000, T + 120_000);
    expect(r.show.key).toBe("hold");
    r = steadyPos(r.mem, add, 1000, T + 10 * 60_000);
    expect(r.show.key).toBe("hold");
    r = steadyPos(r.mem, add, 1000, T + 18 * 60_000);
    expect(r.show.key).toBe("add");
  });
});
