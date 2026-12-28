// Confere a leitura do BTG antes de gravar (puro, testado). Os números passam por um modelo de linguagem,
// então cada posição é recalculada e os totais precisam fechar; qualquer divergência recusa a foto inteira.
const n = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const SYM = /^[A-Z0-9][A-Z0-9.-]{0,14}$/;
const DAY = /^\d{4}-\d{2}-\d{2}/;
const MAX_AGE = 24 * 3600 * 1000;
const bad = (why) => ({ ok: false, why });

export function checkSnapshot(raw, now = Date.now()) {
  if (!raw || typeof raw !== "object") return bad("leitura vazia");
  if (raw.unsupported) return bad(`posição não suportada: ${String(raw.unsupported).slice(0, 80)}`);
  const at = Date.parse(raw.asOf);
  if (!Number.isFinite(at) || at > now + 300000 || now - at > MAX_AGE) return bad("data da foto inválida"); // prettier-ignore

  const on = raw.onshore;
  const off = raw.offshore;
  const onTotal = n(on?.total);
  if (onTotal == null || onTotal < 0 || !Array.isArray(on.items)) return bad("conta Brasil incompleta"); // prettier-ignore
  const items = [];
  for (const i of on.items) {
    if (
      n(i?.value) == null ||
      i.value < 0 ||
      typeof i.name !== "string" ||
      !i.name.trim() ||
      !DAY.test(i.date ?? "")
    )
      // prettier-ignore
      return bad("item da conta Brasil inválido");
    const cost = i.cost == null ? null : n(i.cost);
    if (i.cost != null && !(cost >= 0)) return bad("valor aplicado inválido no Brasil");
    // custo 0 com saldo = o BTG ainda não processou o custo (24/12/2026, dia do aporte na previdência), não "nada aplicado"
    const okCost = cost > 0 || (cost === 0 && i.value === 0);
    items.push({ name: i.name.trim().slice(0, 120), value: i.value, date: i.date.slice(0, 10), ...(okCost ? { cost } : {}), ...(okCost && i.costEst === true ? { costEst: true } : {}), ...(n(i.qty) > 0 ? { qty: i.qty } : {}) }); // prettier-ignore
  }
  if (!near(items.reduce((a, i) => a + i.value, 0), onTotal, 1)) return bad("itens do Brasil não fecham com o total"); // prettier-ignore

  const [totalUsd, investedUsd, cashUsd, totalBrl] = [off?.totalUsd, off?.investedUsd, off?.cashUsd, off?.totalBrl].map(n); // prettier-ignore
  if ([totalUsd, investedUsd, cashUsd, totalBrl].some((x) => x == null || x < 0)) return bad("conta internacional incompleta"); // prettier-ignore
  if (!near(investedUsd + cashUsd, totalUsd, 1)) return bad("investido + caixa não fecha com o total"); // prettier-ignore
  // exterior zerado = resposta incompleta do BTG (15/12/2026, 19:55 UTC: veio só a conta Banking vazia, sem a de
  // Investimentos onde estava o caixa de US$ 7,3 mil, e o app apagou a carteira). Recusa: fica a última foto boa.
  if (totalUsd < 1) return bad("exterior zerado (leitura incompleta do BTG)");
  // Desde 26/11/2026 o conector do BTG não traz mais as posições do exterior ativo a ativo (get_offshore_position
  // saiu; get_balances só dá patrimônio, investido e caixa em US$). Foto parcial: Brasil + totais do exterior;
  // as posições ficam as da última foto completa (o banco as carrega, ver pendulo_btg_apply).
  const keep = off?.positions == null && raw.keepPositions === true;
  if (keep) {
    const ptax = n(raw.fx?.ptax);
    if (!(ptax > 0) || !DAY.test(raw.fx?.date ?? "")) return bad("câmbio inválido");
    if (!near(totalUsd * ptax, totalBrl, Math.max(5, totalBrl * 0.02))) return bad("total em reais não fecha com a PTAX"); // prettier-ignore
    return {
      ok: true,
      snap: {
        asOf: new Date(at).toISOString(),
        fx: { ptax, date: raw.fx.date.slice(0, 10) },
        onshore: { total: onTotal, items },
        offshore: {
          totalUsd,
          investedUsd,
          cashUsd,
          totalBrl,
          positions: null,
          positionsStale: true,
        },
      },
    };
  }
  // conta do exterior toda em caixa (15/12/2026: o usuário zerou o SNDQ e a leitura sem "Renda Variável" virava foto
  // parcial que mantinha a carteira antiga): lista vazia vale quando o investido é zero
  if (!Array.isArray(off.positions)) return bad("leitura sem posições");
  if (!off.positions.length && investedUsd > 1) return bad("leitura sem posições");

  const positions = [];
  for (const p of off.positions) {
    const [qty, avg, price, value, cost] = [p?.qty, p?.avg, p?.price, p?.value, p?.cost].map(n);
    if (
      !SYM.test(p?.sym ?? "") ||
      !(qty > 0) ||
      !(avg >= 0) ||
      !(price > 0) ||
      !(value > 0) ||
      !(cost >= 0)
    )
      // prettier-ignore
      return bad("posição com campo inválido");
    if (!near(qty * price, value, Math.max(0.05, value * 0.01))) return bad(`${p.sym}: quantidade × preço não fecha`); // prettier-ignore
    if (!near(qty * avg, cost, Math.max(0.05, cost * 0.01))) return bad(`${p.sym}: quantidade × preço médio não fecha`); // prettier-ignore
    positions.push({ sym: p.sym, qty, avg, price, value, cost });
  }
  if (new Set(positions.map((p) => p.sym)).size !== positions.length) return bad("ticker repetido");
  const sum = positions.reduce((a, p) => a + p.value, 0);
  if (!near(sum, investedUsd, Math.max(1, investedUsd * 0.01))) return bad("posições não fecham com o investido"); // prettier-ignore

  const ptax = n(raw.fx?.ptax);
  if (!(ptax > 0) || !DAY.test(raw.fx?.date ?? "")) return bad("câmbio inválido");
  return {
    ok: true,
    snap: {
      asOf: new Date(at).toISOString(),
      fx: { ptax, date: raw.fx.date.slice(0, 10) },
      onshore: { total: onTotal, items },
      offshore: { totalUsd, investedUsd, cashUsd, totalBrl, positions },
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Montador da foto (01/12/2026): a rotina do Claude só chama o BTG e salva as 3 respostas cruas; este código monta a
// foto COMPLETA (Brasil + exterior ativo a ativo), confere com checkSnapshot e devolve o SQL de gravação. Assim o
// roteiro das rotinas não muda quando o formato muda: basta publicar este arquivo no site.
// Uso: node btg-snapshot.mjs build <uuid> pos.json rf.json fn.json   (saída: SQL, ou "RECUSADA: motivo")
// ---------------------------------------------------------------------------------------------------------------
const day = (d) => {
  const t = Date.parse(d ?? "");
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
};
const issuerName = (s) =>
  String(s ?? "")
    .replace(/\s+S\.?\/?\s?A\.?$/i, "")
    .trim();
const rateLabel = (fi) => {
  const idx = String(fi.referenceIndexName ?? "").toUpperCase();
  if (idx === "CDI") return `CDI ${fi.yieldToMaturity ?? fi.yield}%`;
  if (idx === "PRE") return `PRE ${fi.yieldToMaturity ?? fi.yield}%`;
  return String(fi.indexYieldRate ?? "").replace(/\s+/g, "");
};
const sumBy = (xs, f) => xs.reduce((a, x) => a + (n(f(x)) ?? 0), 0);
const r2 = (x) => Math.round(x * 100) / 100;
/** Respostas da MCP podem chegar embrulhadas ({ result }, texto JSON): devolve o objeto. */
export function unwrap(x) {
  let v = x;
  for (let i = 0; i < 3 && v != null; i++) {
    if (typeof v === "string") v = JSON.parse(v);
    else if (v.result != null && v.summary == null && v.marketSummary == null) v = v.result;
    else if (Array.isArray(v.content) && v.content[0]?.text) v = v.content[0].text;
    else break;
  }
  return v;
}

/** pos = get_offshore_position; rf/fn = get_allocations MARKET com includeRF / includeFN. Devolve a foto crua. */
export function buildSnapshot(posIn, rfIn, fnIn, balIn = null) {
  const pos = unwrap(posIn);
  const rf = unwrap(rfIn);
  const fn = unwrap(fnIn);
  // o BTG parou de mandar `id` no bloco (16/12/2026: só "name": "Renda Fixa"); acha pelo id, senão pelo tipo de ativo
  const seg = (a, id, kind) =>
    (a?.summary ?? []).find((s) => s.id === id) ??
    (a?.summary ?? []).find((s) => s?.assets?.[kind]);
  const fis = seg(rf, "RF", "fixedIncomes")?.assets?.fixedIncomes?.items ?? [];
  const funds = seg(fn, "FN", "funds")?.assets?.funds?.items ?? [];
  const items = [];
  for (const fi of fis) {
    const date = day(fi.positionDate) ?? day(rf?.positionDate);
    const acqs = fi.fixedIncomeAcquisitions ?? [];
    if (/T[ÍI]TULO P[ÚU]BLICO/i.test(fi.accountingGroupCode ?? "")) {
      items.push({ name: `${fi.ticker} ${rateLabel(fi)}`, value: fi.grossValue, date, cost: fi.totalInitialInvestment }); // prettier-ignore
      continue;
    }
    const label = (mat) => `${issuerName(fi.issuer)} ${fi.accountingGroupCode} ${rateLabel(fi)} ${day(mat) ?? ""}`.trim(); // prettier-ignore
    if (acqs.length > 1)
      for (const a of acqs)
        items.push({ name: label(a.maturityDate ?? fi.maturityDate), value: a.grossValue, date, cost: a.initialInvestmentValue }); // prettier-ignore
    else items.push({ name: label(fi.maturityDate), value: fi.grossValue, date, cost: fi.totalInitialInvestment }); // prettier-ignore
  }
  for (const f of funds)
    items.push({ name: f.fundName, value: f.grossAssetValue, date: day(f.positionDate) ?? day(fn?.positionDate) }); // prettier-ignore
  // previdência (17/12/2026: o PGBL de ~R$ 1 mil caía na sobra "Saldo em conta"): a rotina pede includeFN +
  // includePREV na mesma chamada; uma linha por fundo do plano (PGBL/VGBL), valor bruto
  const pen = (seg(fn, "PREV", "pension") ?? seg(rf, "PREV", "pension"))?.assets?.pension;
  for (const k of ["pensionInformations", "corporatePensionInformations", "externalPensionInformations"])
    for (const c of pen?.[k] ?? [])
      for (const p of c?.pensionPositions ?? [])
        items.push({ name: `${c.fundType ?? "Previdência"} · ${p.fundName}`, value: p.grossAssetValue, date: day(p.positionDate) ?? day(fn?.positionDate), ...(n(p.assetCostPrice) != null ? { cost: p.assetCostPrice } : {}), ...(n(p.numberOfShares) > 0 ? { qty: p.numberOfShares } : {}) }); // prettier-ignore
  const total = n(rf?.totalAmount) ?? n(fn?.totalAmount);
  // Sobra = total da conta − produtos: valores em trânsito + saldo parado em conta. Com get_balances (4º arquivo,
  // opcional), separa as duas linhas pelo transitAmount; sem ele, uma linha com o nome honesto (01/12/2026: a sobra
  // de R$ 1.454,03 era R$ 1.000 em trânsito + R$ 454,03 de saldo e aparecia toda como "Valores em trânsito").
  const rest = total == null ? 0 : r2(total - sumBy(items, (i) => i.value));
  const date0 = day(rf?.positionDate);
  const balR = balIn == null ? null : unwrap(balIn);
  const tr = n(balR?.investment?.balance?.statementAccount?.transitAmount);
  if (rest > 0.01 && tr != null) {
    const t = Math.min(rest, Math.max(0, tr));
    if (t > 0.01) items.push({ name: "Valores em trânsito", value: r2(t), date: date0 });
    if (rest - t > 0.01) items.push({ name: "Saldo em conta", value: r2(rest - t), date: date0 });
  } else if (rest > 0.01) items.push({ name: "Saldo em conta + valores em trânsito", value: rest, date: date0 }); // prettier-ignore

  const bal = (cur) => (pos?.balances ?? []).find((b) => b.currency === cur)?.totalAmount;
  const markets = pos?.marketSummary?.markets ?? [];
  let eq = null;
  let cashUsd = 0;
  for (const m of markets)
    for (const d of m.detail ?? []) {
      if (d.asset?.offShoreEquities) eq = d.asset.offShoreEquities;
      for (const b of d.asset?.accountBalance ?? []) if (b.currency === "USD") cashUsd += n(b.totalAmount) ?? 0; // prettier-ignore
    }
  const groups = eq?.equityPositions ?? {};
  const positions = [];
  let unsupported = null;
  if ((groups.options?.assets ?? []).length) unsupported = "opções na carteira";
  for (const k of ["etf", "equity", "adr", "reits"])
    for (const a of groups[k]?.assets ?? []) {
      if (a.status && a.status !== "ACTIVE") continue;
      if (a.side && a.side !== "B") unsupported = `posição vendida (${a.symbol})`;
      positions.push({ sym: a.symbol, qty: a.openQty, avg: a.avgPrice, price: a.mktPrice, value: a.marketValue, cost: a.costBasis }); // prettier-ignore
    }
  const ptax = pos?.ptaxPricing;
  return {
    asOf: pos?.consolidateDate,
    unsupported,
    fx: { ptax: ptax?.priceValue, date: day(ptax?.date) },
    onshore: { total, items },
    offshore: {
      totalUsd: bal("USD"),
      investedUsd: eq?.totalMarketValue ?? 0,
      cashUsd: r2(cashUsd),
      totalBrl: bal("BRL"),
      positions,
    },
  };
}

const PLAN = /^(PGBL|VGBL|Previdência) · /;
/**
 * Previdência sem custo informado (28/12/2026): no dia em que um aporte vira cota, o BTG manda assetCostPrice 0 e o app
 * mostrava o saldo inteiro como rendimento. Refaz o custo pelas COTAS, a partir da foto anterior: cota nova = aporte
 * (cotas novas × valor da cota de agora); cota a menos = resgate (custo proporcional). Quando o BTG informa o custo,
 * vale o dele. Fundo novo num plano que já estava na foto = tudo é aporte. Sem base para a conta, fica sem custo
 * (a tela mostra "–"). `costEst` marca o custo refeito. items/prev = onshore.items da foto nova e da anterior.
 */
export function fillPensionCost(items, prev) {
  const old = Array.isArray(prev) ? prev : [];
  const only = (xs, name) => {
    const m = xs.filter((x) => x?.name === name);
    return m.length === 1 ? m[0] : null;
  };
  return (items ?? []).map((i) => {
    const plan = PLAN.exec(i?.name ?? "")?.[0];
    if (!plan || !(i.value > 0) || !(n(i.qty) > 0) || !only(items, i.name)) return i;
    const p = only(old, i.name);
    // entraram cotas e o custo não subiu = o BTG repetiu o custo de antes do aporte (costOld lembra dele na leitura seguinte)
    const base = n(p?.cost) > 0 && n(p.qty) > 0;
    const late = base && i.cost > 0 && ((i.qty > p.qty * 1.000001 && i.cost <= p.cost) || (i.qty >= p.qty && i.cost === p.costOld)); // prettier-ignore
    if (i.cost > 0 && !late) return i;
    const rest = { ...i };
    delete rest.cost;
    if (!old.some((x) => x?.name === i.name))
      return old.some((x) => x?.name?.startsWith(plan)) ? { ...rest, cost: r2(i.value), costEst: true } : rest; // prettier-ignore
    if (!base) return rest;
    const more = i.qty - p.qty;
    const cost = more >= 0 ? p.cost + more * (i.value / i.qty) : p.cost * (i.qty / p.qty);
    return { ...rest, cost: r2(cost), costEst: true, ...(late ? { costOld: i.cost } : {}) };
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Foto pronta → SQL de gravação (dollar-quoting: sem escapar aspas). */
export function snapshotSql(uid, posIn, rfIn, fnIn, now = Date.now(), balIn = null) {
  if (!UUID.test(uid ?? "")) return { ok: false, why: "usuário inválido" };
  let raw;
  try {
    raw = buildSnapshot(posIn, rfIn, fnIn, balIn);
  } catch (e) {
    return { ok: false, why: `resposta do BTG ilegível (${String(e?.message ?? e).slice(0, 80)})` };
  }
  const r = checkSnapshot(raw, now);
  if (!r.ok) return r;
  const json = JSON.stringify(r.snap);
  if (json.includes("$snap$")) return { ok: false, why: "texto inválido na foto" };
  return { ok: true, snap: r.snap, sql: `select public.pendulo_btg_apply('${uid}'::uuid, $snap$${json}$snap$::jsonb);` }; // prettier-ignore
}

/**
 * PTAX de venda do dia útil mais recente (Banco Central, sem chave). Uso na rotina:
 * `node btg-snapshot.mjs ptax` → {"ptax":5.33,"date":"2026-11-26"}. now = hoje (testes).
 */
export async function fetchPtax(now = new Date(), get = fetch) {
  for (let back = 0; back < 8; back++) {
    const d = new Date(now.getTime() - back * 86400000);
    const mdY = `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}-${d.getUTCFullYear()}`; // prettier-ignore
    const url = `https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarDia(dataCotacao=@dataCotacao)?@dataCotacao='${mdY}'&$format=json`; // prettier-ignore
    const r = await get(url).catch(() => null);
    const v = r?.ok ? (await r.json().catch(() => null))?.value?.at(-1) : null;
    if (v?.cotacaoVenda > 0)
      return { ptax: v.cotacaoVenda, date: String(v.dataHoraCotacao).slice(0, 10) };
  }
  return null;
}

if (typeof process !== "undefined" && process.argv?.[2] === "ptax" && import.meta.url === `file://${process.argv[1]}`)
  fetchPtax().then((r) => console.log(JSON.stringify(r))); // prettier-ignore

if (
  typeof process !== "undefined" &&
  process.argv?.[2] === "build" &&
  import.meta.url === `file://${process.argv[1]}`
) {
  const [uid, ...files] = process.argv.slice(3);
  import("node:fs").then(({ readFileSync }) => {
    let r;
    try {
      const [pos, rf, fn, bal] = files.map((f) => readFileSync(f, "utf8"));
      r = snapshotSql(uid, pos, rf, fn, Date.now(), bal ?? null);
    } catch (e) {
      r = { ok: false, why: `arquivo ilegível (${String(e?.message ?? e).slice(0, 80)})` };
    }
    if (r.ok) {
      const o = r.snap.offshore;
      // SQL primeiro: rotinas que juntam stdout e stderr veem "select" no começo (03/12/2026)
      console.log(r.sql);
      console.error(`OK: ${o.positions.length} posições (${o.positions.map((p) => p.sym).join(", ")}), exterior US$ ${o.totalUsd}, Brasil R$ ${r.snap.onshore.total}, asOf ${r.snap.asOf}`); // prettier-ignore
    } else console.log(`RECUSADA: ${r.why}`);
  });
}
