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
