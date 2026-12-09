const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1'])

function fail(code) {
  const error = new Error(code)
  error.code = code
  return error
}

// آدرس پایهٔ gateway یا مسیر هم‌مبدأ است (مثل /functions/v1/ai-gateway) یا URL کامل.
// تابع لبهٔ Supabase مسیر دارد، پس مسیر نباید رد شود؛ فقط query، hash و میزبان ناامن رد می‌شوند.
export function resolveGatewayBase(raw) {
  const value = String(raw || '').trim()
  if (!value) throw fail('gateway_not_configured')
  if (value.startsWith('/')) {
    if (value.startsWith('//') || /[?#]/.test(value)) throw fail('invalid_gateway_url')
    const path = value.replace(/\/+$/, '')
    if (!path) throw fail('invalid_gateway_url')
    return path
  }
  let url
  try { url = new URL(value) } catch { throw fail('invalid_gateway_url') }
  const secure = url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))
  if (!secure || url.search || url.hash) throw fail('invalid_gateway_url')
  return url.origin + url.pathname.replace(/\/+$/, '')
}
