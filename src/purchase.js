import { confirmDialog, faDate, faNumber, promptDialog } from './uiKit.js'
import { jpDateTime } from './jalali.js'

const STYLE_ID = 'purchase-history-styles'
const PAGE_CSS = `
.pur-page{--pur-success-bg:#e9f5ee;--pur-success:#27634b;--pur-warning-bg:#fff6df;--pur-warning:#94631c;--pur-danger-bg:#fff0ed;--pur-danger:#a43d35;--pur-neutral-bg:#eef2f0;--pur-neutral:#64746c;direction:rtl;text-align:right;color:var(--color-ink)}
.pur-page .pur-heading{margin:0;color:var(--color-forest-950);font-size:1.15rem;font-weight:900;line-height:1.8}.pur-page .pur-refresh{min-height:2.65rem;margin-block:.75rem 1rem;justify-self:start}.pur-page button:focus-visible{outline:3px solid var(--color-forest-300);outline-offset:3px}.pur-page button:disabled{cursor:not-allowed;opacity:.6}.pur-page [hidden]{display:none!important}
.pur-status{display:flex;align-items:center;gap:.6rem;margin:0;padding:.8rem .9rem;border:1px solid var(--color-line);border-radius:.75rem;background:var(--color-paper-2);color:var(--color-ink-2);font-size:.78rem;line-height:1.95}.pur-status:empty{display:none}.pur-status--loading::before{content:"";flex:none;width:1.05rem;height:1.05rem;border:2px solid currentColor;border-inline-start-color:transparent;border-radius:50%;animation:pur-spin .8s linear infinite}.pur-status--loading{color:var(--color-forest-800)}.pur-status--empty{justify-content:center;border-style:dashed;text-align:center}.pur-status--error{background:var(--pur-danger-bg);color:var(--pur-danger);border-color:var(--pur-danger)}
.pur-list{display:grid;gap:1rem;margin:1rem 0 0;padding:0;list-style:none}.pur-card{display:grid;gap:.9rem;min-width:0;padding:1.1rem;border:1px solid var(--color-line);border-radius:1rem;background:var(--color-paper-2);box-shadow:var(--shadow-card,0 4px 14px #0000000a)}.pur-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.8rem;flex-wrap:wrap}.pur-title{min-width:0}.pur-kicker{display:block;margin-bottom:.2rem;color:var(--color-forest-700);font-size:.66rem;font-weight:900}.pur-title h3{margin:0;color:var(--color-ink);font-size:.98rem;font-weight:900;line-height:1.8}.pur-reference{display:flex;align-items:baseline;gap:.3rem;min-width:0;margin:.3rem 0 0;color:var(--color-mute);font-size:.68rem}.pur-reference bdi{color:var(--color-ink-2);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.66rem;unicode-bidi:plaintext;overflow-wrap:anywhere}
.pur-state{display:inline-flex;align-items:center;gap:.35rem;max-width:100%;padding:.3rem .65rem;border-radius:999px;background:var(--pur-neutral-bg);color:var(--pur-neutral);font-size:.68rem;font-weight:900;line-height:1.7;white-space:nowrap}.pur-state::before{content:"";flex:none;width:.38rem;height:.38rem;border-radius:50%;background:currentColor}.pur-state--complete{background:var(--pur-success-bg);color:var(--pur-success)}.pur-state--partial,.pur-state--progress{background:var(--pur-warning-bg);color:var(--pur-warning)}.pur-state--cancelled{background:var(--pur-danger-bg);color:var(--pur-danger)}
.pur-meta{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.55rem;margin:0}.pur-meta>div{min-width:0;padding:.7rem;border:1px solid var(--color-line);border-radius:.7rem;background:var(--color-paper)}.pur-meta dt{color:var(--color-mute);font-size:.66rem;line-height:1.7}.pur-meta dd{margin:.2rem 0 0;color:var(--color-ink);font-size:.77rem;font-weight:800;line-height:1.8;overflow-wrap:anywhere}.pur-terms{padding-top:.85rem;border-top:1px solid var(--color-line)}
.pur-review{display:grid;gap:.35rem;margin:0;padding:.75rem .85rem;border:1px solid var(--color-line);border-radius:.7rem;background:var(--color-paper);font-size:.74rem;line-height:1.9}.pur-review strong{color:var(--color-forest-900)}.pur-review span{color:var(--color-mute);overflow-wrap:anywhere}
.pur-orders-section{display:grid;gap:.6rem;padding-top:.85rem;border-top:1px solid var(--color-line)}.pur-orders-heading{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap}.pur-orders-heading h4{margin:0;color:var(--color-ink);font-size:.84rem;font-weight:900}.pur-orders-heading span{color:var(--color-mute);font-size:.68rem}.pur-orders{display:grid;gap:.55rem;margin:0;padding:0;list-style:none}.pur-order{display:grid;gap:.55rem;min-width:0;padding:.8rem;border:1px solid var(--color-line);border-radius:.75rem;background:var(--color-paper)}.pur-order-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.65rem;flex-wrap:wrap}.pur-order-title{min-width:0}.pur-order-title h5{margin:0;font-size:.8rem;font-weight:900;line-height:1.8;overflow-wrap:anywhere}.pur-order-date{margin:.25rem 0 0;color:var(--color-mute);font-size:.68rem;line-height:1.8}.pur-order-empty{margin:0;padding:.8rem;border:1px dashed var(--color-line);border-radius:.7rem;color:var(--color-mute);font-size:.75rem;line-height:1.9;text-align:center}.pur-payment{display:flex;align-items:center;justify-content:space-between;gap:.65rem;flex-wrap:wrap;padding-top:.6rem;border-top:1px dashed var(--color-line);color:var(--color-mute);font-size:.7rem;line-height:1.8}.pur-payment span{overflow-wrap:anywhere}.pur-payment button{min-height:2.35rem;font-size:.72rem}
.pur-dialog{--pur-danger:#a43d35;position:fixed;inset:0;z-index:150;display:grid;place-items:center;padding:1rem;background:color-mix(in srgb,var(--brand-primary) 58%,transparent);backdrop-filter:blur(5px);direction:rtl;color:var(--color-ink)}.pur-dialog .sy-dialog{position:relative;width:100%;max-width:35rem;max-height:90vh;max-height:calc(100dvh - 2rem);overflow:auto;padding:1.5rem;border:1px solid var(--color-line);border-radius:1.25rem;background:var(--color-paper);box-shadow:var(--shadow-lift,0 12px 30px #0003);direction:rtl;text-align:right;font-family:inherit}.pur-dialog .sy-dialog-close{position:absolute;inset-inline-end:.85rem;top:.85rem;display:grid;place-items:center;width:2.2rem;height:2.2rem;padding:0;border:0;border-radius:50%;background:var(--color-paper-2);color:var(--color-ink-2);font-size:1.35rem;line-height:1;cursor:pointer}.pur-dialog .sy-dialog-head{display:grid;gap:.45rem;padding-inline-end:2rem}.pur-dialog .sy-dialog-head h2{margin:0;color:var(--color-forest-950);font-size:1.2rem;font-weight:900;line-height:1.7}.pur-dialog .sy-dialog-head p{margin:0;color:var(--color-mute);font-size:.78rem;line-height:1.95;white-space:pre-line}.pur-dialog .sy-dialog-form{display:grid;gap:1rem;margin-top:1.25rem}.pur-dialog .sy-dialog-form label small{font-weight:500}.pur-dialog .sy-dialog-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:.65rem;padding-top:.25rem}.pur-dialog .sy-dialog-actions button{min-width:7rem;min-height:2.7rem}.pur-dialog button:focus-visible{outline:3px solid var(--color-forest-300);outline-offset:3px}
:root[data-theme="dark"] .pur-page{--pur-success-bg:color-mix(in srgb,var(--brand-primary) 22%,var(--t-surface));--pur-success:var(--color-forest-300);--pur-warning-bg:#3c3221;--pur-warning:#f1cb83;--pur-danger-bg:#402725;--pur-danger:#f0b2ac;--pur-neutral-bg:var(--color-paper-2);--pur-neutral:var(--color-mute)}:root[data-theme="dark"] .pur-card{background:var(--t-surface);border-color:var(--color-line)}:root[data-theme="dark"] .pur-meta>div,:root[data-theme="dark"] .pur-order,:root[data-theme="dark"] .pur-review{background:var(--t-surface);border-color:var(--color-line)}:root[data-theme="dark"] .pur-dialog{background:color-mix(in srgb,var(--brand-primary) 58%,transparent)}:root[data-theme="dark"] .pur-dialog .sy-dialog{background:var(--t-surface);border-color:var(--color-line)}
@media(max-width:560px){.pur-card{padding:.9rem}.pur-card-head{align-items:stretch;flex-direction:column}.pur-meta{grid-template-columns:repeat(2,minmax(0,1fr))}.pur-payment{align-items:stretch;flex-direction:column}.pur-payment button{width:100%}.pur-dialog{padding:.75rem}.pur-dialog .sy-dialog{padding:1.15rem}.pur-dialog .sy-dialog-actions{flex-direction:column-reverse}.pur-dialog .sy-dialog-actions button{width:100%}}
@media(max-width:380px){.pur-meta{grid-template-columns:1fr}.pur-order-head{align-items:stretch;flex-direction:column}.pur-state{align-self:flex-start}}
@media(prefers-reduced-motion:reduce){.pur-page *,.pur-dialog *{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
@keyframes pur-spin{to{transform:rotate(360deg)}}
`

const STATUS_LABELS = {
  pending: 'در انتظار تأیید', confirmed: 'تأییدشده', quality_check: 'کنترل کیفیت',
  quality_control: 'کنترل کیفیت', loading: 'در حال بارگیری', shipped: 'ارسال شده',
  delivered: 'تحویل شده', cancelled: 'لغو شده'
}
const CHECKOUT_METHODS = {
  direct_payment: { label: 'پرداخت مستقیم', description: 'ثبت مبلغ کامل پیش از تأیید سفارش' },
  proforma: { label: 'پیش‌فاکتور', description: 'تأیید مدرک پیش‌فاکتور پیش از تأیید سفارش' },
  expert_confirmation: { label: 'تأیید کارشناسی', description: 'بررسی عملیات پیش از تأیید سفارش' },
  post_settlement: { label: 'تسویه پس از تحویل', description: 'پرداخت پس از تحویل سفارش' },
  deposit: { label: 'پیش‌پرداخت', description: 'ثبت درصد پیش‌پرداخت پیش از تأیید سفارش' },
  approved_credit: { label: 'اعتبار تأییدشده برای این خرید', description: 'تأیید مدیر فقط برای همین خرید؛ بدون اعتبار عمومی' }
}
const PAYMENT_METHODS = {
  bank_transfer: 'انتقال بانکی', cash: 'نقدی', cheque: 'چک', other: 'سایر روش‌ها'
}
const REVIEW_LABELS = { pending: 'در انتظار بررسی', approved: 'تأییدشده', rejected: 'ردشده' }
const ERROR_LABELS = {
  'Invalid selection': 'انتخاب معتبر نیست؛ باید ۲ تا ۳۲ پیشنهاد انتخاب شود.',
  'Duplicate or missing offer': 'پیشنهاد تکراری یا ناقص وجود دارد؛ فهرست پیشنهادها را تازه کنید.',
  'Choose one offer per request from at least two vendors': 'برای هر درخواست فقط یک پیشنهاد و در کل حداقل دو فروشنده انتخاب کنید.',
  'Choose one offer per request': 'برای هر درخواست فقط یک پیشنهاد انتخاب کنید.',
  'Store access denied': 'این حساب مجوز ثبت خرید برای یکی از فروشندگان را ندارد.',
  'Offer access denied': 'این پیشنهاد متعلق به حساب شما نیست.',
  'Offer is no longer available': 'این پیشنهاد دیگر قابل انتخاب نیست؛ فهرست را تازه کنید.',
  'An active order already exists for this request': 'برای این درخواست قبلاً سفارش فعال ثبت شده است.',
  'Invalid checkout method': 'روش پرداخت انتخاب‌شده پشتیبانی نمی‌شود.',
  'Invalid deposit percentage': 'درصد پیش‌پرداخت باید مثبت، حداکثر ۱۰۰ و حداکثر دو رقم اعشار باشد.',
  'Deposit percentage is only valid for deposit checkout': 'درصد پیش‌پرداخت فقط برای روش پیش‌پرداخت معتبر است.',
  'Idempotency payload mismatch': 'این انتخاب قبلاً با شرایط متفاوت ثبت شده؛ فهرست خریدها را بررسی کنید.',
  'Payment exceeds order total': 'مبلغ پرداخت از باقی‌ماندهٔ سفارش بیشتر است.',
  'Invalid amount': 'مبلغ پرداخت باید مثبت و حداکثر دو رقم اعشار باشد.',
  'Payment date is in the future': 'تاریخ پرداخت نمی‌تواند در آینده باشد.',
  'Reference too long': 'شماره پیگیری نمی‌تواند بیشتر از ۱۲۰ نویسه باشد.',
  'Order is not finance-ready': 'این سفارش برای ثبت پرداخت در وضعیت مالی معتبر نیست.',
  'Not allowed for this order': 'این حساب مجوز ثبت پرداخت برای سفارش را ندارد.',
  'Authentication required': 'برای ثبت این عملیات باید وارد سامانه شوید.',
  'ورود به دیتابیس الزامی است': 'برای ثبت این عملیات ابتدا وارد حساب شوید.',
  'پیشنهاد باید دقیقاً همه اقلام درخواست را پوشش دهد': 'پیشنهاد باید دقیقاً همه اقلام درخواست را با مقدار و واحد یکسان پوشش دهد.',
  'قلم پیشنهاد با درخواست تطبیق ندارد': 'کالا، مقدار یا واحد این قلم با درخواست دقیق تطبیق ندارد.',
  'کالا، واحد یا مقدار پیشنهاد با درخواست تطبیق ندارد': 'کالا، واحد یا مقدار پیشنهاد با درخواست دقیق تطبیق ندارد.',
  'مبلغ پیشنهاد با مجموع اقلام تطبیق ندارد': 'مبلغ کل پیشنهاد با مجموع قیمت اقلام یکسان نیست.',
  'اقلام و مبلغ پیشنهاد سازگار نیستند': 'اقلام یا مبلغ پیشنهاد پیش از ساخت سفارش تغییر کرده است؛ پیشنهاد را دوباره بررسی کنید.'
}
const checkoutBusy = new Set()
const paymentBusy = new Set()

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = PAGE_CSS
  ;(document.head || document.documentElement).appendChild(style)
}

function safeDate(value) {
  if (!value) return 'ثبت نشده'
  try {
    return Number.isNaN(new Date(value).getTime()) ? 'تاریخ نامشخص' : faDate(value)
  } catch {
    return 'تاریخ نامشخص'
  }
}

function purchaseError(error, fallback) {
  const raw = String(error?.message || error || '').trim()
  if (!raw) return fallback
  if (ERROR_LABELS[raw]) return ERROR_LABELS[raw]
  if (/relation.*does not exist|schema cache|could not find.*function|PGRST202|404/i.test(raw)) {
    return 'این بخش موقتاً در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.'
  }
  if (/failed to fetch|networkerror|network request failed|timeout/i.test(raw)) {
    return 'نتیجهٔ درخواست قطعی دریافت نشد؛ لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'
  }
  // Use a safe Persian fallback.
  return fallback
}

function notify(callback, message, tone = 'success') {
  try { callback?.(message, tone) } catch { /* Toast rendering must not change checkout idempotency. */ }
}

function openStyledDialog(open) {
  const existing = new Set(document.querySelectorAll('.sy-dialog-backdrop'))
  const promise = open()
  const backdrop = [...document.querySelectorAll('.sy-dialog-backdrop')].find(element => !existing.has(element))
  backdrop?.classList.add('pur-dialog')
  return promise
}

function latestDialog() {
  return [...document.querySelectorAll('.sy-dialog-backdrop')].at(-1) || null
}

function element(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = String(text)
  return node
}

function orderOf(part) {
  return Array.isArray(part?.ls_orders) ? part.ls_orders[0] : part?.ls_orders
}

function purchaseOf(part) {
  return Array.isArray(part?.ls_purchases_021) ? part.ls_purchases_021[0] : part?.ls_purchases_021
}

function statusLabel(status) {
  return STATUS_LABELS[status] || 'وضعیت نامشخص'
}

function statusTone(status) {
  if (status === 'delivered') return 'complete'
  if (status === 'cancelled') return 'cancelled'
  if (['shipped', 'loading', 'confirmed', 'quality_check', 'quality_control'].includes(status)) return 'progress'
  return 'neutral'
}

function deliveryTone(state) {
  if (state === 'تحویل کامل') return 'complete'
  if (state === 'تحویل جزئی') return 'partial'
  if (state === 'لغو شده') return 'cancelled'
  return 'neutral'
}

function checkoutMethodLabel(value) {
  return CHECKOUT_METHODS[value]?.label || 'روش ثبت‌شده در سامانه'
}

function reference(label, value) {
  const row = element('p', 'pur-reference')
  row.append(document.createTextNode(`${label}: `))
  const code = element('bdi', '', value ?? 'ثبت نشده')
  code.dir = 'ltr'
  row.append(code)
  return row
}

function metric(label, value) {
  const row = element('div')
  row.append(element('dt', '', label), element('dd', '', value))
  return row
}

function badge(label, tone) {
  return element('span', `pur-state pur-state--${tone}`, label)
}

function numeric(value) {
  if (value == null || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function money(value) {
  const number = numeric(value)
  return number == null ? 'ثبت نشده' : `${faNumber(number)} ریال`
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function normalizeDigits(value) {
  return String(value ?? '')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٫/g, '.').replace(/[٬,\s]/g, '').trim()
}

function parseAmount(value) {
  const text = normalizeDigits(value)
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null
  const amount = Number(text)
  return Number.isFinite(amount) && amount > 0 ? roundMoney(amount) : null
}

function parsePercent(value) {
  const amount = parseAmount(value)
  return amount != null && amount <= 100 ? amount : null
}

function idem() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function storageRead(key) {
  if (typeof sessionStorage === 'undefined') return null
  try { return JSON.parse(sessionStorage.getItem(key) || 'null') } catch { return null }
}

function storageWrite(key, value) {
  if (typeof sessionStorage === 'undefined') return
  try { sessionStorage.setItem(key, JSON.stringify(value)) } catch { /* The server still enforces idempotency. */ }
}

function storageRemove(key) {
  if (typeof sessionStorage === 'undefined') return
  try { sessionStorage.removeItem(key) } catch { /* Storage cleanup is best-effort. */ }
}

function checkoutStorageKey(offers) {
  return `sazeyar.checkout.${[...offers].sort().join(',')}`
}

function paymentStorageKey(orderId) {
  return `sazeyar.payment.${orderId}`
}

function sameOffers(stored, offers) {
  return Array.isArray(stored?.offers) && JSON.stringify([...stored.offers].sort()) === JSON.stringify([...offers].sort())
}

function activePayments(order) {
  return Array.isArray(order?.ls_payments) ? order.ls_payments : []
}

function paidAmount(order) {
  return roundMoney(activePayments(order)
    .filter(row => ['pending', 'confirmed'].includes(row.status))
    .reduce((sum, row) => sum + (numeric(row.amount) || 0), 0))
}

function paymentSummary(order) {
  const rows = activePayments(order)
  const pending = roundMoney(rows.filter(row => row.status === 'pending').reduce((sum, row) => sum + (numeric(row.amount) || 0), 0))
  const confirmed = roundMoney(rows.filter(row => row.status === 'confirmed').reduce((sum, row) => sum + (numeric(row.amount) || 0), 0))
  const parts = []
  if (confirmed > 0) parts.push(`${faNumber(confirmed)} ریال تأییدشده`)
  if (pending > 0) parts.push(`${faNumber(pending)} ریال در انتظار تأیید`)
  if (rows.some(row => row.status === 'refunded')) parts.push('بازگشت وجه ثبت شده')
  return parts.join(' · ') || 'پرداختی ثبت نشده است'
}

function canRecordPayment(order, purchase) {
  const total = numeric(order?.total_amount)
  if (!order?.id || total == null || total <= 0 || order.currency !== 'IRR' || order.status === 'cancelled') return false
  if (order.status === 'delivered' && purchase?.checkout_method !== 'post_settlement') return false
  return roundMoney(total - paidAmount(order)) > 0
}

function renderOrderPart(part, purchase, onPayment) {
  const order = orderOf(part)
  const row = element('li', 'pur-order')
  const head = element('div', 'pur-order-head')
  const title = element('div', 'pur-order-title')
  title.append(element('h5', '', order?.order_number ? `سفارش ${order.order_number}` : 'سفارش ثبت‌شده'))
  title.append(reference('شماره سفارش', order?.order_number || 'ثبت نشده'))
  title.append(element('p', 'pur-order-date', `زمان ثبت سفارش: ${safeDate(order?.created_at)}`))
  head.append(title, badge(statusLabel(order?.status), statusTone(order?.status)))
  row.append(head)
  if (!order) {
    row.append(element('p', 'pur-order-empty', 'اطلاعات این سفارش دریافت نشد.'))
    return row
  }
  const payment = element('div', 'pur-payment')
  payment.append(element('span', '', `پرداخت: ${paymentSummary(order)}`))
  if (canRecordPayment(order, purchase)) {
    const button = element('button', 'secondary-button', 'ثبت پیگیری پرداخت')
    button.type = 'button'
    button.dataset.purchasePayment = String(order.id)
    button.setAttribute('aria-label', `ثبت پیگیری پرداخت برای سفارش ${order.order_number || 'ثبت نشده'}`)
    button.onclick = () => onPayment?.(String(order.id))
    payment.append(button)
  }
  row.append(payment)
  return row
}

function renderPurchase(purchase, options = {}) {
  const parts = Array.isArray(purchase?.ls_purchase_parts_021) ? purchase.ls_purchase_parts_021 : []
  const state = deliveryState(parts)
  const card = element('li', 'pur-card')
  const head = element('div', 'pur-card-head')
  const title = element('div', 'pur-title')
  title.append(element('span', 'pur-kicker', parts.length > 1 ? 'خرید ترکیبی ثبت‌شده' : 'خرید ثبت‌شده'))
  title.append(element('h3', '', parts.length > 1 ? 'خرید چندفروشنده‌ای' : 'سفارش خرید ثبت‌شده'))
  head.append(title, badge(state, deliveryTone(state)))

  const meta = element('dl', 'pur-meta')
  meta.append(
    metric('زمان ثبت خرید', safeDate(purchase?.created_at)),
    metric('تعداد پیشنهادها', Array.isArray(purchase?.offers) ? faNumber(purchase.offers.length) : 'ثبت نشده'),
    metric('تعداد سفارش‌ها', faNumber(parts.length))
  )

  const terms = element('dl', 'pur-meta pur-terms')
  const orderTotals = parts.map(part => numeric(orderOf(part)?.total_amount))
  const derivedTotal = orderTotals.length && orderTotals.every(value => value != null)
    ? roundMoney(orderTotals.reduce((sum, value) => sum + value, 0))
    : null
  terms.append(
    metric('روش پرداخت', checkoutMethodLabel(purchase?.checkout_method)),
    metric('مبلغ کل خرید', money(purchase?.total_amount ?? derivedTotal)),
    metric('پیش‌پرداخت', purchase?.checkout_method === 'deposit' && numeric(purchase.deposit_percent) != null ? `${faNumber(purchase.deposit_percent)}٪` : 'ثبت نشده')
  )
  card.append(head, meta, terms)

  if (purchase?.checkout_method === 'deposit' && numeric(purchase.deposit_percent) != null) {
    const deposit = element('p', 'pur-review')
    deposit.append(element('strong', '', `پیش‌پرداخت این خرید: ${faNumber(purchase.deposit_percent)}٪`))
    deposit.append(element('span', '', 'درصد ذخیره‌شدهٔ همین خرید اعمال می‌شود و با خریدهای بعدی تغییر نمی‌کند.'))
    card.append(deposit)
  }
  if (['expert_confirmation', 'approved_credit'].includes(purchase?.checkout_method)) {
    const review = element('div', 'pur-review')
    review.setAttribute('role', 'status')
    review.append(element('strong', '', `وضعیت بررسی: ${REVIEW_LABELS[purchase.review_status] || 'ثبت نشده'}`))
    if (purchase.review_note) review.append(element('span', '', `یادداشت بررسی: ${purchase.review_note}`))
    if (purchase.reviewed_at) review.append(element('span', '', `زمان بررسی: ${safeDate(purchase.reviewed_at)}`))
    if (purchase.checkout_method === 'approved_credit') review.append(element('span', '', 'این تأیید فقط برای همین خرید است و اعتبار خرید عمومی ایجاد نمی‌کند.'))
    card.append(review)
  }

  const section = element('section', 'pur-orders-section')
  const heading = element('div', 'pur-orders-heading')
  heading.append(element('h4', '', 'سفارش‌های این خرید'), element('span', '', `${faNumber(parts.length)} سفارش`))
  const orders = element('ol', 'pur-orders')
  orders.setAttribute('aria-label', 'سفارش‌های مرتبط با این خرید')
  if (parts.length) parts.forEach(part => orders.append(renderOrderPart(part, purchase, options.onPayment)))
  else orders.append(element('li', 'pur-order-empty', 'سفارشی برای این خرید دریافت نشد.'))
  section.append(heading, orders)
  card.append(section)
  return card
}

export function deliveryState(parts) {
  const statuses = (Array.isArray(parts) ? parts : []).map(part => orderOf(part)?.status)
  if (!statuses.length || statuses.some(status => status == null || status === '')) return 'اطلاعات ناقص'
  const delivered = statuses.filter(status => status === 'delivered').length
  if (delivered === statuses.length) return 'تحویل کامل'
  if (delivered) return 'تحویل جزئی'
  return statuses.every(status => status === 'cancelled') ? 'لغو شده' : 'تحویل ثبت نشده'
}

export async function showPurchases(button, db, toast, refresh) {
  const panel = button.parentElement
  const out = panel?.querySelector('ol')
  const message = panel?.querySelector('.pur-status') || panel?.querySelector('[role="status"]') || panel?.querySelector('p')
  if (!panel || !out || !message || button.disabled) return

  ensureStyles()
  const originalText = button.textContent
  panel.classList.add('pur-page')
  panel.dir = 'rtl'
  panel.querySelector('h2')?.classList.add('pur-heading')
  button.classList.add('secondary-button', 'pur-refresh')
  button.type = 'button'
  out.classList.add('pur-list')
  out.setAttribute('aria-label', 'فهرست خریدهای چندفروشنده‌ای')
  message.classList.add('pur-status')
  message.setAttribute('role', 'status')
  message.setAttribute('aria-live', 'polite')
  button.disabled = true
  button.textContent = 'در حال دریافت…'
  button.setAttribute('aria-busy', 'true')
  panel.setAttribute('aria-busy', 'true')
  out.hidden = true
  out.replaceChildren()
  message.className = 'pur-status pur-status--loading'
  message.textContent = 'در حال دریافت خریدها، شرایط پرداخت و سفارش‌های مرتبط…'

  const reloadPurchases = typeof refresh === 'function' ? refresh : () => showPurchases(button, db, toast, refresh)
  const onPayment = orderId => recordPayment(orderId, db, toast, reloadPurchases)
  try {
    const { data, error } = await db.from('ls_purchases_021')
      .select('id,created_at,offers,checkout_method,deposit_percent,total_amount,review_status,review_note,reviewed_at,ls_purchase_parts_021(order_id,ls_orders(id,order_number,status,created_at,total_amount,currency,ls_payments(id,amount,status,method,paid_at)))')
      .order('created_at', { ascending: false })
      .limit(30)
    if (panel.isConnected === false) return
    if (error) throw error
    if (!Array.isArray(data) || data.some(purchase => !purchase || typeof purchase !== 'object')) throw new Error('پاسخ فهرست خریدها معتبر نیست.')
    const items = data.map(purchase => renderPurchase(purchase, { onPayment }))
    if (!items.length) {
      message.className = 'pur-status pur-status--empty'
      message.textContent = 'خریدی ثبت نشده است. پس از پذیرش یک پیشنهاد، خرید و سفارش‌های آن اینجا نمایش داده می‌شود.'
      return
    }
    out.replaceChildren(...items)
    out.hidden = false
    message.className = 'pur-status'
    message.textContent = `${faNumber(items.length)} خرید اخیر${items.length === 30 ? ' یا کمتر' : ''} نمایش داده می‌شود.`
  } catch (error) {
    if (panel.isConnected === false) return
    out.hidden = true
    out.replaceChildren()
    message.className = 'pur-status pur-status--error'
    message.setAttribute('role', 'alert')
    message.textContent = purchaseError(error, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.')
  } finally {
    button.disabled = false
    button.removeAttribute('aria-busy')
    button.textContent = originalText
    panel.removeAttribute('aria-busy')
  }
}

async function loadCheckoutConfig(db) {
  if (!db || typeof db.rpc !== 'function') throw new Error('لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.')
  const { data, error } = await db.rpc('ls_checkout_config_036')
  if (error) throw error
  const methods = Array.isArray(data?.methods) ? [...new Set(data.methods.filter(method => Object.hasOwn(CHECKOUT_METHODS, method)))] : []
  const defaultDeposit = numeric(data?.deposit_percent)
  if (!methods.length || defaultDeposit == null || defaultDeposit <= 0 || defaultDeposit > 100) {
    throw new Error('روش‌های پرداخت موقتاً در دسترس نیستند؛ لطفاً بعداً تلاش کنید.')
  }
  return { methods, defaultDeposit }
}

async function performCheckout(offers, db, toast, refresh, button = null) {
  if (!db || !offers.length) return null
  const key = checkoutStorageKey(offers)
  if (checkoutBusy.has(key)) return null
  checkoutBusy.add(key)
  const originalText = button?.textContent
  if (button) {
    button.disabled = true
    button.textContent = 'در حال آماده‌سازی…'
    button.setAttribute('aria-busy', 'true')
  }
  let committed = false
  try {
    const config = await loadCheckoutConfig(db)
    const stored = storageRead(key)
    const prior = sameOffers(stored, offers) ? stored : null
    const preferredMethod = config.methods.includes(prior?.method) ? prior.method : config.methods.includes('direct_payment') ? 'direct_payment' : config.methods[0]
    const methodDescriptions = config.methods.map(method => `${CHECKOUT_METHODS[method].label}: ${CHECKOUT_METHODS[method].description}.`).join('\n')
    const selection = openStyledDialog(() => promptDialog('روش پرداخت و شرایط خرید', [
      {
        name: 'method', label: 'روش پرداخت', type: 'select', required: true, value: preferredMethod,
        options: config.methods.map(method => ({ value: method, label: CHECKOUT_METHODS[method].label }))
      },
      {
        name: 'deposit', label: 'درصد پیش‌پرداخت', type: 'text', inputmode: 'decimal',
        value: prior?.depositPercent ?? config.defaultDeposit, hint: 'فقط برای روش پیش‌پرداخت استفاده می‌شود؛ حداکثر دو رقم اعشار.'
      }
    ], {
      description: `${methodDescriptions}\n\nبا ثبت خرید، سفارش ساخته می‌شود و موجودی کالا رزرو می‌شود. اگر نتیجهٔ ثبت مشخص نشد، همین انتخاب را دوباره تأیید کنید؛ خرید تکراری ساخته نمی‌شود.`,
      confirmText: 'ادامه', cancelText: 'انصراف', danger: false
    }))
    const dialog = latestDialog()
    const methodField = dialog?.querySelector('[name="method"]')
    const depositField = dialog?.querySelector('[name="deposit"]')
    const syncDeposit = () => {
      if (!depositField) return
      const enabled = methodField?.value === 'deposit'
      depositField.disabled = !enabled
      depositField.required = enabled
    }
    methodField?.addEventListener('change', syncDeposit)
    syncDeposit()
    const values = await selection
    if (!values) return null
    const method = String(values.method || '')
    if (!config.methods.includes(method)) {
      notify(toast, 'روش پرداخت معتبر نیست؛ دوباره انتخاب کنید.', 'error')
      return null
    }
    const depositPercent = method === 'deposit' ? parsePercent(values.deposit) : null
    if (method === 'deposit' && depositPercent == null) {
      notify(toast, 'درصد پیش‌پرداخت باید مثبت، حداکثر ۱۰۰ و حداکثر دو رقم اعشار باشد.', 'error')
      return null
    }
    const sortedOffers = [...offers].sort()
    const summary = method === 'deposit'
      ? `روش پرداخت: ${CHECKOUT_METHODS[method].label} با پیش‌پرداخت ${faNumber(depositPercent)}٪`
      : `روش پرداخت: ${CHECKOUT_METHODS[method].label}`
    const approved = await openStyledDialog(() => confirmDialog('تأیید نهایی خرید', `${faNumber(sortedOffers.length)} پیشنهاد انتخاب شده است.\n${summary}\nسفارش ساخته می‌شود و موجودی رزرو خواهد شد.`, {
      confirmText: sortedOffers.length === 1 ? 'ثبت سفارش' : 'ثبت سفارش‌ها', cancelText: 'بازگشت', danger: false
    }))
    if (!approved) return null
    const intent = { offers: sortedOffers, method, depositPercent }
    storageWrite(key, intent)
    if (button) button.textContent = 'در حال ثبت خرید…'
    const result = sortedOffers.length === 1
      ? await db.rpc('ls_checkout_single_036', { p_offer: sortedOffers[0], p_method: method, p_deposit_percent: depositPercent })
      : await db.rpc('ls_checkout_021', { p_offers: sortedOffers, p_method: method, p_deposit_percent: depositPercent })
    if (result?.error) throw result.error
    committed = true
    storageRemove(key)
    const receipt = result?.data == null || result.data === '' ? ' فهرست خریدها را بررسی کنید.' : ''
    notify(toast, `خرید ثبت شد.${receipt}`)
    try {
      await refresh?.()
    } catch {
      notify(toast, 'خرید ثبت شد، اما تازه‌سازی فهرست ممکن نشد؛ فهرست خریدها را دوباره دریافت کنید.', 'warning')
    }
    return result?.data ?? true
  } catch (error) {
    const detail = purchaseError(error, 'نتیجهٔ قطعی ثبت خرید دریافت نشد.')
    notify(toast, committed
      ? 'خرید ثبت شد، اما تازه‌سازی فهرست ممکن نشد. فهرست خریدها را بررسی کنید.'
      : `${detail} اگر نتیجهٔ ثبت مشخص نشد، همین انتخاب را دوباره تأیید کنید؛ خرید تکراری ساخته نمی‌شود.`, committed ? 'warning' : 'error')
    return null
  } finally {
    checkoutBusy.delete(key)
    if (button?.isConnected) {
      button.disabled = false
      button.removeAttribute('aria-busy')
      button.textContent = originalText || ''
      button.focus?.({ preventScroll: true })
    }
  }
}

export async function checkout(button, db, toast, refresh) {
  if (button?.disabled) return null
  const selected = [...document.querySelectorAll('[data-purchase-offer]:checked')]
  const offers = selected.map(input => String(input.value || '').trim())
  const rfqs = selected.map(input => String(input.name || '').trim())
  const vendors = selected.map(input => String(input.dataset.vendor || '').trim())
  const valid = selected.length >= 2 && selected.length <= 32 &&
    offers.every(Boolean) && new Set(offers).size === offers.length &&
    rfqs.every(Boolean) && new Set(rfqs).size === rfqs.length &&
    vendors.every(Boolean) && new Set(vendors).size >= 2
  if (!valid) {
    notify(toast, 'از هر درخواست یک پیشنهاد و از حداقل دو فروشنده انتخاب کنید (۲ تا ۳۲ پیشنهاد).', 'error')
    return null
  }
  ensureStyles()
  return performCheckout(offers, db, toast, refresh, button)
}

export async function checkoutOffer(offerId, db, toast, refresh) {
  const id = String(offerId || '').trim()
  if (!id) {
    notify(toast, 'پیشنهاد انتخاب‌شده معتبر نیست؛ فهرست را تازه کنید.', 'error')
    return null
  }
  ensureStyles()
  return performCheckout([id], db, toast, refresh)
}

export async function recordPayment(orderId, db, toast, refresh) {
  const id = String(orderId || '').trim()
  if (!id || !db || paymentBusy.has(id)) return null
  if (typeof document === 'undefined') return null
  ensureStyles()
  paymentBusy.add(id)
  const button = [...document.querySelectorAll('[data-purchase-payment]')].find(node => node.dataset.purchasePayment === id)
  const originalText = button?.textContent
  if (button) {
    button.disabled = true
    button.textContent = 'در حال بررسی…'
    button.setAttribute('aria-busy', 'true')
  }
  const key = paymentStorageKey(id)
  try {
    const [orderResult, partResult, paymentsResult] = await Promise.all([
      db.from('ls_orders').select('id,order_number,total_amount,currency,status').eq('id', id).maybeSingle(),
      db.from('ls_purchase_parts_021').select('purchase_id,ls_purchases_021(checkout_method,deposit_percent)').eq('order_id', id).maybeSingle(),
      db.from('ls_payments').select('id,amount,status').eq('order_id', id).in('status', ['pending', 'confirmed'])
    ])
    if (orderResult.error) throw orderResult.error
    if (partResult.error) throw partResult.error
    if (paymentsResult.error) throw paymentsResult.error
    const order = orderResult.data
    const purchase = purchaseOf(partResult.data)
    const total = numeric(order?.total_amount)
    if (!order?.id || total == null || total <= 0 || order.currency !== 'IRR') throw new Error('این سفارش برای ثبت پرداخت در وضعیت مالی معتبر نیست.')
    if (order.status === 'cancelled' || (order.status === 'delivered' && purchase?.checkout_method !== 'post_settlement')) {
      throw new Error('ثبت پرداخت برای وضعیت فعلی این سفارش مجاز نیست.')
    }
    const paymentRows = Array.isArray(paymentsResult.data) ? paymentsResult.data : []
    const paid = roundMoney(paymentRows.reduce((sum, row) => sum + (numeric(row.amount) || 0), 0))
    const remaining = roundMoney(total - paid)
    if (remaining <= 0) {
      notify(toast, 'برای این سفارش مبلغی برای ثبت باقی نمانده است.', 'warning')
      return null
    }
    const requiredDeposit = purchase?.checkout_method === 'deposit' && numeric(purchase.deposit_percent) != null
      ? roundMoney(total * Number(purchase.deposit_percent) / 100)
      : null
    const defaultAmount = requiredDeposit != null ? Math.max(0, roundMoney(requiredDeposit - paid)) || remaining : remaining
    const stored = storageRead(key)
    const prior = stored?.orderId === id ? stored : null
    const selection = openStyledDialog(() => promptDialog('ثبت پیگیری پرداخت', [
      { name: 'amount', label: 'مبلغ پرداخت (ریال)', type: 'text', inputmode: 'decimal', required: true, value: prior?.amount ?? faNumber(defaultAmount), maxlength: 30, hint: `حداکثر باقی‌مانده: ${money(remaining)}؛ حداکثر دو رقم اعشار.` },
      { name: 'method', label: 'روش پرداخت', type: 'select', required: true, value: PAYMENT_METHODS[prior?.method] ? prior.method : 'bank_transfer', options: Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label })) },
      { name: 'reference', label: 'شماره پیگیری بانکی', maxlength: 120, value: prior?.bankReference || '', placeholder: 'شماره پیگیری واریز' },
      { name: 'paid_at', label: 'تاریخ و ساعت پرداخت (شمسی)', html: jpDateTime('', prior?.paidAt || '', { name: 'paid_at' }), hint: 'زمان واریز را از تقویم شمسی انتخاب کنید؛ آینده مجاز نیست.' }
    ], {
      description: `سفارش ${order.order_number || 'ثبت نشده'} · باقی‌مانده: ${money(remaining)}.\nثبت این اطلاعات به معنی تأیید مالی نیست و پس از بررسی در وضعیت پرداخت دیده می‌شود. اگر قبلاً تلاش کرده‌اید، مقدار و روش را تغییر ندهید تا ثبت تکراری رخ ندهد.`,
      confirmText: 'ادامه', cancelText: 'انصراف', danger: false
    }))
    const paymentDialog = latestDialog()
    const methodField = paymentDialog?.querySelector('[name="method"]')
    const referenceField = paymentDialog?.querySelector('[name="reference"]')
    const syncReference = () => {
      if (referenceField) referenceField.required = methodField?.value === 'bank_transfer'
    }
    methodField?.addEventListener('change', syncReference)
    syncReference()
    const values = await selection
    if (!values) return null
    const amount = parseAmount(values.amount)
    const method = String(values.method || '')
    const bankReference = String(values.reference || '').trim()
    if (amount == null || amount > remaining) {
      notify(toast, `مبلغ پرداخت باید مثبت و حداکثر ${money(remaining)} باشد.`, 'error')
      return null
    }
    if (!Object.hasOwn(PAYMENT_METHODS, method)) {
      notify(toast, 'روش پرداخت معتبر نیست.', 'error')
      return null
    }
    if (method === 'bank_transfer' && bankReference.length < 4) {
      notify(toast, 'برای انتقال بانکی، شماره پیگیری واریز با حداقل ۴ نویسه وارد کنید.', 'error')
      return null
    }
    if (bankReference.length > 120) {
      notify(toast, 'شماره پیگیری نمی‌تواند بیشتر از ۱۲۰ نویسه باشد.', 'error')
      return null
    }
    const paidAt = values.paid_at ? new Date(values.paid_at) : null
    if (values.paid_at && Number.isNaN(paidAt.getTime())) {
      notify(toast, 'تاریخ و ساعت پرداخت را به شکل شمسی مانند ۱۴۰۵/۰۸/۲۹ ۱۳:۳۰ وارد کنید.', 'error')
      return null
    }
    if (paidAt && paidAt.getTime() > Date.now()) {
      notify(toast, 'تاریخ پرداخت معتبر نیست یا در آینده قرار دارد.', 'error')
      return null
    }
    const payload = {
      orderId: id,
      amount,
      method,
      bankReference,
      tracking: '',
      paidAt: paidAt ? paidAt.toISOString() : null,
      idempotency: typeof prior?.idempotency === 'string' && prior.idempotency.length >= 8 ? prior.idempotency : idem()
    }
    const approved = await openStyledDialog(() => confirmDialog('تأیید ثبت پرداخت', `مبلغ ${money(amount)} با روش ${PAYMENT_METHODS[method]} برای سفارش ${order.order_number || 'ثبت نشده'} ثبت شود؟\nاین پرداخت پس از بررسی مالی وضعیت آن مشخص می‌شود.`, {
      confirmText: 'ثبت پرداخت', cancelText: 'بازگشت', danger: false
    }))
    if (!approved) return null
    storageWrite(key, payload)
    if (button) button.textContent = 'در حال ثبت…'
    const { data, error } = await db.rpc('ls_finance_record_payment', {
      p_order: id,
      p_amount: payload.amount,
      p_method: payload.method,
      p_bank_reference: payload.bankReference,
      p_tracking: payload.tracking,
      p_paid_at: payload.paidAt,
      p_idempotency: payload.idempotency
    })
    if (error) throw error
    storageRemove(key)
    notify(toast, 'پرداخت ثبت شد و در وضعیت مالی سفارش قابل پیگیری است.')
    try {
      await refresh?.()
    } catch {
      notify(toast, 'پرداخت ثبت شد، اما تازه‌سازی فهرست ممکن نشد؛ دوباره دریافت کنید.', 'warning')
    }
    return data ?? true
  } catch (error) {
    const detail = purchaseError(error, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.')
    notify(toast, /idempotency payload mismatch/i.test(String(error?.message || error))
      ? 'این تلاش با پرداخت ثبت‌شده مطابقت ندارد؛ ثبت تکراری انجام نشد. فهرست پرداخت‌ها را بررسی کنید.'
      : `${detail} اگر نتیجهٔ ثبت مشخص نشد، همین فرم را دوباره ثبت کنید؛ ثبت تکراری انجام نمی‌شود.`, 'error')
    return null
  } finally {
    paymentBusy.delete(id)
    if (button?.isConnected) {
      button.disabled = false
      button.removeAttribute('aria-busy')
      button.textContent = originalText || ''
      button.focus?.({ preventScroll: true })
    }
  }
}
