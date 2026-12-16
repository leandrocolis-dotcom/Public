import { describe, expect, it } from "vitest";
import { mktRegimeAlerts } from "../assets/mkt-regime-alerts.js";

const now = Date.UTC(2026, 11, 15, 16, 0) / 1000;
const trailOf = (scores) =>
  scores.map((s, i) => ({ t: now - (scores.length - i) * 300, score: s }));
const at = (score, sec) => ({ t: sec, score });

describe("troca de faixa com a trilha (15/12/2026)", () => {
  it("travessia lenta: passou a linha e ficou > 60 min sem folga — antes nunca avisava", () => {
    // 3 h: 10 → 18, depois 21–23 por 80 min, agora 26 (folga 6)
    const sc = [...Array(20).fill(10), 14, 18, ...Array(14).fill(22)];
    const trail = trailOf(sc);
    const past = at(22, now - 3600);
    expect(mktRegimeAlerts(at(26, now), past, { nowSec: now })).toEqual([]); // regra antiga: 60 min atrás já no Risco
    const [a] = mktRegimeAlerts(at(26, now), past, { nowSec: now, trail });
    expect(a.kind).toBe("zone");
    expect(a.title).toMatch(/→/);
  });
  it("2ª troca igual no mesmo dia avisa de novo (episódio pelo horário da travessia)", () => {
    const t1 = trailOf([...Array(30).fill(10), 15, 19, 22, 24, 25, 26]);
    const k1 = mktRegimeAlerts(at(27, now), at(10, now - 3600), { nowSec: now, trail: t1 })[0].key;
    const later = now + 3 * 3600;
    const t2 = trailOf([...Array(30).fill(10), 15, 19, 22, 24, 25, 26]).map((p) => ({
      ...p,
      t: p.t + 3 * 3600,
    }));
    const k2 = mktRegimeAlerts(at(27, later), at(10, later - 3600), { nowSec: later, trail: t2 })[0]
      .key;
    expect(k1).not.toBe(k2);
  });
  it("mesma travessia em minutos seguidos = mesma chave (sem aviso em dobro)", () => {
    const sc = [...Array(30).fill(10), 15, 19, 22, 24, 25, 26];
    const a = mktRegimeAlerts(at(27, now), at(10, now - 3600), {
      nowSec: now,
      trail: trailOf(sc),
    })[0].key;
    const b = mktRegimeAlerts(at(28, now + 60), at(10, now - 3540), {
      nowSec: now + 60,
      trail: trailOf(sc).map((p) => ({ ...p, t: p.t + 60 })),
    })[0].key;
    expect(a).toBe(b);
  });
  it("vai e volta na linha sem folga não avisa troca", () => {
    const sc = [...Array(30).fill(17), 19, 21, 19, 21, 20, 21];
    expect(mktRegimeAlerts(at(22, now), at(17, now - 3600), { nowSec: now, trail: trailOf(sc) }).filter((a) => a.kind === "zone")).toEqual([]); // prettier-ignore
  });
  it("tração de 30 min avisa antes da de 60 min", () => {
    const sc = [...Array(30).fill(5), 6, 8, 10, 11, 12, 13];
    const r = mktRegimeAlerts(at(14, now), at(7, now - 3600), { nowSec: now, trail: trailOf(sc) });
    expect(r[0]?.kind).toBe("near"); // 60 min: +7 (<10), 30 min: +9 (≥7), a 6 da fronteira +20
  });
});

describe("ponto velho da trilha não repete o aviso (16/12/2026)", () => {
  it("só o ponto mais antigo fora da faixa: a chave não anda a cada 30 min", () => {
    const keys = [0, 1800, 3600, 5400].map((dt) => {
      const t0 = now + dt;
      const trail = Array.from({ length: 36 }, (_, i) => ({
        t: t0 - (36 - i) * 300,
        score: i === 0 ? -40 : 0,
      }));
      return mktRegimeAlerts(at(0, t0), at(0, t0 - 3600), { nowSec: t0, trail }).map((a) => a.key);
    });
    expect(new Set(keys.flat()).size).toBeLessThanOrEqual(1);
  });
});
