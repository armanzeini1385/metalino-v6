import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const definitions = [
  ['metalino-ai-chat.json', 'POST', '/ai/chat'],
  ['metalino-ai-approval-decision.json', 'POST', '/ai/approvals/'],
  ['metalino-ai-approval-execute.json', 'POST', '/ai/approvals/'],
  ['metalino-ai-document-ingest.json', 'POST', '/ai/documents'],
  ['metalino-ai-documents.json', 'GET', '/ai/documents?'],
  ['metalino-ai-catalog.json', 'GET', '/ai/catalog'],
  ['metalino-ai-conversations.json', 'GET', '/ai/conversations?'],
  ['metalino-ai-conversation-detail.json', 'GET', '/ai/conversations/'],
  ['metalino-ai-run-status.json', 'GET', '/ai/runs/'],
  ['metalino-ai-metrics.json', 'GET', '/ai/metrics?']
]
const workflows = definitions.map(([file, method, endpoint]) => ({ file, method, endpoint, data: JSON.parse(fs.readFileSync(path.join(root, 'n8n', file), 'utf8')) }))

function request(data) {
  return data.nodes.find(node => node.type === 'n8n-nodes-base.httpRequest')
}

function code(data, name) {
  return data.nodes.find(node => node.type === 'n8n-nodes-base.code' && node.name === name)
}

function runCode(data, name, input) {
  const node = code(data, name)
  assert(node, `${data.name} is missing ${name}`)
  const items = [{ json: input }]
  return new Function('$input', node.parameters.jsCode)({ first: () => items[0], all: () => items })
}

test('Metalino AI workflow imports are inactive, resolvable and credential references only', () => {
  for (const { file, data } of workflows) {
    assert.equal(data.active, false, `${file} must be inactive by default`)
    const names = new Set(data.nodes.map(node => node.name))
    assert.equal(names.size, data.nodes.length, `${file} has duplicate node names`)
    for (const [source, groups] of Object.entries(data.connections)) {
      assert(names.has(source), `${file} has an unknown source ${source}`)
      for (const group of groups.main || []) {
        for (const connection of group) assert(names.has(connection.node), `${file} has an unknown target ${connection.node}`)
      }
    }
    const webhook = data.nodes.find(node => node.type === 'n8n-nodes-base.webhook')
    const http = request(data)
    assert.equal(webhook.parameters.authentication, 'none', `${file} must not gate callers with a static token`)
    assert.equal(webhook.parameters.genericAuthType, undefined, `${file} webhook must not reference a generic credential`)
    assert.equal(webhook.credentials, undefined, `${file} webhook must hold no credential`)
    assert.equal(webhook.parameters.responseMode, 'responseNode')
    assert.equal(http.parameters.authentication, undefined, `${file} gateway call must not reference a credential`)
    assert.equal(http.parameters.genericAuthType, undefined, `${file} gateway call must not select a generic credential type`)
    assert.equal(http.credentials, undefined, `${file} gateway call must hold no credential`)
    assert.equal(http.parameters.sendHeaders, true, `${file} must forward the caller authorization header`)
    assert.equal(http.parameters.headerParameters.parameters.length, 1, `${file} must forward exactly one header`)
    const forwarded = http.parameters.headerParameters.parameters[0]
    assert.equal(forwarded.name, 'Authorization', `${file} must forward the Authorization header`)
    assert.equal(forwarded.value, `={{ $('${webhook.name}').first().json.headers.authorization }}`, `${file} must read the bearer token from its own webhook`)
    assert.match(http.parameters.url, /^=\{\{ .*\}\}$|^https:\/\/rdbutldpcxrdjhderowv\.supabase\.co\/functions\/v1\/ai-gateway\//)
    assert(http.parameters.url.includes('https://rdbutldpcxrdjhderowv.supabase.co/functions/v1/ai-gateway'), `${file} must target the deployed ai-gateway function`)
    assert.equal(http.retryOnFail, true)
    assert(http.maxTries >= 1 && http.maxTries <= 3, `${file} retries must be bounded`)
    assert(http.waitBetweenTries >= 1000, `${file} retry delay must be bounded`)
    assert(data.nodes.some(node => node.type === 'n8n-nodes-base.respondToWebhook'))
    for (const node of data.nodes) {
      assert.equal(node.credentials, undefined, `${file} node ${node.name} must not bind any credential`)
      if (node.type === 'n8n-nodes-base.code') assert.doesNotThrow(() => new Function(node.parameters.jsCode), `${file} has invalid Code-node JavaScript`)
    }
    const serialized = JSON.stringify(data)
    assert.doesNotMatch(serialized, /service_role|AI_API_KEY|AI_SERVICE_ROLE_KEY|SUPABASE_SERVICE|password|httpHeaderAuth|REPLACE_WITH_/i)
    assert.doesNotMatch(serialized, /Bearer [A-Za-z0-9_-]{20,}/)
  }
})

test('every Metalino AI workflow fails closed unless the caller supplies a bearer token', () => {
  const token = 'eyJhbGciOi.abcdefghijklmnopqrstuvwxyz.0123456789'
  for (const { file, data } of workflows) {
    const webhook = data.nodes.find(node => node.type === 'n8n-nodes-base.webhook')
    const guard = code(data, 'Require Caller Bearer')
    assert(guard, `${file} is missing the caller bearer guard`)
    assert.equal(data.connections[webhook.name].main[0][0].node, 'Require Caller Bearer', `${file} must guard the request before anything else runs`)
    const next = data.connections['Require Caller Bearer'].main[0][0].node
    assert(data.nodes.some(node => node.name === next && node.type !== 'n8n-nodes-base.respondToWebhook'), `${file} guard must continue the request chain`)
    const incoming = { headers: { authorization: `Bearer ${token}` }, body: { message: 'x' }, query: { limit: '5' } }
    assert.deepEqual(runCode(data, 'Require Caller Bearer', incoming)[0].json, incoming, `${file} guard must pass the webhook payload through untouched`)
    assert.throws(() => runCode(data, 'Require Caller Bearer', { headers: {} }), /caller bearer token is required/, `${file} must reject an anonymous caller`)
    assert.throws(() => runCode(data, 'Require Caller Bearer', { headers: { authorization: `Basic ${token}` } }), /caller bearer token is required/, `${file} must reject a non-bearer scheme`)
    assert.throws(() => runCode(data, 'Require Caller Bearer', { headers: { authorization: 'Bearer tiny' } }), /caller bearer token is required/, `${file} must reject a truncated token`)
    assert.throws(() => runCode(data, 'Require Caller Bearer', {}), /caller bearer token is required/, `${file} must reject a request without headers`)
  }
})

test('Metalino AI workflows cover every protected gateway operation with the correct HTTP method', () => {
  for (const { file, method, endpoint, data } of workflows) {
    const webhook = data.nodes.find(node => node.type === 'n8n-nodes-base.webhook')
    const http = request(data)
    assert.equal(webhook.parameters.httpMethod, method, `${file} webhook method mismatch`)
    assert.equal(http.parameters.method, method, `${file} gateway method mismatch`)
    assert(http.parameters.url.includes(endpoint), `${file} does not target ${endpoint}`)
    assert(!http.parameters.url.includes('/health'), `${file} must not use the public health route`)
  }
})

test('chat workflow enforces agent, locale, UUID, idempotency and body bounds', () => {
  const { data } = workflows[0]
  const input = { body: { message: 'قیمت ثبت‌شدهٔ میلگرد را بررسی کن.', agent: 'buyer', locale: 'fa', conversation_id: null, idempotency_key: 'metalino-request-0000001' } }
  const result = runCode(data, 'Validate Chat Contract', input)
  assert.equal(result[0].json.payload.message, input.body.message)
  assert.equal(result[0].json.payload.conversation_id, null)
  assert.throws(() => runCode(data, 'Validate Chat Contract', { body: { ...input.body, idempotency_key: 'short' } }), /idempotency_key/)
  assert.throws(() => runCode(data, 'Validate Chat Contract', { body: { ...input.body, agent: 'unlimited_database' } }), /agent/)
  assert.throws(() => runCode(data, 'Validate Chat Contract', { body: { ...input.body, locale: 'en' } }), /locale/)
  assert.throws(() => runCode(data, 'Validate Chat Contract', { body: { ...input.body, conversation_id: 'not-a-uuid' } }), /conversation_id/)
  assert.throws(() => runCode(data, 'Validate Chat Contract', { body: { ...input.body, message: 'x'.repeat(12001) } }), /message/)
  assert.throws(() => runCode(data, 'Validate Chat Contract', { body: { ...input.body, service_role: 'forbidden' } }), /Unsupported field/)
})

test('approval decision and execution remain separate and execution requires explicit confirmation', () => {
  const decision = workflows[1].data
  const execute = workflows[2].data
  const approvalId = 'aaaaaaaa-1111-4111-8111-111111111111'
  const decided = runCode(decision, 'Validate Human Decision', { body: { approval_id: approvalId, decision: 'approve', note: 'پس از بررسی انسانی تأیید شد.' } })
  assert.deepEqual(decided[0].json.body, { decision: 'approve', note: 'پس از بررسی انسانی تأیید شد.' })
  assert.throws(() => runCode(decision, 'Validate Human Decision', { body: { approval_id: approvalId, decision: 'execute', note: 'اجرا خودکار ممنوع است.' } }), /decision/)
  assert.throws(() => runCode(decision, 'Validate Human Decision', { body: { approval_id: approvalId, decision: 'reject', note: 'کم' } }), /note/)
  const confirmed = runCode(execute, 'Require Explicit Human Confirmation', { body: { approval_id: approvalId, confirm_execution: true } })
  assert.deepEqual(confirmed[0].json.body, {})
  assert.throws(() => runCode(execute, 'Require Explicit Human Confirmation', { body: { approval_id: approvalId, confirm_execution: false } }), /confirm_execution/)
  assert.match(request(decision).parameters.url, /\/decision' \}\}$/)
  assert.match(request(execute).parameters.url, /\/execute' \}\}$/)
  assert(!JSON.stringify(decision).includes('/execute'), 'Decision workflow must not execute an action')
})

test('document workflow enforces authorization contract, paragraph limits and UTF-8 body bounds', () => {
  const { data } = workflows[3]
  const valid = { source_type: 'policy', source_id: 'local-policy-001', title: 'خط‌مشی محلی', content: 'متن مجاز و ساختگی برای آزمون محلی. '.repeat(8), locale: 'fa', visibility: 'private' }
  const result = runCode(data, 'Validate Authorized Document', { body: valid })
  assert.equal(result[0].json.payload.visibility, 'private')
  assert.throws(() => runCode(data, 'Validate Authorized Document', { body: { ...valid, source_type: 'database_dump' } }), /source_type/)
  assert.throws(() => runCode(data, 'Validate Authorized Document', { body: { ...valid, content: 'کوتاه' } }), /content/)
  assert.throws(() => runCode(data, 'Validate Authorized Document', { body: { ...valid, content: Array.from({ length: 41 }, (_, index) => `پاراگراف ${index} ` + 'م'.repeat(120)).join('\n\n') } }), /40 paragraphs/)
  assert.throws(() => runCode(data, 'Validate Authorized Document', { body: { ...valid, content: Array.from({ length: 8 }, () => 'م'.repeat(3900)).join('\n\n') } }), /safe gateway body limit/)
})

test('read workflows reject malformed pagination, UUIDs and metric windows', () => {
  const conversations = workflows[6].data
  assert.deepEqual(runCode(conversations, 'Validate Pagination', { query: {} })[0].json, { limit: 20, offset: 0 })
  assert.throws(() => runCode(conversations, 'Validate Pagination', { query: { limit: 51 } }), /limit/)
  assert.throws(() => runCode(conversations, 'Validate Pagination', { query: { offset: -1 } }), /offset/)
  const uuid = 'aaaaaaaa-1111-4111-8111-111111111111'
  assert.equal(runCode(workflows[7].data, 'Validate Conversation UUID', { query: { conversation_id: uuid } })[0].json.conversation_id, uuid)
  assert.throws(() => runCode(workflows[7].data, 'Validate Conversation UUID', { query: { conversation_id: '../metrics' } }), /UUID/)
  assert.equal(runCode(workflows[8].data, 'Validate Run UUID', { query: { run_id: uuid } })[0].json.run_id, uuid)
  assert.deepEqual(runCode(workflows[9].data, 'Validate Metrics Window', { query: {} })[0].json, { days: 30 })
  assert.throws(() => runCode(workflows[9].data, 'Validate Metrics Window', { query: { days: 366 } }), /days/)
})
