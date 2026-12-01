// Diário que só cresce da coluna "Tendência" da Watchlist (assets/post-open-trend.js), para validar com pregões NOVOS
// o estudo reprovado de docs/ESTUDO-TENDENCIA-POS-ABERTURA.md (pedido do usuário em 01/12/2026: manter a coluna e
// acompanhar). Regras REGISTRADAS em 01/12/2026, iguais às do estudo e sem reajuste:
//   checagens :00/:30 de 10:30 a 15:00 NY, compra no fechamento da barra, custo 0,10% ida e volta;
//   R1 = ▲; R2 = ▲ com a mínima da abertura preservada; saídas S60 (60 min) e FEC (fechamento); nova entrada no mesmo
//   ativo só depois de sair da anterior. H12 = a pista achada DEPOIS de ver o estudo (▲ às 12:00, até o fechamento):
//   só se confirma aqui, em pregões que o estudo não viu. DN = ▼ comprado (referência: deveria render menos que o ▲).
// Mede o ganho líquido puro (sem referência do dia). Veredito com ≥ 20 pregões: "confirma" se o líquido médio
// > +0,05 p.p. por operação E acima do DN da mesma saída. Só calcula pregões depois do último gravado e nunca
// reescreve um dia. → data/post-open-journal.json. Roda no workflow fechamento.yml. Material educacional.
import { readFile, writeFile } from "node:fs/promises";
import { regularSessions } from "../assets/strong-trend.js";
import { EXTRA, bars } from "./strong-trend-study.mjs";
import { dayChecks } from "./post-open-study.mjs";

const ROOT = new URL("../", import.meta.url);
const FILE = new URL("data/post-open-journal.json", ROOT);
export const CUTOFF = "2026-11-30";
const COST = 0.001;
const r5 = (x) => Math.round(x * 1e5) / 1e5;

const RULES = {
  R1: (c) => c.rd.dir > 0,
  R2: (c) => c.rd.dir > 0 && c.rd.held,
  H12: (c) => c.rd.dir > 0 && c.min === 720,
  DN: (c) => c.rd.dir < 0,
};
const EXITS = { S60: "r60", FEC: "rFec" };
// Adendo REGISTRADO em 01/12/2026 (usuário pediu as janelas na tela): R1, R2 e DN também com "subindo" em 10 min,
// 20 min e 1 h, rótulos "R2@20m.FEC" etc. Mesmo veredito, comparando com o DN da mesma janela.
const WIN_EXTRA = { "10m": 2, "20m": 4, "1h": 12 };

/** Operações de um ativo num pregão (checagens de dayChecks). */
export function tradesOf(sym, cs) {
  const out = [];
  for (const [rule, pass] of Object.entries(RULES))
    for (const [ex, key] of Object.entries(EXITS)) {
      if (rule === "H12" && ex === "S60") continue;
      let busy = -1;
      for (const c of cs) {
        if (c.i < busy || c[key] == null || !pass(c)) continue;
        out.push({ s: sym, r: `${rule}.${ex}`, n: r5(c[key] - COST) });
        busy = ex === "S60" ? c.j60 : c.last + 1;
      }
    }
  return out;
}

const stats = (days, rule) => {
  const xs = Object.values(days)
    .flat()
    .filter((x) => x.r === rule);
  const nd = Object.values(days).filter((d) => d.some((x) => x.r === rule)).length;
  if (!xs.length) return { n: 0, days: 0 };
  const net = (100 * xs.reduce((a, x) => a + x.n, 0)) / xs.length;
  return { n: xs.length, days: nd, net, win: (100 * xs.filter((x) => x.n > 0).length) / xs.length };
};

/** Resumo por regra; veredito só com ≥ 20 pregões novos. */
export function summarize(days, rule) {
  const s = stats(days, rule);
  if (!s.n || rule.startsWith("DN")) return { ...s, verdict: s.n ? "referência" : "coletando" };
  const [head, ex] = rule.split(".");
  const at = head.includes("@") ? head.slice(head.indexOf("@")) : "";
  const dn = stats(days, `DN${at}.${ex}`);
  s.verdict =
    s.days < 20
      ? "coletando"
      : s.net > 0.05 && s.net > (dn.net ?? -Infinity)
        ? "confirma"
        : "não confirma";
  return s;
}

async function main() {
  const prev = await readFile(FILE, "utf8")
    .then(JSON.parse)
    .catch(() => ({ days: {} }));
  const days = prev.days ?? {};
  const last = Object.keys(days).sort().at(-1) ?? CUTOFF;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const watch = JSON.parse(await readFile(new URL("data/accel-watch.json", ROOT), "utf8")).syms;
  const byDay = {};
  for (const s of [...new Set([...watch, ...EXTRA])]) {
    try {
      for (const d of regularSessions(await bars(s)))
        if (d.date > last && d.date < today) {
          (byDay[d.date] ??= []).push(...tradesOf(s, dayChecks(d)));
          for (const [w, mb] of Object.entries(WIN_EXTRA))
            byDay[d.date].push(...tradesOf(s, dayChecks(d, mb)).filter((x) => /^(R1|R2|DN)\./.test(x.r)).map((x) => ({ ...x, r: `${x.r.split(".")[0]}@${w}.${x.r.split(".")[1]}` }))); // prettier-ignore
        }
    } catch {
      /* sem dados */
    }
  }
  for (const [d, ts] of Object.entries(byDay)) if (!days[d] && ts.length) days[d] = ts;
  const base = ["R1.S60", "R1.FEC", "R2.S60", "R2.FEC", "DN.S60", "DN.FEC"];
  const rules = [...base, "H12.FEC", ...Object.keys(WIN_EXTRA).flatMap((w) => base.map((r) => r.replace(".", `@${w}.`)))]; // prettier-ignore
  const out = { updated: new Date().toISOString(), cutoff: CUTOFF, ...Object.fromEntries(rules.map((r) => [r, summarize(days, r)])), days }; // prettier-ignore
  await writeFile(FILE, JSON.stringify(out));
  console.log(JSON.stringify(Object.fromEntries(rules.map((r) => [r, out[r]]))));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
