import test from 'node:test'
import assert from 'node:assert/strict'
import { canonicalJson, createWebhookHandler, eventEnvelope, payloadHash, signWebhookPayload, verifyWebhookSignature, WebhookError } from '../integrations/webhook.mjs'
import { SupabaseWebhookStore } from '../integrations/store.mjs'

const secret = 'local-test-secret-that-is-at-least-32-characters'
const timestamp = 1795708800
const rawBody = JSON.stringify({ id: 'evt-1', type: 'shipment.in_transit', data: { shipment_id: 'ship-1' } })
const signature = signWebhookPayload({ secret, rawBody, timestamp })

function request({ body = rawBody, sig = signature, contentType = 'application/json', method = 'POST', eventId } = {}) {
  const headers = { 'content-type': contentType, 'x-sazeyar-signature': sig }
  if (eventId) headers['x-provider-event-id'] = eventId
  return new Request('http://localhost/integrations/logistics', { method, headers, body: method === 'GET' ? undefined : body })
}

test('canonical payload hashes are stable across object key order', async () => {
  assert.equal(canonicalJson({ b: 1, a: { d: 2, c: 3 } }), '{"a":{"c":3,"d":2},"b":1}')
  assert.equal(await payloadHash({ b: 1, a: 2 }), await payloadHash({ a: 2, b: 1 }))
  assert.throws(() => canonicalJson({ value: undefined }), WebhookError)
  const circular = {}; circular.self = circular
  assert.throws(() => canonicalJson(circular), WebhookError)
})

test('HMAC verification accepts exact raw bytes and rejects tampering or stale timestamps', async () => {
  assert.deepEqual(await verifyWebhookSignature({ secret, rawBody, signatureHeader: signature, now: timestamp * 1000 }), { timestamp })
  await assert.rejects(verifyWebhookSignature({ secret, rawBody: `${rawBody} `, signatureHeader: signature, now: timestamp * 1000 }), /does not match/)
  await assert.rejects(verifyWebhookSignature({ secret, rawBody, signatureHeader: signature, now: (timestamp + 301) * 1000 }), /outside the accepted window/)
  await assert.rejects(verifyWebhookSignature({ secret, rawBody, signatureHeader: 't=1,v1=abc', now: timestamp * 1000 }), /malformed/)
  await assert.rejects(verifyWebhookSignature({ secret: 'short', rawBody, signatureHeader: signature, now: timestamp * 1000 }), /not configured/)
})

test('event envelope requires stable identifiers and valid occurrence time', () => {
  const event = eventEnvelope(JSON.parse(rawBody))
  assert.equal(event.eventId, 'evt-1')
  assert.equal(event.eventType, 'shipment.in_transit')
  assert.equal(eventEnvelope({ id: 'body-id', type: 'payment.succeeded', occurred_at: '2026-11-27T00:00:00Z' }, 'header-id').eventId, 'header-id')
  assert.throws(() => eventEnvelope({ type: 'shipment.delivered' }), /stable event id/)
  assert.throws(() => eventEnvelope({ id: 'evt', type: 'Bad Type' }), /event type/)
  assert.throws(() => eventEnvelope({ id: 'evt', type: 'shipment.delivered', occurred_at: 'not-a-date' }), /occurrence time/)
})

test('signed webhook is enqueued with canonical hash and no mutation before worker processing', async () => {
  const calls = []
  const handler = createWebhookHandler({ provider: 'logistics', getSecret: () => secret, now: () => timestamp * 1000, enqueue: async event => { calls.push(event); return { status: 'accepted' } } })
  const response = await handler(request())
  assert.equal(response.status, 200)
  assert.equal((await response.json()).status, 'accepted')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].provider, 'logistics')
  assert.equal(calls[0].payloadHash, await payloadHash(JSON.parse(rawBody)))
  assert.equal(calls[0].eventId, 'evt-1')
})

test('duplicate delivery is acknowledged and payload conflict returns 409', async () => {
  for (const [status, expected] of [['duplicate', 200], ['conflict', 409]]) {
    const handler = createWebhookHandler({ provider: 'payment', getSecret: () => secret, now: () => timestamp * 1000, enqueue: async () => ({ status }) })
    const response = await handler(request())
    assert.equal(response.status, expected)
    assert.equal((await response.json()).request_id.length, 36)
  }
})

test('invalid signature never reaches enqueue', async () => {
  let called = false
  const handler = createWebhookHandler({ provider: 'logistics', getSecret: () => secret, now: () => timestamp * 1000, enqueue: async () => { called = true } })
  const response = await handler(request({ sig: 't=1795708800,v1=' + '0'.repeat(64) }))
  assert.equal(response.status, 401)
  assert.equal((await response.json()).code, 'invalid_signature')
  assert.equal(called, false)
})

test('signed malformed JSON and oversized bodies fail closed', async () => {
  let called = false
  const handler = createWebhookHandler({ provider: 'logistics', getSecret: () => secret, now: () => timestamp * 1000, maxBodyBytes: 64, enqueue: async () => { called = true } })
  const malformed = '{not-json'
  const malformedResponse = await handler(request({ body: malformed, sig: signWebhookPayload({ secret, rawBody: malformed, timestamp }) }))
  assert.equal(malformedResponse.status, 422)
  const large = JSON.stringify({ id: 'evt-large', type: 'shipment.delivered', data: 'x'.repeat(100) })
  const largeResponse = await handler(request({ body: large, sig: signWebhookPayload({ secret, rawBody: large, timestamp }) }))
  assert.equal(largeResponse.status, 413)
  assert.equal(called, false)
})

test('wrong method and content type are rejected before parsing', async () => {
  const handler = createWebhookHandler({ provider: 'logistics', getSecret: () => secret, now: () => timestamp * 1000, enqueue: async () => ({ status: 'accepted' }) })
  assert.equal((await handler(request({ method: 'GET' }))).status, 405)
  assert.equal((await handler(request({ contentType: 'text/plain' }))).status, 415)
})

test('store uses server-only authorization and bounded worker batches', async () => {
  const calls = []
  const fetchImpl = async (url, options) => {
    calls.push({ url, options })
    const name = url.split('/rpc/')[1]
    const data = name === 'ls_webhook_claim_045' ? [{ id: 'inbox-1' }] : name === 'ls_webhook_process_045' ? { status: 'processed' } : { status: 'accepted' }
    return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const store = new SupabaseWebhookStore({ supabaseUrl: 'http://localhost:54321/', serviceRoleKey: 'server-only-test-key', fetchImpl })
  const event = { provider: 'payment', eventId: 'evt-1', eventType: 'payment.succeeded', payloadHash: 'a'.repeat(64), payload: { id: 'evt-1' }, occurredAt: '2026-11-27T00:00:00.000Z' }
  assert.deepEqual(await store.enqueue(event), { status: 'accepted' })
  assert.equal(calls[0].url, 'http://localhost:54321/rest/v1/rpc/ls_webhook_enqueue_045')
  assert.equal(calls[0].options.headers.authorization, 'Bearer server-only-test-key')
  assert.equal(JSON.parse(calls[0].options.body).p_event_id, 'evt-1')
  const result = await store.processBatch({ worker: 'worker-test', limit: 100 })
  assert.equal(result.claimed, 1)
  assert.equal(result.processed, 1)
  assert.equal(JSON.parse(calls[1].options.body).p_limit, 50)
  assert.equal(JSON.parse(calls[2].options.body).p_worker, 'worker-test')
})
