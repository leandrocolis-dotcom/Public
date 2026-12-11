// Nota de entrada do IFR (10/12/2026, pedido do usuário: "melhores opções de compra na frente"). Puro (sem DOM).
// Soma ponderada das leituras que o motor já mede, cada uma levada a −1..+1 (a favor da COMPRA):
// Tendência, Momento, Movimento (lado), distância do neutro, Exaustão e Correção (quanto menor, melhor),
// IFR 5 min na faixa boa (50–68), Divergência, Estado, ✅ Entrada e preço ao vivo. Nota 0–100 (50 = neutro).
// Modo sombra: pesos escolhidos à mão (v2 em 11/12/2026, ver RANK_W), SEM estudo estatístico; serve para ordenar a tela, não autoriza operação.

// v2 (11/12/2026, research do IFR): entram a tendência curta (única leitura com vantagem sobre o sorteio nos nossos
// estudos), a faixa do IFR de Cardwell/Brown e o pêndulo do mercado (secundário, peso pequeno); a divergência cai
// de 10 para 4 (sem validação científica). Total 100.
export const RANK_W = Object.freeze({
  tr: 12, // tendência curta das últimas 3 h (estudo: única com vantagem)
  reg: 16, // tendência 5/15/60 min
  mom: 12, // força agora
  band: 9, // faixa do IFR 15 min (alta/baixa; recuo na alta vale cheio)
  side: 8, // movimento comprador × vendedor
  exh: 10, // exaustão baixa
  corr: 8, // risco de correção baixo
  rsi5: 6, // IFR 5 min com espaço para subir
  st: 6, // estado da máquina
  div: 4, // divergência confirmada (só alerta)
  mkt: 4, // pêndulo do mercado (secundário)
  entry: 3, // ✅ ponto de entrada
  live: 2, // preço de agora subindo/caindo
});

const clamp = (x) => Math.max(-1, Math.min(1, x));
const fin = (x) => Number.isFinite(x);
const ST_PTS = { RETOMADA: 1, RECUPERACAO: 0.7, NORMAL: 0.2, NORMALIZACAO: 0, ATENCAO: -0.4, DETERIORACAO: -0.7, CORRECAO: -0.6, EXAUSTAO: -0.8, REVERSAO: -1 }; // prettier-ignore

const TR_PTS = { up: 1, down: -1, rev: -0.3 };
const BAND_PTS = { up: 0.6, down: -1, trans: -0.2, flat: 0 };

/** Partes da nota (−1..+1 cada) a partir da linha da tabela { read, sm, entry, div, live }. */
export function rankParts(r) {
  const rd = r?.read;
  if (!rd?.ok || rd.stale) return null;
  const reg = rd.reg?.score;
  const r5 = rd.values?.m5?.v;
  const exhSide = rd.exh?.side ?? rd.side ?? 0;
  const exh = rd.exh?.score;
  const dn = (rd.side ?? 0) < 0; // em queda, exaustão/correção baixas não ajudam a comprar
  const cap = (x) => (dn ? Math.min(0, x) : x);
  return {
    // tendência longe do neutro vale mais: +40 já é quase cheio; perto de 0 = perto de virar
    reg: fin(reg) ? clamp(reg / 50) : 0,
    mom: fin(rd.mom?.score) ? clamp(rd.mom.score / 60) : 0,
    side: clamp(rd.side ?? 0),
    // exaustão só pesa contra quando é do lado comprador (alta cansando); exaustão da queda ajuda pouco
    exh: fin(exh) ? cap(exhSide >= 0 ? clamp(1 - exh / 40) : clamp(exh / 200)) : 0,
    corr: fin(rd.corr?.score) ? cap(clamp(1 - rd.corr.score / 40)) : 0,
    rsi5: !fin(r5) ? 0 : r5 >= 75 ? -1 : r5 >= 68 ? -0.3 : r5 >= 50 ? 1 : r5 >= 40 ? 0.2 : -0.6,
    div: !r.div || r.div.forming || !r.div.dir ? 0 : r.div.dir > 0 ? (r.div.hot ? 1 : 0.6) : -1,
    st: ST_PTS[r.sm?.st] ?? 0,
    entry: r.entry ? 1 : 0,
    live: r.live?.falling ? -1 : r.live?.rising ? 1 : 0,
    tr: TR_PTS[r.tr?.key] ?? 0,
    band: !r.band ? 0 : r.band.pull ? 1 : r.band.rally ? -1 : (BAND_PTS[r.band.key] ?? 0),
    mkt: fin(r.mkt) ? clamp(r.mkt / 60) : 0,
  };
}

/** Nota 0–100 + as 3 maiores ajudas e travas (para o balão). */
export function entryScore(r, w = RANK_W) {
  const p = rankParts(r);
  if (!p) return { score: null, pros: [], cons: [] };
  const tot = Object.values(w).reduce((a, b) => a + b, 0);
  let s = 0;
  const pts = [];
  for (const k of Object.keys(w)) {
    s += w[k] * p[k];
    pts.push([k, w[k] * p[k]]);
  }
  const score = Math.round(50 + (50 * s) / tot);
  pts.sort((a, b) => b[1] - a[1]);
  return {
    score,
    pros: pts
      .filter(([, v]) => v > 0.5)
      .slice(0, 3)
      .map(([k]) => k),
    cons: pts
      .filter(([, v]) => v < -0.5)
      .reverse()
      .slice(0, 3)
      .map(([k]) => k),
  };
}

export const RANK_LABEL = { tr: "tendência curta", band: "faixa do IFR", mkt: "pêndulo do mercado", reg: "tendência", mom: "momento", side: "movimento", exh: "exaustão", corr: "correção", rsi5: "IFR 5m", div: "divergência", st: "estado", entry: "entrada ✅", live: "preço agora" }; // prettier-ignore

/**
 * Queda forte num ativo da CARTEIRA: movimento vendedor com tendência ≤ −50 e momento ≤ −30, ou estado de
 * reversão/deterioração com tendência ≤ −30. Sobe ao topo da tabela e avisa (trackRsi).
 */
export function strongDown(read, st = null) {
  if (!read?.ok || read.stale) return false;
  const reg = read.reg?.score ?? 0;
  const mom = read.mom?.score ?? 0;
  if ((read.side ?? 0) < 0 && reg <= -50 && mom <= -30) return true;
  return (st === "REVERSAO" || st === "DETERIORACAO") && reg <= -30 && (read.side ?? 0) <= 0;
}
