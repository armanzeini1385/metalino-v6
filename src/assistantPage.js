import { aiGatewayUrl } from './supabaseClient.js'
import { resolveGatewayBase } from './aiGatewayBase.js'
import { localeDirection, normalizeLocale } from './locales/index.js'
import { esc, faDate, faNumber } from './uiKit.js'

const STYLE_ID = 'sazeyar-assistant-047-styles'
const LOCALES = Object.freeze({ fa: 'فارسی', ar: 'عربی', tr: 'ترکی' })
const STATUS_LABELS = Object.freeze({
  pending: 'در انتظار تأیید', approved: 'تأییدشده', executing: 'در حال اجرا',
  executed: 'اجرا شده', rejected: 'رد شده', expired: 'منقضی شده', failed: 'اجرای ناموفق'
})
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
  run_failed: 'اجرای درخواست کامل نشد.',
  tool_execution_failed: 'اقدام تأییدشده اجرا نشد.'
})
const TOOL_LABELS = Object.freeze({ 'rfq.create': 'ثبت استعلام', 'task.create': 'ایجاد کار', 'content.publish': 'انتشار محتوا' })
const PAYLOAD_LABELS = Object.freeze({ vendor_ids: 'فروشندگان', lines: 'اقلام', product_id: 'کالا', quantity: 'مقدار', unit: 'واحد', notes: 'توضیحات', title: 'عنوان', description: 'شرح', due_at: 'مهلت', expires_at: 'انقضا', content_id: 'محتوا', locale: 'زبان', order_id: 'سفارش', order_number: 'شماره سفارش', request_number: 'شماره درخواست', vendor_id: 'فروشنده', amount: 'مبلغ', currency: 'واحد پول', method: 'روش', note: 'یادداشت', workspace: 'فضای کاری', priority: 'اولویت', related_type: 'نوع ارتباط', related_id: 'مورد مرتبط' })

const PAGE_CSS = `
.assistant-page{--assistant-ink:rgb(var(--mt-fg,#1c2b24));--assistant-mute:rgb(var(--mt-fg-2,#64736b));--assistant-line:rgb(var(--mt-line,#dbe4dd));--assistant-paper:rgb(var(--mt-surface,#fff));--assistant-soft:rgb(var(--mt-fg,#f4f7f4) / .035);--assistant-forest:rgb(var(--mt-primary,#18553d));--assistant-forest-soft:rgb(var(--mt-primary,#e6f1ea) / .09);display:grid;gap:1.2rem;direction:rtl;text-align:right;color:var(--assistant-ink)}
.assistant-page *{box-sizing:border-box}.assistant-page [hidden]{display:none!important}.assistant-head{display:grid;gap:.45rem}.assistant-kicker{margin:0;color:var(--assistant-forest);font-size:.68rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase}.assistant-head h1{margin:0;font-size:clamp(1.45rem,2.6vw,2rem);font-weight:800;line-height:1.4;letter-spacing:-.01em}.assistant-head p{margin:0;max-width:46rem;color:var(--assistant-mute);font-size:.85rem;line-height:2}.assistant-scope{padding:.75rem 1rem;border:1px solid rgb(var(--mt-line) / .7);border-inline-start:4px solid var(--assistant-forest);border-radius:1.1rem;background:var(--assistant-forest-soft);font-size:.78rem;font-weight:600;line-height:1.95;color:var(--assistant-mute)}
.assistant-toolbar{display:flex;align-items:end;gap:.75rem;flex-wrap:wrap;padding:1rem;border:1px solid rgb(var(--mt-line) / .75);border-radius:1.25rem;background:linear-gradient(180deg,var(--mt-sheen),var(--mt-sheen-2)),var(--assistant-paper);box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}.assistant-toolbar label{display:grid;gap:.35rem;min-width:11rem;font-size:.72rem;font-weight:600;color:var(--assistant-mute)}.assistant-toolbar select,.assistant-composer textarea,.assistant-note textarea{width:100%;border:1px solid rgb(var(--mt-line) / .9);border-radius:.9rem;padding:.65rem .9rem;background:rgb(var(--mt-surface) / .85);color:var(--assistant-ink);font:inherit;font-size:.82rem;outline:none}.assistant-toolbar select:focus,.assistant-composer textarea:focus,.assistant-note textarea:focus{border-color:rgb(var(--mt-primary) / .45);box-shadow:0 0 0 3px rgb(var(--mt-primary) / .12)}.assistant-toolbar-actions{display:flex;gap:.5rem;flex-wrap:wrap;margin-inline-start:auto}.assistant-page button:disabled{opacity:.5;cursor:not-allowed}.assistant-page button:focus-visible{outline:3px solid rgb(var(--mt-primary) / .3);outline-offset:2px}.assistant-page .primary-button,.assistant-page .secondary-button{border-radius:999px}
.assistant-workspace{display:grid;gap:1rem;min-width:0}@media(min-width:960px){.assistant-workspace{grid-template-columns:minmax(13rem,18rem) minmax(0,1fr)}}.assistant-history,.assistant-chat{min-width:0;border:1px solid rgb(var(--mt-line) / .75);border-radius:1.25rem;background:linear-gradient(180deg,var(--mt-sheen),var(--mt-sheen-2)),var(--assistant-paper);box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}.assistant-history{padding:1rem;display:grid;gap:.65rem;align-content:start}.assistant-history h2{margin:0;font-size:.92rem;font-weight:800}.assistant-history-list{display:grid;gap:.45rem;margin:0;padding:0;list-style:none;max-height:32rem;overflow:auto}.assistant-history-button{width:100%;display:grid;gap:.2rem;padding:.65rem .8rem;border:1px solid rgb(var(--mt-line) / .8);border-radius:.9rem;background:rgb(var(--mt-fg) / .015);color:var(--assistant-ink);font:inherit;text-align:right;cursor:pointer;transition:border-color .18s ease,background .18s ease}.assistant-history-button:hover{border-color:rgb(var(--mt-primary) / .28);background:rgb(var(--mt-fg) / .03)}.assistant-history-button[aria-current="true"]{border-color:rgb(var(--mt-primary) / .45);background:var(--assistant-forest-soft)}.assistant-history-button b{font-size:.77rem;line-height:1.7;overflow-wrap:anywhere}.assistant-history-button small{color:var(--assistant-mute);font-size:.66rem}
.assistant-chat{display:flex;flex-direction:column;min-height:34rem;overflow:hidden}.assistant-chat-head{display:flex;align-items:center;justify-content:space-between;gap:.7rem;flex-wrap:wrap;padding:.9rem 1rem;border-bottom:1px solid var(--assistant-line);background:var(--assistant-soft)}.assistant-chat-head b{display:block;font-size:.88rem}.assistant-chat-head small{display:block;margin-top:.15rem;color:var(--assistant-mute);font-size:.68rem}.assistant-messages{flex:1;display:grid;gap:.75rem;align-content:start;padding:1rem;max-height:38rem;overflow:auto}.assistant-message{max-width:92%;padding:.8rem .9rem;border:1px solid var(--assistant-line);border-radius:.85rem;background:var(--assistant-soft);font-size:.83rem;line-height:1.95;overflow-wrap:anywhere}.assistant-message.user{justify-self:end;background:rgb(var(--mt-primary));border-color:rgb(var(--mt-primary));color:rgb(var(--mt-on-primary))}.assistant-message h3{margin:0 0 .35rem;font-size:.9rem;font-weight:900}.assistant-message p{margin:.45rem 0;white-space:pre-wrap}.assistant-message-meta{display:flex;gap:.4rem;flex-wrap:wrap;margin-top:.6rem}.assistant-tag{display:inline-flex;padding:.15rem .5rem;border-radius:999px;background:var(--assistant-paper);color:var(--assistant-forest);font-size:.64rem;font-weight:900}.assistant-citations{margin:.6rem 0 0;padding:.6rem 0 0;border-top:1px dashed var(--assistant-line);font-size:.7rem}.assistant-citations ul{margin:.3rem 0 0;padding-inline-start:1.2rem}.assistant-citations code{font-size:.68rem;overflow-wrap:anywhere}.assistant-action{margin-top:.65rem;padding:.65rem;border:1px solid var(--assistant-line);border-radius:.7rem;background:var(--assistant-paper)}.assistant-action summary{cursor:pointer;font-weight:800}.assistant-action pre,.assistant-payload{margin:.5rem 0 0;padding:.55rem;border-radius:.55rem;background:var(--assistant-soft);font-size:.68rem;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere}.assistant-approval{margin-top:.65rem;padding:.7rem;border:1px solid var(--assistant-forest);border-radius:.75rem;background:var(--assistant-paper)}.assistant-approval-head{display:flex;justify-content:space-between;gap:.5rem;flex-wrap:wrap;font-weight:900;font-size:.76rem}.assistant-approval p{margin:.4rem 0;font-size:.74rem}.assistant-note{display:grid;gap:.3rem;margin-top:.55rem;font-size:.7rem;font-weight:800}.assistant-note textarea{min-height:4.2rem}.assistant-approval-actions{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.55rem}.assistant-run-error{padding:.7rem .85rem;border:1px solid rgb(var(--mt-bad) / .3);border-radius:.9rem;background:rgb(var(--mt-bad-bg));color:rgb(var(--mt-bad));font-size:.76rem;line-height:1.8}
.assistant-composer{display:grid;gap:.55rem;padding:.85rem;border-top:1px solid var(--assistant-line)}.assistant-composer textarea{min-height:5.2rem;resize:vertical}.assistant-composer-bottom{display:flex;align-items:center;justify-content:space-between;gap:.7rem;flex-wrap:wrap}.assistant-composer-bottom small{color:var(--assistant-mute);font-size:.67rem}.assistant-voice-controls{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center}.assistant-mic[aria-pressed="true"]{border-color:rgb(var(--mt-bad) / .45);color:rgb(var(--mt-bad));background:rgb(var(--mt-bad-bg))}.assistant-speak{display:inline-flex;align-items:center;gap:.35rem;margin-top:.55rem;padding:.32rem .7rem;border-radius:999px;border:1px solid var(--assistant-line);background:var(--assistant-paper);color:var(--assistant-forest);font:inherit;font-size:.68rem;font-weight:800;cursor:pointer}.assistant-speak:hover{border-color:rgb(var(--mt-primary) / .4)}.assistant-speak[aria-pressed="true"]{background:var(--assistant-forest-soft);border-color:rgb(var(--mt-primary) / .45)}.assistant-speak:disabled{opacity:.45;cursor:default}.assistant-empty{display:grid;justify-items:center;gap:.45rem;padding:2.2rem 1rem;text-align:center;color:var(--assistant-mute)}.assistant-empty b{color:var(--assistant-ink)}.assistant-empty p{max-width:32rem;margin:0;font-size:.8rem;line-height:1.9}.assistant-status{min-height:1.4rem;margin:0;color:var(--assistant-mute);font-size:.73rem;line-height:1.8}.assistant-page .sy-loading{min-height:8rem}.assistant-page .sy-notice{font-size:.78rem;line-height:1.9}
:root[data-theme="dark"] .assistant-run-error{background:rgb(var(--mt-bad-bg));color:rgb(var(--mt-bad));border-color:rgb(var(--mt-bad) / .35)}
@media(max-width:520px){.assistant-toolbar label{min-width:100%}.assistant-toolbar-actions{margin-inline-start:0;width:100%}.assistant-message{max-width:100%}.assistant-messages{max-height:none}.assistant-chat{min-height:30rem}}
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

function safeDate(value) {
  if (!value) return 'ثبت نشده'
  try { return faDate(value) } catch { return 'تاریخ نامشخص' }
}

function statusLabel(status) {
  return STATUS_LABELS[status] || 'وضعیت ثبت‌شده'
}

function payloadValue(key, value) {
  if (value == null || value === '') return 'ثبت نشده'
  if (Array.isArray(value)) {
    const items = value.map(item => payloadValue('', item)).filter(item => item !== 'ثبت نشده')
    return items.length ? items.join('؛ ') : 'ثبت نشده'
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value)
    return entries.length ? entries.map(([childKey, childValue]) => `${PAYLOAD_LABELS[childKey] || 'جزئیات'}: ${payloadValue(childKey, childValue)}`).join('، ') : 'ثبت نشده'
  }
  if (!Object.hasOwn(PAYLOAD_LABELS, key) || /_ids?$/.test(key)) return 'ثبت نشده'
  if (typeof value === 'boolean') return value ? 'بله' : 'خیر'
  if (key === 'unit') return ({ kg: 'کیلوگرم', ton: 'تن', piece: 'شاخه', meter: 'متر', sheet: 'ورق' })[value] || 'واحد ثبت‌شده'
  if (key === 'locale') return LOCALES[value] || 'زبان ثبت‌شده'
  if (key === 'method') return ({ bank_transfer: 'انتقال بانکی', cash: 'نقدی', cheque: 'چک', other: 'سایر روش‌ها' })[value] || 'روش ثبت‌شده'
  if (key === 'currency') return ({ IRR: 'ریال', USD: 'دلار', EUR: 'یورو' })[value] || 'واحد پول ثبت‌شده'
  if (key === 'workspace') return ({ business: 'کسب‌وکار', accounting: 'حسابداری', credit: 'اعتبار', procurement: 'خرید', catalog: 'فهرست کالاها', logistics: 'لجستیک', support: 'پشتیبانی', content_seo: 'محتوا و سئو' })[value] || 'فضای کاری ثبت‌شده'
  if (key === 'priority') return ({ low: 'کم', normal: 'عادی', high: 'زیاد', urgent: 'فوری' })[value] || 'اولویت ثبت‌شده'
  if (key === 'related_type') return ({ none: 'بدون ارتباط', order: 'سفارش', payment: 'پرداخت', rfq: 'درخواست استعلام', product: 'کالا', shipment: 'ارسال', content: 'محتوا' })[value] || 'نوع ارتباط ثبت‌شده'
  if (/(_at|date|time)$/.test(key)) return safeDate(value)
  const text = String(value)
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text) ? 'ثبت نشده' : text
}

function payloadMarkup(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return '<p>جزئیات بیشتری ثبت نشده است.</p>'
  const entries = Object.entries(payload)
  if (!entries.length) return '<p>جزئیات بیشتری ثبت نشده است.</p>'
  const lines = entries.map(([key, value]) => `${PAYLOAD_LABELS[key] || 'جزئیات'}: ${payloadValue(key, value)}`)
  return `<p class="assistant-payload">${esc(lines.join('\n'))}</p>`
}

function outputHtml(output, agents = []) {
  if (!output || typeof output !== 'object') return ''
  const grounding = { supported: 'متکی بر شواهد', insufficient_context: 'شواهد کافی نیست', general: 'راهنمای عمومی' }[output.grounding] || 'نوع پاسخ ثبت‌شده'
  const citations = Array.isArray(output.citations) ? output.citations : []
  const actions = Array.isArray(output.actions) ? output.actions : []
  const handoffAgent = agents.find(agent => agent.code === output.handoff?.agent)?.title || 'کارشناس پیشنهادی'
  return `<h3>${esc(output.summary || 'پاسخ دستیار')}</h3><p>${esc(output.answer || '')}</p>
    <div class="assistant-message-meta"><span class="assistant-tag">${esc(grounding)}</span><span class="assistant-tag">اطمینان: ${esc(faNumber((Number(output.confidence) || 0) * 100))}٪</span></div>
    ${output.handoff ? `<p>ارجاع پیشنهادی: <b>${esc(handoffAgent)}</b> — ${esc(output.handoff.reason)}</p>` : ''}
    ${citations.length ? `<div class="assistant-citations"><b>شواهد مورد استفاده</b><ul>${citations.map(citation => `<li>${esc(citation.document_title || citation.source_name || 'منبع مجاز')}${citation.excerpt ? ` — ${esc(citation.excerpt)}` : ''}</li>`).join('')}</ul></div>` : ''}
    ${actions.map(action => `<details class="assistant-action"><summary>اقدام پیشنهادی: ${esc(TOOL_LABELS[action.tool] || 'اقدام پیشنهادی')}</summary><p>${esc(action.summary)}</p>${payloadMarkup(action.payload)}</details>`).join('')}`
}

function approvalHtml(approval, busy) {
  const decisionButtons = approval.status === 'pending' ? `<label class="assistant-note">یادداشت تصمیم (حداقل ۵ نویسه)<textarea data-assistant-note maxlength="1000" aria-label="یادداشت تصمیم برای ${esc(TOOL_LABELS[approval.tool] || 'اقدام پیشنهادی')}"></textarea></label><div class="assistant-approval-actions"><button class="primary-button" type="button" data-assistant-decision="approve" data-id="${esc(approval.id)}" ${busy ? 'disabled' : ''}>تأیید انسانی</button><button class="secondary-button" type="button" data-assistant-decision="reject" data-id="${esc(approval.id)}" ${busy ? 'disabled' : ''}>رد اقدام</button></div>` : ''
  const executeButton = approval.status === 'approved' ? `<div class="assistant-approval-actions"><button class="primary-button" type="button" data-assistant-execute data-id="${esc(approval.id)}" ${busy ? 'disabled' : ''}>اجرای اقدام تأییدشده</button></div>` : ''
  return `<section class="assistant-approval" data-approval-id="${esc(approval.id)}"><div class="assistant-approval-head"><span>${esc(TOOL_LABELS[approval.tool] || 'اقدام پیشنهادی')}</span><span class="assistant-tag">${esc(statusLabel(approval.status))}</span></div><p>${esc(approval.summary)}</p>${payloadMarkup(approval.payload)}${approval.decision_note ? `<p>یادداشت تصمیم: ${esc(approval.decision_note)}</p>` : ''}${decisionButtons}${executeButton}<p>هیچ اقدام حساسی بدون تصمیم انسانی شما اجرا نمی‌شود.</p></section>`
}

export function mountAssistant(db, user, root, role, options = {}) {
  if (!root || typeof document === 'undefined') return { reload: async () => {}, destroy: () => {} }
  ensureStyles()
  const mountId = ++mountSequence
  root.dataset.assistantMount = String(mountId)
  const controller = new AbortController()
  const notify = options.toast || (() => {})
  const initialAgent = role === 'vendor_owner' || role === 'vendor_staff' ? 'seller' : role === 'qc' ? 'quality_compliance' : 'orchestrator'
  const state = {
    catalog: null, conversations: [], currentId: '', detail: null, agent: initialAgent,
    locale: 'fa', health: null, loading: true, busy: false, error: '', configError: '',
    loadSequence: 0, detailSequence: 0
  }
  const current = () => mountId === mountSequence && root.isConnected !== false
  const selectedAgent = () => state.catalog?.agents?.find(agent => agent.code === state.agent) || null
  const canSend = () => Boolean(state.currentId || selectedAgent()) && state.health?.provider_configured !== false && !state.loading && !state.busy && !state.configError

  const speechInput = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null
  const speechOutput = typeof window !== 'undefined' && 'speechSynthesis' in window
  const VOICE_LANG = { fa: 'fa-IR', ar: 'ar-SA', tr: 'tr-TR' }
  const VOICE_ERRORS = {
    'not-allowed': 'دسترسی به میکروفون داده نشد؛ از تنظیمات مرورگر اجازه بدهید.',
    'service-not-allowed': 'دسترسی به میکروفون داده نشد؛ از تنظیمات مرورگر اجازه بدهید.',
    'no-speech': 'صدایی شنیده نشد؛ دوباره تلاش کنید.',
    network: 'اتصال برای تشخیص گفتار برقرار نشد.',
    'audio-capture': 'میکروفونی در دسترس نیست.'
  }
  const voice = { recognition: null, listening: false, baseText: '', speaking: false, runId: '' }

  const voiceLang = locale => VOICE_LANG[normalizeLocale(locale)] || 'fa-IR'
  const voiceText = message => {
    if (!message) return ''
    const output = message.output
    if (output) return [output.summary, output.answer].filter(Boolean).join('. ')
    return message.content || ''
  }
  const lastAssistant = () => [...(state.detail?.messages || [])].reverse().find(message => message.role === 'assistant' && voiceText(message)) || null
  const messageByRun = runId => (state.detail?.messages || []).find(message => message.role === 'assistant' && message.run_id === runId)

  function stopSpeaking() {
    if (speechOutput) window.speechSynthesis.cancel()
    voice.speaking = false
    voice.runId = ''
    updateVoiceUi()
  }

  function speakText(text, lang) {
    if (!speechOutput) { notify('خواندن صوتی در این مرورگر پشتیبانی نمی‌شود.', 'warning'); return }
    const clean = String(text || '').replace(/\s+/g, ' ').trim()
    if (!clean) return
    window.speechSynthesis.cancel()
    const chunks = clean.match(/[^.!؟?\n]+[.!؟?]?/g)?.map(part => part.trim()).filter(Boolean) || [clean]
    const synth = window.speechSynthesis
    let picked = null
    try { picked = synth.getVoices().find(item => item.lang.replace('_', '-').startsWith(lang.slice(0, 2))) || null } catch { picked = null }
    const finish = () => { voice.speaking = false; voice.runId = ''; updateVoiceUi() }
    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk)
      utterance.lang = lang
      utterance.rate = 1
      if (picked) utterance.voice = picked
      if (index === chunks.length - 1) { utterance.onend = finish; utterance.onerror = finish }
      synth.speak(utterance)
    })
    voice.speaking = true
    updateVoiceUi()
  }

  function speakRun(runId) {
    const message = messageByRun(runId) || lastAssistant()
    if (!message) { notify('پاسخی برای خواندن ثبت نشده است.', 'warning'); return }
    voice.runId = message.run_id || ''
    speakText(voiceText(message), voiceLang(message.output?.locale || state.locale))
  }

  function readLastAnswer() {
    const message = lastAssistant()
    if (!message) { notify('هنوز پاسخ دستیاری ثبت نشده است.', 'warning'); return }
    voice.runId = message.run_id || ''
    speakText(voiceText(message), voiceLang(message.output?.locale || state.locale))
  }

  function updateVoiceUi() {
    if (!current()) return
    const mic = root.querySelector('[data-assistant-mic]')
    if (mic) {
      mic.setAttribute('aria-pressed', String(voice.listening))
      mic.textContent = voice.listening ? 'پایان ضبط' : 'ضبط صدا'
      mic.disabled = !canSend()
    }
    const stop = root.querySelector('[data-assistant-stop]')
    if (stop) stop.disabled = !voice.speaking
    const readBtn = root.querySelector('[data-assistant-readlast]')
    if (readBtn) readBtn.disabled = voice.speaking
    root.querySelectorAll('[data-assistant-speak]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(voice.speaking && btn.dataset.run === voice.runId))
    })
  }

  function setupRecognition() {
    if (!speechInput || voice.recognition) return
    const recognition = new speechInput()
    recognition.lang = 'fa-IR'
    recognition.continuous = false
    recognition.interimResults = true
    recognition.onresult = event => {
      let transcript = ''
      for (let i = 0; i < event.results.length; i += 1) transcript += event.results[i][0]?.transcript || ''
      const input = root.querySelector('[data-assistant-input]')
      if (input) input.value = `${voice.baseText ? `${voice.baseText} ` : ''}${transcript.trim()}`
    }
    recognition.onerror = event => {
      voice.listening = false
      updateVoiceUi()
      notify(VOICE_ERRORS[event.error] || 'تشخیص گفتار انجام نشد؛ دوباره تلاش کنید.', 'warning')
    }
    recognition.onend = () => { voice.listening = false; updateVoiceUi() }
    voice.recognition = recognition
  }

  function toggleMic() {
    if (!speechInput) { notify('گفتار به متن در این مرورگر پشتیبانی نمی‌شود.', 'warning'); return }
    setupRecognition()
    if (!voice.recognition) return
    if (voice.listening) { voice.recognition.stop(); voice.listening = false; updateVoiceUi(); return }
    if (!canSend()) return
    voice.baseText = root.querySelector('[data-assistant-input]')?.value.trim() || ''
    try { voice.recognition.start(); voice.listening = true; updateVoiceUi() } catch { voice.listening = false; updateVoiceUi() }
  }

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

  function render() {
    if (!current()) return
    try { gatewayBase() } catch (error) { state.configError = errorMessage(error) }
    const agents = state.catalog?.agents || []
    const conversations = state.catalog ? state.conversations : []
    const detail = state.detail
    const messages = detail?.messages || []
    const approvals = detail?.approvals || []
    const assistantMessages = new Set(messages.filter(message => message.role === 'assistant').map(message => message.run_id))
    const failedRuns = (detail?.runs || []).filter(run => ['failed', 'denied'].includes(run.status) && !assistantMessages.has(run.id))
    const agent = selectedAgent()
    const providerNotice = state.configError
      ? `<div class="sy-notice sy-notice-warning" role="status">${esc(state.configError)}</div>`
      : state.health?.provider_configured === false
        ? '<div class="sy-notice sy-notice-warning" role="status">گفتگو موقتاً غیرفعال است</div>'
        : state.health?.provider === 'local'
          ? '<div class="sy-notice sy-notice-info" role="status">در حال حاضر فقط خلاصه‌ای از شواهد مجاز نمایش داده می‌شود.</div>'
          : ''
    root.innerHTML = `<section class="assistant-page" dir="rtl" aria-labelledby="assistant-title-${mountId}">
      <header class="assistant-head"><p class="assistant-kicker">متالینو · دستیار هوشمند</p><h1 id="assistant-title-${mountId}">دستیار خرید و عملیات</h1><p>پاسخ‌ها از ابزارهای خواندن مجاز و اسناد قابل‌دسترس شما ساخته می‌شوند. قیمت، موجودی، پرداخت و وضعیت سفارش بدون اطلاعات ثبت‌شده حدس زده نمی‌شود.</p></header>
      <p class="assistant-scope">دسترسی کارشناس‌ها بر اساس مجوز این حساب تعیین می‌شود. ثبت استعلام، کار و انتشار محتوا فقط پیشنهاد است و تا تأیید انسانی شما اجرا نمی‌شود؛ تأیید پرداخت، تسویه، تغییر وضعیت و ارسال در اختیار دستیار نیست.</p>
      ${providerNotice}
      <div class="assistant-toolbar"><label>کارشناس<select data-assistant-agent ${state.currentId || state.loading ? 'disabled' : ''}>${agents.map(item => `<option value="${esc(item.code)}" ${item.code === state.agent ? 'selected' : ''}>${esc(item.title)}</option>`).join('')}</select></label><label>زبان پاسخ<select data-assistant-locale ${state.loading ? 'disabled' : ''}>${Object.entries(LOCALES).map(([code, label]) => `<option value="${code}" ${code === state.locale ? 'selected' : ''}>${label}</option>`).join('')}</select></label><div class="assistant-toolbar-actions"><button class="secondary-button" type="button" data-assistant-new ${state.busy ? 'disabled' : ''}>گفتگوی جدید</button><button class="secondary-button" type="button" data-assistant-refresh ${state.loading || state.busy ? 'disabled' : ''}>به‌روزرسانی</button></div></div>
      <p class="assistant-status" data-assistant-status role="status" aria-live="polite">${esc(state.error || (state.loading ? 'در حال خواندن فهرست کارشناس‌ها و گفتگوهای مجاز…' : state.currentId ? 'گفتگوی انتخاب‌شده دریافت شده است.' : 'برای شروع، کارشناس و زبان را انتخاب کنید.'))}</p>
      ${state.error ? `<div class="sy-notice sy-notice-error" role="alert">${esc(state.error)}</div>` : ''}
      <div class="assistant-workspace">
        <aside class="assistant-history"><h2>تاریخچهٔ گفتگوها</h2>${state.loading ? '<p class="assistant-status">در حال دریافت…</p>' : conversations.length ? `<ul class="assistant-history-list">${conversations.map(conversation => `<li><button class="assistant-history-button" type="button" data-assistant-conversation="${esc(conversation.id)}" aria-current="${conversation.id === state.currentId}"><b>${esc(conversation.title || 'گفتگوی بدون عنوان')}</b><small>${esc(safeDate(conversation.updated_at))}</small></button></li>`).join('')}</ul>` : '<div class="assistant-empty"><b>گفتگویی ثبت نشده است</b><p>اولین پیام شما یک گفتگوی ثبت‌شده و متعلق به همین حساب می‌سازد.</p></div>'}</aside>
        <main class="assistant-chat"><div class="assistant-chat-head"><div><b>${esc(agent?.title || 'کارشناس در دسترس')}</b><small>${esc(agent?.purpose || 'فهرست کارشناس‌ها هنوز دریافت نشده است.')}</small></div>${speechOutput ? `<div class="assistant-voice-controls"><button class="assistant-speak" type="button" data-assistant-readlast>خواندن پاسخ آخر</button><button class="assistant-speak" type="button" data-assistant-stop disabled>توقف خواندن</button></div>` : ''}</div>
          <div class="assistant-messages" data-assistant-messages aria-live="polite">${state.loading ? '<p class="assistant-status">در حال آماده‌سازی…</p>' : messages.length ? messages.map(message => `<article class="assistant-message ${message.role === 'user' ? 'user' : 'ai'}" lang="${esc(normalizeLocale(message.output?.locale || state.locale))}" dir="${localeDirection(message.output?.locale || state.locale)}">${message.role === 'assistant' && message.output ? outputHtml(message.output, state.catalog?.agents || []) : `<p>${esc(message.content)}</p>`}${message.role === 'assistant' ? approvals.filter(approval => approval.run_id === message.run_id).map(approval => approvalHtml(approval, state.busy)).join('') : ''}${message.role === 'assistant' && speechOutput ? `<button class="assistant-speak" type="button" data-assistant-speak data-run="${esc(message.run_id || '')}">خواندن صوتی</button>` : ''}</article>`).join('') + failedRuns.map(run => `<div class="assistant-run-error" role="alert">اجرای این پیام با وضعیت «${esc(statusLabel(run.status))}» ثبت شد.پاسخ دستیار ذخیره نشده است.</div>`).join('') : `<div class="assistant-empty"><b>سؤال خود را دربارهٔ کاتالوگ، استعلام یا سفارش مجاز بپرسید</b><p>دستیار فقط اطلاعات ثبت‌شده و مجاز حساب شما را می‌خواند. اگر شاهدی پیدا نشود، پاسخ قطعی نمی‌سازد.</p></div>`}</div>
          <form class="assistant-composer" data-assistant-form><label for="assistant-input-${mountId}">پیام شما</label><textarea id="assistant-input-${mountId}" data-assistant-input maxlength="12000" placeholder="مثلاً مشخصات و قیمت ثبت‌شدهٔ میلگرد را بررسی کن." ${!canSend() ? 'disabled' : ''}></textarea><div class="assistant-composer-bottom"><small>حداکثر ۱۲٬۰۰۰ نویسه؛ Enter برای خط جدید و ارسال با دکمه.</small><div class="assistant-voice-controls">${speechInput ? `<button class="secondary-button assistant-mic" type="button" data-assistant-mic aria-pressed="false" ${!canSend() ? 'disabled' : ''}>ضبط صدا</button>` : ''}<button class="primary-button" type="submit" ${!canSend() ? 'disabled' : ''}>${state.busy ? 'در حال پردازش…' : 'ارسال به دستیار'}</button></div></div></form>
        </main>
      </div>
    </section>`
    requestAnimationFrame(() => {
      const messagesNode = root.querySelector('[data-assistant-messages]')
      if (messagesNode) messagesNode.scrollTop = messagesNode.scrollHeight
      updateVoiceUi()
    })
  }

  async function loadHistory() {
    const result = await request('/ai/conversations?limit=20&offset=0')
    if (!current()) return
    state.conversations = Array.isArray(result.conversations) ? result.conversations : []
  }

  async function loadDetail(id = state.currentId) {
    if (!id) { state.detail = null; render(); return }
    const sequence = ++state.detailSequence
    const result = await request(`/ai/conversations/${encodeURIComponent(id)}`)
    if (!current() || sequence !== state.detailSequence) return
    state.currentId = id
    state.detail = result
    state.agent = result.conversation?.agent_code || state.agent
    const latestRun = result.runs?.[0]
    if (latestRun?.locale) state.locale = latestRun.locale
  }

  async function reload() {
    const sequence = ++state.loadSequence
    state.loading = true
    state.error = ''
    render()
    try {
      gatewayBase()
      const [catalog, history, health] = await Promise.all([
        request('/ai/catalog'),
        request('/ai/conversations?limit=20&offset=0'),
        request('/health').catch(() => null)
      ])
      if (!current() || sequence !== state.loadSequence) return
      state.catalog = catalog
      state.conversations = Array.isArray(history.conversations) ? history.conversations : []
      state.health = health
      const agents = Array.isArray(catalog.agents) ? catalog.agents : []
      if (!agents.some(agent => agent.code === state.agent)) state.agent = agents[0]?.code || ''
      if (state.currentId && !state.conversations.some(conversation => conversation.id === state.currentId)) state.currentId = ''
      if (!state.currentId && state.conversations[0]?.id) state.currentId = state.conversations[0].id
    } catch (error) {
      if (!current() || sequence !== state.loadSequence || error.name === 'AbortError') return
      state.error = errorMessage(error)
    } finally {
      if (current() && sequence === state.loadSequence) { state.loading = false; render() }
    }
    if (current() && state.currentId && !state.error) {
      try { await loadDetail(); if (current()) render() } catch (error) { if (current()) state.error = errorMessage(error); render() }
    }
  }

  async function openConversation(id) {
    if (!id || state.busy) return
    state.error = ''
    render()
    try { await loadDetail(id); await loadHistory() } catch (error) { if (current()) state.error = errorMessage(error) }
    if (current()) render()
  }

  async function send(message) {
    if (!canSend() || !message.trim()) return
    state.busy = true
    state.error = ''
    render()
    try {
      const result = await request('/ai/chat', { method: 'POST', body: {
        agent: state.agent, locale: state.locale, message: message.trim(),
        idempotency_key: `ai-${crypto.randomUUID()}`,
        ...(state.currentId ? { conversation_id: state.currentId } : {})
      } })
      if (!current()) return
      state.currentId = result.conversation_id || state.currentId
      state.agent = result.agent_code || state.agent
      await loadDetail(state.currentId)
      await loadHistory()
      notify('پاسخ و تاریخچه دریافت شد.', 'success')
    } catch (error) {
      if (current() && error.name !== 'AbortError') state.error = errorMessage(error)
    } finally {
      if (current()) { state.busy = false; render() }
    }
  }

  async function decide(id, decision) {
    const note = root.querySelector(`[data-approval-id="${CSS.escape(id)}"] [data-assistant-note]`)?.value.trim() || ''
    if (note.length < 5 || note.length > 1000) { notify('یادداشت تصمیم باید بین ۵ تا ۱۰۰۰ نویسه باشد.', 'error'); return }
    state.busy = true
    state.error = ''
    render()
    try {
      await request(`/ai/approvals/${encodeURIComponent(id)}/decision`, { method: 'POST', body: { decision, note } })
      await loadDetail()
      await loadHistory()
      notify(decision === 'approve' ? 'اقدام تأیید شد؛ اجرا همچنان نیازمند دکمهٔ جداگانه است.' : 'اقدام رد شد و اجرای آن مسدود است.', decision === 'approve' ? 'success' : 'warning')
    } catch (error) { if (current()) state.error = errorMessage(error) }
    finally { if (current()) { state.busy = false; render() } }
  }

  async function execute(id) {
    state.busy = true
    state.error = ''
    render()
    try {
      await request(`/ai/approvals/${encodeURIComponent(id)}/execute`, { method: 'POST' })
      await loadDetail()
      await loadHistory()
      notify('اقدام تأییدشده اجرا و در سابقه ثبت شد.', 'success')
    } catch (error) { if (current()) state.error = errorMessage(error) }
    finally { if (current()) { state.busy = false; render() } }
  }

  root.addEventListener('submit', event => {
    if (event.target.matches('[data-assistant-form]')) {
      event.preventDefault()
      void send(root.querySelector('[data-assistant-input]')?.value || '')
    }
  })
  root.addEventListener('change', event => {
    if (event.target.matches('[data-assistant-agent]') && !state.currentId) { state.agent = event.target.value; render() }
    else if (event.target.matches('[data-assistant-locale]')) { state.locale = event.target.value }
  })
  root.addEventListener('click', async event => {
    const conversation = event.target.closest('[data-assistant-conversation]')
    if (conversation) { await openConversation(conversation.dataset.assistantConversation); return }
    const decision = event.target.closest('[data-assistant-decision]')
    if (decision && !decision.disabled) { await decide(decision.dataset.id, decision.dataset.assistantDecision); return }
    const executeButton = event.target.closest('[data-assistant-execute]')
    if (executeButton && !executeButton.disabled) { await execute(executeButton.dataset.id); return }
    const mic = event.target.closest('[data-assistant-mic]')
    if (mic && !mic.disabled) { toggleMic(); return }
    const stopButton = event.target.closest('[data-assistant-stop]')
    if (stopButton && !stopButton.disabled) { stopSpeaking(); return }
    const readButton = event.target.closest('[data-assistant-readlast]')
    if (readButton && !readButton.disabled) { readLastAnswer(); return }
    const speakButton = event.target.closest('[data-assistant-speak]')
    if (speakButton) { speakRun(speakButton.dataset.run); return }
    const button = event.target.closest('[data-assistant-new],[data-assistant-refresh]')
    if (!button || button.disabled) return
    if (button.hasAttribute('data-assistant-new')) {
      state.currentId = ''
      state.detail = null
      state.error = ''
      render()
    } else await reload()
  })

  render()
  void reload()
  return {
    reload,
    destroy: () => {
      ++mountSequence
      controller.abort()
      try { voice.recognition?.abort?.() } catch { /* ignore */ }
      if (speechOutput) window.speechSynthesis.cancel()
      voice.listening = false
      voice.speaking = false
      delete root.dataset.assistantMount
    }
  }
}
