// Coluna "Swing 2–5 dias" da tabela do IFR (11/12/2026, research do IFR). Fechamentos diários de 1 ano por
// api/history (lotes de 40, guardados no dia) + preço de agora → swingRead (ifr-swing.js). Janela DIFERENTE do
// "O que fazer" (minutos a horas): aqui a decisão é no fechamento e a posição dura de 2 a 5 pregões.
import { fetchJSON } from "./net.js";
import { esc } from "./format.js";
import { hooks } from "./state.js";
import { nyClock, sessionInfo } from "./sessions.js";
import { swingRead } from "./ifr-swing.js";

export const SWING_TIP =
  "JANELA DE 2 A 5 PREGÕES (não é day trade). Regra do IFR 2 diário (Connors/Alvarez), a única do research com vantagem fora da amostra: comprar quando o IFR de 2 dias fica abaixo de 10 com o preço acima da média de 200 dias (queda curta dentro de alta longa) e sair no 1º fechamento acima da média de 5 dias ou em 5 pregões. Decide no FECHAMENTO (a partir de 15h45 de NY = 17h45 de Brasília no inverno dos EUA); antes disso ⋯ = prévia com o preço de agora. Sem stop curto: controle o risco pelo tamanho da posição. ATENÇÃO: no nosso estudo (1,2 ano de sinais, ~1.000 ativos, custo BTG) a regra REPROVOU: rende em média +0,3% líquido por operação, mas não bate entradas sorteadas no mesmo dia (o ganho vem do repique geral do mercado, não do ativo escolhido). Use como referência de prazo, não como garantia; o estudo é refeito todo dia (docs/ESTUDO-SWING-IFR2.md).";

const CHUNK = 40;
const RETRY = 2 * 60_000; // histórico que falhou: nova tentativa (antes ficava sem leitura até o dia seguinte)
const KEEP = 40; // pregões de volume diário guardados para a coluna Liquidez
const cache = new Map(); // sym -> { day, prior: number[], daily: { dates, vol, close } } | { day, err, at }
const queue = new Set();
let timer = null;

function today() {
  return nyClock(Date.now()).date;
}

async function load(syms) {
  const day = today();
  for (let i = 0; i < syms.length; i += CHUNK) {
    const part = syms.slice(i, i + CHUNK);
    try {
      const r = await fetchJSON(`api/history?range=1y&vol=1&symbols=${encodeURIComponent(part.join(","))}`, { bg: true }); // prettier-ignore
      for (const s of part) {
        const x = r?.series?.[s];
        if (!x?.close?.length) cache.set(s, { day, err: "sem histórico diário", at: Date.now() });
        else {
          // só fechamentos ANTERIORES a hoje: o de hoje é o preço de agora
          const k = x.dates?.at(-1) === day ? x.close.length - 1 : x.close.length;
          const cut = (a) => (a ?? []).slice(-KEEP);
          cache.set(s, { day, prior: x.close.slice(0, k), daily: { dates: cut(x.dates), vol: cut(x.vol), close: cut(x.close) } }); // prettier-ignore
        }
      }
    } catch (e) {
      for (const s of part)
        cache.set(s, { day, err: `histórico indisponível (${e?.message ?? e})`, at: Date.now() });
    }
  }
  hooks.render?.();
}

/** Volume e fechamento diários já carregados pelo swing ({ dates, vol, close }), ou null. */
export const dailyOf = (sym) => cache.get(sym)?.daily ?? null;

/** Leitura do swing de um ativo (pede o histórico em lote na 1ª vez do dia). */
export function swingFor(sym, px) {
  const e = cache.get(sym);
  if (!e || e.day !== today() || (e.err && Date.now() - e.at > RETRY)) {
    if (typeof window !== "undefined") {
      queue.add(sym);
      timer ??= setTimeout(() => {
        const syms = [...queue];
        queue.clear();
        timer = null;
        for (const s of syms) cache.set(s, { day: today(), loading: true });
        load(syms);
      }, 50);
    }
    return { key: "loading", label: "…", tip: "Carregando o histórico diário." };
  }
  if (e.loading) return { key: "loading", label: "…", tip: "Carregando o histórico diário." };
  if (e.err) return { key: "nodata", label: "–", tip: e.err };
  const c = nyClock(Date.now());
  const ses = sessionInfo(c.date);
  const final = !ses.open || c.min >= (ses.closeMin ?? 960) - 15;
  return swingRead(e.prior, px, { final });
}

const CLS = { buy: "up", exit: "wait", below: "dim", none: "dim", nodata: "dim", loading: "dim" };
export const SWING_RANK = { buy: 0, exit: 1, none: 2, below: 3, nodata: 4, loading: 5 };

export function swingCell(r) {
  const s = r.swing;
  if (!s) return '<span class="dim">–</span>';
  const v = Number.isFinite(s.r2)
    ? ` <small class="ifr-r2">IFR2&nbsp;${Math.round(s.r2)}</small>`
    : "";
  const tag = s.key === "buy" ? "b" : "span";
  return `<${tag} class="dg-todo ${CLS[s.key] ?? "dim"}" title="${esc(s.tip ?? "")}">${esc(s.label)}</${tag}>${v}`; // prettier-ignore
}
