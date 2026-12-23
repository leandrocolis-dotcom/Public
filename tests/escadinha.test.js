import { describe, expect, it } from "vitest";
import { ESC_CFG, ESC_V3, closed1m, escAlerts, escCellData, escPushAlerts, escRead, escSesKey, escSort, escSyms, escTrack } from "../assets/escadinha.js"; // prettier-ignore
import { goodHour, trackV2 } from "../scripts/escadinha-hora-study.mjs";
import { placeNew } from "../assets/data-grid.js";
import { ifrPass, normIfrF } from "../assets/ifr-filter.js";

// pregão de terça 15/12/2026: 9h30 NY = 14:30 UTC
const T0 = Date.UTC(2026, 11, 15, 14, 30) / 1000;
/** Série de 1 min: `n` barras a partir de `t0`, preço por função do índice. */
const ser = (n, px, t0 = T0) => {
  const t = [];
  const c = [];
  for (let i = 0; i < n; i++) {
    t.push(t0 + i * 60);
    c.push(px(i));
  }
  return { t, c };
};
const at = (n) => T0 + n * 60; // instante em que a barra n − 1 fecha
const flat = (i) => 100 + (i % 2) * 0.01;
const stair = (i) => (i < 60 ? flat(i) : 100 + (i - 60) * 0.03 + (i % 3 ? 0.01 : 0)); // de lado, depois degraus
const qUp = ser(330, (i) => 600 + i * 0.05); // QQQ subindo
const qDn = ser(330, (i) => 600 - i * 0.05); // QQQ caindo
const on = (px, n) => escTrack(ser(n, px), qUp, at(n)).rows.at(-1).on;

describe("escadinha v4: 30 min quase contínuos + momentum", () => {
  it("liga só com a meia hora feita, antes da v3 (60 min); avisa com o QQQ a favor e só nos 2 últimos minutos", () => {
    const s = ser(150, stair);
    const tr = escTrack(s, qUp, at(150));
    const b = tr.births.filter((x) => x.mkt && x.ok);
    expect(b.length).toBe(1);
    expect(tr.births.length).toBe(1);
    const k = (b[0].end - T0) / 60;
    // a alta começa no minuto 60: a janela de 30 min precisa ter forma, e a v3 só ligava depois
    expect(k).toBeGreaterThan(75);
    expect(k).toBeLessThan(92);
    const v3 = escTrack(ser(150, stair), qUp, at(150), null, ESC_V3).births[0];
    expect((v3.end - T0) / 60).toBeGreaterThan(k + 10);
    expect(tr.rows.at(-1).on).toBe(true);
    expect(escAlerts("SOXL", s, qUp, at(150))).toEqual([]); // nasceu há muito tempo
    const a = escAlerts("SOXL", s, qUp, b[0].end + 20, 25.1);
    expect(a.length).toBe(1);
    expect(a[0].key).toBe(`esc|SOXL|${escSesKey(b[0].end)}`);
    expect(a[0].key).toMatch(/2026-12-15\|open$/);
    expect(a[0].title).toBe("🪜 SOXL subindo em escadinha");
    expect(a[0].body).toMatch(/nos últimos 30 min, \d de 6 degraus de 5 min/);
    expect(a[0].body).toMatch(/1 aviso por sessão/);
    expect(a[0].body).toMatch(/QQQ/);
    expect(a[0].body).toMatch(/US\$ 25\.10/);
    // mesmo nascimento com o QQQ caindo: sem aviso
    const s2 = ser(150, stair);
    expect(escAlerts("SOXL", s2, qDn, b[0].end + 20)).toEqual([]);
    expect(escTrack(s2, qDn, b[0].end + 20).births.at(-1).mkt).toBe(false);
  });

  it("falsos positivos da v2: de lado, salto único, serrote e alta já devolvida não acendem", () => {
    // Caso 0: a v2 seguia acesa (15 ou 30 min positivos); a regra nova não
    const cases = {
      lado: (i) => 100 + Math.sin(i / 9) * 0.3,
      salto: (i) => (i < 110 ? flat(i) : 101 + (i % 2) * 0.01),
      serrote: (i) => 100 + i * 0.008 + Math.sin(i / 4) * 0.4,
      devolveu: (i) => (i < 125 ? stair(i) : stair(124) - (i - 124) * 0.07),
    };
    const v2on = [];
    for (const [name, px] of Object.entries(cases)) {
      const s = ser(140, px);
      const v2 = trackV2(s, new Map(), s.t.map(() => null)); // prettier-ignore
      v2on.push(v2.on.slice(60).some(Boolean));
      expect(on(px, 140), name).toBe(false);
    }
    expect(v2on).toEqual([true, true, true, true]);
  });

  it("perde o momentum = apaga: parar por 15 min basta, mesmo com a meia hora ainda positiva", () => {
    const stop = (i) => (i < 125 ? stair(i) : stair(124) - 0.001 * (i - 124));
    expect(on(stop, 125)).toBe(true);
    expect(on(stop, 130)).toBe(true); // pausa curta não apaga
    expect(on(stop, 141)).toBe(false);
    expect(on(stair, 200)).toBe(true); // enquanto sobe, segue acesa
  });

  it("salto da noite não é escadinha: a janela precisa de 30 min seguidos", () => {
    const a = ser(60, flat, T0);
    const b = ser(40, (i) => 103 + i * 0.03, T0 + 15 * 3600);
    const s = { t: [...a.t, ...b.t], c: [...a.c, ...b.c] };
    const tr = escTrack(s, null, b.t.at(-1) + 60);
    // depois do salto, só volta a ter leitura com 30 min seguidos do dia novo
    expect(tr.rows.slice(60, 90).every((r) => r.h === null && !r.on)).toBe(true);
    expect(tr.rows.at(-1).h).not.toBe(null);
    // ETF pouco negociado no pregão (1 barra a cada 2 min): lê normalmente
    const half = { t: [], c: [] };
    for (let i = 0; i < 180; i += 2) (half.t.push(T0 + i * 60), half.c.push(100 + i * 0.03));
    expect(escTrack(half, null, at(180)).rows.at(-1).on).toBe(true);
    // pré/pós ralo (1 barra a cada 4 min = 15 por hora): sem leitura
    const thin = { t: [], c: [] };
    for (let i = 0; i < 180; i += 4) (thin.t.push(T0 + i * 60), thin.c.push(100 + i * 0.03));
    expect(escTrack(thin, null, at(180)).rows.every((r) => r.h === null)).toBe(true);
  });

  it("barra em formação não conta (t + 60 > agora ou > hora da busca)", () => {
    const s = ser(10, (i) => 100 + i);
    expect(closed1m(s, T0 + 10 * 60).t.length).toBe(10);
    expect(closed1m(s, T0 + 10 * 60 - 1).t.length).toBe(9);
    expect(closed1m(s, T0 + 10 * 60 + 30, T0 + 9 * 60 + 50).t.length).toBe(9);
    expect(closed1m({ t: [T0, T0 + 61], c: [1, 2] }, T0 + 600).t.length).toBe(1); // fora do minuto redondo
  });

  it("1 aviso por sessão; nascimento com o QQQ contra não gasta o aviso; sem QQQ = desconhecido", () => {
    // sobe 100 min, cai 30, sobe de novo: dois nascimentos no mesmo pregão
    const px = (i) => (i < 100 ? 100 + i * 0.03 : i < 130 ? 103 - (i - 100) * 0.05 : 101.5 + (i - 130) * 0.03); // prettier-ignore
    const s = ser(330, px);
    const tr = escTrack(s, qUp, at(330));
    expect(tr.births.length).toBeGreaterThan(1);
    expect(tr.births.filter((b) => b.mkt && b.ok).length).toBe(ESC_CFG.maxSes);
    const first = tr.births[0].end;
    const qMix = ser(330, (i) => (at(i + 1) <= first ? 600 - i * 0.05 : 500 + i * 0.5));
    const tr2 = escTrack(ser(330, px), qMix, at(330));
    expect(tr2.births[0].mkt).toBe(false);
    expect(tr2.births.find((b) => b.mkt && b.ok)?.end).toBeGreaterThan(first);
    const tr3 = escTrack(ser(330, px), null, at(330));
    expect(tr3.births.every((b) => b.mkt === null)).toBe(true);
  });

  it("janela de 330 barras: 2ª escadinha da mesma sessão não repete o aviso; hora de ligar cortada não é inventada", () => {
    // sobe 65 min, cai, fica de lado e sobe de novo às 14h30 de NY
    const px = (i) => (i < 65 ? 100 + i * 0.03 : i < 100 ? 102 - (i - 65) * 0.05 : i < 300 ? 100 + (i % 2) * 0.01 : 100 + (i - 300) * 0.03); // prettier-ignore
    const full = ser(390, px);
    const q = ser(390, (i) => 600 + i * 0.05);
    const sent = new Set();
    let n = 0;
    for (let k = 2; k <= 390; k++) {
      const w = (x) => ({ t: x.t.slice(Math.max(0, k - 330), k), c: x.c.slice(Math.max(0, k - 330), k) }); // prettier-ignore
      const args = { held: ["TSLA"], series1: { TSLA: w(full), QQQ: w(q) }, nowS: at(k) + 5, regular: true, sent }; // prettier-ignore
      for (const a of escPushAlerts(args)) (sent.add(a.key), n++);
    }
    expect(n).toBe(1);
    // sobe o tempo todo: a 1ª leitura possível já nasce acesa
    const e = escRead(
      ser(150, (i) => 100 + i * 0.03),
      q,
      at(150) + 5,
    );
    expect(e).toMatchObject({ on: true, cut: true });
    expect(escCellData(e).tip).toMatch(/acesa pelo menos desde/);
    expect(escCellData(e).tip).not.toMatch(/ligou às|avisa/);
  });

  it("leitura da tabela: célula ligada, apagada com o que falta, desatualizada e sem barras", () => {
    const e = escRead(ser(150, stair), qUp, at(150) + 10);
    expect(e).toMatchObject({ on: true, mkt: true, sent: true, miss: [] });
    const x = escCellData(e);
    expect(x.main).toBe("🪜");
    expect(x.small).toMatch(/^\+0\.8\d%$/);
    expect(x.tip).toMatch(/6 de 6 degraus/);
    const off = escRead(ser(150, flat), qUp, at(150) + 10);
    expect(off.on).toBe(false);
    expect(escCellData(off).main).toMatch(/^\d\/6$/);
    expect(escCellData(off).tip).toMatch(/não subiu pelo menos 0,2% em 30 min/);
    expect(escSort(e)).toBeGreaterThan(escSort(off));
    expect(escSort(off)).toBeGreaterThan(escSort(null));
    const old = escRead(ser(150, stair), qUp, at(150) + 3600);
    expect(old.on).toBe(false);
    expect(escCellData(old)).toBe(null);
    expect(escCellData(escRead(null, qUp, at(150)))).toBe(null);
  });

  it("ativos: carteira + listas, sem B3/índice; desligado = nada", () => {
    const lists = [{ syms: ["soxl", "PETR4.SA", "^VIX"] }, { syms: ["TQQQ", "SOXL"] }];
    expect(escSyms({}, ["NVDA"], lists)).toEqual(["NVDA", "SOXL", "TQQQ"]);
    expect(escSyms({ escAlert: false }, ["NVDA"], lists)).toEqual([]);
  });

  it("push: não repete o já enviado e usa a tag do app", () => {
    const s = ser(150, stair);
    const end = escTrack(s, qUp, at(150)).births.find((x) => x.mkt && x.ok).end;
    const args = { prefs: {}, held: ["SOXL"], series1: { SOXL: s, QQQ: qUp }, quotes: { SOXL: { p: 25 } }, nowS: end + 20, regular: true }; // prettier-ignore
    const a = escPushAlerts(args);
    expect(a.length).toBe(1);
    expect(a[0].tag).toBe("esc-SOXL");
    expect(escPushAlerts({ ...args, sent: new Set([a[0].key]) })).toEqual([]);
    expect(escPushAlerts({ ...args, series1: { SOXL: s } })).toEqual([]); // sem o QQQ: sem aviso
  });

  it("régua independente do estudo: reta sobe = certa; serrote e alta parada = marca errada", () => {
    const g = (px) => {
      const s = ser(150, px);
      return goodHour(s.t, s.c, 149);
    };
    expect(g(stair)).toBe(true);
    expect(g((i) => 100 + i * 0.008 + Math.sin(i / 4) * 0.4)).toBe(false);
    expect(g((i) => (i < 125 ? stair(i) : stair(124) - 0.001 * (i - 124)))).toBe(false);
  });
});

describe("tabela do IFR", () => {
  it("filtro Escadinha", () => {
    const f = normIfrF({ esc: ["on"] });
    expect(ifrPass({ sym: "A", esc: { on: true } }, f)).toBe(true);
    expect(ifrPass({ sym: "B", esc: { on: false } }, f)).toBe(false);
    expect(ifrPass({ sym: "C" }, normIfrF({}))).toBe(true);
  });
  it("coluna nova entra ao lado da vizinha do padrão, não no fim", () => {
    const mov = ["todo", "rank", "tr", "esc", "entry", "px"];
    expect(placeNew(mov, ["px", "tr", "todo", "rank", "entry", "esc"], ["px", "tr", "todo", "rank", "entry"])).toEqual(["px", "tr", "esc", "todo", "rank", "entry"]); // prettier-ignore
    expect(placeNew(mov, mov, [])).toEqual(mov);
  });
});
