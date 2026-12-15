import { proformaNumber } from './proforma.js'

export const CART_KEY = 'metalino.proforma.cart'
export const GUEST_REQUESTS_KEY = 'metalino.proforma.guestRequests'
export const PROFORMA_RECIPIENT_KEY = 'metalino.roleOps.proformaRecipient'
export const GUEST_CONTACT_KEY = 'metalino.guest.contact'
export const SMS_OUTBOX_KEY = 'metalino.sms.outbox'

export const GUEST_RECIPIENT_ROLE = 'office_agent'
export const PROFORMA_CHAIN = Object.freeze([GUEST_RECIPIENT_ROLE])
export const DEFAULT_PROFORMA_RECIPIENT = GUEST_RECIPIENT_ROLE
export const GUEST_STATUS_LABELS = Object.freeze({
  pending: 'در انتظار بررسی',
  issued: 'پیش‌فاکتور صادر شد'
})

export function welcomeSmsText(name) {
  const who = String(name || '').trim() || 'مشتری گرامی'
  return `${who} عزیز، به متالینو خوش آمدید. درخواست شما ثبت شد و کارشناسان ما به‌زودی با شما تماس می‌گیرند.`
}

export function normalizeDigits(value) {
  return String(value == null ? '' : value)
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
}

export function normalizeIranMobile(raw) {
  let d = normalizeDigits(raw).replace(/[\s\-()]/g, '')
  if (d.startsWith('+98')) d = '0' + d.slice(3)
  else if (d.startsWith('0098')) d = '0' + d.slice(4)
  else if (d.startsWith('98') && d.length === 12) d = '0' + d.slice(2)
  else if (/^9\d{9}$/.test(d)) d = '0' + d
  return /^09\d{9}$/.test(d) ? d : ''
}

export function validIranMobile(raw) {
  return normalizeIranMobile(raw) !== ''
}

export function cleanQuantity(raw) {
  const n = Number(normalizeDigits(raw).replace(/[٬,]/g, ''))
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.round(n * 1000) / 1000
}

export function nextProformaRole(role) {
  const i = PROFORMA_CHAIN.indexOf(role)
  return i >= 0 && i < PROFORMA_CHAIN.length - 1 ? PROFORMA_CHAIN[i + 1] : null
}

export function getProformaRecipient() {
  return DEFAULT_PROFORMA_RECIPIENT
}

export function setProformaRecipient(storage, role) {
  return role === GUEST_RECIPIENT_ROLE
}

export function loadSmsOutbox(storage) {
  return readList(storage, SMS_OUTBOX_KEY)
}

export function queueWelcomeSms(storage, { name = '', phone = '' } = {}, now = new Date()) {
  const mobile = normalizeIranMobile(phone)
  if (!mobile) return null
  const list = loadSmsOutbox(storage)
  const existing = list.find(m => m && m.kind === 'welcome' && m.to === mobile)
  if (existing) return existing
  const item = {
    id: `sms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    to: mobile,
    kind: 'welcome',
    sender: 'متالینو',
    text: welcomeSmsText(name),
    status: 'pending',
    createdAt: now.toISOString()
  }
  list.unshift(item)
  writeList(storage, SMS_OUTBOX_KEY, list.slice(0, 200))
  return item
}

function readList(storage, key) {
  if (!storage) return []
  try { const raw = storage.getItem(key); const list = raw ? JSON.parse(raw) : []; return Array.isArray(list) ? list : [] } catch { return [] }
}
function writeList(storage, key, list) {
  if (!storage) return
  try { storage.setItem(key, JSON.stringify(list)) } catch { /* ignore */ }
}

export function normalizeCartItem(item = {}) {
  const qty = cleanQuantity(item.qty)
  const unitPrice = Number(item.unitPrice)
  return {
    sku: String(item.sku || ''),
    name: String(item.name || ''),
    factory: String(item.factory || ''),
    category: String(item.category || ''),
    size: String(item.size || ''),
    unit: 'تن',
    qty: qty > 0 ? qty : 1,
    unitPrice: Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0
  }
}

export function loadCart(storage) {
  return readList(storage, CART_KEY)
    .filter(i => i && i.sku)
    .map(normalizeCartItem)
}

export function saveCart(storage, list) {
  writeList(storage, CART_KEY, (Array.isArray(list) ? list : []).map(normalizeCartItem))
}

export function addToCart(storage, item) {
  const next = normalizeCartItem(item)
  if (!next.sku) throw new Error('کد کالا مشخص نیست.')
  if (!(cleanQuantity(item.qty) > 0)) throw new Error('مقدار باید بیشتر از صفر باشد.')
  const list = loadCart(storage)
  const i = list.findIndex(x => x.sku === next.sku)
  if (i >= 0) list[i] = { ...next, qty: Math.round((list[i].qty + next.qty) * 1000) / 1000 }
  else list.push(next)
  saveCart(storage, list)
  return list
}

export function updateCartQty(storage, sku, qty) {
  const q = cleanQuantity(qty)
  if (!(q > 0)) return loadCart(storage)
  const list = loadCart(storage).map(x => x.sku === sku ? { ...x, qty: q } : x)
  saveCart(storage, list)
  return list
}

export function removeFromCart(storage, sku) {
  const list = loadCart(storage).filter(x => x.sku !== sku)
  saveCart(storage, list)
  return list
}

export function clearCart(storage) {
  writeList(storage, CART_KEY, [])
}

export function cartTotals(cart = []) {
  const list = Array.isArray(cart) ? cart : []
  return {
    count: list.length,
    totalQty: Math.round(list.reduce((s, x) => s + (Number(x.qty) || 0), 0) * 1000) / 1000,
    total: Math.round(list.reduce((s, x) => s + (Number(x.qty) || 0) * (Number(x.unitPrice) || 0), 0))
  }
}

export function loadGuestRequests(storage) {
  return readList(storage, GUEST_REQUESTS_KEY)
}

export function saveGuestRequests(storage, list) {
  writeList(storage, GUEST_REQUESTS_KEY, list.slice(0, 200))
}

export function guestRequestsFor(storage, role) {
  return loadGuestRequests(storage).filter(r => r.assignedTo === role && r.status === 'pending')
}

export function createGuestProformaRequest(storage, { name = '', phone = '', note = '', items = [], vatIncluded = false, now = new Date() } = {}) {
  const customer = String(name || '').trim()
  if (!customer) throw new Error('نام و نام خانوادگی را وارد کنید.')
  const mobile = normalizeIranMobile(phone)
  if (!mobile) throw new Error('شمارهٔ موبایل معتبر ایران را وارد کنید؛ مثال: ۰۹۱۲۱۲۳۴۵۶۷')
  const rows = (Array.isArray(items) ? items : []).map(normalizeCartItem).filter(r => r.sku)
  if (!rows.length) throw new Error('حداقل یک کالا به سبد پیش‌فاکتور اضافه کنید.')
  const list = loadGuestRequests(storage)
  const recipient = getProformaRecipient(storage)
  const at = now.toISOString()
  const req = {
    id: `gpf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    number: proformaNumber(now, list.length + 1),
    customer,
    phone: mobile,
    note: String(note || '').trim(),
    items: rows,
    total: Math.round(rows.reduce((s, r) => s + r.qty * r.unitPrice, 0)),
    vatIncluded: Boolean(vatIncluded),
    status: 'pending',
    statusLabel: GUEST_STATUS_LABELS.pending,
    assignedTo: recipient,
    createdAt: at,
    history: [{ from: 'guest', to: recipient, note: 'ثبت درخواست پیش‌فاکتور توسط مشتری مهمان', at }]
  }
  list.unshift(req)
  saveGuestRequests(storage, list)
  queueWelcomeSms(storage, { name: customer, phone: mobile }, now)
  return req
}

export function advanceGuestProforma(storage, id, role, note = '') {
  const list = loadGuestRequests(storage)
  const i = list.findIndex(r => r.id === id)
  if (i < 0) return null
  const req = list[i]
  if (req.status !== 'pending' || req.assignedTo !== role || role !== GUEST_RECIPIENT_ROLE) return req
  const at = new Date().toISOString()
  const updated = {
    ...req,
    status: 'issued',
    statusLabel: GUEST_STATUS_LABELS.issued,
    issuedAt: at,
    issuedBy: role,
    history: [...(req.history || []), { from: role, to: 'issued', note: note || 'تأیید و صدور پیش‌فاکتور', at }]
  }
  list[i] = updated
  saveGuestRequests(storage, list)
  return updated
}

export function loadGuestContact(storage) {
  if (!storage) return { name: '', phone: '' }
  try {
    const raw = storage.getItem(GUEST_CONTACT_KEY)
    const obj = raw ? JSON.parse(raw) : {}
    return { name: String(obj.name || ''), phone: String(obj.phone || '') }
  } catch { return { name: '', phone: '' } }
}

export function saveGuestContact(storage, { name = '', phone = '' } = {}) {
  if (!storage) return
  try { storage.setItem(GUEST_CONTACT_KEY, JSON.stringify({ name: String(name || ''), phone: normalizeIranMobile(phone) || String(phone || '') })) } catch { /* ignore */ }
}
