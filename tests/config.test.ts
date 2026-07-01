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
