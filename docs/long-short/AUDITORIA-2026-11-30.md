# Auditoria do Long & Short no modo simples (30/11/2026)

Material educacional; não é recomendação de investimento. Backtest com 56 pregões de barras de 5 min (Yahoo,
set–nov/2026), capital US$ 25.000, 1R = US$ 125, motor e livro reais do app (`computeLs`, `buildInput`,
`recordExecution`, `setStop`). Script: `scripts/ls-backtest.mjs` (cópia do usado na auditoria).

## Conclusão

Do jeito que está, **o motor não abre posição nenhuma** (0 entradas em 56 pregões) e, quando as duas travas de
entrada são abertas no teste, **perde dinheiro** (−3 a −8R em 56 pregões) porque o stop móvel corta todo trade no
mesmo dia. Hoje ele serve para **administrar posições que você já tem** (reduzir perdedora, parcial, devolução,
stop). Isso só muda com decisão sua sobre regras (seção "Você precisa decidir").

## Verificado (com reprodução)

| #   | Falha                                                                                                                                                                                                                     | Evidência                                                                                     | Gravidade | Estado                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------- | ------------------------------------------- |
| 1   | **Trava direcional impede abrir qualquer par.** Com "Direcional = 0" (o que o manual manda), a 1ª ponta sozinha desvia ~0,9x do plano (> 0,25x) e é bloqueada (PAR-01); a 2ª nunca é avaliada junto.                      | Caso isolado: ENTRAR 154 SOXL bloqueado com plano 0 e 0,5; liberado só com plano 1,0.         | Alta      | Regra: você decide                          |
| 2   | **Filtro de volume quase nunca confirma rompimento.** Volume da barra é comparado com a média da faixa de abertura (as 3 barras mais pesadas do dia).                                                                     | SOXL × SQQQ: ~2.500 barras com rompimento de preço, 26 confirmadas (~1%).                     | Alta      | Regra: você decide                          |
| 3   | **Saídas do fim do dia escondidas no modo simples.** EOD-01/02 ("zere se não for 5 de 5") e SWG-01 (decaimento/prazo) eram só alertas, dentro de "Mais detalhes"; a lista dizia "Nada a fazer: manter".                   | Filtro "tamanho ≤ 50% do maior do dia" falha sempre que a posição não foi reduzida no dia.    | Alta      | **Corrigido**: viram ordens em Ordens agora |
| 4   | **Posição sem stop não tinha saída.** Sem stop gravado (posição da carteira ou compra sem "Executei"), P1 nunca dispara e SEM-STOP trava todas as compras, sem aviso no modo simples.                                     | `legMetrics.stopHit` exige stop gravado.                                                      | Alta      | **Corrigido**: cartão "⚑ DEFINIR STOP"      |
| 5   | **"Executei opcional" não se acerta sozinho.** Sem ele: a ordem feita fica na lista até a próxima foto do BTG (risco de repetir), a redução do par não é marcada e o aumento da vencedora nunca libera (DEC-03 "oposta"). | Caso isolado: depois de vender 92 SQQQ sem Executei, P6 fica bloqueado; com Executei, libera. | Média     | **Corrigido no manual** (texto era falso)   |
| 6   | **Stop executado pela corretora não entra no livro.** Perda realizada, perdas seguidas, stops por ativo e reentrada em 15 min não contam → RSK-01 (limite diário), RSK-02, BEH-02 e REENTRADA subestimam.                 | `recordExecution` só conta stop se o usuário tocar Executei numa ordem DEC-07/SES-03.         | Alta      | Melhoria proposta (abaixo)                  |
| 7   | **Capital do dia = conta offshore inteira** (vem preenchido com carteira + caixa). R, concentração e limites saem do patrimônio total, não do capital de trading.                                                         | `state.lsPlanCap = Math.round(c.account)`.                                                    | Média     | Você decide                                 |
| 8   | **Viés e gatilho do plano não mudam nada.** O motor só lê "plano preenchido" e o direcional; viés "alta" não impede entrar na ponta bear.                                                                                 | `computeLs` usa `plan.ok` e `dirPlan`; `bias`/`trigger` só são validados.                     | Média     | Você decide                                 |
| 9   | Regras de pré-mercado para entrada (50% do tamanho) nunca agem: o gatilho exige a faixa de abertura (9:30–9:45).                                                                                                          | `breakout` retorna nulo antes do fim da faixa.                                                | Baixa     | Registro                                    |

## Backtest (portas de entrada abertas só no teste)

| Cenário (SOXL × SQQQ salvo indicação)           | Entradas | Resultado | Queda máx. | Acerto | Ganho/perda médio |
| ----------------------------------------------- | -------- | --------- | ---------- | ------ | ----------------- |
| Regras atuais                                   | 0        | 0         | 0          | –      | –                 |
| Só sem a trava direcional                       | 18       | −1,0R     | −3,2R      | 28%    | +0,65R / −0,33R   |
| Sem as duas travas, segura overnight            | 116      | −5,4R     | −7,8R      | 34%    | +0,55R / −0,36R   |
| Sem as duas travas, zera às 15:45 sem 5 filtros | 116      | −3,2R     | −7,6R      | 34%    | +0,60R / −0,36R   |
| TQQQ × SOXS, sem as duas travas, zera às 15:55  | 112      | −8,3R     | −9,8R      | 39%    | +0,45R / −0,41R   |

Leitura: 100% dos trades terminam no stop móvel no mesmo dia (zerar às 15:55 não mudou nada: não sobra posição);
o ganho médio de +0,55R não paga a frequência de stops. As reduções P4/P5 (devolução e parcial) **ganham**
(+3 a +5R cada grupo); a perda vem toda do P1 (stop). O ponto fraco é a largura do stop móvel.

### Largura do stop (portas abertas, zera às 15:45 sem os 5 filtros)

| Stop inicial / móvel                                | SOXL × SQQQ: resultado · queda máx. | TQQQ × SOXS: resultado · queda máx. |
| --------------------------------------------------- | ----------------------------------- | ----------------------------------- |
| 1,5 ATR, móvel (regra atual)                        | −3,2R · −7,6R                       | +0,7R · −4,8R                       |
| 1,5 ATR, sem stop móvel                             | +0,4R · −7,0R                       | –                                   |
| 3 ATR, móvel                                        | +1,8R · −5,2R                       | −2,5R · −5,5R                       |
| 4,5 ATR, móvel                                      | +2,6R · −2,7R                       | −0,2R · −3,0R                       |
| 4,5 ATR, só sem a trava direcional (volume mantido) | +0,3R · −0,9R (18 trades)           | –                                   |

Leitura: o stop mais largo **corta a queda máxima nos dois pares** (−7,6 → −2,7R e −4,8 → −3,0R), mas o
resultado fica em torno de zero e muda de sinal entre pares: **não há vantagem comprovada na entrada por
rompimento**. 56 pregões e ~100 trades por par: ±3R equivale a ±1,5% do capital, dentro do ruído.

## Melhorias propostas (ganho × risco)

1. **Entrada do par como unidade** (corrige 1): quando o plano é neutro, P7 sugere as duas pontas juntas, com
   quantidades que zeram o beta (exposição × beta igual nas duas); PAR-01 passa a valer para o par depois da
   ordem conjunta. Teste que refutaria: 2 semanas em registro com desvio do par > 0,25x em mais de 20% do tempo.
2. **Volume relativo à mesma hora** (corrige 2): comparar a barra com a média da mesma barra de 5 min nos últimos
   10 pregões, não com a faixa de abertura.
3. **Stop inicial de 4,5 ATR de 15 min (hoje 1,5)**: reduz a queda máxima nos dois pares testados; não promete
   ganho. Teste que refutaria: queda máxima maior que a da regra atual em 2 semanas de registro.
4. **Reconhecer stop da corretora** (corrige 6): se a foto do BTG mostra a ponta zerada e o preço tocou o stop
   gravado desde a última foto, registrar como stop (realizado ≈ stop − preço médio) e contar nas travas;
   sem certeza, perguntar "Foi o stop?" com um toque.
5. **Capital de trading separado** (corrige 7): campo próprio, sem vir preenchido com a conta inteira.
6. **Viés do plano filtra a ponta** (corrige 8): "alta" só deixa entrar/aumentar a ponta bull; "baixa" só a bear.

## O que foi alterado no app (30/11/2026)

- `ruleExits` e `missingStops` (`assets/ls-alerts.js`, puras, testadas): Ordens agora mostra ZERAR … EOD-01/02 e
  SWG-01 com o filtro que faltou, e "⚑ DEFINIR STOP" com o stop sugerido. Nenhuma regra ou parâmetro mudou.
- Manual simples e tour: textos sobre "Executei", stop e EOD corrigidos.

## Não testado

- Pré e pós-mercado (o backtest roda só o pregão regular; o Yahoo não dá volume no estendido).
- Eventos macro (P2) e aluguel/short real (dir −1).
- Custos de corretagem; spread simulado de 4 bp.
- A tela no celular com dados reais (a parte pura está testada e o build de produção passou).
