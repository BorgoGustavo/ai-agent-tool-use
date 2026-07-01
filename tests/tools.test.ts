import { describe, it, expect } from 'vitest'
import { calcular } from '../src/tools/calcular'

describe('calcular', () => {
  it('avalia porcentagem "15% de 340" = 51', () => {
    expect(calcular.mock({ expressao: '15% de 340' })).toEqual({ expressao: '15% de 340', resultado: 51 })
  })
  it('avalia expressão com parênteses', () => {
    expect(calcular.mock({ expressao: '2 * (3 + 4)' })).toEqual({ expressao: '2 * (3 + 4)', resultado: 14 })
  })
  it('rejeita args sem expressao', () => {
    expect(calcular.parameters.safeParse({}).success).toBe(false)
  })
})
