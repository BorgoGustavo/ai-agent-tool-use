import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { z } from 'zod'
import type { Tool } from '../types'

const params = z.object({
  texto: z.string().min(1).describe('O que lembrar, ex.: "levar guarda-chuva"'),
  // nullable().optional() para compatibilidade com o strict mode da OpenAI (required + null).
  quando: z.string().nullable().optional().describe('Quando lembrar, ex.: "amanhã de manhã"'),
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
