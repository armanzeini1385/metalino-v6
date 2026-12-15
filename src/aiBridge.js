const DEFAULT_URL = 'http://127.0.0.1:8790'

export function assistantBaseUrl() {
  try {
    const cfg = typeof window !== 'undefined' ? window.__LUCKYSTEEL_CONFIG__ : null
    const fromCfg = cfg && (cfg.VITE_ASSISTANT_URL || cfg.assistantUrl)
    if (fromCfg) return String(fromCfg).replace(/\/+$/, '')
  } catch { /* ignore */ }
  return DEFAULT_URL
}

async function post(path, payload, timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(assistantBaseUrl() + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    })
    if (!res.ok) throw new Error('assistant_http_' + res.status)
    return await res.json()
  } finally { clearTimeout(timer) }
}

export async function askLocalBuyerGuide(question, catalog, { timeoutMs = 6000 } = {}) {
  try {
    const result = await post('/assistant/buyer-guide', { question, catalog }, timeoutMs)
    if (result && typeof result.answer === 'string') return result
    return null
  } catch { return null }
}

export async function fetchAssistantStatus({ timeoutMs = 1500 } = {}) {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetch(assistantBaseUrl() + '/health', { signal: controller.signal })
      if (!res.ok) return null
      return await res.json()
    } finally { clearTimeout(timer) }
  } catch { return null }
}

export { DEFAULT_URL }
