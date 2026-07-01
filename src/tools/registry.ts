import type { Tool } from '../types'
import { clima } from './clima'
import { calcular } from './calcular'
import { lembrete } from './lembrete'
import { web } from './web'

// Ordem intencional: clima e lembrete primeiro (fluxo-vitrine), depois utilitários.
export const tools: Tool[] = [clima, calcular, lembrete, web]
