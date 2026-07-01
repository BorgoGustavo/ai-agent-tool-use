import { Hono } from 'hono'
import { serveStatic } from '@hono/node-server/serve-static'
import { runAgent } from './agent'
import { tools } from './tools/registry'

export const app = new Hono()

app.post('/api/agent', async (c) => {
  const { objetivo } = await c.req.json<{ objetivo?: string }>().catch(() => ({ objetivo: undefined }))
  if (!objetivo?.trim()) return c.json({ error: 'objetivo vazio' }, 400)
  const res = await runAgent(objetivo, { tools })
  return c.json(res)
})

// Serve a demo estática (index.html) a partir de ./public.
app.use('/*', serveStatic({ root: './public' }))
