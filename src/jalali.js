// Jalali (Persian) date picker shared across the app.
// Value contract: the hidden input keeps the machine value used by existing
// code — 'YYYY-MM-DD' for dates and 'YYYY-MM-DDTHH:mm' for datetimes.
import { esc } from './uiKit.js'

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
const WEEKDAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']
const DAY = 86400000

const latin = value => String(value ?? '')
  .replace(/[۰-۹]/g, d => String(PERSIAN_DIGITS.indexOf(d)))
  .replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)))
const fa = value => String(value).replace(/\d/g, d => PERSIAN_DIGITS[Number(d)])
const pad2 = n => String(n).padStart(2, '0')

const formatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' })

function jparts(date) {
  const out = {}
  for (const part of formatter.formatToParts(date)) {
    if (part.type === 'year' || part.type === 'month' || part.type === 'day') out[part.type] = Number(latin(part.value).replace(/\D/g, ''))
  }
  return out
}

function toUtcDate(y, m, d) {
  if (!(y >= 1200 && y <= 1600 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null
  const guess = Date.UTC(y + 621, m + 1, d)
  for (let offset = -70; offset <= 70; offset++) {
    const candidate = new Date(guess + offset * DAY)
    const p = jparts(candidate)
    if (p.year === y && p.month === m && p.day === d) return candidate
  }
  return null
}

function monthDays(y, m) {
  const start = toUtcDate(y, m, 1)
  const next = toUtcDate(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, 1)
  if (!start || !next) return 0
  return Math.round((next.getTime() - start.getTime()) / DAY)
}

function todayParts() {
  const n = new Date()
  const p = jparts(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())))
  return { y: p.year, m: p.month, d: p.day }
}

export function isoToJalaliText(value, mode = 'date') {
  const s = String(value ?? '')
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return ''
  let y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)), d = Number(s.slice(8, 10))
  let hh = 0, mm = 0
  if (mode === 'datetime') {
    const zoned = s.length > 16 || /([Zz]|[+-]\d{2}:?\d{2})$/.test(s)
    if (zoned) {
      const parsed = new Date(s)
      if (!Number.isNaN(parsed.getTime())) {
        y = parsed.getFullYear(); m = parsed.getMonth() + 1; d = parsed.getDate()
        hh = parsed.getHours(); mm = parsed.getMinutes()
      }
    } else {
      const time = s.slice(11, 16)
      if (/^\d{2}:\d{2}$/.test(time)) { hh = Number(time.slice(0, 2)); mm = Number(time.slice(3, 5)) }
    }
  }
  const p = jparts(new Date(Date.UTC(y, m - 1, d)))
  let text = `${fa(p.year)}/${fa(pad2(p.month))}/${fa(pad2(p.day))}`
  if (mode === 'datetime') text += ` ${fa(pad2(hh))}:${fa(pad2(mm))}`
  return text
}

export function jalaliTextToIso(text, mode = 'date') {
  const t = latin(text).trim().replace(/[٫]/g, '.').replace(/\s+/g, ' ')
  const match = t.match(/^(\d{4})[/\-](\d{1,2})[/\-](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/)
  if (!match) return ''
  const y = Number(match[1]), m = Number(match[2]), d = Number(match[3])
  const date = toUtcDate(y, m, d)
  if (!date || d > monthDays(y, m)) return ''
  const iso = date.toISOString().slice(0, 10)
  if (mode !== 'datetime') return iso
  const hh = match[4] != null ? Number(match[4]) : 9
  const mm = match[5] != null ? Number(match[5]) : 0
  if (hh > 23 || mm > 59) return ''
  return `${iso}T${pad2(hh)}:${pad2(mm)}`
}

function hiddenParts(wrapper) {
  const value = wrapper.querySelector('input[type="hidden"]')?.value || ''
  const s = String(value)
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return null
  let y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)), d = Number(s.slice(8, 10))
  let hh = 9, mm = 0
  if (s.length > 16 || /([Zz]|[+-]\d{2}:?\d{2})$/.test(s)) {
    const parsed = new Date(s)
    if (!Number.isNaN(parsed.getTime())) {
      y = parsed.getFullYear(); m = parsed.getMonth() + 1; d = parsed.getDate()
      hh = parsed.getHours(); mm = parsed.getMinutes()
    }
  } else {
    const time = s.slice(11, 16)
    if (/^\d{2}:\d{2}$/.test(time)) { hh = Number(time.slice(0, 2)); mm = Number(time.slice(3, 5)) }
  }
  const p = jparts(new Date(Date.UTC(y, m - 1, d)))
  return { iso: new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10), y: p.year, m: p.month, d: p.day, hh, mm }
}

function field(mode, id, value, opts = {}) {
  const attrs = [
    id ? `id="${esc(id)}"` : '',
    opts.name ? `name="${esc(opts.name)}"` : '',
    opts.attrs || ''
  ].filter(Boolean).join(' ')
  return `<span class="jp" data-jp data-mode="${mode}"${opts.max ? ` data-max="${esc(opts.max)}"` : ''}>
    <input type="hidden" ${attrs} value="${esc(value || '')}">
    <input class="jp-text" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" value="${esc(isoToJalaliText(value, mode))}" placeholder="${mode === 'datetime' ? '۱۴۰۵/۰۹/۰۹ ۱۳:۳۰' : '۱۴۰۵/۰۹/۰۹'}" ${opts.required ? 'required' : ''} aria-label="${mode === 'datetime' ? 'تاریخ و ساعت شمسی' : 'تاریخ شمسی'}">
    <button type="button" class="jp-btn" aria-label="انتخاب از تقویم" aria-haspopup="dialog" aria-expanded="false">▦</button>
  </span>`
}

export const jpDate = (id, value = '', opts = {}) => field('date', id, value, opts)
export const jpDateTime = (id, value = '', opts = {}) => field('datetime', id, value, opts)

const CSS = `
.jp{display:inline-flex;align-items:stretch;gap:.25rem;width:100%;position:relative}
.jp .jp-text{flex:1 1 auto;min-width:0;direction:ltr;text-align:right}
.jp .jp-btn{flex:0 0 auto;min-width:2.3rem;border:1px solid var(--color-line,#d8d2c4);background:var(--color-paper-2,#f3efe6);border-radius:.55rem;cursor:pointer;font-size:1rem;line-height:1;color:var(--color-forest-800,#2e5f47);min-height:2.2rem}
.jp .jp-btn:hover{background:var(--color-forest-100,#e6efe8)}
.jp .jp-text[aria-invalid="true"]{border-color:#b23b2e}
.jp-pop{position:fixed;z-index:100000;width:18rem;max-width:calc(100vw - 1rem);background:var(--t-surface,#fff);border:1px solid var(--color-line,#d8d2c4);border-radius:1rem;box-shadow:0 18px 50px rgba(0,0,0,.18);padding:.7rem;direction:rtl;font-size:.72rem;color:var(--color-ink,#222)}
.jp-pop header{display:flex;align-items:center;justify-content:space-between;gap:.3rem;margin-bottom:.45rem}
.jp-pop header b{font-size:.8rem;color:var(--color-forest-900,#234)}
.jp-pop header button{border:1px solid var(--color-line,#d8d2c4);background:var(--color-paper-2,#f3efe6);border-radius:.5rem;min-width:1.9rem;height:1.9rem;cursor:pointer;font-size:.9rem;color:inherit}
.jp-pop .jp-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:.18rem}
.jp-pop .jp-wd{text-align:center;color:var(--color-mute,#777);font-size:.62rem;padding:.15rem 0}
.jp-pop .jp-day{aspect-ratio:1;border:none;background:transparent;border-radius:.5rem;cursor:pointer;font-size:.72rem;color:inherit;padding:0}
.jp-pop .jp-day:hover{background:var(--color-forest-100,#e6efe8)}
.jp-pop .jp-day.is-sel{background:var(--color-forest-700,#2e5f47);color:#fff;font-weight:800}
.jp-pop .jp-day.is-today{outline:1px dashed var(--color-forest-600,#3f7a5c)}
.jp-pop .jp-day:disabled{opacity:.35;cursor:not-allowed}
.jp-pop .jp-foot{display:flex;flex-wrap:wrap;gap:.35rem;margin-top:.55rem;align-items:center}
.jp-pop .jp-foot button{border:1px solid var(--color-line,#d8d2c4);background:var(--color-paper-2,#f3efe6);border-radius:.5rem;padding:.3rem .6rem;cursor:pointer;font-size:.68rem;color:inherit}
.jp-pop .jp-foot button.jp-primary{background:var(--color-forest-700,#2e5f47);color:#fff;border-color:transparent}
.jp-pop .jp-time{display:flex;gap:.3rem;align-items:center;margin-top:.5rem;color:var(--color-mute,#777)}
.jp-pop .jp-time input{width:3.2rem;text-align:center;direction:ltr}
`

let ready = false

function injectStyles() {
  if (!document.getElementById('jp-styles')) {
    const style = document.createElement('style')
    style.id = 'jp-styles'
    style.textContent = CSS
    ;(document.head || document.documentElement).appendChild(style)
  }
}

function commit(wrapper, iso) {
  const hidden = wrapper.querySelector('input[type="hidden"]')
  const text = wrapper.querySelector('.jp-text')
  if (!hidden) return
  hidden.value = iso
  if (text) {
    text.value = isoToJalaliText(iso, wrapper.dataset.mode || 'date')
    text.removeAttribute('aria-invalid')
    text.setCustomValidity('')
  }
  hidden.dispatchEvent(new Event('input', { bubbles: true }))
  hidden.dispatchEvent(new Event('change', { bubbles: true }))
}

function selectedIso(wrapper) {
  const p = hiddenParts(wrapper)
  return p ? p.iso : ''
}

function closePopover() {
  const pop = document.getElementById('jp-pop')
  if (pop) pop.remove()
  document.querySelectorAll('.jp-btn[aria-expanded="true"]').forEach(btn => btn.setAttribute('aria-expanded', 'false'))
}

function positionPopover(pop, trigger) {
  const rect = trigger.getBoundingClientRect()
  const width = pop.offsetWidth || 288
  const height = pop.offsetHeight || 320
  let left = rect.left
  if (left + width > window.innerWidth - 8) left = window.innerWidth - width - 8
  if (left < 8) left = 8
  let top = rect.bottom + 6
  if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6)
  pop.style.left = `${Math.round(left)}px`
  pop.style.top = `${Math.round(top)}px`
}

function buildPopover(wrapper, trigger, view) {
  closePopover()
  const mode = wrapper.dataset.mode || 'date'
  const max = wrapper.dataset.max || ''
  const isoSel = selectedIso(wrapper)
  const today = todayParts()
  const total = monthDays(view.y, view.m)
  const first = toUtcDate(view.y, view.m, 1)
  const lead = first ? (first.getUTCDay() + 1) % 7 : 0
  const parts = hiddenParts(wrapper)
  const hour = parts ? parts.hh : 9
  const minute = parts ? parts.mm : 0
  const cells = []
  for (let i = 0; i < lead; i++) cells.push('<span></span>')
  for (let d = 1; d <= total; d++) {
    const iso = first ? new Date(first.getTime() + (d - 1) * DAY).toISOString().slice(0, 10) : ''
    const disabled = max && iso > max
    const classes = ['jp-day']
    if (iso === isoSel) classes.push('is-sel')
    if (today.y === view.y && today.m === view.m && today.d === d) classes.push('is-today')
    cells.push(`<button type="button" class="${classes.join(' ')}" data-jp-day="${iso}"${disabled ? ' disabled' : ''}>${fa(d)}</button>`)
  }
  const pop = document.createElement('div')
  pop.id = 'jp-pop'
  pop.className = 'jp-pop'
  pop.setAttribute('role', 'dialog')
  pop.setAttribute('aria-label', 'تقویم شمسی')
  pop.innerHTML = `<header>
      <button type="button" data-jp-nav="-1" aria-label="ماه قبل">›</button>
      <b>${MONTHS[view.m - 1]} ${fa(view.y)}</b>
      <button type="button" data-jp-nav="1" aria-label="ماه بعد">‹</button>
    </header>
    <div class="jp-grid">${WEEKDAYS.map(w => `<span class="jp-wd">${w}</span>`).join('')}${cells.join('')}</div>
    ${mode === 'datetime' ? `<div class="jp-time"><span>ساعت</span><input type="number" min="0" max="23" value="${pad2(hour)}" data-jp-hour><span>:</span><input type="number" min="0" max="59" value="${pad2(minute)}" data-jp-minute></div>` : ''}
    <div class="jp-foot">
      <button type="button" data-jp-today>امروز</button>
      <button type="button" data-jp-clear>پاک کردن</button>
      ${mode === 'datetime' ? '<button type="button" class="jp-primary" data-jp-done>ثبت</button>' : ''}
    </div>`
  document.body.appendChild(pop)
  positionPopover(pop, trigger)
  trigger.setAttribute('aria-expanded', 'true')
  const timeValue = () => {
    const h = Math.min(23, Math.max(0, Number(latin(pop.querySelector('[data-jp-hour]')?.value || hour)) || 0))
    const m = Math.min(59, Math.max(0, Number(latin(pop.querySelector('[data-jp-minute]')?.value || minute)) || 0))
    return `${pad2(h)}:${pad2(m)}`
  }
  pop.addEventListener('click', (event) => {
    event.stopPropagation()
    const nav = event.target.closest('[data-jp-nav]')
    if (nav) {
      const step = Number(nav.dataset.jpNav)
      let m = view.m + step, y = view.y
      if (m < 1) { m = 12; y-- } else if (m > 12) { m = 1; y++ }
      return buildPopover(wrapper, trigger, { y, m })
    }
    const day = event.target.closest('[data-jp-day]')
    if (day && !day.disabled) {
      const iso = day.dataset.jpDay
      if (mode === 'datetime') {
        commit(wrapper, `${iso}T${timeValue()}`)
        view = { ...view }
        const p = hiddenParts(wrapper)
        return buildPopover(wrapper, trigger, { y: p?.y || view.y, m: p?.m || view.m })
      }
      commit(wrapper, iso)
      return closePopover()
    }
    if (event.target.closest('[data-jp-today]')) {
      const t = todayParts()
      const date = toUtcDate(t.y, t.m, t.d)
      const iso = date.toISOString().slice(0, 10)
      if (mode === 'datetime') {
        commit(wrapper, `${iso}T${timeValue()}`)
        return buildPopover(wrapper, trigger, { y: t.y, m: t.m })
      }
      commit(wrapper, iso)
      return closePopover()
    }
    if (event.target.closest('[data-jp-clear]')) {
      commit(wrapper, '')
      return closePopover()
    }
    if (event.target.closest('[data-jp-done]')) return closePopover()
  })
  pop.addEventListener('change', (event) => {
    event.stopPropagation()
    if (!event.target.closest('[data-jp-hour],[data-jp-minute]')) return
    const base = selectedIso(wrapper) || toUtcDate(today.y, today.m, today.d).toISOString().slice(0, 10)
    commit(wrapper, `${base}T${timeValue()}`)
  })
}

function onDocumentClick(event) {
  const trigger = event.target.closest('.jp-btn')
  if (trigger) {
    event.preventDefault()
    const wrapper = trigger.closest('[data-jp]')
    if (!wrapper) return
    const parts = hiddenParts(wrapper)
    const today = todayParts()
    buildPopover(wrapper, trigger, { y: parts?.y || today.y, m: parts?.m || today.m })
    return
  }
  const pop = document.getElementById('jp-pop')
  if (!pop) return
  if (!pop.contains(event.target)) closePopover()
}

function onDocumentInput(event) {
  const text = event.target.closest('.jp-text')
  if (!text) return
  const wrapper = text.closest('[data-jp]')
  if (!wrapper) return
  const iso = jalaliTextToIso(text.value, wrapper.dataset.mode || 'date')
  const hidden = wrapper.querySelector('input[type="hidden"]')
  if (iso) {
    hidden.value = iso
    text.removeAttribute('aria-invalid')
    text.setCustomValidity('')
    hidden.dispatchEvent(new Event('input', { bubbles: true }))
    hidden.dispatchEvent(new Event('change', { bubbles: true }))
  } else {
    hidden.value = ''
    if (text.value.trim()) {
      text.setAttribute('aria-invalid', 'true')
      text.setCustomValidity('تاریخ شمسی معتبر نیست.')
    } else {
      text.removeAttribute('aria-invalid')
      text.setCustomValidity('')
    }
  }
}

function onDocumentBlur(event) {
  const text = event.target.closest?.('.jp-text')
  if (!text) return
  const wrapper = text.closest('[data-jp]')
  if (!wrapper) return
  const iso = jalaliTextToIso(text.value, wrapper.dataset.mode || 'date')
  if (!iso && text.value.trim()) text.value = isoToJalaliText(wrapper.querySelector('input[type="hidden"]')?.value || '', wrapper.dataset.mode || 'date')
}

export function initJalaliPickers() {
  if (ready || typeof document === 'undefined') return
  ready = true
  injectStyles()
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('input', onDocumentInput)
  document.addEventListener('focusout', onDocumentBlur)
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closePopover() })
  window.addEventListener('scroll', closePopover, true)
  window.addEventListener('resize', closePopover)
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initJalaliPickers, { once: true })
  else initJalaliPickers()
}
