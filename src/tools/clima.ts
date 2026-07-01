import { z } from 'zod'
import type { Tool } from '../types'

const params = z.object({
  cidade: z.string().describe('Nome da cidade, ex.: "São Paulo"'),
  // nullable().optional() em vez de default: os tipos de entrada e saída coincidem (schema
  // atribuível a Tool<Args>) e o strict mode da OpenAI aceita (campo required aceitando null).
  // O default 'amanha' é aplicado no código.
  dia: z.enum(['hoje', 'amanha']).nullable().optional().describe('Dia da previsão (padrão: amanha)'),
})
type Args = z.infer<typeof params>

interface Previsao {
  cidade: string
  dia: 'hoje' | 'amanha'
  chanceChuvaPct: number
  tempMaxC: number
  tempMinC: number
  vaiChover: boolean
}

// Open-Meteo é keyless. Dois passos: geocoding (cidade → lat/lon) e forecast diário.
async function buscarPrevisao({ cidade, dia }: Args): Promise<Previsao> {
  const diaEfetivo = dia ?? 'amanha'
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cidade)}&count=1&language=pt&format=json`
  const geo = (await (await fetch(geoUrl)).json()) as { results?: { latitude: number; longitude: number; name: string }[] }
  const local = geo.results?.[0]
  if (!local) throw new Error(`cidade não encontrada: "${cidade}"`)

  const fUrl = `https://api.open-meteo.com/v1/forecast?latitude=${local.latitude}&longitude=${local.longitude}&daily=precipitation_probability_max,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2`
  const f = (await (await fetch(fUrl)).json()) as {
    daily?: { precipitation_probability_max: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] }
  }
  const idx = diaEfetivo === 'hoje' ? 0 : 1
  const d = f.daily
  if (!d) throw new Error('previsão indisponível')
  const chanceChuvaPct = d.precipitation_probability_max[idx] ?? 0
  return {
    cidade: local.name,
    dia: diaEfetivo,
    chanceChuvaPct,
    tempMaxC: d.temperature_2m_max[idx] ?? 0,
    tempMinC: d.temperature_2m_min[idx] ?? 0,
    vaiChover: chanceChuvaPct >= 50,
  }
}

export const clima: Tool<Args> = {
  name: 'buscar_clima',
  description: 'Consulta a previsão do tempo de uma cidade (hoje ou amanhã), incluindo chance de chuva.',
  parameters: params,
  execute: buscarPrevisao,
  // Mock determinístico: sempre "vai chover" para exercitar o passo condicional da demo.
  mock({ cidade, dia }): Previsao {
    return { cidade, dia: dia ?? 'amanha', chanceChuvaPct: 80, tempMaxC: 22, tempMinC: 16, vaiChover: true }
  },
}
