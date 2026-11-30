export class SupabaseWebhookStore {
  constructor({ supabaseUrl, serviceRoleKey, fetchImpl = fetch }) {
    if (!supabaseUrl || !serviceRoleKey) throw new Error('Supabase URL and integration service-role key are required')
    this.url = String(supabaseUrl).replace(/\/+$/, '')
    this.serviceRoleKey = serviceRoleKey
    this.fetchImpl = fetchImpl
  }

  async rpc(name, payload) {
    const response = await this.fetchImpl(`${this.url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: this.serviceRoleKey,
        authorization: `Bearer ${this.serviceRoleKey}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000)
    })
    if (!response.ok) throw new Error(`Supabase RPC ${name} failed with status ${response.status}`)
    return response.json()
  }

  enqueue(event) {
    return this.rpc('ls_webhook_enqueue_045', {
      p_provider: event.provider,
      p_event_id: event.eventId,
      p_event_type: event.eventType,
      p_payload_hash: event.payloadHash,
      p_payload: event.payload,
      p_occurred_at: event.occurredAt
    })
  }

  claim({ worker, limit = 10, leaseSeconds = 120 } = {}) {
    return this.rpc('ls_webhook_claim_045', {
      p_worker: worker,
      p_limit: Math.min(Math.max(Math.trunc(limit) || 10, 1), 50),
      p_lease_seconds: Math.min(Math.max(Math.trunc(leaseSeconds) || 120, 30), 900)
    })
  }

  process(inboxId, worker) {
    return this.rpc('ls_webhook_process_045', { p_inbox: inboxId, p_worker: worker })
  }

  async processBatch({ worker, limit = 10 } = {}) {
    if (!worker) throw new Error('A worker identity is required')
    const rows = await this.claim({ worker, limit })
    const results = []
    for (const row of rows) {
      try {
        results.push({ id: row.id, ...(await this.process(row.id, worker)) })
      } catch (error) {
        results.push({ id: row.id, status: 'retry_scheduled', error: error?.name || 'Error' })
      }
    }
    return { claimed: rows.length, processed: results.filter(row => row.status === 'processed').length, failed: results.filter(row => row.status !== 'processed').length, results }
  }
}
