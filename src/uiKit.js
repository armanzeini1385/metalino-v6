export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))

export const faNumber = value => new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(Number(value || 0))
export const faDate = value => value ? new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'ثبت نشده'
export const faDigits = value => String(value ?? '').replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[digit])
export const unitLabel = value => {
  const key = String(value ?? '').trim().toLowerCase()
  const labels = { kg: 'کیلوگرم', ton: 'تن', t: 'تن', m: 'متر', meter: 'متر', m2: 'مترمربع', 'm²': 'مترمربع', m3: 'مترمکعب', 'm³': 'مترمکعب', pcs: 'عدد', pc: 'عدد', ea: 'عدد', number: 'عدد', set: 'ست', bundle: 'دسته', sheet: 'ورق', piece: 'شاخه' }
  return labels[key] || (/^[\u0600-\u06FF]+$/.test(key) ? key : 'واحد نامشخص')
}

const latinDigits = value => String(value ?? '')
  .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
const twoDigits = value => String(value).padStart(2, '0')
const persianCalendar = 'fa-IR-u-ca-persian'
const localDateFormatter = new Intl.DateTimeFormat(persianCalendar, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
const utcDateFormatter = new Intl.DateTimeFormat(persianCalendar, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' })
const dateParts = (date, formatter) => Object.fromEntries(formatter.formatToParts(date).map(part => [part.type, part.value]))

export function persianDateTimeValue(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = dateParts(date, localDateFormatter)
  return `${faDigits(parts.year)}/${faDigits(twoDigits(latinDigits(parts.month)))}/${faDigits(twoDigits(latinDigits(parts.day)))} ${faDigits(twoDigits(latinDigits(parts.hour)))}:${faDigits(twoDigits(latinDigits(parts.minute)))}`
}

function persianNewYear(year) {
  for (let offset = -2; offset <= 2; offset++) {
    const date = new Date(Date.UTC(year + 621, 2, 21 + offset))
    const parts = dateParts(date, utcDateFormatter)
    if (Number(latinDigits(parts.year)) === year && Number(latinDigits(parts.month)) === 1 && Number(latinDigits(parts.day)) === 1) return date
  }
  return null
}

export function parsePersianDateTime(value) {
  const text = latinDigits(value).trim().replace(/[–—]/g, '-').replace(/\s+/g, ' ')
  const match = text.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/)
  if (!match) return null
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3])
  const hour = Number(match[4] || 0), minute = Number(match[5] || 0)
  if (year < 1000 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59) return null
  const start = persianNewYear(year), next = persianNewYear(year + 1)
  if (!start || !next) return null
  const yearDays = Math.round((next.getTime() - start.getTime()) / 86400000)
  const monthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, yearDays - 336]
  if (day > monthLengths[month - 1]) return null
  const offset = monthLengths.slice(0, month - 1).reduce((sum, length) => sum + length, 0) + day - 1
  const target = new Date(start.getTime() + offset * 86400000)
  return new Date(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate(), hour, minute, 0, 0)
}

export const errorText = error => {
  const message = String(error?.message || error || '')
  if (/row-level security|permission denied|violates row-level|forbidden|access denied|not authorized|not allowed|\b403\b|دسترسی|مجوز|اجازه/i.test(message)) return 'دسترسی این حساب برای این عملیات مجاز نیست.'
  if (/jwt|invalid api key|invalid login credentials|\b401\b|unauthorized|نشست.*معتبر/i.test(message)) return 'برای ادامهٔ کار، لطفاً دوباره وارد حساب شوید.'
  if (/failed to fetch|fetch failed|networkerror|network request failed|timeout|timed out|service unavailable|\b50[234]\b/i.test(message)) return 'ارتباط برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.'
  if (/human review.*translated commercial content|translation.*review.*required/i.test(message)) return 'برای تأیید محتوای ترجمه‌شده، بازبینی انسانی الزامی است.'
  return 'درخواست انجام نشد. لطفاً دوباره تلاش کنید.'
}

export function notice(message, tone = 'info') {
  const tones = { info: 'sy-notice-info', success: 'sy-notice-success', warning: 'sy-notice-warning', error: 'sy-notice-error' }
  return `<div class="sy-notice ${tones[tone] || tones.info}" role="${tone === 'error' ? 'alert' : 'status'}">${esc(message)}</div>`
}

export function setMessage(root, selector, message, tone = 'info') {
  const target = root.querySelector(selector)
  if (target) target.innerHTML = notice(message, tone)
}

export function toast(message, tone = 'success') {
  document.dispatchEvent(new CustomEvent('sazeyar:toast', { detail: { message: String(message), tone } }))
}

export function loading(text = 'در حال دریافت اطلاعات…') {
  return `<div class="sy-loading" role="status"><span class="sy-spinner" aria-hidden="true"></span><span>${esc(text)}</span></div>`
}

export function emptyState(title, description = '', action = '') {
  return `<div class="sy-empty"><span class="sy-empty-mark" aria-hidden="true">م</span><h3>${esc(title)}</h3>${description ? `<p>${esc(description)}</p>` : ''}${action}</div>`
}

let dialogSequence = 0
function dialogBase({ title, description, content, confirmText = 'تأیید', cancelText = 'انصراف', danger = false, submitLabel }) {
  const id = `sy-dialog-${++dialogSequence}`
  const previousFocus = document.activeElement
  const backdrop = document.createElement('div')
  backdrop.className = 'sy-dialog-backdrop'
  backdrop.innerHTML = `<section class="sy-dialog" role="dialog" aria-modal="true" aria-labelledby="${id}-title" aria-describedby="${id}-description">
    <button class="sy-dialog-close" type="button" aria-label="بستن">×</button>
    <div class="sy-dialog-head"><span class="eyebrow">متالینو</span><h2 id="${id}-title">${esc(title)}</h2>${description ? `<p id="${id}-description">${esc(description)}</p>` : ''}</div>
    <form class="sy-dialog-form">${content}<div class="sy-dialog-actions"><button class="primary-button ${danger ? 'sy-danger-button' : ''}" type="submit">${esc(submitLabel || confirmText)}</button><button class="secondary-button" type="button" data-cancel>${esc(cancelText)}</button></div></form>
  </section>`
  document.body.appendChild(backdrop)
  document.body.style.overflow = 'hidden'

  return new Promise(resolve => {
    let settled = false
    const close = value => {
      if (settled) return
      settled = true
      backdrop.remove()
      document.body.style.overflow = ''
      document.removeEventListener('keydown', onKey)
      previousFocus?.focus?.()
      resolve(value)
    }
    const onKey = event => {
      if (event.key === 'Escape') close(null)
      if (event.key !== 'Tab') return
      const focusable = [...backdrop.querySelectorAll('button, input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled)
      const first = focusable[0], last = focusable.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    backdrop.querySelector('.sy-dialog-close').onclick = () => close(null)
    backdrop.querySelector('[data-cancel]').onclick = () => close(null)
    backdrop.onclick = event => { if (event.target === backdrop) close(null) }
    backdrop.querySelector('form').onsubmit = event => {
      event.preventDefault()
      const values = Object.fromEntries(new FormData(event.currentTarget))
      close(values)
    }
    document.addEventListener('keydown', onKey)
    requestAnimationFrame(() => backdrop.querySelector('input:not([type="hidden"]), select, textarea, button')?.focus())
  })
}

export function promptDialog(title, fields = [], options = {}) {
  const content = fields.map(field => {
    const value = field.value == null ? '' : String(field.value)
    const common = `name="${esc(field.name)}" ${field.required ? 'required' : ''} ${field.min != null ? `min="${esc(field.min)}"` : ''} ${field.max != null ? `max="${esc(field.max)}"` : ''} ${field.step != null ? `step="${esc(field.step)}"` : ''} ${field.minlength != null ? `minlength="${esc(field.minlength)}"` : ''} ${field.pattern != null ? `pattern="${esc(field.pattern)}"` : ''}`
    const control = field.html
      ? field.html
      : field.type === 'textarea'
      ? `<textarea ${common} placeholder="${esc(field.placeholder || '')}" maxlength="${esc(field.maxlength || 2000)}">${esc(value)}</textarea>`
      : field.type === 'select'
        ? `<select ${common}>${(field.options || []).map(option => `<option value="${esc(option.value)}" ${String(option.value) === value ? 'selected' : ''}>${esc(option.label)}</option>`).join('')}</select>`
        : `<input ${common} type="${esc(field.type || 'text')}" value="${esc(value)}" placeholder="${esc(field.placeholder || '')}" autocomplete="${esc(field.autocomplete || 'off')}" ${field.maxlength != null ? `maxlength="${esc(field.maxlength)}"` : ''} ${field.inputmode ? `inputmode="${esc(field.inputmode)}"` : ''}>`
    return `<label>${esc(field.label)}${control}${field.hint ? `<small>${esc(field.hint)}</small>` : ''}</label>`
  }).join('')
  return dialogBase({ title, description: options.description, content, confirmText: options.confirmText || 'ذخیره', cancelText: options.cancelText || 'انصراف', submitLabel: options.submitLabel })
}

export function confirmDialog(title, description = '', options = {}) {
  return dialogBase({ title, description, content: '', confirmText: options.confirmText || 'تأیید و ادامه', cancelText: options.cancelText || 'انصراف', danger: options.danger !== false, submitLabel: options.submitLabel }).then(values => values !== null)
}
