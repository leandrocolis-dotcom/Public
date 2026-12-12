// Aba IFR (antes Carteira › Alocação; tabelas desde 10/12/2026): a estratégia única de controle da carteira do exterior (BTG). Motor puro em
// assets/alloc-engine.js (exposição-alvo, 3 estágios de redução, stop de catástrofe GTC, conciliação pelas fotos).
// O app NÃO envia ordens: mostra o que digitar no BTG, em que ordem, e confere depois pela foto.
// Estado em localStorage "pendulo.alloc" (cfg, peakEq, regime, ign, "a.SYM"), sincronizado campo a campo.
import { advance, freshAsset, params, reconcile, runAlloc, userAction } from "./alloc-engine.js";
import { barsKey, useBars } from "./bars-hub.js";
import { liveQuote } from "./quote-hub.js";
import { withManual } from "./btg.js";
import { leverOf } from "./exposure.js";
import { esc, num, plainNum } from "./format.js";
import { nameTip } from "./info-tips.js";
import { parseHistCsv } from "./hist-csv.js";
import { bookStatus } from "./alloc-ladder.js";
import { fin } from "./num-util.js";
import { nyClock, usSession } from "./sessions.js";
import { osNotify } from "./signal-center.js";
import { hooks, state } from "./state.js";
import { rsiTableHtml } from "./rsi-view.js";
import { suggestStop } from "./ifr-stop.js";
import { initGrid, gridHtml } from "./data-grid.js";

export const ALLOC_KEY = "pendulo.alloc";

// ───────── texto do balão da perda máxima ─────────
export const TIP = {
  loss: "Perda máxima do principal: quanto do que você pagou (quantidade × preço médio) aceita perder na posição, já com corretagem e taxas. O hard stop fica no mais alto entre este limite e a catástrofe (5 ATR). Como ler: 15% numa posição de US$ 6.000 = no máximo ~US$ 900 se o stop executar no preço. Em ETF alavancado, menos que ~1 ATR do preço sai por ruído: a sugestão por ativo é 1,5 ATR. O que fazer: ajuste para a carteira toda ou só para a posição (vazio = o da carteira).",
};

// ───────── armazenamento ─────────
export function loadAlloc() {
  try {
    return JSON.parse(localStorage.getItem(ALLOC_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
function saveAlloc(s) {
  try {
    localStorage.setItem(ALLOC_KEY, JSON.stringify(s));
  } catch {
    /* sem armazenamento: segue só na tela */
  }
}

// ───────── dados: diário (data/hist), 60 min do pregão, patrimônio ─────────
const daily = (state.allocDaily ??= {});
function loadDaily(syms) {
  for (const s of syms) {
    if (!s || s in daily || /[\^=]/.test(s)) continue;
    daily[s] = null;
    fetch(`data/hist/${encodeURIComponent(s)}.csv`)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((t) => (daily[s] = parseHistCsv(t)))
      .catch(() => (daily[s] = []))
      .finally(() => hooks.render());
  }
}
/** Fechamentos de 60 min já FECHADOS (a barra em formação fica de fora). */
function hourCloses(syms, now) {
  const out = {};
  for (let k = 0; k < syms.length; k += 40) {
    const e = useBars(barsKey({ symbols: syms.slice(k, k + 40), win: "hour" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
    for (const [s, b] of Object.entries(e?.data?.series ?? {})) {
      const t = b.t ?? [];
      const c = b.c ?? [];
      out[s] = c.filter((x, i) => x > 0 && (t[i] ?? 0) + 3600 <= now / 1000);
    }
  }
  return out;
}
const offshore = (s) => !/\.SA$|[\^=]/.test(s);
function cashNow() {
  const b = withManual(state.broker, state.portfolio?.holdings, state.portfolio?.manual);
  const c = b?.summary?.offshore?.cashUsd;
  return fin(c) ? c : 0;
}

/** Monta a entrada do motor e roda. Não grava nada. */
function compute(store, now = Date.now()) {
  const P = params(store.cfg?.params);
  const live = (state.valuation?.rows ?? []).filter((r) => offshore(r.sym) && r.qty > 0 && fin(r.price)); // prettier-ignore
  // regra de volta ligada: ativos já vendidos pelos estágios seguem vigiados (posição 0) para a recompra
  const held = new Set(live.map((r) => r.sym));
  const gone = P.recompose
    ? Object.keys(store)
        .filter((k) => k.startsWith("a.") && !held.has(k.slice(2)) && store[k]?.reduced > 0)
        .map((k) => k.slice(2))
    : [];
  loadDaily(gone);
  const exited = gone
    .map((sym) => {
      const price = liveQuote(sym)?.p ?? daily[sym]?.at(-1)?.c;
      return fin(price) ? { sym, name: null, qty: 0, price, value: 0 } : null;
    })
    .filter(Boolean);
  const rows = [...live, ...exited];
  if (!rows.length) return null;
  const meta = Object.fromEntries(rows.map((r) => [r.sym, leverOf(r.sym, r.name)]));
  const benches = [...new Set(rows.map((r) => meta[r.sym].under).filter(Boolean))];
  loadDaily([...rows.map((r) => r.sym), ...benches, P.regimeSym]);
  const h60 = hourCloses(
    rows.map((r) => r.sym),
    now,
  );
  const cash = cashNow();
  const equity = rows.reduce((a, r) => a + r.value, 0) + cash;
  const loading = rows.some((r) => daily[r.sym] == null);
  const positions = rows.map((r) => {
    const m = meta[r.sym];
    const under = m.under && m.under !== r.sym ? m.under : null;
    return {
      sym: r.sym,
      name: r.name,
      qty: r.qty,
      avg: r.avg,
      price: r.price,
      value: r.value,
      daily: daily[r.sym] ?? [],
      h60: h60[r.sym] ?? [],
      bench:
        under && daily[under]?.length ? { sym: under, closes: daily[under].map((x) => x.c) } : null,
      inverse: m.type === -1,
      st:
        store[`a.${r.sym}`] ?? freshAsset(r.qty, r.price, now, daily[r.sym]?.at(-1)?.date ?? null),
    };
  });
  const levers = Object.fromEntries(rows.map((r) => [r.sym, (meta[r.sym].L ?? 1) * (meta[r.sym].type ?? 1)])); // prettier-ignore
  const peakEquity = Math.max(store.peakEq ?? 0, equity);
  const regular = usSession(now) === "open";
  const res = runAlloc({
    positions,
    equity,
    cash,
    history: state.history,
    regimeCloses: (daily[P.regimeSym] ?? []).map((x) => x.c),
    regimePrev: store.regime ?? null,
    peakEquity,
    now,
    regular,
    levers,
    params: store.cfg?.params,
  });
  return { ...res, positions, equity, cash, peakEquity, regular, loading, now };
}

// ───────── rastreador: conciliação pelas fotos, níveis que só sobem, avisos ─────────
let lastTrack = 0;
let lastQtyKey = "";
export function trackAlloc(now = Date.now()) {
  const qtyKey = (state.valuation?.rows ?? []).map((r) => `${r.sym}:${r.qty}`).join();
  if (now - lastTrack < 30_000 && qtyKey === lastQtyKey) return;
  lastTrack = now;
  lastQtyKey = qtyKey;
  const store = loadAlloc();
  const out = compute(store, now);
  if (!out || out.loading) {
    lastTrack = 0; // histórico ainda chegando: tenta de novo na próxima avaliação
    return;
  }
  const today = nyClock(now).date;
  const held = new Set(out.positions.map((p) => p.sym));
  for (const p of out.positions) {
    let st = store[`a.${p.sym}`] ?? p.st;
    st = reconcile(st, p.qty, now, today, p.price);
    const ev = out.rows.find((r) => r.sym === p.sym);
    st = advance(st, ev, now);
    store[`a.${p.sym}`] = st;
  }
  // posição zerada: concilia; se saiu pelos estágios, segue vigiada 90 dias (regra de volta), senão encerra
  for (const k of Object.keys(store)) {
    if (!k.startsWith("a.") || held.has(k.slice(2))) continue;
    const st = reconcile(store[k], 0, now, today);
    const last = st.log?.at(-1)?.at ?? st.refAt ?? 0;
    if (st.reduced > 0 && now - last < 90 * 864e5) store[k] = st;
    else delete store[k];
  }
  store.peakEq = out.peakEquity;
  if (out.exp.reg) store.regime = { above: out.exp.reg.above, at: now };
  // aviso no sistema: conferir stop e emergência (uma vez por ativo e dia)
  store.told ??= {};
  for (const a of out.actions.filter((x) =>
    ["verificar", "emergencia", "semprotecao", "limite", "colocarstop"].includes(x.kind),
  )) {
    const key = `${today}|${a.sym}|${a.kind}`;
    if (store.told[key]) continue;
    store.told[key] = now;
    const ttl = { emergencia: "⚠ Emergência", verificar: "🔎 Conferir stop", limite: "⛔ Limite de perda", colocarstop: "🛡 Sem stop no BTG" }[a.kind] ?? "🛡 Sem proteção"; // prettier-ignore
    osNotify(`${ttl}: ${a.sym}`, a.why, "./?tab=alloc", { urgent: a.kind !== "colocarstop" });
  }
  for (const k of Object.keys(store.told)) if (!k.startsWith(today)) delete store.told[k];
  saveAlloc(store);
}

// ───────── desenho: aba IFR = tabela do IFR inteligente + tabela de stops (10/12/2026, pedido do usuário) ─────────
const usd = (x, d = 2) => (fin(x) ? `${x < 0 ? "−" : ""}US$ ${num(Math.abs(x), d)}` : "–");
const pc = (x, d = 1) => (fin(x) ? `${num(x * 100, d)}%` : "–");
const copy = (v, what, d = 2) =>
  `<button class="al-copy" data-action="copy-num" data-copy="${esc(plainNum(v, d))}" title="Copiar ${esc(what)}" aria-label="Copiar ${esc(what)}">⧉</button>`; // prettier-ignore
const dist = (price, lvl) => (fin(lvl) && price > 0 ? pc(lvl / price - 1) : "–");
const pctOf = (a, b) => (fin(a) && fin(b) && b > 0 ? pc(a / b - 1) : "–");
const on = (x) => x && ["ativo", "cruzou"].includes(x.state);

/** Caixa "na corretora": marcada = a ordem está no BTG (registra no livro do app); desmarcar = saiu do BTG. */
const ckBox = (sym, data, qty, px, checked, label, tone, tip) =>
  `<label class="st-ck ${tone}" title="${esc(tip)}"><input type="checkbox" data-alloc-ck data-asym="${esc(sym)}" ${data} data-qty="${qty}" data-px="${px}"${checked ? " checked" : ""}><span>${label}</span></label>`; // prettier-ignore

/** Célula de uma ordem da escada, numa linha: "N @ US$ x  −y%  ☐ na corretora". Detalhes no balão. */
function orderCell(sym, t, cur, price, tol, data, extra = "") {
  const stt = bookStatus(cur, t, price, tol);
  const mine = ["ok", "cancelar", "conferir"].includes(stt);
  const px = mine ? cur.price : t.price;
  const qty = mine && stt !== "ok" ? cur.qty : t.qty;
  const gain = fin(t.gain) ? ` · garante ${t.gain < 0 ? "" : "+"}${usd(t.gain, 0)} sobre o preço médio` : ""; // prettier-ignore
  const base = `Venda stop de ${num(qty, 0)} ações em ${usd(px)} (${dist(price, px)} do preço)${gain}.${extra ? ` ${extra}` : ""}`; // prettier-ignore
  const box = {
    ok: [
      true,
      "na corretora",
      "up",
      `${base} Já está na corretora. Desmarque se executou ou você cancelou.`,
    ],
    digitar: [false, "na corretora", "wait", `${base} Marque quando colocar no BTG.`],
    trocar: [false, "subir", "wait", `${base} Cancele no BTG a de ${cur ? `${num(cur.qty, 0)} × ${usd(cur.price)}` : "antes"}, coloque esta e marque.`], // prettier-ignore
    conferir: [
      true,
      "conferir",
      "down",
      `${base} O preço passou do stop: confira no BTG se executou e desmarque.`,
    ],
    cancelar: [true, "cancelar", "down", `${base} Não vale mais: cancele no BTG e desmarque.`],
  }[stt] ?? [false, "–", "dim", base];
  const html = `<div class="st-c st-${stt}" title="${esc(box[3])}"><span class="st-o"><b>${num(qty, 0)}</b>${copy(qty, `quantidade de ${sym}`, 0)}@ <b>${usd(px)}</b>${copy(px, `disparo de ${sym}`, 2)}<small class="dim">${dist(price, px)}</small></span>${ckBox(sym, data, stt === "trocar" ? t.qty : qty, stt === "trocar" ? t.price : px, box[0], box[1], box[2], box[3])}</div>`; // prettier-ignore
  return { stt, html };
}

/** Células da linha de uma posição (degraus, hard stop, comprar mais, situação). Pura sobre a linha do motor. */
export function stopCells(r, o) {
  const L = r.ladder;
  if (!L) return null;
  const tol = (o.params?.stopStep ?? 0.5) * r.atr;
  let todo = 0;
  const steps = L.steps.map((s) => {
    const cur = r.st.lad?.[s.n] ?? null;
    const data = `data-n="${s.n}"`;
    if (!s.armed) {
      if (cur) {
        todo++;
        return orderCell(r.sym, { qty: 0 }, cur, r.price, tol, data).html;
      }
      const why = s.qty <= 0 ? ["pequena", "Posição pequena para este degrau."] : !fin(L.avg) ? ["sem PM", "Sem preço médio: tudo no hard stop."] : s.armAt ? [`arma em ${usd(s.armAt)}`, `Arma quando o preço passar de ${usd(s.armAt)} (${pctOf(s.armAt, r.price)}); até lá ${num(s.qty, 0)} ações ficam no hard stop.`] : ["–", "Abaixo do hard stop."]; // prettier-ignore
      if (s.armAt && s.qty > 0 && fin(s.be))
        return `<div class="st-c st-wait" title="${esc(why[1] + ` Quando armar: venda stop de ${num(s.qty, 0)} em ~${usd(s.be)} (disparo no preço médio + custos; depois sobe com a máxima).`)}"><span class="st-o dim"><b>${num(s.qty, 0)}</b>${copy(s.qty, `quantidade de ${r.sym}`, 0)}@ <b>${usd(s.be)}</b>${copy(s.be, `disparo de ${r.sym}`, 2)}</span><small class="wait">arma ≥ ${usd(s.armAt)}</small></div>`; // prettier-ignore
      return `<div class="st-c dim" title="${esc(why[1])}"><small>${why[0]}</small></div>`;
    }
    if (s.passed && !cur) {
      todo++;
      return `<div class="st-c wait" title="${esc(`O preço já está abaixo do degrau (${usd(s.price)}): um stop dispararia na hora. Venda ${num(s.qty, 0)} com ordem limitada perto de ${usd(r.price)}.`)}"><span class="st-o"><b>${num(s.qty, 0)}</b>${copy(s.qty, `quantidade de ${r.sym}`, 0)}limitada ~<b>${usd(r.price)}</b></span></div>`; // prettier-ignore
    }
    const x = orderCell(r.sym, s, cur, r.price, tol, data);
    if (x.stt !== "ok") todo++;
    return x.html;
  });
  const ls = r.loss ?? {};
  const hardWhy = fin(ls.stop) && ls.stop >= r.lv.cat ? `Hard stop = limite de perda de ${pc(ls.L, 0)} do principal.` : `Hard stop = ${plainNum(o.params?.kcat ?? 5, 2)} ATR abaixo da máxima.`; // prettier-ignore
  const rescue = o.actions?.find((a) => a.sym === r.sym && a.rescue)?.rescue;
  let hard;
  if (ls.breached && L.hard.qty > 0) {
    todo++;
    hard = rescue
      ? `<div class="st-c st-conferir" title="${esc(`Limite de perda atingido: zere agora ou use o stop de resgate de ${num(rescue.qty, 0)} em ${usd(rescue.price)}.`)}"><span class="st-o down"><b>${num(rescue.qty, 0)}</b>${copy(rescue.qty, `quantidade de ${r.sym}`, 0)}@ <b>${usd(rescue.price)}</b>${copy(rescue.price, `resgate de ${r.sym}`, 2)}</span><label class="st-ck down"><input type="checkbox" data-alloc-ck="rescue" data-asym="${esc(r.sym)}" data-qty="${rescue.qty}" data-px="${rescue.price}" data-base="${rescue.base}"><span>resgate</span></label></div>` // prettier-ignore
      : '<div class="st-c down" title="Limite de perda atingido: zere a posição."><b>zerar</b></div>';
  } else {
    const cur = on(r.st.stop) ? r.st.stop : null;
    const tight = L.hard.tight ? "⚠ A menos de 1 ATR: o ruído pode disparar." : "";
    const x = orderCell(r.sym, { ...L.hard }, cur, r.price, tol, 'data-n="hard"', `${hardWhy} ${tight}`.trim()); // prettier-ignore
    if (L.hard.qty > 0 || x.stt === "cancelar") {
      hard = tight ? x.html.replace('<small class="dim">', '<small class="wait">⚠ ') : x.html;
      if (x.stt !== "ok") todo++;
    } else hard = `<div class="st-c dim" title="Sem quantidade: os degraus cobrem a posição."><small>degraus cobrem</small></div>`; // prettier-ignore
  }
  const ad = r.add;
  const add = !ad
    ? '<span class="dim">–</span>'
    : ad.ok
      ? `<div class="st-c" title="${esc(`Compra limitada ${ad.now ? "no preço de agora" : `no recuo de ${plainNum(o.params?.addK ?? 1, 2)} ATR`}${fin(ad.newAvg) ? `; PM novo ${usd(ad.newAvg)}` : ""}.`)}"><span class="st-o"><b>${num(ad.qty, 0)}</b>${copy(ad.qty, `quantidade de compra de ${r.sym}`, 0)}@ <b>${usd(ad.price)}</b>${copy(ad.price, `limite de compra de ${r.sym}`, 2)}</span></div>` // prettier-ignore
      : `<div class="st-c dim" title="${esc(`Não agora: ${ad.why.join(", ")}.`)}"><small>não agora</small></div>`;
  // situação = só a escada de stops (os estágios S1/S2/S3 da antiga Alocação saíram da tela em 10/12/2026)
  const noBook = !on(r.st.stop) && !Object.values(r.st.lad ?? {}).some(on);
  const whole = Math.floor(r.qty + 1e-9) >= 1;
  const breached = !!ls.breached && L.hard.qty > 0;
  const sit = breached
    ? '<b class="down" title="Limite de perda atingido: zere ou use o stop de resgate">⛔ Limite</b>'
    : noBook
      ? whole ? '<b class="down" title="Nenhuma ordem marcada como na corretora: coloque pelo menos o hard stop">Sem stop</b>' : '<span class="dim" title="Fração: o BTG não aceita stop">fração</span>' // prettier-ignore
      : todo
        ? `<b class="wait" title="Ordens para colocar, subir ou conferir no BTG">${todo} a ajustar</b>`
        : '<b class="up" title="Todas as ordens na corretora">✓ ok</b>';
  const rank = breached ? 0 : noBook && whole ? 1 : todo ? 2 : 3;
  return { d1: steps[0], d2: steps[1], d3: steps[2], hard, add, sit, todo, rank, ls };
}

/** Colunas da tabela de stops (a 1ª, o ativo, fica fixa). */
export const STOP_COLS = [
  { id: "sym", th: "Ativo", val: (x) => x.id, td: (x) => `<button class="dg-tk" data-sym="${esc(x.id)}" title="Abrir o gráfico">${esc(x.id)}</button><button class="al-copy" data-action="copy-num" data-copy="${esc(x.id)}" title="Copiar ticker" aria-label="Copiar ticker ${esc(x.id)}">⧉</button>${nameTip(x.r.name)}` }, // prettier-ignore
  { id: "sit", th: "Situação", val: (x) => x.c?.rank ?? 9, td: (x) => `<div class="st-sit">${x.c?.sit ?? '<span class="dim">carregando…</span>'}</div>` }, // prettier-ignore
  {
    id: "qty",
    th: "Qtd",
    num: true,
    val: (x) => x.r.qty,
    td: (x) => num(x.r.qty, x.r.qty % 1 ? 3 : 0),
  },
  { id: "px", th: "Preço", num: true, val: (x) => x.r.price, td: (x) => usd(x.r.price) },
  { id: "pm", th: "PM", num: true, tip: "Preço médio e o resultado da posição contra ele.", val: (x) => (fin(x.r.ladder?.avg) && x.r.ladder.avg > 0 ? x.r.price / x.r.ladder.avg - 1 : null), td: (x) => (fin(x.r.ladder?.avg) ? `${usd(x.r.ladder.avg)} <small class="${x.r.price >= x.r.ladder.avg ? "up" : "down"}">${pctOf(x.r.price, x.r.ladder.avg)}</small>` : "–") }, // prettier-ignore
  { id: "loss", th: "Perda máx.", tip: TIP.loss, val: (x) => x.c?.ls?.L ?? null, td: (x) => `<label class="st-loss"><input type="number" min="1" max="90" step="1" inputmode="decimal" data-alloc-loss data-asym="${esc(x.id)}" value="${esc(plainNum((x.c?.ls?.own ? x.c.ls.L : (x.o.params?.lossMax ?? 0.15)) * 100, 1))}"${x.c?.ls?.own ? "" : ' class="st-def" title="Padrão da carteira: toque para mudar só nesta posição"'} aria-label="Perda máxima do principal de ${esc(x.id)} em %">%</label>` }, // prettier-ignore
  { id: "d1", th: "Degrau 1", tip: "Venda stop: 20% da posição a 1,5 ATR da máxima. Só arma com lucro sobre o preço médio + custos.", td: (x) => x.c?.d1 ?? "–" }, // prettier-ignore
  { id: "d2", th: "Degrau 2", tip: "Venda stop: 30% da posição a 2,5 ATR da máxima.", td: (x) => x.c?.d2 ?? "–" }, // prettier-ignore
  { id: "d3", th: "Degrau 3", tip: "Venda stop: 50% da posição a 3,5 ATR da máxima.", td: (x) => x.c?.d3 ?? "–" }, // prettier-ignore
  { id: "hard", th: "Hard stop", tip: "Stop de catástrofe para o que não está nos degraus: o mais alto entre o limite de perda do principal e 5 ATR da máxima.", td: (x) => x.c?.hard ?? "–" }, // prettier-ignore
  { id: "dt", th: "Stop day trade", tip: "Stop móvel pela intensidade do IFR (em teste): k × ATR de 5 min abaixo da máxima da sessão; tendência forte = 2,5, normal = 2, cansando = 1,25, força contra = 1, exaustão/reversão = 0,75. Backtest de 60 pregões (docs/ESTUDO-IFR-NOTA.md) não mostrou vantagem sobre o stop fixo: use como referência, não como regra.", val: (x) => dtStop(x)?.stop ?? null, td: (x) => { const s = dtStop(x); if (s?.passed) return `<div class="st-c wait" title="${esc(`O preço (${usd(x.r.price)}) já caiu abaixo do stop pela intensidade (${usd(s.stop)}, ${s.k} ATR abaixo da máxima da sessão ${usd(s.hi)}): para day trade, a saída seria agora, com ordem limitada perto do preço.`)}"><small class="wait">abaixo do stop ${usd(s.stop)}</small></div>`; return s ? `<div class="st-c" title="${esc(`${s.why}. Máxima da sessão ${usd(s.hi)}, ${s.k} ATR de 5 min. Mudar na corretora = cancelar e enviar de novo.`)}"><span class="st-o"><b>${usd(s.stop)}</b>${copy(s.stop, `stop day trade de ${x.id}`, 2)}</span><small class="${s.k <= 1 ? "down" : s.k >= 2.5 ? "up" : "dim"}">${s.k} ATR · ${pctOf(s.stop, x.r.price)}</small></div>` : '<span class="dim">–</span>'; } }, // prettier-ignore
  { id: "add", th: "Comprar mais", hide: true, tip: "Compra limitada no recuo, só com tendência sã, folga de exposição e caixa.", td: (x) => x.c?.add ?? "–" }, // prettier-ignore
];

/** Tabela "Stops": uma linha por posição do exterior, degraus como colunas. */
/** Stop de day trade sugerido pela intensidade do IFR (state.rsiStop, gravado pela tabela do IFR). */
function dtStop(x) {
  const z = state.rsiStop?.[x.id];
  if (!z?.atr) return null;
  const s = suggestStop({ high: z.hi, atr: z.atr, read: z.read, st: z.st });
  return s ? { ...s, hi: z.hi, passed: fin(x.r.price) && s.stop >= x.r.price } : null;
}

export function stopsHtml(o) {
  const rows = o.rows
    .filter((r) => r.qty > 0)
    .map((r) => ({ id: r.sym, r, o, c: stopCells(r, o) }));
  rows.sort((a, b) => (a.c?.rank ?? 9) - (b.c?.rank ?? 9));
  const lossAll = `<label class="st-loss">Perda máx. do principal (carteira) <input type="number" min="1" max="90" step="1" inputmode="decimal" data-alloc-par="lossMax" value="${esc(plainNum((o.params?.lossMax ?? 0.15) * 100, 1))}">%</label>`; // prettier-ignore
  return `<section class="card ifr-sec" data-keep><header class="ifr-h"><h3>Stops</h3><span class="dim">venda stop · quantidade inteira · marque ☑ quando a ordem estiver na corretora</span></header>
    ${gridHtml({ key: "stops", cols: STOP_COLS, rows, tools: lossAll, empty: "Sem posições do exterior." })}</section>`; // prettier-ignore
}

export function viewAlloc() {
  const store = loadAlloc();
  const now = Date.now();
  const o = compute(store, now);
  const dateOf = state.broker?.summary?.offshore?.positionsAsOf ?? state.broker?.asOf;
  const stops = o
    ? stopsHtml(o)
    : `<section class="card ifr-sec"><h3>Stops</h3><p class="dim">${state.portfolio ? "Sem posições do exterior com preço. Atualize o BTG na Carteira › Posições." : "Importe a carteira ou atualize o BTG (Carteira › Posições) para ver os stops."}</p></section>`; // prettier-ignore
  return `<section class="al ifr">
    ${rsiTableHtml(now)}
    ${stops}
    <p class="al-foot dim" data-keep>${o?.regular ? "Preços ao vivo do pregão" : "Preços fora do pregão (pré/pós ou último fechamento)"}${dateOf ? ` · foto do BTG ${esc(new Date(dateOf).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}` : ""}. O app não envia ordens: você digita no BTG. Stop não garante o preço (em gap executa pior).</p>
  </section>`; // prettier-ignore
}

if (typeof document !== "undefined") initGrid({ stops: STOP_COLS });

// ───────── interações ─────────
function mutate(sym, fn) {
  const store = loadAlloc();
  const st = store[`a.${sym}`] ?? compute(store)?.positions.find((p) => p.sym === sym)?.st;
  if (!st) return;
  store[`a.${sym}`] = fn(st, store);
  saveAlloc(store);
  lastTrack = 0;
  hooks.render();
}
export function initAlloc() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-alloc]");
    if (!b) return;
    const sym = b.dataset.asym;
    const now = Date.now();
    const date = nyClock(now).date;
    const kind = b.dataset.alloc;
    if (["stop-hit", "stop-ok", "stop-cancel", "drop"].includes(kind))
      return mutate(sym, (st) => userAction(st, kind, {}, now, date));
  });
  document.addEventListener("change", (e) => {
    const ck = e.target.closest?.("input[data-alloc-ck]");
    if (ck) {
      const { asym: sym, n } = ck.dataset;
      const price = Number(ck.dataset.px);
      const qty = Number(ck.dataset.qty);
      const now = Date.now();
      const date = nyClock(now).date;
      if (ck.dataset.allocCk === "rescue") {
        const base = Number(ck.dataset.base);
        if (!ck.checked || !(price > 0) || !(qty > 0) || !(base > 0)) return;
        return mutate(sym, (st) => userAction(st, "rescue", { price, qty, base }, now, date));
      }
      if (!n) return;
      if (!ck.checked) return mutate(sym, (st) => n === "hard" ? userAction(st, "stop-clear", {}, now, date) : userAction(st, "ladder-clear", { n }, now, date)); // prettier-ignore
      if (!(price > 0) || !(qty > 0)) return;
      return mutate(sym, (st) => n === "hard" ? userAction(st, "stop-set", { price, qty }, now, date) : userAction(st, "ladder-set", { n, price, qty }, now, date)); // prettier-ignore
    }
    const lf = e.target.closest?.("input[data-alloc-loss]");
    if (lf) {
      const x = Number(lf.value);
      const def = (loadAlloc().cfg?.params?.lossMax ?? 0.15) * 100; // igual ao padrão da carteira = volta a seguir o padrão
      return mutate(lf.dataset.asym, (st) => userAction(st, "loss-set", { L: lf.value === "" || !fin(x) || Math.abs(x - def) < 1e-9 ? null : x / 100 })); // prettier-ignore
    }
    const t = e.target.closest?.("input[data-alloc-par]");
    if (!t) return;
    const k = t.dataset.allocPar;
    const s = loadAlloc();
    const par = { ...(s.cfg?.params ?? {}) };
    const x = Number(t.value);
    const mul = k === "lossMax" ? 100 : 1; // % na tela
    if (t.value === "" || !fin(x) || x <= 0) delete par[k];
    else par[k] = x / mul;
    s.cfg = { ...(s.cfg ?? {}), params: par };
    saveAlloc(s);
    lastTrack = 0;
    hooks.render();
  });
}
