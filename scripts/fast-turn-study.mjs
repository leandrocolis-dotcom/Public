// Estudo da virada rápida do pêndulo (HV1 e HV2, regras registradas no cabeçalho de assets/fast-turn.js em
// 08/12/2026, antes de rodar no teste) sobre o diário de assertividade (data/pend-accuracy-journal.json, sem
// baixar preço). → data/fast-turn-study.json + docs/ESTUDO-VIRADA-RAPIDA.md. Cron diário em fechamento.yml,
// depois do backtest do pêndulo. Modo sombra. Material educacional; não é recomendação de investimento.
import { readFile, writeFile } from "node:fs/promises";
import { decorate, unpackJournal } from "./pend-accuracy-study.mjs";
import { ACC, bandChanges, eventOutcome, eventSummary, segments } from "../assets/pend-accuracy.js";
import { radarEvents, splitByDay } from "../assets/pend-backtest.js";
import { FT, fastTurns } from "../assets/fast-turn.js";

const ROOT = new URL("../", import.meta.url);

/** Viradas rápidas do diário: sentido da volta (turn) e sentido da perna anterior (cont). */
export function fastEvents(pts, o = FT) {
  const turn = [];
  const cont = [];
  for (const sg of segments(pts, ACC)) {
    for (const ev of fastTurns(
      sg.map((p) => p.s),
      o,
    )) {
      turn.push({ ...eventOutcome(sg, ev.i, ev.dir), day: sg[0].day, big: ev.big, leg: ev.leg });
      if (ev.big) cont.push({ ...eventOutcome(sg, ev.i, -ev.dir), day: sg[0].day, leg: ev.leg });
    }
  }
  return { turn, cont };
}

/** Referência: entrada num horário sorteado, sentido sorteado (mesma régua de atraso e sobra). */
export function randomEvents(pts, every = 7, seed = 7) {
  let x = seed;
  const r = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const out = [];
  for (const sg of segments(pts, ACC)) for (let c = 24; c < sg.length; c += every) out.push(eventOutcome(sg, c, r() < 0.5 ? 1 : -1)); // prettier-ignore
  return out;
}

/** p de "acerto em 30 min ≤ 50%" por bootstrap de pregões (unilateral). */
export function bootHalf(ev, n = 2000, seed = 42) {
  const byDay = new Map();
  for (const e of ev) {
    const v = e.fwd[6];
    if (v == null || v === 0) continue;
    const a = byDay.get(e.day) ?? [0, 0];
    a[0] += v > 0 ? 1 : 0;
    a[1] += 1;
    byDay.set(e.day, a);
  }
  const days = [...byDay.keys()];
  if (!days.length) return null;
  let s = seed >>> 0;
  const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  let le = 0;
  for (let k = 0; k < n; k++) {
    let h = 0;
    let t = 0;
    for (let i = 0; i < days.length; i++) {
      const a = byDay.get(days[Math.floor(r() * days.length)]);
      h += a[0];
      t += a[1];
    }
    if (!t || h / t <= 0.5) le++;
  }
  return Math.round((1000 * le) / n) / 1000;
}

export function fastTurnStudy(pts) {
  const { train, test, cut, days } = splitByDay(pts);
  const part = (P) => {
    const f = fastEvents(P);
    return {
      band: eventSummary(bandChanges(P).changes),
      radarWatch: eventSummary(radarEvents(P, "watch")),
      radarConf: eventSummary(radarEvents(P, "confirmed")),
      fast: eventSummary(f.turn),
      fastBig: eventSummary(f.turn.filter((e) => e.big)),
      fastSmall: eventSummary(f.turn.filter((e) => !e.big)),
      cont: eventSummary(f.cont),
      random: eventSummary(randomEvents(P)),
      contP: bootHalf(f.cont),
      bySes: Object.fromEntries(["pre", "reg", "post", "night"].map((s) => [s, eventSummary(f.turn.filter((e) => e.ses === s))])), // prettier-ignore
      last: f.turn.slice(-12).map((e) => ({ t: e.t, ses: e.ses, d: e.d, big: e.big, leg: e.leg, late: e.lateMin, left: e.leftPct, fwd30: e.fwd[6] })), // prettier-ignore
      nDays: new Set(P.map((p) => p.day)).size,
    };
  };
  const T = part(test);
  const hv1 = {
    a: T.fast.medLateMin != null && T.radarWatch.medLateMin != null && T.fast.medLateMin <= T.radarWatch.medLateMin - 15, // prettier-ignore
    b: T.fast.medLeftPct != null && T.radarWatch.medLeftPct != null && T.fast.medLeftPct >= T.radarWatch.medLeftPct + 5, // prettier-ignore
    c: T.fast.n >= 20 && (T.fast.confirm30 ?? 0) >= 55,
  };
  const hv2 = {
    a: T.cont.n >= 20 && (T.cont.confirm30 ?? 0) >= 60,
    b: (T.cont.meanFwd30 ?? 0) > 0,
    c: T.contP != null && T.contP < 0.05,
  };
  return {
    cut,
    days: days.length,
    trainN: train.length,
    testN: test.length,
    train: part(train),
    test: T,
    all: part(pts),
    hv1: { rules: hv1, approved: Object.values(hv1).every(Boolean) },
    hv2: { rules: hv2, approved: Object.values(hv2).every(Boolean) },
  };
}

const f = (x, suf = "") => (x == null ? "—" : `${x}${suf}`);
const ok = (b) => (b ? "sim" : "não");
const SES = {
  pre: "Pré (4h–9h30)",
  reg: "Pregão",
  post: "Pós (16h–20h)",
  night: "Noite (futuros)",
};
const row = (label, x) =>
  `| ${label} | ${x.n} | ${f(x.medLateMin, " min")} | ${f(x.medLeftPct, "%")} | ${f(x.confirm30, "%")} | ${f(x.confirm60, "%")} | ${f(x.meanFwd30)} |`; // prettier-ignore
const HEAD = [
  "| Gatilho | Eventos | Tarde à virada (mediana) | Sobrava | SPY segue em 30 min | em 60 min | SPY 30 min no sentido (z médio) |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
];
const table = (P) => [
  ...HEAD,
  row("Troca de faixa (aviso 🧭)", P.band),
  row("Radar ⚠ tendência", P.radarWatch),
  row("Radar ‼ confirmada", P.radarConf),
  row("**⚡ Virada rápida**", P.fast),
  row("⚡ depois de perna < 20", P.fastSmall),
  row("⚡ depois de perna ≥ 20", P.fastBig),
  row("Recuo em perna ≥ 20, sentido da PERNA (HV2)", P.cont),
  row("Horário e sentido sorteados", P.random),
];

export function renderDoc(S, meta) {
  const T = S.test;
  return [
    "# Estudo: virada rápida do pêndulo (avisar a virada mais cedo)",
    "",
    `> \`node scripts/fast-turn-study.mjs\` → \`data/fast-turn-study.json\` (cron diário, depois do backtest do pêndulo). Gerado em ${meta.generated}.`,
    `> Amostra: ${meta.n} pontos de 5 min do diário de assertividade, ${S.days} pregões de referência; treino até ${S.cut} (exclusive, ${S.trainN} pontos), teste depois (${S.testN} pontos).`,
    "> Regras registradas em 08/12/2026, antes de rodar no teste (cabeçalho de `assets/fast-turn.js`). O treino serviu para explorar 33 combinações de parâmetros. Modo sombra. Material educacional; não é recomendação de investimento.",
    "",
    "## Por que o aviso chega tarde",
    "",
    "- A **nota** não atrasa: o pico da correlação entre a variação da nota e a do SPY é no mesmo passo de 5 min (`docs/ESTUDO-ASSERTIVIDADE-PENDULO.md`).",
    "- O atraso está nos **gatilhos**. A troca de faixa (🧭) só acontece quando a nota atravessa −20/+20/±60 com folga, e a nota é o acumulado desde o fechamento: depois de uma virada ela ainda precisa percorrer o caminho de volta. O radar (🔄) espera médias de 15 e 60 min, t ≥ 2 e força ≥ 40/70.",
    '- Régua: "tarde à virada" = minutos desde o extremo do SPY nas 2 h anteriores. Avisar num horário **sorteado** dá a mediana da última linha da tabela.',
    "",
    "## Teste (fora da amostra)",
    "",
    ...table(T),
    "",
    `### HV1: virada rápida como gatilho de virada — **${S.hv1.approved ? "aprovada" : "reprovada"}**`,
    "",
    `- (a) chega ≥ 15 min antes do radar ⚠: **${ok(S.hv1.rules.a)}** (${f(T.fast.medLateMin, " min")} × ${f(T.radarWatch.medLateMin, " min")})`,
    `- (b) sobra ≥ 5 p.p. a mais que o radar ⚠: **${ok(S.hv1.rules.b)}** (${f(T.fast.medLeftPct, "%")} × ${f(T.radarWatch.medLeftPct, "%")})`,
    `- (c) SPY segue o sentido em 30 min em ≥ 55%, ≥ 20 eventos: **${ok(S.hv1.rules.c)}** (${f(T.fast.confirm30, "%")} de ${T.fast.n})`,
    "",
    `### HV2: recuo em perna grande = continuação — **${S.hv2.approved ? "aprovada" : "reprovada"}**`,
    "",
    `- (a) SPY retoma o sentido da perna em 30 min em ≥ 60%, ≥ 20 eventos: **${ok(S.hv2.rules.a)}** (${f(T.cont.confirm30, "%")} de ${T.cont.n})`,
    `- (b) movimento médio do SPY em 30 min no sentido da perna > 0: **${ok(S.hv2.rules.b)}** (${f(T.cont.meanFwd30)} z)`,
    `- (c) bootstrap por pregão p < 0,05: **${ok(S.hv2.rules.c)}** (p = ${f(T.contP)})`,
    "",
    "### Por sessão (teste, virada rápida)",
    "",
    "| Sessão | Eventos | Tarde à virada | Sobrava | SPY segue em 30 min |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...Object.entries(T.bySes).map(([k, x]) => `| ${SES[k]} | ${x.n} | ${f(x.medLateMin, " min")} | ${f(x.medLeftPct, "%")} | ${f(x.confirm30, "%")} |`), // prettier-ignore
    "",
    "## Treino (onde os parâmetros foram escolhidos)",
    "",
    ...table(S.train),
    "",
    "## Como ler",
    "",
    '- **Velocidade × acerto**: um aviso mais rápido sai mais perto da virada, mas a nota é feita dos próprios preços e não antecipa o SPY. Se o acerto do lado ficar perto de 50%, o aviso diz "virou agora", não "vai continuar".',
    "- **Resolução**: o diário tem um ponto a cada 5 min. No app e no push a trilha termina no preço ao vivo, então o aviso sai no minuto em que a volta passa do limite.",
    "- Pontos vizinhos se sobrepõem; o bootstrap sorteia pregões inteiros. O diário cresce todo dia e o estudo se refaz sozinho: veredito firme com ≥ 60 pregões no teste. Não reajustar os parâmetros pelo resultado.",
    "",
  ].join("\n");
}

async function main() {
  const j = JSON.parse(await readFile(new URL("data/pend-accuracy-journal.json", ROOT), "utf8"));
  const pts = decorate(unpackJournal(j)).filter((p) => p.ses);
  const S = fastTurnStudy(pts);
  const meta = { generated: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC", n: pts.length, params: FT }; // prettier-ignore
  await writeFile(
    new URL("data/fast-turn-study.json", ROOT),
    JSON.stringify({ meta, ...S }, null, 1) + "\n",
  );
  await writeFile(new URL("docs/ESTUDO-VIRADA-RAPIDA.md", ROOT), renderDoc(S, meta));
  const T = S.test;
  console.log(`HV1 ${S.hv1.approved ? "aprovada" : "reprovada"}: ⚡ ${T.fast.n} ev, ${T.fast.medLateMin} min × radar ⚠ ${T.radarWatch.medLateMin} min, segue ${T.fast.confirm30}% | HV2 ${S.hv2.approved ? "aprovada" : "reprovada"}: ${T.cont.n} ev, retoma ${T.cont.confirm30}% p=${T.contP}`); // prettier-ignore
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
