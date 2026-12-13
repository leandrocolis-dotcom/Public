# etf-portfolio

# AI strategy
Use Haiku for simple tasks; Sonnet for main dev; Opus for complex arch or if Sonnet fails 2x.
Keep context low: Grep before Read, targeted reads only.

# Rules
Concise responses. No overengineering. No unrequested extras.

# Teste antes de deploy (regra fixa do usuário, 11/12/2026)
Toda funcionalidade criada, corrigida ou alterada passa pela habilidade `feature-qa` (`.claude/skills/feature-qa/SKILL.md`) e pelo agente `feature-qa` (`.claude/agents/feature-qa.md`) ANTES do merge/deploy e antes de dizer "pronto": critério = pedido literal do usuário; foto do usuário = Caso 0 reproduzido antes e depois; matriz PC (mouse) × celular (toque) × larguras × telas × estados de horário × dados × full stack, em local e em produção. Só dizer "Concluído" com tudo verificado; senão "Publicado, falta confirmar X no seu aparelho" ou "Não concluído".

# Orquestrador de skills (regra fixa do usuário, 13/12/2026)
Em todo desenvolvimento, no início e em paralelo com a leitura do código, chame o agente `skill-orchestrator` (`.claude/agents/skill-orchestrator.md`) com o pedido literal do usuário; ele checa todas as skills de `.claude/skills/INDEX.md` e sugere como usá-las para melhorar o motor. Detalhes no `CLAUDE.md` da raiz. Ao instalar/remover skill: `node scripts/build-skills-index.mjs`.
