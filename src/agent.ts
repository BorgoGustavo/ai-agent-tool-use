import type { AgentResult, AgentStep, ChatMessage, Planner, PlannerDecision, Tool, ToolCall } from './types'
import { isMockMode } from './config'
import { OpenAIPlanner } from './llm/client'

export const SYSTEM_PROMPT = [
  'Você é um assistente que cumpre objetivos do usuário usando as ferramentas disponíveis.',
  'Chame uma ferramenta por vez, leia o resultado e decida o próximo passo.',
  'Só dê a resposta final quando o objetivo estiver cumprido. Responda em português.',
  'Se uma ferramenta falhar, explique e tente uma alternativa quando fizer sentido.',
].join(' ')

export interface RunAgentOptions {
  tools: Tool[]
  planner?: Planner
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
  const planner = opts.planner ?? selectPlanner()
  const byName = new Map(opts.tools.map((t) => [t.name, t]))

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: objetivo },
  ]
  const steps: AgentStep[] = []

  for (let i = 0; i < maxSteps; i++) {
    const decision = await planner.next(messages, opts.tools)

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
  // Ignora `tools`: o script vem das palavras-chave do objetivo, não do catálogo.
  async next(messages: ChatMessage[], _tools: Tool[] = []): Promise<PlannerDecision> {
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
