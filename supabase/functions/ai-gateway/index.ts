import { createAiServer } from './gateway.mjs'
import { AiSupabaseStore } from './store.mjs'
import { NodeResponse, toNodeRequest } from './adapter.mjs'

const env = Deno.env.toObject()
// Fail closed to the deterministic local provider until a real model is configured in dashboard secrets.
env.AI_PROVIDER = env.AI_PROVIDER || 'local'
const store = new AiSupabaseStore({
  supabaseUrl: env.AI_SUPABASE_URL || env.SUPABASE_URL,
  serviceRoleKey: env.AI_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY
})
const { handler } = createAiServer({ env, store })

const MOUNT_PREFIXES = ['/functions/v1/ai-gateway', '/ai-gateway']

Deno.serve(async request => {
  const nodeResponse = new NodeResponse()
  await handler(await toNodeRequest(request, { prefixes: MOUNT_PREFIXES }), nodeResponse)
  return new Response(nodeResponse.body, { status: nodeResponse.statusCode, headers: nodeResponse.headers })
})
