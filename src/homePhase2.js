export const VAT_RATE = 0.10

export const CTA_MESSAGES = [
  'چند پیشنهاد در یک درخواست قیمت',
  'قیمت و موجودی ثبت‌شده، نه قیمت شنیده‌شده',
  'تابلوی قیمت با سابقهٔ ثبت‌شده',
  'مقایسهٔ شفاف مشخصات و شرایط ارسال',
  'استعلام چند قلم کالا با یک ثبت',
  'پیش‌فاکتور با اعتبارسنجی رسمی خریدار',
  'پیگیری هر مرحله تا تحویل',
  'پشتیبانی هوشمند در همان صفحه',
  'خرید از انبارهای تأییدشده',
  'راهنمای انتخاب مقاطع برای پروژه'
]

export const MINI_QUESTIONS = [
  'چطور قیمت و موجودی روز را ببینم؟',
  'استعلام قیمت چطور ثبت می‌شود؟',
  'شرایط حمل و تحویل چیست؟'
]

export const MINI_ANSWERS = [
  'تابلوی قیمت همین صفحه و جدول «هیچ قیمتی بدون توضیح نیست» قیمت‌های ثبت‌شدهٔ فروشندگان را با واحد و زمان ثبت نشان می‌دهد. برای قیمت روز، درخواست قیمت ثبت کنید.',
  'از دکمهٔ «ثبت درخواست قیمت» فرم استعلام را پر کنید؛ پیشنهادهای فروشندگان پس از بررسی در پنل شما نمایش داده می‌شود.',
  'شرایط ارسال برای هر پیشنهاد فروشنده جداگانه اعلام می‌شود؛ در صفحهٔ حمل و نقل می‌توانید درخواست حمل ثبت کنید.'
]

export const MINI_FALLBACK = 'این پاسخ‌دهندهٔ نمایشی فقط به پرسش‌های پیشنهادی پاسخ می‌دهد؛ برای پاسخ کامل از صفحهٔ راهنما یا فرم درخواست تماس استفاده کنید.'

export const PRICE_RANGES = [
  ['1m', '۱ ماه'],
  ['3m', '۳ ماه'],
  ['6m', '۶ ماه'],
  ['12m', '۱ سال'],
  ['all', 'همه']
]

export const NEWS_FREQUENCIES = [
  ['daily', 'روزانه'],
  ['weekly', 'هفتگی']
]

export function vatPrice (value, on) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.round(on ? n * (1 + VAT_RATE) : n)
}

export function dailyChangePct (rows) {
  const list = (rows || [])
    .map(r => ({ price: Number(r.price), at: new Date(r.from).getTime() }))
    .filter(r => r.price > 0 && Number.isFinite(r.at))
    .sort((a, b) => a.at - b.at)
  if (list.length < 2) return null
  const last = list[list.length - 1]
  const prev = list[list.length - 2]
  return Math.round(((last.price - prev.price) / prev.price) * 1000) / 10
}

export function rangeCutoff (range, now = Date.now()) {
  const days = { '1m': 31, '3m': 92, '6m': 183, '12m': 366 }[range]
  return days ? now - days * 86400000 : null
}

export function nextCtaIndex (count, previous, random = Math.random) {
  if (!Number.isInteger(count) || count <= 0) return 0
  if (count === 1) return 0
  const prev = Number.isInteger(previous) && previous >= 0 && previous < count ? previous : -1
  if (prev === -1) return Math.floor(random() * count)
  const step = 1 + Math.floor(random() * (count - 1))
  return (prev + step) % count
}

export function loadList (storage, key) {
  try {
    const raw = storage?.getItem(key)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function saveList (storage, key, list) {
  try { storage?.setItem(key, JSON.stringify(list)) } catch {}
}

export function addPriceReminder (storage, reminder, randomId = Math.random) {
  const list = loadList(storage, 'ml:price-reminders').filter(item => item && item.id !== reminder.product)
  list.push({
    id: reminder.product,
    product: reminder.product,
    hour: Number(reminder.hour) || 10,
    createdAt: new Date().toISOString(),
    token: `${Date.now()}-${Math.floor(randomId() * 1e6)}`
  })
  saveList(storage, 'ml:price-reminders', list)
  return list
}

export function removePriceReminder (storage, product) {
  const list = loadList(storage, 'ml:price-reminders').filter(item => item && item.id !== product)
  saveList(storage, 'ml:price-reminders', list)
  return list
}

export function saveNewsSubscription (storage, entry) {
  const list = loadList(storage, 'ml:price-news').filter(item => item && item.contact !== entry.contact)
  list.push({ ...entry, createdAt: new Date().toISOString() })
  saveList(storage, 'ml:price-news', list)
  return list
}
