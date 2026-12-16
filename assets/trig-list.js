// Lista "🎯 Gatilhos" (16/12/2026, pedido do usuário: "eu seleciono o ativo, digo se quero comprar ou vender e o app
// notifica o melhor momento para a direção escolhida, com base no IFR, momentum etc."). Puro (sem DOM).
// prefs.trig = { SYM: "buy" | "sell" } (nuvem com as prefs). O gatilho usa a MESMA decisão da aba IFR (decide em
// ifr-decide.js, que junta IFR 1/5/15/60 min, momento, tendência curta, faixa de Cardwell, divergência e nota):
//  - comprar: avisa quando "O que fazer" vira tom de compra (e o preço não está caindo/esticado agora);
//  - vender: avisa quando vira tom de proteger/vender (decisão calculada como se você tivesse o ativo).
// Avisa na PASSAGEM de "não" para "sim" (uma vez por barra; cooldown 30 min). Modo sombra: os estudos do IFR
// intradiário reprovaram como previsão (docs/ESTUDO-IFR-SILENCIOSO.md); é um lembrete de momento, não garantia.

export const TRIG_MAX = 40;
export const TRIG_COOL_MS = 30 * 60_000;
export const SIDE_LABEL = { buy: "Comprar", sell: "Vender" };

/** Normaliza prefs.trig: só tickers dos EUA válidos e lado buy/sell. */
export function trigCfg(raw) {
  const out = {};
  for (const [k, v] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
    const s = String(k).trim().toUpperCase();
    if (/^[A-Z][A-Z0-9.-]{0,9}$/.test(s) && (v === "buy" || v === "sell")) out[s] = v;
  }
  return out;
}
export const trigSyms = (raw) => Object.keys(trigCfg(raw));

/** Inclui/troca o lado (`side`) ou tira (`side` = null) um ativo. */
export function trigSet(raw, sym, side) {
  const c = trigCfg(raw);
  const s = String(sym ?? "")
    .trim()
    .toUpperCase();
  if (!s) return c;
  if (side === "buy" || side === "sell") {
    if (!(s in c) && Object.keys(c).length >= TRIG_MAX) return c;
    c[s] = side;
  } else delete c[s];
  return trigCfg(c);
}

/** O momento está a favor do lado? `todo` = indicação final da decisão; `live` = movimento do preço agora. */
export function trigOn(side, todo, live = null) {
  if (!todo) return false;
  if (side === "buy") return todo.tone === "buy" && !live?.falling && !live?.late;
  if (side === "sell") return todo.tone === "sell";
  return false;
}

/**
 * Transição do gatilho: `prev` = { on, at } guardado; devolve { next, fire }. Só dispara quando passa de
 * "não" para "sim" (o primeiro cálculo, sem memória, não dispara) e respeitando o cooldown.
 */
export function trigStep(prev, on, nowMs) {
  const was = prev?.on;
  const fire = !!on && was === false && nowMs - (prev?.at ?? 0) >= TRIG_COOL_MS;
  return { next: { on: !!on, at: fire ? nowMs : (prev?.at ?? 0) }, fire };
}

/** Texto do aviso, em linguagem de ação. */
export function trigAlert(sym, side, todo, price) {
  const p = Number.isFinite(price) ? ` Preço US$ ${price.toFixed(2)}.` : "";
  const verb = side === "buy" ? "COMPRAR" : "VENDER";
  return {
    title: `🎯 ${sym}: bom momento para ${verb}`,
    body: `${todo?.label ?? ""}. ${String(todo?.tip ?? "").split(". ")[0]}.${p}`.replace(
      /\.\./g,
      ".",
    ),
  };
}
