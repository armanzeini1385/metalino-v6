import { chunkDocument } from './contracts.mjs'

export class AiStoreError extends Error {
  constructor(message, status = 502, code = 'ai_store_error') {
    super(message)
    this.name = 'AiStoreError'
    this.status = status
    this.code = code
  }
}

export class AiSupabaseStore {
  constructor({ supabaseUrl, serviceRoleKey, fetchImpl = fetch }) {
    if (!supabaseUrl || !serviceRoleKey) throw new Error('Supabase URL and server-only service-role key are required')
    this.url = String(supabaseUrl).replace(/\/+$/, '')
    this.serviceRoleKey = serviceRoleKey
    this.fetchImpl = fetchImpl
  }

  async request(path, { method = 'POST', payload, token = this.serviceRoleKey, headers = {} } = {}) {
    let response
    try {
      response = await this.fetchImpl(`${this.url}${path}`, {
        method,
        headers: { apikey: this.serviceRoleKey, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...headers },
        body: method === 'GET' ? undefined : JSON.stringify(payload || {}),
        signal: AbortSignal.timeout(20000)
      })
    } catch {
      throw new AiStoreError('Supabase is unavailable', 503, 'database_unavailable')
    }
    const text = await response.text()
    let data = null
    try { data = text ? JSON.parse(text) : null } catch { data = null }
    if (!response.ok) {
      const code = typeof data?.code === 'string' ? data.code : `http_${response.status}`
      throw new AiStoreError(`Supabase request failed: ${code}`, response.status, code)
    }
    return data
  }

  rpc(name, payload) {
    return this.request(`/rest/v1/rpc/${name}`, { payload })
  }

  rpcAsUser(name, payload, token) {
    if (!token) throw new AiStoreError('User token is required', 401, 'unauthorized')
    return this.request(`/rest/v1/rpc/${name}`, { payload, token })
  }

  async getUser(token) {
    if (!token) throw new AiStoreError('Bearer token is required', 401, 'unauthorized')
    const user = await this.request('/auth/v1/user', { method: 'GET', token })
    if (!user?.id) throw new AiStoreError('Invalid or expired token', 401, 'unauthorized')
    return user
  }

  catalog(userId) { return this.rpc('ls_ai_catalog_047', { p_user: userId }) }
  createConversation({ userId, agent, title }) { return this.rpc('ls_ai_conversation_create_047', { p_user: userId, p_agent: agent, p_title: title || null }) }
  listConversations({ userId, limit = 20, offset = 0 }) { return this.rpc('ls_ai_conversations_047', { p_user: userId, p_limit: limit, p_offset: offset }) }
  conversation({ userId, conversationId }) { return this.rpc('ls_ai_conversation_detail_047', { p_user: userId, p_conversation: conversationId }) }
  createRun({ userId, conversationId, agent, message, idempotencyKey, locale = 'fa' }) {
    return this.rpc('ls_ai_run_create_047', { p_user: userId, p_conversation: conversationId, p_agent: agent, p_message: message, p_idempotency_key: idempotencyKey, p_locale: locale })
  }
  claimRun({ runId, worker, leaseSeconds = 120 }) { return this.rpc('ls_ai_run_claim_047', { p_run: runId, p_worker: worker, p_lease_seconds: leaseSeconds }) }
  completeRun({ runId, worker, status, output, citations, toolCalls, usage, cost, latencyMs, errorCode }) {
    return this.rpc('ls_ai_run_complete_047', {
      p_run: runId, p_worker: worker, p_status: status, p_output: output, p_citations: citations || [], p_tool_calls: toolCalls || [],
      p_input_tokens: usage?.input_tokens || 0, p_output_tokens: usage?.output_tokens || 0,
      p_cost: cost || 0, p_latency_ms: latencyMs, p_error: errorCode || null
    })
  }
  retrieve({ userId, query, limit = 6, embedding = null }) { return this.rpc('ls_ai_retrieve_047', { p_user: userId, p_query: query, p_limit: limit, p_embedding: embedding }) }
  createApproval({ runId, actionIndex, tool, payload, summary, expiresAt }) { return this.rpc('ls_ai_approval_create_047', { p_run: runId, p_action_index: actionIndex, p_tool: tool, p_payload: payload, p_summary: summary, p_expires_at: expiresAt }) }
  decideApproval({ userId, approvalId, decision, note }) { return this.rpc('ls_ai_approval_decide_047', { p_user: userId, p_approval: approvalId, p_decision: decision, p_note: note }) }
  claimApproval({ userId, approvalId, worker }) { return this.rpc('ls_ai_approval_claim_047', { p_user: userId, p_approval: approvalId, p_worker: worker }) }
  completeApproval({ approvalId, worker, status, result }) { return this.rpc('ls_ai_approval_complete_047', { p_approval: approvalId, p_worker: worker, p_status: status, p_result: result }) }
  metrics({ userId, days = 30 }) { return this.rpc('ls_ai_metrics_047', { p_user: userId, p_days: days }) }
  catalogSearch({ userId, query, limit = 10 }) { return this.rpc('ls_ai_catalog_search_047', { p_user: userId, p_query: query, p_limit: limit }) }
  orderSummary({ userId, orderId }) { return this.rpc('ls_ai_order_summary_047', { p_user: userId, p_order: orderId }) }
  vendorSummary({ userId }) { return this.rpc('ls_ai_vendor_summary_047', { p_user: userId }) }

  async ingestDocument({ userId, sourceType, sourceId, title, content, locale = 'fa', visibility = 'private', embed = null }) {
    const chunks = []
    for (const text of chunkDocument(content)) chunks.push({ text, embedding: embed ? await embed(text) : null })
    return this.rpc('ls_ai_ingest_document_047', {
      p_user: userId, p_source_type: sourceType, p_source_id: sourceId, p_title: title,
      p_content: content, p_chunks: chunks, p_locale: locale, p_visibility: visibility
    })
  }
  listDocuments({ userId, limit = 20, offset = 0 }) { return this.rpc('ls_ai_documents_047', { p_user: userId, p_limit: limit, p_offset: offset }) }
}
