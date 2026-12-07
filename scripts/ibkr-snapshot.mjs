#!/usr/bin/env node
// Monta a foto da IBKR a partir das respostas cruas do MCP e imprime a chamada SQL para gravar (rotina da nuvem).
// Uso: node scripts/ibkr-snapshot.mjs respostas.json
//   respostas.json = { "summary": <get_account_summary>, "balances": <get_account_balances>,
//                      "positions": <get_account_positions>, "perf": <get_pa_performance_all_periods> }
// Sai com código 1 (e a linha de pendulo_custody_fail) se a foto não passar na conferência. Ver docs/CUSTODIAS.md.
import { readFileSync } from "node:fs";
import { checkCustody, ibkrSnapshot } from "../assets/custody.js";

const file = process.argv[2];
if (!file) {
  console.error("uso: node scripts/ibkr-snapshot.mjs respostas.json");
  process.exit(2);
}
const raw = JSON.parse(readFileSync(file, "utf8"));
const snap = ibkrSnapshot(raw, new Date().toISOString());
const why = checkCustody(snap);
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const user = "(select user_id from public.pendulo_broker limit 1)";
console.log(JSON.stringify(snap, null, 2));
if (why) {
  console.log(
    `\n-- recusada: ${why}\nselect public.pendulo_custody_fail(${user}, 'IBKR', ${q(why)});`,
  );
  process.exit(1);
}
console.log(
  `\nselect public.pendulo_custody_apply(${user}, 'IBKR', ${q(JSON.stringify(snap))}::jsonb);`,
);
