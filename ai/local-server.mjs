import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { loadLocalSecrets } from './local-secrets.mjs'
import { createAssistantCore, LOCAL_ASSISTANT_DEFAULT_PORT } from './assistant-core.mjs'

const LOCAL_ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i
const MAX_BODY = 512 * 1024

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', chunk => {
      size += chunk.length
      if (size > MAX_BODY) { reject(new Error('body_too_large')); req.destroy(); return }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}) } catch { reject(new Error('invalid_json')) }
    })
    req.on('error', reject)
  })
}

function setCors(req, res, allowedOrigins = []) {
  const origin = req.headers.origin
  if (!origin) return
  if (allowedOrigins.includes(origin) || LOCAL_ORIGIN_RE.test(origin)) {
    res.setHeader('access-control-allow-origin', origin)
    res.setHeader('vary', 'origin')
    res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS')
    res.setHeader('access-control-allow-headers', 'content-type')
  }
}

function sendJson(res, statusCode, body) {
  const text = JSON.stringify(body)
  res.statusCode = statusCode
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(text)
}

export function createLocalAssistantServer({ env = process.env, fetchImpl = fetch, secrets, timeoutMs, allowedOrigins } = {}) {
  const resolvedSecrets = secrets || loadLocalSecrets({ env })
  const core = createAssistantCore({ secrets: resolvedSecrets, fetchImpl, timeoutMs })
  const origins = allowedOrigins || String(env.AI_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)
  const server = createServer(async (req, res) => {
    setCors(req, res, origins)
    if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return }
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    try {
      if (req.method === 'GET' && (url.pathname === '/health' || url.pathname === '/assistant/status')) {
        sendJson(res, 200, core.status())
        return
      }
      const routes = {
        '/assistant/buyer-guide': 'buyer_guide',
        '/assistant/proforma-draft': 'proforma_draft',
        '/assistant/account': 'account_profile'
      }
      if (req.method === 'POST' && routes[url.pathname]) {
        const payload = await readBody(req)
        const result = await core.handle(routes[url.pathname], payload)
        sendJson(res, 200, result)
        return
      }
      sendJson(res, 404, { error: 'مسیر پیدا نشد.' })
    } catch (e) {
      const code = e?.message === 'body_too_large' ? 413 : e?.message === 'invalid_json' ? 400 : 500
      sendJson(res, code, { error: e?.message === 'body_too_large' ? 'حجم درخواست زیاد است.' : e?.message === 'invalid_json' ? 'ساختار درخواست نامعتبر است.' : 'خطای داخلی سرویس دستیار.' })
    }
  })
  server.core = core
  server.secrets = resolvedSecrets
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env
  const secrets = loadLocalSecrets({ env })
  const server = createLocalAssistantServer({ env, secrets })
  const port = Number(env.ASSISTANT_PORT || env.AI_LOCAL_PORT || LOCAL_ASSISTANT_DEFAULT_PORT)
  const host = '127.0.0.1'
  server.listen(port, host, () => {
    console.log(JSON.stringify({
      event: 'local_assistant_started', host, port,
      mode: secrets.configured ? 'llm' : 'rules',
      envFileExists: secrets.exists,
      hasApiKey: secrets.hasApiKey
    }))
  })
}
