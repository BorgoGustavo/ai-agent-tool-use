# Design — ai-agent-tool-use (v1)

> Peça de portfólio. Agente de IA que cumpre objetivos de múltiplos passos chamando
> ferramentas reais (function calling), com loop escrito à mão para deixar a mecânica
> transparente. Segue a filosofia do `structured-extraction-llm`: **OpenAI only,
> mock-first, tudo validado por Zod, sem framework de agente.**

## Objetivo

Demonstrar design de agente com uso de ferramentas: o modelo recebe um objetivo em
linguagem natural, decide qual ferramenta usar, executa, lê o resultado e itera até
concluir. Cada passo é registrado e exibido no CLI e na demo web.

**Objetivo-vitrine:** *"Qual a previsão pra São Paulo amanhã? Se for chover, cria um
lembrete pra levar guarda-chuva."* → `buscar_clima` → (raciocina sobre a chuva) →
`criar_lembrete`. O passo condicional (decidir criar o lembrete a partir do resultado do
clima) é o destaque: mostra o agente raciocinando sobre o resultado, não só encadeando.

## Decisões fechadas

- **Cenário:** assistente do dia a dia.
- **Ferramentas (4):** `buscar_clima`, `calcular`, `criar_lembrete`, `buscar_web`.
- **Loop:** manual, próprio, sobre o function calling da OpenAI (sem framework de agente).
- **Superfície v1:** CLI **e** demo web (chat com trace de passos), reusando o Hono do
  projeto #1.
- **Provider:** OpenAI apenas; mock-first (roda sem chave).

## Ferramentas

| Tool | Fonte | Chave? | Notas |
|------|-------|--------|-------|
| `buscar_clima` | Open-Meteo (previsão + geocoding cidade→coordenadas) | Não | Satisfaz o requisito do PLAN de "≥1 API pública real" |
| `calcular` | Avaliador de expressão seguro (sem `eval`) | Não | Aritmética básica; entrada validada |
| `criar_lembrete` | Grava em `lembretes.json` local | Não | Simples e verificável; sem serviço externo |
| `buscar_web` | Wikipedia REST search (keyless) | Não | Fonte fixa: `GET rest.php/v1/search/page` + resumo da página. Qualidade menor que buscador real, mas estruturada, confiável e suficiente pra provar o encadeamento; mantém o projeto 100% sem chave |

O projeto inteiro roda **sem nenhuma chave** exceto a `OPENAI_API_KEY` (opcional; sem ela,
cai no modo mock).

## Estrutura de arquivos

```
src/
  index.ts          # CLI: recebe objetivo, roda o agente, imprime passos + resposta
  agent.ts          # NÚCLEO: o loop do agente (planejar→tool→resultado→repetir)
  types.ts          # Tool, AgentStep, AgentResult
  llm/client.ts     # wrapper OpenAI chat.completions com tools (function calling)
  tools/
    registry.ts     # lista de tools + conversão Zod→definição de tool da OpenAI
    clima.ts        # buscar_clima  (Open-Meteo, keyless)
    calcular.ts     # calcular       (avaliador seguro, sem eval)
    lembrete.ts     # criar_lembrete (grava em lembretes.json)
    web.ts          # buscar_web     (Wikipedia REST search, keyless)
  server.ts         # Hono server (demo web)
  app.ts            # Hono app: POST /api/agent → { steps, finalAnswer }
public/index.html   # chat da demo: mostra o trace de passos + resposta final
tests/
  tools.test.ts     # cada tool: schema valida entrada ruim; mock determinístico
  agent.test.ts     # loop encadeia ≥2 tools; respeita limite; erro de tool não derruba
samples/            # objetivos de exemplo
```

## Abstração de ferramenta (`types.ts`)

Toda ferramenta implementa a mesma interface — auto-contida, testável isolada:

```ts
interface Tool<A> {
  name: string
  description: string      // vai pro modelo decidir QUANDO usar
  parameters: ZodType<A>   // schema Zod → JSON Schema do function calling
  execute: (args: A) => Promise<unknown>   // execução real (HTTP etc.)
  mock:    (args: A) => unknown            // determinístico, offline
}
```

O `registry.ts` reúne as 4 tools e converte cada schema Zod para o formato de tool da
OpenAI (helper `zodFunction` de `openai/helpers/zod`, espelhando o uso de `zodResponseFormat`
no projeto #1).

## O loop do agente (`agent.ts`)

```
messages = [system, {objetivo do usuário}]
para passo = 1..MAX_STEPS (padrão: 8):
    resposta = LLM.chat(messages, tools)
    se resposta pede tool_calls:
        para cada tool_call:
            valida args com Zod  → se inválido, devolve o erro como resultado da tool
            executa (ou mock)    → try/catch: erro vira string de resultado, NÃO derruba
            registra AgentStep {tool, args, resultado|erro}
        anexa mensagens (assistant + tool results) e continua o loop
    senão (resposta final):
        retorna { steps, finalAnswer }
se estourar MAX_STEPS → retorna com aviso "limite de passos atingido"
```

**Robustez (DoD):** erro de ferramenta é capturado e devolvido ao modelo como resultado da
tool, então o agente pode se recuperar em vez de quebrar. Args inválidos (falha do Zod)
seguem o mesmo caminho: viram mensagem de erro pro modelo corrigir.

`AgentResult = { steps: AgentStep[], finalAnswer: string, stoppedReason: 'final' | 'limite' }`.

## Modo mock

Sem OpenAI não há modelo pra *decidir* as tools, então o modo mock precisa de um planner.

- **Modo real** (`OPENAI_API_KEY` presente e `MOCK` desligado): planner = OpenAI; tools
  executam de verdade (Open-Meteo/Wikipedia são keyless, então rodam sem custo).
- **Modo mock** (`MOCK=1` ou sem `OPENAI_API_KEY`): **planner mock por regras** — inspeciona
  o objetivo (ex.: contém "clima"/"previsão" + "cho/chuva"/"lembrete") e emite uma sequência
  fixa de tool_calls; as tools usam seus `mock`. Fica **100% offline e determinístico** — é
  o que os testes exercitam. `isMockMode()` replica a regra do projeto #1
  (`MOCK === '1' || !OPENAI_API_KEY`).

## Superfícies

- **CLI (`index.ts`):** `npm run dev -- "<objetivo>"` → imprime cada passo (tool, args,
  resultado) e a resposta final; aviso de modo mock no stderr (padrão do projeto #1).
- **Web (`server.ts` / `app.ts` / `public/index.html`):** Hono; `POST /api/agent` recebe o
  objetivo e retorna `{ steps, finalAnswer }` em JSON; UI = chat vanilla que renderiza o
  trace de passos (badges de tool) + a resposta. Streaming (SSE) fica como polish futuro;
  v1 retorna o resultado completo de uma vez.

## Config, scripts e testes

- **`.env.example`:** `OPENAI_API_KEY=`, `OPENAI_MODEL=gpt-4o-mini`, `MOCK=`. Nenhuma outra chave.
- **`.gitignore`:** `node_modules/`, `dist/`, `.env`, `*.log`, `.DS_Store`, `lembretes.json`.
- **Scripts (iguais ao #1):** `dev`, `serve`, `test`, `test:watch`, `typecheck`.
- **Vitest:**
  - `tools.test.ts`: cada tool rejeita entrada inválida pelo schema e o `mock` retorna forma determinística.
  - `agent.test.ts`: com o planner mock, o agente encadeia ≥2 tools no objetivo-vitrine;
    respeita `MAX_STEPS`; uma tool que lança exceção é tratada e o loop segue (não derruba).

## Definition of Done (v1)

- [ ] Agente resolve um objetivo multi-passo encadeando ≥2 ferramentas.
- [ ] Falha de ferramenta é tratada sem derrubar o agente.
- [ ] README com exemplo real objetivo → passos → resultado.
- [ ] Demo web funcional (trace de passos + resposta).

## Fora de escopo (v2 / depois)

- Streaming ao vivo dos passos na web (SSE).
- Memória curta / contexto acumulado entre execuções.
- Busca web via API real (Brave/Tavily).
- Deploy da demo no ar (fase seguinte, como no projeto #1).
