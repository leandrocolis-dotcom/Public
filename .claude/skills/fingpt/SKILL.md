---
name: fingpt
description: >-
  Referência do FinGPT (AI4Finance, MIT): LLMs financeiros abertos, com código e docs de análise de sentimento
  de notícias, Forecaster (previsão semanal de ação com notícias + fundamentos), RAG financeiro, análise de
  relatórios, benchmark e forex. Use para consultar abordagens e prompts de IA aplicada a notícias/sentimento
  (ex.: nota de impacto das notícias do app, docs/ROADMAP-NOTICIAS.md N4) ou ao avaliar um modelo financeiro.
---

# FinGPT (referência)

Cópia enxuta em `fingpt/` desta pasta: só código e docs (sem notebooks, imagens, dados e pesos). Visão geral em `README.md` e `Use_Cases.md`; módulos em `fingpt/<Módulo>/` (Sentiment_Analysis_v3, Forecaster, Benchmark, RAG, FinancialReportAnalysis, ForexIntelligence).

## Regras
- Treino/inferência exigem GPU e pesos do Hugging Face (Llama etc.): NÃO roda neste container nem no deploy; usar como fonte de ideias, prompts e formatos.
- Antes de adotar algo: licença do modelo base, custo e dependências (regra do projeto: evitar dependência desnecessária; sem chave de API em código).
- Qualquer sinal derivado vai em modo sombra com estudo registrado antes de mexer no app.
- Não é recomendação de investimento.
