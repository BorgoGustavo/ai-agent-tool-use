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
      name: (tc as { function: { name: string; arguments: string } }).function.name,
      args: safeJson((tc as { function: { name: string; arguments: string } }).function.arguments),
    }))

    if (toolCalls.length) return { toolCalls }
    return { toolCalls: [], finalAnswer: msg?.content ?? '' }
  }
}
