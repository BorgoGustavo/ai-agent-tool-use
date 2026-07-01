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
