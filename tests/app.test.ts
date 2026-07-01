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
