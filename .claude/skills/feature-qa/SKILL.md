---
name: feature-qa
description: Teste funcional completo de uma funcionalidade ANTES de declarar pronto ou fazer deploy em qualquer app do usuário. Use sempre que uma funcionalidade for criada, corrigida ou alterada (tela, API, banco, aviso push, robô), e sempre que o usuário mandar foto/print de um defeito. Testa a funcionalidade inteira em todas as variações: critério literal do usuário, telas, larguras, PC e celular (mouse e toque), estados de horário/sessão, dados vazios/antigos/errados, full stack, antes/depois e produção.
---

# Teste funcional de funcionalidade (feature-qa)

Por que existe: três vezes o assistente disse "concluído" sem estar. Causas registradas:
1. Trocou o critério do usuário ("até o último minuto") por um mais fácil ("até a última barra fechada").
2. Testou o cenário que escolheu, não o do usuário (horário, zoom, aparelho, gesto da foto).
3. Tratou "publicado" como "concluído".

Esta habilidade impede os três. Nenhuma etapa é opcional; se uma não puder ser feita, ela aparece como **NÃO TESTADO + motivo** no relatório.

## 1. Critério de aceite (antes de codar)

- Copie o pedido do usuário **literalmente** e quebre em itens verificáveis. Ex.: "linha do IFR e balão vão até o minuto atual, no PC (mouse) e no iPhone (toque), no pré, pregão e pós".
- Proibido reescrever o critério para um mais fraco. Na dúvida entre duas leituras, teste as duas.
- Se houver foto/print: anote horário, tela, aba, zoom, chip, aparelho, orientação e o que está errado. Esse vira o **Caso 0**, reproduzido antes de mexer no código.

## 2. Matriz de variações (monte e preencha)

Para a funcionalidade, liste cada eixo que se aplica e cruze os relevantes:

| Eixo | Variações mínimas |
|---|---|
| Aparelho/entrada | PC com mouse (hover, borda, fora da área, clique, roda), celular com toque (tocar, segurar, arrastar, borda), teclado |
| Largura | 390 (iPhone), 768, 1024, 1440 px; retrato e paisagem |
| Tela/caminho | todas as telas onde a função aparece; entrada por menu, link `?tab=`, busca, atalho; abrir/fechar/reabrir |
| Tempo/estado | cada estado de horário do app (ex.: pré, pregão, pós, noite, fim de semana, feriado), virada de estado, barra/intervalo em formação, primeiro e último ponto |
| Dados | vazio, 1 item, muitos, valor extremo, nulo, atrasado/desatualizado, formato antigo salvo (contrato), erro de rede, resposta lenta/pendurada |
| Tempo de uso | ficar parado 30–60 s (redesenho/atualização automática mantém o estado?), recarregar, voltar de segundo plano |
| Preferências | tema claro/escuro, separador decimal, filtros salvos, nuvem (outro aparelho) |
| Full stack | API (rota e cache), banco (RLS, leitura/escrita, dado antigo), robô/Edge Function/push (pacote rebuild), service worker/cache do deploy |
| Coerência | o mesmo número em todas as telas que o mostram |

Marque cada célula: ✅ verificado (com evidência), ❌ falhou, ⚠️ não testado + motivo.

## 3. Execução

1. **Caso 0 antes**: reproduza o defeito do usuário (Playwright com o mesmo horário/zoom/aparelho, ou dado congelado/relógio simulado). Se não reproduzir, NÃO corrija às cegas: diga o que difere.
2. Testes automáticos: `lint`, `format:check`, testes unitários; adicione teste que falhava antes e passa depois para cada item do critério.
3. Navegador real (Playwright, Chromium já instalado): percorra a matriz em local (`npm run dev`) e **em produção após o deploy**. Use `devices['iPhone 13']` para toque; mouse com `page.mouse.move` até a borda e fora da área; espere o ciclo de atualização e confira que o estado se mantém.
4. Meça, não olhe: extraia do DOM/canvas/Chart.js os valores (último ponto, texto do balão, horário) e compare com a fonte de verdade (API/motor).
5. Screenshots (deviceScaleFactor 2 para o usuário) do Caso 0 antes e depois.
6. Full stack: chame a API alterada em produção, confira banco/RLS com consulta, confira que o pacote do robô/push foi refeito e publicado.
7. Estados de horário que não estão acontecendo agora: simule (relógio falso, dados gravados) e diga que foi simulado.

## 4. Relatório (formato obrigatório)

- **Critério** (itens literais do usuário).
- **Matriz** com ✅/❌/⚠️ e evidência curta (valor medido, print).
- **Caso 0**: antes × depois.
- **Não testado**: lista exata + motivo + como o usuário confirma (passos de 30 s).
- Palavra final, uma destas:
  - "Concluído" — só se TODOS os itens estão ✅ incluindo produção e o cenário do usuário.
  - "Publicado, falta confirmar X no seu aparelho" — quando algo depende do aparelho real do usuário.
  - "Não concluído" — se houver ❌.

Nunca use "pronto/concluído/resolvido" fora dessas regras.
