/* global window, document */
// Janela do ativo no Chromium (dados de exemplo): janela 15min = velas de 15 min montadas das barras de 5 min,
// com EMA 20 e EMA 50 nas velas; EMA também nas janelas 1D e diária. Pula sem Playwright/Chromium.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { INDICATORS, indOn, vwapDay } from "../assets/chart-ta.js";
import { windowReturns } from "../assets/asset-pop.js";

const require = createRequire(import.meta.url);
let pw = null;
try {
  pw = require("playwright");
} catch {
  pw = null;
}
const ROOT = fileURLToPath(new URL("..", import.meta.url));

// EMA por outra rota (laço próprio): semente = média simples das n primeiras, alfa = 2/(n+1)
function emaRef(c, n) {
  const a = 2 / (n + 1);
  const out = c.map(() => null);
  let e = c.slice(0, n).reduce((x, y) => x + y, 0) / n;
  out[n - 1] = e;
  for (let i = n; i < c.length; i++) out[i] = e = a * c[i] + (1 - a) * e;
  return out;
}

// 5 pregões de barras de 5 min (pré, pregão e pós) com abertura/máxima/mínima
function bars() {
  const now = Math.floor(Date.now() / 1000);
  const d0 = Math.floor(now / 86400) * 86400 - 6 * 86400;
  const b = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
  let last = 100;
  for (let d = 0; d < 5; d++)
    for (let m = 240; m < 1200; m += 5) {
      const c = +(100 + d + (m - 240) / 200 + Math.sin((m + d * 37) / 25)).toFixed(2);
      b.t.push(d0 + d * 86400 + m * 60 + 5 * 3600);
      b.o.push(last);
      b.h.push(Math.max(last, c) + 0.1);
      b.l.push(Math.min(last, c) - 0.1);
      b.c.push(c);
      b.v.push(1000);
      b.s.push(m < 570 ? "pre" : m < 960 ? "reg" : "post");
      last = c;
    }
  return b;
}

describe("EMA 20/50 e janela de 15 min (puro)", () => {
  it("curvas desligadas por padrão; a preferência salva manda", () => {
    expect(indOn({})).toMatchObject({ ema20: false, ema50: false, vwap: false, ma50: false });
    expect(indOn({ apInd: { ema20: true } })).toMatchObject({ ema20: true, ema50: false });
  });
  it("VWAP do dia: Σ típico × volume ÷ Σ volume, reinicia no dia novo, barra sem volume fica fora", () => {
    const day = (t) => Math.floor(t / 100);
    // dia 0: típicos 10 (v 1) e 13 (v 2) → (10 + 26) / 3 = 12; barra sem volume não muda; dia 1 recomeça
    const t = [1, 2, 3, 101, 102];
    const h = [11, 14, 99, 21, 30];
    const l = [9, 12, 1, 19, 30];
    const c = [10, 13, 50, 20, 30];
    const v = [1, 2, 0, 0, 4];
    expect(vwapDay(t, h, l, c, v, day)).toEqual([10, 12, 12, null, 30]);
    // segunda rota: preço constante = VWAP constante
    expect(vwapDay([1, 2], [5, 5], [5, 5], [5, 5], [3, 7], day)).toEqual([5, 5]);
  });
  it("menu Curvas lista MM20/50/200, EMA20/50, VWAP, Bollinger e IFR; VWAP desligada por padrão", () => {
    expect(INDICATORS.map(([k]) => k)).toEqual(["ma20", "ma50", "ma200", "ema20", "ema50", "vwap", "bb", "rsi"]); // prettier-ignore
    expect(indOn({}).vwap).toBe(false);
  });
  it("15min não tem rentabilidade pelos fechamentos diários (medida no gráfico)", () => {
    expect(windowReturns([1, 2, 3], { p: 3, pc: 2 })["15min"]).toBeNull();
  });
});

describe.skipIf(!pw)("EMA e 15 min na tela", () => {
  it(
    "velas de 15 min com EMA20/EMA50 nas velas; EMA no 1D e no diário",
    { timeout: 60000 },
    async () => {
      let br;
      try {
        br = await pw.chromium.launch();
      } catch {
        return;
      }
      const out = {};
      for (const [w, h, touch] of [
        [1440, 900, false],
        [390, 844, true],
      ]) {
        // prettier-ignore
        const ctx = await br.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }); // prettier-ignore
        const p = await ctx.newPage();
        const errs = [];
        p.on("pageerror", (e) => errs.push(e.message));
        const html = `<meta name="viewport" content="width=device-width,initial-scale=1"><link rel=stylesheet href="/assets/styles.css"><script src="/vendor/chart.umd.min.js"></script><aside class="drawer"><div class="drawer-box"><div id="drawerBody"></div></div></aside>
<script type="module">import { assetPanelHtml, mountAssetPanel } from "/assets/asset-pop.js"; import { state } from "/assets/state.js";
state.prefs.apInd = { ma50: true, ma200: true, ema20: true, ema50: true, vwap: true };
const n = 300, close = Array.from({ length: n }, (_, i) => +(100 + i / 5 + Math.sin(i / 7) * 3).toFixed(2));
const dates = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10));
const l = { close, dates }; window.daily = close;
drawerBody.innerHTML = assetPanelHtml("SPY", l); mountAssetPanel("SPY", l); window.ok = 1;</script>`;
        const B = bars();
        await p.route("http://t/**", (r) => {
          const u = new URL(r.request().url());
          if (u.pathname === "/") return r.fulfill({ contentType: "text/html", body: html });
          if (u.pathname.startsWith("/api/intraday"))
          return r.fulfill({ contentType: "application/json", body: JSON.stringify({ symbol: "SPY", gmtoffset: -18000, bars: B, fetched_at: Date.now() }) }); // prettier-ignore
          if (u.pathname.startsWith("/api/")) return r.fulfill({ contentType: "application/json", body: "{}" }); // prettier-ignore
          return r.fulfill({ path: ROOT + u.pathname });
        });
        await p.goto("http://t/");
        await p.waitForFunction(() => window.ok);
        const read = () =>
          p.evaluate(() => {
            const ch = globalThis.Chart.getChart(document.getElementById("apChart"));
            const ds = (l) => ch.data.datasets.find((d) => d.label === l)?.data ?? null;
            return {
              labels: ch.data.labels.slice(),
              close: ch.data.datasets[0].data.slice(),
              ema20: ds("EMA20"),
              ema50: ds("EMA50"),
              vwap: ds("VWAP"),
              mm50: ds("MM50"),
              legend: document.getElementById("apLegend")?.textContent ?? "",
              note: document.getElementById("apNote")?.textContent ?? "",
              min: ch.scales.x.min,
              max: ch.scales.x.max,
              btn: !!document.querySelector('[data-ap-win="15min"]'),
            };
          });
        // 15min
        await p.click('[data-ap-win="15min"]');
        await p.waitForFunction(() => /de 15 min/.test(document.getElementById("apNote")?.textContent ?? "")); // prettier-ignore
        const r15 = await read();
        // liga/desliga pelo menu Análise técnica
        await p.click('[data-ap-tamenu="curves"]');
        await p.click('[data-ap-ind="ema20"]');
        await p.click('[data-ap-ind="vwap"]');
        await p.waitForFunction(() => !/EMA20/.test(document.getElementById("apLegend")?.textContent ?? "")); // prettier-ignore
        const off = await read();
        await p.click('[data-ap-ind="ema20"]');
        await p.click('[data-ap-ind="vwap"]');
        await p.waitForFunction(() => /EMA20/.test(document.getElementById("apLegend")?.textContent ?? "")); // prettier-ignore
        const on = await read();
        // o menu fica aberto para marcar várias opções; fecha pelo próprio botão
        expect(await p.isVisible('[data-menu="curves"]')).toBe(true);
        await p.click('[data-ap-tamenu="curves"]');
        // 1D (linha ou velas automáticas) e 3M (diário)
        await p.click('[data-ap-win="1D"]');
        await p.waitForFunction(() => /Horário da bolsa/.test(document.getElementById("apNote")?.textContent ?? "") && !/Velas de 15 min \(/.test(document.getElementById("apNote").textContent)); // prettier-ignore
        const r1d = await read();
        await p.click('[data-ap-win="1h"]');
        await p.waitForFunction(() => /últimas 1 h|Velas de 1 min/.test(document.getElementById("apNote")?.textContent ?? "")); // prettier-ignore
        const r1h = await read();
        await p.click('[data-ap-win="3M"]');
        await p.waitForFunction(() => /pregões|velas diárias/.test(document.getElementById("apNote")?.textContent ?? "")); // prettier-ignore
        const r3m = await read();
        const daily = await p.evaluate(() => window.daily);
        out[w] = { r15, r1d, r1h, r3m, daily, errs, off, on, B };
        await ctx.close();
      }
      await br.close();
      for (const [w, { r15, r1d, r1h, r3m, daily, errs, off, on, B }] of Object.entries(out)) {
        expect(errs, `erros de página em ${w}`).toEqual([]);
        expect(r15.btn).toBe(true);
        // velas de 15 min: rótulos de 15 em 15 min dentro do mesmo dia
        const mins = r15.labels.map((x) => { const [hh, mm] = x.split(" ")[1].split(":").map(Number); return hh * 60 + mm; }); // prettier-ignore
        const gaps = mins
          .slice(1)
          .map((m, i) => m - mins[i])
          .filter((g) => g > 0);
        expect(Math.min(...gaps)).toBe(15);
        expect(gaps.filter((g) => g === 15).length).toBeGreaterThan(gaps.length * 0.9);
        // 5 pregões × (4h–20h) = 5 × 64 velas
        expect(r15.labels.length).toBe(320);
        // EMA nas velas mostradas, igual à conta independente
        const e20 = emaRef(r15.close, 20);
        const e50 = emaRef(r15.close, 50);
        expect(r15.ema20.at(-1)).toBeCloseTo(e20.at(-1), 9);
        expect(r15.ema50.at(-1)).toBeCloseTo(e50.at(-1), 9);
        expect(r15.ema50[48]).toBeNull();
        expect(r15.legend).toMatch(/EMA20 \(15 min\).*EMA50 \(15 min\)/);
        // abre nas últimas velas que cabem (8 px por vela), não nos 5 dias inteiros
        expect(r15.max).toBe(319);
        expect(r15.min).toBeGreaterThan(0);
        // VWAP do último dia, conta independente nas barras de 5 min, lida na última vela
        const lastDay = Math.floor((B.t.at(-1) - 18000) / 86400);
        let pv = 0;
        let vv = 0;
        B.t.forEach((t, i) => {
          if (Math.floor((t - 18000) / 86400) !== lastDay) return;
          pv += ((B.h[i] + B.l[i] + B.c[i]) / 3) * B.v[i];
          vv += B.v[i];
        });
        expect(r15.vwap.at(-1)).toBeCloseTo(pv / vv, 9);
        // 1h: a VWAP é a do dia inteiro, não a das barras da janela (QA 19/12/2026)
        expect(r1h.vwap.at(-1)).toBeCloseTo(pv / vv, 9);
        // 1D: o pós de ontem mostrado leva a VWAP do dia de ontem inteiro (pré + pregão + pós até ali)
        const yDay = lastDay - 1;
        let ypv = 0;
        let yvv = 0;
        const firstPost = B.t.findIndex((t, i) => Math.floor((t - 18000) / 86400) === yDay && B.s[i] === "post"); // prettier-ignore
        B.t.forEach((t, i) => {
          if (Math.floor((t - 18000) / 86400) !== yDay || i > firstPost) return;
          ypv += ((B.h[i] + B.l[i] + B.c[i]) / 3) * B.v[i];
          yvv += B.v[i];
        });
        expect(r1d.vwap[0]).toBeCloseTo(ypv / yvv, 9);
        expect(r15.mm50.at(-1)).toBeCloseTo(r15.close.slice(-50).reduce((a, b) => a + b, 0) / 50, 9); // prettier-ignore
        expect(r15.legend).toMatch(/VWAP/);
        expect([off.ema20, off.vwap]).toEqual([null, null]);
        expect(off.ema50).not.toBeNull();
        expect(on.ema20).toEqual(r15.ema20);
        expect(on.vwap).toEqual(r15.vwap);
        // 1D e diário também com as duas EMAs
        expect(r1d.ema20.at(-1)).toBeCloseTo(emaRef(r1d.close, 20).at(-1), 9);
        expect(r1d.ema50).not.toBeNull();
        const n = r3m.close.length;
        expect(r3m.ema20.at(-1)).toBeCloseTo(emaRef(daily, 20).at(-1), 9);
        expect(r3m.ema50.at(-1)).toBeCloseTo(emaRef(daily, 50).at(-1), 9);
        expect(r3m.ema50.length).toBe(n);
        expect(r3m.legend).toMatch(/EMA20.*EMA50/);
        expect(r3m.vwap).toBeNull(); // VWAP só no intraday
        expect(r1d.vwap).not.toBeNull();
      }
    },
  );
});
