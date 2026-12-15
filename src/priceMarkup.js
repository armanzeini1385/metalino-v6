import { logEvent } from './localEvents.js'

export const MARKUP_KEY = 'metalino.pricing.markup'
export const MARKUP_HISTORY_KEY = 'metalino.pricing.markup.history'
export const MARKUP_ROLES = Object.freeze(['admin', 'super_admin'])
export const DEFAULT_MARKUP = Object.freeze({ percent: 0, enabled: false, updatedAt: null, updatedBy: '' })

export function canManageMarkup(role) {
  return MARKUP_ROLES.includes(role)
}

function readJson(storage, key, fallback) {
  if (!storage) return fallback
  try { const raw = storage.getItem(key); return raw ? JSON.parse(raw) : fallback } catch { return fallback }
}

function writeJson(storage, key, value) {
  if (!storage) return
  try { storage.setItem(key, JSON.stringify(value)) } catch { /* ignore */ }
}

export function isValidPercent(value) {
  const n = Number(value)
  return Number.isFinite(n) && n >= -90 && n <= 500
}

export function loadMarkup(storage) {
  const raw = readJson(storage, MARKUP_KEY, null)
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_MARKUP }
  const percent = Number(raw.percent)
  return {
    percent: Number.isFinite(percent) && isValidPercent(percent) ? percent : 0,
    enabled: Boolean(raw.enabled),
    updatedAt: raw.updatedAt || null,
    updatedBy: String(raw.updatedBy || '')
  }
}

export function loadMarkupHistory(storage) {
  const list = readJson(storage, MARKUP_HISTORY_KEY, [])
  return Array.isArray(list) ? list : []
}

/** قیمت مؤثر = قیمت پایه × (۱ + درصد/۱۰۰). قیمت پایه هرگز تغییر نمی‌کند. */
export function applyMarkup(basePrice, markup = DEFAULT_MARKUP) {
  if (basePrice == null || !Number.isFinite(Number(basePrice))) return null
  const base = Number(basePrice)
  const m = markup && typeof markup === 'object' ? markup : DEFAULT_MARKUP
  const percent = Number(m.percent)
  if (!m.enabled || !Number.isFinite(percent) || percent === 0) return base
  return Math.round(base * (1 + percent / 100))
}

export function effectivePrice(basePrice, storage, markupOverride) {
  const markup = markupOverride || loadMarkup(storage)
  return applyMarkup(basePrice, markup)
}

export function previewMarkup(storage, { percent, enabled = true } = {}) {
  const base = loadMarkup(storage)
  const nextPercent = percent == null ? base.percent : Number(percent)
  if (!isValidPercent(nextPercent)) throw new Error('درصد باید عددی بین منفی ۹۰ تا ۵۰۰ باشد.')
  const next = { ...base, percent: nextPercent, enabled: Boolean(enabled) }
  return { before: base, after: next, sampleBase: 100000, sampleResult: applyMarkup(100000, next) }
}

export function saveMarkup(storage, { percent, enabled = true, role, actor = '' } = {}) {
  if (!canManageMarkup(role)) {
    const error = new Error('تغییر ضریب قیمت فقط برای نقش‌های مدیریتی مجاز است.')
    error.code = 'forbidden'
    throw error
  }
  const nextPercent = percent == null ? loadMarkup(storage).percent : Number(percent)
  if (!isValidPercent(nextPercent)) throw new Error('درصد باید عددی بین منفی ۹۰ تا ۵۰۰ باشد.')
  const before = loadMarkup(storage)
  const after = {
    percent: nextPercent,
    enabled: Boolean(enabled),
    updatedAt: new Date().toISOString(),
    updatedBy: String(actor || role || '')
  }
  writeJson(storage, MARKUP_KEY, after)
  const history = loadMarkupHistory(storage)
  const entry = {
    id: 'mk-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    before,
    after,
    percent: nextPercent,
    enabled: after.enabled,
    role: String(role || ''),
    actor: String(actor || role || ''),
    at: after.updatedAt
  }
  history.unshift(entry)
  writeJson(storage, MARKUP_HISTORY_KEY, history.slice(0, 200))
  logEvent(storage, 'pricing.markup_changed', { percent: nextPercent, enabled: after.enabled, previousPercent: before.percent, previousEnabled: before.enabled }, actor || role)
  return after
}

export function toggleMarkup(storage, enabled, { role, actor = '' } = {}) {
  const current = loadMarkup(storage)
  return saveMarkup(storage, { percent: current.percent, enabled, role, actor })
}

export function resetMarkup(storage, { role, actor = '' } = {}) {
  return saveMarkup(storage, { percent: 0, enabled: false, role, actor })
}

export function markupLabel(markup = DEFAULT_MARKUP) {
  if (!markup.enabled || !markup.percent) return 'بدون ضریب درصدی'
  const sign = markup.percent > 0 ? '+' : ''
  return `${sign}${markup.percent}٪ ${markup.percent > 0 ? 'افزایش' : 'کاهش'}`
}
