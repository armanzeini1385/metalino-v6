// لایهٔ نگاشت ستون‌های اکسل استعلام به فیلترها.
// تا رسیدن فایل اکسل مالک، هر ستون فقط از همین جدول خوانده می‌شود
// تا افزودن یا تغییر ستون بعدی فقط یک ردیف در همین جدول باشد.
import { normalizeFa } from './productSearch.js'

export const QUOTE_FILTER_COLUMNS = [
  { key: 'query', column: 'نام و مشخصات', label: 'جست‌وجو', type: 'text' },
  { key: 'category', column: 'دسته', label: 'دسته', type: 'multi' },
  { key: 'brand', column: 'برند', label: 'برند', type: 'multi' },
  { key: 'city', column: 'شهر', label: 'شهر', type: 'multi' },
  { key: 'size', column: 'سایز', label: 'بازهٔ عددی سایز', type: 'range' }
]

const LIST_KEYS = ['category', 'brand', 'city']
const URL_KEY = 'qf'

export function quoteFilterColumn(key) {
  return QUOTE_FILTER_COLUMNS.find(f => f.key === key)?.column || ''
}

export function emptyQuoteFilters() {
  return { query: '', category: [], brand: [], city: [], sizeMin: '', sizeMax: '' }
}

const localNumber = value => {
  const text = String(value ?? '')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/٬/g, '')
    .trim()
  if (!text) return null
  const number = Number(text)
  return Number.isFinite(number) && number >= 0 ? number : null
}

export function parseQuoteFilters(search) {
  const filters = emptyQuoteFilters()
  let raw = ''
  try {
    raw = new URLSearchParams(String(search || '').replace(/^\?/, '')).get(URL_KEY) || ''
  } catch { return filters }
  if (!raw) return filters
  try {
    const data = JSON.parse(raw)
    for (const key of LIST_KEYS) {
      if (Array.isArray(data[key])) {
        filters[key] = data[key].filter(value => typeof value === 'string' && value.trim()).slice(0, 24)
      }
    }
    if (typeof data.query === 'string') filters.query = data.query.slice(0, 80)
    for (const part of ['sizeMin', 'sizeMax']) {
      const number = localNumber(data[part])
      filters[part] = number === null ? '' : String(number)
    }
  } catch { return emptyQuoteFilters() }
  return filters
}

export function serializeQuoteFilters(filters) {
  const data = {}
  if (filters?.query) data.query = String(filters.query)
  for (const key of LIST_KEYS) {
    if (filters?.[key]?.length) data[key] = [...filters[key]]
  }
  for (const part of ['sizeMin', 'sizeMax']) {
    if (filters?.[part] !== '' && filters?.[part] != null) {
      const number = localNumber(filters[part])
      if (number !== null) data[part] = String(number)
    }
  }
  return Object.keys(data).length ? JSON.stringify(data) : ''
}

export function toggleQuoteFilterValue(filters, key, value) {
  if (!LIST_KEYS.includes(key) || typeof value !== 'string' || !value) return filters
  const current = new Set(filters[key] || [])
  if (current.has(value)) current.delete(value)
  else current.add(value)
  return { ...filters, [key]: [...current] }
}

export function setQuoteRange(filters, part, raw) {
  if (part !== 'sizeMin' && part !== 'sizeMax') return filters
  if (String(raw ?? '').trim() === '') return { ...filters, [part]: '' }
  const number = localNumber(raw)
  return number === null ? filters : { ...filters, [part]: String(number) }
}

export function removeQuoteFilter(filters, key, value) {
  if (key === 'size') return { ...filters, sizeMin: '', sizeMax: '' }
  if (key === 'query') return { ...filters, query: '' }
  if (!LIST_KEYS.includes(key)) return filters
  return { ...filters, [key]: (filters[key] || []).filter(item => item !== value) }
}

export function activeQuoteFilterChips(filters) {
  const chips = []
  for (const key of LIST_KEYS) {
    for (const value of filters?.[key] || []) {
      chips.push({ key, value, label: `${quoteFilterColumn(key)}: ${value}` })
    }
  }
  if (filters?.sizeMin !== '' || filters?.sizeMax !== '') {
    chips.push({ key: 'size', value: 'range', label: `سایز از ${filters.sizeMin || '…'} تا ${filters.sizeMax || '…'}` })
  }
  if (filters?.query) chips.push({ key: 'query', value: 'query', label: `جست‌وجو: ${filters.query}` })
  return chips
}

const quoteSizeValue = product => {
  const text = String(product?.sizeText ?? product?.spec ?? '')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٫/g, '.')
  const match = text.match(/\d+(?:\.\d+)?/)
  return match ? Number(match[0]) : null
}

export function applyQuoteFilters(products, filters) {
  const query = normalizeFa(filters?.query)
  const min = localNumber(filters?.sizeMin)
  const max = localNumber(filters?.sizeMax)
  const wanted = {}
  for (const key of LIST_KEYS) wanted[key] = new Set((filters?.[key] || []).map(normalizeFa))
  return (products || []).filter(product => {
    if (query && !normalizeFa(`${product.name} ${product.spec} ${product.brand || ''}`).includes(query)) return false
    if (wanted.category.size && !wanted.category.has(normalizeFa(product.cat))) return false
    if (wanted.brand.size && !wanted.brand.has(normalizeFa(product.brand))) return false
    if (wanted.city.size && !wanted.city.has(normalizeFa(product.city))) return false
    if (min !== null || max !== null) {
      const value = quoteSizeValue(product)
      if (value === null) return false
      if (min !== null && value < min) return false
      if (max !== null && value > max) return false
    }
    return true
  })
}

export function quoteFilterOptions(products) {
  const groups = { category: new Map(), brand: new Map(), city: new Map() }
  for (const product of products || []) {
    for (const [key, value] of [['category', product.cat], ['brand', product.brand], ['city', product.city]]) {
      const label = String(value || '').trim()
      if (!label || label === '—') continue
      groups[key].set(label, (groups[key].get(label) || 0) + 1)
    }
  }
  const sorted = map => [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fa'))
    .map(([value]) => value)
  return { category: sorted(groups.category), brand: sorted(groups.brand), city: sorted(groups.city) }
}
