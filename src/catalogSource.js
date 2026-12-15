import { catalogFromMlData, catalogFromPriceRows } from './catalogMatch.js'

let loading = null

export function catalogFromWindow() {
  try {
    if (typeof window !== 'undefined' && window.ML_DATA) return catalogFromMlData(window.ML_DATA)
  } catch { /* ignore */ }
  return []
}

/** بارگذاری کاتالوگ محلی از دادهٔ عمومی محصولات (بدون سرور). */
export function ensureMlCatalog() {
  const existing = catalogFromWindow()
  if (existing.length) return Promise.resolve(existing)
  if (typeof document === 'undefined') return Promise.resolve([])
  if (!loading) {
    loading = new Promise(resolve => {
      const script = document.createElement('script')
      script.src = new URL('./data/metalino-products.js', document.baseURI).href
      script.async = true
      script.onload = () => resolve(catalogFromWindow())
      script.onerror = () => resolve([])
      document.head.appendChild(script)
    })
  }
  return loading
}

export function catalogFromPricePageRows(rows) {
  return catalogFromPriceRows(Array.isArray(rows) ? rows : [])
}
