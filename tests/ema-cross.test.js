/* global window, document */
// Marca do cruzamento EMA20 × EMA50 (29/12/2026): regra pura + desenho no Chromium (PC e celular).
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { crossPlugin, crossText, emaCrosses } from "../assets/ema-cross.js";

const require = createRequire(import.meta.url);
let pw = null;
try {
  pw = require("playwright");
} catch {
  pw = null;
}
const ROOT = fileURLToPath(new URL("..", import.meta.url));

describe("cruzamento das EMAs (puro)", () => {
  it("marca na interseção das retas, com o lado novo", () => {
    expect(emaCrosses([1, 4], [2, 2])).toEqual([{ i: 1, x: 1 / 3, y: 2, up: true }]);
    expect(emaCrosses([4, 1], [2, 2])).toEqual([{ i: 1, x: 2 / 3, y: 2, up: false }]);
  });
  it("encostar não marca; passar por uma barra colada marca nela", () => {
    expect(emaCrosses([1, 2, 1], [2, 2, 2])).toEqual([]);
    expect(emaCrosses([1, 2, 3], [2, 2, 2])).toEqual([{ i: 2, x: 1, y: 2, up: true }]);
  });
  it("barra aberta não marca; buraco e aquecimento não inventam cruzamento", () => {
    expect(emaCrosses([1, 3], [2, 2], [false, true])).toEqual([]);
    expect(emaCrosses([1, null, 3], [2, 2, 2])).toEqual([]);
    expect(emaCrosses([null, 3, 3], [2, 2, 2])).toEqual([]);
    expect(emaCrosses([], [])).toEqual([]);
  });
  it("vai e volta: todos os cruzamentos; balão só na barra que confirma", () => {
    const xs = emaCrosses([1, 3, 1, 3], [2, 2, 2, 2]);
    expect(xs.map((x) => x.up)).toEqual([true, false, true]);
    expect(crossText(xs, 1)[0]).toMatch(/▲.*virou alta/);
    expect(crossText(xs, 2)[0]).toMatch(/▼.*virou baixa/);
    expect(crossText(xs, 0)).toEqual([]);
  });
});

describe("setas da marca", () => {
  // canvas falso: guarda os triângulos preenchidos
  const run = (xs, top = 0) => {
    const tri = [];
    let path = [];
    const c = { save() {}, restore() {}, rect() {}, clip() {}, stroke() {}, closePath() {}, beginPath: () => (path = []), moveTo: (x, y) => path.push([x, y]), lineTo: (x, y) => path.push([x, y]), fill: () => tri.push(path) }; // prettier-ignore
    const ch = { ctx: c, chartArea: { left: 0, right: 500, top, bottom: 200 }, scales: { x: { getPixelForValue: (v) => v * 10 }, y: { getPixelForValue: (v) => v } } }; // prettier-ignore
    crossPlugin(xs, {}).afterDatasetsDraw(ch);
    return { tri, marks: ch.$crosses };
  };
  it("perto do topo ou da base a seta passa para o outro lado e cabe inteira", () => {
    for (const [y, up] of [
      [5, false],
      [195, true],
      [100, true],
      [100, false],
    ]) {
      // prettier-ignore
      const { tri } = run([{ i: 3, x: 3, y, up }]);
      expect(tri.length).toBe(1);
      const ys = tri[0].map((p) => p[1]);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...ys)).toBeLessThanOrEqual(200);
      expect(up ? ys[0] < ys[1] : ys[0] > ys[1]).toBe(true); // a ponta diz a direção
    }
  });
  it("cruzamentos colados: todos os ＋, seta só no mais recente", () => {
    const { tri, marks } = run([{ i: 3, x: 3, y: 100, up: true }, { i: 4, x: 3.5, y: 100, up: false }]); // prettier-ignore
    expect(marks.map((m) => m.arrow)).toEqual([false, true]);
    expect(tri.length).toBe(1);
  });
});

function bars() {
  const d0 = Math.floor(Date.now() / 86400000) * 86400 - 6 * 86400;
  const b = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
  for (let d = 0; d < 5; d++)
    for (let m = 240; m < 1200; m += 5) {
      const c = 100 + Math.sin((d * 960 + m) / 200) * 3;
      b.t.push(d0 + d * 86400 + m * 60 + 5 * 3600);
      b.o.push(c - 0.05);
      b.h.push(c + 0.1);
      b.l.push(c - 0.1);
      b.c.push(c);
      b.v.push(1000);
      b.s.push(m < 570 ? "pre" : m < 960 ? "reg" : "post");
    }
  return b;
}

describe.skipIf(!pw)("cruzamento na tela", () => {
  it(
    "＋ em cima das duas curvas em toda janela, linha e velas; some sem uma das EMAs",
    { timeout: 90000 },
    async () => {
      let br;
      try {
        br = await pw.chromium.launch();
      } catch {
        return;
      }
      const B = bars();
      for (const [w, h, touch] of [
        [1440, 900, false],
        [390, 844, true],
      ]) {
        const p = await (await br.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch })).newPage(); // prettier-ignore
        const errs = [];
        p.on("pageerror", (e) => errs.push(e.message));
        const html = `<meta name="viewport" content="width=device-width,initial-scale=1"><link rel=stylesheet href="/assets/styles.css"><script src="/vendor/chart.umd.min.js"></script><aside class="drawer"><div class="drawer-box"><div id="drawerBody"></div></div></aside>
<script type="module">import { assetPanelHtml, mountAssetPanel } from "/assets/asset-pop.js"; import { state } from "/assets/state.js";
state.prefs.apInd = { ema20: true, ema50: true };
const n = 500, close = Array.from({ length: n }, (_, i) => +(100 + Math.sin(i / 20) * 9).toFixed(2));
const dates = close.map((_, i) => new Date(Date.now() - (n - i) * 86400000).toISOString().slice(0, 10));
const l = { close, dates };
drawerBody.innerHTML = assetPanelHtml("SPY", l); mountAssetPanel("SPY", l); window.ok = 1;</script>`;
        await p.route("http://t/**", (r) => {
          const u = new URL(r.request().url());
          const json = (o) =>
            r.fulfill({ contentType: "application/json", body: JSON.stringify(o) });
          if (u.pathname === "/") return r.fulfill({ contentType: "text/html", body: html });
          if (u.pathname.startsWith("/api/intraday")) return json({ symbol: "SPY", gmtoffset: -18000, bars: B, fetched_at: Date.now() }); // prettier-ignore
          if (u.pathname.startsWith("/api/")) return json({});
          return r.fulfill({ path: ROOT + u.pathname });
        });
        await p.goto("http://t/");
        await p.waitForFunction(() => window.ok);
        const read = () =>
          p.evaluate(() => {
            const ch = globalThis.Chart.getChart(document.getElementById("apChart"));
            const X = ch.scales.x;
            // distância do ＋ a cada curva, medida nos pontos desenhados pelo Chart.js
            const off = (label, m) => {
              const i = ch.data.datasets.findIndex((d) => d.label === label);
              const pts = ch.getDatasetMeta(i).data;
              const k = pts.findIndex((q) => q.x >= m.x - 0.01);
              const [a, b] = [pts[Math.max(0, k - 1)], pts[k]];
              const f = b.x === a.x ? 0 : (m.x - a.x) / (b.x - a.x);
              return Math.abs(a.y + (b.y - a.y) * f - m.y);
            };
            return {
              n: ch.data.labels.length,
              vis: [X.min, X.max],
              marks: (ch.$crosses ?? []).map((m) => ({ ...m, gap: ch.data.datasets.some((d) => d.label === "EMA20") ? Math.max(off("EMA20", m), off("EMA50", m)) : 99 })), // prettier-ignore
              note: document.getElementById("apNote").textContent,
              // conta por outra rota: trocas de sinal nas curvas mostradas, na parte visível
              want: (() => {
                const g = (l) => ch.data.datasets.find((d) => d.label === l)?.data ?? [];
                const [f, s] = [g("EMA20"), g("EMA50")];
                let c = 0;
                for (let i = Math.ceil(X.min) + 1; i <= X.max; i++) {
                  if (f[i - 1] == null || s[i - 1] == null) continue;
                  const [a, b] = [f[i - 1] - s[i - 1], f[i] - s[i]];
                  const y = f[i - 1] + ((f[i] - f[i - 1]) * a) / (a - b); // preço do cruzamento: fora do eixo não aparece
                  if (Math.sign(a) !== Math.sign(b) && y >= ch.scales.y.min && y <= ch.scales.y.max)
                    c++;
                }
                return c;
              })(),
              tip: (() => {
                const m = ch.$crosses?.[0];
                if (!m) return null;
                ch.tooltip.setActiveElements([{ datasetIndex: 0, index: m.i }], { x: m.x, y: m.y });
                ch.update("none");
                const t =
                  (ch.tooltip.afterBody ?? []).join(" ") + ` w${Math.round(ch.tooltip.width)}`;
                ch.tooltip.setActiveElements([], { x: 0, y: 0 });
                ch.update("none");
                return t;
              })(),
            };
          });
        let total = 0;
        for (const type of ["line", "candle"]) {
          await p.click('[data-ap-tamenu="curves"]');
          await p.click(`[data-ap-ptype="${type}"]`);
          await p.click('[data-ap-tamenu="curves"]');
          for (const win of ["15min", "1D", "5D", "6M", "1A"]) {
            await p.click(`[data-ap-win="${win}"]`);
            await p.waitForTimeout(400);
            const r = await read();
            const tag = `${w} ${type} ${win}`;
            expect(r.marks.length, tag).toBe(r.want);
            total += r.marks.length;
            if (r.marks.length)
              expect(r.tip, tag).toMatch(r.marks[0].up ? /virou alta/ : /virou baixa/);
            if (r.tip) expect(+/w(\d+)$/.exec(r.tip)[1], tag).toBeLessThan(300);
            for (const m of r.marks) expect(m.gap, tag).toBeLessThan(1);
            expect(r.note, tag).toMatch(/EMA20 cruzou a EMA50/);
            if (process.env.SHOT)
              await p.screenshot({ path: `${process.env.SHOT}/${w}-${type}-${win}.png` });
          }
        }
        await p.click('[data-ap-tamenu="curves"]');
        await p.click('[data-ap-ind="ema50"]');
        await p.waitForTimeout(300);
        expect(total).toBeGreaterThan(5);
        const off = await read();
        expect(off.marks).toEqual([]);
        expect(off.note).not.toMatch(/cruzou/);
        expect(errs).toEqual([]);
      }
      await br.close();
    },
  );
});
