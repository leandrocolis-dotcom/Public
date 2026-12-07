# Plano: cotações da Interactive Brokers (IBKR) no Pêndulo, com Yahoo de reserva

Status em 07/12/2026: **plano, nada implantado.** Depende de decisões e de configuração do usuário (Fase 0).

## Resumo

- A IBKR tem a **Web API** (REST + websocket). Para conta individual, o login só pode ser pelo
  **Client Portal Gateway**: um programa Java que precisa ficar ligado, com login no navegador da mesma
  máquina e 2FA. OAuth (login 100% automático) só para consultorias, corretoras, fundos e desenvolvedores
  terceiros, não para conta individual.
- Por isso a IBKR **não entra direto no app nem na Vercel**: precisa de uma **ponte** (gateway + script)
  que lê a IBKR e grava num lugar que o app já lê (Supabase). O Yahoo continua por baixo, e quem decide
  a fonte de cada ativo é o **frescor** do dado.
- Limite principal: **100 linhas de cotação** por usuário (padrão). O canal hoje tem 374 símbolos, 97 deles
  futuros/índices. A IBKR cobre só o que importa: carteira + ETFs do pêndulo (~90); o resto fica no Yahoo.
- **Barras do gráfico continuam no Yahoo.** O histórico da IBKR tem limite de ritmo mais duro (5 pedidos
  simultâneos) e, testado em 06/12/2026, não tem barras da sessão noturna (21h–4h de NY).

## Fatos da documentação (consultada em 07/12/2026)

| Tema                    | O que vale                                                                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Login, conta individual | Client Portal Gateway (Java), login no navegador da mesma máquina; chamadas só dessa máquina                                                                                                                       |
| Sessão                  | 1 sessão de corretagem por usuário: entrar no TWS/Desktop/Mobile pode derrubar a da API (e vice-versa)                                                                                                             |
| Manter viva             | `/tickle` (máx. 1/s); reautenticar quando `/iserver/auth/status` cair                                                                                                                                              |
| Cotação pontual         | `GET /iserver/marketdata/snapshot?conids=…&fields=…` (até 100 ativos e 50 campos; 10 pedidos/s); antes, `/iserver/accounts` e um 1º pedido "de aquecimento"                                                        |
| Tempo real              | websocket `smd+CONID+{"fields":[…]}`; a assinatura cai em 15 min (renovar a cada 10)                                                                                                                               |
| Campos úteis            | 31 último (prefixo C = fechamento anterior, H = suspenso), 84 compra, 86 venda, 7762 volume, 7741 fechamento anterior, 6509 situação do dado (R tempo real, D atrasado, Z congelado, N sem assinatura), `_updated` |
| Ritmo                   | 10 pedidos/s pelo gateway; acima disso, erro 429 e o IP fica 10 min bloqueado                                                                                                                                      |
| Linhas                  | 100 por padrão (cresce com comissões/patrimônio)                                                                                                                                                                   |
| Exigências              | conta IBKR PRO, ≥ US$ 500, assinaturas de cotação ativas, aceite de "Market Data API" no Client Portal                                                                                                             |
| Licença                 | dado só para uso próprio ligado à conta IBKR; **proibido exibir a terceiros/outros usuários**                                                                                                                      |

Fontes: interactivebrokers.com/docs/web-api (authentication, sessions, api-reference/get-md-snapshot,
ws/streaming-data), /docs/market-data/requirements e /faq, campus/ibkr-api-page/cpapi-v1.

## Desenho

```
IBKR Web API ──(gateway + ponte, máquina sempre ligada)──► Supabase: pendulo_ibkr_quotes (+ batimento)
                                                                  │
Yahoo (como hoje) ──► quotes-feed / api/quotes ──── junta por ativo: IBKR se fresca e sã, senão Yahoo ──► app
```

Regra de escolha por ativo (pura, testável, `assets/quote-source.js`):

1. IBKR vale se: situação `R` (tempo real), idade < 45 s, preço > 0 e diferença para o Yahoo < 5%.
2. Senão, Yahoo (cadeia atual: Yahoo → Yahoo spark → Nasdaq).
3. Toda cotação leva `src` (`ibkr` | `yahoo`) para a tela mostrar a origem.
4. Batimento da ponte parado há mais de 2 min = IBKR fora: tudo no Yahoo + aviso uma vez ("IBKR fora, usando Yahoo").

## Fases

| Fase                        | O que                                                                                                                                                                                                                                                     | Pronto quando                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 0. Pré-requisitos (usuário) | Conferir conta PRO e ≥ US$ 500; ver em Client Portal › Configurações › Assinaturas de cotação o que está ativo (o gratuito pode ser só Cboe One/IEX, sem consolidado nem sessão noturna) e aceitar "Market Data API"; escolher onde roda a ponte (abaixo) | Print das assinaturas + máquina escolhida                                            |
| 1. Ponte                    | Gateway + script Node (`bridge/ibkr/`): status/tickle, mapa símbolo→conid em cache, snapshot a cada 5–10 s em lotes de ≤ 100, grava em `pendulo_ibkr_quotes` e no batimento                                                                               | Tabela atualizando com `R` e `_updated` < 15 s por 1 h                               |
| 2. Supabase                 | Tabelas `pendulo_ibkr_quotes` e `pendulo_ibkr_health`; RLS: escrita só pela chave de serviço, **leitura só do usuário logado** (licença)                                                                                                                  | Leitura anônima bloqueada                                                            |
| 3. Modo sombra (1 semana)   | Junta ligada só para registrar: IBKR × Yahoo por ativo e sessão (pré, pregão, pós, noite), quedas e idade; relatório `docs/ESTUDO-IBKR-YAHOO.md`                                                                                                          | ≥ 5 pregões com diferença mediana < 0,1% e queda < 1% do tempo                       |
| 4. Troca                    | IBKR principal nos ativos cobertos; Yahoo de reserva automática; selo da fonte na linha de fontes e na carteira                                                                                                                                           | Desligar a ponte de propósito e ver o app trocar para o Yahoo em < 1 min, sem buraco |
| 5. Extras (opcional)        | Compra/venda na carteira e no Long & Short; trilha noturna gravada a partir da IBKR para o gráfico                                                                                                                                                        | —                                                                                    |

## Onde roda a ponte (decisão do usuário)

| Opção                                                             | Custo        | Prós                      | Contras                                                                   |
| ----------------------------------------------------------------- | ------------ | ------------------------- | ------------------------------------------------------------------------- |
| Mac do usuário                                                    | 0            | Simples; login 2FA na mão | Só funciona com o Mac ligado e acordado                                   |
| Servidor pequeno (VPS) com o gateway + IBeam (login automatizado) | ~US$ 5–6/mês | 24h por dia               | 2FA ainda pede aprovação no celular quando a sessão cai (≈ 1 vez por dia) |
| Supabase/Vercel                                                   | —            | —                         | **Não serve:** o gateway é um programa Java que precisa ficar ligado      |

## O que muda no código

- **Novo:** `bridge/ibkr/` (script da ponte + README de instalação), `assets/quote-source.js` (regra pura) +
  `tests/quote-source.test.js`, SQL `supabase/ibkr-quotes.sql`, `docs/ESTUDO-IBKR-YAHOO.md` (fase 3).
- **Alterado:** `api/quotes.js` e a Edge Function `quotes-feed` (juntar IBKR + Yahoo; depois `npm run
build:feed` e `build:push`); `assets/quote-hub.js` (carregar `src`); linha de fontes do pêndulo (`feedLine`)
  e carteira (selo da fonte); `assets/portfolio.js`/`withNight` (preço da noite da IBKR antes do Yahoo).
- **Sem mudança:** cálculo do pêndulo, barras e gráficos (seguem no Yahoo), avisos.

## Riscos

- **Sessão única:** abrir o IBKR Mobile/Desktop pode derrubar a ponte. Saída: um 2º usuário só para a API
  (a IBKR permite; as assinaturas de cotação são por usuário e podem ser cobradas de novo).
- **Licença:** o site é público (repositório e URL). Cotação da IBKR só para o usuário logado; nunca em
  página aberta nem em arquivo do repositório.
- **Ganho real é pequeno:** em 06/12/2026, 21h50 de NY, IBKR e Yahoo diferiam 0,02%–0,09% (QQQ, TQQQ, NVDA,
  SPY). Às 21h25 o snapshot do conector da IBKR ficou ~20 min parado. O que se ganha é compra/venda ao vivo
  e uma 2ª fonte independente.
- **Futuros/índices** (ES=F, ^VIX etc.) exigem assinaturas próprias (CME, Cboe): ficam no Yahoo.
