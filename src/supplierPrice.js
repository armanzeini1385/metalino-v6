import {
  TOMAN_PER_RIAL, RIAL_RE, TOMAN_RE, normalizeFa, shortProductName, cleanUnit,
  parseNumber, toLatinDigits, priceToToman, matchCatalogItem
} from './catalogMatch.js'
import { resolveBasePrice, applyBasePriceRows, canApplyPriceChange } from './basePrices.js'
import { logEvent } from './localEvents.js'

export const SUPPLIER_REVIEW_KEY = 'metalino.supplier.price.review'
export const SUPPLIER_HISTORY_KEY = 'metalino.supplier.price.history'
export const PRICE_DIFF_REVIEW_LIMIT = 0.3
export const SUPPLIER_STATUS_LABELS = Object.freeze({ ok: 'سالم', review: 'نیازمند بررسی', error: 'خطا' })

function splitCsvLine(line, delimiter) {
  const cells = []
  let cell = '', quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"') { if (line[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === delimiter) { cells.push(cell); cell = '' } else cell += ch
  }
  cells.push(cell)
  return cells.map(c => c.trim())
}

function headerMap(cells) {
  const map = {}
  cells.forEach((cell, index) => {
    const h = normalizeFa(cell)
    if (/^(sku|code|کد|کد کالا|شناسه)$/.test(h)) map.sku = index
    else if (/^(name|product|عنوان|نام|نام کالا|شرح)$/.test(h)) map.name = index
    else if (/^(price|قیمت|قیمت واحد|مبلغ)$/.test(h)) map.price = index
    else if (/^(unit|واحد)$/.test(h)) map.unit = index
    else if (/^(currency|ارز|واحد پول)$/.test(h)) map.currency = index
    else if (/^(factory|brand|کارخانه|برند)$/.test(h)) map.factory = index
    else if (/^(size|سایز|اندازه)$/.test(h)) map.size = index
  })
  return map
}

export function parseSupplierPriceFile(text) {
  const raw = String(text == null ? '' : text).replace(/^\uFEFF/, '')
  const lines = raw.split(/\r?\n/)
  const rows = []
  let map = null
  let delimiter = ','
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim()) continue
    const delim = line.includes('\t') ? '\t' : line.includes(';') && !line.includes(',') ? ';' : ','
    const cells = splitCsvLine(line, delim)
    if (!map) {
      const h = headerMap(cells)
      if (h.price != null && (h.sku != null || h.name != null)) {
        map = h
        delimiter = delim
        continue
      }
      // بدون سرستون: کد کالا، قیمت، واحد، نام
      map = { sku: 0, price: 1, unit: 2, name: 3 }
      delimiter = delim
    }
    const pick = key => (map[key] != null && cells[map[key]] != null ? cells[map[key]] : '')
    const sku = pick('sku').toUpperCase()
    const name = pick('name')
    const priceRaw = pick('price')
    const unitRaw = pick('unit')
    const currencyRaw = pick('currency')
    const unit = cleanUnit(unitRaw)
    // «ریال» یا «تومان» می‌تواند در ستون واحد، ارز یا خود قیمت آمده باشد؛ واحد کالا از برچسب ارز جدا می‌شود.
    const priceCurrency = RIAL_RE.test(priceRaw) ? 'ریال' : TOMAN_RE.test(priceRaw) ? 'تومان' : ''
    const currencyLabel = [currencyRaw, RIAL_RE.test(unitRaw) ? 'ریال' : '', TOMAN_RE.test(unitRaw) ? 'تومان' : '', priceCurrency].filter(Boolean).join(' ')
    const unitForGoods = cleanUnit(unitRaw.replace(/ریال|تومان|rial|toman/gi, ''))
    const priceNumeric = priceRaw.replace(/ریال|تومان|rial|toman/gi, '').trim()
    const priceNumber = parseNumber(priceNumeric)
    const price = priceToToman(priceNumeric, currencyLabel)
    rows.push({
      line: i + 1,
      sku,
      name,
      factory: pick('factory'),
      size: pick('size'),
      priceRaw: priceNumeric,
      priceNumber,
      price,
      unit: unitForGoods,
      unitRaw: unitRaw.trim(),
      currency: currencyLabel.trim(),
      delimiter
    })
  }
  return rows
}

function formatPercent(n) {
  return Math.round(Math.abs(n) * 100) + '٪'
}

/**
 * ارزیابی ردیف‌های فایل قیمت تأمین‌کننده در برابر کاتالوگ.
 * خروجی هر ردیف: status = ok | review | error همراه با علت فارسی.
 */
export function evaluateSupplierPrices(parsedRows, catalog = [], { storage = null } = {}) {
  const rows = Array.isArray(parsedRows) ? parsedRows : []
  const seenKeys = new Map()
  const out = []
  for (const row of rows) {
    const errors = []
    const reviews = []
    const matched = matchCatalogItem({
      sku: row.sku, name: row.name, factory: row.factory, size: row.size
    }, catalog)
    const item = matched.item
    if (!item) errors.push('کالای ناشناس؛ در فهرست کالا پیدا نشد')
    const price = Number(row.price)
    const priceNumber = Number(row.priceNumber)
    if (!Number.isFinite(priceNumber) || !Number.isFinite(price) || price <= 0) {
      errors.push('قیمت نامعتبر یا صفر')
    }
    const duplicateKey = item
      ? 'sku:' + String(item.sku || item.id)
      : (row.sku ? 'sku:' + row.sku : 'name:' + normalizeFa(row.name))
    const dupOf = seenKeys.get(duplicateKey)
    if (dupOf) errors.push(`ردیف تکراری؛ مانند خط ${dupOf}`)
    else seenKeys.set(duplicateKey, row.line)

    let currentPrice = null
    let diffRatio = null
    if (item && Number.isFinite(price) && price > 0) {
      const base = resolveBasePrice(item, storage)
      currentPrice = base != null && Number.isFinite(Number(base)) ? Number(base) : null
      if (currentPrice && currentPrice > 0) {
        diffRatio = (price - currentPrice) / currentPrice
        if (Math.abs(diffRatio) > PRICE_DIFF_REVIEW_LIMIT) {
          reviews.push(`اختلاف ${formatPercent(diffRatio)} با قیمت فعلی (بیش از ۳۰٪)`)
        }
      }
      const catalogUnit = cleanUnit(item.unit || '')
      if (row.unit && catalogUnit && row.unit !== catalogUnit) {
        reviews.push(`واحد ناهمخوان: فایل «${row.unit}» در برابر کالای «${catalogUnit}»`)
      }
    }
    const status = errors.length ? 'error' : reviews.length ? 'review' : 'ok'
    out.push({
      line: row.line,
      sku: item ? String(item.sku || item.id) : String(row.sku || ''),
      productId: item ? String(item.id) : '',
      productName: item ? String(item.fullName || item.name) : String(row.name || ''),
      rawName: String(row.name || ''),
      rawSku: String(row.sku || ''),
      factory: item ? String(item.factory || '') : String(row.factory || ''),
      unit: row.unit || cleanUnit(item?.unit || ''),
      catalogUnit: item ? cleanUnit(item.unit || '') : '',
      price: Number.isFinite(price) && price > 0 ? Math.round(price) : 0,
      priceRaw: row.priceRaw,
      currency: row.currency || '',
      currentPrice,
      diffRatio,
      diffPercent: diffRatio == null ? null : Math.round(diffRatio * 1000) / 10,
      matchType: matched.matchType,
      status,
      statusLabel: SUPPLIER_STATUS_LABELS[status],
      reason: errors.concat(reviews).join('؛ '),
      reasons: errors.concat(reviews)
    })
  }
  const summary = {
    total: out.length,
    ok: out.filter(r => r.status === 'ok').length,
    review: out.filter(r => r.status === 'review').length,
    error: out.filter(r => r.status === 'error').length
  }
  return { rows: out, summary }
}

export function buildProposedPriceCsv(evaluation) {
  const rows = (evaluation?.rows || []).filter(r => r.status === 'ok')
  const header = 'sku,product_name,price_toman,unit,status,reason'
  const quote = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'
  return [header, ...rows.map(r => [r.sku, r.productName, r.price, r.unit || 'تن', 'سالم', ''].map(quote).join(','))].join('\r\n')
}

export function saveSupplierReview(storage, evaluation, { fileName = '', source = 'فایل قیمت تأمین‌کننده' } = {}) {
  if (!storage) return evaluation
  const review = {
    id: 'sup-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    fileName, source,
    createdAt: new Date().toISOString(),
    evaluation
  }
  try { storage.setItem(SUPPLIER_REVIEW_KEY, JSON.stringify(review)) } catch { /* ignore */ }
  logEvent(storage, 'supplier.price_file_parsed', { fileName, ...evaluation.summary }, 'دستیار قیمت')
  return review
}

export function loadSupplierReview(storage) {
  if (!storage) return null
  try { const raw = storage.getItem(SUPPLIER_REVIEW_KEY); return raw ? JSON.parse(raw) : null } catch { return null }
}

/** فقط ردیف‌های «سالم» ثبت می‌شوند؛ بقیه با علت خودشان کنار گذاشته می‌شوند. */
export function applySupplierApproved(storage, evaluationOrReview, { role, actor = '' } = {}) {
  if (!canApplyPriceChange(role)) {
    const error = new Error('ثبت قیمت فایل فقط برای کارمند اداری یا نقش‌های مدیریتی مجاز است.')
    error.code = 'forbidden'
    throw error
  }
  const evaluation = evaluationOrReview?.evaluation || evaluationOrReview
  const rows = evaluation?.rows || []
  const okRows = rows.filter(r => r.status === 'ok').map(r => ({
    sku: r.sku, price: r.price, previousPrice: r.currentPrice, meta: { productName: r.productName, line: r.line }
  }))
  const skipped = rows.filter(r => r.status !== 'ok').map(r => ({ line: r.line, sku: r.sku, productName: r.productName, status: r.status, reason: r.reason }))
  const applied = applyBasePriceRows(storage, okRows, { source: 'فایل قیمت تأمین‌کننده', role, actor, meta: { rows: rows.length } })
  const entry = {
    id: 'suph-' + Date.now().toString(36),
    at: new Date().toISOString(),
    role, actor: actor || role,
    appliedCount: applied.applied,
    skippedCount: skipped.length,
    applied: applied.items,
    skipped
  }
  let history = []
  try { const raw = storage.getItem(SUPPLIER_HISTORY_KEY); history = raw ? JSON.parse(raw) : [] } catch { history = [] }
  if (!Array.isArray(history)) history = []
  history.unshift(entry)
  try { storage.setItem(SUPPLIER_HISTORY_KEY, JSON.stringify(history.slice(0, 100))) } catch { /* ignore */ }
  logEvent(storage, 'supplier.price_file_applied', { applied: applied.applied, skipped: skipped.length, skippedReasons: skipped.map(s => ({ line: s.line, reason: s.reason })) }, actor || role)
  return { applied: applied.applied, skipped: skipped.length, items: applied.items, skippedRows: skipped, entry }
}

export function loadSupplierHistory(storage) {
  if (!storage) return []
  try { const raw = storage.getItem(SUPPLIER_HISTORY_KEY); const list = raw ? JSON.parse(raw) : []; return Array.isArray(list) ? list : [] } catch { return [] }
}

export { toLatinDigits, shortProductName, TOMAN_PER_RIAL }
