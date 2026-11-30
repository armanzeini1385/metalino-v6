import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

export class WebhookError extends Error {
  constructor(message, status = 400, code = 'invalid_webhook') {
    super(message)
    this.name = 'WebhookError'
    this.status = status
    this.code = code
  }
}

export function canonicalJson(value) {
  const ancestors = new Set()
  const normalize = item => {
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return item
    if (typeof item === 'number' && Number.isFinite(item)) return item
    if (Array.isArray(item)) {
      if (ancestors.has(item)) throw new WebhookError('Circular JSON payload', 422)
      ancestors.add(item)
      const result = item.map(normalize)
      ancestors.delete(item)
      return result
    }
    if (typeof item === 'object') {
      if (ancestors.has(item)) throw new WebhookError('Circular JSON payload', 422)
      ancestors.add(item)
      const result = Object.fromEntries(Object.keys(item).sort().map(key => [key, normalize(item[key])]))
      ancestors.delete(item)
      return result
    }
    throw new WebhookError('Payload must contain only JSON values', 422)
  }
  return JSON.stringify(normalize(value))
}

export async function payloadHash(payload) {
  return createHash('sha256').update(canonicalJson(payload), 'utf8').digest('hex')
}

export function parseSignatureHeader(value) {
  const parts = String(value || '').split(',').map(part => part.trim())
  const timestamp = parts.find(part => part.startsWith('t='))?.slice(2)
  const signature = parts.find(part => part.startsWith('v1='))?.slice(3)
  if (!/^\d{10,}$/.test(timestamp || '') || !/^[a-f0-9]{64}$/.test(signature || '')) {
    throw new WebhookError('Missing or malformed webhook signature', 401, 'invalid_signature')
  }
  return { timestamp: Number(timestamp), signature }
}

export async function verifyWebhookSignature({ secret, rawBody, signatureHeader, now = Date.now(), toleranceSeconds = 300 }) {
  if (typeof secret !== 'string' || secret.length < 32) throw new WebhookError('Webhook secret is not configured', 503, 'secret_not_configured')
  const { timestamp, signature } = parseSignatureHeader(signatureHeader)
  const nowSeconds = Math.floor(now / 1000)
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) throw new WebhookError('Webhook timestamp is outside the accepted window', 401, 'stale_signature')
  const expected = signatureFor(secret, `${timestamp}.${rawBody}`)
  if (!timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'))) {
    throw new WebhookError('Webhook signature does not match', 401, 'invalid_signature')
  }
  return { timestamp }
}

function signatureFor(secret, message) {
  return createHmac('sha256', secret).update(message, 'utf8').digest('hex')
}

export function signWebhookPayload({ secret, rawBody, timestamp = Math.floor(Date.now() / 1000) }) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('A secret of at least 32 characters is required')
  return `t=${timestamp},v1=${signatureFor(secret, `${timestamp}.${rawBody}`)}`
}

export function eventEnvelope(body, headerEventId) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new WebhookError('Webhook body must be a JSON object', 422)
  const eventId = String(headerEventId || body.id || '').trim()
  const eventType = String(body.type || '').trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(eventId)) throw new WebhookError('A stable event id is required', 422)
  if (!/^[a-z][a-z0-9_.]{0,63}$/.test(eventType)) throw new WebhookError('A valid event type is required', 422)
  const occurredAt = body.occurred_at || new Date().toISOString()
  if (!Number.isFinite(Date.parse(occurredAt))) throw new WebhookError('Invalid event occurrence time', 422)
  return { eventId, eventType, payload: body, occurredAt: new Date(occurredAt).toISOString() }
}

async function readLimitedBody(request, maxBodyBytes) {
  const declared = Number(request.headers.get('content-length') || 0)
  if (declared > maxBodyBytes) throw new WebhookError('Webhook body is too large', 413, 'body_too_large')
  const reader = request.body?.getReader()
  if (!reader) throw new WebhookError('Webhook body is required', 400)
  const chunks = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBodyBytes) throw new WebhookError('Webhook body is too large', 413, 'body_too_large')
    chunks.push(Buffer.from(value))
  }
  return Buffer.concat(chunks).toString('utf8')
}

function jsonResponse(status, body, requestId) {
  return new Response(JSON.stringify({ ...body, request_id: requestId }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-request-id': requestId }
  })
}

export function createInternalEnqueueHandler({ enqueue, maxBodyBytes = 262144 }) {
  if (typeof enqueue !== 'function') throw new Error('An enqueue function is required')
  return async function handleInternalEvent(request) {
    const requestId = randomUUID()
    try {
      if (request.method !== 'POST') throw new WebhookError('Method not allowed', 405, 'method_not_allowed')
      if (!String(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) throw new WebhookError('Content-Type must be application/json', 415)
      const rawBody = await readLimitedBody(request, maxBodyBytes)
      let parsed
      try { parsed = JSON.parse(rawBody) } catch { throw new WebhookError('Malformed JSON body', 422) }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new WebhookError('Webhook body must be a JSON object', 422)
      const { provider, ...body } = parsed
      if (!['payment', 'logistics'].includes(provider)) throw new WebhookError('Unsupported provider', 422, 'invalid_provider')
      const event = eventEnvelope(body, request.headers.get('x-provider-event-id'))
      const result = await enqueue({ provider, ...event, payloadHash: await payloadHash(event.payload) })
      if (result?.status === 'conflict') throw new WebhookError('Event id was already used with a different payload', 409, 'event_conflict')
      return jsonResponse(200, { status: result?.status || 'accepted', event_id: event.eventId }, requestId)
    } catch (error) {
      const known = error instanceof WebhookError
      if (!known) console.error(JSON.stringify({ level: 'error', event: 'internal_enqueue_failed', request_id: requestId, error: error?.name || 'Error' }))
      return jsonResponse(known ? error.status : 503, { status: 'error', code: known ? error.code : 'enqueue_unavailable', request_id: requestId }, requestId)
    }
  }
}

export function createWebhookHandler({ provider, getSecret, enqueue, now = () => Date.now(), maxBodyBytes = 262144 }) {
  if (!/^[a-z][a-z0-9_-]{0,31}$/.test(provider || '')) throw new Error('A valid provider is required')
  if (typeof enqueue !== 'function') throw new Error('An enqueue function is required')
  return async function handleWebhook(request) {
    const requestId = randomUUID()
    try {
      if (request.method !== 'POST') throw new WebhookError('Method not allowed', 405, 'method_not_allowed')
      if (!String(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) throw new WebhookError('Content-Type must be application/json', 415)
      const rawBody = await readLimitedBody(request, maxBodyBytes)
      const secret = await getSecret()
      await verifyWebhookSignature({ secret, rawBody, signatureHeader: request.headers.get('x-sazeyar-signature'), now: now() })
      let parsed
      try { parsed = JSON.parse(rawBody) } catch { throw new WebhookError('Malformed JSON body', 422) }
      const event = eventEnvelope(parsed, request.headers.get('x-provider-event-id'))
      const result = await enqueue({ provider, ...event, payloadHash: await payloadHash(event.payload) })
      if (result?.status === 'conflict') throw new WebhookError('Event id was already used with a different payload', 409, 'event_conflict')
      return jsonResponse(200, { status: result?.status || 'accepted', event_id: event.eventId }, requestId)
    } catch (error) {
      const known = error instanceof WebhookError
      if (!known) console.error(JSON.stringify({ level: 'error', event: 'webhook_enqueue_failed', provider, request_id: requestId, error: error?.name || 'Error' }))
      return jsonResponse(known ? error.status : 503, { status: 'error', code: known ? error.code : 'enqueue_unavailable' }, requestId)
    }
  }
}
