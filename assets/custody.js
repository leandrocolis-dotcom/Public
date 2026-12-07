// Custódias do exterior (puro, testado): BTG (pendulo_broker) + outras custódias em pendulo_custody (IBKR primeiro).
// Uma carteira offshore só, com as posições separadas por custódia e a exposição somada; custódia sem nada não
// aparece. Também a saúde da troca de dados com cada MCP (última leitura boa, falhas seguidas, campos faltando).
// Ver docs/CUSTODIAS.md.

const fin = (x) => {
  const n = typeof x === "string" ? Number(x.replace(/,/g, "")) : x;
  return Number.isFinite(n) ? n : null;
};
const pick = (o, keys) => {
  for (const k of keys) if (o?.[k] != null && o[k] !== "") return o[k];
  return null;
};

/** Nome curto de cada custódia na tela. */
export const CUSTODY_NAME = { BTG: "BTG Pactual", IBKR: "Interactive Brokers" };

/** Campos que a foto precisa trazer; a falta de qualquer um vira aviso na saúde. */
export const IBKR_REQUIRED = ["summary", "balances", "positions"];

/** Uma posição da IBKR no formato do app (o MCP pode mudar nomes de campo: aceita os mais comuns). */
export function ibkrPosition(p) {
  const sym = String(
    pick(p, ["symbol", "ticker", "contract_desc", "contractDesc", "local_symbol"]) ?? "",
  )
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
  const qty = fin(pick(p, ["position", "quantity", "qty", "size"]));
  const price = fin(pick(p, ["market_price", "mkt_price", "mktPrice", "price", "last_price"]));
  const value = fin(pick(p, ["market_value", "mkt_value", "mktValue", "value"])) ?? (qty != null && price != null ? qty * price : null); // prettier-ignore
  let avg = fin(pick(p, ["avg_cost", "avgCost", "average_cost", "avg_price", "avgPrice"]));
  const basis = fin(pick(p, ["cost_basis", "costBasis"]));
  if (avg == null && basis != null && qty) avg = basis / qty;
  const cost = basis ?? (avg != null && qty != null ? avg * qty : null);
  return {
    sym,
    name: pick(p, ["name", "description", "company_name"]) ?? null,
    qty,
    avg,
    price,
    value,
    cost,
    pl: fin(pick(p, ["unrealized_pnl", "unrealizedPnl", "upl"])) ?? (value != null && cost != null ? value - cost : null), // prettier-ignore
    ccy: pick(p, ["currency", "ccy"]) ?? "USD",
    cls: pick(p, ["asset_class", "assetClass", "sec_type", "secType"]) ?? null,
  };
}

/**
 * Foto normalizada da IBKR a partir das respostas cruas do MCP (get_account_summary, get_account_balances,
 * get_account_positions e, opcional, get_pa_performance_all_periods). `missing` lista o que não veio.
 */
export function ibkrSnapshot(
  { summary, balances, positions, perf } = {},
  asOf = new Date().toISOString(),
) {
  const missing = [];
  if (!summary || fin(summary.net_liquidation) == null) missing.push("summary");
  const bal = Array.isArray(balances?.balances) ? balances.balances : null;
  if (!bal) missing.push("balances");
  const raw = Array.isArray(positions?.positions) ? positions.positions : null;
  if (!raw) missing.push("positions");
  const cash = (bal ?? [])
    .filter((b) => b.currency && b.currency !== "BASE")
    .map((b) => ({
      ccy: b.currency,
      amount: fin(b.cash_balance) ?? 0,
      fx: fin(b.exchange_rate) ?? 1,
    }));
  const base = (bal ?? []).find((b) => b.currency === "BASE");
  const cashUsd = fin(summary?.total_cash_value) ?? fin(base?.cash_balance) ?? cash.reduce((a, c) => a + c.amount * c.fx, 0); // prettier-ignore
  const pos = (raw ?? []).map(ibkrPosition).filter((p) => p.sym && p.qty);
  const invested = pos.reduce((a, p) => a + (p.value ?? 0), 0);
  const nav =
    fin(summary?.net_liquidation) ?? fin(base?.net_liquidation_value) ?? cashUsd + invested;
  const acct = perf?.accounts?.account;
  return {
    broker: "IBKR",
    asOf,
    base: summary?.currency ?? "USD",
    netLiq: nav,
    cashUsd,
    investedUsd: invested,
    cash,
    positions: pos,
    margin: { init: fin(summary?.initial_margin), maint: fin(summary?.maintenance_margin), buyingPower: fin(summary?.buying_power), leverage: fin(summary?.leverage) }, // prettier-ignore
    perf: acct ? { start: acct.start ?? null, end: acct.end ?? null, updated: acct.last_successful_update ?? null, measure: perf.portfolio_measure ?? null } : null, // prettier-ignore
    missing,
  };
}

/** Mesmas regras de pendulo_custody_apply, no app/robô antes de gravar. Devolve o motivo da recusa ou null. */
export function checkCustody(s) {
  if (!s || !Array.isArray(s.positions)) return "leitura sem a lista de posições";
  if (fin(s.netLiq) == null || s.netLiq < 0 || fin(s.cashUsd) == null)
    return "sem patrimônio ou caixa";
  if (!Date.parse(s.asOf ?? "")) return "sem data";
  const syms = s.positions.map((p) => p.sym);
  if (
    s.positions.some(
      (p) => !/^[A-Z0-9^][A-Z0-9.=^ -]{0,20}$/.test(p.sym ?? "") || !p.qty || fin(p.value) == null,
    )
  )
    return "posição com campo inválido";
  if (new Set(syms).size !== syms.length) return "ticker repetido";
  const inv = s.positions.reduce((a, p) => a + p.value, 0);
  if (Math.abs(inv + s.cashUsd - s.netLiq) > Math.max(1, s.netLiq * 0.01))
    return `caixa (${s.cashUsd}) + posições (${inv}) não bate com o patrimônio (${s.netLiq})`;
  return null;
}

const H = 3600 * 1000;
/** Horas úteis desde t (sábado e domingo não contam): leitura parada no fim de semana não é atraso. */
export function weekdayHours(from, to) {
  if (!(to > from)) return 0;
  let ms = 0;
  for (let t = from; t < to;) {
    const d = new Date(t);
    const next = Math.min(to, Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1));
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) ms += next - t;
    t = next;
  }
  return ms / H;
}

/**
 * Saúde da troca de dados de uma custódia. row = linha de pendulo_custody no formato do app.
 * ok: leitura boa nas últimas 8 h úteis (a rotina lê 5x por dia útil); late: até 30 h úteis; down: mais que isso
 * ou nunca leu; failing: 3+ tentativas seguidas sem foto. `missing` = campos que a última foto não trouxe.
 */
export function custodyHealth(row, now = Date.now()) {
  const lastOk = Date.parse(row?.lastOkAt ?? row?.asOf ?? "");
  const lastTry = Date.parse(row?.lastAttemptAt ?? "");
  const hours = Number.isFinite(lastOk) ? weekdayHours(lastOk, now) : Infinity;
  const fails = row?.failCount ?? 0;
  const level = !Number.isFinite(lastOk) || hours > 30 ? "down" : fails >= 3 ? "failing" : hours > 8 ? "late" : "ok"; // prettier-ignore
  return {
    level,
    lastOk: Number.isFinite(lastOk) ? new Date(lastOk) : null,
    lastTry: Number.isFinite(lastTry) ? new Date(lastTry) : null,
    hours,
    fails,
    error: row?.status !== "ok" ? row?.statusDetail || null : null,
    missing: row?.missing ?? [],
  };
}

/**
 * Exterior consolidado: BTG (posições ao vivo de brokerView) + custódias de pendulo_custody (reprecificadas pelo
 * preço ao vivo, se houver). live = { SYM: { price } }. Custódia com patrimônio zero e sem posição não aparece.
 * exposure = um item por ativo, somando as custódias (by = { BTG: valor, IBKR: valor }).
 */
export function offshoreCustodies({ btg = null, rows = [], live = {}, now = Date.now() } = {}) {
  const list = [];
  if (btg) {
    const pos = (btg.positions ?? []).map((p) => ({ sym: p.sym, qty: p.qty, price: p.price, value: p.value ?? 0, cost: p.cost ?? null })); // prettier-ignore
    list.push({ key: "BTG", name: CUSTODY_NAME.BTG, cash: btg.cashUsd ?? 0, positions: pos, asOf: btg.asOf ?? null, health: null }); // prettier-ignore
  }
  for (const r of rows) {
    const s = r?.snap;
    if (!s || !Array.isArray(s.positions)) {
      if (r?.broker) list.push({ key: r.broker, name: CUSTODY_NAME[r.broker] ?? r.broker, cash: 0, positions: [], asOf: null, health: custodyHealth(r, now), empty: true }); // prettier-ignore
      continue;
    }
    const pos = s.positions.map((p) => {
      const lp = fin(live[p.sym]?.price);
      const price = lp > 0 ? lp : p.price;
      return { sym: p.sym, qty: p.qty, price, value: lp > 0 && p.qty ? p.qty * lp : (p.value ?? 0), cost: p.cost ?? null }; // prettier-ignore
    });
    list.push({ key: r.broker, name: CUSTODY_NAME[r.broker] ?? r.broker, cash: fin(s.cashUsd) ?? 0, positions: pos, asOf: r.asOf ? new Date(r.asOf) : null, health: custodyHealth(r, now) }); // prettier-ignore
  }
  for (const c of list) {
    c.invested = c.positions.reduce((a, p) => a + (p.value ?? 0), 0);
    c.total = c.invested + c.cash;
  }
  const shown = list.filter((c) => Math.abs(c.total) >= 0.005 || c.positions.length);
  const total = shown.reduce((a, c) => a + c.total, 0);
  for (const c of shown) c.weight = total > 0 ? c.total / total : null;
  const bySym = new Map();
  for (const c of shown)
    for (const p of c.positions) {
      const e = bySym.get(p.sym) ?? { sym: p.sym, value: 0, by: {} };
      e.value += p.value ?? 0;
      e.by[c.key] = (e.by[c.key] ?? 0) + (p.value ?? 0);
      bySym.set(p.sym, e);
    }
  const exposure = [...bySym.values()].sort((a, b) => b.value - a.value);
  for (const e of exposure) e.weight = total > 0 ? e.value / total : null;
  const cash = shown.reduce((a, c) => a + c.cash, 0);
  return {
    custodies: shown,
    // custódias que existem mas estão sem nada (não aparecem no consolidado, só na saúde)
    hidden: list.filter((c) => !shown.includes(c)),
    total,
    cash,
    invested: total - cash,
    exposure,
    multi: shown.length > 1,
  };
}
