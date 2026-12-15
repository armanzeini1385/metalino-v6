import { logEvent } from './localEvents.js'
import { normalizeFa, compactFa, cleanUnit, parseNumber } from './catalogMatch.js'

export const CLEAN_OVERRIDES_KEY = 'metalino.catalog.cleanOverrides'
export const CLEAN_ROLES = Object.freeze(['admin', 'super_admin', 'office_agent'])
export const VALID_UNITS = Object.freeze(['تن', 'کیلوگرم', 'شاخه', 'متر', 'برگ', 'عدد', 'قطعه', 'بسته'])

function suggestText(value) {
  const original = String(value == null ? '' : value)
  const fixed = original
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ۀ/g, 'ه').replace(/ة/g, 'ه')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return fixed
}

function detectScriptProblem(s) {
  const original = String(s == null ? '' : s)
  if (original !== original.trim() || /\s{2,}/.test(original)) return 'فاصله‌گذاری نامنظم'
  if (/[يكۀة]/.test(original)) return 'حروف عربی به‌جای فارسی'
  if (/[\u064B-\u065F\u0670\u0640]/.test(original)) return 'اعراب یا کشیدگی اضافه'
  if (original.includes('\u200c')) return 'نیم‌فاصلهٔ غیراستاندارد'
  return ''
}

export function loadCleanOverrides(storage) {
  if (!storage) return {}
  try { const raw = storage.getItem(CLEAN_OVERRIDES_KEY); const obj = raw ? JSON.parse(raw) : {}; return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {} } catch { return {} }
}

/**
 * بازرسی فهرست کالا: غلط املایی/فاصله، واحد نامعتبر، قیمت نامعتبر و ردیف تکراری.
 * هیچ قیمتی حدس زده نمی‌شود؛ برای قیمت فقط پیشنهاد «بررسی دستی / استعلام» داده می‌شود.
 */
export function auditCatalog(catalog = []) {
  const list = Array.isArray(catalog) ? catalog : []
  const issues = []
  const seenKeys = new Map()
  list.forEach((item, index) => {
    const sku = String(item?.sku || item?.id || '')
    const name = String(item?.name || '')
    const label = String(item?.fullName || name || sku)
    const push = (field, code, severity, message, current, suggestion) => {
      issues.push({ index: index + 1, sku, productName: label, field, code, severity, message, current, suggestion })
    }
    for (const [field, value] of [['name', item?.name], ['factory', item?.factory], ['size', item?.size], ['category', item?.category]]) {
      const raw = String(value == null ? '' : value)
      const fixed = suggestText(raw)
      const problem = detectScriptProblem(raw)
      if (problem && fixed && fixed !== raw) {
        push(field, 'text', 'fixable', `${problem} در «${field === 'name' ? 'نام کالا' : field === 'factory' ? 'کارخانه' : field === 'size' ? 'سایز' : 'دسته'}»`, raw, fixed)
      } else if (!raw && (field === 'name' || field === 'factory')) {
        push(field, 'missing', 'review', `${field === 'name' ? 'نام کالا' : 'کارخانه'} خالی است`, raw, '')
      }
    }
    const unitRaw = String(item?.unit == null ? '' : item.unit)
    const unitFixed = cleanUnit(unitRaw)
    if (!unitRaw.trim()) {
      push('unit', 'unit_missing', 'review', 'واحد کالا ثبت نشده است', unitRaw, 'تن')
    } else if (!VALID_UNITS.includes(unitFixed) || unitFixed !== unitRaw) {
      push('unit', 'unit_invalid', VALID_UNITS.includes(unitFixed) ? 'fixable' : 'review', `واحد «${unitRaw}» استاندارد نیست`, unitRaw, unitFixed || unitRaw)
    }
    const price = item?.price
    const priceNum = price == null || price === '' ? NaN : Number(price)
    if (price == null || price === '') {
      push('price', 'price_missing', 'review', 'قیمت ثبت نشده است؛ نیازمند استعلام قیمت', price == null ? '' : String(price), 'بررسی دستی / استعلام قیمت (قیمت حدس زده نمی‌شود)')
    } else if (!Number.isFinite(priceNum) || priceNum <= 0) {
      push('price', 'price_invalid', 'review', 'قیمت نامعتبر یا صفر است', String(price), 'قیمت معتبر باید عددی بزرگ‌تر از صفر باشد؛ بررسی دستی لازم است')
    }
    const dupKey = [compactFa(item?.name), compactFa(item?.factory), compactFa(item?.size)].join('|')
    if (dupKey.replace(/\|/g, '').length && dupKey.split('|').some(x => x)) {
      if (seenKeys.has(dupKey)) {
        push('row', 'duplicate', 'review', `ردیف تکراری؛ مانند ردیف ${seenKeys.get(dupKey)}`, name, 'حذف یا ادغام ردیف تکراری پس از بررسی')
      } else {
        seenKeys.set(dupKey, index + 1)
      }
    }
  })
  const summary = {
    total: list.length,
    clean: list.length - new Set(issues.map(i => i.index)).size,
    issues: issues.length,
    fixable: issues.filter(i => i.severity === 'fixable').length,
    review: issues.filter(i => i.severity === 'review').length,
    byCode: issues.reduce((acc, i) => { acc[i.code] = (acc[i.code] || 0) + 1; return acc }, {})
  }
  return { rows: issues, issues, summary }
}

export function canApplyClean(role) {
  return CLEAN_ROLES.includes(role)
}

/** اعمال اصلاحات متنی/واحدی پیشنهادی پس از تأیید؛ قیمت‌ها هرگز خودکار تغییر نمی‌کنند. */
export function applyCleanSuggestions(storage, audit, { role, actor = '', codes = ['text', 'unit', 'unit_invalid', 'missing', 'unit_missing'] } = {}) {
  if (!canApplyClean(role)) {
    const error = new Error('اعمال اصلاحات فهرست کالا فقط برای کارمند اداری یا نقش‌های مدیریتی مجاز است.')
    error.code = 'forbidden'
    throw error
  }
  const issues = Array.isArray(audit?.issues) ? audit.issues : (Array.isArray(audit?.rows) ? audit.rows : [])
  const allowed = new Set(codes)
  const overrides = loadCleanOverrides(storage)
  const applied = []
  const skipped = []
  for (const issue of issues) {
    if (issue.code === 'price' || issue.code === 'price_invalid' || issue.code === 'price_missing' || issue.code === 'duplicate') {
      skipped.push({ sku: issue.sku, code: issue.code, reason: 'نیازمند بررسی دستی؛ خودکار اعمال نمی‌شود' })
      continue
    }
    if (!allowed.has(issue.code)) { skipped.push({ sku: issue.sku, code: issue.code, reason: 'در دستهٔ انتخابی نیست' }); continue }
    if (!issue.suggestion) { skipped.push({ sku: issue.sku, code: issue.code, reason: 'پیشنهاد خالی است' }); continue }
    const key = issue.sku || ('row-' + issue.index)
    overrides[key] = { ...(overrides[key] || {}), [issue.field]: issue.suggestion }
    applied.push({ sku: issue.sku, field: issue.field, from: issue.current, to: issue.suggestion, code: issue.code })
  }
  try { storage?.setItem(CLEAN_OVERRIDES_KEY, JSON.stringify(overrides)) } catch { /* ignore */ }
  logEvent(storage, 'catalog.clean_applied', { applied: applied.length, skipped: skipped.length, fields: applied.map(a => a.sku + '.' + a.field) }, actor || role)
  return { applied: applied.length, items: applied, skippedCount: skipped.length, skipped }
}

export function applyCleanOverrides(catalog = [], storage) {
  const overrides = loadCleanOverrides(storage)
  return (Array.isArray(catalog) ? catalog : []).map(item => {
    const ov = overrides[String(item.sku || item.id || '')]
    return ov ? { ...item, ...ov } : item
  })
}

export { normalizeFa, parseNumber }
