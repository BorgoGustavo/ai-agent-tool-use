# Plano — ai-agent-tool-use

> Rascunho de alto nível. Será detalhado (escopo final, arquitetura, passos) quando
> iniciarmos este projeto, após concluir o `structured-extraction-llm`.

## Objetivo

Demonstrar design de agente com uso de ferramentas: o modelo planeja, chama ferramentas
(function calling), lê resultados e itera até cumprir o objetivo.

## Escopo provável

**v1 (MVP)**
- Loop de agente com 3–4 ferramentas registradas (cada uma com schema Zod).
- Ao menos 1 ferramenta que chama uma **API pública real** (ex.: clima).
- Limite de passos, logs por chamada de ferramenta, tratamento de erro.
- CLI: recebe o objetivo, mostra o raciocínio/passos e a resposta final.

**v2 (stretch)**
- Memória curta entre passos / contexto acumulado.
- UI de chat simples para a demo no ar.

## Pontos a decidir (na hora)

- Quais ferramentas (clima, busca web, calculadora, agenda…).
- Loop manual de tool-calling vs. framework leve.
- Provider (OpenAI / Gemini).

## Definition of Done (v1)

- [ ] Agente resolve um objetivo multi-passo encadeando ≥2 ferramentas.
- [ ] Falha de ferramenta é tratada sem derrubar o agente.
- [ ] README com exemplo real de objetivo → passos → resultado.
