import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { SupabaseWebhookStore } from './store.mjs'

export async function runWorker({ env = process.env, store = new SupabaseWebhookStore({ supabaseUrl: env.INTEGRATION_SUPABASE_URL || env.SUPABASE_URL, serviceRoleKey: env.INTEGRATION_SERVICE_ROLE_KEY }) } = {}) {
  const result = await store.processBatch({ worker: env.INTEGRATION_WORKER_ID || `worker-${randomUUID()}`, limit: Number(env.INTEGRATION_BATCH_SIZE || 10) })
  console.log(JSON.stringify({ event: 'webhook_worker_completed', claimed: result.claimed, processed: result.processed, failed: result.failed }))
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runWorker().catch(error => {
    console.error(JSON.stringify({ level: 'error', event: 'webhook_worker_failed', error: error?.name || 'Error' }))
    process.exitCode = 1
  })
}
