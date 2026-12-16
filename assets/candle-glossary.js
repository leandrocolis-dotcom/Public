// Explicações em linguagem simples dos padrões de vela e dos termos técnicos das abas Velas e Raio X
// (15/12/2026, pedido do usuário: "Doji, estrela… não entendo; precisa de balão em todo termo técnico").
// Puro. Padrões = descrição do desenho; nenhum foi aprovado como previsão (docs/ESTUDO-CANDLES-REVERSAO.md).

export const PATTERN_TIP = {
  Doji: "Doji: abertura e fechamento quase no mesmo preço (corpo fininho, parece uma cruz). Compradores e vendedores empataram: indecisão.",
  "Doji libélula":
    "Doji libélula: corpo fininho no topo e sombra longa para baixo (forma de T). O preço caiu bastante na vela, mas voltou até a abertura: vendedores perderam força.",
  "Doji lápide":
    "Doji lápide: corpo fininho embaixo e sombra longa para cima (T de cabeça para baixo). O preço subiu, mas voltou até a abertura: compradores perderam força.",
  "Doji pernas longas":
    "Doji pernas longas: corpo fininho com sombras longas para cima e para baixo. Muita briga na vela e ninguém venceu: indecisão forte.",
  "Doji riquixá":
    "Doji riquixá: doji de sombras longas com o corpo bem no meio da vela. Indecisão total.",
  Takuri:
    "Takuri: corpo pequeno no topo e sombra inferior muito longa (≥ 3x o corpo). Parecido com o martelo: rejeição de preços mais baixos.",
  Martelo:
    "Martelo: corpo pequeno no alto e sombra longa para baixo, depois de uma queda. O preço afundou e voltou: compradores apareceram. Possível fim da queda (precisa de confirmação).",
  Enforcado:
    "Enforcado: mesmo desenho do martelo (corpo no alto, sombra longa embaixo), mas depois de uma alta. Sinal de que vendedores já testaram derrubar o preço.",
  "Martelo invertido":
    "Martelo invertido: corpo pequeno embaixo e sombra longa para cima, depois de uma queda. Compradores tentaram subir; possível virada se a próxima vela confirmar.",
  "Estrela cadente":
    "Estrela cadente: corpo pequeno embaixo e sombra longa para cima, depois de uma alta. O preço subiu e foi rejeitado: possível topo.",
  Engolfo:
    "Engolfo: o corpo da vela cobre inteiro o corpo da vela anterior, na cor contrária. ▲ engolfo de alta (compradores tomaram o controle); ▼ engolfo de baixa.",
  Harami:
    "Harami: vela pequena cujo corpo cabe dentro do corpo grande da anterior ('grávida' em japonês). O movimento anterior perdeu força.",
  "Harami cruz":
    "Harami cruz: harami em que a vela pequena é um doji. Perda de força ainda mais clara.",
  "Linha de perfuração":
    "Linha de perfuração: após uma vela de baixa, a seguinte abre abaixo e fecha acima da metade dela. Compradores reagiram (sinal de alta).",
  "Nuvem negra":
    "Nuvem negra: após uma vela de alta, a seguinte abre acima e fecha abaixo da metade dela. Vendedores reagiram (sinal de baixa).",
  "Estrela doji":
    "Estrela doji: um doji que abre com salto (gap) depois de uma vela longa. Indecisão após um movimento forte.",
  "Estrela da manhã":
    "Estrela da manhã (3 velas): queda forte, vela pequena (a 'estrela') e vela de alta que recupera boa parte da queda. Padrão clássico de fundo.",
  "Estrela da noite":
    "Estrela da noite (3 velas): alta forte, vela pequena e vela de baixa que devolve boa parte da alta. Padrão clássico de topo.",
  "Estrela doji da manhã":
    "Estrela doji da manhã: estrela da manhã em que a vela do meio é um doji. Fundo com indecisão bem marcada.",
  "Estrela doji da noite":
    "Estrela doji da noite: estrela da noite em que a vela do meio é um doji. Topo com indecisão bem marcada.",
  "Bebê abandonado":
    "Bebê abandonado: doji isolado por saltos (gaps) dos dois lados. Raro; virada brusca.",
  "Três de dentro":
    "Três de dentro: harami confirmado pela 3ª vela, que fecha além da 1ª. Virada confirmada.",
  "Três de fora":
    "Três de fora: engolfo confirmado pela 3ª vela na mesma direção. Virada confirmada.",
  "Três soldados brancos":
    "Três soldados brancos: três velas de alta seguidas, cada uma fechando mais alto. Compradores firmes.",
  "Três soldados":
    "Três soldados: três velas de alta seguidas, cada uma fechando mais alto. Compradores firmes.",
  "Três corvos negros":
    "Três corvos negros: três velas de baixa seguidas, cada uma fechando mais baixo. Vendedores firmes.",
  "Três corvos":
    "Três corvos: três velas de baixa seguidas, cada uma fechando mais baixo. Vendedores firmes.",
  "Cinturão (belt hold)":
    "Cinturão: vela longa que abre na própria mínima (alta) ou máxima (baixa) e anda direto num sentido. Força de um lado só.",
  "Chute (kicking)":
    "Chute: duas velas cheias (marubozu) de cores opostas separadas por um salto (gap). Virada brusca.",
  Marubozu:
    "Marubozu: vela só de corpo, sem sombras: abriu na ponta e fechou na outra. Um lado dominou a vela inteira.",
  Pião: "Pião: corpo pequeno com sombras dos dois lados. Indecisão, sem vencedor claro.",
  "Onda alta":
    "Onda alta: corpo muito pequeno com sombras muito longas. Indecisão com muita volatilidade.",
  "Três métodos":
    "Três métodos: vela longa, 3 velinhas de pausa contra ela e nova vela longa a favor. A tendência continua.",
  "Tasuki gap":
    "Tasuki gap: salto (gap) a favor da tendência seguido de vela contra que não fecha o salto. A tendência continua.",
  "Vela externa":
    "Vela externa: máxima acima e mínima abaixo da vela anterior (engole a amplitude). Briga forte; vale o lado em que fechou.",
  "Vela interna":
    "Vela interna: máxima e mínima dentro da vela anterior. Pausa/compressão; o rompimento seguinte tende a definir o lado.",
};

export const TERM_TIP = {
  Veredito:
    "Veredito: resumo do score e do alinhamento dos 4 tempos. COMPRADORES = os tempos puxam para cima (procure compra no recuo, não no topo); VENDEDORES = puxam para baixo (proteja posição, não compre); AGUARDAR = tempos brigando ou sem direção: o melhor trade é não operar. Descrição, não garantia.",
  "IFR zonas":
    "Cor do IFR de cada tempo = área do gráfico: verde (≤ 30) = caiu demais, região onde a queda costuma perder força (bom para quem quer comprar, ruim para vender); rosa (≥ 70) = subiu demais, região de realizar lucro (bom para vender, ruim para comprar); cinza (30–70) = meio do caminho, o que manda é a seta.",
  "Gatilho venda":
    "Gatilho de venda: se o preço fechar abaixo deste nível, a leitura de queda se confirma. Na prática: quem tem o ativo sobe ou aciona o stop; quem não tem não compra.",
  "Gatilho compra":
    "Gatilho de compra: se o preço fechar acima deste nível, a leitura de alta se confirma. Na prática: só entre depois do fechamento acima, com stop abaixo do último fundo.",
  Volatilidade:
    "Volatilidade: tamanho dos movimentos agora contra o normal do ativo. Alta = velas grandes: use posição menor e stop mais largo. Baixa = mercado parado: rompimentos costumam falhar.",
  ATR: "ATR (Average True Range): tamanho médio de uma vela (máxima − mínima, contando saltos) nas últimas 14. Mede quanto o preço costuma andar: stop e alvos são medidos em ATR.",
  RVOL: "RVOL (volume relativo): volume de agora ÷ volume normal no mesmo horário. 1x = normal; acima de 1,5x = muito movimento; abaixo de 0,7x = pouco interesse.",
  VWAP: "VWAP: preço médio do dia ponderado pelo volume. Acima dele, quem comprou hoje está no lucro (força compradora); abaixo, no prejuízo. Na prática: em alta, o recuo até a VWAP costuma ser a compra; preço abaixo da VWAP = evite comprar e use-a como resistência.",
  IFR: "IFR 14 (Índice de Força Relativa): de 0 a 100, mede a força das altas contra as baixas nas últimas 14 velas. ≥ 70 sobrecomprado (subiu demais), ≤ 30 sobrevendido (caiu demais), 50 = equilíbrio.",
  Estrutura:
    "Estrutura: desenho dos topos e fundos. Topos e fundos subindo = tendência de alta; caindo = tendência de baixa; misturados = lateral. Aqui lida no gráfico de 60 min.",
  Viés: "Viés: direção do gráfico de 30 min, que confirma (ou não) a estrutura de 60 min.",
  Direção:
    "Direção: leitura do score em palavras (forte compra, leve compra, neutro, leve venda, forte venda).",
  Setup:
    "Setup: situação do gráfico de 5 min, onde se procura o ponto de entrada (ex. recuo na alta).",
  Gatilho: "Gatilho: o gráfico de 1 min, que mostra se a entrada está acontecendo agora.",
  Momentum: "Momentum: força e velocidade do movimento mais curto (1 min).",
  Score:
    "Score (−100 a +100): soma ponderada da direção dos 4 tempos (60, 30, 5 e 1 min). Positivo = compradores, negativo = vendedores. Mede direção, não chance de acerto.",
  Qualidade:
    "Qualidade (0–100): quantos itens do checklist da entrada estão a favor (tendência, alinhamento, VWAP, volume, risco/retorno). Não é probabilidade de ganho.",
  Alinhamento:
    "Alinhamento: quanto dos tempos gráficos apontam para o mesmo lado. Alto = todos concordam; conflito = tempos brigando.",
  Pullback:
    "Pullback (recuo): queda curta dentro de uma alta, que costuma ser o ponto de entrada mais barato.",
  "Failure swing":
    "Failure swing (Wilder): o IFR tenta passar do topo/fundo anterior e falha. Sinal de que a força virou.",
  Divergência:
    "Divergência: preço e IFR apontando para lados diferentes. Ex.: preço faz fundo mais baixo e o IFR fundo mais alto = queda perdendo força (altista).",
  Cardwell:
    "Faixas de Cardwell: em tendência de alta o IFR costuma ficar entre 40 e 80 (recuos param em 40–50); em baixa, entre 20 e 60.",
  Gap: "Gap (salto): abertura longe do fechamento anterior, deixando um vazio no gráfico.",
  "Vela provisória":
    "Vela provisória: a vela que ainda está se formando (tracejada). Leitura só vale quando ela fecha.",
};

/** Balão de um padrão (nome do app → explicação); desconhecido = null. */
export const patternTip = (name) => PATTERN_TIP[name] ?? PATTERN_TIP[String(name).split(" (")[0]] ?? null; // prettier-ignore

const NAMES = Object.keys(PATTERN_TIP).sort((a, b) => b.length - a.length);
const RE = new RegExp(
  `(${NAMES.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
  "gi",
);
/** Em texto JÁ escapado, cada nome de padrão vira wrap(nome, explicação) (uma passada: não reprocessa o balão). */
export function tipPatterns(html, wrap) {
  return String(html).replace(RE, (m) => {
    const k = NAMES.find((n) => n.toLowerCase() === m.toLowerCase());
    return wrap(m, PATTERN_TIP[k]);
  });
}
