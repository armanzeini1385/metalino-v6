import test from 'node:test'
import assert from 'node:assert/strict'
import { createIntegrationServer } from '../integrations/server.mjs'
import { signWebhookPayload } from '../integrations/webhook.mjs'

const secret = 'local-server-secret-that-is-at-least-32-characters'
const workerToken = 'local-worker-token-that-is-at-least-32-characters'

test('trusted n8n enqueue requires a strong worker token and hashes normalized events', async () => {
  const events = []
  const server = createIntegrationServer({
    env: { INTEGRATION_WORKER_TOKEN: workerToken },
    store: { enqueue: async event => { events.push(event); return { status: 'accepted' } } }
  })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  const base = `http://127.0.0.1:${server.address().port}`
  const headers = { authorization: `Bearer ${workerToken}`, 'content-type': 'application/json' }
  const event = { provider: 'payment', id: 'n8n-evt-1', type: 'payment.succeeded', occurred_at: '2026-11-27T12:00:00.000Z', data: { payment_id: 'payment-1', provider_payment_id: 'provider-1' } }
  try {
    const denied = await fetch(`${base}/internal/webhooks/enqueue`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(event) })
    assert.equal(denied.status, 401)
    assert.equal(events.length, 0)

    const accepted = await fetch(`${base}/internal/webhooks/enqueue`, { method: 'POST', headers, body: JSON.stringify(event) })
    assert.equal(accepted.status, 200)
    assert.equal((await accepted.json()).event_id, 'n8n-evt-1')
    assert.equal(events.length, 1)
    assert.equal(events[0].provider, 'payment')
    assert.equal(events[0].eventType, 'payment.succeeded')
    assert.equal(events[0].payload.provider, undefined)
    assert.match(events[0].payloadHash, /^[a-f0-9]{64}$/)

    const invalid = await fetch(`${base}/internal/webhooks/enqueue`, { method: 'POST', headers, body: JSON.stringify({ ...event, provider: 'financial' }) })
    assert.equal(invalid.status, 422)
    assert.equal((await invalid.json()).code, 'invalid_provider')
    assert.equal(events.length, 1)
  } finally {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
})

test('HTTP ingress verifies signatures and protects the worker endpoint', async () => {
  const events = []
  const batches = []
  const server = createIntegrationServer({
    env: { WEBHOOK_SECRET_PAYMENT: secret, WEBHOOK_SECRET_LOGISTICS: secret, INTEGRATION_WORKER_TOKEN: workerToken },
    store: {
      enqueue: async event => { events.push(event); return { status: 'accepted' } },
      processBatch: async options => { batches.push(options); return { claimed: 1, processed: 1, failed: 0 } }
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const health = await fetch(`${base}/health`)
    assert.equal(health.status, 200)
    assert.equal((await health.json()).status, 'ok')

    const rawBody = JSON.stringify({ id: 'http-evt-1', type: 'payment.succeeded', data: { payment_id: 'payment-1', provider_payment_id: 'provider-1' } })
    const timestamp = Math.floor(Date.now() / 1000)
    const signature = signWebhookPayload({ secret, rawBody, timestamp })
    const signed = await fetch(`${base}/integrations/payment`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-sazeyar-signature': signature },
      body: rawBody
    })
    assert.equal(signed.status, 200)
    assert.equal((await signed.json()).status, 'accepted')
    assert.equal(events.length, 1)
    assert.equal(events[0].eventId, 'http-evt-1')

    const unauthorized = await fetch(`${base}/internal/webhooks/process`, { method: 'POST' })
    assert.equal(unauthorized.status, 401)
    assert.equal(batches.length, 0)

    const worker = await fetch(`${base}/internal/webhooks/process`, {
      method: 'POST',
      headers: { authorization: `Bearer ${workerToken}`, 'x-worker-id': 'test-worker' }
    })
    assert.equal(worker.status, 200)
    assert.equal((await worker.json()).processed, 1)
    assert.deepEqual(batches, [{ worker: 'test-worker', limit: 10 }])
  } finally {
    await new Promise(resolve => {
      server.close(resolve)
      server.closeAllConnections()
    })
  }
})
