// Leitura tolerante das respostas do BTG (04/12/2026). As respostas passam pela mão de um modelo de linguagem, que às
// vezes erra a cópia: lixo antes ou depois do JSON ("</output></result>", "}" a mais), JSON escapado duas vezes,
// colchete faltando, campo truncado. Aqui cada campo é lido sozinho e, se um falhar, os outros seguem; o que faltar
// vem de uma leitura recente ou da última foto boa. checkSnapshot (btg-snapshot.mjs) continua conferindo os números,
// então um conserto errado é recusado lá, nunca gravado.

const isObj = (v) => v != null && typeof v === "object";

/** Do 1º "{" ou "[" a partir de i, devolve o trecho até fechar (respeitando strings), ou null. */
function balancedFrom(s, i) {
  const stack = [];
  let inStr = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (inStr) {
      if (c === "\\") j++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") stack.push(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") {
      if (stack.pop() !== c) return null;
      if (!stack.length) return s.slice(i, j + 1);
    }
  }
  return null;
}

const tryParse = (s) => {
  try {
    return { ok: true, v: JSON.parse(s) };
  } catch {
    return { ok: false };
  }
};

/**
 * Texto (ou objeto) → objeto JSON, tentando vários jeitos. repair = jsonrepair (opcional).
 * Devolve { ok, value, how } ou { ok: false, why, missing }.
 */
export function parseLoose(input, repair = null, depth = 0) {
  if (input == null) return { ok: false, missing: true, why: "vazio" };
  if (isObj(input)) return { ok: true, value: input, how: "objeto" };
  let s = String(input)
    .replace(/^\uFEFF/, "")
    .trim();
  if (!s || s === "null") return { ok: false, missing: true, why: "vazio" };
  s = s.replace(/^```[a-z]*\s*/i, "").replace(/\s*```$/, "");
  const done = (v, how) => {
    // texto JSON dentro de texto JSON (escapado duas vezes): desembrulha
    if (typeof v === "string" && depth < 3) {
      const r = parseLoose(v, repair, depth + 1);
      return r.ok ? { ...r, how: `${how}+desescapado` } : { ok: false, why: "texto sem JSON" };
    }
    return isObj(v) ? { ok: true, value: v, how } : { ok: false, why: "não é objeto" };
  };

  let r = tryParse(s);
  if (r.ok) return done(r.v, "direto");

  // JSON escapado sem as aspas de fora: {\"a\":1}
  if (/^[{[]\\"/.test(s)) {
    r = tryParse(`"${s}"`);
    if (r.ok) return done(r.v, "escapado");
  }

  // lixo antes/depois: o 1º trecho balanceado que parseia
  const next = (from) => {
    for (let k = from; k < s.length; k++)
      if (s[k] === "{" || s[k] === "[" || s[k] === '"') return k;
    return -1;
  };
  let starts = 0;
  for (let i = next(0); i >= 0 && starts < 40; i = next(i + 1)) {
    starts++;
    if (s[i] === '"') {
      // string JSON com o objeto dentro ("{\"a\":1}") — só se começar um objeto logo depois
      if (!/^"\s*[{[]/.test(s.slice(i))) continue;
      const m = s.slice(i).match(/^"(?:[^"\\]|\\.)*"/);
      if (m) {
        const q = tryParse(m[0]);
        if (q.ok && typeof q.v === "string" && q.v.length > 20) return done(q.v, "aspas");
      }
      continue;
    }
    const b = balancedFrom(s, i);
    // só o trecho que é a maior parte do texto (um pedaço de dentro de um JSON quebrado não serve)
    if (b && b.length > 20 && b.length >= 0.6 * (s.length - i)) {
      const q = tryParse(b);
      if (q.ok && isObj(q.v)) return done(q.v, i === 0 ? "sobra no fim" : "lixo em volta");
      if (/^[{[]\\"/.test(b)) {
        const e = tryParse(`"${b}"`);
        if (e.ok) return done(e.v, "escapado");
      }
    }
  }

  // conserto (colchete faltando, vírgula, truncado): a partir do 1º { ou [
  if (repair) {
    const i = s.search(/[{[]/);
    if (i >= 0) {
      const body = s.slice(i);
      for (const t of [body, body.replace(/\s*<\/?[a-z_]+>[\s\S]*$/i, "")]) {
        try {
          const q = tryParse(repair(t));
          if (q.ok && isObj(q.v)) return done(q.v, "consertado");
        } catch {
          /* segue */
        }
      }
    }
  }
  return { ok: false, why: "JSON ilegível" };
}

const FIELDS = ["pos", "rf", "fn", "bal"];
const hhmm = (t) => {
  const d = new Date(t);
  return Number.isFinite(d.getTime())
    ? d.toLocaleTimeString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "?";
};

/** Totais do exterior a partir do get_balances (sem posições ativo a ativo). */
export function offshoreFromBalances(bal) {
  const accs = bal?.offshore?.accounts;
  if (!Array.isArray(accs) || !accs.length) return null;
  const num = (x) => (typeof x?.number === "number" && Number.isFinite(x.number) ? x.number : null);
  let total = 0;
  for (const a of accs) {
    const v = num(a?.valueAmount);
    if (v == null) return null;
    total += v;
  }
  const inv = accs.find((a) => a?.type === "INVESTMENT");
  const invested = num(inv?.investedTotal);
  if (invested == null) return null;
  const r2 = (x) => Math.round(x * 100) / 100;
  return { totalUsd: r2(total), investedUsd: invested, cashUsd: r2(total - invested) };
}

/**
 * Monta a foto do jeito que der. row = linha atual; recent = linhas dos últimos minutos (mais nova primeiro);
 * lastGood = última linha que gravou OK; mod = btg-snapshot.mjs. Devolve { ok, snap, how } ou { ok:false, why }.
 */
export function buildRobust({
  uid,
  row,
  recent = [],
  lastGood = null,
  now = Date.now(),
  mod,
  repair = null,
  fx = null,
  prevSnap = null,
}) {
  const notes = [];
  const got = {};
  const firstWhy = {};
  for (const f of FIELDS) {
    const p = parseLoose(row?.[f], repair);
    if (p.ok) {
      got[f] = p.value;
      if (p.how !== "direto" && p.how !== "objeto") notes.push(`${f} ${p.how}`);
      continue;
    }
    firstWhy[f] = p.why;
    // mesma leitura mandada em partes, ou uma leitura de minutos atrás
    for (const o of recent) {
      const q = parseLoose(o?.[f], repair);
      if (q.ok) {
        got[f] = q.value;
        notes.push(`${f} da leitura #${o.id} (${hhmm(o.created_at)})`);
        break;
      }
    }
  }
  const good = {};
  if (lastGood)
    for (const f of FIELDS) {
      const q = parseLoose(lastGood[f], repair);
      if (q.ok) good[f] = q.value;
    }

  const tries = [];
  const attempt = (label, fn) => {
    let r;
    try {
      r = fn();
    } catch (e) {
      r = { ok: false, why: `erro interno (${String(e?.message ?? e).slice(0, 80)})` };
    }
    tries.push(`${label}: ${r.ok ? "ok" : r.why}`);
    return r;
  };
  const full = (pos, rf, fn, bal) => mod.snapshotSql(uid, pos, rf, fn ?? rf, now, bal ?? null);

  // 1) tudo da leitura atual
  if (got.pos && (got.rf || got.fn)) {
    let r = attempt("leitura atual", () =>
      full(got.pos, got.rf ?? got.fn, got.fn ?? got.rf, got.bal),
    );
    if (r.ok) return { ...r, how: notes };
    if (got.bal) {
      r = attempt("sem saldos", () => full(got.pos, got.rf ?? got.fn, got.fn ?? got.rf, null));
      if (r.ok) return { ...r, how: [...notes, "sem get_balances"] };
    }
  }
  // 2) exterior atual + Brasil da última foto boa (conjunto coerente)
  if (got.pos && (good.rf || good.fn) && lastGood) {
    const r = attempt("Brasil da última foto boa", () =>
      full(got.pos, good.rf ?? good.fn, good.fn ?? good.rf, good.bal),
    );
    if (r.ok)
      return {
        ...r,
        how: [...notes, `Brasil da leitura #${lastGood.id} (${hhmm(lastGood.created_at)})`],
      };
  }
  // 3) sem posições do exterior: foto parcial (Brasil + totais do exterior pelo get_balances), posições mantidas
  const bal = got.bal;
  const off = offshoreFromBalances(bal);
  // câmbio: o do BTG (leitura atual ou última boa) ou a PTAX do Banco Central (fx = { ptax, date })
  const fxSrc =
    got.pos?.ptaxPricing ??
    good.pos?.ptaxPricing ??
    (fx?.ptax > 0 ? { priceValue: fx.ptax, date: fx.date } : null);
  const ptax = typeof fxSrc?.priceValue === "number" ? fxSrc.priceValue : null;
  const fxDay = typeof fxSrc?.date === "string" ? fxSrc.date : null;
  const asOf =
    bal?.investment?.balance?.statementAccount?.consolidatedDate ??
    got.pos?.consolidateDate ??
    null;
  const partial = (rf, fn) => {
    const raw = mod.buildSnapshot(null, rf, fn ?? rf, bal);
    raw.asOf = asOf;
    raw.unsupported = null;
    raw.keepPositions = true;
    raw.fx = { ptax, date: fxDay ? new Date(Date.parse(fxDay)).toISOString().slice(0, 10) : null };
    raw.offshore = {
      ...off,
      totalBrl: Math.round(off.totalUsd * ptax * 100) / 100,
      positions: null,
    };
    const c = mod.checkSnapshot(raw, now);
    return c.ok ? { ...c, partial: true } : c;
  };
  if (off && ptax > 0 && asOf) {
    if (got.rf || got.fn) {
      const r = attempt("parcial", () => partial(got.rf ?? got.fn, got.fn ?? got.rf));
      if (r.ok) return { ...r, how: [...notes, "exterior só com totais (posições mantidas)"] };
    }
    if (good.rf || good.fn) {
      const r = attempt("parcial + Brasil anterior", () =>
        partial(good.rf ?? good.fn, good.fn ?? good.rf),
      );
      if (r.ok)
        return {
          ...r,
          how: [...notes, "exterior só com totais", `Brasil da leitura #${lastGood.id}`],
        };
    }
  }

  // 4) sem dados do Brasil em lugar nenhum: Brasil da foto que já está no app, exterior atualizado
  const prevOn = prevSnap?.onshore;
  if (prevOn && Array.isArray(prevOn.items) && typeof prevOn.total === "number") {
    const sql = (snap) => ({
      ok: true,
      snap,
      sql: `select public.pendulo_btg_apply('${uid}'::uuid, $snap$${JSON.stringify(snap)}$snap$::jsonb);`,
    });
    if (got.pos) {
      const r = attempt("exterior + Brasil da foto atual", () => {
        const raw = mod.buildSnapshot(got.pos, null, null, null);
        raw.onshore = { total: prevOn.total, items: prevOn.items };
        const c = mod.checkSnapshot(raw, now);
        return c.ok ? sql(c.snap) : c;
      });
      if (r.ok) return { ...r, how: [...notes, "Brasil da foto atual do app"] };
    }
    if (off && ptax > 0 && asOf) {
      const r = attempt("parcial + Brasil da foto atual", () => {
        const raw = {
          asOf,
          unsupported: null,
          keepPositions: true,
          fx: { ptax, date: fxDay ? new Date(Date.parse(fxDay)).toISOString().slice(0, 10) : null },
          onshore: { total: prevOn.total, items: prevOn.items },
          offshore: {
            ...off,
            totalBrl: Math.round(off.totalUsd * ptax * 100) / 100,
            positions: null,
          },
        };
        const c = mod.checkSnapshot(raw, now);
        return c.ok ? sql(c.snap) : c;
      });
      if (r.ok)
        return { ...r, how: [...notes, "exterior só com totais", "Brasil da foto atual do app"] };
    }
  }

  const missing = FIELDS.filter((f) => !got[f] && f !== "bal");
  const why = tries.length
    ? tries.join(" | ")
    : `faltou ${missing.join(", ")} (${missing.map((f) => firstWhy[f] ?? "?").join(", ")})`;
  return { ok: false, why: why.slice(0, 400), needFx: !(ptax > 0) && !!off };
}
