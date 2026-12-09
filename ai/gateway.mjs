import { AGENTS, AGENT_CODES, READ_TOOLS, validateMessage, validateLocale, validateProviderEnvelope } from './contracts.mjs'
import { createProvider } from './providers.mjs'
import { executeApprovalTool, executeReadTool, normalizeApprovalTool } from './tools.mjs'
import { AiStoreError } from './store.mjs'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const IDEMPOTENCY = /^[A-Za-z0-9_-]{16,100}$/
const MAX_BODY = 65536

function invalid(message, status = 400) {
  const error = new Error(message)
  error.code = 'invalid_request'
  error.status = status
  throw error
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
  return JSON.stringify(value)
}

function costFor(model, usage) {
  const input = Number(model?.input_cost_per_million) || 0
  const output = Number(model?.output_cost_per_million) || 0
  return Number((((Number(usage.input_tokens) || 0) * input + (Number(usage.output_tokens) || 0) * output) / 1000000).toFixed(8))
}

function compact(value) {
  const json = JSON.stringify(value ?? null)
  return json.length <= 24000 ? value : { truncated: true, preview: json.slice(0, 12000) }
}

export class AiGateway {
  constructor({ store, provider = null, env = process.env, now = () => new Date() }) {
    this.store = store
    this.provider = provider
    this.env = env
    this.now = now
  }

  getProvider() {
    if (!this.provider) this.provider = createProvider(this.env)
    return this.provider
  }

  async processRun({ run, userId, token }) {
    if (!run || !['queued', 'running'].includes(run.status)) return run
    const worker = this.env.AI_WORKER_ID || 'ai-gateway'
    const claimed = await this.store.claimRun({ runId: run.id, worker })
    if (!claimed) return run
    const current = claimed.run || claimed
    const started = performance.now()
    const usage = { input_tokens: 0, output_tokens: 0 }
    const toolCalls = []
    const toolResults = []
    try {
      const provider = this.getProvider()
      const model = current.model || {}
      let retrieval = []
      const retrievalQuery = current.input_message.slice(0, 1200)
      if (provider.supportsEmbeddings) {
        try { retrieval = await this.store.retrieve({ userId, query: retrievalQuery, limit: 6, embedding: await provider.embed(retrievalQuery) }) }
        catch { retrieval = await this.store.retrieve({ userId, query: retrievalQuery, limit: 6 }) }
      } else {
        retrieval = await this.store.retrieve({ userId, query: retrievalQuery, limit: 6 })
      }
      const detail = await this.store.conversation({ userId, conversationId: current.conversation_id })
      // A stored refusal carries no facts, only a tone the model copies, so it must not reach the prompt.
      const history = (detail?.messages || [])
        .filter(message => message.role !== 'system')
        .filter(message => !(message.role === 'assistant' && message.output?.grounding === 'insufficient_context'))
        .slice(-8)
      let final = null
      let repair = null
      let toolPrompt = null
      let refusal = null
      const readable = (AGENTS[current.agent_code]?.tools || []).filter(tool => READ_TOOLS.includes(tool))
      for (let iteration = 0; iteration < 3; iteration++) {
        const response = await provider.generate({
          agent: current.agent_code, locale: current.locale, model: model.name,
          maxOutputTokens: current.max_output_tokens, retrieval, toolResults, history, repair, toolPrompt
        })
        usage.input_tokens += Number(response.usage?.input_tokens) || 0
        usage.output_tokens += Number(response.usage?.output_tokens) || 0
        if (usage.input_tokens + usage.output_tokens > 250000) {
          const error = new Error('Run token ceiling exceeded')
          error.code = 'token_limit_exceeded'
          throw error
        }
        let envelope
        try {
          envelope = validateProviderEnvelope(response.envelope, {
            agent: current.agent_code, locale: current.locale, retrieval, toolResults
          })
        } catch (error) {
          if (error?.code === 'invalid_contract' && provider.repairsContract && !repair) {
            repair = { error: error.message, previous: response.envelope }
            console.error(JSON.stringify({ level: 'warn', event: 'ai_contract_repair', run_id: current.id, detail: String(error.message || '').slice(0, 300) }))
            continue
          }
          throw error
        }
        if (envelope.type === 'tool_calls') {
          for (const call of envelope.toolCalls) {
            const result = await executeReadTool({ store: this.store, token, userId, tool: call.tool, payload: call.payload })
            toolResults.push({ id: call.id, tool: call.tool, ...result })
            toolCalls.push({ id: call.id, tool: call.tool, input: call.payload, ...result })
          }
          continue
        }
        // A "nothing is available" answer that never consulted the live records is the weakest reply the
        // gateway can ship while a read tool for the same question is still on the table, so spend one
        // extra round asking for that tool. The earlier refusal is kept as the fallback: if the forced
        // round runs out of iterations, the run still completes with what the model already said.
        if (!toolPrompt && !repair && !toolResults.length && readable.length && iteration < 2 && envelope.output.grounding === 'insufficient_context') {
          refusal = envelope.output
          toolPrompt = { answer: envelope.output.answer }
          console.error(JSON.stringify({ level: 'warn', event: 'ai_tool_prompt', run_id: current.id, detail: String(envelope.output.summary || '').slice(0, 200) }))
          continue
        }
        final = envelope.output
        break
      }
      if (!final) {
        if (refusal) final = refusal
        else {
          const error = new Error('Tool iteration limit exceeded')
          error.code = 'tool_iteration_limit'
          throw error
        }
      }
      const approvals = []
      for (const [index, action] of final.actions.entries()) {
        const payload = normalizeApprovalTool(action.tool, action.payload)
        const expiresAt = new Date(this.now().getTime() + Number(current.approval_ttl_minutes || 30) * 60000).toISOString()
        const created = await this.store.createApproval({ runId: current.id, actionIndex: index, tool: action.tool, payload, summary: action.summary, expiresAt })
        approvals.push(created.approval || created)
      }
      const result = await this.store.completeRun({
        runId: current.id, worker, status: approvals.length ? 'needs_approval' : 'completed', output: final,
        citations: final.citations, toolCalls, usage, cost: costFor(model, usage),
        latencyMs: Math.round(performance.now() - started)
      })
      return { ...(result?.run || result), approvals }
    } catch (error) {
      const code = ['invalid_contract', 'invalid_tool_payload', 'provider_unavailable', 'invalid_provider_response', 'token_limit_exceeded', 'tool_iteration_limit'].includes(error?.code) ? error.code : 'run_failed'
      console.error(JSON.stringify({ level: 'error', event: 'ai_run_failed', run_id: current.id, code, detail: String(error?.message || '').slice(0, 300) }))
      await this.store.completeRun({
        runId: current.id, worker, status: 'failed', output: null, citations: [], toolCalls,
        usage, cost: costFor(current.model, usage), latencyMs: Math.round(performance.now() - started), errorCode: code
      })
      const failure = new Error(error?.message ? `${code}: ${String(error.message).slice(0, 160)}` : code)
      failure.code = code
      throw failure
    }
  }

  async chat({ userId, token, body }) {
    const message = validateMessage(body.message)
    const locale = validateLocale(body.locale || 'fa')
    if (!AGENT_CODES.includes(body.agent)) invalid('agent is invalid')
    if (body.conversation_id && !UUID.test(body.conversation_id)) invalid('conversation_id must be a UUID')
    if (!IDEMPOTENCY.test(body.idempotency_key || '')) invalid('idempotency_key is invalid')
    let conversationId = body.conversation_id || null
    if (!conversationId) {
      const conversation = await this.store.createConversation({ userId, agent: body.agent, title: body.title?.slice(0, 120) || message.slice(0, 80) })
      conversationId = conversation.id
    }
    const created = await this.store.createRun({ userId, conversationId, agent: body.agent, message, idempotencyKey: body.idempotency_key, locale })
    if (created.replay) return { ...created.run, replay: true, approvals: [] }
    const result = await this.processRun({ run: created.run, userId, token })
    return { ...result, replay: false }
  }

  async decide({ userId, approvalId, decision, note }) {
    if (!UUID.test(approvalId)) invalid('approval id is invalid')
    if (!['approve', 'reject'].includes(decision)) invalid('decision is invalid')
    if (typeof note !== 'string' || note.trim().length < 5 || note.trim().length > 1000) invalid('decision note must contain 5 to 1000 characters')
    return this.store.decideApproval({ userId, approvalId, decision, note: note.trim() })
  }

  async executeApproval({ userId, token, approvalId }) {
    if (!UUID.test(approvalId)) invalid('approval id is invalid')
    const worker = this.env.AI_WORKER_ID || 'ai-gateway'
    const claimed = await this.store.claimApproval({ userId, approvalId, worker })
    if (!claimed) throw new AiStoreError('Approval is not executable', 409, 'approval_not_executable')
    const approval = claimed.approval || claimed
    const action = approval.action
    try {
      if (!action || action.tool !== approval.tool || canonical(action.payload) !== canonical(approval.payload)) throw new AiStoreError('Approval payload mismatch', 409, 'approval_payload_mismatch')
      const result = await executeApprovalTool({ store: this.store, token, tool: approval.tool, payload: approval.payload })
      const completed = await this.store.completeApproval({ approvalId, worker, status: 'executed', result: compact(result) })
      return completed.approval || completed
    } catch (error) {
      await this.store.completeApproval({ approvalId, worker, status: 'failed', result: { error_code: error?.code || 'tool_execution_failed' } })
      throw error
    }
  }
}

function tokenFrom(request) {
  const header = request.headers.authorization || ''
  const match = header.match(/^Bearer\s+(\S+)$/i)
  if (!match) throw new AiStoreError('Bearer token is required', 401, 'unauthorized')
  return match[1]
}

async function readJson(request) {
  if (!String(request.headers['content-type'] || '').toLowerCase().includes('application/json')) invalid('content-type must be application/json', 415)
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY) invalid('request body exceeds 64 KiB', 413)
    chunks.push(chunk)
  }
  if (!size) return {}
  const joined = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.length }
  try { return JSON.parse(new TextDecoder().decode(joined)) } catch { invalid('request body must be valid JSON') }
}

function send(response, status, body, requestId) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-request-id': requestId })
  response.end(JSON.stringify(body))
}

function safeError(error) {
  if (['invalid_request', 'invalid_contract', 'invalid_tool_payload'].includes(error?.code)) return { status: error.status || 400, code: error.code, message: error.message }
  if (error instanceof AiStoreError) return { status: error.status >= 400 && error.status < 600 ? error.status : 502, code: error.code, message: error.code }
  if (['provider_not_configured', 'provider_unavailable', 'invalid_provider_response', 'run_failed'].includes(error?.code)) return { status: 503, code: error.code, message: error.code }
  return { status: 500, code: 'internal_error', message: 'internal_error' }
}

export function createAiServer({ env = process.env, store, provider = null, gateway = null, now } = {}) {
  const ai = gateway || new AiGateway({ store, provider, env, now })
  const limits = new Map()
  const allowedOrigins = new Set(String(env.AI_ALLOWED_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean))

  async function handler(request, response) {
    const origin = String(request.headers.origin || '')
    const originAllowed = Boolean(origin && allowedOrigins.has(origin))
    response.setHeader('vary', 'Origin')
    if (originAllowed) response.setHeader('access-control-allow-origin', origin)
    if (request.method === 'OPTIONS') {
      if (!originAllowed) { send(response, 403, { status: 'error', code: 'origin_forbidden', message: 'origin_forbidden' }, request.headers['x-request-id'] || globalThis.crypto.randomUUID()); return }
      response.writeHead(204, { 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-max-age': '600', 'cache-control': 'no-store' })
      response.end()
      return
    }
    const requestId = request.headers['x-request-id'] || globalThis.crypto.randomUUID()
    const started = performance.now()
    const pathname = new URL(request.url, `http://${request.headers.host || 'localhost'}`).pathname
    try {
      if (pathname === '/health' && request.method === 'GET') {
        const name = String(env.AI_PROVIDER || '').trim().toLowerCase()
        const providerConfigured = Boolean(provider) || name === 'local' || (name === 'openai-compatible' && Boolean(env.AI_BASE_URL && env.AI_API_KEY))
        send(response, 200, { status: 'ok', service: 'ai-gateway', provider: provider?.name || (providerConfigured ? name : null), provider_configured: providerConfigured }, requestId)
        return
      }
      const token = tokenFrom(request)
      const user = await store.getUser(token)
      const key = `${user.id}:${pathname.startsWith('/ai/chat') ? 'chat' : 'read'}`
      const window = limits.get(key) || []
      const recent = window.filter(time => time > Date.now() - 60000)
      const cap = pathname === '/ai/chat' ? 5 : 30
      if (recent.length >= cap) throw new AiStoreError('Rate limit exceeded', 429, 'rate_limited')
      recent.push(Date.now())
      limits.set(key, recent)
      if (limits.size > 5000) for (const [entry, times] of limits) if (!times.some(time => time > Date.now() - 60000)) limits.delete(entry)

      let status = 200
      let body
      if (pathname === '/ai/catalog' && request.method === 'GET') body = await store.catalog(user.id)
      else if (pathname === '/ai/conversations' && request.method === 'GET') {
        const url = new URL(request.url, 'http://localhost')
        const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 20, 1), 50)
        const offset = Math.min(Math.max(Number(url.searchParams.get('offset')) || 0, 0), 10000)
        body = await store.listConversations({ userId: user.id, limit, offset })
      } else if (pathname.startsWith('/ai/conversations/') && request.method === 'GET') {
        const id = pathname.split('/').at(-1)
        if (!UUID.test(id)) invalid('conversation id is invalid')
        body = await store.conversation({ userId: user.id, conversationId: id })
      } else if (pathname === '/ai/chat' && request.method === 'POST') {
        body = await ai.chat({ userId: user.id, token, body: await readJson(request) })
      } else if (pathname.startsWith('/ai/runs/') && request.method === 'GET') {
        const id = pathname.split('/').at(-1)
        if (!UUID.test(id)) invalid('run id is invalid')
        body = await store.rpc('ls_ai_run_get_047', { p_user: user.id, p_run: id })
      } else if (pathname.startsWith('/ai/approvals/') && pathname.endsWith('/decision') && request.method === 'POST') {
        const id = pathname.split('/').at(-2)
        const input = await readJson(request)
        body = await ai.decide({ userId: user.id, approvalId: id, decision: input.decision, note: input.note })
      } else if (pathname.startsWith('/ai/approvals/') && pathname.endsWith('/execute') && request.method === 'POST') {
        const id = pathname.split('/').at(-2)
        body = await ai.executeApproval({ userId: user.id, token, approvalId: id })
      } else if (pathname === '/ai/metrics' && request.method === 'GET') {
        const url = new URL(request.url, 'http://localhost')
        const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 30, 1), 365)
        body = await store.metrics({ userId: user.id, days })
      } else if (pathname === '/ai/documents' && request.method === 'GET') {
        const url = new URL(request.url, 'http://localhost')
        body = await store.listDocuments({ userId: user.id, limit: Math.min(Number(url.searchParams.get('limit')) || 20, 50), offset: Math.max(Number(url.searchParams.get('offset')) || 0, 0) })
      } else if (pathname === '/ai/documents' && request.method === 'POST') {
        const input = await readJson(request)
        if (!['manual', 'product', 'page', 'policy'].includes(input.source_type)) invalid('source_type is invalid')
        if (typeof input.source_id !== 'string' || input.source_id.trim().length < 1 || input.source_id.trim().length > 100) invalid('source_id is invalid')
        if (typeof input.title !== 'string' || input.title.trim().length < 3 || input.title.trim().length > 200) invalid('document title is invalid')
        if (typeof input.content !== 'string' || input.content.trim().length < 100 || input.content.trim().length > 40000) invalid('document content is invalid')
        const locale = validateLocale(input.locale || 'fa')
        if (!['private', 'authenticated'].includes(input.visibility || 'private')) invalid('document visibility is invalid')
        const providerInstance = ai.getProvider()
        body = await store.ingestDocument({
          userId: user.id, sourceType: input.source_type, sourceId: input.source_id.trim(), title: input.title.trim(),
          content: input.content.trim(), locale, visibility: input.visibility || 'private',
          embed: providerInstance.supportsEmbeddings ? input => providerInstance.embed(input) : null
        })
        status = 201
      } else throw new AiStoreError('Not found', 404, 'not_found')
      send(response, status, body, requestId)
    } catch (error) {
      const failure = safeError(error)
      send(response, failure.status, { status: 'error', code: failure.code, message: failure.message, request_id: requestId }, requestId)
      console.error(JSON.stringify({ level: 'error', event: 'ai_request_failed', request_id: requestId, code: failure.code, duration_ms: Math.round(performance.now() - started) }))
    }
  }

  return { handler, gateway: ai }
}
