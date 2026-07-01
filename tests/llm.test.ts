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
