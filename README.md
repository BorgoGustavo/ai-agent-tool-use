# ai-agent-tool-use

Um **agente de IA** que cumpre tarefas de múltiplos passos **chamando ferramentas reais**
(function calling): ele decide qual ferramenta usar, executa, lê o resultado e segue até
concluir o objetivo.

> Por que isso importa: é o padrão por trás dos assistentes e copilotos modernos. Mostra
> que você entende orquestração de agente, não só "mandar um prompt".

## O que faz (planejado)

- Recebe um objetivo em linguagem natural (ex.: "qual a previsão pra São Paulo amanhã e
  agende um lembrete se chover").
- O modelo escolhe entre ferramentas registradas (ex.: `buscar_clima`, `criar_lembrete`,
  `calcular`, `buscar_web`), chama em sequência e raciocina sobre os resultados.
- Loop de agente com limite de passos, logs de cada chamada e tratamento de erro por ferramenta.

## Stack (prevista)

- **TypeScript** + **Node**
- **OpenAI / Gemini** function calling (tool use)
- **Zod** para definir o schema de cada ferramenta
- Ferramentas reais: 1 API pública (clima ou similar) + utilitários locais

## Status

⏳ Planejado. Detalhamento completo entra em `PLAN.md` quando começarmos este projeto
(depois do `structured-extraction-llm`).
