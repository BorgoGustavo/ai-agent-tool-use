import { describe, it, expect } from 'vitest'
import { calcular } from '../src/tools/calcular'
import { clima } from '../src/tools/clima'
import { lembrete } from '../src/tools/lembrete'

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

describe('buscar_clima', () => {
  it('mock retorna cidade e vaiChover boolean', () => {
    const r = clima.mock({ cidade: 'São Paulo', dia: 'amanha' }) as any
    expect(r.cidade).toBe('São Paulo')
    expect(typeof r.vaiChover).toBe('boolean')
    expect(typeof r.chanceChuvaPct).toBe('number')
  })
  it('rejeita args sem cidade', () => {
    expect(clima.parameters.safeParse({ dia: 'amanha' }).success).toBe(false)
  })
})

describe('criar_lembrete', () => {
  it('mock retorna ok e não escreve em disco', () => {
    const r = lembrete.mock({ texto: 'levar guarda-chuva' }) as any
    expect(r.ok).toBe(true)
    expect(r.lembrete.texto).toBe('levar guarda-chuva')
    expect(r.lembrete.quando).toBeNull()
  })
  it('rejeita args sem texto', () => {
    expect(lembrete.parameters.safeParse({}).success).toBe(false)
  })
})
