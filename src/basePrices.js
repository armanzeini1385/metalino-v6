import { logEvent } from './localEvents.js'

export const BASE_OVERRIDES_KEY = 'metalino.pricing.baseOverrides'
export const PRICE_APPLY_ROLES = Object.freeze(['admin', 'super_admin', 'office_agent'])

export function canApplyPriceChange(role) {
  return PRICE_APPLY_ROLES.includes(role)
}

function readOverrides(storage) {
  if (!storage) return {}
  try { const raw = storage.getItem(BASE_OVERRIDES_KEY); const obj = raw ? JSON.parse(raw) : {}; return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {} } catch { return {} }
}

export function loadBaseOverrides(storage) {
  return readOverrides(storage)
}

export function getBasePriceOverride(storage, sku) {
  if (!storage || !sku) return null
  return readOverrides(storage)[String(sku)] || null
}

/** قیمت پایهٔ جاری: آخرین قیمت تأییدشدهٔ دستی/آهن‌پرایس روی قیمت اصلی کاتالوگ. */
export function resolveBasePrice(item, storage) {
  if (!item) return null
  const original = item.indexPrice != null ? item.indexPrice : item.price
  if (storage) {
    const ov = readOverrides(storage)[String(item.sku || item.id || '')]
    if (ov && Number.isFinite(Number(ov.price))) return Number(ov.price)
  }
  return original == null || !Number.isFinite(Number(original)) ? null : Number(original)
}

export function applyBasePriceRows(storage, rows, { source = 'اصلاح قیمت', role, actor = '', meta = {} } = {}) {
  if (!canApplyPriceChange(role)) {
    const error = new Error('ثبت قیمت فقط برای کارمند اداری یا نقش‌های مدیریتی مجاز است.')
    error.code = 'forbidden'
    throw error
  }
  const list = Array.isArray(rows) ? rows : []
  const accepted = list.filter(r => r && r.sku && Number.isFinite(Number(r.price)) && Number(r.price) > 0)
  if (!accepted.length) return { applied: 0, items: [] }
  const overrides = readOverrides(storage)
  const at = new Date().toISOString()
  const items = accepted.map(r => {
    const sku = String(r.sku)
    const prev = overrides[sku]?.price ?? (r.previousPrice != null && Number.isFinite(Number(r.previousPrice)) ? Number(r.previousPrice) : null)
    const entry = {
      sku,
      price: Math.round(Number(r.price)),
      previousPrice: prev,
      source: String(source),
      at,
      by: String(actor || role || ''),
      meta: { ...meta, ...(r.meta || {}) }
    }
    overrides[sku] = entry
    return entry
  })
  try { storage.setItem(BASE_OVERRIDES_KEY, JSON.stringify(overrides)) } catch { /* ignore */ }
  logEvent(storage, 'pricing.base_prices_applied', { source, count: items.length, skus: items.map(i => i.sku) }, actor || role)
  return { applied: items.length, items }
}
