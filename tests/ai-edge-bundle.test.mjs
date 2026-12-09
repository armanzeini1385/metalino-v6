import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const edge = join(root, 'supabase', 'functions', 'ai-gateway')

test('ai-gateway edge bundle mirrors the local gateway modules', () => {
  for (const file of ['contracts.mjs', 'store.mjs', 'providers.mjs', 'tools.mjs', 'gateway.mjs']) {
    assert.equal(readFileSync(join(edge, file), 'utf8'), readFileSync(join(root, 'ai', file), 'utf8'), `${file} is out of sync; run npm run ai:edge`)
  }
})

test('ai-gateway edge entry builds its own node adapter and reads secrets from env', () => {
  const source = readFileSync(join(edge, 'index.ts'), 'utf8')
  assert.match(source, /Deno\.env\.toObject\(\)/)
  assert.match(source, /Deno\.serve\(/)
  assert.doesNotMatch(source, /service_role[^_\n]*=\s*['"][A-Za-z0-9._-]{20,}/)
})

test('edge adapter forwards method, url, headers and body bytes to the node handler', async () => {
  const { toNodeRequest, NodeResponse } = await import('../supabase/functions/ai-gateway/adapter.mjs')
  const request = new Request('https://example.supabase.co/functions/v1/ai-gateway/ai/chat?x=1', {
    method: 'POST',
    headers: { authorization: 'Bearer abc', 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'سلام' })
  })
  const req = await toNodeRequest(request, { prefixes: ['/functions/v1/ai-gateway', '/ai-gateway'] })
  assert.equal(req.method, 'POST')
  assert.equal(req.url, '/ai/chat?x=1')
  assert.equal(req.headers.authorization, 'Bearer abc')
  assert.equal(req.headers.host, 'example.supabase.co')
  let received = ''
  for await (const chunk of req) received += new TextDecoder().decode(chunk)
  assert.deepEqual(JSON.parse(received), { message: 'سلام' })

  const res = new NodeResponse()
  res.setHeader('vary', 'Origin')
  res.writeHead(201, { 'content-type': 'application/json' })
  res.end('{"ok":true}')
  const response = new Response(res.body, { status: res.statusCode, headers: res.headers })
  assert.equal(response.status, 201)
  assert.equal(response.headers.get('vary'), 'Origin')
  assert.deepEqual(await response.json(), { ok: true })
})

test('edge adapter serves the gateway health route without a token', async () => {
  const { createAiServer } = await import('../supabase/functions/ai-gateway/gateway.mjs')
  const { toNodeRequest, NodeResponse } = await import('../supabase/functions/ai-gateway/adapter.mjs')
  const { handler } = createAiServer({ env: { AI_PROVIDER: 'local' }, store: {}, provider: { name: 'local' } })
  const res = new NodeResponse()
  await handler(await toNodeRequest(new Request('https://example.supabase.co/functions/v1/ai-gateway/health'), { prefixes: ['/functions/v1/ai-gateway', '/ai-gateway'] }), res)
  assert.equal(res.statusCode, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.status, 'ok')
  assert.equal(body.provider, 'local')
})

