/* eslint-env browser */
/* global window, document, visualViewport */
// Tela real do painel do ativo no Chromium (dados de exemplo): seletor Pré/Pregão/Pós, pinça dentro do gráfico
// refinando a escala e pinça fora sem ampliar a tela. Pula se o Playwright/Chromium não existir no ambiente.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
let pw = null;
try {
  pw = require("playwright");
} catch {
  pw = null;
}
const ROOT = fileURLToPath(new URL("..", import.meta.url));

function bars() {
  const now = Math.floor(Date.now() / 1000);
  const d0 = Math.floor((now - 5 * 3600) / 86400) * 86400 - 86400;
  const t = [];
  const c = [];
  const s = [];
  for (const d of [d0, d0 + 86400])
    for (let m = 240; m < 1200; m += 5) {
      t.push(d + m * 60 + 5 * 3600);
      s.push(m < 570 ? "pre" : m < 960 ? "reg" : "post");
      c.push(+(100 + (m - 240) / 100 + Math.sin(m / 30)).toFixed(2));
    }
  return { t, c, s };
}

describe.skipIf(!pw)("gráfico do ativo na tela", () => {
  it("sessões, pinça dentro e fora", { timeout: 60000 }, async () => {
    let b;
    try {
      b = await pw.chromium.launch();
    } catch {
      return; // sem Chromium instalado
    }
    const ctx = await b.newContext({ viewport: { width: 400, height: 900 }, hasTouch: true, isMobile: true }); // prettier-ignore
    const p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    const html = `<meta name="viewport" content="width=device-width,initial-scale=1"><link rel=stylesheet href="/assets/styles.css"><script src="/vendor/chart.umd.min.js"></script><aside class="drawer"><div class="drawer-box"><div id="drawerBody"></div></div></aside>
<script type="module">import { assetPanelHtml, mountAssetPanel } from "/assets/asset-pop.js";
const l = { close: [1, 2, 3], dates: ["a", "b", "c"] };
drawerBody.innerHTML = assetPanelHtml("SPY", l); mountAssetPanel("SPY", l); window.ok = 1;</script>`;
    await p.route("http://t/**", (r) => {
      const u = new URL(r.request().url());
      if (u.pathname === "/") return r.fulfill({ contentType: "text/html", body: html });
      if (u.pathname.startsWith("/api/intraday"))
        return r.fulfill({ contentType: "application/json", body: JSON.stringify({ symbol: "SPY", gmtoffset: -18000, bars: bars(), fetched_at: Date.now() }) }); // prettier-ignore
      if (u.pathname.startsWith("/api/"))
        return r.fulfill({ contentType: "application/json", body: "{}" });
      return r.fulfill({ path: ROOT + u.pathname });
    });
    await p.goto("http://t/");
    await p.waitForFunction(() => window.ok);
    await p.click('[data-ap-win="1D"]');
    await p.waitForSelector("#apSess:not([hidden]) [data-ap-sess='pre']");
    const st = () =>
      p.evaluate(() => {
        const ch = globalThis.Chart.getChart(document.getElementById("apChart"));
        const tk = ch.scales.y.ticks;
        return { a: ch.data.labels[ch.scales.x.min], z: ch.data.labels[ch.scales.x.max], step: tk[1].value - tk[0].value, d: ch.data.datasets[0].data.slice(), scale: visualViewport.scale }; // prettier-ignore
      });
    const full = await st();
    // cada sessão mostra a rentabilidade dela no chip
    for (const k of ["pre", "reg", "post"])
      expect(await p.textContent(`[data-ap-sess="${k}"]`)).toMatch(/%/);
    // multi-seleção (10/12/2026): pré → pré + pregão → só pregão → pregão + pós → só pós (pré + pós não junta)
    const want = [["pre", "04:00", "09:25"], ["reg", "04:00", "15:55"], ["pre", "09:30", "15:55"], ["post", "09:30", "19:55"], ["reg", "16:00", "19:55"], ["pre", "04:00", "09:25"]]; // prettier-ignore
    for (const [k, a, z] of want) {
      await p.click(`[data-ap-sess="${k}"]`);
      const r = await st();
      expect([r.a, r.z]).toEqual([a, z]);
      expect(r.d).toEqual(full.d); // nenhum número muda
    }
    await p.click('[data-ap-sess="all"]');
    const box = await p.locator("#apChart").boundingBox();
    const cdp = await ctx.newCDPSession(p);
    const pinch = async (y) => {
      const x = box.x + box.width * 0.4;
      const pts = (d) => [{ x: x - d, y, id: 1 }, { x: x + d, y, id: 2 }]; // prettier-ignore
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(15) });
      for (let k = 1; k <= 10; k++)
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(15 + k * 10) }); // prettier-ignore
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await pinch(box.y + box.height / 2);
    const zin = await st();
    expect(zin.step).toBeLessThan(full.step);
    expect(zin.scale).toBe(1);
    expect(zin.d).toEqual(full.d);
    await pinch(Math.min(box.y + box.height + 60, 860));
    const out = await st();
    expect([out.a, out.z, out.scale]).toEqual([zin.a, zin.z, 1]);
    expect(errs).toEqual([]);
    await b.close();
  });
});
