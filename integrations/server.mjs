import { createServer } from 'node:http'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { createInternalEnqueueHandler, createWebhookHandler, WebhookError } from './webhook.mjs'
import { SupabaseWebhookStore } from './store.mjs'

function configuredSecret(name, env) {
  const value = env[name]
  if (!value || value.length < 32) throw new WebhookError('Webhook secret is not configured', 503, 'secret_not_configured')
  return value
}

function validToken(provided, expected) {
  if (!expected || expected.length < 32 || !provided) return false
  const left = Buffer.from(provided)
  const right = Buffer.from(expected)
  return left.length === right.length && timingSafeEqual(left, right)
}

function toWebRequest(request) {
  return new Request(`http://${request.headers.host || 'localhost'}${request.url}`, {
    method: request.method,
    headers: request.headers,
    body: ['GET', 'HEAD'].includes(request.method) ? undefined : request,
    duplex: 'half'
  })
}

export function createIntegrationServer({ env = process.env, store = new SupabaseWebhookStore({ supabaseUrl: env.INTEGRATION_SUPABASE_URL || env.SUPABASE_URL, serviceRoleKey: env.INTEGRATION_SERVICE_ROLE_KEY }) } = {}) {
  const internalEnqueue = createInternalEnqueueHandler({ enqueue: event => store.enqueue(event) })
  const handlers = new Map([
    ['/integrations/payment', createWebhookHandler({ provider: 'payment', getSecret: () => configuredSecret('WEBHOOK_SECRET_PAYMENT', env), enqueue: event => store.enqueue(event) })],
    ['/integrations/logistics', createWebhookHandler({ provider: 'logistics', getSecret: () => configuredSecret('WEBHOOK_SECRET_LOGISTICS', env), enqueue: event => store.enqueue(event) })]
  ])
  return createServer(async (request, response) => {
    const requestId = request.headers['x-request-id'] || randomUUID()
    response.setHeader('x-request-id', String(requestId))
    response.setHeader('cache-control', 'no-store')
    const pathname = new URL(request.url, `http://${request.headers.host || 'localhost'}`).pathname
    if (pathname === '/health') {
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
      response.end(JSON.stringify({ status: 'ok', service: 'integration-ingress' }))
      return
    }
    if (pathname === '/internal/webhooks/enqueue' && request.method === 'POST') {
      if (!validToken(request.headers.authorization?.replace(/^Bearer\s+/i, ''), env.INTEGRATION_WORKER_TOKEN)) {
        response.writeHead(401, { 'content-type': 'application/json; charset=utf-8' })
        response.end(JSON.stringify({ status: 'error', code: 'unauthorized', request_id: requestId }))
        return
      }
      try {
        const result = await internalEnqueue(toWebRequest(request))
        response.writeHead(result.status, Object.fromEntries(result.headers))
        response.end(await result.text())
      } catch (error) {
        console.error(JSON.stringify({ level: 'error', event: 'internal_enqueue_failed', request_id: requestId, error: error?.name || 'Error' }))
        response.writeHead(503, { 'content-type': 'application/json; charset=utf-8' })
        response.end(JSON.stringify({ status: 'error', code: 'enqueue_unavailable', request_id: requestId }))
      }
      return
    }
    if (pathname === '/internal/webhooks/process' && request.method === 'POST') {
      if (!validToken(request.headers.authorization?.replace(/^Bearer\s+/i, ''), env.INTEGRATION_WORKER_TOKEN)) {
        response.writeHead(401, { 'content-type': 'application/json; charset=utf-8' })
        response.end(JSON.stringify({ status: 'error', code: 'unauthorized', request_id: requestId }))
        return
      }
      try {
        const result = await store.processBatch({ worker: request.headers['x-worker-id'] || 'integration-worker', limit: 10 })
        response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        response.end(JSON.stringify({ ...result, request_id: requestId }))
      } catch (error) {
        console.error(JSON.stringify({ level: 'error', event: 'webhook_worker_failed', request_id: requestId, error: error?.name || 'Error' }))
        response.writeHead(503, { 'content-type': 'application/json; charset=utf-8' })
        response.end(JSON.stringify({ status: 'error', code: 'worker_unavailable', request_id: requestId }))
      }
      return
    }
    const handler = handlers.get(pathname)
    if (!handler) {
      response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
      response.end(JSON.stringify({ status: 'error', code: 'not_found', request_id: requestId }))
      return
    }
    try {
      const result = await handler(toWebRequest(request))
      response.writeHead(result.status, Object.fromEntries(result.headers))
      response.end(await result.text())
    } catch (error) {
      console.error(JSON.stringify({ level: 'error', event: 'integration_request_failed', request_id: requestId, error: error?.name || 'Error' }))
      response.writeHead(503, { 'content-type': 'application/json; charset=utf-8' })
      response.end(JSON.stringify({ status: 'error', code: 'request_unavailable', request_id: requestId }))
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createIntegrationServer()
  const port = Number(process.env.INTEGRATION_PORT || 8787)
  const host = process.env.INTEGRATION_HOST || '127.0.0.1'
  server.listen(port, host, () => console.log(JSON.stringify({ event: 'integration_server_started', host, port })))
}
