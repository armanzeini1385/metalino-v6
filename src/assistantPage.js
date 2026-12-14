import { aiGatewayUrl } from './supabaseClient.js'
import { resolveGatewayBase } from './aiGatewayBase.js'
import { localeDirection, normalizeLocale } from './locales/index.js'
import { esc } from './uiKit.js'

const STYLE_ID = 'sazeyar-assistant-047-styles'
const ERROR_LABELS = Object.freeze({
  gateway_not_configured: 'دستیار موقتاً در دسترس نیست؛ لطفاً بعداً دوباره تلاش کنید',
  invalid_gateway_url: 'دستیار موقتاً در دسترس نیست؛ لطفاً بعداً دوباره تلاش کنید',
  provider_not_configured: 'دستیار موقتاً در دسترس نیست؛ لطفاً بعداً دوباره تلاش کنید',
  provider_unavailable: 'دستیار موقتاً در دسترس نیست؛ لطفاً بعداً دوباره تلاش کنید',
  invalid_provider_response: 'گفتگو موقتاً غیرفعال است',
  invalid_contract: 'گفتگو موقتاً غیرفعال است',
  database_unavailable: 'دستیار موقتاً در دسترس نیست؛ لطفاً بعداً دوباره تلاش کنید',
  unauthorized: 'برای ادامه، دوباره وارد حساب شوید.',
  rate_limited: 'تعداد درخواست‌ها زیاد است؛ کمی بعد تلاش کنید.',
  agent_forbidden: 'این گفتگو برای نقش حساب شما در دسترس نیست.',
  invalid_message: 'متن پیام معتبر نیست؛ کوتاه‌تر یا کامل‌تر بنویسید.',
  invalid_locale: 'زبان پاسخ پشتیبانی نمی‌شود.',
  invalid_idempotency: 'ارسال پیام کامل نشد؛ دوباره تلاش کنید.',
  conversation_forbidden: 'ادامهٔ این گفتگو برای این حساب مجاز نیست.',
  run_failed: 'اجرای درخواست کامل نشد.'
})

const PAGE_CSS = `
.assistant-page{--assistant-ink:rgb(var(--mt-fg,#1c2b24));--assistant-mute:rgb(var(--mt-fg-2,#64736b));--assistant-line:rgb(var(--mt-line,#dbe4dd));--assistant-paper:rgb(var(--mt-surface,#fff));--assistant-soft:rgb(var(--mt-fg,#f4f7f4) / .035);--assistant-forest:rgb(var(--mt-primary,#18553d));--assistant-forest-soft:rgb(var(--mt-primary,#e6f1ea) / .09);display:grid;gap:1rem;min-width:0;direction:rtl;text-align:right;color:var(--assistant-ink)}
.assistant-page *{box-sizing:border-box}.assistant-page [hidden]{display:none!important}
.assistant-chat{display:flex;flex-direction:column;min-width:0;height:min(72vh,46rem);min-height:26rem;overflow:hidden;border:1px solid rgb(var(--mt-line) / .75);border-radius:1.25rem;background:linear-gradient(180deg,var(--mt-sheen),var(--mt-sheen-2)),var(--assistant-paper);box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}
.assistant-chat-head{display:flex;align-items:center;justify-content:space-between;gap:.7rem;padding:.8rem 1rem;border-bottom:1px solid var(--assistant-line);background:var(--assistant-soft)}
.assistant-chat-head h1{margin:0;font-size:.95rem;font-weight:800;line-height:1.6}
.assistant-chat-head button{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:.35rem;min-height:2.75rem;padding:.4rem .85rem;border:1px solid rgb(var(--mt-line) / .9);border-radius:999px;background:var(--assistant-paper);color:var(--assistant-ink);font:inherit;font-size:.72rem;font-weight:700;cursor:pointer;transition:border-color .18s ease,background .18s ease}
.assistant-chat-head button:hover{border-color:rgb(var(--mt-primary) / .4);background:var(--assistant-forest-soft)}
.assistant-messages{flex:1;min-height:0;display:flex;flex-direction:column;gap:.7rem;align-items:stretch;padding:1rem;overflow-y:auto;overscroll-behavior:contain}
.assistant-message{max-width:min(88%,42rem);padding:.75rem .95rem;border:1px solid var(--assistant-line);border-radius:1rem;font-size:.84rem;line-height:1.95;overflow-wrap:anywhere;white-space:pre-wrap}
.assistant-message p{margin:0;font:inherit}
.assistant-message.user{align-self:flex-start;margin-inline-start:auto;background:rgb(var(--mt-primary));border-color:rgb(var(--mt-primary));color:rgb(var(--mt-on-primary));border-end-start-radius:.35rem}
.assistant-message.ai{align-self:flex-start;background:var(--assistant-soft);border-end-end-radius:.35rem}
.assistant-message.pending{align-self:flex-start;color:var(--assistant-mute)}
.assistant-message.error{align-self:flex-start;border-color:rgb(var(--mt-bad) / .35);background:rgb(var(--mt-bad-bg));color:rgb(var(--mt-bad))}
.assistant-empty{flex:1;display:grid;place-items:center;align-content:center;gap:.4rem;padding:1.5rem 1rem;text-align:center;color:var(--assistant-mute)}
.assistant-empty b{color:var(--assistant-ink);font-size:.92rem}
.assistant-empty p{margin:0;max-width:26rem;font-size:.78rem;line-height:1.9}
.assistant-composer{display:flex;align-items:flex-end;gap:.55rem;padding:.75rem;border-top:1px solid var(--assistant-line);background:var(--assistant-paper)}
.assistant-composer textarea{flex:1;min-width:0;min-height:3.1rem;max-height:9rem;resize:none;border:1px solid rgb(var(--mt-line) / .9);border-radius:1rem;padding:.7rem .9rem;background:rgb(var(--mt-surface) / .9);color:var(--assistant-ink);font:inherit;font-size:.84rem;line-height:1.8;outline:none}
.assistant-composer textarea:focus{border-color:rgb(var(--mt-primary) / .45);box-shadow:0 0 0 3px rgb(var(--mt-primary) / .12)}
.assistant-composer textarea::placeholder{color:var(--assistant-mute);opacity:.85}
.assistant-composer button{flex:none;min-height:3.1rem;min-width:4.6rem;padding:.55rem 1rem;border:0;border-radius:1rem;background:rgb(var(--mt-primary));color:rgb(var(--mt-on-primary));font:inherit;font-size:.82rem;font-weight:800;cursor:pointer;transition:opacity .18s ease}
.assistant-composer button:hover{opacity:.92}
.assistant-composer button:disabled{opacity:.5;cursor:not-allowed}
.assistant-page button:focus-visible,.assistant-page textarea:focus-visible{outline:3px solid rgb(var(--mt-primary) / .3);outline-offset:2px}
:root[data-theme="dark"] .assistant-message.error{background:rgb(var(--mt-bad-bg));color:rgb(var(--mt-bad));border-color:rgb(var(--mt-bad) / .35)}
@media(max-width:520px){.assistant-chat{height:calc(100dvh - 15.5rem);min-height:24rem;border-radius:1rem}.assistant-message{max-width:94%}.assistant-messages{padding:.75rem}.assistant-composer{padding:.6rem}.assistant-composer button{min-width:4.1rem;padding:.5rem .8rem}}
@media(prefers-reduced-motion:reduce){.assistant-page *{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`

let mountSequence = 0

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = PAGE_CSS
  ;(document.head || document.documentElement).appendChild(style)
}

function gatewayBase() {
  return resolveGatewayBase(aiGatewayUrl)
}

function errorMessage(error) {
  return ERROR_LABELS[error?.code] || 'گفتگو موقتاً غیرفعال است؛ لطفاً بعداً دوباره تلاش کنید.'
}

export function preferredAgent(role) {
  const value = String(role || '')
  if (value === 'qc') return 'quality_compliance'
  if (value.startsWith('vendor')) return 'seller'
  if (value === 'operations' || value === 'support') return 'logistics'
  return 'orchestrator'
}

export function pickAgent(agents, role) {
  const list = Array.isArray(agents) ? agents.map(agent => agent?.code).filter(Boolean) : []
  const preferred = preferredAgent(role)
  if (!list.length) return preferred
  return list.includes(preferred) ? preferred : list[0]
}

export function replyText(message) {
  const output = message?.output
  if (output) return String(output.answer || output.summary || '').trim()
  return String(message?.content || '').trim()
}

function messageHtml(message, locale) {
  if (message.role === 'user') {
    return `<article class="assistant-message user" lang="${esc(normalizeLocale(locale))}" dir="${localeDirection(locale)}"><p>${esc(message.content || '')}</p></article>`
  }
  const text = replyText(message)
  if (!text) return ''
  const messageLocale = normalizeLocale(message.output?.locale || locale)
  return `<article class="assistant-message ai" lang="${esc(messageLocale)}" dir="${localeDirection(messageLocale)}"><p>${esc(text)}</p></article>`
}

export function mountAssistant(db, user, root, role, options = {}) {
  if (!root) return { reload() {}, destroy() {} }
  ensureStyles()
  const mountId = ++mountSequence
  const controller = new AbortController()
  const state = {
    agents: [],
    agent: preferredAgent(role),
    catalogLoaded: false,
    conversations: [],
    currentId: '',
    detail: null,
    loading: true,
    busy: false,
    error: '',
    loadSequence: 0
  }

  const current = () => !controller.signal.aborted && root.isConnected
  const locale = 'fa'

  async function request(path, { method = 'GET', body } = {}) {
    if (!user?.id || typeof db?.auth?.getSession !== 'function') throw new Error('ورود به حساب در دسترس نیست.')
    const { data, error } = await db.auth.getSession()
    if (error || !data.session?.access_token) throw Object.assign(new Error(ERROR_LABELS.unauthorized), { code: 'unauthorized' })
    const response = await fetch(`${gatewayBase()}${path}`, {
      method,
      headers: { authorization: `Bearer ${data.session.access_token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store'
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      const code = payload.code || `http_${response.status}`
      throw Object.assign(new Error(errorMessage({ code })), { code, status: response.status })
    }
    return payload
  }

  function canSend() {
    return !state.loading && !state.busy && Boolean(state.agent) && !state.error
  }

  function render() {
    if (!current()) return
    const messages = state.detail?.messages || []
    const body = state.loading
      ? '<div class="assistant-message pending" role="status">در حال آماده‌سازی گفتگو…</div>'
      : messages.length
        ? messages.map(message => messageHtml(message, locale)).join('')
        : state.error
          ? ''
          : '<div class="assistant-empty"><b>پیام خود را بنویسید</b><p>گفتگو با دستیار هوشمند متالینو از همین‌جا شروع می‌شود.</p></div>'
    const pending = state.busy ? '<article class="assistant-message pending" role="status">در حال نوشتن پاسخ…</article>' : ''
    const error = state.error ? `<article class="assistant-message error" role="alert"><p>${esc(state.error)}</p></article>` : ''
    root.innerHTML = `<section class="assistant-page" dir="rtl" aria-labelledby="assistant-title-${mountId}">
      <div class="assistant-chat">
        <header class="assistant-chat-head"><h1 id="assistant-title-${mountId}">دستیار هوشمند</h1><button type="button" data-assistant-new ${state.busy ? 'disabled' : ''}>گفتگوی جدید</button></header>
        <div class="assistant-messages" data-assistant-messages aria-live="polite">${body}${pending}${error}</div>
        <form class="assistant-composer" data-assistant-form>
          <textarea id="assistant-input-${mountId}" data-assistant-input maxlength="4000" rows="1" placeholder="پیام خود را بنویسید…" aria-label="پیام به دستیار هوشمند" ${!canSend() ? 'disabled' : ''}></textarea>
          <button type="submit" ${!canSend() ? 'disabled' : ''}>${state.busy ? 'در حال ارسال…' : 'ارسال'}</button>
        </form>
      </div>
    </section>`
    requestAnimationFrame(() => {
      const node = root.querySelector('[data-assistant-messages]')
      if (node) node.scrollTop = node.scrollHeight
    })
  }

  async function loadDetail(id = state.currentId) {
    if (!id) { state.detail = null; return }
    const result = await request(`/ai/conversations/${encodeURIComponent(id)}`)
    if (!current()) return
    state.currentId = id
    state.detail = result
  }

  async function reload() {
    const sequence = ++state.loadSequence
    state.loading = true
    state.error = ''
    render()
    try {
      gatewayBase()
      const [catalog, history] = await Promise.all([
        request('/ai/catalog'),
        request('/ai/conversations?limit=20&offset=0')
      ])
      if (!current() || sequence !== state.loadSequence) return
      state.agents = Array.isArray(catalog?.agents) ? catalog.agents : []
      state.catalogLoaded = true
      state.agent = pickAgent(state.agents, role)
      state.conversations = Array.isArray(history?.conversations) ? history.conversations : []
      if (state.conversations[0]?.id) {
        state.currentId = state.conversations[0].id
        state.detail = null
      }
    } catch (error) {
      if (!current() || sequence !== state.loadSequence || error.name === 'AbortError') return
      state.error = errorMessage(error)
    } finally {
      if (current() && sequence === state.loadSequence) { state.loading = false; render() }
    }
    if (current() && sequence === state.loadSequence && state.currentId && !state.error) {
      try {
        await loadDetail(state.currentId)
        state.agent = state.detail?.conversation?.agent_code || state.agent
      } catch (error) {
        if (current() && error.name !== 'AbortError') state.error = errorMessage(error)
      }
      if (current() && sequence === state.loadSequence) render()
    }
  }

  async function send(text) {
    const message = String(text || '').trim()
    if (!canSend() || !message) return
    state.busy = true
    state.error = ''
    render()
    const input = root.querySelector('[data-assistant-input]')
    if (input) input.value = ''
    try {
      const result = await request('/ai/chat', { method: 'POST', body: {
        agent: state.agent,
        locale,
        message,
        idempotency_key: `ai-${crypto.randomUUID()}`,
        ...(state.currentId ? { conversation_id: state.currentId } : {})
      } })
      if (!current()) return
      state.currentId = result.conversation_id || state.currentId
      state.agent = result.agent_code || state.agent
      const assistantMessage = result.message || (result.output ? { role: 'assistant', output: result.output } : null)
      const userMessage = { role: 'user', content: message }
      if (state.currentId) {
        try {
          await loadDetail(state.currentId)
        } catch {
          state.detail = { messages: [...(state.detail?.messages || []), userMessage, ...(assistantMessage ? [assistantMessage] : [])] }
        }
      } else if (assistantMessage) {
        state.detail = { messages: [...(state.detail?.messages || []), userMessage, assistantMessage] }
      }
    } catch (error) {
      if (current() && error.name !== 'AbortError') state.error = errorMessage(error)
    } finally {
      if (current()) { state.busy = false; render() }
    }
  }

  function startNew() {
    if (state.busy) return
    state.currentId = ''
    state.detail = null
    state.error = ''
    state.agent = pickAgent(state.agents, role)
    render()
    requestAnimationFrame(() => root.querySelector('[data-assistant-input]')?.focus())
  }

  const onSubmit = event => {
    const form = event.target.closest?.('[data-assistant-form]')
    if (!form) return
    event.preventDefault()
    void send(root.querySelector('[data-assistant-input]')?.value || '')
  }
  const onKeydown = event => {
    const input = event.target.closest?.('[data-assistant-input]')
    if (!input || event.key !== 'Enter' || event.shiftKey || event.isComposing) return
    event.preventDefault()
    void send(input.value || '')
  }
  const onClick = event => {
    if (event.target.closest?.('[data-assistant-new]')) startNew()
  }

  root.addEventListener('submit', onSubmit)
  root.addEventListener('keydown', onKeydown)
  root.addEventListener('click', onClick)

  render()
  void reload()

  return {
    reload,
    destroy() {
      controller.abort()
      root.removeEventListener('submit', onSubmit)
      root.removeEventListener('keydown', onKeydown)
      root.removeEventListener('click', onClick)
    }
  }
}
