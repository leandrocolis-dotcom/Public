// Nota do pêndulo em JSON público para o widget do iPhone (18/12/2026, pedido do usuário).
// Só dado de mercado (nota, faixa, variação de 1 h e os 3 módulos): nada da carteira nem de P&L.
// Gravado pela função push do Supabase a cada rodada do regime em Storage público (pendulo-pub/regime.json).
import { PEND_ZONES } from "./regime-zones.js";

export const PUB_V = 1;

const clamp = (x) => Math.max(-100, Math.min(100, Math.round(x)));
const fin = (x) => (Number.isFinite(x) ? clamp(x) : null);

/** Faixa de uma nota (mesma régua da Início). */
export const zoneOf = (s) => PEND_ZONES.find((z) => s < z.max || z.key === "rkx") ?? PEND_ZONES[2];

/**
 * Leitura pública a partir do `regimePair` (agora, 60 min atrás e trilha de 3 h a cada 5 min).
 * Devolve null sem nota válida (o arquivo anterior fica no lugar).
 */
export function regimePub(pair, { nowSec = Date.now() / 1000, ses = null } = {}) {
  const s = pair?.now?.score;
  if (!Number.isFinite(s)) return null;
  const score = clamp(s);
  const z = zoneOf(score);
  const past = pair.past?.score;
  const b = pair.now.blocks ?? {};
  return {
    v: PUB_V,
    t: Math.round(nowSec),
    at: new Date(nowSec * 1000).toISOString(),
    ses,
    score,
    zone: z.key,
    label: z.label,
    d1h: Number.isFinite(past) ? score - clamp(past) : null,
    // sem a trilha de 3 h: ela usa a referência FIXA do radar e pode terminar longe da nota de agora (medido em
    // 18/12/2026 de madrugada: nota −8, fim da trilha +9); o widget mostraria duas leituras diferentes
    blocks: { eq: fin(b.eq), cls: fin(b.cls), vol: fin(b.vol) },
  };
}
