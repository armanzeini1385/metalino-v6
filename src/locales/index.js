export const LOCALES = Object.freeze({
  fa: Object.freeze({ label: 'فارسی', direction: 'rtl', intl: 'fa-IR', translationReviewed: true }),
  ar: Object.freeze({ label: 'العربية', direction: 'rtl', intl: 'ar', translationReviewed: false }),
  tr: Object.freeze({ label: 'Türkçe', direction: 'ltr', intl: 'tr-TR', translationReviewed: false })
})

const MESSAGES = Object.freeze({
  fa: Object.freeze({ 'common.retry': 'تلاش دوباره', 'common.loading': 'در حال بارگذاری', 'assistant.title': 'دستیار خرید و عملیات' }),
  ar: Object.freeze({ 'common.retry': 'إعادة المحاولة', 'common.loading': 'جارٍ التحميل', 'assistant.title': 'مساعد الشراء والعمليات' }),
  tr: Object.freeze({ 'common.retry': 'Yeniden dene', 'common.loading': 'Yükleniyor', 'assistant.title': 'Satın alma ve operasyon asistanı' })
})

export function normalizeLocale(value, fallback = 'fa') {
  const locale = String(value || '').trim().toLowerCase().replace('_', '-').split('-')[0]
  return Object.hasOwn(LOCALES, locale) ? locale : fallback
}

export function localeDirection(locale) {
  return LOCALES[normalizeLocale(locale)].direction
}

export function translate(locale, key, variables = {}) {
  const normalized = normalizeLocale(locale)
  const template = MESSAGES[normalized][key] || MESSAGES.fa[key] || key
  return template.replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(variables, name) ? String(variables[name]) : match)
}

export function formatNumber(locale, value, options = {}) {
  const normalized = normalizeLocale(locale)
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return new Intl.NumberFormat(LOCALES[normalized].intl, options).format(number)
}

export function canPublishLocale(locale, humanReviewed = false) {
  const normalized = normalizeLocale(locale)
  return normalized === 'fa' || Boolean(humanReviewed && LOCALES[normalized].translationReviewed)
}
