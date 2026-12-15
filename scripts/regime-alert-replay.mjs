// Replay do aviso de troca de faixa no diário real da nota (data/pend-accuracy-journal.json, 5 em 5 min): regra
// antiga (só 60 min atrás) × nova (trilha de 3 h). `node scripts/regime-alert-replay.mjs`. 15/12/2026.
import { mktRegimeAlerts, HYST } from "../assets/mkt-regime-alerts.js";
import { zoneOf } from "../assets/regime-zones.js";
import j from "../data/pend-accuracy-journal.json" with { type: "json" };
const T = j.t,
  S = j.s;
const at = (i) => ({ t: T[i], score: S[i] });
function run(useTrail) {
  const sent = new Set(),
    out = [];
  for (let i = 12; i < T.length; i++) {
    if (T[i] - T[i - 12] !== 3600) continue; // trecho contínuo
    const trail = [];
    for (let k = 36; k >= 1; k--)
      if (i - k >= 0 && T[i] - T[i - k] === k * 300) trail.push(at(i - k));
    const r = mktRegimeAlerts(at(i), at(i - 12), { nowSec: T[i], trail: useTrail ? trail : null });
    for (const a of r)
      if (a.kind === "zone" && !sent.has(a.key)) {
        sent.add(a.key);
        out.push({ i, a });
      }
  }
  return out;
}
// atraso = minutos entre a última nota na faixa de origem e o aviso
function delay(list) {
  const d = [];
  for (const { i } of list) {
    const zk = zoneOf(S[i]).key;
    let k = i - 1;
    while (k > 0 && zoneOf(S[k]).key === zk && T[i] - T[k] < 6 * 3600) k--;
    d.push((T[i] - T[k]) / 60);
  }
  d.sort((x, y) => x - y);
  return { n: d.length, med: d[Math.floor(d.length / 2)], p90: d[Math.floor(d.length * 0.9)] };
}
// episódios confirmados (nota HYST dentro da nova faixa após mudar de faixa), contados por troca
let conf = 0;
{
  let base = zoneOf(S[0]).key;
  for (let i = 1; i < T.length; i++) {
    const z = zoneOf(S[i]);
    if (z.key !== base) {
      const m = Math.min(Math.abs(S[i] - z.min), Math.abs(S[i] - z.max));
      if (m >= HYST) {
        conf++;
        base = z.key;
      }
    }
  }
}
const o = run(false),
  n = run(true);
console.log(
  "dias",
  new Set(T.map((t) => new Date(t * 1000).toISOString().slice(0, 10))).size,
  "trocas confirmadas",
  conf,
);
console.log("antigo", delay(o));
console.log("novo", delay(n));
function hold(list) {
  let ok = 0;
  for (const { i } of list) {
    const zk = zoneOf(S[i]).key;
    let good = true;
    for (let k = i + 1; k < T.length && T[k] - T[i] <= 1800; k++)
      if (zoneOf(S[k]).key !== zk) {
        good = false;
        break;
      }
    if (good) ok++;
  }
  return `${ok}/${list.length} = ${((100 * ok) / list.length).toFixed(0)}% seguraram 30 min`;
}
console.log("antigo", hold(o));
console.log("novo", hold(n));
const ko = new Set(o.map((x) => x.i));
const extra = n.filter((x) => !ko.has(x.i));
console.log("só no novo", extra.length, hold(extra), delay(extra));
const ep = [];
{
  let base = zoneOf(S[0]).key;
  for (let i = 1; i < T.length; i++) {
    const z = zoneOf(S[i]);
    if (z.key !== base) {
      const m = Math.min(Math.abs(S[i] - z.min), Math.abs(S[i] - z.max));
      if (m >= HYST) {
        ep.push(i);
        base = z.key;
      }
    }
  }
}
const cov = (list) => {
  let hit = 0,
    lag = [];
  for (const e of ep) {
    const m = list.find(
      (x) => x.i >= e - 1 && T[x.i] - T[e] <= 3 * 3600 && zoneOf(S[x.i]).key === zoneOf(S[e]).key,
    );
    if (m) {
      hit++;
      lag.push((T[m.i] - T[e]) / 60);
    }
  }
  lag.sort((a, b) => a - b);
  return `cobertura ${hit}/${ep.length}, minutos após a nota firmar na faixa: mediana ${lag[lag.length >> 1]}, p90 ${lag[Math.floor(lag.length * 0.9)]}`;
};
console.log("antigo", cov(o));
console.log("novo", cov(n));

// comparação justa: nas MESMAS trocas que a regra antiga avisou, o aviso novo (mesmo instante ou antes) segura?
{
  const hold = (i) => {
    const zk = zoneOf(S[i]).key;
    for (let k = i + 1; k < T.length && T[k] - T[i] <= 1800; k++)
      if (zoneOf(S[k]).key !== zk) return false;
    return true;
  };
  const oi = o.map((x) => x.i);
  const m = oi.map((i) =>
    n
      .map((x) => x.i)
      .filter((x) => x <= i && T[i] - T[x] <= 6 * 3600 && zoneOf(S[x]).key === zoneOf(S[i]).key)
      .pop(),
  );
  console.log(
    `mesmas trocas do antigo: antigo segura ${oi.filter(hold).length}/${oi.length}, novo segura ${m.filter((i) => i != null && hold(i)).length}/${oi.length} (avisando no mesmo instante ou antes em ${m.filter((i) => i != null).length})`,
  );
}
