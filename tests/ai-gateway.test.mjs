import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createAiServer } from '../ai/gateway.mjs'

const userId = '77777777-7777-4777-8777-777777777777'
const chunkId = 'aaaaaaaa-1111-4111-8111-111111111111'

function finalOutput(overrides = {}) {
  return {
    schema_version: '1.0', agent: 'buyer', locale: 'fa', grounding: 'supported',
    summary: 'خلاصهٔ مستند', answer: 'پاسخ بر اساس سند مجاز.', confidence: 0.7,
    citations: [{ chunk_id: chunkId }], actions: [], handoff: null, ...overrides
  }
}

class MemoryStore {
  constructor() {
    this.runs = []
    this.approvals = []
    this.messages = []
    this.replays = new Map()
    this.executions = []
    this.sequence = 0
  }
  async getUser(token) {
    if (token !== 'local-user-token') throw Object.assign(new Error('unauthorized'), { status: 401, code: 'unauthorized' })
    return { id: userId }
  }
  async catalog() { return { agents: [{ code: 'buyer', title: 'مشاور خرید' }], policy: {} } }
  async createConversation({ agent, title }) { return { id: `cccccccc-1111-4111-8111-${String(++this.sequence).padStart(12, '0')}`, agent_code: agent, title } }
  async createRun({ conversationId, agent, message, idempotencyKey, locale = 'fa' }) {
    const key = `${userId}:${idempotencyKey}`
    if (this.replays.has(key)) return { run: this.replays.get(key), replay: true }
    const run = {
      id: `dddddddd-1111-4111-8111-${String(++this.sequence).padStart(12, '0')}`,
      user_id: userId, conversation_id: conversationId, agent_code: agent, locale, input_message: message,
      status: 'queued', model: { name: 'local-contract-v1', input_cost_per_million: 2, output_cost_per_million: 4 },
      approval_ttl_minutes: 30
    }
    this.runs.push(run)
    this.messages.push({ conversation_id: conversationId, role: 'user', content: message })
    this.replays.set(key, run)
    return { run, replay: false }
  }
  async claimRun({ runId }) {
    const run = this.runs.find(item => item.id === runId)
    if (!run || run.status !== 'queued') return null
    run.status = 'running'
    return run
  }
  async retrieve() { return [{ chunk_id: chunkId, document_id: 'eeeeeeee-1111-4111-8111-111111111111', title: 'سیاست خرید', content: 'قیمت و موجودی باید از دیتابیس خوانده شود.' }] }
  async conversation({ userId: actor, conversationId }) {
    if (actor !== userId) throw Object.assign(new Error('forbidden'), { status: 403, code: 'forbidden' })
    return { messages: this.messages.filter(item => item.conversation_id === conversationId), runs: [], approvals: [] }
  }
  async completeRun({ runId, status, output, usage, cost, latencyMs, errorCode, toolCalls = [] }) {
    const run = this.runs.find(item => item.id === runId)
    Object.assign(run, { status, output, usage, cost, latency_ms: latencyMs, error_code: errorCode || null, tool_calls: toolCalls })
    if (status === 'completed') this.messages.push({ conversation_id: run.conversation_id, role: 'assistant', content: output.answer })
    return { run }
  }
  async createApproval({ runId, actionIndex, tool, payload, summary }) {
    const approval = { id: `eeeeeeee-2222-4222-8222-${String(++this.sequence).padStart(12, '0')}`, run_id: runId, user_id: userId, action_index: actionIndex, tool, payload, summary, action: { tool, payload, summary }, status: 'pending' }
    this.approvals.push(approval)
    return approval
  }
  async decideApproval({ userId: actor, approvalId, decision }) {
    const approval = this.approvals.find(item => item.id === approvalId)
    if (!approval || approval.user_id !== actor) throw Object.assign(new Error('forbidden'), { status: 403, code: 'forbidden' })
    approval.status = decision === 'approve' ? 'approved' : 'rejected'
    if (decision === 'reject') this.runs.find(item => item.id === approval.run_id).status = 'denied'
    return { approval }
  }
  async claimApproval({ approvalId }) {
    const approval = this.approvals.find(item => item.id === approvalId)
    if (!approval || approval.status !== 'approved') return null
    approval.status = 'executing'
    return approval
  }
  async completeApproval({ approvalId, status, result }) {
    const approval = this.approvals.find(item => item.id === approvalId)
    approval.status = status
    approval.result = result
    this.runs.find(item => item.id === approval.run_id).status = status === 'executed' ? 'completed' : 'failed'
    return { approval }
  }
  async rpcAsUser(name, payload) { this.executions.push({ name, payload }); return { id: 'created-id' } }
  async rpc(name, payload) {
    if (name === 'ls_ai_run_get_047') {
      const run = this.runs.find(item => item.id === payload.p_run && item.user_id === payload.p_user)
      if (!run) throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' })
      return { run }
    }
    throw new Error(`Unexpected RPC ${name}`)
  }
}

function scriptedProvider(responses) {
  return {
    supportsEmbeddings: false,
    calls: 0,
    async generate(input) {
      this.lastInput = input
      const response = responses[this.calls++]
      if (!response) throw Object.assign(new Error('provider unavailable'), { code: 'provider_unavailable' })
      return response
    }
  }
}

async function withServer(options, callback) {
  const store = options.store || new MemoryStore()
  const { handler } = createAiServer({ env: { AI_WORKER_ID: 'test-worker', ...(options.env || {}) }, store, provider: options.provider, gateway: options.gateway })
  const server = createServer(handler)
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  const base = `http://127.0.0.1:${server.address().port}`
  try { await callback({ base, store }) } finally {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
}

function chat(body = {}) {
  return { agent: 'buyer', message: 'برای خرید میلگرد چه بررسی کنم؟', locale: 'fa', idempotency_key: 'idempotency-key-0000001', ...body }
}

test('AI gateway enforces an exact-origin CORS allowlist and constrained preflight', async () => {
  await withServer({ provider: scriptedProvider([]), env: { AI_ALLOWED_ORIGINS: 'https://app.example.test,http://127.0.0.1:5180' } }, async ({ base }) => {
    const allowed = await fetch(`${base}/health`, { headers: { origin: 'https://app.example.test' } })
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://app.example.test')
    assert.equal(allowed.headers.get('vary'), 'Origin')

    const denied = await fetch(`${base}/health`, { headers: { origin: 'https://untrusted.example.test' } })
    assert.equal(denied.headers.get('access-control-allow-origin'), null)
    assert.equal(denied.headers.get('vary'), 'Origin')

    const preflight = await fetch(`${base}/ai/chat`, {
      method: 'OPTIONS',
      headers: {
        origin: 'https://app.example.test',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,content-type,x-request-id'
      }
    })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://app.example.test')
    assert.equal(preflight.headers.get('access-control-allow-methods'), 'GET,POST,OPTIONS')
    assert.equal(preflight.headers.get('access-control-allow-headers'), 'authorization,content-type,x-request-id')
    assert.equal(preflight.headers.get('access-control-max-age'), '600')

    const deniedPreflight = await fetch(`${base}/ai/chat`, { method: 'OPTIONS', headers: { origin: 'https://untrusted.example.test' } })
    assert.equal(deniedPreflight.status, 403)
    assert.equal((await deniedPreflight.json()).code, 'origin_forbidden')
    assert.equal(deniedPreflight.headers.get('access-control-allow-origin'), null)
  })
})

test('AI HTTP gateway requires Auth and returns grounded persisted output', async () => {
  const provider = scriptedProvider([{ envelope: { type: 'final', output: finalOutput() }, usage: { input_tokens: 100, output_tokens: 50 } }])
  await withServer({ provider }, async ({ base, store }) => {
    const health = await fetch(`${base}/health`)
    assert.equal(health.status, 200)
    const denied = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(chat()) })
    assert.equal(denied.status, 401)
    const headers = { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers, body: JSON.stringify(chat()) })
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.status, 'completed')
    assert.equal(body.output.citations[0].chunk_id, chunkId)
    assert.equal(body.usage.input_tokens, 100)
    assert.equal(body.cost, 0.0004)
    assert.equal(store.messages.filter(message => message.role === 'assistant').length, 1)
    const replay = await fetch(`${base}/ai/chat`, { method: 'POST', headers, body: JSON.stringify(chat()) })
    assert.equal((await replay.json()).replay, true)
    assert.equal(provider.calls, 1)
  })
})

test('AI gateway persists the requested locale for provider and database output', async () => {
  const provider = scriptedProvider([{ envelope: { type: 'final', output: finalOutput({ locale: 'tr', summary: 'İzinli kaynak özeti', answer: 'Yanıt yalnızca izinli kaynaklara dayanır.' }) }, usage: { input_tokens: 10, output_tokens: 10 } }])
  await withServer({ provider }, async ({ base, store }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat({ locale: 'tr', idempotency_key: 'idempotency-key-locale-01' })) })
    assert.equal(response.status, 200)
    assert.equal(store.runs[0].locale, 'tr')
    assert.equal(provider.lastInput.locale, 'tr')
    assert.equal(store.runs[0].output.locale, 'tr')
  })
})

test('long chat messages keep full input while bounding the retrieval query', async () => {
  const message = 'م'.repeat(12000)
  const store = new MemoryStore()
  const queries = []
  store.retrieve = async ({ query }) => { queries.push(query); return [] }
  const provider = scriptedProvider([{ envelope: { type: 'final', output: finalOutput({ grounding: 'general', citations: [] }) }, usage: { input_tokens: 10, output_tokens: 10 } }])
  await withServer({ store, provider }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat({ message, idempotency_key: 'idempotency-key-long-input1' })) })
    assert.equal(response.status, 200)
    assert.equal(store.runs[0].input_message, message)
    assert.equal(queries.length, 1)
    assert.equal(queries[0].length, 1200)
  })
})

test('read-only tool loop cannot execute a proposed mutation before human approval', async () => {
  const provider = scriptedProvider([
    { envelope: { type: 'tool_calls', tool_calls: [{ tool: 'catalog.search', payload: { query: 'میلگرد', limit: 3 } }] }, usage: { input_tokens: 20, output_tokens: 10 } },
    { envelope: { type: 'final', output: finalOutput() }, usage: { input_tokens: 30, output_tokens: 40 } }
  ])
  const store = new MemoryStore()
  store.catalogSearch = async () => [{ id: 'p1', name: 'میلگرد' }]
  await withServer({ provider, store }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat()) })
    assert.equal(response.status, 200)
    assert.equal(provider.calls, 2)
    assert.equal(store.runs[0].status, 'completed')
    assert.equal(store.executions.length, 0)
  })
})

test('proposed RFQ is blocked until approval and executes only the approved structured RPC', async () => {
  const action = { tool: 'rfq.create', summary: 'ثبت استعلام ساختاریافته', payload: { vendor_id: 'bbbbbbbb-1111-4111-8111-111111111111', notes: 'درخواست خرید معتبر', lines: [{ product_id: 'abababab-1111-4111-8111-111111111111', quantity: '12.5' }] } }
  const provider = scriptedProvider([
    { envelope: { type: 'final', output: finalOutput({ actions: [action] }) }, usage: { input_tokens: 50, output_tokens: 50 } },
    { envelope: { type: 'final', output: finalOutput({ actions: [action] }) }, usage: { input_tokens: 50, output_tokens: 50 } }
  ])
  const store = new MemoryStore()
  await withServer({ provider, store }, async ({ base }) => {
    const headers = { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }
    const created = await (await fetch(`${base}/ai/chat`, { method: 'POST', headers, body: JSON.stringify(chat()) })).json()
    assert.equal(created.status, 'needs_approval', JSON.stringify(created))
    assert.equal(store.executions.length, 0)
    const approvalId = created.approvals[0].id
    const rejected = await fetch(`${base}/ai/approvals/${approvalId}/decision`, { method: 'POST', headers, body: JSON.stringify({ decision: 'reject', note: 'این درخواست هنوز تأیید نشده است.' }) })
    assert.equal(rejected.status, 200)
    const blocked = await fetch(`${base}/ai/approvals/${approvalId}/execute`, { method: 'POST', headers })
    assert.equal(blocked.status, 409)
    assert.equal(store.executions.length, 0)

    const second = await (await fetch(`${base}/ai/chat`, { method: 'POST', headers, body: JSON.stringify(chat({ idempotency_key: 'idempotency-key-0000002' })) })).json()
    const approved = await fetch(`${base}/ai/approvals/${second.approvals[0].id}/decision`, { method: 'POST', headers, body: JSON.stringify({ decision: 'approve', note: 'اقلام و فروشنده را انسانی بررسی کردم.' }) })
    assert.equal(approved.status, 200)
    const executed = await fetch(`${base}/ai/approvals/${second.approvals[0].id}/execute`, { method: 'POST', headers })
    assert.equal(executed.status, 200)
    assert.equal(store.executions.length, 1)
    assert.equal(store.executions[0].name, 'ls_submit_structured_quote')
    assert.deepEqual(store.executions[0].payload.p_lines, action.payload.lines)
  })
})

test('invented citation fails closed and records a failed run without assistant output', async () => {
  const provider = scriptedProvider([{ envelope: { type: 'final', output: finalOutput({ citations: [{ chunk_id: 'ffffffff-1111-4111-8111-111111111111' }] }) }, usage: { input_tokens: 10, output_tokens: 10 } }])
  const store = new MemoryStore()
  await withServer({ provider, store }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat()) })
    assert.equal(response.status, 400)
    const body = await response.json()
    assert.equal(body.code, 'invalid_contract')
    assert.match(body.message, /citation is not present in retrieved context/)
    assert.equal(store.runs[0].status, 'failed')
    assert.equal(store.messages.filter(message => message.role === 'assistant').length, 0)
  })
})

test('contract-repairing provider gets one corrected attempt before the run fails', async () => {
  const broken = finalOutput()
  delete broken.handoff
  const provider = { ...scriptedProvider([
    { envelope: { type: 'final', output: broken }, usage: { input_tokens: 10, output_tokens: 10 } },
    { envelope: { type: 'final', output: finalOutput({ grounding: 'general', citations: [] }) }, usage: { input_tokens: 10, output_tokens: 10 } }
  ]), repairsContract: true }
  const store = new MemoryStore()
  await withServer({ provider, store }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat()) })
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.status, 'completed')
    assert.equal(provider.calls, 2)
    assert.match(provider.lastInput.repair.error, /handoff/)
    assert.equal(store.runs[0].status, 'completed')
  })
})

test('a second contract violation after repair still fails the run closed', async () => {
  const broken = finalOutput()
  delete broken.handoff
  const provider = { ...scriptedProvider([
    { envelope: { type: 'final', output: broken }, usage: { input_tokens: 10, output_tokens: 10 } },
    { envelope: { type: 'final', output: broken }, usage: { input_tokens: 10, output_tokens: 10 } }
  ]), repairsContract: true }
  const store = new MemoryStore()
  await withServer({ provider, store }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat()) })
    assert.equal(response.status, 400)
    assert.equal((await response.json()).code, 'invalid_contract')
    assert.equal(provider.calls, 2)
    assert.equal(store.runs[0].status, 'failed')
    assert.equal(store.messages.filter(message => message.role === 'assistant').length, 0)
  })
})

test('AI gateway rejects financial tools and malformed oversized requests', async () => {
  const provider = scriptedProvider([{ envelope: { type: 'tool_calls', tool_calls: [{ tool: 'payment.confirm', payload: {} }] }, usage: {} }])
  const store = new MemoryStore()
  await withServer({ provider, store }, async ({ base }) => {
    const headers = { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers, body: JSON.stringify(chat()) })
    assert.equal(response.status, 400)
    assert.equal(store.runs[0].status, 'failed')
    const oversized = await fetch(`${base}/ai/chat`, { method: 'POST', headers, body: JSON.stringify({ value: 'x'.repeat(70000) }) })
    assert.equal(oversized.status, 413)
  })
})

function recordingProvider(responses) {
  const inputs = []
  return {
    supportsEmbeddings: false,
    inputs,
    get calls() { return inputs.length },
    async generate(input) {
      inputs.push(input)
      const response = responses[inputs.length - 1]
      if (!response) throw Object.assign(new Error('provider unavailable'), { code: 'provider_unavailable' })
      return response
    }
  }
}

const refusal = { envelope: { type: 'final', output: finalOutput({ grounding: 'insufficient_context', summary: 'شواهد کافی نیست', answer: 'اطلاعات قیمت و موجودی در دسترس نیست.', confidence: 0.3, citations: [] }) }, usage: { input_tokens: 10, output_tokens: 10 } }
const priceQuery = { envelope: { type: 'tool_calls', tool_calls: [{ tool: 'catalog.search', payload: { query: 'میلگرد آجدار A3 سایز ۱۶' } }] }, usage: { input_tokens: 10, output_tokens: 5 } }

test('a refusal raised before any read tool costs one forced tool round and can return real records', async () => {
  const records = [{ id: 'a9729932-a858-4710-96fc-6d27983cf9ec', name: 'میلگرد آجدار A3 سایز ۱۶', price: 418000, stock: 45000 }]
  const store = new MemoryStore()
  store.catalogSearch = async () => records
  const provider = recordingProvider([
    refusal,
    priceQuery,
    { envelope: { type: 'final', output: finalOutput({ summary: 'قیمت ثبت‌شده', answer: 'میلگرد آجدار A3 سایز ۱۶ با قیمت ۴۱۸٬۰۰۰ تومان و موجودی ۴۵٬۰۰۰ کیلوگرم.', confidence: 0.9, citations: [] }) }, usage: { input_tokens: 20, output_tokens: 30 } }
  ])
  await withServer({ provider, store }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat({ message: 'قیمت میلگرد آجدار A3 سایز ۱۶ چند است و موجودی چقدر است؟', idempotency_key: 'idempotency-key-0000021' })) })
    const body = await response.json()
    assert.equal(response.status, 200, JSON.stringify(body))
    assert.equal(provider.calls, 3)
    assert.equal(provider.inputs[0].toolPrompt, null)
    assert.equal(provider.inputs[1].toolPrompt.answer, 'اطلاعات قیمت و موجودی در دسترس نیست.')
    assert.equal(provider.inputs[2].toolResults.length, 1)
    assert.equal(provider.inputs[2].toolResults[0].result, records)
    assert.equal(body.status, 'completed')
    assert.equal(store.runs[0].output.grounding, 'supported')
    assert.match(store.runs[0].output.answer, /۴۱۸٬۰۰۰/)
    assert.equal(store.runs[0].tool_calls.length, 1)
  })
})

test('one refusal after the forced round is accepted instead of looping again', async () => {
  const store = new MemoryStore()
  const provider = recordingProvider([refusal, refusal])
  await withServer({ provider, store }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat({ idempotency_key: 'idempotency-key-0000022' })) })
    assert.equal(response.status, 200)
    assert.equal(provider.calls, 2)
    assert.equal(store.runs[0].status, 'completed')
    assert.equal(store.runs[0].output.grounding, 'insufficient_context')
  })
})

test('a direct answer such as a greeting never triggers the forced tool round', async () => {
  const store = new MemoryStore()
  const provider = recordingProvider([{ envelope: { type: 'final', output: finalOutput({ grounding: 'general', summary: 'درود', answer: 'سلام! چطور می‌توانم کمک کنم؟', confidence: 0.8, citations: [] }) }, usage: { input_tokens: 10, output_tokens: 10 } }])
  await withServer({ provider, store }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat({ message: 'سلام', idempotency_key: 'idempotency-key-0000023' })) })
    assert.equal(response.status, 200)
    assert.equal(provider.calls, 1)
    assert.equal(store.runs[0].status, 'completed')
  })
})

test('a refusal that follows a failed read tool stays as written', async () => {
  const store = new MemoryStore()
  store.catalogSearch = async () => { throw Object.assign(new Error('unavailable'), { code: 'tool_unavailable' }) }
  const provider = recordingProvider([priceQuery, refusal])
  await withServer({ provider, store }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat({ idempotency_key: 'idempotency-key-0000024' })) })
    assert.equal(response.status, 200)
    assert.equal(provider.calls, 2)
    assert.equal(provider.inputs[1].toolResults[0].ok, false)
    assert.equal(store.runs[0].output.grounding, 'insufficient_context')
  })
})

test('a forced round that runs out of iterations still ships the earlier answer', async () => {
  const store = new MemoryStore()
  store.catalogSearch = async () => []
  const provider = recordingProvider([refusal, priceQuery, priceQuery])
  await withServer({ provider, store }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat({ idempotency_key: 'idempotency-key-0000025' })) })
    assert.equal(response.status, 200)
    assert.equal(provider.calls, 3)
    assert.equal(store.runs[0].status, 'completed')
    assert.equal(store.runs[0].error_code, null)
    assert.equal(store.runs[0].output.grounding, 'insufficient_context')
    assert.equal(store.messages.some(message => message.role === 'assistant'), true)
  })
})

test('a refusal stored in an earlier turn is kept out of the history that follows it', async () => {
  const store = new MemoryStore()
  store.conversation = async () => ({
    messages: [
      { role: 'user', content: 'قیمت میلگرد چند است؟' },
      { role: 'assistant', content: 'اطلاعات در دسترس نیست.', output: { grounding: 'insufficient_context' } },
      { role: 'user', content: 'حالا چه کاری می‌توانی بکنی؟' },
      { role: 'assistant', content: 'سلام! بپرسید.', output: { grounding: 'general' } }
    ], runs: [], approvals: []
  })
  const provider = recordingProvider([{ envelope: { type: 'final', output: finalOutput({ grounding: 'general', summary: 'درود', answer: 'بله، بپرسید.', confidence: 0.7, citations: [] }) }, usage: { input_tokens: 10, output_tokens: 10 } }])
  await withServer({ provider, store }, async ({ base }) => {
    const response = await fetch(`${base}/ai/chat`, { method: 'POST', headers: { authorization: 'Bearer local-user-token', 'content-type': 'application/json' }, body: JSON.stringify(chat({ idempotency_key: 'idempotency-key-0000026' })) })
    assert.equal(response.status, 200, JSON.stringify(await response.json().catch(() => null)))
    assert.deepEqual(provider.inputs[0].history.map(item => item.content), ['قیمت میلگرد چند است؟', 'حالا چه کاری می‌توانی بکنی؟', 'سلام! بپرسید.'])
  })
})
