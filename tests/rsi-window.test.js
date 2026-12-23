/* global document, window */
// IFR no tempo de cada janela do gráfico (23/12/2026, pedido do usuário) + janela 5min.
// Gabarito tests/fixtures/rsi-timeframes.json: agregação do pandas ancorada às 9h30 + Wilder próprio em Python e a
// biblioteca `ta` (que semeia diferente: só bate depois de ~100 barras, 5 e 15 min).
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { chartFrame, chartRsi, isAllDay, rsiFramesOf } from "../assets/rsi-calc.js";
import { ifrWindows } from "../assets/ifr-windows.js";
import { FIXED_SPAN, INTRA, WINDOWS, localRsi, periodSkip } from "../assets/asset-pop.js";
import { rsi } from "../assets/chart-ta.js";

const F = JSON.parse(readFileSync(new URL("./fixtures/rsi-timeframes.json", import.meta.url)));
const bars = { g: F.g, t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
F.t0.forEach((d, k) => {
  for (let i = 0; i < 192; i++) {
    const m = 240 + i * 5;
    const c = F.c[k * 192 + i];
    bars.t.push(d + m * 60);
    for (const f of ["o", "h", "l", "c"]) bars[f].push(c);
    bars.v.push(100);
    bars.s.push(m < 570 ? "pre" : m < 960 ? "reg" : "post");
  }
});
const last = F.t0.at(-1);
const cutAt = (t) => {
  const n = bars.t.findIndex((x) => x >= t);
  const o = { g: F.g };
  for (const f of ["t", "o", "h", "l", "c", "v", "s"])
    o[f] = bars[f].slice(0, n < 0 ? undefined : n);
  return o;
};
// inícios das velas do gráfico de `min` minutos (regular às 9h30; pré e pós na hora cheia)
const starts = (b, min) => {
  const out = [];
  let key = null;
  b.t.forEach((t, i) => {
    const off = b.s[i] === "reg" ? 570 * 60 : 0;
    const slot = Math.floor((t + F.g - off) / (min * 60));
    const k = `${slot}|${b.s[i]}`;
    if (k !== key) out.push(slot * min * 60 + off - F.g);
    key = k;
  });
  return out;
};

describe("IFR no tempo da janela", () => {
  const close = last + 960 * 60;
  const b = cutAt(close);
  it.each([5, 15, 30, 60, 120])("%i min igual ao gabarito do pandas", (min) => {
    const ref = F.tf[min];
    const r = chartRsi(b, starts(b, min), close, { regular: true, min });
    const at = new Map(starts(b, min).map((t, i) => [t, r[i]]));
    // 2 h: 20 velas em 5 pregões = sem aquecimento (precisa do h60); os outros batem barra a barra
    if (min === 120) return expect(ref.n).toBe(20);
    ref.t.forEach((t, i) => expect(at.get(t)).toBeCloseTo(ref.r[i], 6));
    if (ref.n >= 100) expect(Math.abs(at.get(ref.t.at(-1)) - ref.ta)).toBeLessThan(0.02);
  });

  it("painel = faixa embaixo dele, em 5/15/30/60 min, no pré, no pregão e no pós", () => {
    for (const [hm, ses] of [
      [9 * 60, "pre"],
      [10 * 60 + 35, "reg"],
      [13 * 60 + 5, "reg"],
      [18 * 60 + 40, "post"],
    ]) {
      // prettier-ignore
      const now = last + hm * 60;
      const x = cutAt(now);
      const o = { regular: ses === "reg", ext: ses !== "reg" };
      const rows = Object.fromEntries(ifrWindows(x, null, null, now, o).map((w) => [w.id, w.v]));
      for (const min of [5, 15, 30, 60]) {
        const r = chartRsi(x, starts(x, min), now, { ...o, min });
        const v = r.filter((y) => y != null).at(-1);
        expect(v, `${min} min às ${hm / 60}h`).toBe(rows[`m${min}`]);
      }
    }
  });

  it("vela em formação: sem ponto confirmado, provisório tracejado com o último preço", () => {
    const now = last + (13 * 60 + 5) * 60;
    const x = cutAt(now);
    const r = chartRsi(x, starts(x, 15), now, { min: 15 });
    expect(r.at(-1)).toBeNull();
    expect(r.prov.at(-2)).toBe(r.at(-2));
    expect(r.prov.at(-1)).toBeCloseTo(chartFrame(x, 15, now).live, 9);
  });

  it("2 h e 4 h aquecem com as barras de 60 min dos dias anteriores", () => {
    const h60 = { t: [], o: [], h: [], l: [], c: [], v: [] };
    for (let d = 30; d >= 1; d--)
      for (let k = 0; k < 7; k++) {
        const c = 100 + Math.sin(d + k);
        h60.t.push(F.t0[0] - d * 86400 + (570 + k * 60) * 60);
        for (const f of ["o", "h", "l", "c"]) h60[f].push(c);
        h60.v.push(1);
      }
    expect(chartFrame(b, 120, close).ok).toBe(false);
    for (const min of [120, 240]) {
      const f = chartFrame({ ...b, h60 }, min, close);
      expect(f.ok).toBe(true);
      expect(f.warming).toBe(false);
      expect(f.closed.c.at(-1)).toBe(b.c.at(-1));
    }
  });

  it("futuro (dia todo): 15 e 60 min com a madrugada, alinhados à hora cheia, iguais à conta direta", () => {
    const x = { ...bars, s: bars.s.map(() => "reg") };
    expect(isAllDay(x)).toBe(true);
    expect(isAllDay(bars)).toBe(false);
    const c60 = bars.c.filter((_, i) => i % 12 === 11);
    const t60 = bars.t.filter((_, i) => i % 12 === 0);
    const now = bars.t.at(-1) + 300;
    const r = chartRsi(x, t60, now, { min: 60 });
    expect(r.at(-1)).toBeCloseTo(rsi(c60).at(-1), 9);
    expect(ifrWindows(x, null, null, now).find((w) => w.id === "m60").v).toBe(r.at(-1));
  });

  it("1 min: barras de antes da janela aquecem (1h não começa vazia) e a barra aberta é provisória", () => {
    const t = Array.from({ length: 200 }, (_, i) => 1_800_000_000 + i * 60);
    const c = t.map((_, i) => 100 + Math.sin(i / 5));
    const j = { gmtoffset: F.g, bars: { t, o: c, h: c, l: c, c, v: t.map(() => 1), s: t.map(() => "reg") } }; // prettier-ignore
    const v = { t: [...t.slice(-60), t.at(-1) + 70], close: [...c.slice(-60), 103] };
    const r = localRsi(j, v, 60, { now: t.at(-1) + 75, raw: true });
    expect(r[0]).toBeCloseTo(rsi(c)[140], 9);
    expect(r.slice(0, 60).every(Number.isFinite)).toBe(true);
    expect(r.at(-1)).toBeNull();
    expect(r.prov.at(-1)).toBeCloseTo(rsi([...c, 103]).at(-1), 9);
  });

  it("noite com leituras fora da grade: curva inteira em linha e marcada como estimada (sem marcas)", () => {
    const n = 300;
    const t = Array.from({ length: n }, (_, i) => 1_800_000_000 + (i < 200 ? i * 300 : 200 * 300 + (i - 200) * 67 + 13)); // prettier-ignore
    const c = t.map((_, i) => 100 + Math.sin(i / 6));
    const j = { gmtoffset: F.g, bars: { t, o: c, h: c, l: c, c, v: t.map(() => 1), s: t.map((_, i) => (i < 200 ? "reg" : "night")), e: t.map((_, i) => (i < 200 ? 0 : 1)) } }; // prettier-ignore
    const now = t.at(-1) + 600;
    const r = localRsi(j, { t, close: c }, 300, { now, raw: true });
    expect(r.slice(14).every(Number.isFinite)).toBe(true);
    expect(r.est.filter(Boolean).length).toBe(100);
    // em velas: a vela com barra estimada também vem marcada
    const k = localRsi(j, { t: [1_800_000_000, Math.floor(t[250] / 300) * 300], close: [1, 1] }, 300, { now }); // prettier-ignore
    expect(k.est).toEqual([0, 1]);
  });

  it("aba IFR, faixa e painel usam a mesma conta também no futuro; barra solta não vira dia todo", () => {
    const x = { ...bars, s: bars.s.map(() => "reg") };
    const now = bars.t.at(-1) + 300;
    const fr = rsiFramesOf(x, null, now);
    for (const m of [15, 60]) expect(fr[`m${m}`].value).toBe(chartFrame(x, m, now).value);
    const idx = { g: F.g, t: bars.t.filter((_, i) => bars.s[i] === "reg") };
    idx.t = [...idx.t, last + 1035 * 60];
    idx.s = idx.t.map(() => "reg");
    expect(isAllDay(idx)).toBe(false);
  });

  it("semana e mês de hoje sem marca; semana acabada no sábado vale", () => {
    const w = { tf: "w", labels: ["2026-12-07", "2026-12-14"] };
    expect(periodSkip(w, Date.UTC(2026, 11, 16, 17) / 1000)).toEqual([false, true]);
    expect(periodSkip(w, Date.UTC(2026, 11, 19, 17) / 1000)).toEqual([false, false]);
    expect(periodSkip({ tf: "m", labels: ["2026-11-02", "2026-12-01"] }, Date.UTC(2026, 11, 16, 17) / 1000)).toEqual([false, true]); // prettier-ignore
  });

  it("janela 5min existe entre 1min e 15min, em velas fixas de 5 min", () => {
    expect(WINDOWS.map(([l]) => l).slice(0, 5)).toEqual(["1min", "5min", "15min", "1h", "5h"]);
    expect([INTRA["5min"], FIXED_SPAN["5min"]]).toEqual([5, 300]);
  });
});

const require = createRequire(import.meta.url);
let pw = null;
try {
  pw = require("playwright");
} catch {
  pw = null;
}
const ROOT = fileURLToPath(new URL("..", import.meta.url));

describe.skipIf(!pw)("IFR por janela na tela", () => {
  it("cada janela mostra o IFR do seu tempo, em linha e em velas", { timeout: 90000 }, async () => {
    let br;
    try {
      br = await pw.chromium.launch();
    } catch {
      return;
    }
    for (const [w, h, touch] of [
      [1440, 900, false],
      [390, 844, true],
    ]) {
      // prettier-ignore
      const ctx = await br.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }); // prettier-ignore
      const p = await ctx.newPage();
      const errs = [];
      p.on("pageerror", (e) => errs.push(e.message));
      await p.clock.install({ time: new Date((last + (13 * 60 + 7) * 60) * 1000) });
      const x = cutAt(last + (13 * 60 + 5) * 60);
      const one = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
      x.t.forEach((t, i) => {
        if (t < F.t0.at(-2)) return;
        for (let k = 0; k < 5; k++) {
          one.t.push(t + k * 60);
          for (const f of ["o", "h", "l", "c"]) one[f].push(x.c[i] + k * 0.01);
          one.v.push(10);
          one.s.push(x.s[i]);
        }
      });
      const n = 1300;
      const days = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 11, 10) - (n - 1 - i) * 86400000).toISOString().slice(0, 10)); // prettier-ignore
      const dc = days.map((_, i) => +(100 + i / 20 + Math.sin(i / 9) * 6).toFixed(2));
      const ser = { dates: days, close: dc, open: dc.map((c) => c - 0.2), high: dc.map((c) => c + 1), low: dc.map((c) => c - 1), vol: dc.map(() => 1000) }; // prettier-ignore
      const html = `<meta name="viewport" content="width=device-width,initial-scale=1"><link rel=stylesheet href="/assets/styles.css"><script src="/vendor/chart.umd.min.js"></script><aside class="drawer"><div class="drawer-box"><div id="drawerBody"></div></div></aside>
<script type="module">import { assetPanelHtml, mountAssetPanel } from "/assets/asset-pop.js"; import { state } from "/assets/state.js";
state.prefs.apInd = { rsi: true }; const l = ${JSON.stringify({ close: dc, dates: days })};
drawerBody.innerHTML = assetPanelHtml("SPY", l); mountAssetPanel("SPY", l); window.ok = 1;</script>`;
      await p.route("http://t/**", (r) => {
        const u = new URL(r.request().url());
        const json = (o) => r.fulfill({ contentType: "application/json", body: JSON.stringify(o) });
        if (u.pathname === "/") return r.fulfill({ contentType: "text/html", body: html });
        const at = (last + (13 * 60 + 6) * 60) * 1000;
        if (u.pathname.startsWith("/api/intraday")) {
          if (u.searchParams.get("win") === "rsix")
            return json({ series: { SPY: x }, fetched_at: at });
          if (u.searchParams.get("win"))
            return json({ series: { SPY: { ...one, g: F.g } }, fetched_at: at });
          const { g, ...five } = x;
          return json({ symbol: "SPY", gmtoffset: g, bars: u.searchParams.get("interval") === "1m" || /1m/.test(u.search) ? one : five, fetched_at: at }); // prettier-ignore
        }
        if (u.pathname.startsWith("/api/history")) return json({ series: { SPY: ser } });
        if (u.pathname.startsWith("/api/")) return json({});
        return r.fulfill({ path: ROOT + u.pathname });
      });
      await p.goto("http://t/");
      await p.waitForFunction(() => window.ok);
      const seen = {};
      for (const mode of ["line", "candle"]) {
        await p.evaluate((m) => document.querySelector(`[data-ap-ptype="${m}"]`).click(), mode);
        for (const [win] of WINDOWS) {
          await p.click(`[data-ap-win="${win}"]`);
          await p.clock.runFor(400);
          await p.waitForTimeout(120);
          seen[`${mode} ${win}`] = await p.evaluate(() => {
            const ch = globalThis.Chart.getChart(document.getElementById("apRsi"));
            const r = ch.data.datasets[0].data;
            const wins = {};
            document.querySelectorAll("#apIfrWins .ifr-win").forEach((e) => (wins[e.querySelector(".ifr-win-l").textContent] = parseInt(e.querySelector(".ifr-win-v").textContent, 10))); // prettier-ignore
            return {
              v: r.filter((y) => y != null).at(-1),
              n: r.length,
              same:
                r.length ===
                globalThis.Chart.getChart(document.getElementById("apChart")).data.labels.length,
              read: document.getElementById("apRsiRead").textContent,
              note: document.getElementById("apNote").textContent,
              wins,
              over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            };
          });
        }
      }
      const cut = await p.evaluate(() => [...document.querySelectorAll(".ap-wins button *")].filter((e) => e.scrollWidth > e.clientWidth + 1 && window.getComputedStyle(e).display !== "inline").length); // prettier-ignore
      expect(errs, `erros em ${w}`).toEqual([]);
      expect(cut).toBe(0);
      const NAME = { "5 min": "5m", "15 min": "15m", "30 min": "30m", "60 min": "60m" };
      const tf = {};
      for (const [k, s] of Object.entries(seen)) {
        tf[k] = /IFR 14 \(([^)]+)\)/.exec(s.read)?.[1];
        expect(s.same, k).toBe(true);
        expect(s.over, k).toBeLessThanOrEqual(0);
        if (NAME[tf[k]]) expect(Math.round(s.v), `${w} ${k} (${tf[k]})`).toBe(s.wins[NAME[tf[k]]]);
        const vel = /Velas de (\d+) min/.exec(s.note)?.[1];
        if (vel && +vel < 120) expect(tf[k], k).toBe(`${vel} min`);
      }
      expect(tf["line 1min"]).toBe("1 min");
      for (const m of ["line", "candle"]) {
        expect(tf[`${m} 5min`]).toBe("5 min");
        expect(tf[`${m} 15min`]).toBe("15 min");
      }
      expect(tf["line 1D"]).toBe("5 min");
      expect(tf["line 5A"]).toBe("diário");
      expect(["semanal", "mensal"]).toContain(tf["candle 5A"]);
      if (process.env.SHOW) console.log(w, tf);
      await ctx.close();
    }
    await br.close();
  });
});
