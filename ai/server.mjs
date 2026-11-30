import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { createAiServer } from './gateway.mjs'
import { AiSupabaseStore } from './store.mjs'

export function createAiGatewayServer(options = {}) {
  const env = options.env || process.env
  const store = options.store || new AiSupabaseStore({
    supabaseUrl: env.AI_SUPABASE_URL || env.SUPABASE_URL,
    serviceRoleKey: env.AI_SERVICE_ROLE_KEY
  })
  const { handler } = createAiServer({ ...options, env, store })
  return createServer(handler)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createAiGatewayServer()
  const port = Number(process.env.AI_PORT || 8788)
  const host = process.env.AI_HOST || '127.0.0.1'
  server.listen(port, host, () => console.log(JSON.stringify({ event: 'ai_gateway_started', host, port })))
}
