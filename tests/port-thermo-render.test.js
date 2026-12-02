import { describe, expect, it } from "vitest";
import { portfolioBias } from "../assets/port-bias.js";
import { biasHead } from "../assets/portfolio-view.js";

const mk = (list) => ({
  rows: list.map(([sym, weight]) => ({ sym, weight })),
  risk: { positions: list.filter(([, , b]) => b != null).map(([sym, , beta]) => ({ sym, beta })) },
});
const CASES = {
  "muito vendida": [
    ["A", 0.4, -9],
    ["B", 0.2, -8],
    ["C", 0.2, 6],
    ["D", 0.1, 7],
    ["E", 0.05, 6.5],
    ["F", 0.05, 7],
  ],
  vendida: [
    ["A", 0.5, -1.2],
    ["B", 0.5, 0.2],
  ],
  neutra: [
    ["SPY", 0.5, 1],
    ["SH", 0.5, -1],
  ],
  comprada: [
    ["SPY", 0.6, 1],
    ["QQQ", 0.4, 1.2],
  ],
  "muito comprada": [
    ["TQQQ", 0.5, 3.6],
    ["SOXL", 0.5, 5],
  ],
  "cobertura parcial": [
    ["SPY", 0.5, 1],
    ["QQQ", 0.2, 1.2],
    ["SEM", 0.3, null],
  ],
  "vendida com ativo sem beta": [
    ["A", 0.4, -9],
    ["B", 0.3, 6],
    ["SEM", 0.3, null],
  ],
};
const num = (t) => Number(t.replace("−", "-"));
const text = (html) =>
  html
    .replace(/<title>[^<]*<\/title>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("termômetro desenhado: o que a tela mostra fecha com a conta, em todos os cenários", () => {
  for (const [name, list] of Object.entries(CASES)) {
    const { rows, risk } = mk(list);
    const b = portfolioBias(rows, risk, -15);
    const html = biasHead(b);
    const t = text(html);
    it(name, () => {
      // nota mostrada = nota sem trava
      const shown = num(t.match(/([+−-]?\d+) (Muito bull|Bull|Neutra|Bear|Muito bear)/)[1]);
      expect(shown).toBe(b.raw);
      // pílulas desenhadas somam a nota mostrada
      const chips = [...html.matchAll(/class="pb-chip"[^>]*>.*?<\/b> ([+−-]\d+)<\/span>/g)].map(
        (m) => num(m[1]),
      );
      expect(chips.reduce((a, x) => a + x, 0)).toBe(shown);
      // além de ±100: avisa; dentro: não avisa
      expect(/além do fim da escala/.test(t)).toBe(Math.abs(b.raw) > 100);
      // ativo sem beta: aparece com o peso que ficou de fora
      if (b.missing.length) expect(t).toMatch(new RegExp(`fora da conta .*${b.missing[0]}`));
      else expect(t).not.toMatch(/fora da conta/);
      // carteira vendida mais defensiva que o cenário nunca é chamada de "defensiva"
      if (b.netBeta < 0 && b.fit.key === "cold") expect(t).toMatch(/Vendida: aposta na queda/);
      // agulha: ângulo travado em ±100 (a ponta fica no limite do arco)
      expect(html).toMatch(/class="pb-needle"/);
    });
  }
});
