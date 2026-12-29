/* global window, document, localStorage */
// Cor das curvas escolhida pelo usuário: regras puras + menu Curvas e comparação no Chromium (PC e celular).
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SWATCHES, SWATCHES_LIGHT, pickedColor, withColor } from "../assets/curve-colors.js";
import { THEMES, hexToRgb, luminance } from "../assets/theme.js";

const require = createRequire(import.meta.url);
let pw = null;
try {
  pw = require("playwright");
} catch {
  pw = null;
}
const ROOT = fileURLToPath(new URL("..", import.meta.url));

describe("cor das curvas (puro)", () => {
  it("grava, troca e volta ao padrão sem mexer nas outras", () => {
    const a = withColor({}, "ma20", "#FF0000");
    expect(a).toEqual({ ma20: "#ff0000" });
    const b = withColor({ apCol: a }, "s:QQQ", "#00ff00");
    expect(b).toEqual({ ma20: "#ff0000", "s:QQQ": "#00ff00" });
    expect(withColor({ apCol: b }, "ma20", null)).toEqual({ "s:QQQ": "#00ff00" });
  });
  it("valor inválido e curva desconhecida ficam fora", () => {
    expect(pickedColor({ apCol: { ma20: "red" } }, "ma20")).toBeNull();
    expect(pickedColor({ apCol: { ma20: '#fff"><b' } }, "ma20")).toBeNull();
    expect(pickedColor({}, "ma20")).toBeNull();
    expect(withColor({}, "xyz", "#ff0000")).toEqual({});
    expect(withColor({}, "__proto__", "#ff0000")).toEqual({});
  });
  it("paletas sem cor repetida e com contraste ≥ 3:1 no fundo de todo tema", () => {
    const L = (h) => luminance(hexToRgb(h)) + 0.05;
    for (const [mode, list] of [
      ["dark", SWATCHES],
      ["light", SWATCHES_LIGHT],
    ]) {
      expect(new Set(list.map(([c]) => c)).size).toBe(list.length);
      for (const t of THEMES.filter((x) => x.mode === mode))
        for (const [c] of list) {
          const [a, b] = [L(c), L(t.surface)];
          expect(Math.max(a, b) / Math.min(a, b), `${c} em ${t.id}`).toBeGreaterThanOrEqual(3);
        }
    }
  });
});

function bars() {
  const d0 = Math.floor(Date.now() / 86400000) * 86400 - 2 * 86400;
  const b = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
  for (let m = 240; m < 1200; m += 5) {
    const c = 100 + Math.sin(m / 60) * 3;
    b.t.push(d0 + m * 60 + 5 * 3600);
    b.o.push(c);
    b.h.push(c + 0.1);
    b.l.push(c - 0.1);
    b.c.push(c);
    b.v.push(1000);
    b.s.push(m < 570 ? "pre" : m < 960 ? "reg" : "post");
  }
  return b;
}

describe.skipIf(!pw)("cor das curvas na tela", () => {
  it(
    "bolinha abre a paleta; a cor vale no gráfico, na legenda, em todas as janelas e na comparação",
    { timeout: 90000 },
    async () => {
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
        const ctx = await br.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }); // prettier-ignore
        const p = await ctx.newPage();
        const errs = [];
        p.on("pageerror", (e) => errs.push(e.message));
        const html = `<!doctype html><html data-theme="cofre"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel=stylesheet href="/assets/themes.css"><link rel=stylesheet href="/assets/styles.css"><script src="/vendor/chart.umd.min.js"></script><aside class="drawer open"><div class="drawer-box"><div id="drawerBody"></div></div></aside>
<script type="module">import { assetPanelHtml, mountAssetPanel } from "/assets/asset-pop.js"; import { state } from "/assets/state.js";
state.prefs.apInd = { ma20: true, bb: true, vwap: true, rsi: true }; window.st = state;
const n = 300, close = Array.from({ length: n }, (_, i) => +(100 + i / 5 + Math.sin(i / 7) * 3).toFixed(2));
const dates = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10));
const l = { close, dates }; const box = document.getElementById("drawerBody");
box.innerHTML = assetPanelHtml("SPY", l); mountAssetPanel("SPY", l); window.ok = 1;</script>`;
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
        const line = (label, id = "apChart") =>
          p.evaluate(
            ([l, i]) =>
              globalThis.Chart.getChart(document.getElementById(i))?.data.datasets.find((d) => d.label === l)?.borderColor ?? null, // prettier-ignore
            [label, id],
          );
        const poll = (label, want, id) => expect.poll(() => line(label, id), { timeout: 8000 }).toBe(want); // prettier-ignore
        const tap = (sel) => (touch ? p.tap(sel) : p.click(sel));
        const pick = async (key, color, host = "curves") => {
          await tap(`[data-cv="${key}"]`);
          await tap(`[data-cv-pal="${host}"] [data-cv-set="${color}"]`);
        };
        await poll("MM20", "#8c9bff");
        await tap('[data-ap-tamenu="curves"]');
        await pick("ma20", "#ef4444");
        await poll("MM20", "#ef4444");
        // paleta e menu seguem abertos; dá para trocar de novo sem reabrir
        await tap('[data-cv-pal="curves"] [data-cv-set="#22c55e"]');
        await poll("MM20", "#22c55e");
        expect(await p.locator("#apLegend").innerHTML()).toMatch(/#22c55e|34, 197, 94/);
        // toda a paleta cabe na tela
        const out = await p.evaluate(() => {
          const r = document.querySelector('[data-cv-pal="curves"]').getBoundingClientRect();
          return r.left < 0 || r.right > window.innerWidth;
        });
        expect(out).toBe(false);
        await pick("vwap", "#ffffff");
        await poll("VWAP", "#ffffff");
        await pick("bb", "#eab308");
        await poll("Bollinger sup.", "#eab308dd");
        await pick("rsi", "#ec4899");
        await poll("IFR 14", "#ec4899", "apRsi");
        expect(await p.evaluate(() => document.documentElement.style.getPropertyValue("--cv-rsi"))).toBe("#ec4899"); // prettier-ignore
        await pick("price", "#3b82f6");
        await poll("SPY", "#3b82f6");
        // cor livre (seletor do sistema)
        await tap('[data-cv="ma20"]');
        await p.locator('[data-cv-pal="curves"] [data-cv-free]').fill("#123456");
        await poll("MM20", "#123456");
        if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/cv-${w}.png` });
        // a cor segue na janela diária; trocar a cor não liga/desliga a curva
        await p.evaluate(() => document.querySelector('[data-ap-win="6M"]').click());
        await poll("MM20", "#123456");
        await poll("SPY", "#3b82f6");
        // volta ao padrão
        await p.evaluate(() => document.querySelector('[data-ap-tamenu="curves"]').click());
        await tap('[data-cv="ma20"]');
        await tap('[data-cv-pal="curves"] [data-cv-reset]');
        await poll("MM20", "#8c9bff");
        // gravado nas prefs (que vão para a nuvem)
        const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("pendulo.prefs")).apCol); // prettier-ignore
        expect(saved).toMatchObject({ vwap: "#ffffff", bb: "#eab308", rsi: "#ec4899", price: "#3b82f6" }); // prettier-ignore
        expect(saved.ma20).toBeUndefined();
        // comparação: a cor é do ticker; tirar outro ativo não muda a dele
        await p.evaluate(() => {
          window.st.prefs.apCmp = { SPY: ["QQQ", "SMH"] };
          document.querySelector('[data-ap-win="1D"]').click();
        });
        await poll("SMH", "#22c3e6");
        await pick("s:SMH", "#84cc16", "cmp");
        await poll("SMH", "#84cc16");
        expect(await line("QQQ")).toBe("#f5a524");
        if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/cmp-${w}.png` });
        // Esc e clique fora fecham só a paleta
        const cmpPal = () => p.isVisible('[data-cv-pal="cmp"]');
        await p.keyboard.press("Escape");
        expect(await cmpPal()).toBe(false);
        expect(await p.isVisible("#apChart")).toBe(true);
        await tap('[data-cv="s:SMH"]');
        expect(await cmpPal()).toBe(true);
        await tap("#apPrice");
        expect(await cmpPal()).toBe(false);
        await tap('[data-cv="s:SMH"]');
        await tap('[data-cv-pal="cmp"] [data-cv-set="#84cc16"]');
        expect(await cmpPal()).toBe(true);
        await p.evaluate(() => document.querySelector('[data-ap-cmp-del="QQQ"]').click());
        await poll("QQQ", null);
        await poll("SMH", "#84cc16");
        await tap('[data-ap-cmp-del="SMH"]');
        await expect.poll(() => p.isVisible('[data-cv-pal="cmp"]')).toBe(false);
        expect(errs).toEqual([]);
        await ctx.close();
      }
      await br.close();
    },
  );
});
