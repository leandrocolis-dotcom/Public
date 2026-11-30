# Dois Gestos: o modo simples do Long & Short

Prancha: `ls-simples-canvas.png` (gerada por `build-ls-simples.py`; valores de EXEMPLO). Linguagem visual: "Prumo
Noturno" (`FILOSOFIA.md`). Pedido do usuário em 30/11/2026: a aba tinha parâmetros demais; o modo simples deixa à
vista só o que se faz.

## Filosofia: "Dois Gestos"

Uma superfície de trabalho só merece existir se puder ser reduzida a dois gestos: **declarar** e **obedecer**. Tudo o
que não é um desses dois gestos é maquinaria, e a maquinaria pertence ao porão. A composição nasce do vazio: um campo
noturno profundo onde apenas duas formas recebem luz. Primeiro o compromisso escrito, depois a lista de tarefas. O olho
não escolhe; desce. O espaço negativo não é sobra, é a instrução mais forte da página: aqui não há nada para decidir.

A forma é a da folha de serviço: retângulos de cantos macios, empilhados numa única coluna, cada um com uma
borda lateral que diz o sentido antes de qualquer palavra. A ordem é numerada como um ritual — um, dois, três —
porque a sequência é o conteúdo. Nada flutua, nada compete, nada é decoração. Cada alinhamento é o fruto de uma
calibração paciente, trabalho de quem refez a mesma coluna dezenas de vezes até ela parecer inevitável.

A cor é escassa e semântica, e por isso preciosa. Rosa tira risco; menta acrescenta; cinza tracejado espera; âmbar
pede atenção; periwinkle é a mão do usuário. Nenhum tom aparece sem função, e nenhuma função aparece sem o ícone que
a sustenta na escala de cinza. O fundo é quase preto azulado, e as superfícies sobem em degraus mínimos de luz, como
camadas de vidro fosco, numa execução de mestre em que a diferença entre dois cinzas foi medida e não adivinhada.

A escala carrega a hierarquia. A ação de uma ordem é a maior voz da página, em serifa, quase caligráfica; os números
vêm em mono tabular, pequenos e exatos; os rótulos sussurram em versalete espaçado. O texto existe só onde o desenho
não basta, e mesmo então é curto: uma palavra, um verbo, uma quantidade. A tipografia é tratada como peça de
relojoaria, ajustada com atenção meticulosa ao respiro de cada linha.

O que foi recolhido continua presente, mas em silêncio: uma única faixa no rodapé, fechada, com a lista do que guarda
em letra miúda. É a promessa de que nada se perdeu, apenas desceu um andar. O resultado deve parecer o produto de um
ofício profundo, um objeto feito com paciência obsessiva, em que a simplicidade é conquista e não ausência.

## Decisões para a tela

1. **Modo simples ligado por padrão** (`prefs.lsSimple`, sincroniza na nuvem com as demais prefs). Botão no topo
   alterna "Simples" × "Completo".
2. **À vista:** faixa de status (fase do mercado e travas), avisos críticos, **① Plano do dia** e **② Ordens agora**.
   Na coluna única, também no computador.
3. **Plano numerado** com a frase "Antes de operar · 1 minuto"; quando salvo, recolhe para uma linha cinza "✓ Plano
   de hoje salvo".
4. **Ordens:** iguais às do modo completo (as regras não mudam), numeradas na ordem de execução.
5. **▸ Mais detalhes** (fechado): números da carteira, pares, alertas, cadastro e parâmetros, como usar.
