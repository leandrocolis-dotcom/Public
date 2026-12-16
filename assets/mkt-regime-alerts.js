// Avisos de mudança do regime do mercado (puro, sem DOM): o pêndulo da Início trocou de faixa ou está ganhando
// tração rumo à fronteira. Usado pelo push com o app fechado (api/push-alerts.js, a cada minuto) e pelo aviso
// com o app aberto. A nota de agora e a de 60 min atrás saem da MESMA conta (regimeAt de regime-history.js),
// para a diferença não vir de método.
//
// • Mudou de faixa: a faixa de agora é outra que a de 60 min atrás, a nota já entrou ≥ HYST pontos na nova e
//   andou ≥ MIN_SWING pontos (sem aviso de vai e volta em cima da linha: 20/11/2026, −61 → −57 virou "Defesa
//   forte → Defesa"). Um aviso por troca (de → para) por dia de NY.
// • Perto da fronteira: a nota andou ≥ TRACTION pontos em 60 min e está a ≤ NEAR pontos da próxima fronteira
//   no sentido do movimento. Um aviso por fronteira e sentido a cada 3 h.
// Leitura em modo sombra; material educacional, não é recomendação de investimento.
import { zoneOf } from "./regime-zones.js";
import { nyClock } from "./sessions.js";

export const BOUNDS = [-60, -20, 20, 60];
export const HYST = 5;
/** Troca de faixa só conta com um movimento de verdade (não um pulo de 4 pontos em cima da linha). */
export const MIN_SWING = 8;
export const NEAR = 6;
export const TRACTION = 10;
/** Mesma tração em 30 min: 10 × √(30/60) ≈ 7 (a nota anda como passeio aleatório, régua em √tempo). */
export const TRACTION_30 = 7;

const sgn = (x) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(Math.round(x))}`;
const BLOCK_PT = { eq: "Bolsas", cls: "Classes", vol: "VIX e vol" };

function blocksLine(blocks) {
  const parts = Object.entries(blocks ?? {})
    .filter(([, v]) => Number.isFinite(v))
    .map(([k, v]) => `${BLOCK_PT[k] ?? k} ${sgn(v)}`);
  return parts.length ? ` ${parts.join(" · ")}.` : "";
}

/** Próxima fronteira no sentido d (+1 rumo ao risco, −1 rumo à defesa), ou null. */
export function nextBound(score, d) {
  const ahead = BOUNDS.filter((b) => (b - score) * d > 0);
  if (!ahead.length) return null;
  return d > 0 ? Math.min(...ahead) : Math.max(...ahead);
}

/**
 * now/past = { t, score, blocks } (nota agora e há ~60 min). Devolve avisos { key, title, body, tag, url, kind }.
 * O título já vem sem o marcador de tema (quem envia põe "🧭 REGIME DO MERCADO").
 */
export function mktRegimeAlerts(now, past, { nowSec = Date.now() / 1000, trail = null } = {}) {
  if (!Number.isFinite(now?.score) || !Number.isFinite(past?.score)) return [];
  const day = nyClock(nowSec * 1000).date;
  const zNow = zoneOf(now.score);
  // com a trilha de 3 h (5 em 5 min): a faixa de ORIGEM é a do último ponto fora da faixa de agora, não a de
  // exatamente 60 min atrás. Antes (até 15/12/2026) uma travessia lenta (nota passou a linha e ficou > 60 min sem
  // folga) nunca avisava, e a chave por dia calava a 2ª troca igual no mesmo dia (ex.: Neutro → Risco de novo).
  const pts = (trail ?? []).filter((p) => Number.isFinite(p?.score) && p.t < now.t - 1);
  let from = past;
  let crossAt = null;
  if (pts.length) {
    const last = [...pts].reverse().find((p) => zoneOf(p.score).key !== zNow.key);
    // o ponto mais antigo da trilha não marca travessia: de madrugada o ponto de 3 h atrás cai antes das barras do
    // pré e repete a nota velha; a "travessia" andava com o relógio e o mesmo Defensivo → Neutro saiu a cada 30 min
    // das 5h às 13h de 16/12/2026. Nesse caso vale a regra antiga (nota de 60 min atrás, 1 aviso por dia)
    if (last && last !== pts[0]) {
      from = last;
      crossAt = last.t;
    } else if (!last) from = pts[pts.length - 1];
  }
  const zPast = zoneOf(from.score);
  // movimento: contra o extremo da hora anterior à travessia (a nota "andou de verdade", não um pulo na linha)
  const hour = pts.filter((p) => p.t >= (crossAt ?? now.t) - 3600);
  const ext = hour.length
    ? (now.score >= from.score ? Math.min : Math.max)(...hour.map((p) => p.score)) // trilha: mesma referência de agora (sem o `past`, que muda às 16h)
    : past.score;
  const move = now.score - (zPast.key !== zNow.key ? ext : past.score);
  const d = Math.sign(move);
  const ref =
    zPast.key !== zNow.key ? { t: Math.min(crossAt ?? past.t, past.t), score: ext } : past;
  const mins = Math.max(
    1,
    Math.round((now.t - (zPast.key !== zNow.key && crossAt ? crossAt : past.t)) / 60),
  );
  const out = [];
  const actionFor = (dest) =>
    d > 0
      ? dest.tone === "dn"
        ? "A defesa está perdendo força: revisar se ainda cabe tanta proteção."
        : "Hora de revisar entradas táticas a favor do risco."
      : dest.tone === "up"
        ? "O apetite por risco está perdendo força: revisar ganhos a proteger."
        : "Hora de revisar proteções e reduzir risco nas posições mais expostas.";
  let edge = null; // fronteira cruzada sem folga: vira aviso de "perto da fronteira"
  if (zNow.key !== zPast.key) {
    const crossed = d > 0 ? zNow.min : zNow.max;
    if (Math.abs(now.score - crossed) >= HYST && Math.abs(move) >= MIN_SWING) {
      // episódio = meia hora em que a nota cruzou (estável enquanto a troca vale); sem trilha, 1 por dia como antes
      const ep = crossAt != null ? `:${Math.floor(crossAt / 1800)}` : "";
      out.push({
        kind: "zone",
        key: `mkt:zone:${day}:${zPast.key}>${zNow.key}${ep}`,
        title: `Regime mudou: ${zPast.label} → ${zNow.label}`,
        body: `Nota ${sgn(ref.score)} → ${sgn(now.score)} em ${mins} min.${blocksLine(now.blocks)} ${actionFor(zNow)}`,
        tag: "mkt-regime",
        url: "./?tab=home&reghist=1",
      });
    } else edge = crossed;
  }
  if (!out.length) {
    // tração: 60 min ≥ TRACTION ou 30 min ≥ TRACTION_30 (mesma régua em √tempo), o que vier primeiro
    const p30 = pts.length ? pts.filter((p) => p.t >= now.t - 1800)[0] : null;
    const m60 = now.score - past.score;
    const m30 = p30 ? now.score - p30.score : 0;
    const use = Math.abs(m60) >= TRACTION ? { m: m60, p: past } : Math.abs(m30) >= TRACTION_30 ? { m: m30, p: p30 } : null; // prettier-ignore
    const dd = use ? Math.sign(use.m) : 0;
    const b = use
      ? edge != null && Math.sign(edge - use.p.score) === dd
        ? edge
        : nextBound(now.score, dd)
      : null;
    if (use && b != null && (Math.abs(b - now.score) <= NEAR || edge === b)) {
      const zFrom = zoneOf(b - dd);
      const zNext = zoneOf(b + dd);
      const bucket = Math.floor(nowSec / (3 * 3600));
      const um = Math.max(1, Math.round((now.t - use.p.t) / 60));
      const where =
        edge === b
          ? `acabou de cruzar a fronteira ${sgn(b)} (${zFrom.label} → ${zNext.label}), ainda sem folga`
          : `a ${Math.abs(Math.round(b - now.score))} pontos da fronteira ${sgn(b)} (${zFrom.label} → ${zNext.label})`;
      const act = dd > 0
        ? zNext.tone === "dn" ? "A defesa está perdendo força: revisar se ainda cabe tanta proteção." : "Hora de revisar entradas táticas a favor do risco."
        : zNext.tone === "up" ? "O apetite por risco está perdendo força: revisar ganhos a proteger." : "Hora de revisar proteções e reduzir risco nas posições mais expostas."; // prettier-ignore
      out.push({
        kind: "near",
        key: `mkt:near:${day}:${b}:${dd > 0 ? "up" : "dn"}:${bucket}`,
        title: `Regime ganhando tração rumo a ${zNext.label}`,
        body: `Nota ${sgn(use.p.score)} → ${sgn(now.score)} em ${um} min, ${where}.${blocksLine(now.blocks)} ${act}`,
        tag: "mkt-regime",
        url: "./?tab=home&reghist=1",
      });
    }
  }
  return out;
}
