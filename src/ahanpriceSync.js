import { normalizeFa, shortProductName, cleanUnit, compactFa, matchCatalogItem } from './catalogMatch.js'
import { resolveBasePrice, applyBasePriceRows, canApplyPriceChange } from './basePrices.js'
import { logEvent } from './localEvents.js'

export const AHAN_PENDING_KEY = 'metalino.ahanprice.pending'
export const AHAN_HISTORY_KEY = 'metalino.ahanprice.history'
export const AHAN_DIFF_REVIEW_LIMIT = 0.3
export const AHAN_SOURCE_URL = 'https://ahanprice.com/'
export const AHAN_STATUS_LABELS = Object.freeze({ ok: 'سالم', review: 'نیازمند بررسی', error: 'خطا' })

function resolveRef(arr, value, depth = 0) {
  if (depth > 8) return value
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < arr.length) {
    const target = arr[value]
    if (target == null || ['string', 'number', 'boolean'].includes(typeof target)) return target
    if (typeof target === 'object') return resolveRef(arr, target, depth + 1)
    return target
  }
  if (Array.isArray(value)) return value.map(v => resolveRef(arr, v, depth + 1))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = resolveRef(arr, v, depth + 1)
    return out
  }
  return value
}

function extractPayload(html) {
  const text = String(html || '')
  const m = text.match(/<script[^>]*id=["']__NUXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)
  if (!m) return null
  try {
    const arr = JSON.parse(m[1])
    return Array.isArray(arr) ? arr : null
  } catch { return null }
}

/** خواندن محصولات از payload ناکست آهن‌پرایس (ساختار واقعی صفحه‌های دسته). */
export function extractProductsFromNuxt(payload) {
  if (!Array.isArray(payload)) return []
  const products = []
  for (let i = 0; i < payload.length; i++) {
    const raw = payload[i]
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const keys = Object.keys(raw)
    if (!keys.includes('title') || !keys.includes('price') || !keys.includes('factory')) continue
    if (!raw.price || typeof raw.price !== 'object' || Array.isArray(raw.price)) continue
    const obj = resolveRef(payload, raw)
    const priceObj = obj.price
    if (!priceObj || typeof priceObj !== 'object') continue
    const amount = Number(priceObj.amount)
    const title = String(obj.title || '').trim()
    if (!title) continue
    products.push({
      title,
      name: shortProductName(title),
      factory: String(obj.factory || '').trim(),
      size: String(obj.size || '').trim(),
      unit: cleanUnit(obj.unit || ''),
      weight: obj.weight == null ? '' : String(obj.weight),
      standard: obj.standard == null ? '' : String(obj.standard),
      priceRial: Number.isFinite(amount) && amount > 0 ? amount : NaN,
      price: Number.isFinite(amount) && amount > 0 ? Math.round(amount / 10) : NaN,
      fluctuationRial: Number.isFinite(Number(priceObj.fluctuation)) ? Number(priceObj.fluctuation) : 0,
      date: String(priceObj.date || ''),
      code: obj.code == null ? '' : String(obj.code)
    })
  }
  return products
}

function stripTags(s) {
  return String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#47;/g, '/').replace(/\s+/g, ' ').trim()
}

/** پشتیبان: خواندن جدول‌های HTML اگر ساختار payload عوض شد. */
export function extractProductsFromTables(html) {
  const out = []
  const tables = String(html || '').match(/<table[\s\S]*?<\/table>/gi) || []
  for (const table of tables) {
    const trs = table.match(/<tr[\s\S]*?<\/tr>/gi) || []
    if (trs.length < 2) continue
    const headers = (trs[0].match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || []).map(stripTags)
    const idx = key => headers.findIndex(h => key.test(h))
    const iTitle = idx(/نام|کالا|محصول/)
    const iPrice = idx(/قیمت/)
    const iFactory = idx(/کارخانه|برند|تولید/)
    const iUnit = idx(/واحد/)
    if (iTitle < 0 || iPrice < 0) continue
    for (const tr of trs.slice(1)) {
      const cells = (tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || []).map(stripTags)
      const title = cells[iTitle] || ''
      const priceText = cells[iPrice] || ''
      // قیمت جدول‌ها ممکن است با جداکنندهٔ هزار یا «تومان/ریال» باشد؛ ریال به تومان تبدیل می‌شود.
      const digits = priceText.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^0-9]/g, '')
      const isRial = /ریال/.test(priceText)
      const amount = digits ? Number(digits) : NaN
      const price = Number.isFinite(amount) && amount > 0 ? (isRial ? Math.round(amount / 10) : amount) : NaN
      if (!title) continue
      out.push({
        title, name: shortProductName(title),
        factory: iFactory >= 0 ? cells[iFactory] || '' : '',
        size: '',
        unit: iUnit >= 0 ? cleanUnit(cells[iUnit] || '') : '',
        weight: '', standard: '',
        priceRial: Number.isFinite(price) ? price * 10 : NaN,
        price,
        fluctuationRial: 0, date: '', code: ''
      })
    }
  }
  return out
}

/** استخراج محصولات از HTML؛ اگر ساختار عوض شده باشد خطای صریح برمی‌گردد. */
export function parseAhanHtml(html) {
  const payload = extractPayload(html)
  let products = payload ? extractProductsFromNuxt(payload) : []
  let via = payload ? 'nuxt' : ''
  if (!products.length) {
    products = extractProductsFromTables(html)
    via = products.length ? 'table' : ''
  }
  if (!products.length) {
    return {
      ok: false, products: [], via,
      error: payload
        ? 'ساختار صفحهٔ آهن‌پرایس تغییر کرده یا ردیف قیمتی در صفحه پیدا نشد.'
        : 'دادهٔ قیمت (بستهٔ ناکست یا جدول) در صفحهٔ آهن‌پرایس پیدا نشد؛ احتمالاً ساختار سایت عوض شده است.'
    }
  }
  return { ok: true, products, via, error: '' }
}

function formatPercent(n) { return Math.round(Math.abs(n) * 100) + '٪' }

/**
 * ارزیابی ردیف‌های آهن‌پرایس در برابر کاتالوگ.
 * قیمت سایت به تومان تبدیل شده است (ریال ÷ ۱۰).
 */
export function evaluateAhanProducts(products, catalog = [], { storage = null } = {}) {
  const list = Array.isArray(products) ? products : []
  const seen = new Map()
  const rows = list.map((raw, index) => {
    const errors = []
    const reviews = []
    const name = shortProductName(raw.name || raw.title || '')
    const matched = matchCatalogItem({
      name, factory: raw.factory || '', size: raw.size || ''
    }, catalog)
    const item = matched.item
    if (!item) errors.push('کالای ناشناس؛ در فهرست کالا پیدا نشد')
    const price = Number(raw.price)
    if (!Number.isFinite(price) || price <= 0) errors.push('قیمت نامعتبر یا صفر')
    const dupKey = item ? 'sku:' + String(item.sku || item.id) : [compactFa(raw.factory), compactFa(raw.size), compactFa(name)].join('|')
    if (seen.has(dupKey)) errors.push(`ردیف تکراری؛ مانند ردیف ${seen.get(dupKey)}`)
    else seen.set(dupKey, index + 1)
    let currentPrice = null
    let diffRatio = null
    if (item && Number.isFinite(price) && price > 0) {
      const base = resolveBasePrice(item, storage)
      currentPrice = base != null && Number.isFinite(Number(base)) ? Number(base) : null
      if (currentPrice && currentPrice > 0) {
        diffRatio = (price - currentPrice) / currentPrice
        if (Math.abs(diffRatio) > AHAN_DIFF_REVIEW_LIMIT) reviews.push(`اختلاف ${formatPercent(diffRatio)} با قیمت فعلی (بیش از ۳۰٪)`)
      }
      const catalogUnit = cleanUnit(item.unit || '')
      const siteUnit = cleanUnit(raw.unit || '')
      if (siteUnit && catalogUnit && siteUnit !== catalogUnit) reviews.push(`واحد ناهمخوان: سایت «${siteUnit}» در برابر کالای «${catalogUnit}»`)
    }
    const status = errors.length ? 'error' : reviews.length ? 'review' : 'ok'
    return {
      index: index + 1,
      sku: item ? String(item.sku || item.id) : '',
      productName: item ? String(item.fullName || item.name) : name,
      siteTitle: String(raw.title || name),
      factory: String(raw.factory || item?.factory || ''),
      size: String(raw.size || ''),
      unit: String(raw.unit || ''),
      price: Number.isFinite(price) && price > 0 ? Math.round(price) : 0,
      priceRial: raw.priceRial,
      currentPrice,
      diffRatio,
      diffPercent: diffRatio == null ? null : Math.round(diffRatio * 1000) / 10,
      fluctuationRial: Number(raw.fluctuationRial) || 0,
      date: String(raw.date || ''),
      matchType: matched.matchType,
      status,
      statusLabel: AHAN_STATUS_LABELS[status],
      reason: errors.concat(reviews).join('؛ '),
      reasons: errors.concat(reviews)
    }
  })
  const summary = {
    total: rows.length,
    ok: rows.filter(r => r.status === 'ok').length,
    review: rows.filter(r => r.status === 'review').length,
    error: rows.filter(r => r.status === 'error').length
  }
  return { rows, summary }
}

export function createAhanReport({ pages = [], parsedPages = [], catalog = [], storage = null, fetchedAt = new Date().toISOString(), errors = [] } = {}) {
  const allProducts = []
  const pageErrors = [...errors]
  parsedPages.forEach((p, i) => {
    const pageUrl = pages[i] || ''
    if (!p || !p.ok) { pageErrors.push({ url: pageUrl, error: p?.error || 'صفحه خوانده نشد' }); return }
    for (const product of p.products) allProducts.push({ ...product, pageUrl })
  })
  const evaluation = evaluateAhanProducts(allProducts, catalog, { storage })
  return {
    id: 'ahan-' + Date.now().toString(36),
    source: 'آهن‌پرایس',
    sourceUrl: AHAN_SOURCE_URL,
    fetchedAt,
    pages: pages.length,
    pageErrors,
    ...evaluation,
    error: pageErrors.length ? pageErrors.map(e => `${e.url}: ${e.error}`).join(' | ') : ''
  }
}

export function saveAhanPending(storage, report) {
  if (!storage || !report) return null
  try { storage.setItem(AHAN_PENDING_KEY, JSON.stringify(report)) } catch { /* ignore */ }
  logEvent(storage, 'ahanprice.sync_parsed', {
    pages: report.pages, ok: report.summary?.ok, review: report.summary?.review, error: report.summary?.error, pageErrors: report.pageErrors?.length || 0
  }, 'همگام‌ساز آهن‌پرایس')
  return report
}

export function loadAhanPending(storage) {
  if (!storage) return null
  try { const raw = storage.getItem(AHAN_PENDING_KEY); return raw ? JSON.parse(raw) : null } catch { return null }
}

export function loadAhanHistory(storage) {
  if (!storage) return []
  try { const raw = storage.getItem(AHAN_HISTORY_KEY); const list = raw ? JSON.parse(raw) : []; return Array.isArray(list) ? list : [] } catch { return [] }
}

/** فقط ردیف‌های سالم پس از تأیید کارمند ثبت می‌شوند؛ قیمت قبلی نگه داشته می‌شود. */
export function applyAhanApproved(storage, reportOrPayload, { role, actor = '' } = {}) {
  if (!canApplyPriceChange(role)) {
    const error = new Error('ثبت قیمت آهن‌پرایس فقط برای کارمند اداری یا نقش‌های مدیریتی مجاز است.')
    error.code = 'forbidden'
    throw error
  }
  const report = reportOrPayload?.report || reportOrPayload
  const rows = Array.isArray(report?.rows) ? report.rows : []
  const okRows = rows.filter(r => r.status === 'ok' && r.sku && r.price > 0).map(r => ({
    sku: r.sku, price: r.price, previousPrice: r.currentPrice,
    meta: { siteTitle: r.siteTitle, date: r.date, fluctuationRial: r.fluctuationRial, productName: r.productName }
  }))
  const skipped = rows.filter(r => r.status !== 'ok').map(r => ({ index: r.index, sku: r.sku, productName: r.productName, status: r.status, reason: r.reason }))
  const applied = applyBasePriceRows(storage, okRows, { source: 'همگام‌ساز آهن‌پرایس', role, actor, meta: { reportId: report?.id || '' } })
  const entry = {
    id: 'ahanh-' + Date.now().toString(36),
    reportId: report?.id || '',
    at: new Date().toISOString(),
    role, actor: actor || role,
    appliedCount: applied.applied,
    skippedCount: skipped.length,
    pageErrors: report?.pageErrors || [],
    applied: applied.items,
    skipped
  }
  const history = loadAhanHistory(storage)
  history.unshift(entry)
  try { storage.setItem(AHAN_HISTORY_KEY, JSON.stringify(history.slice(0, 100))) } catch { /* ignore */ }
  try { storage.setItem(AHAN_PENDING_KEY, JSON.stringify({ ...report, appliedAt: entry.at, appliedBy: entry.actor, appliedCount: applied.applied })) } catch { /* ignore */ }
  logEvent(storage, 'ahanprice.sync_applied', { applied: applied.applied, skipped: skipped.length, reportId: report?.id || '' }, actor || role)
  return { applied: applied.applied, skipped: skipped.length, items: applied.items, skippedRows: skipped, entry }
}
