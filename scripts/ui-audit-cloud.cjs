/* global __dirname, process, console, localStorage, URL */
// Trava de design das telas que dependem da nuvem, COM DADOS: sessão falsa no aparelho + Supabase interceptado
// devolvendo dados SINTÉTICOS (nunca reais): carteira, foto do BTG, histórico, fotos diárias, desempenho do
// exterior. Mesma medição de scripts/ui-audit.cjs (texto sobreposto ou fora da tela reprova, exit 1).
// Uso: npm run dev (porta 8080) e: node scripts/ui-audit-cloud.cjs [saida] [aba1,aba2]
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const { measurePage, quotesBody, historyBody, VPS } = require("./ui-audit.cjs");

const OUT = process.argv[2] ?? path.join(__dirname, "..", ".ui-audit-cloud");
const ONLY = process.argv[3]?.split(",");
const BASE = process.env.BASE ?? "http://localhost:8080";
const SUPA = "https://iufliktjawnfawerwvtg.supabase.co/**";
fs.mkdirSync(OUT, { recursive: true });

const TABS = ["portfolio", "candles", "pfperf", "phist", "pnl", "alloc", "home"];
const SESSION = { access_token: "x", refresh_token: "x", expires_at: 9999999999, user: { id: "u1", email: "teste@exemplo.com" } }; // prettier-ignore

// ---- dados sintéticos ----
const POS = [["TQQQ", 120, 62.4, 71.3], ["SOXL", 300, 28.1, 24.9], ["QQQ", 15, 480.2, 512.6], ["SPY", 10, 560, 601.2], ["SMH", 12, 240.5, 262.1], ["XLK", 20, 221.3, 230.4], ["GLD", 8, 230.1, 245.8], ["SQQQ", 50, 9.8, 8.7]]; // prettier-ignore
const now = new Date();
const iso = (d) => d.toISOString();
const dayOf = (d) => iso(d).slice(0, 10);
const positions = POS.map(([sym, qty, avg, price]) => ({ sym, qty, avg, price, value: qty * price, cost: qty * avg })); // prettier-ignore
const investedUsd = positions.reduce((a, p) => a + p.value, 0);
const cashUsd = 1834.27;
const FX = 5.42;
const summary = (scale = 1, at = iso(now)) => ({
  asOf: at,
  fx: { ptax: FX, date: dayOf(now) },
  onshore: {
    total: 129450.3 * scale,
    items: [
      { name: "CDB Banco Exemplo 110% CDI", value: 52000.1 * scale, date: "2028-03-15" },
      { name: "LCA Exemplo IPCA+ 6,1%", value: 31200.55 * scale, date: "2027-08-02" },
      { name: "Tesouro IPCA+ 2035", value: 24800.4 * scale, date: "2035-05-15" },
      { name: "Fundo Multimercado Exemplo FIC FIM", value: 18649.25 * scale },
      { name: "Saldo em conta investimento", value: 1800 * scale },
      {
        name: "PGBL · Prev Exemplo Selic FIRF RL",
        value: 600 * scale,
        cost: 580,
        date: "2026-12-14",
      },
      {
        name: "PGBL · Prev Exemplo Multimercado FICFIM RL",
        value: 400 * scale,
        cost: 410,
        date: "2026-12-14",
      },
    ],
  },
  offshore: {
    totalUsd: (investedUsd + cashUsd) * scale,
    investedUsd: investedUsd * scale,
    cashUsd,
    totalBrl: (investedUsd + cashUsd) * scale * FX,
    positions: positions.map((p) => ({ ...p, value: p.value * scale })),
  },
});
const days = [];
for (let i = 90, n = 0; i >= 1 && n < 60; i--) {
  const d = new Date(now.getTime() - i * 864e5);
  if (d.getUTCDay() % 6) (days.push(d), n++);
}
const wave = (i) => 1 + Math.sin(i / 6) * 0.06 + i * 0.0015;
const daily = days.map((d, i) => ({ day: dayOf(d), as_of: iso(d), summary: summary(wave(i), iso(d)), carried: false })); // prettier-ignore
const hist = days.map((d, i) => ({ as_of: iso(d), total_brl: summary(wave(i)).onshore.total + summary(wave(i)).offshore.totalBrl })); // prettier-ignore
const bench = (n, w) => ({ Nasdaq: { r: n[0], acc: n[1] }, "MSCI World": { r: w[0], acc: w[1] } });
const perf = [];
{
  let acc = 0, nq = 0, mw = 0; // prettier-ignore
  for (let y = 2024, m = 6; y < now.getUTCFullYear() || m < now.getUTCMonth(); m++) {
    if (m > 11) ((m = 0), y++);
    const end = new Date(Date.UTC(y, m + 1, 0));
    const r = Math.sin(m + y) * 6;
    acc = ((1 + acc / 100) * (1 + r / 100) - 1) * 100;
    nq = ((1 + nq / 100) * 1.018 - 1) * 100;
    mw = ((1 + mw / 100) * 1.011 - 1) * 100;
    perf.push({ kind: "m", day: dayOf(end), bal: 8000 + acc * 40, r, acc, pl: r * 50, acc_pl: acc * 60, bench: bench([1.8, nq], [1.1, mw]) }); // prettier-ignore
  }
  let dacc = 0;
  days.slice(-25).forEach((d, i) => {
    const r = Math.sin(i * 1.3) * 1.8;
    dacc = ((1 + dacc / 100) * (1 + r / 100) - 1) * 100;
    perf.push({ kind: "d", day: dayOf(d), bal: 9000 * (1 + dacc / 100), r, acc: dacc, pl: r * 90, flow_in: 0, flow_out: 0, bench: bench([r / 2, dacc / 2], [r / 3, dacc / 3]) }); // prettier-ignore
  });
}
const TABLES = {
  pendulo_portfolio: [{ holdings: positions.map(({ sym, qty, avg }) => ({ sym, qty, avg })), source: "BTG", imported_at: iso(now), updated_at: iso(now), manual: null }], // prettier-ignore
  pendulo_broker: [{ as_of: iso(now), summary: summary(), status: "ok", status_detail: null, synced_at: iso(now), try_at: null, try_detail: null, login_at: iso(now), fire_state: null, fire_attempt: null, fire_detail: null }], // prettier-ignore
  pendulo_broker_hist: hist,
  pendulo_broker_daily: daily,
  pendulo_offshore_perf: perf.sort((a, b) => a.day.localeCompare(b.day)),
  pendulo_settings: [{ data: {}, updated_at: iso(now) }],
};

async function supa(route) {
  const req = route.request();
  const u = new URL(req.url());
  if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } }); // prettier-ignore
  const cors = { "access-control-allow-origin": "*" };
  if (u.pathname.startsWith("/auth/v1/user")) return route.fulfill({ headers: cors, json: SESSION.user }); // prettier-ignore
  if (u.pathname.startsWith("/auth/v1/")) return route.fulfill({ headers: cors, json: SESSION });
  const t = u.pathname.match(/^\/rest\/v1\/([a-z_]+)/)?.[1];
  if (req.method() === "GET" && TABLES[t]) return route.fulfill({ headers: cors, json: TABLES[t] });
  if (req.method() === "GET") return route.fulfill({ headers: cors, json: [] });
  return route.fulfill({ headers: cors, json: u.pathname.includes("/rpc/") ? {} : [] });
}

(async () => {
  const b = await chromium.launch();
  const report = [];
  for (const tab of ONLY ?? TABS) {
    for (const [vk, vp] of Object.entries(VPS)) {
      const mob = vk.startsWith("mob");
      const ctx = await b.newContext({
        viewport: vp,
        deviceScaleFactor: 1,
        hasTouch: mob,
        isMobile: mob,
      });
      await ctx.addInitScript((s) => {
        try {
          localStorage.setItem("pendulo.cloud.session", JSON.stringify(s));
        } catch {
          // sem armazenamento: segue sem sessão
        }
      }, SESSION);
      await ctx.route(SUPA, supa);
      await ctx.route("**/api/quotes**", (r) => r.fulfill({ json: quotesBody(r.request().url()) }));
      await ctx.route("**/api/history**", (r) =>
        r.fulfill({ json: historyBody(r.request().url()) }),
      );
      const p = await ctx.newPage();
      if (process.env.CLOCK) await p.clock.setFixedTime(new Date(process.env.CLOCK));
      const errs = [];
      p.on("pageerror", (e) => errs.push(e.message.slice(0, 140)));
      await p.goto(`${BASE}/?tab=${tab}`, { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(Number(process.env.WAIT ?? 5000));
      // CLICK=<seletor> clica antes de medir; SEL=<seletor> salva também o recorte do elemento (conferência visual)
      if (process.env.CLICK) await p.click(process.env.CLICK).then(() => p.waitForTimeout(600)).catch(() => {}); // prettier-ignore
      if (process.env.SEL) await p.locator(process.env.SEL).first().screenshot({ path: path.join(OUT, `${tab}-${vk}-sel.png`) }).catch(() => {}); // prettier-ignore
      if (process.env.EVAL) console.log(tab, vk, JSON.stringify(await p.evaluate(process.env.EVAL).catch((e) => String(e)))); // prettier-ignore
      const m = await p.evaluate(measurePage);
      await p.screenshot({ path: path.join(OUT, `${tab}-${vk}.jpg`), type: "jpeg", quality: 55, fullPage: true }).catch(() => {}); // prettier-ignore
      report.push({ tab, vp: vk, ...m, errs: errs.slice(0, 2) });
      console.log(tab, vk, "over", m.over.length, m.over.slice(0, 3).join(","), "overlaps", m.overlaps.length, m.overlaps.slice(0, 4).join(" ; "), errs.slice(0, 2).join("|")); // prettier-ignore
      await ctx.close();
    }
  }
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
  await b.close();
  const bad = report.filter((r) => r.overlaps.length || r.over.length);
  if (bad.length) {
    console.error(`REPROVADO: ${bad.length} tela(s) com texto sobreposto/fora da tela`);
    process.exitCode = 1;
  } else console.log("OK: nenhuma sobreposição em", report.length, "telas (nuvem)");
})();
