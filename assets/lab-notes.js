// Quadro de notas do Laboratório (Gatilhos › Notas, 08/12/2026, pedido do usuário): hipóteses do estudo das
// sessões (docs/ESTUDO-SESSOES.md) registradas em 08/12/2026, com regra de status FIXA (não reajustar pelo
// resultado) e a interpretação em linguagem direta. O robô do fechamento (scripts/session-study.mjs) chama
// updateNotes todo dia: só escreve nota nova quando um status muda ou a amostra cruza 60/100 pregões.
// Só direcionamento: não gera ordem, regra nem aviso. Material educacional; não é recomendação de investimento.

export const STATUS = {
  obs: "Em observação",
  up: "Se confirmando",
  ok: "Confirmada",
  no: "Reprovada",
};

const pct = (x) => (x == null ? "—" : `${Math.round(x * 100)}%`);
const n2 = (x) => (x == null ? "—" : (Math.round(x * 100) / 100).toFixed(2));
const pOfR = (r, n) => {
  if (r == null || n < 4) return 1;
  const t = Math.abs(r * Math.sqrt(n - 2)) / Math.sqrt(Math.max(1e-12, 1 - r * r));
  const x = t / Math.SQRT2;
  const k = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * k - 1.453152027) * k + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-x * x); // prettier-ignore
  return 1 - erf;
};

/**
 * Hipóteses registradas em 08/12/2026. judge(a) recebe o resultado de analyze() e devolve
 * { st, now } (status e o número de hoje em texto); guide[st] = o que fazer, em linguagem direta.
 */
export const HYPS = [
  {
    id: "H1",
    title: "Nota do pêndulo às 9h30 com convicção indica o lado do pregão",
    judge(a) {
      const h = a.cap?.sOpenVsIntra?.hit ?? {};
      const st = h.n >= 60 && h.hit >= 0.6 && h.p < 0.05 ? "ok" : h.n >= 60 && h.hit < 0.53 ? "no" : h.hit >= 0.58 && h.p < 0.2 ? "up" : "obs"; // prettier-ignore
      return {
        st,
        now: `acertou o lado em ${pct(h.hit)} de ${h.n ?? 0} dias com nota ≥ +20 ou ≤ −20`,
      };
    },
    guide: {
      ok: "Use a nota das 9h30 como viés do pregão: acima de +20, lado comprado; abaixo de −20, lado defensivo.",
      up: "Dá para dar um leve viés a favor da nota de abertura, com posição menor. Ainda não é regra.",
      obs: "Ainda não use a nota de abertura para prever o pregão.",
      no: "Não use a nota de abertura para prever o pregão: ela não acertou mais que o acaso.",
    },
  },
  {
    id: "H2",
    title: "Abertura neutra (nota entre −20 e +20) é o dia mais traiçoeiro",
    judge(a) {
      const v = a.bySign?.[1] ?? {};
      const st = v.n >= 30 && v.rev >= 0.6 ? "ok" : v.n >= 30 && v.rev < 0.5 ? "no" : v.n >= 15 && v.rev >= 0.6 ? "up" : "obs"; // prettier-ignore
      return { st, now: `virou contra a abertura em ${pct(v.rev)} de ${v.n ?? 0} aberturas neutras; pregão médio ${n2(v.intra)}σ` }; // prettier-ignore
    },
    guide: {
      ok: "Com abertura neutra, reduza o tamanho ou espere a nota sair da faixa neutra antes de entrar.",
      up: "Com abertura neutra, prefira posição menor: é o cenário em que o dia mais vira.",
      obs: "Abertura neutra ainda sem leitura clara: trate como um dia comum.",
      no: "Abertura neutra não foi mais traiçoeira que os outros dias: não precisa reduzir por isso.",
    },
  },
  {
    id: "H3",
    title: "Troca de faixa do pêndulo só vale depois de se manter 30 min",
    judge(a) {
      const r = a.evBy?.find((x) => x.s === "reg") ?? {};
      const k = Math.round((r.n ?? 0) * (r.conf ?? 0));
      const st = k >= 100 && r.f60conf >= 0.1 ? "ok" : k >= 100 && r.f60conf <= 0 ? "no" : r.f60conf >= 0.1 ? "up" : "obs"; // prettier-ignore
      return {
        st,
        now: `${k} trocas confirmadas no pregão; o SPY andou ${n2(r.f60conf)}σ a favor na hora seguinte`,
      };
    },
    guide: {
      ok: "Aviso de troca de faixa: espere 30 min. Se a faixa nova se mantiver, aí sim ajuste a posição.",
      up: "Não reaja ao aviso de troca na hora: espere ele se manter 30 min.",
      obs: "Trocas de faixa ainda sem leitura: não opere por elas.",
      no: "Nem a troca confirmada antecipou o mercado: use o aviso só como informação.",
    },
  },
  {
    id: "H4",
    title: "Depois de um pregão forte, o mercado devolve até a abertura seguinte",
    judge(a) {
      const r = a.cont?.intraVsNextExt?.r;
      const n = a.cont?.intraVsNextExt?.hit?.n ?? 0;
      const st = n >= 60 && r <= -0.25 && pOfR(r, n) < 0.05 ? "ok" : n >= 60 && r > -0.1 ? "no" : r <= -0.2 ? "up" : "obs"; // prettier-ignore
      return {
        st,
        now: `correlação pregão → fechamento-abertura seguinte ${n2(r)} em ${n} noites`,
      };
    },
    guide: {
      ok: "Depois de um pregão muito forte, realize parte da posição alavancada no fechamento em vez de dormir cheio.",
      up: "Depois de um pregão muito forte, segurar alavancado à noite tem viés contra: considere realizar parte.",
      obs: "Sem leitura clara sobre a noite depois de pregão forte.",
      no: "O mercado não devolveu de forma consistente à noite: não precisa realizar por isso.",
    },
  },
  {
    id: "H5",
    title: "Pré-mercado não indica o pregão",
    judge(a) {
      const c = a.cont?.extVsIntra ?? {};
      const n = c.hit?.n ?? 0;
      const r = c.r;
      const st = n >= 60 && Math.abs(r) < 0.15 ? "ok" : n >= 60 && Math.abs(r) >= 0.3 ? "no" : Math.abs(r) < 0.15 ? "up" : "obs"; // prettier-ignore
      return { st, now: `correlação fechamento→abertura × pregão ${n2(r)}; mesmo sentido em ${pct(c.hit?.hit)} de ${n} dias` }; // prettier-ignore
    },
    guide: {
      ok: "Não decida a direção do dia pelo pré: use o pré só para ajustar preço de ordem limitada.",
      up: "Não confie no pré para a direção do dia: até agora foi cara ou coroa.",
      obs: "Pré ainda sem leitura clara.",
      no: "O pré passou a antecipar o pregão: vale olhar o sentido dele na abertura.",
    },
  },
  {
    id: "H6",
    title: "No pós-mercado o pêndulo é menos confiável",
    judge(a) {
      const p = a.cap?.pointCorr ?? {};
      const d = (p.reg?.r ?? 0) - (p.post?.r ?? 0);
      const n = a.n ?? 0;
      const st =
        n >= 60 && d >= 0.15 ? "ok" : n >= 60 && d < 0.05 ? "no" : d >= 0.15 ? "up" : "obs";
      return { st, now: `nota × SPY: ${n2(p.post?.r)} no pós contra ${n2(p.reg?.r)} no pregão` };
    },
    guide: {
      ok: "Decisão tomada no pós com base no pêndulo merece desconto: confirme no pré ou no pregão.",
      up: "No pós, dê menos peso ao pêndulo: ele descola mais do preço.",
      obs: "Sem diferença clara entre pós e pregão.",
      no: "O pêndulo é tão confiável no pós quanto no pregão.",
    },
  },
];

/** Notas iniciais (interpretação de 08/12/2026, prévia de 47 pregões). */
export const SEED = [
  { d: "2026-12-08", k: "seed-1", t: "Resumo da prévia (47 pregões)", x: "O pêndulo funciona como termômetro (diz bem o que está acontecendo) e pouco como bússola (prevê pouco). Os sinais úteis são fracos e de uma fase só de mercado: nada vira regra antes de ~100 pregões (revisar fim de fev/2027)." }, // prettier-ignore
  { d: "2026-12-08", k: "seed-2", t: "Onde o mercado anda", x: "Cerca de 65% do movimento acontece no pregão regular. A queda de novembro veio com a bolsa aberta, não à noite." }, // prettier-ignore
  { d: "2026-12-08", k: "seed-3", t: "Como ler o pêndulo à noite", x: "O SPY quase não negocia à noite; o movimento dos futuros aparece às 4h, no pré. Leia noite + pré juntos." }, // prettier-ignore
  { d: "2026-12-08", k: "seed-4", t: "Semanas", x: "Semanas de nota média muito negativa vieram seguidas de repique (10 semanas só: pista, não conclusão). Segunda tem o maior salto da abertura; quinta e sexta, os pregões mais fracos." }, // prettier-ignore
];

/** Estado das hipóteses hoje (para a tela e para o robô). */
export const judgeAll = (a) =>
  HYPS.map((h) => {
    const { st, now } = h.judge(a);
    return { id: h.id, title: h.title, st, now, guide: h.guide[st] };
  });

/**
 * Atualiza o quadro: { hyps, notes, n }. Nota nova só quando um status muda ou a amostra cruza 60/100 pregões.
 * prev = conteúdo anterior de data/lab-notes.json (ou null).
 */
export function updateNotes(prev, a, date) {
  const notes = prev?.notes?.length ? [...prev.notes] : SEED.map((s) => ({ ...s, kind: "nota" }));
  const old = Object.fromEntries((prev?.hyps ?? []).map((h) => [h.id, h.st]));
  const hyps = judgeAll(a);
  const has = (k) => notes.some((x) => x.k === k);
  for (const h of hyps) {
    const was = old[h.id];
    if (!was) {
      const k = `${h.id}-reg`;
      if (!has(k)) notes.push({ d: date, k, kind: "registro", t: `${h.id} registrada: ${h.title}`, x: `${STATUS[h.st]} (${h.now}). ${h.guide}` }); // prettier-ignore
    } else if (was !== h.st) {
      notes.push({ d: date, k: `${h.id}-${date}-${h.st}`, kind: h.st === "ok" ? "confirmou" : h.st === "no" ? "reprovou" : "mudou", t: `${h.id}: ${STATUS[was]} → ${STATUS[h.st]}`, x: `${h.title}. Hoje: ${h.now}. O que fazer: ${h.guide}` }); // prettier-ignore
    }
  }
  for (const m of [60, 100]) {
    const k = `n${m}`;
    if (a.n >= m && !has(k))
      notes.push({ d: date, k, kind: "marco", t: `Amostra chegou a ${m} pregões`, x: m === 60 ? "Primeira leitura formal: as hipóteses agora podem ser confirmadas ou reprovadas pelas regras registradas." : "Amostra cheia do plano: o status de cada hipótese vale como veredito desta fase de mercado." }); // prettier-ignore
  }
  return { v: 1, updated: date, n: a.n, from: a.from, to: a.to, hyps, notes };
}
