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
