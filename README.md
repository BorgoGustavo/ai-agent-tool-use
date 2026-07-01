# ai-agent-tool-use

Um **agente de IA** que cumpre tarefas de múltiplos passos **chamando ferramentas reais**
(function calling): ele decide qual ferramenta usar, executa, lê o resultado e segue até
concluir o objetivo. O loop é escrito à mão — a mecânica fica transparente, sem framework.

## Como funciona

1. Você dá um objetivo em linguagem natural.
2. O agente escolhe uma ferramenta, executa, lê o resultado e decide o próximo passo.
3. Repete até responder (com limite de passos).

Ferramentas registradas:

- `buscar_clima` — previsão do tempo via Open-Meteo (keyless).
- `calcular` — avaliador aritmético seguro (sem `eval`).
- `criar_lembrete` — grava um lembrete em `lembretes.json`.
- `buscar_web` — busca na Wikipedia (keyless).

## Rodando

```bash
npm install
# modo mock (offline, determinístico — não precisa de chave):
MOCK=1 npm run dev -- "Qual a previsão pra São Paulo amanhã? Se for chover, cria um lembrete pra levar guarda-chuva."
# modo real: copie .env.example para .env e coloque OPENAI_API_KEY
npm run serve   # demo web em http://localhost:3000
```

## Exemplo (objetivo → passos → resposta)

Objetivo: *"Qual a previsão pra São Paulo amanhã? Se for chover, cria um lembrete pra levar guarda-chuva."*

```text
[passo 1] buscar_clima (ok)
  args: {"cidade":"São Paulo","dia":"amanha"}
  → {"cidade":"São Paulo","dia":"amanha","chanceChuvaPct":80,"tempMaxC":22,"tempMinC":16,"vaiChover":true}

[passo 2] criar_lembrete (ok)
  args: {"texto":"Levar guarda-chuva"}
  → {"ok":true,"lembrete":{"texto":"Levar guarda-chuva","quando":null}}

=== resposta ===
Objetivo processado (modo mock) usando: buscar_clima, criar_lembrete.
```

O agente consulta o clima, vê que vai chover e **decide** encadear a criação do lembrete —
o passo condicional que mostra o agente raciocinando sobre o resultado, não só executando.

## Modos

- **Mock (padrão sem chave):** um planner por regras encadeia as ferramentas usando seus
  mocks — 100% offline e determinístico. É o que os testes exercitam.
- **Real (`OPENAI_API_KEY`):** o modelo decide as ferramentas via function calling e elas
  executam de verdade (Open-Meteo e Wikipedia são keyless, então rodam sem custo).

## Stack

TypeScript + Node (ESM), Zod, Vitest, Hono. Provider: OpenAI (structured tool calling).

## Testes

```bash
npm test
npm run typecheck
```
