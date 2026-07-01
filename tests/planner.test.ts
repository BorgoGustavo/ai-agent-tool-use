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
