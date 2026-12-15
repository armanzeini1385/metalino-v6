import { answerBuyerQuestion, BUYER_GUIDE_SOURCE_LABEL } from '../src/buyerGuide.js'
import { buildProformaDraft } from '../src/preinvoiceAssistant.js'
import { assistantForRole } from '../src/accountAssistant.js'
import { publicSecretStatus } from './local-secrets.mjs'

export const LOCAL_ASSISTANT_DEFAULT_PORT = 8790

function validBaseUrl(baseUrl) {
  try {
    const url = new URL(String(baseUrl || ''))
    if (!['https:', 'http:'].includes(url.protocol)) return null
    if (url.protocol === 'http:' && !['127.0.0.1', 'localhost', '::1'].includes(url.hostname)) return null
    return url
  } catch { return null }
}

async function callLlm({ secrets, fetchImpl = fetch, timeoutMs = 20000, system, user, maxTokens = 700 }) {
  const values = secrets?.values || {}
  const base = validBaseUrl(values.AI_BASE_URL)
  if (!secrets?.configured || !base || !values.AI_API_KEY) {
    const error = new Error('کلید مدل زبانی تنظیم نشده است.')
    error.code = 'not_configured'
    throw error
  }
  const url = values.AI_BASE_URL.replace(/\/+$/, '') + '/chat/completions'
  const model = values.AI_MODEL || 'gpt-4o-mini'
  let response
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${values.AI_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      }),
      signal: AbortSignal.timeout(timeoutMs)
    })
  } catch {
    const error = new Error('ارتباط با سرویس مدل زبانی برقرار نشد.')
    error.code = 'provider_unreachable'
    throw error
  }
  if (!response.ok) {
    const error = new Error('سرویس مدل زبانی پاسخ معتبر نداد.')
    error.code = 'provider_error'
    throw error
  }
  const data = await response.json()
  const text = data?.choices?.[0]?.message?.content
  if (!text || typeof text !== 'string' || !text.trim()) {
    const error = new Error('پاسخ مدل زبانی خالی بود.')
    error.code = 'provider_empty'
    throw error
  }
  return { text: text.trim(), model: data?.model || model }
}

function cleanLlmText(text) {
  return String(text || '').replace(/\s+\n/g, '\n').trim().slice(0, 4000)
}

/**
 * سرویس محلی دستیار: ابتدا موتور قاعده‌محور، و در صورت وجود کلید معتبر، بازنویسی پاسخ
 * فقط بر اساس همان شواهد فهرست. در هر خطا به موتور قاعده‌محور برمی‌گردد و کار می‌خوابد.
 */
export function createAssistantCore({ secrets, fetchImpl = fetch, timeoutMs = 20000 } = {}) {
  const status = () => {
    const pub = publicSecretStatus(secrets)
    return {
      mode: pub.configured ? 'llm' : 'rules',
      llmReady: pub.configured,
      reason: pub.configured ? '' : (pub.hasApiKey ? 'نشانی سرویس مدل تنظیم نشده است' : 'کلید مدل زبانی تنظیم نشده است'),
      secrets: pub,
      service: 'دستیار محلی متالینو'
    }
  }

  async function buyerGuide(payload = {}) {
    const rule = answerBuyerQuestion(payload.question, Array.isArray(payload.catalog) ? payload.catalog : [])
    const base = { mode: 'rules', ...rule }
    if (!secrets?.configured) return { ...base, fallbackReason: 'not_configured' }
    if (!rule.found) return base
    try {
      const evidence = rule.evidence.map((e, i) => `${i + 1}) ${e.name} | کارخانه: ${e.factory || '—'} | سایز: ${e.size || '—'} | دسته: ${e.category || '—'} | کد: ${e.sku || '—'} | قیمت ثبت‌شده: ${e.priceLabel}`).join('\n')
      const { text, model } = await callLlm({
        secrets, fetchImpl, timeoutMs,
        system: 'تو راهنمای خریدار سایت متالینو هستی. فقط و فقط از روی فهرست ارائه‌شده پاسخ بده. هیچ قیمت، فروشنده، کالا یا عددی از خودت نساز. اگر کالایی در فهرست نیست صادقانه بگو پیدا نکردم. برای سایز و سازه هیچ عدد مهندسی نده و بگو متره و نقشه لازم است. پاسخ را فارسی، کوتاه، محترمانه و راست‌به‌چپ بنویس و در ابتدای آن بنویس: «فقط بر اساس فهرست کالای متالینو:».',
        user: `پرسش بازدیدکننده: ${String(payload.question || '').slice(0, 500)}\n\nفهرست موارد تأییدشده (تنها منبع مجاز):\n${evidence}\n\nراه ثبت درخواست: ${rule.suggestion}`
      })
      return {
        ...base,
        mode: 'llm',
        model,
        rulesAnswer: rule.answer,
        answer: cleanLlmText(text),
        sourceLabel: BUYER_GUIDE_SOURCE_LABEL
      }
    } catch (e) {
      return { ...base, fallbackReason: e?.code || 'provider_error', fallbackNote: 'پاسخ با موتور قاعده‌محور محلی داده شد.' }
    }
  }

  async function proformaDraft(payload = {}) {
    const draft = buildProformaDraft(payload.request || {}, Array.isArray(payload.catalog) ? payload.catalog : [], { storage: null, now: payload.now ? new Date(payload.now) : new Date() })
    const base = { mode: 'rules', draft }
    if (!secrets?.configured) return { ...base, fallbackReason: 'not_configured' }
    try {
      const { text, model } = await callLlm({
        secrets, fetchImpl, timeoutMs,
        system: 'تو دستیار پیش‌فاکتور متالینو هستی. فقط متن پیام مشتری را بر اساس دادهٔ دقیق پیش‌نویس بازنویسی کن. هیچ قیمت، جمع، تعداد یا کالایی را تغییر نده و اضافه نکن. اقلام نیازمند استعلام قیمت را حتماً با همان برچسب ذکر کن. پاسخ فارسی و کوتاه باشد.',
        user: `پیش‌نویس:\n${draft.customerMessage}`,
        maxTokens: 600
      })
      return { ...base, mode: 'llm', model, rulesMessage: draft.customerMessage, draft: { ...draft, customerMessage: cleanLlmText(text) } }
    } catch (e) {
      return { ...base, fallbackReason: e?.code || 'provider_error', fallbackNote: 'پیش‌نویس با موتور قاعده‌محور محلی ساخته شد.' }
    }
  }

  async function accountProfile(payload = {}) {
    const profile = assistantForRole(payload.role)
    return { mode: 'rules', profile }
  }

  async function handle(kind, payload = {}) {
    if (kind === 'health') return status()
    if (kind === 'buyer_guide') return buyerGuide(payload)
    if (kind === 'proforma_draft') return proformaDraft(payload)
    if (kind === 'account_profile') return accountProfile(payload)
    const error = new Error('درخواست ناشناخته است.')
    error.code = 'unknown_kind'
    throw error
  }

  return { status, handle, buyerGuide, proformaDraft, accountProfile }
}
