// Importação da custódia exportada pelo BTG Trader (CSV "ExportCustodyPOS-DD-MM-AAAA-hh-mm-ss.csv"), puro.
// Cabeçalho: Ativo, Peso, Qtd Online, PM, PM Proventos, Preço atual, …, Volume, …; depois das posições vêm
// linhas em branco e o rodapé da ouvidoria. Devolve as posições no mesmo formato da importação do Investing.

const SYMBOL_RE = /^[A-Z0-9][A-Z0-9.\-=^]{0,14}$/;
const norm = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

/** Separa uma linha de CSV respeitando aspas. */
function cells(line, sep) {
  const out = [];
  let cur = "";
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === sep && !q) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

/** Número do arquivo: ponto decimal (padrão do BTG Trader) ou vírgula quando o separador é ";". */
function toNum(s, comma) {
  let t = String(s ?? "").replace(/[%\s$R]/g, "");
  if (!t) return null;
  t = comma ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Data e hora da exportação pelo nome do arquivo (horário de Brasília), ou null. */
export function exportedAt(fileName) {
  const m = String(fileName ?? "").match(/(\d{2})-(\d{2})-(\d{4})-(\d{2})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:${m[6]}-03:00` : null;
}

/**
 * @returns {{ holdings: {sym, qty, avg, invPrice, invValue}[], warnings: string[], ignored: string[] }}
 */
export function parseBtgTrader(text) {
  const warnings = [];
  const ignored = [];
  const lines = String(text ?? "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/);
  const hi = lines.findIndex((l) => /^\s*"?ativo"?\s*[,;]/i.test(l));
  if (hi < 0)
    return {
      holdings: [],
      warnings: ["Arquivo sem o cabeçalho do BTG Trader (coluna Ativo)."],
      ignored,
    };
  const sep = lines[hi].includes(";") ? ";" : ",";
  const head = cells(lines[hi], sep).map(norm);
  const col = (re) => head.findIndex((h) => re.test(h));
  const c = {
    sym: col(/^ativo$/),
    qty: col(/^qtd online$/),
    avg: col(/^pm$/),
    price: col(/^preco atual$/),
    value: col(/^volume$/),
  };
  const missing = Object.entries(c)
    .filter(([k, i]) => i < 0 && k !== "value")
    .map(([k]) => k);
  if (missing.length)
    return { holdings: [], warnings: [`Colunas não encontradas: ${missing.join(", ")}.`], ignored };
  const holdings = [];
  const seen = new Set();
  for (const line of lines.slice(hi + 1)) {
    if (!line.trim()) break; // fim da tabela: o resto é o rodapé da ouvidoria
    const r = cells(line, sep);
    const sym = String(r[c.sym] ?? "")
      .toUpperCase()
      .replace(/\s+/g, "");
    const qty = toNum(r[c.qty], sep === ";");
    const avg = toNum(r[c.avg], sep === ";");
    const invPrice = toNum(r[c.price], sep === ";");
    const invValue = c.value >= 0 ? toNum(r[c.value], sep === ";") : null;
    if (!SYMBOL_RE.test(sym)) {
      ignored.push(sym || line.slice(0, 20));
      continue;
    }
    if (!(qty > 0) || !(avg > 0)) {
      ignored.push(sym);
      continue;
    }
    if (seen.has(sym)) {
      warnings.push(`${sym} aparece duas vezes: ficou a primeira linha.`);
      continue;
    }
    seen.add(sym);
    if (invPrice > 0 && invValue > 0 && Math.abs(qty * invPrice - invValue) / invValue > 0.02)
      warnings.push(`${sym}: quantidade × preço difere do volume do arquivo em mais de 2%.`);
    holdings.push({ sym, qty, avg, invPrice: invPrice ?? null, invValue: invValue ?? null });
  }
  if (!holdings.length) warnings.push("Nenhuma posição com quantidade e preço médio no arquivo.");
  return { holdings, warnings, ignored };
}
