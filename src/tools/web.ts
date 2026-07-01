import { z } from 'zod'
import type { Tool } from '../types'

const params = z.object({
  consulta: z.string().min(1).describe('O que buscar, ex.: "capital da França"'),
})
type Args = z.infer<typeof params>

interface Resultado { titulo: string; resumo: string }

// Wikipedia REST search é keyless e estruturada. Retorna título + descrição/trecho.
async function buscar({ consulta }: Args): Promise<{ consulta: string; resultados: Resultado[] }> {
  const url = `https://pt.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(consulta)}&limit=3`
  const data = (await (await fetch(url)).json()) as {
    pages?: { title: string; description?: string; excerpt?: string }[]
  }
  const resultados = (data.pages ?? []).map((p) => ({
    titulo: p.title,
    // excerpt vem com marcações <span>; limpamos para texto puro.
    resumo: (p.description ?? p.excerpt ?? '').replace(/<[^>]+>/g, '').trim(),
  }))
  return { consulta, resultados }
}

export const web: Tool<Args> = {
  name: 'buscar_web',
  description: 'Busca informações na Wikipedia e retorna títulos e resumos dos resultados.',
  parameters: params,
  execute: buscar,
  mock({ consulta }) {
    return { consulta, resultados: [{ titulo: `Resultado (mock) para "${consulta}"`, resumo: `Resumo determinístico sobre ${consulta}.` }] }
  },
}
