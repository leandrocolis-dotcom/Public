// Carteira › P&L: meta de lucro do dia sobre todo o dinheiro da conta do exterior (posições + caixa), aviso de PARE
// ao bater a meta ou o limite de perda, e o placar de longo prazo (motor puro em assets/pnl.js). Gravado em
// localStorage "pendulo.pnl" (um campo por dia, sincronizado com a nuvem campo a campo: assets/settings-sync.js).
import {
  PNL_KEY,
  dayList,
  dayStatus,
  equityOf,
  longRun,
  pnlCfg,
  prevPhoto,
  updateDay,
} from "./pnl.js";
import { withManual } from "./btg.js";
import { curveCard, initCurve, trackCurve } from "./pnl-curve-view.js";
import { nyClock, sessionInfo } from "./sessions.js";
import { osNotify } from "./signal-center.js";
import { esc, num, pctS, usdS } from "./format.js";
import { hooks, state } from "./state.js";
import { fin, tone } from "./num-util.js";

const usd = (x, d = 2) => (fin(x) ? `${x < 0 ? "−" : ""}US$ ${num(Math.abs(x), d)}` : "–");
const sUsd = (x, d = 2) => usdS(x, d);
const sPct = (x, d = 2) => pctS(x, d);
const brDate = (d) => d.split("-").reverse().join("/");
const hhmm = (ms) => (ms ? nyClock(ms).min : null);
const clock = (ms) => {
  const m = hhmm(ms);
  return m == null ? "" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")} NY`; // prettier-ignore
};

export function loadStore() {
  try {
    return JSON.parse(localStorage.getItem(PNL_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
function saveStore(s) {
  try {
    localStorage.setItem(PNL_KEY, JSON.stringify(s));
  } catch {
    /* aparelho sem armazenamento: segue só na tela */
  }
}

/** Patrimônio do exterior agora (posições ao vivo + caixa da foto do BTG, ou o caixa informado na tela). */
function equityNow(store) {
  const b = withManual(state.broker, state.portfolio?.holdings, state.portfolio?.manual);
  const cashBtg = b?.summary?.offshore?.cashUsd;
  const cash = fin(cashBtg) ? cashBtg : fin(store.cfg?.cash) ? store.cfg.cash : 0;
  return { eq: equityOf(state.valuation, cash), cashFrom: fin(cashBtg) ? "BTG" : fin(store.cfg?.cash) ? "informado" : "sem caixa" }; // prettier-ignore
}

/** Base do dia: carteira do fim do dia anterior ao fechamento oficial + caixa (prevPhoto com cotações). */
function basePhoto(store, date) {
  const { eq } = equityNow(store);
  return prevPhoto(state.brokerDaily, date, { quotes: state.live?.quotes ?? {}, holdings: state.portfolio?.holdings, cash: eq?.cash }); // prettier-ignore
}

let lastSave = 0;
/** Chamado a cada nova avaliação da carteira: grava o dia (no máx. a cada 30 s) e avisa uma vez ao bater. */
export function trackPnl(now = Date.now()) {
  if (!state.valuation) return;
  trackCurve(now); // curva 24 h: grava em qualquer horário, não só em dia de pregão
  const { date } = nyClock(now);
  if (!sessionInfo(date).open) return;
  const store = loadStore();
  const { eq } = equityNow(store);
  if (!eq || !(eq.now > 0)) return;
  const before = store[date];
  const rec = updateDay(before, eq, store.cfg, now, basePhoto(store, date));
  const fresh = (rec.hitAt && !before?.hitAt) || (rec.lossAt && !before?.lossAt);
  if (!fresh && now - lastSave < 30_000 && before) return;
  lastSave = now;
  store[date] = rec;
  saveStore(store);
  if (fresh) {
    const st = dayStatus(rec);
    const hit = rec.hitAt && !before?.hitAt;
    osNotify(
      hit ? "🎯 Meta do dia batida — pare de operar" : "⛔ Limite de perda do dia — pare de operar",
      `P&L ${sUsd(st.pnl)} (${sPct(st.pct)}) sobre ${usd(rec.start, 0)}. ${hit ? "Proteja o lucro: zere ou trave as posições do day trade." : "Pare por hoje para não aumentar a perda."}`, // prettier-ignore
      "./?tab=pnl",
      { urgent: true },
    );
  }
}

/** P&L do exterior de hoje (mesma conta da aba P&L) para o cabeçalho: { pnl, pct, eq } ou null. */
export function pnlHead(now = Date.now()) {
  const store = loadStore();
  const { date } = nyClock(now);
  const { eq } = equityNow(store);
  const open = sessionInfo(date).open;
  const live = open && eq ? updateDay(store[date], eq, pnlCfg(store.cfg), now, basePhoto(store, date)) : store[date]; // prettier-ignore
  const st = dayStatus(live);
  return st && fin(st.pnl)
    ? { pnl: st.pnl, pct: st.pct, eq: live.last, stop: st.state === "perda" }
    : null;
}

function bar(st) {
  // régua de −limite a +meta (limite desligado: a régua desce só até a perda do dia); ponto = P&L agora
  const lo = st.lossOn ? -st.loss : Math.min(-st.target * 0.25, st.pnl);
  const hi = st.target;
  const x = Math.max(0, Math.min(100, ((st.pnl - lo) / (hi - lo)) * 100));
  const zero = ((0 - lo) / (hi - lo)) * 100;
  return `<div class="pnl-bar" role="img" aria-label="${st.lossOn ? "P&L entre o limite de perda e a meta" : "P&L até a meta"}">
    <span class="pnl-zero" style="left:${zero}%"></span>
    <i class="${st.pnl >= 0 ? "up" : "dn"}" style="left:${Math.min(zero, x)}%;width:${Math.abs(x - zero)}%"></i>
    <b style="left:${x}%"></b></div>
    <div class="pnl-scale"><span>${st.lossOn ? `limite −${usd(st.loss, 0)}` : ""}</span><span>0</span><span>meta ${usd(st.target, 0)}</span></div>`; // prettier-ignore
}

function curveSvg(curve, w = 640, h = 160) {
  if (curve.length < 2) return `<p class="dim">A curva aparece a partir do 2º dia gravado.</p>`;
  const v = curve.map((p) => p.v);
  const lo = Math.min(...v, 1);
  const hi = Math.max(...v, 1);
  const X = (i) => 8 + (i / (curve.length - 1)) * (w - 16);
  const Y = (y) => h - 14 - ((y - lo) / (hi - lo || 1)) * (h - 28);
  const path = curve.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(""); // prettier-ignore
  return `<svg viewBox="0 0 ${w} ${h}" class="pnl-curve" role="img" aria-label="Capital base 100 dia a dia">
    <line x1="8" x2="${w - 8}" y1="${Y(1)}" y2="${Y(1)}" class="pnl-base"/>
    <path d="${path}" class="pnl-line ${v.at(-1) >= 1 ? "up" : "dn"}"/>
    <text x="8" y="12" class="dim">${brDate(curve[0].date)}</text><text x="${w - 8}" y="12" text-anchor="end" class="dim">${brDate(curve.at(-1).date)} · ${num(v.at(-1) * 100, 1)}</text></svg>`; // prettier-ignore
}

export function viewPnl() {
  const store = loadStore();
  const cfg = pnlCfg(store.cfg);
  const now = Date.now();
  const { date } = nyClock(now);
  const open = sessionInfo(date).open;
  const { eq, cashFrom } = equityNow(store);
  const live =
    open && eq ? updateDay(store[date], eq, cfg, now, basePhoto(store, date)) : store[date];
  const st = dayStatus(live);
  const days = dayList({ ...store, ...(live && open ? { [date]: live } : {}) });
  const L = longRun(days);
  const v = state.valuation;

  const banner = !st
    ? `<div class="card pnl-hero"><h2>Hoje</h2><p class="dim">${!state.portfolio ? "Importe a carteira (Carteira › Posições) para o P&L começar." : !open ? `Bolsa dos EUA fechada hoje (${esc(sessionInfo(date).reason ?? "")}). O placar abaixo segue valendo.` : "Esperando as cotações…"}</p></div>` // prettier-ignore
    : `<div class="card pnl-hero pnl-${st.state}">
        <div class="pnl-top"><div><span class="dim">P&L de hoje · ${brDate(date)}</span>
          <div class="pnl-big ${tone(st.pnl)}">${sUsd(st.pnl)} <small>${sPct(st.pct)}</small></div></div>
          <div class="pnl-goal"><span class="dim">Meta ${sPct(live.targetPct)} = ${usd(st.target, 0)}</span><b>${st.state === "operando" ? (st.left > 0 ? `faltam ${usd(st.left, 0)}` : "") : ""}</b></div></div>
        ${bar(st)}
        <div class="pnl-kpis pnl-split"><div title="Posição atual a preço ao vivo (pré/pós incluídos) + caixa da conta."><span class="dim">Patrimônio agora</span><b>${usd(live.last)}</b></div><div title="Base do dia: carteira da última foto diária do BTG antes de hoje, reavaliada pelo FECHAMENTO OFICIAL do pregão anterior, + caixa da foto. Sem foto, a carteira atual ao fechamento anterior; ou a base digitada."><span class="dim">− base (${st.baseFrom === "foto" ? `fechamento anterior${live.photoDay ? ` · carteira de ${brDate(live.photoDay)}` : ""}` : esc(st.baseFrom)})</span><b>${usd(live.start)}</b></div>${live.flow ? `<div><span class="dim">− aportes do dia</span><b>${sUsd(live.flow)}</b></div>` : ""}<div><span class="dim">= P&L do dia</span><b class="${tone(st.pnl)}">${sUsd(st.pnl)}</b></div></div>
        ${
          st.state === "meta"
            ? `<div class="pnl-stop ok">🎯 <b>Meta batida às ${clock(live.hitAt)}. PARE de operar hoje</b> e proteja o lucro: zere ou trave (stop no lucro) o que foi day trade.${st.giveBack > 0 ? ` <span class="warn-txt">Já devolveu ${usd(st.giveBack, 0)} depois de bater.</span>` : ""}</div>` // prettier-ignore
            : st.state === "perda"
              ? `<div class="pnl-stop bad">⛔ <b>Limite de perda batido às ${clock(live.lossAt)}. Pare por hoje.</b> Perder o limite é parte do plano; insistir é o que quebra a conta.</div>` // prettier-ignore
              : `<div class="pnl-stop">Operando. Máx. do dia ${sUsd(live.hi)} · mín. ${sUsd(live.lo)}.</div>`
        }
      </div>`;

  const cfgCard = `<div class="card pnl-cfg"><h3>Meta${cfg.lossOn ? " e limites" : ""}</h3>
    <details class="pnl-cfg-d"><summary>Ajustar meta${cfg.lossOn ? " e limites" : ""}</summary>
    <div class="pnl-form">
      <label>Meta de lucro do dia (% da conta) <input type="number" step="0.05" min="0.05" data-pnl="targetPct" value="${num(cfg.targetPct * 100, 2).replace(",", ".")}"></label>
      <div class="opt-row"><span>Limite de perda<small>${cfg.lossOn ? "Ligado: avisa e mostra PARE ao perder o limite" : "Desligado: não aparece e não avisa"}</small></span><button class="switch" role="switch" aria-checked="${cfg.lossOn}" aria-label="Limite de perda do dia" data-pnl-loss="1"><span></span></button></div>
      ${cfg.lossOn ? `<label>Limite de perda do dia (%) <input type="number" step="0.05" min="0.05" data-pnl="lossPct" value="${num(cfg.lossPct * 100, 2).replace(",", ".")}"></label>` : ""}
      ${live ? `<label title="Vazio = patrimônio da foto do BTG do dia anterior (${fin(live.photo) ? usd(live.photo) : "sem foto: 1ª leitura do dia"}). Digite só se a foto estiver errada.">Base do dia (US$, vazio = foto anterior) <input type="number" step="0.01" data-pnl="baseMan" value="${fin(live.baseMan) ? live.baseMan : ""}"></label>
      <label title="Dinheiro que entrou (+) ou saiu (−) da conta hoje. Não conta como lucro nem como perda.">Aporte (+) / saque (−) hoje (US$) <input type="number" step="0.01" data-pnl="flow" value="${fin(live.flow) && live.flow ? live.flow : ""}"></label>` : ""}
      ${cashFrom !== "BTG" ? `<label title="Sem a foto do BTG, informe o caixa em dólar da conta.">Caixa da conta (US$) <input type="number" step="0.01" data-pnl="cash" value="${fin(store.cfg?.cash) ? store.cfg.cash : ""}"></label>` : ""}
    </div>
    <p class="note">Meta e limite de hoje ficam congelados no registro do dia; mudar aqui vale para hoje (se ainda não bateu) e para os próximos dias. ${cfg.lossOn ? "Sugestão de disciplina: limite de perda ≤ meta (a meta só se paga se a perda máxima for menor ou igual)." : "Sem limite de perda, só a meta avisa: a perda do dia não tem teto. Ligue de volta pela chave quando quiser."}</p></details></div>`; // prettier-ignore

  const rows = (v?.rows ?? [])
    .map(
      (r) =>
        `<tr><td><b>${esc(r.sym)}</b></td><td class="num">${num(r.qty, r.qty % 1 ? 4 : 0)}</td><td class="num">${num(r.price, r.price < 10 ? 4 : 2)}</td><td class="num">${usd(r.value, 0)}</td><td class="num ${tone(r.dayPL)}">${sUsd(r.dayPL)}</td><td class="num ${tone(r.dayPLPct)}">${sPct(r.dayPLPct)}</td></tr>`,
    ) // prettier-ignore
    .join("");
  const posCard = `<div class="card"><h3>Conta agora</h3>
    <div class="pnl-kpis"><div><span class="dim">Patrimônio</span><b>${usd(eq?.now, 0)}</b></div><div><span class="dim">Investido</span><b>${usd(eq?.invested, 0)}</b></div><div><span class="dim">Caixa (${esc(cashFrom)})</span><b>${usd(eq?.cash, 0)}</b></div><div><span class="dim">Posições no dia</span><b class="${tone(eq?.posDayPL)}">${sUsd(eq?.posDayPL, 0)}</b></div></div>
    ${rows ? `<div class="tw"><table class="nostk pnl-pos"><thead><tr><th>Ativo</th><th class="num">Qtd</th><th class="num">Preço</th><th class="num">Valor</th><th class="num">Dia US$</th><th class="num">Dia %</th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}
    <p class="note">P&L do dia = patrimônio agora (posição atual a preço ao vivo + caixa) − patrimônio no fechamento do dia anterior (carteira da última foto do BTG ao preço de fechamento oficial + caixa) − aportes. Meta e limite de perda usam esse mesmo número: sobe e desce com a valorização e a desvalorização dos ativos, o que você comprou ou vendeu no dia já está dentro. Atualize a carteira (BTG Trader, ✎ ou foto do BTG) depois de operar para a posição e o caixa ficarem certos. "Dia US$" por ativo é só referência (preço × fechamento anterior).</p></div>`; // prettier-ignore

  const longCard = !L
    ? `<div class="card"><h3>Longo prazo</h3><p class="dim">O placar começa no 1º pregão gravado. Deixe o app aberto em algum momento de cada pregão (ele grava sozinho).</p></div>` // prettier-ignore
    : `<div class="card"><h3>Longo prazo · ${L.days} pregão(ões)</h3>
      <div class="pnl-kpis">
        <div><span class="dim">Capital cresceu</span><b class="${tone(L.growth)}">${sPct(L.growth)}</b><small class="dim">${sUsd(L.pnl, 0)}</small></div>
        <div><span class="dim">Dias com meta batida</span><b>${num(L.hitRate * 100, 0)}%</b>${cfg.lossOn ? `<small class="dim">limite de perda ${num(L.lossRate * 100, 0)}%</small>` : ""}</div>
        <div><span class="dim">Média por dia</span><b class="${tone(L.avgPct)}">${sPct(L.avgPct)}</b><small class="dim">dias positivos ${num(L.winRate * 100, 0)}%</small></div>
        <div><span class="dim">Ganho médio ÷ perda média</span><b>${L.payoff ? num(L.payoff, 2) : "–"}</b><small class="dim">sequência de metas ${L.streak}</small></div>
        <div><span class="dim">Queda máxima</span><b class="${tone(L.mdd)}">${sPct(L.mdd)}</b><small class="dim">pior dia ${sPct(L.worst.pct)} · melhor ${sPct(L.best.pct)}</small></div>
      </div>
      ${curveSvg(L.curve)}
      <div class="tw"><table><thead><tr><th>Mês</th><th class="num">Retorno</th><th class="num">P&L</th><th class="num">Pregões</th><th class="num">Metas</th><th class="num">Limites</th></tr></thead><tbody>${L.months.map((m) => `<tr><td>${m.month.split("-").reverse().join("/")}</td><td class="num ${tone(m.ret)}">${sPct(m.ret)}</td><td class="num ${tone(m.pnl)}">${sUsd(m.pnl, 0)}</td><td class="num">${m.days}</td><td class="num">${m.hits}</td><td class="num">${m.losses}</td></tr>`).join("")}</tbody></table></div>
      <details><summary>Dia a dia</summary><div class="tw"><table><thead><tr><th>Dia</th><th class="num">Abertura</th><th class="num">P&L</th><th class="num">%</th><th>Meta</th><th></th></tr></thead><tbody>${days
        .slice()
        .reverse()
        .map((d) => `<tr><td>${brDate(d.date)}</td><td class="num">${usd(d.start, 0)}</td><td class="num ${tone(d.pnl)}">${sUsd(d.pnl, 0)}</td><td class="num ${tone(d.pct)}">${sPct(d.pct)}</td><td>${d.hitAt ? `🎯 ${clock(d.hitAt)}` : d.lossOn !== false && d.lossAt ? `⛔ ${clock(d.lossAt)}` : `<span class="dim">–</span>`}</td><td><button class="btn small ghost" data-pnl-del="${d.date}" aria-label="Apagar ${brDate(d.date)}">✕</button></td></tr>`) // prettier-ignore
        .join("")}</tbody></table></div></details>
      <p class="note">Crescimento composto dos retornos diários (sem aportes e saques). Resultado do dia = último patrimônio visto pelo app naquele pregão − base do dia.</p></div>`; // prettier-ignore

  return `${banner}${curveCard(now)}<div class="pnl-grid">${posCard}</div>${longCard}${cfgCard}
    <p class="note">Material educacional; não é recomendação de investimento. O app não envia ordens.</p>`;
}

/** Campos da tela (change) e apagar dia. */
export function initPnl() {
  initCurve();
  document.addEventListener("change", (e) => {
    const t = e.target.closest?.("input[data-pnl]");
    if (!t) return;
    const store = loadStore();
    const k = t.dataset.pnl;
    const x = t.value === "" ? null : Number(t.value);
    const { date } = nyClock(Date.now());
    if (k === "targetPct" || k === "lossPct") {
      store.cfg = { ...(store.cfg ?? {}), [k]: fin(x) && x > 0 ? x / 100 : null };
      const r = store[date];
      // vale para hoje se o dia ainda não bateu nada
      if (r && !r.hitAt && !r.lossAt && fin(x) && x > 0) store[date] = { ...r, [k]: x / 100 };
    } else if (k === "cash") store.cfg = { ...(store.cfg ?? {}), cash: fin(x) ? x : null };
    else if ((k === "baseMan" || k === "flow") && store[date]) {
      const r = { ...store[date], [k]: fin(x) ? x : k === "flow" ? 0 : null };
      delete r.hitAt; // recalcula a meta/limite com a base corrigida
      delete r.lossAt;
      delete r.hi;
      delete r.lo;
      store[date] = r;
    }
    saveStore(store);
    trackPnl();
    hooks.render();
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-pnl-loss]")) {
      const store = loadStore();
      const on = store.cfg?.lossOn !== false;
      store.cfg = { ...(store.cfg ?? {}), lossOn: !on };
      const { date } = nyClock(Date.now());
      if (store[date]) {
        const r = { ...store[date], lossOn: !on };
        if (on) delete r.lossAt; // desligou: some o aviso de hoje
        store[date] = r;
      }
      saveStore(store);
      trackPnl();
      return hooks.render();
    }
    const t = e.target.closest?.("[data-pnl-del]");
    if (!t) return;
    const store = loadStore();
    if (!confirm(`Apagar o registro de ${brDate(t.dataset.pnlDel)}?`)) return;
    delete store[t.dataset.pnlDel];
    saveStore(store);
    hooks.render();
  });
}
