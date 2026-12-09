// Leitor do CSV da base histórica (data/hist/<ATIVO>.csv e data/long/*.csv): date,o,h,l,c[,v].
// Saiu de assets/ls-input.js quando o motor antigo do Long & Short foi apagado (09/12/2026).
export function parseHistCsv(text) {
  const out = [];
  for (const line of String(text ?? "")
    .split(/\r?\n/)
    .slice(1)) {
    const [date, o, h, l, c, v] = line.split(",");
    const r = { date, o: +o, h: +h, l: +l, c: +c, v: +v };
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && [r.o, r.h, r.l, r.c].every((x) => x > 0)) out.push(r);
  }
  return out;
}
