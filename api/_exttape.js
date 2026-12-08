// Fita do pré/pós-mercado da Nasdaq para o pêndulo (api/yields?ext=SPY,QQQ,IWM). Sem chave; cache curto.
// Ver assets/ext-tape.js (parse e regra do tick).
import { httpFetch, deadlineIn } from "./_http.js";
import { parseExtended } from "../assets/ext-tape.js";
import { usSession } from "../assets/sessions.js";

const ETF = new Set([
  "SPY",
  "QQQ",
  "IWM",
  "DIA",
  "TLT",
  "HYG",
  "IEF",
  "SOXX",
  "SMH",
  "XLK",
  "VIXY",
  "EEM",
  "GLD",
]);

export async function extHandler(sp, res) {
  const syms = [...new Set(String(sp.get("ext") ?? "").toUpperCase().split(",").filter((s) => /^[A-Z]{1,6}$/.test(s)))].slice(0, 6); // prettier-ignore
  const s = usSession();
  const kind =
    s === "pre" ? "pre" : s === "post" ? "post" : sp.get("kind") === "post" ? "post" : "pre";
  const deadline = deadlineIn(12000);
  const out = {};
  const errors = [];
  await Promise.all(
    syms.map(async (sym) => {
      try {
        const url = `https://api.nasdaq.com/api/quote/${sym}/extended-trading?assetclass=${ETF.has(sym) ? "etf" : "stocks"}&markettype=${kind}`; // prettier-ignore
        const r = await httpFetch(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" }, deadline }); // prettier-ignore
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        const p = parseExtended(j?.data);
        if (p) out[sym] = p;
      } catch (e) {
        errors.push(`${sym}: ${e.message}`);
      }
    }),
  );
  res.setHeader(
    "Cache-Control",
    Object.keys(out).length ? "public, s-maxage=60, stale-while-revalidate=60" : "no-store",
  );
  res.status(Object.keys(out).length ? 200 : 502).json({ kind, fetched_at: new Date().toISOString(), tape: out, errors }); // prettier-ignore
}
