// نگاشت مشترک کالای کاتالوگ برای دستیارهای قیمت، درصد مدیریت و راهنمای خریدار.

export const TOMAN_PER_RIAL = 10

export function toLatinDigits(value) {
  return String(value == null ? '' : value)
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
}

export function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN
  const raw = toLatinDigits(value).replace(/[٬,،\s]/g, '').replace(/٫/g, '.')
  if (!raw || !/^-?\d+(\.\d+)?$/.test(raw)) return NaN
  return Number(raw)
}

export function normalizeFa(value) {
  return toLatinDigits(value)
    .replace(/[يئ]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ۀة]/g, 'ه')
    .replace(/[\u200c\u200f\u200e]/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ًٌٍَُِّْـ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export function compactFa(value) {
  return normalizeFa(value).replace(/\s+/g, '')
}

export function shortProductName(value) {
  return String(value == null ? '' : value).replace(/^قیمت\s+/, '').trim()
}

export function cleanUnit(value) {
  const u = normalizeFa(value)
  if (!u) return ''
  if (/کیلو|کیلوگرم|kg/.test(u)) return 'کیلوگرم'
  if (/تن|ton/.test(u)) return 'تن'
  if (/شاخه|عدد|قطعه/.test(u)) return 'شاخه'
  if (/متر|m\b/.test(u)) return 'متر'
  if (/ورق|برگ/.test(u)) return 'برگ'
  return u
}

export const RIAL_RE = /ریال|rial|irr/i
export const TOMAN_RE = /تومان|toman/i

export function priceToToman(value, unitOrCurrency = '') {
  const n = parseNumber(value)
  if (!Number.isFinite(n) || n <= 0) return NaN
  const label = String(unitOrCurrency || '')
  if (RIAL_RE.test(label)) return Math.round(n / TOMAN_PER_RIAL)
  return Math.round(n)
}

/** ساخت فهرست یکدست از دادهٔ بازار محصولات (window.ML_DATA). */
export function catalogFromMlData(data) {
  if (!data || !Array.isArray(data.products) || !Array.isArray(data.categories)) return []
  return data.products.map((p, index) => {
    const category = data.categories[p[0]]?.name || ''
    const fullName = String(p[3] || '')
    const shortName = shortProductName(fullName)
    return {
      id: 'MP-' + String(index + 1).padStart(4, '0'),
      marketIndex: index,
      sku: 'MP-' + String(index + 1).padStart(4, '0'),
      name: shortName || fullName,
      fullName,
      factory: String(p[1] || ''),
      size: String(p[2] || ''),
      standard: String(p[4] || ''),
      weight: p[5] == null ? '' : String(p[5]),
      price: p[6] == null ? null : Number(p[6]),
      unit: 'تن',
      category,
      date: String(p[9] || ''),
      indexPrice: p[6] == null ? null : Number(p[6])
    }
  })
}

/** ساخت فهرست از ردیف‌های CSV کاتالوگ تمیز. */
export function catalogFromCsvRows(rows) {
  return (Array.isArray(rows) ? rows : []).map((r, index) => {
    const specs = String(r.specs || '')
    const factory = String(r.brand || (specs.match(/کارخانه:\s*([^؛|]+)/) || [])[1] || '').trim()
    const fullName = String(r.name || r.product_name || '')
    return {
      id: String(r.sku || r.id || 'ROW-' + (index + 1)),
      sku: String(r.sku || r.id || ''),
      name: shortProductName(fullName),
      fullName,
      factory,
      size: String(r.size || ''),
      standard: '',
      weight: '',
      price: r.price != null && Number.isFinite(Number(r.price)) ? Number(r.price) : null,
      unit: cleanUnit(r.unit) || 'تن',
      category: String(r.sub_cat || r.main_cat || r.category || ''),
      main_cat: String(r.main_cat || ''),
      sub_cat: String(r.sub_cat || ''),
      city: String(r.city || '')
    }
  })
}

export function catalogFromPriceRows(rows) {
  return (Array.isArray(rows) ? rows : []).map((r, index) => {
    const name = String(r.product_name || r.name || '')
    return {
      id: String(r.sku || r.id || 'PR-' + (index + 1)),
      sku: String(r.sku || r.id || ''),
      name: shortProductName(name),
      fullName: name,
      factory: String(r.brand || r.factory || ''),
      size: String(r.size || ''),
      standard: String(r.spec || ''),
      weight: '',
      price: r.price != null && Number.isFinite(Number(r.price)) ? Number(r.price) : null,
      unit: cleanUnit(r.unit) || 'تن',
      category: String(r.category || r.sub_cat || ''),
      main_cat: String(r.category || ''),
      sub_cat: String(r.sub_cat || ''),
      city: String(r.city || '')
    }
  })
}

function keyOf(item) {
  return [compactFa(item.factory), compactFa(item.size), compactFa(shortProductName(item.fullName || item.name))].join('|')
}

function nameOnlyKey(item) {
  return compactFa(shortProductName(item.fullName || item.name))
}

/** نمایه‌گذاری کاتالوگ برای تطبیق سریع. */
export function buildCatalogIndex(catalog = []) {
  const bySku = new Map()
  const byKey = new Map()
  const byNameFactorySize = new Map()
  const byName = new Map()
  for (const item of catalog) {
    if (!item) continue
    if (item.sku) bySku.set(String(item.sku).trim().toUpperCase(), item)
    if (item.id) bySku.set(String(item.id).trim().toUpperCase(), item)
    const k = keyOf(item)
    if (!byKey.has(k)) byKey.set(k, [])
    byKey.get(k).push(item)
    const nk = [compactFa(item.name || shortProductName(item.fullName)), compactFa(item.factory), compactFa(item.size)].join('|')
    if (!byNameFactorySize.has(nk)) byNameFactorySize.set(nk, [])
    byNameFactorySize.get(nk).push(item)
    const n = nameOnlyKey(item)
    if (!byName.has(n)) byName.set(n, [])
    byName.get(n).push(item)
  }
  return { bySku, byKey, byNameFactorySize, byName, list: catalog }
}

function pickUnique(list) {
  if (!Array.isArray(list) || !list.length) return null
  return list.length === 1 ? list[0] : null
}

/**
 * تطبیق یک ردیف ورودی با کالای کاتالوگ.
 * اولویت: کد کالا ← نام + کارخانه + سایز دقیق ← نام + کارخانه ← نام دقیق.
 */
export function matchCatalogItem(input = {}, catalogOrIndex = []) {
  const index = catalogOrIndex && catalogOrIndex.bySku ? catalogOrIndex : buildCatalogIndex(Array.isArray(catalogOrIndex) ? catalogOrIndex : [])
  const sku = String(input.sku || '').trim().toUpperCase()
  if (sku && index.bySku.has(sku)) return { item: index.bySku.get(sku), matchType: 'sku' }
  const name = shortProductName(input.name || input.fullName || '')
  const factory = String(input.factory || '')
  const size = String(input.size || '')
  const nameFactorySize = [compactFa(name), compactFa(factory), compactFa(size)].join('|')
  const exact = pickUnique(index.byNameFactorySize.get(nameFactorySize))
  if (exact) return { item: exact, matchType: 'exact' }
  if (factory) {
    const byNameFactory = (index.byName.get(compactFa(name)) || []).filter(it => compactFa(it.factory) === compactFa(factory))
    if (size) {
      const withSize = pickUnique(byNameFactory.filter(it => compactFa(it.size) === compactFa(size)))
      if (withSize) return { item: withSize, matchType: 'exact' }
    }
    const f = pickUnique(byNameFactory)
    if (f) return { item: f, matchType: 'strong' }
  }
  const byKey = pickUnique(index.byKey.get(keyOf({ factory, size, fullName: name })))
  if (byKey) return { item: byKey, matchType: 'exact' }
  const n = pickUnique(index.byName.get(compactFa(name)))
  if (n) return { item: n, matchType: 'strong' }
  return { item: null, matchType: 'none' }
}

/** استخراج متن قابل مقایسه برای راهنمای خریدار. */
export function itemSearchText(item) {
  return normalizeFa([item?.fullName || item?.name, item?.factory, item?.size, item?.standard, item?.category, item?.main_cat, item?.sub_cat, item?.sku].filter(Boolean).join(' '))
}
