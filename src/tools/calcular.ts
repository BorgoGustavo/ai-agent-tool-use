import { z } from 'zod'
import type { Tool } from '../types'

const params = z.object({
  expressao: z.string().describe('Expressão aritmética, ex.: "15% de 340" ou "2 * (3 + 4)"'),
})

// Avaliador seguro: SEM eval. Só números, + - * / e parênteses. Antes de avaliar,
// normaliza "X% de Y" → (X/100*Y) e "X%" → (X/100), e vírgula decimal → ponto.
export function avaliar(entrada: string): number {
  const s = entrada
    .replace(/(\d+(?:[.,]\d+)?)\s*%\s*de\s*(\d+(?:[.,]\d+)?)/gi, '($1/100*$2)')
    .replace(/(\d+(?:[.,]\d+)?)\s*%/g, '($1/100)')
    .replace(/,/g, '.')

  let i = 0
  const skip = () => { while (i < s.length && s[i] === ' ') i++ }

  const parseFactor = (): number => {
    skip()
    if (s[i] === '(') { i++; const v = parseExpr(); skip(); if (s[i] !== ')') throw new Error('parêntese não fechado'); i++; return v }
    if (s[i] === '-') { i++; return -parseFactor() }
    if (s[i] === '+') { i++; return parseFactor() }
    const start = i
    while (i < s.length && /[0-9.]/.test(s[i])) i++
    if (i === start) throw new Error(`token inesperado em "${entrada}"`)
    return Number(s.slice(start, i))
  }
  const parseTerm = (): number => {
    let v = parseFactor()
    for (;;) {
      skip()
      const op = s[i]
      if (op === '*' || op === '/') { i++; const r = parseFactor(); v = op === '*' ? v * r : v / r }
      else return v
    }
  }
  function parseExpr(): number {
    let v = parseTerm()
    for (;;) {
      skip()
      const op = s[i]
      if (op === '+' || op === '-') { i++; const r = parseTerm(); v = op === '+' ? v + r : v - r }
      else return v
    }
  }

  const result = parseExpr()
  skip()
  if (i !== s.length) throw new Error(`sobrou entrada não avaliada em "${entrada}"`)
  if (!Number.isFinite(result)) throw new Error('resultado inválido')
  return result
}

export const calcular: Tool<z.infer<typeof params>> = {
  name: 'calcular',
  description: 'Avalia uma expressão aritmética simples (+, -, *, /, parênteses, porcentagem) e retorna o número.',
  parameters: params,
  async execute({ expressao }) { return { expressao, resultado: avaliar(expressao) } },
  mock({ expressao }) { return { expressao, resultado: avaliar(expressao) } },
}
