import 'dotenv/config'
import { runAgent } from './agent'
import { tools } from './tools/registry'
import { isMockMode } from './config'

// Uso: npm run dev -- "<objetivo>"
const objetivo = process.argv.slice(2).join(' ').trim()
if (!objetivo) {
  console.error('Uso: npm run dev -- "<objetivo em linguagem natural>"')
  process.exit(1)
}

const res = await runAgent(objetivo, { tools })

for (const [i, s] of res.steps.entries()) {
  console.log(`\n[passo ${i + 1}] ${s.tool} (${s.isError ? 'ERRO' : 'ok'})`)
  console.log('  args:', JSON.stringify(s.args))
  console.log('  →', JSON.stringify(s.result))
}

console.log('\n=== resposta ===')
console.log(res.finalAnswer)

if (res.stoppedReason === 'limite') console.error('\n[aviso: limite de passos atingido]')
if (isMockMode()) {
  console.error('[modo mock — planner e ferramentas simulados. Defina OPENAI_API_KEY no .env para o modo real.]')
}
