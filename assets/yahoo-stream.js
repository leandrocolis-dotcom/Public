// Preço direto do Yahoo no aparelho (14/12/2026, pedido do usuário: "meça e melhore ao máximo a defasagem").
// O streamer público do Yahoo (wss://streamer.finance.yahoo.com, o mesmo do site deles) empurra cada negócio
// ~2,4 s depois de acontecer; o robô `quotes-feed` entrega ~5-6 s depois (busca a cada 5 s + caminho). O app
// assina SÓ os ativos que precisa (carteira + telas, até 80) e aplica o preço por cima do canal, por ativo e sem
// voltar no tempo (mergeQuotes). O robô segue sendo a base: fechamento anterior, volume, 52 semanas e tudo o que
// o streamer não traz; se o streamer cair, nada muda. Não oficial: mensagens em protobuf (PricingData), lidas
// aqui só nos campos 1 (ticker), 2 (preço), 3 (hora, ms) e 7 (sessão: 0 pré, 1 pregão, 2 pós, 3 estendido).

export const STREAM_URL = "wss://streamer.finance.yahoo.com/";
export const STREAM_CFG = {
  flushMs: 1_500,
  burstMs: 50,
  maxSyms: 80,
  maxJump: 0.25,
  resubMs: 10_000,
};

function varint(b, i) {
  let r = 0;
  let mul = 1;
  let x;
  do {
    if (i >= b.length) return [NaN, i];
    x = b[i++];
    r += (x & 0x7f) * mul;
    mul *= 128;
  } while (x & 0x80);
  return [r, i];
}

/** Base64 do Yahoo -> { id, price, time (ms), mh } ou null (puro). */
export function decodeTick(b64) {
  let b;
  try {
    b = Uint8Array.from(atob(String(b64 ?? "")), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  const dv = new DataView(b.buffer);
  const o = {};
  let i = 0;
  while (i < b.length) {
    let k;
    [k, i] = varint(b, i);
    if (!Number.isFinite(k)) break;
    const f = Math.floor(k / 8);
    const w = k % 8;
    if (w === 0) {
      let v;
      [v, i] = varint(b, i);
      if (!Number.isFinite(v)) break;
      if (f === 3)
        o.time = v % 2 ? -(v + 1) / 2 : v / 2; // sint64 em zigue-zague
      else if (f === 7) o.mh = v;
    } else if (w === 2) {
      let l;
      [l, i] = varint(b, i);
      if (!Number.isFinite(l) || i + l > b.length) break;
      if (f === 1) o.id = new TextDecoder().decode(b.subarray(i, i + l));
      i += l;
    } else if (w === 5) {
      if (i + 4 > b.length) break;
      if (f === 2) o.price = dv.getFloat32(i, true);
      i += 4;
    } else if (w === 1) i += 8;
    else break;
  }
  return o.id && o.price > 0 && o.time > 0 ? { ...o, mh: o.mh ?? 1 } : null;
}

const NY_H = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }); // prettier-ignore
const nyHour = (ms) => +NY_H.format(ms);

/** Só ações/ETFs dos EUA: índices (^), futuros (=F), câmbio e B3 (.SA) seguem com o robô. */
export const streamable = (s) => typeof s === "string" && /^[A-Z][A-Z0-9-]{0,9}$/.test(s);

/** Arredonda o float32 do streamer (190.1999969... -> 190.2) sem perder centavo de ação barata. */
const tidy = (p) => +p.toPrecision(7);

/**
 * Negócio -> campos a sobrepor na cotação atual `cur`, ou null (puro). Pregão = p/t; pré/pós = xk/xp/xt/xc
 * contra o último fechamento regular (como api/quotes.js). Nunca volta no tempo, não cria ativo sem cotação
 * base e ignora salto > 25% contra a referência (negócio isolado / erro de fonte).
 */
export function tickPatch(cur, tick, cfg = STREAM_CFG) {
  if (!cur || !(cur.p > 0) || !tick) return null;
  const t = Math.floor(tick.time / 1000);
  const price = tidy(tick.price);
  if (tick.mh === 1) {
    const ref = cur.p;
    if (!(t >= (cur.t ?? 0)) || Math.abs(price / ref - 1) > cfg.maxJump) return null; // mesmo segundo: o mais novo
    return { p: price, t, st: t }; // st = hora do negócio do streamer (o robô não a sobrescreve)
  }
  if (![0, 2, 3].includes(tick.mh)) return null;
  const reg = cur.p;
  if (!(t >= (cur.xt ?? 0)) || !(t > (cur.t ?? 0)) || Math.abs(price / reg - 1) > cfg.maxJump)
    return null;
  // 3 = "estendido" sem dizer qual: antes do meio-dia de NY é pré, depois é pós
  const pre = tick.mh === 0 || (tick.mh === 3 && nyHour(tick.time) < 12);
  return { xk: pre ? "pre" : "post", xp: price, xt: t, xc: price / reg - 1, sx: t };
}

/** Junta vários negócios do mesmo ativo (fica o mais novo) sobre as cotações `quotes` (puro). */
export function patchAll(quotes, ticks, cfg = STREAM_CFG) {
  const out = {};
  for (const tk of [...ticks].sort((a, b) => a.time - b.time)) {
    const cur = { ...quotes?.[tk.id], ...out[tk.id] };
    const p = tickPatch(cur, tk, cfg);
    if (p) out[tk.id] = { ...out[tk.id], ...p };
  }
  return out;
}

/**
 * Liga o streamer. `syms()` = ativos desejados; `quotes()` = cotações atuais (base); `wanted()` = app na tela e
 * algo negociando; `onPatch(obj)` recebe os campos a sobrepor (a cada `flushMs`). Devolve { stop, stats }.
 */
export function startYahooStream({
  syms,
  quotes,
  wanted,
  onPatch,
  cfg = STREAM_CFG,
  WS = globalThis.WebSocket,
}) {
  const stats = { open: false, ticks: 0, applied: 0, lastAt: 0, lag: [] };
  if (typeof WS !== "function") return { stop() {}, inject() {}, stats };
  let ws = null;
  let subs = new Set();
  let buf = [];
  let backoff = 2_000;
  let timer = null;
  let stopped = false;
  let nextTryAt = 0; // espera crescente entre tentativas (2 s a 60 s): Yahoo recusando não vira 1 tentativa/s

  const want = () => new Set((syms() ?? []).filter(streamable).slice(0, cfg.maxSyms));
  function resub() {
    if (!ws || ws.readyState !== 1) return;
    const next = want();
    const add = [...next].filter((s) => !subs.has(s));
    const drop = [...subs].filter((s) => !next.has(s));
    if (add.length) ws.send(JSON.stringify({ subscribe: add }));
    if (drop.length) ws.send(JSON.stringify({ unsubscribe: drop }));
    subs = next;
  }
  function connect() {
    if (stopped || ws || !wanted() || Date.now() < nextTryAt) return;
    try {
      ws = new WS(STREAM_URL);
    } catch {
      ws = null;
      return;
    }
    ws.onopen = () => {
      stats.open = true;
      subs = new Set();
      resub();
    };
    ws.onmessage = (m) => {
      let raw = typeof m.data === "string" ? m.data : "";
      if (raw.startsWith("{")) {
        try {
          raw = JSON.parse(raw).message ?? "";
        } catch {
          raw = "";
        }
      }
      const tk = decodeTick(raw);
      if (!tk) return;
      stats.ticks++;
      backoff = 2_000; // só zera a espera com negócio chegando: servidor que aceita e derruba não vira loop
      stats.lastAt = Date.now();
      stats.lag.push((stats.lastAt - tk.time) / 1000);
      if (stats.lag.length > 200) stats.lag.shift();
      buf.push(tk);
      schedule();
    };
    ws.onclose = () => {
      stats.open = false;
      ws = null;
      nextTryAt = Date.now() + backoff;
      backoff = Math.min(backoff * 2, 60_000);
    };
    ws.onerror = () => {
      try {
        ws?.close();
      } catch {
        // já fechado
      }
    };
  }
  // aplica assim que chega (borda de subida), no máximo 1x a cada flushMs: mesma carga de tela,
  // sem esperar o próximo ciclo fixo (antes o preço esperava em média ~flushMs/2 parado no buffer)
  let lastFlush = 0;
  let pend = null;
  function flush() {
    pend = null;
    if (!buf.length || !wanted()) return;
    lastFlush = Date.now();
    const patch = patchAll(quotes(), buf, cfg);
    buf = [];
    if (Object.keys(patch).length) {
      stats.applied += Object.keys(patch).length;
      onPatch(patch);
    }
  }
  function schedule() {
    if (pend || stopped) return;
    const gap = cfg.gapMs?.() ?? cfg.flushMs; // intervalo mínimo entre aplicações (adaptável pelo custo da tela)
    const wait = Math.max(cfg.burstMs ?? 50, lastFlush + gap - Date.now());
    pend = setTimeout(flush, wait);
  }
  let resubAt = 0;
  timer = setInterval(() => {
    const now = Date.now();
    if (!wanted()) {
      if (ws) ws.close();
      buf = [];
      return;
    }
    if (!ws) connect();
    if (now - resubAt > cfg.resubMs) {
      resubAt = now;
      resub();
    }
    if (buf.length) schedule();
  }, cfg.flushMs);
  connect();
  return {
    stats,
    /** Negócios de outra fonte (Webull) na mesma fila: mesmo limite de redesenhos, vale o mais novo. */
    inject(ticks) {
      if (stopped || !ticks?.length) return;
      buf.push(...ticks);
      schedule();
    },
    stop() {
      stopped = true;
      clearInterval(timer);
      clearTimeout(pend);
      ws?.close();
    },
  };
}
