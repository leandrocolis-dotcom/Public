// IFR inteligente — leitura MULTITEMPO (puro). Hierarquia: 5 min operacional, 15 min confirma, 60 min contexto,
// 1 min complementar (aparece no texto, nunca decide). Só tempos utilizáveis (aquecidos e frescos); o que falta é
// dito como indisponível, sem preencher. Limiares REGISTRADOS em 10/12/2026.
import { usable } from "./rsi-calc.js";

export const MTF_CFG = Object.freeze({ strong: 65, up: 60, dn: 40, weak: 35, bigUp: 55, bigDn: 45, spread: 20 }); // prettier-ignore

const TF_TXT = { m1: "1m", m5: "5m", m15: "15m", m60: "60m" };
const n0 = (x) => Math.round(x);

export function mtfRead(frames, cfg = MTF_CFG) {
  const v = {};
  const missing = [];
  for (const k of ["m1", "m5", "m15", "m60"]) {
    if (usable(frames[k]) && Number.isFinite(frames[k].value)) v[k] = frames[k].value;
    else if (k !== "m1") missing.push(`${TF_TXT[k]} ${!frames[k] ? "sem dados" : frames[k].stale ? "desatualizado" : "indisponível"}`); // prettier-ignore
  }
  if (v.m5 == null) return { kind: "indisponível", text: "IFR 5 min indisponível: sem leitura multitempo.", v, missing, conflict: false, align: 0 }; // prettier-ignore
  const nums = ["m5", "m15", "m60"].filter((k) => v[k] != null).map((k) => `${TF_TXT[k]} ${n0(v[k])}`).join(" / "); // prettier-ignore
  const big = v.m60 ?? v.m15; // contexto: 60 min; sem ele, o 15 min faz o papel
  const bigTf = v.m60 != null ? "60 min" : "15 min";
  const mid = v.m60 != null ? v.m15 : null; // confirmação (só quando o 60 é o contexto)
  const r5 = v.m5;
  const set = ["m5", "m15", "m60"].map((k) => v[k]).filter((x) => x != null);
  let kind;
  let text;
  if (set.length >= 2 && set.every((x) => x >= cfg.strong)) {
    kind = "alinhado comprador";
    text = `${nums}: momento comprador alinhado em todos os tempos (todos acima de ${cfg.strong}).`;
  } else if (set.length >= 2 && set.every((x) => x <= 100 - cfg.strong)) {
    kind = "alinhado vendedor";
    text = `${nums}: momento vendedor alinhado em todos os tempos (todos abaixo de ${100 - cfg.strong}).`; // prettier-ignore
  } else if (big != null && big >= cfg.bigUp && r5 <= cfg.bigDn) {
    if (mid != null && mid < 50 && r5 <= cfg.weak) {
      kind = "pressão curta, tendência superior preservada";
      text = `${nums}: pressão de curto prazo (5 e 15 min abaixo de 50), mas o ${bigTf} segue acima de 50: tendência superior ainda preservada.`; // prettier-ignore
    } else {
      kind = "correção curta em alta maior";
      text = `${nums}: correção curta dentro de tendência maior de alta (${bigTf} acima de ${cfg.bigUp}).`; // prettier-ignore
    }
  } else if (big != null && big <= cfg.bigDn && r5 >= cfg.bigUp) {
    kind = mid != null && mid > 50 ? "repique ganhando o 15 min" : "repique em baixa maior";
    text = mid != null && mid > 50
      ? `${nums}: repique já leva o 15 min acima de 50, mas o ${bigTf} segue vendedor.`
      : `${nums}: repique de curto prazo dentro de tendência maior de baixa (${bigTf} abaixo de ${cfg.bigDn}).`; // prettier-ignore
  } else if (
    set.length >= 2 &&
    Math.max(...set) - Math.min(...set) >= cfg.spread &&
    Math.max(...set) > 50 &&
    Math.min(...set) < 50
  ) {
    // prettier-ignore
    kind = "conflito entre tempos";
    text = `${nums}: tempos gráficos em lados opostos de 50; sem leitura dominante.`;
  } else if (set.every((x) => x >= 50)) {
    kind = "comprador moderado";
    text = `${nums}: todos acima de 50, sem extremo.`;
  } else if (set.every((x) => x <= 50)) {
    kind = "vendedor moderado";
    text = `${nums}: todos abaixo de 50, sem extremo.`;
  } else {
    kind = "neutro";
    text = `${nums}: perto de 50, sem predominância.`;
  }
  if (v.m1 != null) text += ` 1 min ${n0(v.m1)} (complementar).`;
  if (missing.length) text += ` Indisponível: ${missing.join(", ")}.`;
  const align = set.reduce((a, x) => a + Math.sign(x - 50), 0) / set.length;
  return { kind, text, v, missing, conflict: kind === "conflito entre tempos", align };
}
