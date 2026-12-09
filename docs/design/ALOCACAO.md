# Painel de Guarda — Carteira › Alocação

Movimento derivado do "Prumo Noturno" (`FILOSOFIA.md`) e do "Cofre Aberto" (`COFRE-ABERTO.md`), aplicado em 09/12/2026 à tela única de controle da carteira do exterior. Canvas: `alocacao-canvas.png` (gerado por `build-alocacao.py <pasta das fontes>`; valores de exemplo, fictícios).

A tela existe para ser lida na correria: abrir, ver se há algo a fazer, fechar. Por isso ela tem uma pergunta só no topo — "o que fazer agora?" — e a resposta vem antes de qualquer número. Quando não há nada, ela diz isso em verde, grande, e se cala. Quando há, o cartão de ação ocupa a frente: o ticker, o verbo, o motivo numa frase, os números para copiar e os passos numerados na ordem em que o BTG exige.

O tempo manda na tela. Uma faixa fina no topo diz em que momento do dia você está, no horário de Brasília: pré-mercado (só ações inteiras), pregão (pode fração), antes de fechar (últimos minutos para mexer no BTG) e noite (janela fechada, os stops GTC seguem trabalhando). A faixa muda de cor só quando o momento pede atenção.

Uma cor tem um sentido por vez: vermelho é agir ou perigo (emergência, conferir stop, sem proteção), âmbar é atenção (redução de estágio), verde é "em ordem", periwinkle é o stop. Número grande só para o que decide: exposição, queda do topo, regime e volatilidade. O resto mora no detalhe recolhido.

Todo termo técnico leva um "i" com três respostas curtas: o que é, como ler, o que fazer. Nenhuma explicação fica solta na tela.

## Como isso vira interface

1. **Faixa do momento** (`momentOf`): abertura, pregão, antes de fechar (18:30–20h) e noite (20h–6h).
2. **Quatro números** (`.al-kpis`): Exposição × alvo e faixa, Queda do topo, Regime (Nasdaq × MM200), Volatilidade × meta; linha "se todos os stops dispararem".
3. **Cartões de ação** (`actionCard`): um por ativo, na prioridade do motor; números com ⧉; passos com botão de confirmação (Cancelei → Vendi → Digitei o stop); "Ignorar hoje" (nunca na emergência).
4. **Em andamento**: o cartão aprovado espera a próxima foto do BTG confirmar (conciliação, tolerância 5%).
5. **Não operar** em verde quando nada foi atingido.
6. **Posições** em tabela compacta (estágio em bolinhas, distâncias a S1/MM50/S3, estado do stop, beta) e **Detalhes por ativo** recolhidos (níveis, cenários do stop, informar o stop do BTG, alteração externa, histórico).
7. **Ajustes** recolhidos, com o padrão ao lado de cada parâmetro; recompor marcado como experimental.
