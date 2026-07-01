// Modo mock: ativo quando explicitamente pedido (MOCK=1) ou quando não há chave de API.
// Assim o projeto roda 100% offline e determinístico por padrão, sem custo.
export function isMockMode(): boolean {
  return process.env.MOCK === '1' || !process.env.OPENAI_API_KEY
}
