import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const files = ['sazeyar-trusted-event-intake.json', 'sazeyar-webhook-worker.json']
const workflows = files.map(file => ({ file, data: JSON.parse(fs.readFileSync(path.join(root, 'n8n', file), 'utf8')) }))

test('n8n workflow imports are inactive and contain only resolvable node connections', () => {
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
  }
})

test('trusted intake authenticates both hops and never stores server secrets in workflow JSON', () => {
  const { data } = workflows[0]
  const webhook = data.nodes.find(node => node.type === 'n8n-nodes-base.webhook')
  const request = data.nodes.find(node => node.type === 'n8n-nodes-base.httpRequest')
  assert.equal(webhook.parameters.authentication, 'genericAuth')
  assert.equal(webhook.parameters.genericAuthType, 'httpHeaderAuth')
  assert.equal(request.parameters.authentication, 'genericAuth')
  assert.equal(request.parameters.genericAuthType, 'httpHeaderAuth')
  assert.match(request.parameters.url, /^https:\/\/YOUR-INTEGRATION-HOST\.example\/internal\/webhooks\/enqueue$/)
  assert.equal(request.retryOnFail, true)
  assert.equal(request.maxTries, 4)
  for (const node of data.nodes) {
    if (node.credentials?.httpHeaderAuth) assert.match(node.credentials.httpHeaderAuth.id, /^REPLACE_WITH_/)
  }
  const serialized = JSON.stringify(data)
  assert.doesNotMatch(serialized, /service_role|SUPABASE_SERVICE|AI_API_KEY|WEBHOOK_SECRET_PAYMENT/i)
  assert.doesNotMatch(serialized, /Bearer [A-Za-z0-9_-]{20,}/)
})

test('scheduled worker uses the protected internal endpoint with bounded retries', () => {
  const { data } = workflows[1]
  assert(data.nodes.some(node => node.type === 'n8n-nodes-base.scheduleTrigger'))
  const request = data.nodes.find(node => node.type === 'n8n-nodes-base.httpRequest')
  assert.match(request.parameters.url, /^https:\/\/YOUR-INTEGRATION-HOST\.example\/internal\/webhooks\/process$/)
  assert.equal(request.parameters.headerParameters.parameters.find(header => header.name === 'x-worker-id').value, 'n8n-sazeyar-worker')
  assert.equal(request.retryOnFail, true)
  assert.equal(request.maxTries, 3)
  assert.equal(request.credentials.httpHeaderAuth.name, 'Sazeyar integration worker token')
})
