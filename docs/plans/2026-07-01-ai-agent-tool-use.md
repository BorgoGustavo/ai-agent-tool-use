# ai-agent-tool-use Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir um agente de IA que cumpre objetivos multi-passo chamando ferramentas reais (function calling), com loop escrito à mão, exposto por CLI e por uma demo web.

**Architecture:** Um loop de agente (`runAgent`) mantém o histórico de mensagens e delega a decisão "qual ferramenta chamar / responder" a um `Planner`. Há dois planners intercambiáveis: `OpenAIPlanner` (modo real) e `MockPlanner` (modo mock, por regras, offline e determinístico). As 4 ferramentas implementam uma interface `Tool` comum (schema Zod + `execute` + `mock`). CLI e servidor Hono são cascas finas sobre `runAgent`.

**Tech Stack:** TypeScript + Node (ESM), `tsx`, Zod, Vitest, Hono + `@hono/node-server`, OpenAI SDK. APIs externas keyless: Open-Meteo (clima) e Wikipedia REST (busca).

## Global Constraints

Estas regras valem para **todas** as tarefas (copiadas verbatim do spec / CLAUDE.md):

- **Provider:** OpenAI apenas. Não introduzir outros providers.
- **Mock-first:** `isMockMode()` = `process.env.MOCK === '1' || !process.env.OPENAI_API_KEY`. Sem chave, tudo roda offline e determinístico.
- **Validação:** toda entrada de ferramenta é validada por Zod antes de executar.
- **Sem framework de agente:** o loop é escrito à mão.
- **APIs externas keyless:** Open-Meteo e Wikipedia REST — nenhuma chave além da `OPENAI_API_KEY` (opcional).
- **Modelo default:** `process.env.OPENAI_MODEL ?? 'gpt-4o-mini'`.
- **`MAX_STEPS` default:** 8.
- **Comentários em PT**, explicando o "porquê", não o "o quê".
- **Zero atribuição a IA:** nenhuma menção a assistente de IA em commits, código, PR ou docs. **NÃO** adicionar trailer `Co-Authored-By`.
- **Identidade de commit (obrigatória):** `user.name = Gustavo Borgo`, `user.email = 258350421+BorgoGustavo@users.noreply.github.com` (já configurada localmente neste repo). Rodar `git` com `-c commit.gpgsign=false`.

---

## File Structure

- `package.json`, `tsconfig.json` — scaffolding e scripts.
- `src/config.ts` — `isMockMode()`.
- `src/types.ts` — `Tool`, `ToolCall`, `ChatMessage`, `PlannerDecision`, `Planner`, `AgentStep`, `AgentResult`.
- `src/tools/calcular.ts` — ferramenta `calcular` + avaliador seguro.
- `src/tools/clima.ts` — ferramenta `buscar_clima` (Open-Meteo).
- `src/tools/lembrete.ts` — ferramenta `criar_lembrete` (grava em `lembretes.json`).
- `src/tools/web.ts` — ferramenta `buscar_web` (Wikipedia REST).
- `src/tools/registry.ts` — array `tools`.
- `src/llm/client.ts` — `OpenAIPlanner` + `toOpenAIMessages`.
- `src/agent.ts` — `runAgent` (loop) + `runOneTool` + `MockPlanner` + `selectPlanner`.
- `src/index.ts` — CLI.
- `src/app.ts` — app Hono (`POST /api/agent` + estáticos).
- `src/server.ts` — sobe o servidor.
- `public/index.html` — chat da demo.
- `tests/config.test.ts`, `tests/tools.test.ts`, `tests/agent.test.ts`, `tests/planner.test.ts`, `tests/llm.test.ts`, `tests/app.test.ts`.
- `samples/objetivos.txt` — objetivos de exemplo.
- `README.md` — atualizado com exemplo real objetivo→passos→resultado.

---

### Task 1: Scaffolding + `isMockMode` + tipos compartilhados

**Files:**
- Create: `package.json`, `tsconfig.json`, `src/config.ts`, `src/types.ts`
- Test: `tests/config.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `isMockMode(): boolean`; tipos `Tool<A>`, `ToolCall`, `ChatMessage`, `PlannerDecision`, `Planner`, `AgentStep`, `AgentResult` (usados por todas as tarefas seguintes).

- [ ] **Step 1: Criar `package.json`**

```json
{
  "name": "ai-agent-tool-use",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "description": "Agente de IA que cumpre objetivos multi-passo chamando ferramentas (function calling)",
  "scripts": {
    "dev": "tsx src/index.ts",
    "serve": "tsx src/server.ts",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@hono/node-server": "^1.13.7",
    "dotenv": "^16.4.5",
    "hono": "^4.6.14",
    "openai": "^4.67.0",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/node": "^22.7.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Criar `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "types": ["node"],
    "noEmit": true
  },
  "include": ["src", "tests"]
}
```

- [ ] **Step 3: Instalar dependências**

Run: `cd /Users/gustavo.borgo/ai-portfolio/ai-agent-tool-use && npm install`
Expected: cria `node_modules/` e `package-lock.json` sem erros.

- [ ] **Step 4: Escrever o teste que falha (`tests/config.test.ts`)**

```ts
import { describe, it, expect, afterEach } from 'vitest'
import { isMockMode } from '../src/config'

const original = { ...process.env }
afterEach(() => { process.env = { ...original } })

describe('isMockMode', () => {
  it('é true quando MOCK=1 mesmo com chave', () => {
    process.env.OPENAI_API_KEY = 'sk-teste'
    process.env.MOCK = '1'
    expect(isMockMode()).toBe(true)
  })
  it('é true quando não há OPENAI_API_KEY', () => {
    delete process.env.OPENAI_API_KEY
    delete process.env.MOCK
    expect(isMockMode()).toBe(true)
  })
  it('é false com chave presente e MOCK desligado', () => {
    process.env.OPENAI_API_KEY = 'sk-teste'
    delete process.env.MOCK
    expect(isMockMode()).toBe(false)
  })
})
```

- [ ] **Step 5: Rodar o teste e ver falhar**

Run: `npx vitest run tests/config.test.ts`
Expected: FAIL — `Cannot find module '../src/config'`.

- [ ] **Step 6: Criar `src/config.ts`**

```ts
// Modo mock: ativo quando explicitamente pedido (MOCK=1) ou quando não há chave de API.
// Assim o projeto roda 100% offline e determinístico por padrão, sem custo.
export function isMockMode(): boolean {
  return process.env.MOCK === '1' || !process.env.OPENAI_API_KEY
}
```

- [ ] **Step 7: Criar `src/types.ts`**

```ts
import type { ZodType } from 'zod'

// Ferramenta que o agente pode chamar. Auto-contida: sabe seu schema, como executar
// de verdade e como se comportar no modo mock (determinístico, sem efeitos externos).
export interface Tool<A = any> {
  name: string
  description: string
  parameters: ZodType<A>
  execute: (args: A) => Promise<unknown>
  mock: (args: A) => unknown
}

// Pedido de chamada de ferramenta vindo do planner (args ainda NÃO validados).
export interface ToolCall {
  id: string
  name: string
  args: unknown
}

// Histórico de conversa em formato neutro (o OpenAIPlanner traduz para o formato da OpenAI;
// o MockPlanner lê direto). Mantém o loop independente do SDK.
export type ChatMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string | null; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; name: string; content: string }

// Decisão do planner a cada passo: chamar ferramentas OU dar a resposta final.
export interface PlannerDecision {
  toolCalls: ToolCall[]
  finalAnswer?: string
}

// Abstração que decide o próximo passo. Trocável: OpenAI (real) ou mock (regras).
export interface Planner {
  next(messages: ChatMessage[], tools: Tool[]): Promise<PlannerDecision>
}

// Um passo executado, para exibição no CLI e na demo.
export interface AgentStep {
  tool: string
  args: unknown
  result: unknown
  isError: boolean
}

export interface AgentResult {
  steps: AgentStep[]
  finalAnswer: string
  stoppedReason: 'final' | 'limite'
}
```

- [ ] **Step 8: Rodar o teste e ver passar**

Run: `npx vitest run tests/config.test.ts`
Expected: PASS (3 testes).

- [ ] **Step 9: Typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json tsconfig.json src/config.ts src/types.ts tests/config.test.ts
git -c commit.gpgsign=false commit -m "chore: scaffolding, isMockMode e tipos base"
```

---

### Task 2: Ferramenta `calcular` (avaliador seguro)

**Files:**
- Create: `src/tools/calcular.ts`
- Test: `tests/tools.test.ts` (bloco `calcular`)

**Interfaces:**
- Consumes: `Tool` de `../types`.
- Produces: `export const calcular: Tool` (name `'calcular'`); `export function avaliar(entrada: string): number`.

- [ ] **Step 1: Escrever o teste que falha (criar `tests/tools.test.ts`)**

```ts
import { describe, it, expect } from 'vitest'
import { calcular } from '../src/tools/calcular'

describe('calcular', () => {
  it('avalia porcentagem "15% de 340" = 51', () => {
    expect(calcular.mock({ expressao: '15% de 340' })).toEqual({ expressao: '15% de 340', resultado: 51 })
  })
  it('avalia expressão com parênteses', () => {
    expect(calcular.mock({ expressao: '2 * (3 + 4)' })).toEqual({ expressao: '2 * (3 + 4)', resultado: 14 })
  })
  it('rejeita args sem expressao', () => {
    expect(calcular.parameters.safeParse({}).success).toBe(false)
  })
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/tools.test.ts`
Expected: FAIL — `Cannot find module '../src/tools/calcular'`.

- [ ] **Step 3: Criar `src/tools/calcular.ts`**

```ts
import { z } from 'zod'
import type { Tool } from '../types'

const params = z.object({
  expressao: z.string().describe('Expressão aritmética, ex.: "15% de 340" ou "2 * (3 + 4)"'),
})

// Avaliador seguro: SEM eval. Só números, + - * / e parênteses. Antes de avaliar,
// normaliza "X% de Y" → (X/100*Y) e "X%" → (X/100), e vírgula decimal → ponto.
export function avaliar(entrada: string): number {
  const s = entrada
    .replace(/(\d+(?:[.,]\d+)?)\s*%\s*de\s*(\d+(?:[.,]\d+)?)/gi, '($1/100*$2)')
    .replace(/(\d+(?:[.,]\d+)?)\s*%/g, '($1/100)')
    .replace(/,/g, '.')

  let i = 0
  const skip = () => { while (i < s.length && s[i] === ' ') i++ }

  const parseFactor = (): number => {
    skip()
    if (s[i] === '(') { i++; const v = parseExpr(); skip(); if (s[i] !== ')') throw new Error('parêntese não fechado'); i++; return v }
    if (s[i] === '-') { i++; return -parseFactor() }
    if (s[i] === '+') { i++; return parseFactor() }
    const start = i
    while (i < s.length && /[0-9.]/.test(s[i])) i++
    if (i === start) throw new Error(`token inesperado em "${entrada}"`)
    return Number(s.slice(start, i))
  }
  const parseTerm = (): number => {
    let v = parseFactor()
    for (;;) {
      skip()
      const op = s[i]
      if (op === '*' || op === '/') { i++; const r = parseFactor(); v = op === '*' ? v * r : v / r }
      else return v
    }
  }
  function parseExpr(): number {
    let v = parseTerm()
    for (;;) {
      skip()
      const op = s[i]
      if (op === '+' || op === '-') { i++; const r = parseTerm(); v = op === '+' ? v + r : v - r }
      else return v
    }
  }

  const result = parseExpr()
  skip()
  if (i !== s.length) throw new Error(`sobrou entrada não avaliada em "${entrada}"`)
  if (!Number.isFinite(result)) throw new Error('resultado inválido')
  return result
}

export const calcular: Tool<z.infer<typeof params>> = {
  name: 'calcular',
  description: 'Avalia uma expressão aritmética simples (+, -, *, /, parênteses, porcentagem) e retorna o número.',
  parameters: params,
  async execute({ expressao }) { return { expressao, resultado: avaliar(expressao) } },
  mock({ expressao }) { return { expressao, resultado: avaliar(expressao) } },
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/tools.test.ts`
Expected: PASS (3 testes do bloco `calcular`).

- [ ] **Step 5: Commit**

```bash
git add src/tools/calcular.ts tests/tools.test.ts
git -c commit.gpgsign=false commit -m "feat: ferramenta calcular com avaliador seguro"
```

---

### Task 3: Ferramenta `buscar_clima` (Open-Meteo)

**Files:**
- Create: `src/tools/clima.ts`
- Modify: `tests/tools.test.ts` (adicionar bloco `buscar_clima`)

**Interfaces:**
- Consumes: `Tool` de `../types`.
- Produces: `export const clima: Tool` (name `'buscar_clima'`). Resultado (execute e mock): `{ cidade: string, dia: 'hoje'|'amanha', chanceChuvaPct: number, tempMaxC: number, tempMinC: number, vaiChover: boolean }`.

- [ ] **Step 1: Escrever o teste que falha (adicionar em `tests/tools.test.ts`)**

Adicione o import no topo e o bloco `describe`:

```ts
import { clima } from '../src/tools/clima'

describe('buscar_clima', () => {
  it('mock retorna cidade e vaiChover boolean', () => {
    const r = clima.mock({ cidade: 'São Paulo', dia: 'amanha' }) as any
    expect(r.cidade).toBe('São Paulo')
    expect(typeof r.vaiChover).toBe('boolean')
    expect(typeof r.chanceChuvaPct).toBe('number')
  })
  it('rejeita args sem cidade', () => {
    expect(clima.parameters.safeParse({ dia: 'amanha' }).success).toBe(false)
  })
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/tools.test.ts`
Expected: FAIL — `Cannot find module '../src/tools/clima'`.

- [ ] **Step 3: Criar `src/tools/clima.ts`**

```ts
import { z } from 'zod'
import type { Tool } from '../types'

const params = z.object({
  cidade: z.string().describe('Nome da cidade, ex.: "São Paulo"'),
  dia: z.enum(['hoje', 'amanha']).default('amanha').describe('Dia da previsão'),
})
type Args = z.infer<typeof params>

interface Previsao {
  cidade: string
  dia: 'hoje' | 'amanha'
  chanceChuvaPct: number
  tempMaxC: number
  tempMinC: number
  vaiChover: boolean
}

// Open-Meteo é keyless. Dois passos: geocoding (cidade → lat/lon) e forecast diário.
async function buscarPrevisao({ cidade, dia }: Args): Promise<Previsao> {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cidade)}&count=1&language=pt&format=json`
  const geo = (await (await fetch(geoUrl)).json()) as { results?: { latitude: number; longitude: number; name: string }[] }
  const local = geo.results?.[0]
  if (!local) throw new Error(`cidade não encontrada: "${cidade}"`)

  const fUrl = `https://api.open-meteo.com/v1/forecast?latitude=${local.latitude}&longitude=${local.longitude}&daily=precipitation_probability_max,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2`
  const f = (await (await fetch(fUrl)).json()) as {
    daily?: { precipitation_probability_max: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] }
  }
  const idx = dia === 'hoje' ? 0 : 1
  const d = f.daily
  if (!d) throw new Error('previsão indisponível')
  const chanceChuvaPct = d.precipitation_probability_max[idx] ?? 0
  return {
    cidade: local.name,
    dia,
    chanceChuvaPct,
    tempMaxC: d.temperature_2m_max[idx] ?? 0,
    tempMinC: d.temperature_2m_min[idx] ?? 0,
    vaiChover: chanceChuvaPct >= 50,
  }
}

export const clima: Tool<Args> = {
  name: 'buscar_clima',
  description: 'Consulta a previsão do tempo de uma cidade (hoje ou amanhã), incluindo chance de chuva.',
  parameters: params,
  execute: buscarPrevisao,
  // Mock determinístico: sempre "vai chover" para exercitar o passo condicional da demo.
  mock({ cidade, dia }): Previsao {
    return { cidade, dia, chanceChuvaPct: 80, tempMaxC: 22, tempMinC: 16, vaiChover: true }
  },
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/tools.test.ts`
Expected: PASS (blocos `calcular` + `buscar_clima`).

- [ ] **Step 5: Commit**

```bash
git add src/tools/clima.ts tests/tools.test.ts
git -c commit.gpgsign=false commit -m "feat: ferramenta buscar_clima via Open-Meteo"
```

---

### Task 4: Ferramenta `criar_lembrete` (grava em `lembretes.json`)

**Files:**
- Create: `src/tools/lembrete.ts`
- Modify: `tests/tools.test.ts` (adicionar bloco `criar_lembrete`)

**Interfaces:**
- Consumes: `Tool` de `../types`.
- Produces: `export const lembrete: Tool` (name `'criar_lembrete'`). Mock retorna `{ ok: true, lembrete: { texto: string, quando: string|null } }` **sem** tocar o disco. Execute grava em `lembretes.json` e retorna `{ ok: true, lembrete: { texto, quando, criadoEm } }`.

- [ ] **Step 1: Escrever o teste que falha (adicionar em `tests/tools.test.ts`)**

```ts
import { lembrete } from '../src/tools/lembrete'

describe('criar_lembrete', () => {
  it('mock retorna ok e não escreve em disco', () => {
    const r = lembrete.mock({ texto: 'levar guarda-chuva' }) as any
    expect(r.ok).toBe(true)
    expect(r.lembrete.texto).toBe('levar guarda-chuva')
    expect(r.lembrete.quando).toBeNull()
  })
  it('rejeita args sem texto', () => {
    expect(lembrete.parameters.safeParse({}).success).toBe(false)
  })
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/tools.test.ts`
Expected: FAIL — `Cannot find module '../src/tools/lembrete'`.

- [ ] **Step 3: Criar `src/tools/lembrete.ts`**

```ts
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { z } from 'zod'
import type { Tool } from '../types'

const params = z.object({
  texto: z.string().min(1).describe('O que lembrar, ex.: "levar guarda-chuva"'),
  quando: z.string().optional().describe('Quando lembrar, ex.: "amanhã de manhã"'),
})
type Args = z.infer<typeof params>

const ARQUIVO = 'lembretes.json'

export const lembrete: Tool<Args> = {
  name: 'criar_lembrete',
  description: 'Cria um lembrete persistente com um texto e, opcionalmente, quando lembrar.',
  parameters: params,
  // Execute grava de verdade em lembretes.json (append). Efeito colateral fica isolado aqui.
  async execute({ texto, quando }) {
    const atuais = existsSync(ARQUIVO) ? (JSON.parse(readFileSync(ARQUIVO, 'utf8')) as unknown[]) : []
    const registro = { texto, quando: quando ?? null, criadoEm: new Date().toISOString() }
    writeFileSync(ARQUIVO, JSON.stringify([...atuais, registro], null, 2))
    return { ok: true, lembrete: registro }
  },
  // Mock: determinístico e SEM efeito no disco nem timestamp, para testes previsíveis.
  mock({ texto, quando }) {
    return { ok: true, lembrete: { texto, quando: quando ?? null } }
  },
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/tools.test.ts`
Expected: PASS (todos os blocos até aqui).

- [ ] **Step 5: Commit**

```bash
git add src/tools/lembrete.ts tests/tools.test.ts
git -c commit.gpgsign=false commit -m "feat: ferramenta criar_lembrete persistindo em lembretes.json"
```

---

### Task 5: Ferramenta `buscar_web` (Wikipedia REST) + registry

**Files:**
- Create: `src/tools/web.ts`, `src/tools/registry.ts`
- Modify: `tests/tools.test.ts` (adicionar blocos `buscar_web` e `registry`)

**Interfaces:**
- Consumes: `Tool` de `../types`; as 4 ferramentas.
- Produces: `export const web: Tool` (name `'buscar_web'`), resultado `{ consulta: string, resultados: { titulo: string, resumo: string }[] }`; `export const tools: Tool[]` (as 4, nesta ordem: clima, calcular, lembrete, web).

- [ ] **Step 1: Escrever o teste que falha (adicionar em `tests/tools.test.ts`)**

```ts
import { web } from '../src/tools/web'
import { tools } from '../src/tools/registry'

describe('buscar_web', () => {
  it('mock retorna lista de resultados', () => {
    const r = web.mock({ consulta: 'capital da França' }) as any
    expect(Array.isArray(r.resultados)).toBe(true)
    expect(r.resultados.length).toBeGreaterThan(0)
    expect(typeof r.resultados[0].titulo).toBe('string')
  })
  it('rejeita args sem consulta', () => {
    expect(web.parameters.safeParse({}).success).toBe(false)
  })
})

describe('registry', () => {
  it('expõe as 4 ferramentas com nomes esperados', () => {
    expect(tools.map(t => t.name).sort()).toEqual(
      ['buscar_clima', 'buscar_web', 'calcular', 'criar_lembrete'],
    )
  })
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/tools.test.ts`
Expected: FAIL — `Cannot find module '../src/tools/web'`.

- [ ] **Step 3: Criar `src/tools/web.ts`**

```ts
import { z } from 'zod'
import type { Tool } from '../types'

const params = z.object({
  consulta: z.string().min(1).describe('O que buscar, ex.: "capital da França"'),
})
type Args = z.infer<typeof params>

interface Resultado { titulo: string; resumo: string }

// Wikipedia REST search é keyless e estruturada. Retorna título + descrição/trecho.
async function buscar({ consulta }: Args): Promise<{ consulta: string; resultados: Resultado[] }> {
  const url = `https://pt.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(consulta)}&limit=3`
  const data = (await (await fetch(url)).json()) as {
    pages?: { title: string; description?: string; excerpt?: string }[]
  }
  const resultados = (data.pages ?? []).map((p) => ({
    titulo: p.title,
    // excerpt vem com marcações <span>; limpamos para texto puro.
    resumo: (p.description ?? p.excerpt ?? '').replace(/<[^>]+>/g, '').trim(),
  }))
  return { consulta, resultados }
}

export const web: Tool<Args> = {
  name: 'buscar_web',
  description: 'Busca informações na Wikipedia e retorna títulos e resumos dos resultados.',
  parameters: params,
  execute: buscar,
  mock({ consulta }) {
    return { consulta, resultados: [{ titulo: `Resultado (mock) para "${consulta}"`, resumo: `Resumo determinístico sobre ${consulta}.` }] }
  },
}
```

- [ ] **Step 4: Criar `src/tools/registry.ts`**

```ts
import type { Tool } from '../types'
import { clima } from './clima'
import { calcular } from './calcular'
import { lembrete } from './lembrete'
import { web } from './web'

// Ordem intencional: clima e lembrete primeiro (fluxo-vitrine), depois utilitários.
export const tools: Tool[] = [clima, calcular, lembrete, web]
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run tests/tools.test.ts`
Expected: PASS (todos os blocos de ferramentas + `registry`).

- [ ] **Step 6: Commit**

```bash
git add src/tools/web.ts src/tools/registry.ts tests/tools.test.ts
git -c commit.gpgsign=false commit -m "feat: ferramenta buscar_web (Wikipedia) e registry de ferramentas"
```

---

### Task 6: Loop do agente (`runAgent` + `runOneTool`)

**Files:**
- Create: `src/agent.ts`
- Test: `tests/agent.test.ts`

**Interfaces:**
- Consumes: tipos de `./types`; `isMockMode` de `./config`.
- Produces: `export async function runAgent(objetivo: string, opts: RunAgentOptions): Promise<AgentResult>` onde `RunAgentOptions = { tools: Tool[]; planner: Planner; maxSteps?: number; useMock?: boolean }`. **Nesta tarefa `planner` é obrigatório** (a Task 8 adiciona o default). `export const SYSTEM_PROMPT: string`.

- [ ] **Step 1: Escrever o teste que falha (`tests/agent.test.ts`)**

```ts
import { describe, it, expect } from 'vitest'
import { z } from 'zod'
import { runAgent } from '../src/agent'
import type { Planner, Tool } from '../src/types'

const echo: Tool = {
  name: 'echo', description: 'ecoa o argumento', parameters: z.object({ v: z.string() }),
  async execute(a) { return a }, mock(a) { return a },
}
const boom: Tool = {
  name: 'boom', description: 'sempre falha', parameters: z.object({}),
  async execute() { throw new Error('explodiu') }, mock() { throw new Error('explodiu') },
}

// Planner de teste: emite uma sequência fixa de chamadas (uma por passo) e então responde.
function scriptPlanner(calls: { name: string; args: unknown }[]): Planner {
  return {
    async next(messages) {
      const done = messages.filter(m => m.role === 'tool').length
      if (done >= calls.length) return { toolCalls: [], finalAnswer: 'pronto' }
      const c = calls[done]
      return { toolCalls: [{ id: `c${done}`, name: c.name, args: c.args }] }
    },
  }
}

describe('runAgent', () => {
  it('encadeia ≥2 ferramentas e finaliza', async () => {
    const res = await runAgent('obj', {
      tools: [echo],
      planner: scriptPlanner([{ name: 'echo', args: { v: 'a' } }, { name: 'echo', args: { v: 'b' } }]),
      useMock: true,
    })
    expect(res.steps.length).toBe(2)
    expect(res.stoppedReason).toBe('final')
    expect(res.finalAnswer).toBe('pronto')
  })

  it('erro de ferramenta é tratado sem derrubar o loop', async () => {
    const res = await runAgent('obj', {
      tools: [boom], planner: scriptPlanner([{ name: 'boom', args: {} }]), useMock: true,
    })
    expect(res.steps[0].isError).toBe(true)
    expect(res.stoppedReason).toBe('final')
  })

  it('args inválidos viram erro sem derrubar', async () => {
    const res = await runAgent('obj', {
      tools: [echo], planner: scriptPlanner([{ name: 'echo', args: { v: 123 } }]), useMock: true,
    })
    expect(res.steps[0].isError).toBe(true)
  })

  it('respeita maxSteps', async () => {
    const always: Planner = { async next() { return { toolCalls: [{ id: 'x', name: 'echo', args: { v: 'z' } }] } } }
    const res = await runAgent('obj', { tools: [echo], planner: always, useMock: true, maxSteps: 3 })
    expect(res.steps.length).toBe(3)
    expect(res.stoppedReason).toBe('limite')
  })
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/agent.test.ts`
Expected: FAIL — `Cannot find module '../src/agent'`.

- [ ] **Step 3: Criar `src/agent.ts`**

```ts
import type { AgentResult, AgentStep, ChatMessage, Planner, Tool, ToolCall } from './types'
import { isMockMode } from './config'

export const SYSTEM_PROMPT = [
  'Você é um assistente que cumpre objetivos do usuário usando as ferramentas disponíveis.',
  'Chame uma ferramenta por vez, leia o resultado e decida o próximo passo.',
  'Só dê a resposta final quando o objetivo estiver cumprido. Responda em português.',
  'Se uma ferramenta falhar, explique e tente uma alternativa quando fizer sentido.',
].join(' ')

export interface RunAgentOptions {
  tools: Tool[]
  planner: Planner
  maxSteps?: number
  useMock?: boolean
}

// Serializa o resultado de uma ferramenta para texto (o modelo lê como conteúdo da msg 'tool').
function toContent(result: unknown): string {
  return typeof result === 'string' ? result : JSON.stringify(result)
}

// Executa UMA chamada: valida args por Zod, roda mock ou execute, e captura QUALQUER erro
// como resultado textual — nunca deixa uma ferramenta derrubar o loop do agente.
async function runOneTool(
  tool: Tool | undefined,
  call: ToolCall,
  useMock: boolean,
): Promise<{ result: unknown; isError: boolean }> {
  if (!tool) return { result: `Ferramenta desconhecida: ${call.name}`, isError: true }
  const parsed = tool.parameters.safeParse(call.args)
  if (!parsed.success) {
    return { result: `Argumentos inválidos para ${call.name}: ${parsed.error.message}`, isError: true }
  }
  try {
    const out = useMock ? tool.mock(parsed.data) : await tool.execute(parsed.data)
    return { result: out, isError: false }
  } catch (err) {
    return { result: `Erro em ${call.name}: ${err instanceof Error ? err.message : String(err)}`, isError: true }
  }
}

export async function runAgent(objetivo: string, opts: RunAgentOptions): Promise<AgentResult> {
  const maxSteps = opts.maxSteps ?? 8
  const useMock = opts.useMock ?? isMockMode()
  const byName = new Map(opts.tools.map((t) => [t.name, t]))

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: objetivo },
  ]
  const steps: AgentStep[] = []

  for (let i = 0; i < maxSteps; i++) {
    const decision = await opts.planner.next(messages, opts.tools)

    if (!decision.toolCalls.length) {
      return { steps, finalAnswer: decision.finalAnswer ?? '', stoppedReason: 'final' }
    }

    messages.push({ role: 'assistant', content: null, toolCalls: decision.toolCalls })
    for (const call of decision.toolCalls) {
      const { result, isError } = await runOneTool(byName.get(call.name), call, useMock)
      steps.push({ tool: call.name, args: call.args, result, isError })
      messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: toContent(result) })
    }
  }

  return {
    steps,
    finalAnswer: 'Limite de passos atingido antes de concluir o objetivo.',
    stoppedReason: 'limite',
  }
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/agent.test.ts`
Expected: PASS (4 testes).

- [ ] **Step 5: Typecheck + commit**

Run: `npm run typecheck` → sem erros.

```bash
git add src/agent.ts tests/agent.test.ts
git -c commit.gpgsign=false commit -m "feat: loop do agente com tratamento de erro por ferramenta"
```

---

### Task 7: `OpenAIPlanner` + `toOpenAIMessages`

**Files:**
- Create: `src/llm/client.ts`
- Test: `tests/llm.test.ts`

**Interfaces:**
- Consumes: tipos de `../types`.
- Produces: `export function toOpenAIMessages(messages: ChatMessage[]): OpenAI.Chat.ChatCompletionMessageParam[]`; `export class OpenAIPlanner implements Planner`.

- [ ] **Step 1: Escrever o teste que falha (`tests/llm.test.ts`)**

Só a tradução de mensagens é testável sem API — é o que testamos.

```ts
import { describe, it, expect } from 'vitest'
import { toOpenAIMessages } from '../src/llm/client'
import type { ChatMessage } from '../src/types'

describe('toOpenAIMessages', () => {
  it('traduz assistant com tool_calls e a mensagem de tool', () => {
    const msgs: ChatMessage[] = [
      { role: 'user', content: 'oi' },
      { role: 'assistant', content: null, toolCalls: [{ id: '1', name: 'calcular', args: { expressao: '2+2' } }] },
      { role: 'tool', toolCallId: '1', name: 'calcular', content: '{"resultado":4}' },
    ]
    const out = toOpenAIMessages(msgs)
    expect(out[0]).toMatchObject({ role: 'user', content: 'oi' })
    expect(out[1]).toMatchObject({
      role: 'assistant',
      tool_calls: [{ id: '1', type: 'function', function: { name: 'calcular', arguments: '{"expressao":"2+2"}' } }],
    })
    expect(out[2]).toMatchObject({ role: 'tool', tool_call_id: '1', content: '{"resultado":4}' })
  })
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/llm.test.ts`
Expected: FAIL — `Cannot find module '../src/llm/client'`.

- [ ] **Step 3: Criar `src/llm/client.ts`**

```ts
import OpenAI from 'openai'
import { zodFunction } from 'openai/helpers/zod'
import type { ChatMessage, Planner, PlannerDecision, Tool, ToolCall } from '../types'

// Traduz nosso histórico neutro para o formato da OpenAI. Isolado para ser testável sem API.
export function toOpenAIMessages(messages: ChatMessage[]): OpenAI.Chat.ChatCompletionMessageParam[] {
  return messages.map((m) => {
    if (m.role === 'assistant') {
      return {
        role: 'assistant',
        content: m.content,
        ...(m.toolCalls?.length
          ? {
              tool_calls: m.toolCalls.map((tc) => ({
                id: tc.id,
                type: 'function' as const,
                function: { name: tc.name, arguments: JSON.stringify(tc.args) },
              })),
            }
          : {}),
      }
    }
    if (m.role === 'tool') {
      return { role: 'tool', tool_call_id: m.toolCallId, content: m.content }
    }
    return { role: m.role, content: m.content }
  })
}

function safeJson(raw: string): unknown {
  try { return JSON.parse(raw) } catch { return {} }
}

// Planner real: usa o function calling da OpenAI. As tools viram definições via zodFunction
// (mesmo helper zod usado no projeto structured-extraction-llm).
export class OpenAIPlanner implements Planner {
  async next(messages: ChatMessage[], tools: Tool[]): Promise<PlannerDecision> {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
    const model = process.env.OPENAI_MODEL ?? 'gpt-4o-mini'

    const completion = await client.chat.completions.create({
      model,
      messages: toOpenAIMessages(messages),
      tools: tools.map((t) => zodFunction({ name: t.name, description: t.description, parameters: t.parameters as any })),
    })

    const msg = completion.choices[0]?.message
    const toolCalls: ToolCall[] = (msg?.tool_calls ?? []).map((tc) => ({
      id: tc.id,
      name: tc.function.name,
      args: safeJson(tc.function.arguments),
    }))

    if (toolCalls.length) return { toolCalls }
    return { toolCalls: [], finalAnswer: msg?.content ?? '' }
  }
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/llm.test.ts`
Expected: PASS (1 teste).

- [ ] **Step 5: Typecheck + commit**

Run: `npm run typecheck` → sem erros.

```bash
git add src/llm/client.ts tests/llm.test.ts
git -c commit.gpgsign=false commit -m "feat: OpenAIPlanner e tradução de mensagens"
```

---

### Task 8: `MockPlanner` + `selectPlanner` (default do loop)

**Files:**
- Modify: `src/agent.ts` (adicionar `MockPlanner`, `selectPlanner`; tornar `planner` opcional em `RunAgentOptions`)
- Test: `tests/planner.test.ts`

**Interfaces:**
- Consumes: `OpenAIPlanner` de `./llm/client`; `isMockMode` de `./config`.
- Produces: `export class MockPlanner implements Planner`; `export function selectPlanner(): Planner`. Após esta tarefa, `RunAgentOptions.planner` é opcional e `runAgent` usa `opts.planner ?? selectPlanner()`.

- [ ] **Step 1: Escrever o teste que falha (`tests/planner.test.ts`)**

```ts
import { describe, it, expect, afterEach } from 'vitest'
import { MockPlanner, selectPlanner } from '../src/agent'
import type { ChatMessage } from '../src/types'

const original = { ...process.env }
afterEach(() => { process.env = { ...original } })

const FLAGSHIP = 'Qual a previsão pra São Paulo amanhã? Se for chover, cria um lembrete pra levar guarda-chuva.'

describe('MockPlanner', () => {
  it('script do objetivo-vitrine: buscar_clima e depois criar_lembrete', async () => {
    const p = new MockPlanner()
    const messages: ChatMessage[] = [
      { role: 'system', content: 'x' },
      { role: 'user', content: FLAGSHIP },
    ]
    const d1 = await p.next(messages, [])
    expect(d1.toolCalls[0]?.name).toBe('buscar_clima')

    // simula a execução do 1º passo
    messages.push({ role: 'assistant', content: null, toolCalls: d1.toolCalls })
    messages.push({ role: 'tool', toolCallId: d1.toolCalls[0].id, name: 'buscar_clima', content: '{}' })

    const d2 = await p.next(messages, [])
    expect(d2.toolCalls[0]?.name).toBe('criar_lembrete')

    // após os 2 passos, responde (sem mais tool calls)
    messages.push({ role: 'assistant', content: null, toolCalls: d2.toolCalls })
    messages.push({ role: 'tool', toolCallId: d2.toolCalls[0].id, name: 'criar_lembrete', content: '{}' })
    const d3 = await p.next(messages, [])
    expect(d3.toolCalls.length).toBe(0)
    expect(typeof d3.finalAnswer).toBe('string')
  })

  it('selectPlanner devolve MockPlanner no modo mock', () => {
    delete process.env.OPENAI_API_KEY
    delete process.env.MOCK
    expect(selectPlanner()).toBeInstanceOf(MockPlanner)
  })
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/planner.test.ts`
Expected: FAIL — `MockPlanner`/`selectPlanner` não exportados por `../src/agent`.

- [ ] **Step 3: Adicionar imports no topo de `src/agent.ts`**

```ts
import type { AgentResult, AgentStep, ChatMessage, Planner, PlannerDecision, Tool, ToolCall } from './types'
import { isMockMode } from './config'
import { OpenAIPlanner } from './llm/client'
```

(substitui a linha de import de tipos existente para incluir `PlannerDecision`, e adiciona o import de `OpenAIPlanner`.)

- [ ] **Step 4: Tornar `planner` opcional e usar o default**

Em `RunAgentOptions`, troque `planner: Planner` por `planner?: Planner`. No início de `runAgent`, adicione (logo após `const maxSteps = ...`):

```ts
  const planner = opts.planner ?? selectPlanner()
```

E troque a chamada `await opts.planner.next(...)` por `await planner.next(...)`.

- [ ] **Step 5: Adicionar `MockPlanner` + helpers + `selectPlanner` ao final de `src/agent.ts`**

```ts
// --- Planner mock: por regras, offline e determinístico. Substitui o "raciocínio" do LLM
// por um script derivado de palavras-chave do objetivo. Serve para rodar e testar sem chave.

function extractCidade(objetivo: string): string {
  const m = objetivo.match(/\b(?:em|pra|para|de|no|na)\s+([A-ZÀ-Ý][\wÀ-ÿ]+(?:\s+[A-ZÀ-Ý][\wÀ-ÿ]+)?)/)
  return m ? m[1] : 'São Paulo'
}

function extractExpressao(objetivo: string): string {
  const m = objetivo.match(/(\d[\d\s%a-zà-ÿ+\-*/().,]*\d)/i)
  return m ? m[1].trim() : '0'
}

// Constrói a sequência fixa de chamadas a partir do objetivo. Determinística: mesmos ids sempre.
function buildScript(objetivo: string): ToolCall[] {
  const o = objetivo.toLowerCase()
  const script: ToolCall[] = []
  let n = 0
  const id = () => `mock-${n++}`
  if (/(clima|previs|tempo|chuv|chov)/.test(o)) {
    script.push({ id: id(), name: 'buscar_clima', args: { cidade: extractCidade(objetivo), dia: 'amanha' } })
  }
  if (/(lembr|guarda-chuva|avis)/.test(o)) {
    script.push({ id: id(), name: 'criar_lembrete', args: { texto: 'Levar guarda-chuva' } })
  }
  if (/(\d+\s*%|calcul|quanto é|quanto e|\d+\s*[+\-*/])/.test(o)) {
    script.push({ id: id(), name: 'calcular', args: { expressao: extractExpressao(objetivo) } })
  }
  if (/(capital|quem é|quem e|o que é|o que e|busca|pesquis|wikip)/.test(o)) {
    script.push({ id: id(), name: 'buscar_web', args: { consulta: objetivo } })
  }
  return script
}

export class MockPlanner implements Planner {
  async next(messages: ChatMessage[]): Promise<PlannerDecision> {
    const objetivo = messages.find((m) => m.role === 'user')?.content ?? ''
    const script = buildScript(objetivo)
    const done = messages.filter((m) => m.role === 'tool').length
    if (done >= script.length) {
      const usadas = messages.filter((m) => m.role === 'tool').map((m) => (m as { name: string }).name)
      const resposta = usadas.length
        ? `Objetivo processado (modo mock) usando: ${usadas.join(', ')}.`
        : 'Nada a fazer (modo mock).'
      return { toolCalls: [], finalAnswer: resposta }
    }
    return { toolCalls: [script[done]] }
  }
}

// Fábrica: mock quando não há chave / MOCK=1, senão OpenAI.
export function selectPlanner(): Planner {
  return isMockMode() ? new MockPlanner() : new OpenAIPlanner()
}
```

- [ ] **Step 6: Rodar e ver passar**

Run: `npx vitest run tests/planner.test.ts`
Expected: PASS (2 testes).

- [ ] **Step 7: Rodar a suíte inteira + typecheck**

Run: `npm test && npm run typecheck`
Expected: todos os testes PASS; typecheck sem erros.

- [ ] **Step 8: Commit**

```bash
git add src/agent.ts tests/planner.test.ts
git -c commit.gpgsign=false commit -m "feat: MockPlanner por regras e seleção de planner"
```

---

### Task 9: CLI (`src/index.ts`)

**Files:**
- Create: `src/index.ts`

**Interfaces:**
- Consumes: `runAgent` de `./agent`; `tools` de `./tools/registry`; `isMockMode` de `./config`.
- Produces: binário CLI executado por `npm run dev -- "<objetivo>"`.

- [ ] **Step 1: Criar `src/index.ts`**

```ts
import 'dotenv/config'
import { runAgent } from './agent'
import { tools } from './tools/registry'
import { isMockMode } from './config'

// Uso: npm run dev -- "<objetivo>"
const objetivo = process.argv.slice(2).join(' ').trim()
if (!objetivo) {
  console.error('Uso: npm run dev -- "<objetivo em linguagem natural>"')
  process.exit(1)
}

const res = await runAgent(objetivo, { tools })

for (const [i, s] of res.steps.entries()) {
  console.log(`\n[passo ${i + 1}] ${s.tool} (${s.isError ? 'ERRO' : 'ok'})`)
  console.log('  args:', JSON.stringify(s.args))
  console.log('  →', JSON.stringify(s.result))
}

console.log('\n=== resposta ===')
console.log(res.finalAnswer)

if (res.stoppedReason === 'limite') console.error('\n[aviso: limite de passos atingido]')
if (isMockMode()) {
  console.error('[modo mock — planner e ferramentas simulados. Defina OPENAI_API_KEY no .env para o modo real.]')
}
```

- [ ] **Step 2: Rodar o CLI em modo mock e conferir a saída**

Run:
```bash
MOCK=1 npx tsx src/index.ts "Qual a previsão pra São Paulo amanhã? Se for chover, cria um lembrete pra levar guarda-chuva."
```
Expected: saída contém `[passo 1] buscar_clima (ok)`, `[passo 2] criar_lembrete (ok)`, uma seção `=== resposta ===`, e a linha `[modo mock ...]` no stderr.

- [ ] **Step 3: Commit**

```bash
git add src/index.ts
git -c commit.gpgsign=false commit -m "feat: CLI do agente com trace de passos"
```

---

### Task 10: Demo web (`app.ts`, `server.ts`, `public/index.html`)

**Files:**
- Create: `src/app.ts`, `src/server.ts`, `public/index.html`
- Test: `tests/app.test.ts`

**Interfaces:**
- Consumes: `runAgent` de `./agent`; `tools` de `./tools/registry`.
- Produces: `export const app` (Hono) com `POST /api/agent` → `AgentResult` JSON; `npm run serve` sobe o servidor.

- [ ] **Step 1: Escrever o teste que falha (`tests/app.test.ts`)**

```ts
import { describe, it, expect } from 'vitest'
import { app } from '../src/app'

describe('POST /api/agent', () => {
  it('retorna steps e finalAnswer no modo mock', async () => {
    const res = await app.request('/api/agent', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ objetivo: 'Qual a previsão pra São Paulo amanhã? Se chover, cria um lembrete pra levar guarda-chuva.' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body.steps)).toBe(true)
    expect(body.steps.length).toBeGreaterThanOrEqual(2)
    expect(typeof body.finalAnswer).toBe('string')
  })

  it('rejeita objetivo vazio com 400', async () => {
    const res = await app.request('/api/agent', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ objetivo: '' }),
    })
    expect(res.status).toBe(400)
  })
})
```

> Observação: o teste roda sem `OPENAI_API_KEY` no ambiente, então `isMockMode()` é `true` e o agente usa o `MockPlanner` automaticamente.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/app.test.ts`
Expected: FAIL — `Cannot find module '../src/app'`.

- [ ] **Step 3: Criar `src/app.ts`**

```ts
import { Hono } from 'hono'
import { serveStatic } from '@hono/node-server/serve-static'
import { runAgent } from './agent'
import { tools } from './tools/registry'

export const app = new Hono()

app.post('/api/agent', async (c) => {
  const { objetivo } = await c.req.json<{ objetivo?: string }>().catch(() => ({ objetivo: undefined }))
  if (!objetivo?.trim()) return c.json({ error: 'objetivo vazio' }, 400)
  const res = await runAgent(objetivo, { tools })
  return c.json(res)
})

// Serve a demo estática (index.html) a partir de ./public.
app.use('/*', serveStatic({ root: './public' }))
```

- [ ] **Step 4: Criar `src/server.ts`**

```ts
import 'dotenv/config'
import { serve } from '@hono/node-server'
import { app } from './app'

const port = Number(process.env.PORT ?? 3000)
serve({ fetch: app.fetch, port })
console.log(`Demo do agente em http://localhost:${port}`)
```

- [ ] **Step 5: Criar `public/index.html`**

```html
<!doctype html>
<html lang="pt-br">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ai-agent-tool-use</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem; color: #111; }
    h1 { font-size: 1.3rem; }
    form { display: flex; gap: .5rem; margin: 1rem 0; }
    input { flex: 1; padding: .6rem; font-size: 1rem; }
    button { padding: .6rem 1rem; font-size: 1rem; cursor: pointer; }
    .step { border: 1px solid #ddd; border-radius: 8px; padding: .6rem .8rem; margin: .5rem 0; }
    .tool { font-weight: 600; }
    .err { color: #b00; }
    pre { background: #f6f6f6; padding: .5rem; border-radius: 6px; overflow-x: auto; margin: .3rem 0 0; }
    .answer { border-left: 3px solid #0a66c2; padding-left: .8rem; margin-top: 1rem; white-space: pre-wrap; }
  </style>
</head>
<body>
  <h1>Agente com uso de ferramentas</h1>
  <p>Dê um objetivo. O agente encadeia ferramentas (clima, cálculo, lembrete, busca) e mostra cada passo.</p>
  <form id="f">
    <input id="obj" value="Qual a previsão pra São Paulo amanhã? Se for chover, cria um lembrete pra levar guarda-chuva." />
    <button type="submit">Rodar</button>
  </form>
  <div id="out"></div>
  <script>
    const f = document.getElementById('f')
    const out = document.getElementById('out')
    f.addEventListener('submit', async (e) => {
      e.preventDefault()
      out.innerHTML = 'Rodando…'
      const objetivo = document.getElementById('obj').value
      const r = await fetch('/api/agent', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ objetivo }),
      })
      const data = await r.json()
      if (data.error) { out.innerHTML = '<p class="err">' + data.error + '</p>'; return }
      const steps = data.steps.map((s, i) =>
        '<div class="step"><div class="tool ' + (s.isError ? 'err' : '') + '">[passo ' + (i + 1) + '] ' + s.tool + (s.isError ? ' (erro)' : '') + '</div>'
        + '<pre>args: ' + JSON.stringify(s.args) + '\n→ ' + JSON.stringify(s.result) + '</pre></div>'
      ).join('')
      out.innerHTML = steps + '<div class="answer">' + data.finalAnswer + '</div>'
    })
  </script>
</body>
</html>
```

- [ ] **Step 6: Rodar o teste e ver passar**

Run: `npx vitest run tests/app.test.ts`
Expected: PASS (2 testes).

- [ ] **Step 7: Fumaça manual do servidor**

Run (em um terminal): `npm run serve` → deve logar `Demo do agente em http://localhost:3000`. Em outro terminal:
```bash
curl -s -X POST localhost:3000/api/agent -H 'content-type: application/json' -d '{"objetivo":"Qual a previsão pra São Paulo amanhã? Se chover, cria um lembrete pra levar guarda-chuva."}'
```
Expected: JSON com `steps` (≥2) e `finalAnswer`. Encerre o servidor (Ctrl+C).

- [ ] **Step 8: Commit**

```bash
git add src/app.ts src/server.ts public/index.html tests/app.test.ts
git -c commit.gpgsign=false commit -m "feat: demo web com trace de passos do agente"
```

---

### Task 11: README, samples e verificação final

**Files:**
- Modify: `README.md`
- Create: `samples/objetivos.txt`

**Interfaces:**
- Consumes: tudo. Sem novos símbolos.
- Produces: documentação final; verificação de que toda a suíte passa.

- [ ] **Step 1: Capturar a saída real do exemplo (modo mock)**

Run:
```bash
MOCK=1 npx tsx src/index.ts "Qual a previsão pra São Paulo amanhã? Se for chover, cria um lembrete pra levar guarda-chuva."
```
Copie a saída real para colar no README no próximo passo (objetivo → passos → resposta).

- [ ] **Step 2: Criar `samples/objetivos.txt`**

```text
Qual a previsão pra São Paulo amanhã? Se for chover, cria um lembrete pra levar guarda-chuva.
Quanto é 15% de 340?
Qual a capital da França?
```

- [ ] **Step 3: Reescrever `README.md`**

Substitua o conteúdo por (mantendo o tom do projeto #1; cole a saída real capturada no Step 1 no bloco indicado):

```markdown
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

```text
<COLE AQUI A SAÍDA REAL CAPTURADA NO STEP 1>
```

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
```

- [ ] **Step 4: Rodar a suíte completa + typecheck**

Run: `npm test && npm run typecheck`
Expected: todos os testes PASS (config, tools, agent, planner, llm, app); typecheck sem erros.

- [ ] **Step 5: (Opcional) Verificação do modo real**

Só se houver uma `OPENAI_API_KEY` disponível:
```bash
cp .env.example .env   # e edite colocando a chave
npm run dev -- "Quanto é 15% de 340 e qual a capital da França?"
```
Expected: o agente chama `calcular` e `buscar_web` de verdade e responde. (Passo opcional — o projeto é mock-first.)

- [ ] **Step 6: Commit**

```bash
git add README.md samples/objetivos.txt
git -c commit.gpgsign=false commit -m "docs: README com exemplo real e objetivos de amostra"
```

---

## Self-Review (feita ao escrever o plano)

**1. Spec coverage:**
- Cenário assistente do dia a dia + 4 ferramentas → Tasks 2–5. ✔
- `buscar_clima` Open-Meteo (API real, keyless) → Task 3. ✔
- `buscar_web` Wikipedia REST keyless → Task 5. ✔
- `calcular` sem eval → Task 2. ✔
- `criar_lembrete` em `lembretes.json` → Task 4. ✔
- Loop manual próprio → Task 6. ✔
- Robustez (erro de tool não derruba; args inválidos tratados) → Task 6 (testes). ✔
- Modo mock com planner por regras + `isMockMode` → Tasks 1 e 8. ✔
- OpenAIPlanner via function calling (`zodFunction`) → Task 7. ✔
- CLI com trace de passos → Task 9. ✔
- Demo web Hono (`POST /api/agent` + `public/index.html`) → Task 10. ✔
- `.env.example`, `.gitignore` (com `lembretes.json`), scripts → já commitados + Task 1. ✔
- DoD: ≥2 tools encadeadas (Tasks 6/8/10), erro tratado (Task 6), README com exemplo (Task 11), demo web funcional (Task 10). ✔

**2. Placeholder scan:** o único placeholder intencional é `<COLE AQUI A SAÍDA REAL...>` no README, preenchido no Step 1 da Task 11 com saída capturada. Sem TODO/TBD em código.

**3. Type consistency:** `Tool`, `ToolCall`, `ChatMessage`, `PlannerDecision`, `Planner`, `AgentStep`, `AgentResult` definidos na Task 1 e usados com as mesmas assinaturas em todas as tarefas. `runAgent(objetivo, opts)` — `planner` obrigatório na Task 6, opcional a partir da Task 8 (mudança explícita e testada). `MockPlanner`/`OpenAIPlanner`/`selectPlanner` consistentes entre Tasks 7 e 8.
```
