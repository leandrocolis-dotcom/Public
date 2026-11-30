# Long & Short: o jeito simples

Onde fica: **Carteira › Long & Short**. Na própria aba, o bloco **“Como usar”** mostra este mesmo texto.

## A ideia em uma frase

Você tem **dois ETFs que brigam entre si**: um ganha quando o mercado sobe (ex.: SOXL) e o outro ganha quando ele cai
(ex.: SQQQ). A aba olha os dois o dia todo e te diz **qual mexer, quanto e a que preço**. Você só obedece a lista.

## Os 5 passos

1. **Uma vez só: monte a dupla.** Os dois ETFs precisam estar na sua carteira. Monte a dupla em
   **Carteira › Duplas L/S**. Sem dupla, a aba fica vazia.
2. **Todo dia, antes de operar: o plano (1 minuto).** Abra **“Plano do dia”**.
   - Capital: já vem preenchido.
   - Viés: o que você acha hoje? **alta**, **baixa** ou **neutro**.
   - Gatilho: em poucas palavras, o que te faria comprar (ex.: “SOXX acima de 250”).
   - Direcional: **deixe 0** se não souber. Com 0 o app só administra o que você já tem: ele não abre uma ponta
     sozinha, porque uma ponta só já desvia mais que 0,25x do plano neutro (auditoria de 30/11/2026).
   - Toque em **Salvar**. Sem plano o app não deixa comprar (vender sempre pode).
3. **Durante o dia: olhe só “Ordens agora”.** É uma lista de tarefas. Faça de cima para baixo.
   - **▼ rosa = vender** (tira risco). Faça primeiro.
   - **▲ verde = comprar.**
   - **⊘ cinza = ainda não pode.** Espere; ela libera sozinha.
4. **Na corretora: copie o que a ordem diz.** Quantidade, ativo e preço, em **ordem limitada**. Comprou? Coloque o
   **stop** que a ordem mostra. Apareceu **“↥ SUBIR STOP”**? Suba o stop para o valor indicado.
   Apareceu **“⚑ DEFINIR STOP”**? A posição está sem stop: ponha o valor indicado na corretora. Às 15:45 pode
   aparecer **“ZERAR … EOD-01”**: regra de não dormir com ETF alavancado sem os 5 filtros de overnight.
5. **Tela rosa cobrindo tudo: pare.** Você bateu o limite de perda do dia (2% do capital) ou uma trava importante.
   Venda o que ela mandar e não opere mais hoje.

## Pode ignorar

- **“Cadastro e parâmetros”**: já vem pronto. Não precisa mexer.
- **“Detalhes”** do cartão do par, VWAP, ATR, “R”: são para quem quiser. A ordem já vem calculada com eles.
- **“Ignorar”**: opcional. **“Executei”**: opcional, mas sem ele a ordem que você já fez continua na lista até a
  próxima foto do BTG (**não repita**) e o aumento da vencedora não libera.
- **Alertas**: são o motivo das ordens. Se a lista de ordens está em dia, pode não ler.

## Exemplo de um dia

- 9h (NY), antes da abertura: plano salvo. SOXL × SQQQ, viés **alta**, gatilho “SOXX acima de 250”, direcional 0.
- 10h15: aparece **“▼ VENDER 92 SQQQ · limite 19,70”**. Na corretora: venda limitada de 92 SQQQ a 19,70. Feito.
- Logo depois: **“↥ SUBIR STOP SOXL para 30,36”**. Na corretora: muda o stop do SOXL para 30,36.
- Uma linha cinza **“⊘ comprar 46 SOXL — aguarda…”**: não faz nada; quando liberar, ela fica verde.

Quer ver isso acontecendo sem risco? No bloco “Como usar”, toque em **“Fazer o tour guiado”**: é um exemplo
fixo e não mexe na sua carteira. Manual completo: [`MANUAL.md`](MANUAL.md).

Material educacional; não é recomendação de investimento. O app não envia ordens: quem executa é você.
