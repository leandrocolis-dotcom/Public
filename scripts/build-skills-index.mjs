// Gera .claude/skills/INDEX.md: uma linha por skill (nome, descrição curta, exige chave?).
// Uso: node scripts/build-skills-index.mjs   (rode de novo ao instalar/remover skill)
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const DIR = ".claude/skills";
const KEYS = /(FMP_API_KEY|FINVIZ_API_KEY|ALPACA|api key|API key|chave)/;
const rows = [];
for (const n of readdirSync(DIR).sort()) {
  const f = join(DIR, n, "SKILL.md");
  if (!existsSync(f)) continue;
  const txt = readFileSync(f, "utf8");
  const fm = /^---\n([\s\S]*?)\n---/.exec(txt)?.[1] || "";
  const m = /^description:[ \t]*(.*)\n((?:[ \t]+.*\n?|\n(?=[ \t]))*)/m.exec(fm + "\n");
  let d = m ? m[1] + " " + m[2] : "";
  d = d
    .replace(/^[>|][+-]?\s*/, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["']|["']$/g, "");
  const short = d.length > 230 ? d.slice(0, 227) + "…" : d;
  const needsKey =
    KEYS.test(txt.slice(0, 6000)) &&
    !/No API key|no API key|No API Keys Required/i.test(txt.slice(0, 6000));
  rows.push(`- **${n}**${needsKey ? " 🔑" : ""} — ${short}`);
}
const out = `# Índice das skills (gerado por scripts/build-skills-index.mjs, não editar à mão)

${rows.length} skills. 🔑 = provavelmente exige chave de API (FMP, Finviz, Alpaca); sem 🔑 = dados públicos/sem chave.
Use \`Grep\` neste arquivo por palavra-chave do pedido e abra só o \`SKILL.md\` das candidatas.

${rows.join("\n")}
`;
writeFileSync(join(DIR, "INDEX.md"), out);
console.log(rows.length, "skills indexadas");
