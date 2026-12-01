// Raio-X da carteira (01/12/2026, docs/design/RAIO-X.md): o que o dinheiro faz, não só o saldo. Puro.
// Exterior: exposição nocional (valor × alavancagem × direção) por estratégia e por subjacente; Brasil: por
// indexador; moeda: quanto do patrimônio está em dólar. Alavancagem pelo cadastro do Long & Short (ETF_CATALOG),
// pelos ETFs de ação única que o usuário já teve e, na falta, pelo nome do ativo ("2X", "Bear", "Inverse").
import { ETF_CATALOG } from "./ls-etfs.js";

const row = (L, type, under) => ({ L, type, under });
/** ETFs alavancados fora do catálogo do Long & Short (ação única e alto beta). */
export const EXTRA_LEVER = Object.freeze({
  CRWU: row(2, 1, "CRWV"),
  SNDU: row(2, 1, "SNDK"),
  HIBL: row(3, 1, "SPHB"),
  HIBS: row(3, -1, "SPHB"),
  NVDL: row(2, 1, "NVDA"),
  NVDU: row(2, 1, "NVDA"),
  NVD: row(2, -1, "NVDA"),
  TSLL: row(2, 1, "TSLA"),
  TSLQ: row(2, -1, "TSLA"),
  CONL: row(2, 1, "COIN"),
  MSTU: row(2, 1, "MSTR"),
  MSTZ: row(2, -1, "MSTR"),
  FNGU: row(3, 1, "FANG"),
  FNGD: row(3, -1, "FANG"),
  BULZ: row(3, 1, "FANG"),
  WEBL: row(3, 1, "FDN"),
  DPST: row(3, 1, "KRE"),
  CURE: row(3, 1, "XLV"),
  NAIL: row(3, 1, "ITB"),
  DFEN: row(3, 1, "ITA"),
  UVXY: row(1.5, -1, "SPY"),
  SVXY: row(0.5, 1, "SPY"),
  PSQ: row(1, -1, "QQQ"),
  SH: row(1, -1, "SPY"),
});

/** Nome curto do subjacente para o Raio-X. */
export const UNDER_NAME = Object.freeze({
  QQQ: "Nasdaq 100",
  SPY: "S&P 500",
  IWM: "Russell 2000",
  SOXX: "Semicondutores",
  XLK: "Tecnologia",
  XLF: "Financeiro",
  XBI: "Biotecnologia",
  XLE: "Energia",
  FXI: "China",
  GDX: "Mineradoras de ouro",
  TLT: "Treasuries longos",
  SPHB: "S&P 500 alto beta",
  FANG: "Big Techs",
  FDN: "Internet",
  KRE: "Bancos regionais",
  XLV: "Saúde",
  ITB: "Construção",
  ITA: "Defesa",
  CRWV: "CoreWeave",
  SNDK: "SanDisk",
  NVDA: "Nvidia",
  TSLA: "Tesla",
  COIN: "Coinbase",
  MSTR: "MicroStrategy",
});

/**
 * Alavancagem do ativo: { L, type (+1 compra / −1 inverso), under, known }. Sem cadastro, lê o nome
 * ("T-REX 2X LONG CRWV", "Direxion Daily ... Bear 3X"); sem nome, 1x comprado no próprio ativo.
 */
export function leverOf(sym, name = "") {
  const s = String(sym ?? "").toUpperCase();
  const c = ETF_CATALOG[s] ?? EXTRA_LEVER[s];
  if (c) return { L: c.L, type: c.type, under: c.under, known: true };
  const n = String(name ?? "");
  const m = /(\d(?:\.\d+)?)\s?x\b/i.exec(n);
  const L = m ? Math.min(+m[1], 5) : /\bultra\s?pro\b/i.test(n) ? 3 : /\bultra\b/i.test(n) ? 2 : 1;
  const type = /\b(bear|short|inverse)\b/i.test(n) || /-\d(?:\.\d+)?x/i.test(n) ? -1 : 1;
  return { L: L > 0 ? L : 1, type, under: s, known: !m && L === 1 && type === 1 };
}

const STRAT = [
  ["levLong", "Alavancado comprado"],
  ["levShort", "Alavancado vendido"],
  ["plain", "Ações e ETFs 1x"],
  ["inverse", "Inverso 1x"],
];

/**
 * Exposição do exterior. positions: [{ sym, value (US$, a preço ao vivo), name? }]; cashUsd: caixa em dólar.
 * Devolve { equity, long, short, gross, net, grossX, netX, cashW, strategies, unders, rows } com nocionais em US$
 * e múltiplos sobre o patrimônio do exterior (posições + caixa).
 */
export function offshoreExposure(positions = [], cashUsd = 0) {
  const rows = positions
    .filter((p) => p?.sym && Number.isFinite(p.value) && p.value > 0)
    .map((p) => {
      const lv = leverOf(p.sym, p.name);
      const notional = p.value * lv.L * lv.type;
      const kind =
        lv.L > 1 ? (lv.type > 0 ? "levLong" : "levShort") : lv.type > 0 ? "plain" : "inverse";
      return { sym: p.sym, value: p.value, L: lv.L, type: lv.type, under: lv.under, known: lv.known, notional, kind }; // prettier-ignore
    });
  const cash = Number.isFinite(cashUsd) && cashUsd > 0 ? cashUsd : 0;
  const equity = rows.reduce((a, r) => a + r.value, 0) + cash;
  const long = rows.filter((r) => r.notional > 0).reduce((a, r) => a + r.notional, 0);
  const short = -rows.filter((r) => r.notional < 0).reduce((a, r) => a + r.notional, 0);
  const x = (v) => (equity > 0 ? v / equity : null);
  const strategies = STRAT.map(([k, label]) => {
    const rs = rows.filter((r) => r.kind === k);
    const value = rs.reduce((a, r) => a + r.value, 0);
    const notional = rs.reduce((a, r) => a + r.notional, 0);
    return { k, label, value, w: x(value), notional, syms: rs.map((r) => (r.L > 1 ? `${r.sym} ${r.L}x` : r.sym)) }; // prettier-ignore
  }).filter((s) => s.value > 0);
  if (cash > 0) strategies.push({ k: "cash", label: "Caixa US$", value: cash, w: x(cash), notional: 0, syms: [] }); // prettier-ignore
  const byUnder = new Map();
  for (const r of rows) {
    const u = byUnder.get(r.under) ?? { under: r.under, name: UNDER_NAME[r.under] ?? r.under, notional: 0, syms: [] }; // prettier-ignore
    u.notional += r.notional;
    u.syms.push(r.sym);
    byUnder.set(r.under, u);
  }
  const unders = [...byUnder.values()]
    .map((u) => ({ ...u, x: x(u.notional) }))
    .sort((a, b) => Math.abs(b.notional) - Math.abs(a.notional));
  return {
    equity,
    long,
    short,
    gross: long + short,
    net: long - short,
    grossX: x(long + short),
    netX: x(long - short),
    cashW: x(cash),
    strategies,
    unders,
    rows,
    guessed: rows.filter((r) => !r.known && r.L === 1 && r.type === 1).map((r) => r.sym),
  };
}

const IDX = [
  ["cdi", "Pós (CDI)", /\bCDI\b|selic|\bDI\b|LFT|tesouro selic/i],
  ["ipca", "Inflação (IPCA)", /IPCA|NTN-?B|IMA-?B/i],
  ["pre", "Pré", /\bPRE\b|prefixad|LTN|NTN-?F/i],
  ["fx", "Câmbio (dólar)", /USD|d[óo]lar|cambial/i],
  ["cash", "Caixa", /tr[âa]nsito|saldo|conta (corrente|investimento)/i],
];
/** Brasil por indexador: [{ k, label, value, w }] na ordem fixa, só os que têm saldo; o resto em "Outros". */
export function onshoreIndexers(items = []) {
  const acc = new Map();
  let total = 0;
  for (const it of items) {
    const v = Number(it?.value);
    if (!(v > 0)) continue;
    total += v;
    const hit = IDX.find(([, , re]) => re.test(it.name ?? "")) ?? ["other", "Outros"];
    const cur = acc.get(hit[0]) ?? { k: hit[0], label: hit[1], value: 0 };
    cur.value += v;
    acc.set(hit[0], cur);
  }
  const order = [...IDX.map(([k]) => k), "other"];
  return order
    .map((k) => acc.get(k))
    .filter(Boolean)
    .map((r) => ({ ...r, w: total > 0 ? r.value / total : null }));
}

/**
 * Moeda: parte do patrimônio total exposta ao dólar = exterior em reais + fundos cambiais do Brasil.
 * { usdBrl, brlBrl, w } (w = fração em dólar) ou null sem total.
 */
export function currencyMix(offshoreBrl = 0, indexers = [], onshoreTotal = 0) {
  const fx = indexers.find((r) => r.k === "fx")?.value ?? 0;
  const usd = (offshoreBrl > 0 ? offshoreBrl : 0) + fx;
  const total = (offshoreBrl > 0 ? offshoreBrl : 0) + (onshoreTotal > 0 ? onshoreTotal : 0);
  if (!(total > 0)) return null;
  return { usdBrl: usd, brlBrl: total - usd, w: usd / total };
}
