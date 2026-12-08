// Motor de sinais: transforma os indicadores de ta.js em um placar, um veredito em linguagem simples
// e um plano (entrada, saída e metas). Funções puras (sem DOM, sem fetch), testadas.
//
// O placar é uma CONFLUÊNCIA de sinais (quantos indicadores independentes apontam para o mesmo lado),
// não uma probabilidade. Cada voto traz o motivo em português para o usuário entender o porquê.
//
// Porta de entrada: as telas importam daqui. Base em ta-signals-base.js, diário em ta-daily.js,
// intradiário em ta-intraday.js.
export { CATS, VERDICTS, buildPlan, verdictOf } from "./ta-signals-base.js";
export {
  analyzeDaily,
  backtestDaily,
  backtestText,
  prepareDaily,
  scoreDailyAt,
} from "./ta-daily.js";
export {
  analyzeIntraday,
  brtClock,
  nyParts,
  phaseAt,
  sessionInfo,
  splitSessions,
} from "./ta-intraday.js";

// ───────────────────────── resposta final (diário + hoje) ─────────────────────────

/**
 * Junta o quadro diário (direção maior) com a leitura do dia (momento da entrada) em uma frase de ação.
 * Retorna { key, tone, headline, why, action }. `intra` pode ser null (sem dados do pregão).
 */
export function finalCall(daily, intra) {
  const dd = daily?.dir ?? 0;
  const di = intra?.dir ?? 0;
  const dTxt = daily?.verdict?.label ?? "–";
  if (!daily)
    return {
      key: "none",
      tone: "wait",
      headline: "Sem dados suficientes",
      why: "Faltam dados para analisar este ativo.",
      action: "",
    };
  if (!intra) {
    return dd > 0
      ? {
          key: "daily-buy",
          tone: "buy",
          headline:
            dd && daily.timing.status === "wait"
              ? "Bom ativo, mas espere um recuo"
              : "Tendência favorece comprar",
          why: "Leitura só do quadro diário (sem dados do pregão de hoje).",
          action: daily.timing.text,
        }
      : dd < 0
        ? {
            key: "daily-sell",
            tone: "sell",
            headline: "Tendência favorece vender ou reduzir",
            why: "Leitura só do quadro diário (sem dados do pregão de hoje).",
            action: daily.timing.text,
          }
        : {
            key: "daily-wait",
            tone: "wait",
            headline: "Aguardar",
            why: "O quadro diário está equilibrado.",
            action: daily.timing.text,
          };
  }
  if (dd > 0 && di > 0) {
    const ok = daily.timing.status === "enter" && intra.timing.status === "enter";
    return ok
      ? {
          key: "buy-now",
          tone: "buy",
          headline: "COMPRAR AGORA",
          why: "A tendência dos últimos meses e o movimento de hoje apontam para cima.",
          action: "Entrada razoável agora. Use a saída (stop) do plano de hoje.",
        }
      : {
          key: "buy-wait",
          tone: "buy",
          headline: "COMPRAR, mas espere um pouco",
          why: "Tendência e dia apontam para cima, porém o preço está esticado ou o horário não ajuda.",
          action: intra.timing.status === "wait" ? intra.timing.text : daily.timing.text,
        };
  }
  if (dd > 0 && di <= 0)
    return {
      key: "buy-dip",
      tone: "wait",
      headline: "AGUARDAR: bom ativo, dia fraco",
      why: `O quadro diário é de ${dTxt.toLowerCase()}, mas hoje o preço está sem força (abaixo da VWAP ou perdendo a faixa de abertura).`,
      action:
        "Não entre ainda. Uma entrada melhor aparece quando o preço voltar a ficar acima da VWAP.",
    };
  if (dd < 0 && di < 0)
    return {
      key: "sell-now",
      tone: "sell",
      headline: "VENDER / REDUZIR",
      why: "A tendência dos últimos meses e o movimento de hoje apontam para baixo.",
      action:
        intra.timing.status === "wait"
          ? intra.timing.text
          : "Se já tem, reduza. Se não tem, evite comprar.",
    };
  if (dd < 0 && di >= 0)
    return {
      key: "sell-bounce",
      tone: "wait",
      headline: "CUIDADO: alta de hoje é contra a tendência",
      why: "A tendência maior é de baixa e o dia está subindo: pode ser só um repique.",
      action:
        "Quem está comprado pode aproveitar para reduzir. Evite comprar com a tendência maior contra.",
    };
  if (di > 0)
    return {
      key: "intra-buy",
      tone: "wait",
      headline: "Só o dia está forte: operação curta",
      why: "A tendência maior está indefinida, mas hoje o preço está forte.",
      action: "Se entrar, é uma operação curta de um dia, com saída curta.",
    };
  if (di < 0)
    return {
      key: "intra-sell",
      tone: "wait",
      headline: "Só o dia está fraco: evite entrar",
      why: "A tendência maior está indefinida e hoje o preço está fraco.",
      action: "Melhor esperar.",
    };
  return {
    key: "wait",
    tone: "wait",
    headline: "AGUARDAR",
    why: "Nem a tendência dos últimos meses nem o movimento de hoje dão vantagem clara.",
    action: "Sem pressa: oportunidades melhores aparecem.",
  };
}
