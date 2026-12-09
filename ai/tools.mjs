import { APPROVAL_TOOLS, READ_TOOLS } from './contracts.mjs'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const WORKSPACES = new Set(['business', 'accounting', 'credit', 'procurement', 'catalog', 'logistics', 'support', 'content_seo'])
const PRIORITIES = new Set(['low', 'normal', 'high', 'urgent'])
const RELATED = new Set(['none', 'order', 'payment', 'rfq', 'product', 'shipment', 'content'])

function invalid(message) {
  const error = new Error(message)
  error.code = 'invalid_tool_payload'
  throw error
}

function exact(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(`${label} must be an object`)
  for (const key of Object.keys(value)) if (!keys.includes(key)) invalid(`${label} contains an unsupported field`)
}

function text(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) invalid(`${label} is invalid`)
  return value.trim()
}

function uuid(value, label) {
  if (typeof value !== 'string' || !UUID.test(value)) invalid(`${label} must be a UUID`)
  return value
}

function bounded(value, label, min, max, fallback) {
  const number = value == null ? fallback : Number(value)
  if (!Number.isInteger(number) || number < min || number > max) invalid(`${label} is outside the allowed range`)
  return number
}

function compactResult(value) {
  const json = JSON.stringify(value ?? null)
  if (json.length <= 24000) return value ?? null
  return { truncated: true, preview: json.slice(0, 12000) }
}

export function normalizeReadTool(tool, payload) {
  if (!READ_TOOLS.includes(tool)) invalid('read tool is not registered')
  exact(payload, tool === 'catalog.search' ? ['query', 'limit'] : tool === 'price.history' ? ['product_id', 'limit'] : tool === 'workspace.dashboard' ? ['workspace', 'limit', 'offset'] : tool === 'order.summary' ? ['order_id'] : [], 'tool payload')
  if (tool === 'catalog.search') return { query: text(payload.query, 'query', 2, 120), limit: bounded(payload.limit, 'limit', 1, 20, 10) }
  if (tool === 'price.history') return { product_id: uuid(payload.product_id, 'product_id'), limit: bounded(payload.limit, 'limit', 1, 60, 30) }
  if (tool === 'workspace.dashboard') {
    if (!WORKSPACES.has(payload.workspace)) invalid('workspace is invalid')
    return { workspace: payload.workspace, limit: bounded(payload.limit, 'limit', 1, 20, 10), offset: bounded(payload.offset, 'offset', 0, 10000, 0) }
  }
  if (tool === 'order.summary') return { order_id: uuid(payload.order_id, 'order_id') }
  return {}
}

export function normalizeApprovalTool(tool, payload) {
  if (!APPROVAL_TOOLS.includes(tool)) invalid('approval tool is not registered')
  if (tool === 'rfq.create') {
    exact(payload, ['vendor_id', 'notes', 'lines'], 'rfq payload')
    const vendorId = uuid(payload.vendor_id, 'vendor_id')
    const notes = text(payload.notes, 'notes', 5, 20000)
    if (!Array.isArray(payload.lines) || payload.lines.length < 1 || payload.lines.length > 100) invalid('rfq lines are invalid')
    const seen = new Set()
    const lines = payload.lines.map(line => {
      exact(line, ['product_id', 'quantity', 'notes'], 'rfq line')
      const productId = uuid(line.product_id, 'product_id')
      if (seen.has(productId)) invalid('rfq products must be unique')
      seen.add(productId)
      if (typeof line.quantity !== 'string') invalid('quantity must be a decimal string')
      const quantity = text(line.quantity, 'quantity', 1, 15)
      if (!/^[0-9]{1,11}([.][0-9]{1,3})?$/.test(quantity) || Number(quantity) <= 0) invalid('quantity is invalid')
      const normalized = { product_id: productId, quantity }
      if (line.notes != null) normalized.notes = text(line.notes, 'line notes', 1, 1000)
      return normalized
    })
    return { vendor_id: vendorId, notes, lines }
  }
  if (tool === 'task.create') {
    exact(payload, ['workspace', 'title', 'description', 'priority', 'due_at', 'related_type', 'related_id'], 'task payload')
    if (!WORKSPACES.has(payload.workspace)) invalid('workspace is invalid')
    const priority = payload.priority || 'normal'
    const relatedType = payload.related_type || 'none'
    if (!PRIORITIES.has(priority) || !RELATED.has(relatedType)) invalid('task priority or relation is invalid')
    let dueAt = null
    if (payload.due_at != null) {
      dueAt = new Date(payload.due_at)
      if (Number.isNaN(dueAt.getTime()) || dueAt.getTime() <= Date.now()) invalid('task deadline must be in the future')
      dueAt = dueAt.toISOString()
    }
    let relatedId = null
    if (payload.related_id != null) relatedId = uuid(payload.related_id, 'related_id')
    if (relatedType !== 'none' && !relatedId) invalid('related task requires related_id')
    return {
      workspace: payload.workspace, title: text(payload.title, 'title', 3, 200),
      description: payload.description == null ? '' : text(payload.description, 'description', 0, 4000),
      priority, due_at: dueAt, related_type: relatedType, related_id: relatedId
    }
  }
  exact(payload, ['content_id'], 'content payload')
  return { content_id: uuid(payload.content_id, 'content_id') }
}

export async function executeReadTool({ store, token, userId, tool, payload }) {
  try {
    const input = normalizeReadTool(tool, payload)
    let result
    if (tool === 'catalog.search') result = await store.catalogSearch({ userId, ...input })
    else if (tool === 'price.history') result = await store.rpcAsUser('ls_product_price_history', { p_product: input.product_id, p_limit: input.limit }, token)
    else if (tool === 'workspace.dashboard') result = await store.rpcAsUser('ls_workspace_dashboard_046', { p_workspace: input.workspace, p_limit: input.limit, p_offset: input.offset }, token)
    else if (tool === 'order.summary') result = await store.orderSummary({ userId, orderId: input.order_id })
    else result = await store.vendorSummary({ userId })
    return { ok: true, result: compactResult(result) }
  } catch (error) {
    return { ok: false, error_code: error?.code || 'tool_unavailable' }
  }
}

export async function executeApprovalTool({ store, token, tool, payload }) {
  const input = normalizeApprovalTool(tool, payload)
  if (tool === 'rfq.create') {
    return store.rpcAsUser('ls_submit_structured_quote', { p_notes: input.notes, p_vendor_ids: [input.vendor_id], p_lines: input.lines }, token)
  }
  if (tool === 'task.create') {
    return store.rpcAsUser('ls_workspace_task_create_046', {
      p_workspace: input.workspace, p_title: input.title, p_description: input.description,
      p_priority: input.priority, p_due_at: input.due_at, p_related_type: input.related_type, p_related_id: input.related_id
    }, token)
  }
  return store.rpcAsUser('ls_workspace_content_publish_046', { p_content: input.content_id }, token)
}
