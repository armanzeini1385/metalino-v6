import { normalizeFa, compactFa, shortProductName, itemSearchText } from './catalogMatch.js'

export const BUYER_GUIDE_SOURCE_LABEL = 'فقط بر اساس فهرست کالای متالینو'
export const BUYER_GUIDE_NOT_FOUND = 'در فهرست کالای متالینو چیزی مطابق این پرسش پیدا نکردم.'

const STOPWORDS = new Set([
  'از', 'به', 'در', 'با', 'برای', 'را', 'که', 'این', 'آن', 'یک', 'و', 'یا', 'تا', 'بر', 'هم',
  'میخواهم', 'میخوام', 'دارید', 'دارین', 'هست', 'هستش', 'چی', 'چه', 'چطور', 'چگونه', 'قیمت', 'فروش',
  'لطفا', 'سلام', 'ببخشید', 'است', 'شود', 'کنید', 'کنم', 'بدهید', 'بدید', 'میفروشید', 'موجود'
])

const ENGINEERING_RE = /(متره|نقشه|سازه|ساختمان|باربری|بار مجاز|تحمل|فونداسیون|محاسبه|چند میلگرد|چقدر میلگرد|چه سایز|چه میلگرد|چه مقطعی|ضخامت مناسب|مقطع مناسب|میلگرد لازم|تیرآهن لازم|ستون|تیرریزی|دهانه)/

function queryTokens(question) {
  return normalizeFa(question)
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2 && !STOPWORDS.has(t))
}

function tomanFmt(n) {
  const v = Math.round(Number(n) || 0)
  return v.toLocaleString('fa-IR') + ' تومان'
}

/** جست‌وجوی متنی صرفاً در فهرست کالا؛ بدون هیچ دانش بیرونی یا قیمت حدسی. */
export function searchCatalogByQuestion(question, catalog = [], limit = 5) {
  const list = Array.isArray(catalog) ? catalog : []
  const tokens = queryTokens(question)
  if (!tokens.length || !list.length) return []
  const compactTokens = tokens.map(compactFa).filter(Boolean)
  const scored = []
  for (const item of list) {
    const text = normalizeFa(itemSearchText(item) + ' ' + (item.category || '') + ' ' + (item.sku || ''))
    const compactText = compactFa(text)
    let score = 0
    let hits = 0
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i]
      const ct = compactTokens[i] || t
      if (text.includes(t) || compactText.includes(ct)) {
        hits++
        score += t.length >= 4 ? 3 : 2
        if (compactText.includes(ct)) score += 1
      } else if (t.length >= 4 && ct.length > 3 && compactText.includes(ct.slice(0, Math.max(3, ct.length - 1)))) {
        score += 1
      }
    }
    if (hits > 0) scored.push({ item, score, hits })
  }
  scored.sort((a, b) => b.score - a.score || b.hits - a.hits)
  const top = scored.slice(0, Math.max(1, limit))
  if (!top.length) return []
  const best = top[0].score
  return top.filter(x => x.score >= Math.max(2, best * 0.45)).map(x => x.item)
}

function evidenceOf(item) {
  const price = item.indexPrice != null && Number.isFinite(Number(item.indexPrice)) ? Number(item.indexPrice) : (item.price != null && Number.isFinite(Number(item.price)) ? Number(item.price) : null)
  return {
    sku: String(item.sku || item.id || ''),
    name: String(item.fullName || item.name || ''),
    shortName: shortProductName(item.name || item.fullName || ''),
    factory: String(item.factory || ''),
    size: String(item.size || ''),
    category: String(item.category || ''),
    unit: String(item.unit || ''),
    price,
    priceLabel: price != null && price > 0 ? tomanFmt(price) : 'نیازمند استعلام قیمت'
  }
}

function guideHowTo() {
  return 'برای ثبت درخواست، کالای موردنظر را از صفحهٔ محصولات به سبد پیش‌فاکتور اضافه کنید و نام و شمارهٔ موبایل خود را وارد کنید؛ یا اگر کالا قیمت ثبت‌شده ندارد، دکمهٔ «استعلام قیمت» را بزنید تا کارمند اداری بررسی کند.'
}

/**
 * پاسخ راهنمای خریدار: فقط از روی فهرست کالا، با برچسب روشن منبع.
 * پرسش مهندسی (سایز/سازه/متره) بدون هیچ عدد حدسی پاسخ داده می‌شود.
 */
export function answerBuyerQuestion(question, catalog = [], { limit = 5 } = {}) {
  const q = String(question || '').trim()
  if (!q) {
    return {
      found: false, needsEstimation: false, sourceLabel: BUYER_GUIDE_SOURCE_LABEL,
      answer: 'پرسش خود را بنویسید تا فقط بر اساس فهرست کالای متالینو پاسخ دهم.',
      evidence: [], suggestion: guideHowTo()
    }
  }
  const engineering = ENGINEERING_RE.test(normalizeFa(q))
  if (engineering) {
    return {
      found: false,
      needsEstimation: true,
      sourceLabel: BUYER_GUIDE_SOURCE_LABEL,
      answer: 'برای انتخاب سایز، سازه یا مقدار مصالح هیچ عدد مهندسی حدسی نمی‌دهم. این کار به متره و نقشهٔ پروژه نیاز دارد و باید توسط کارشناس انجام شود. می‌توانم کالاهای موجود در فهرست را با مشخصات ثبت‌شده نشان بدهم.',
      evidence: [],
      suggestion: guideHowTo()
    }
  }
  const matches = searchCatalogByQuestion(q, catalog, limit)
  if (!matches.length) {
    return {
      found: false, needsEstimation: false, sourceLabel: BUYER_GUIDE_SOURCE_LABEL,
      answer: BUYER_GUIDE_NOT_FOUND + ' هیچ کالایی با این عبارت در فهرست ثبت نشده است؛ حدس نمی‌زنم و قیمتی نمی‌سازم.',
      evidence: [],
      suggestion: guideHowTo()
    }
  }
  const evidence = matches.map(evidenceOf)
  const lines = evidence.map((e, i) => {
    const parts = [`${i + 1}) ${e.name}`]
    if (e.factory) parts.push(`کارخانه: ${e.factory}`)
    if (e.size) parts.push(`سایز: ${e.size}`)
    if (e.category) parts.push(`دسته: ${e.category}`)
    if (e.sku) parts.push(`کد: ${e.sku}`)
    parts.push(`قیمت ثبت‌شده در فهرست: ${e.priceLabel}`)
    return parts.join(' | ')
  })
  return {
    found: true,
    needsEstimation: false,
    sourceLabel: BUYER_GUIDE_SOURCE_LABEL,
    answer: 'این موارد در فهرست کالای متالینو پیدا شد:\n' + lines.join('\n'),
    evidence,
    suggestion: guideHowTo()
  }
}
