import {
  esc, faNumber, faDate, unitLabel, toast as defaultToast,
  loading, emptyState, notice, promptDialog, confirmDialog
} from './uiKit.js'
import { isAdminRole } from './roles.js'

export const OPERATIONS_RPCS = Object.freeze({
  workspace: 'ls_operations_workspace_037',
  transition: 'ls_operations_transition_037',
  dispatch: 'ls_operations_dispatch_037',
  supportNote: 'ls_order_support_note_037',
  deliveryContext: 'ls_customer_delivery_context_037',
  confirmDelivery: 'ls_customer_confirm_delivery_037',
  adminTransition: 'ls_update_order_status'
})

const STYLE_ID = 'sazeyar-operations-037-styles'
const STATUS_LABELS = Object.freeze({
  pending: 'در انتظار تأیید',
  confirmed: 'تأییدشده',
  quality_check: 'کنترل کیفیت',
  loading: 'در حال بارگیری',
  shipped: 'ارسالشده',
  delivered: 'تحویلشده',
  cancelled: 'لغوشده'
})
const STATUS_ORDER = Object.freeze([
  'pending', 'confirmed', 'quality_check', 'loading', 'shipped', 'delivered', 'cancelled'
])
const ROLE_VIEWS = Object.freeze({
  operations: {
    label: 'عملیات',
    title: 'مرکز عملیات سفارش',
    description: 'سفارش‌های ثبت‌شده را بررسی کنید، سفارش‌های در انتظار را تأیید کنید و بارگیری آماده را از مسیر ثبت ارسال عبور دهید.',
    scope: 'دسترسی این نقش: مشاهدهٔ سفارش‌ها، تأیید سفارش در انتظار و ثبت ارسال سفارش در حال بارگیری.'
  },
  support: {
    label: 'پشتیبانی',
    title: 'میز پشتیبانی سفارش',
    description: 'وضعیت به‌روز سفارش، اقلام و تاریخچه را ببینید و یادداشت داخلی پشتیبانی ثبت کنید.',
    scope: 'دسترسی این نقش: فقط خواندن سفارش‌ها و افزودن یادداشت داخلی؛ تغییر وضعیت مجاز نیست.'
  },
  qc: {
    label: 'کنترل کیفیت',
    title: 'مرکز کنترل کیفیت',
    description: 'سفارش‌های تأییدشده را به کنترل کیفیت بفرستید و پس از بررسی، آن‌ها را برای بارگیری آماده کنید.',
    scope: 'دسترسی این نقش: انتقال تأییدشده به کنترل کیفیت و انتقال کنترل‌شده به بارگیری.'
  },
  admin: {
    label: 'مدیر سیستم',
    title: 'عملیات و مدیریت سفارش',
    description: 'سفارش‌های ثبت‌شده را پیگیری کنید، ارسال را ثبت کنید و لغو را فقط پس از تطبیق مالی انجام دهید.',
    scope: 'دسترسی این نقش: ثبت ارسال، لغو سفارش پس از بازگشت وجه کامل و یادداشت پشتیبانی؛ تأیید و بارگیری با عملیات/کنترل کیفیت و تحویل نهایی با تأیید خریدار است.'
  }
})
const DOC_TYPES = Object.freeze({
  quality_cert: 'گواهی کیفیت',
  waybill: 'بارنامه',
  payment_receipt: 'رسید پرداخت',
  legal: 'مدرک حقوقی',
  proforma: 'پیش‌فاکتور',
  other: 'سایر مدارک'
})
const DOC_STATUS = Object.freeze({
  submitted: 'ارسال‌شده',
  in_review: 'در حال بررسی',
  approved: 'تأییدشده',
  rejected: 'ردشده'
})
const NOTE_LETTERS = /[A-Za-zآأإؤئابتثجحخدذرزسشصضطظعغفقكلمنهويىةپچژگکگیء]/u

const PAGE_CSS = `
.ops-page{--ops-ink:rgb(var(--mt-fg,#1c2b24));--ops-mute:rgb(var(--mt-fg-2,#64736b));--ops-line:rgb(var(--mt-line,#dbe4dd));--ops-paper:rgb(var(--mt-surface,#fff));--ops-soft:rgb(var(--mt-fg,#f4f7f4) / .035);--ops-forest:rgb(var(--mt-primary,#18553d));--ops-forest-soft:rgb(var(--mt-primary,#e6f1ea) / .09);--ops-danger:rgb(var(--mt-bad,#a43d35));display:grid;gap:1.2rem;direction:rtl;text-align:right;color:var(--ops-ink)}
.ops-page *{box-sizing:border-box}.ops-page [hidden],.ops-delivery-dialog [hidden]{display:none!important}
.ops-head{display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap}
.ops-kicker{margin:0 0 .3rem;color:var(--ops-forest);font-size:.68rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase}.ops-head h1{margin:0;font-size:clamp(1.45rem,2.6vw,2rem);font-weight:800;line-height:1.4;letter-spacing:-.01em}.ops-head p{max-width:46rem;margin:.5rem 0 0;color:var(--ops-mute);font-size:.85rem;line-height:2}
.ops-refresh{flex:none;min-height:2.6rem;border-radius:999px}.ops-scope{padding:.75rem 1rem;border:1px solid rgb(var(--mt-line,#dbe4dd) / .7);border-inline-start:4px solid var(--ops-forest);border-radius:1.1rem;background:var(--ops-forest-soft);font-size:.78rem;font-weight:600;line-height:1.95;color:var(--ops-mute)}
.ops-kpis{display:grid;grid-template-columns:1fr;gap:.8rem}.ops-kpi{min-width:0;padding:1rem 1.1rem;border:1px solid rgb(var(--mt-line,#dbe4dd) / .75);border-radius:1.25rem;background:linear-gradient(180deg,var(--mt-sheen),var(--mt-sheen-2)),rgb(var(--mt-surface));box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}.ops-kpi span{display:block;color:var(--ops-mute);font-size:.72rem;font-weight:600}.ops-kpi b{display:block;margin-top:.35rem;font-size:1.5rem;font-weight:800;letter-spacing:-.02em}.ops-kpi small{display:block;margin-top:.25rem;color:var(--ops-mute);font-size:.67rem;line-height:1.7}
.ops-filters{display:grid;grid-template-columns:1fr;gap:.8rem;padding:1rem;border:1px solid rgb(var(--mt-line,#dbe4dd) / .7);border-radius:1.25rem;background:rgb(var(--mt-surface));box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}.ops-field{display:grid;gap:.4rem;margin:0;font-size:.72rem;font-weight:600;color:var(--ops-mute)}.ops-field input,.ops-field select,.ops-field textarea{width:100%;min-height:2.6rem;padding:.55rem .9rem;border:1px solid rgb(var(--mt-line,#dbe4dd) / .9);border-radius:.9rem;background:rgb(var(--mt-surface) / .8);color:var(--ops-ink);font:inherit;font-size:.78rem;font-weight:500;outline:none}.ops-field input:focus,.ops-field select:focus,.ops-field textarea:focus{border-color:rgb(var(--mt-primary,#18553d) / .45);box-shadow:0 0 0 3px rgb(var(--mt-primary,#18553d) / .12)}.ops-field textarea{min-height:7rem;resize:vertical;line-height:1.9}.ops-field small{color:var(--ops-mute);font-size:.68rem;font-weight:500;line-height:1.8}.ops-reset{align-self:end;min-height:2.6rem;border-radius:999px}
.ops-page-status{min-height:1.6rem;margin:0;color:var(--ops-mute);font-size:.76rem;line-height:1.8}.ops-list{display:grid;gap:.9rem}.ops-page .sy-loading{display:flex;align-items:center;justify-content:center;gap:.65rem;min-height:11rem;border:1px dashed var(--ops-line);border-radius:.9rem;color:var(--ops-mute);background:var(--ops-paper)}.ops-page .sy-empty{padding:2rem 1rem}.ops-page .sy-notice{margin-bottom:.8rem}
.ops-order{min-width:0;border:1px solid rgb(var(--mt-line,#dbe4dd) / .7);border-radius:1.15rem;background:rgb(var(--mt-surface));overflow:hidden}.ops-order>summary{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:1rem 1.1rem;cursor:pointer;list-style:none}.ops-order>summary::-webkit-details-marker{display:none}.ops-order>summary::after{content:"+";flex:none;display:grid;place-items:center;width:1.8rem;height:1.8rem;border-radius:50%;background:var(--ops-soft);color:var(--ops-forest);font-size:1.15rem;font-weight:800}.ops-order[open]>summary::after{content:"−"}.ops-order>summary:focus-visible{outline:3px solid rgb(var(--mt-primary,#18553d) / .3);outline-offset:-3px}
.ops-order-main{display:flex;align-items:center;gap:.65rem;flex-wrap:wrap;min-width:0}.ops-order-main>b{font-size:.92rem;font-weight:800;overflow-wrap:anywhere}.ops-order-main small,.ops-order-side small{display:block;color:var(--ops-mute);font-size:.7rem;line-height:1.7}.ops-order-side{flex:none;text-align:left}.ops-order-side b{display:block;margin-top:.3rem;font-size:.86rem}.ops-status{display:inline-flex;align-items:center;width:max-content;padding:.25rem .65rem;border-radius:999px;background:var(--ops-forest-soft);color:var(--ops-forest);font-size:.68rem;font-weight:800;white-space:nowrap}.ops-status::before{content:"";width:.38rem;height:.38rem;margin-inline-end:.3rem;border-radius:50%;background:currentColor}.ops-status--cancelled{background:rgb(var(--mt-bad-bg,#fbecea));color:rgb(var(--mt-bad,#a43d35))}.ops-status--delivered{background:rgb(var(--mt-ok-bg,#e5f5ec));color:rgb(var(--mt-ok,#176442))}.ops-status--quality_check{background:rgb(var(--mt-warn-bg,#fff4dc));color:rgb(var(--mt-warn,#92540b))}
.ops-order-body{display:grid;gap:1.1rem;padding:1.1rem;border-top:1px solid rgb(var(--mt-line,#dbe4dd) / .7)}.ops-order-body h3{margin:0 0 .55rem;font-size:.86rem;font-weight:800}.ops-meta{display:grid;grid-template-columns:1fr;gap:.65rem;margin:0}.ops-meta div{min-width:0;padding:.65rem .75rem;border-radius:.9rem;background:var(--ops-soft)}.ops-meta dt{color:var(--ops-mute);font-size:.67rem;font-weight:600}.ops-meta dd{margin:.2rem 0 0;font-size:.77rem;font-weight:700;line-height:1.8;overflow-wrap:anywhere;unicode-bidi:plaintext}.ops-text{margin:0;color:var(--ops-ink);font-size:.78rem;line-height:1.95;white-space:pre-line;overflow-wrap:anywhere}
.ops-items,.ops-timeline,.ops-shipments,.ops-notes{display:grid;gap:.55rem;margin:0;padding:0;list-style:none}.ops-items li,.ops-timeline li,.ops-shipments li,.ops-notes li{padding:.7rem .8rem;border:1px solid rgb(var(--mt-line,#dbe4dd) / .65);border-radius:.9rem;font-size:.76rem;line-height:1.85}.ops-items li{display:flex;justify-content:space-between;gap:.8rem;flex-wrap:wrap}.ops-items span{color:var(--ops-mute)}.ops-timeline small,.ops-notes small{display:block;color:var(--ops-mute);font-size:.68rem}.ops-confirmation{padding:.85rem;border:1px solid rgb(var(--mt-ok,#176442) / .3);border-radius:1rem;background:rgb(var(--mt-ok-bg,#edf8f1))}.ops-confirmation h3{margin-top:0;color:rgb(var(--mt-ok,#205b40))}.ops-actions{display:flex;gap:.6rem;flex-wrap:wrap;padding-top:.9rem;border-top:1px dashed rgb(var(--mt-line,#dbe4dd) / .7)}.ops-actions button{min-height:2.6rem;border-radius:999px}.ops-danger{color:var(--ops-danger);border-color:var(--ops-danger)}
.ops-page button:disabled{opacity:.55;cursor:not-allowed}.ops-page button:focus-visible,.ops-delivery-dialog button:focus-visible,.ops-delivery-dialog textarea:focus-visible,.ops-delivery-dialog select:focus-visible{outline:3px solid rgb(var(--mt-primary,#18553d) / .3);outline-offset:3px}
.ops-delivery-backdrop{position:fixed;inset:0;z-index:240;display:grid;place-items:center;padding:1rem;background:var(--mt-backdrop);backdrop-filter:blur(5px)}.ops-delivery-dialog{position:relative;width:100%;max-width:34rem;max-height:92vh;overflow:auto;padding:1.5rem;border:1px solid rgb(var(--mt-line,#dbe4dd) / .75);border-radius:1.4rem;background:rgb(var(--mt-surface));color:var(--ops-ink);box-shadow:var(--mt-float-shadow);direction:rtl;text-align:right}.ops-delivery-close{position:absolute;top:1rem;inset-inline-end:1rem;width:2.2rem;height:2.2rem;border:0;border-radius:50%;background:var(--ops-soft);color:var(--ops-ink);font-size:1.3rem}.ops-delivery-head{display:grid;gap:.4rem;padding-inline-end:2.4rem;margin-bottom:1rem}.ops-delivery-head h2{margin:0;font-size:1.15rem;font-weight:800}.ops-delivery-head p{margin:0;color:var(--ops-mute);font-size:.78rem;line-height:1.9}.ops-delivery-form{display:grid;gap:1rem}.ops-confirm-summary{padding:.75rem .85rem;border-radius:.9rem;background:var(--ops-soft);font-size:.78rem;font-weight:700;line-height:1.9}.ops-delivery-error{margin:0;color:var(--ops-danger);font-size:.75rem;font-weight:700;line-height:1.8}.ops-delivery-actions{display:flex;justify-content:flex-end;gap:.65rem;flex-wrap:wrap}.ops-delivery-actions button{min-width:7rem;min-height:2.7rem;border-radius:999px}.ops-delivery-dialog .sy-loading{min-height:8rem}.ops-delivery-dialog .sy-empty{padding:1.4rem .6rem}
:root[data-theme="dark"] .ops-status--cancelled{background:rgb(var(--mt-bad-bg,#402725));color:rgb(var(--mt-bad,#f0b2ac))}:root[data-theme="dark"] .ops-status--delivered{background:rgb(var(--mt-ok-bg,#16362a));color:rgb(var(--mt-ok,#9fe0bb))}:root[data-theme="dark"] .ops-status--quality_check{background:rgb(var(--mt-warn-bg,#3c3221));color:rgb(var(--mt-warn,#f1cb83))}:root[data-theme="dark"] .ops-confirmation{background:rgb(var(--mt-ok-bg));border-color:rgb(var(--mt-ok) / .3)}:root[data-theme="dark"] .ops-confirmation h3{color:rgb(var(--mt-ok))}:root[data-theme="dark"] .ops-delivery-dialog{background:rgb(var(--mt-surface));border-color:rgb(var(--mt-line) / .7)}
@media(min-width:640px){.ops-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.ops-filters{grid-template-columns:minmax(0,1.5fr) minmax(10rem,.8fr) auto;align-items:end}.ops-meta{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:900px){.ops-meta{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:520px){.ops-order>summary{align-items:flex-start}.ops-order-side{text-align:right}.ops-delivery-dialog{padding:1.2rem}.ops-delivery-actions{flex-direction:column-reverse}.ops-delivery-actions button{width:100%}}
@media(prefers-reduced-motion:reduce){.ops-page *,.ops-delivery-dialog *{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`

let mountSequence = 0
let dialogSequence = 0

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = PAGE_CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const normalizeDigits = value => String(value ?? '')
  .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
  .replace(/٫/g, '.').replace(/٬/g, '').replace(/\s+/g, ' ').trim()

function safeDate(value) {
  if (!value) return 'ثبت نشده'
  try {
    return Number.isNaN(new Date(value).getTime()) ? 'تاریخ نامشخص' : faDate(value)
  } catch {
    return 'تاریخ نامشخص'
  }
}

function statusLabel(value) {
  return Object.prototype.hasOwnProperty.call(STATUS_LABELS, value) ? STATUS_LABELS[value] : 'وضعیت نامشخص'
}

function statusClass(value) {
  return Object.prototype.hasOwnProperty.call(STATUS_LABELS, value) ? `ops-status--${value}` : 'ops-status--unknown'
}

function currencyLabel(value) {
  const code = String(value || '').toUpperCase()
  return ({ IRR: 'ریال', IRT: 'تومان', USD: 'دلار', EUR: 'یورو' })[code] || 'واحد پول ثبت‌شده'
}

function amountLabel(value, currency) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return 'مبلغ ثبت نشده'
  return `${faNumber(value)} ${currencyLabel(currency)}`
}

function faQuantity(value) {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 3 }).format(Number(value))
}

function friendlyError(error, fallback) {
  const raw = String(error?.message || error || '')
  if (/already dispatched|not ready/i.test(raw)) return 'این سفارش قبلاً ارسال شده یا در وضعیت مناسب برای ارسال نیست. فهرست را تازه کنید.'
  if (/destination differs/i.test(raw)) return 'شهر مقصد با شهر ثبت‌شده در سفارش متفاوت است.'
  if (/dispatch not permitted/i.test(raw)) return 'این حساب اجازهٔ ثبت ارسال این سفارش را ندارد.'
  if (/finance reconciliation/i.test(raw)) return 'پیش از لغو، همه پرداخت‌های تأییدشده باید بازگشت وجه کامل داشته باشند؛ ابتدا تطبیق مالی انجام دهید.'
  if (/reconcile order reservations/i.test(raw)) return 'ابتدا باید رزرو موجودی این سفارش تطبیق داده شود.'
  if (/inventory reconciliation/i.test(raw)) return 'موجودی رزروشده برای این ارسال قابل مصرف نیست؛ تطبیق موجودی لازم است.'
  if (/terminal or dispatched/i.test(raw)) return 'وضعیت نهایی یا ارسال‌شدهٔ سفارش اجازهٔ این تغییر را نمی‌دهد.'
  if (/تغییر وضعیت انتخاب‌شده/i.test(raw)) return 'تغییر وضعیت انتخاب‌شده برای این سفارش مجاز نیست.'
  // Use the Persian fallback below.
  return fallback
}

function notify(options, message, tone = 'success') {
  try {
    ;(options?.toast || defaultToast)(message, tone)
  } catch { /* Workspace status and dialog errors remain visible. */ }
}

function nextActions(order, role) {
  const actions = []
  if (role === 'operations') {
    if (order.status === 'pending') actions.push({ action: 'confirmed', label: 'تأیید سفارش' })
    if (order.status === 'loading') actions.push({ action: 'dispatch', label: 'ثبت ارسال' })
  } else if (role === 'qc') {
    if (order.status === 'confirmed') actions.push({ action: 'quality_check', label: 'شروع کنترل کیفیت' })
    if (order.status === 'quality_check') actions.push({ action: 'loading', label: 'تأیید و آماده‌سازی بارگیری' })
  } else if (isAdminRole(role)) {
    if (['pending','confirmed','quality_check'].includes(order.status)) {
      actions.push({ action: 'cancelled', label: 'لغو پس از تطبیق مالی', danger: true })
    } else if (order.status === 'loading') {
      actions.push({ action: 'dispatch', label: 'ثبت ارسال' })
    }
  }
  return actions
}

function queueCount(orders, role) {
  if (role === 'operations') return orders.filter(order => ['pending', 'loading'].includes(order.status)).length
  if (role === 'qc') return orders.filter(order => ['confirmed', 'quality_check'].includes(order.status)).length
  if (role === 'support') return orders.filter(order => order.status === 'shipped' && !order.delivery_confirmation).length
  return orders.filter(order => !['delivered', 'cancelled'].includes(order.status)).length
}

function itemMarkup(items, currency) {
  if (!Array.isArray(items) || !items.length) return '<li>قلمی برای این سفارش ثبت نشده است.</li>'
  return items.map(item => {
    const quantity = item.quantity == null ? '—' : `${faQuantity(item.quantity)} ${esc(unitLabel(item.unit))}`
    const price = item.unit_price == null ? 'قیمت ثبت نشده' : `${faNumber(item.unit_price)} ${currencyLabel(currency)}`
    return `<li><b>${esc(item.product_name || 'محصول ثبت‌شده')}</b><span>${quantity} · ${esc(price)}</span></li>`
  }).join('')
}

function historyMarkup(history) {
  if (!Array.isArray(history) || !history.length) return '<li>رویداد وضعیتی ثبت نشده است.</li>'
  return history.map(event => `<li><b>${esc(statusLabel(event.status))}</b><small>${esc(safeDate(event.created_at))}</small>${event.note ? `<div class="ops-text">${esc(event.note)}</div>` : ''}</li>`).join('')
}

function shipmentMarkup(shipments) {
  if (!Array.isArray(shipments) || !shipments.length) return '<li>محموله‌ای برای این سفارش ثبت نشده است.</li>'
  return shipments.map(shipment => `<li><b>${esc(statusLabel(shipment.status))}</b><small>${esc([shipment.carrier, shipment.tracking_code, shipment.destination_city].filter(Boolean).join(' · ') || 'جزئیات حامل ثبت نشده')}</small><small>${esc(safeDate(shipment.created_at))}</small></li>`).join('')
}

function notesMarkup(notes) {
  if (!Array.isArray(notes) || !notes.length) return '<li>یادداشت داخلی پشتیبانی ثبت نشده است.</li>'
  return notes.map(note => `<li><div class="ops-text">${esc(note.note)}</div><small>${esc(note.author_name || 'پشتیبانی')} · ${esc(safeDate(note.created_at))}</small></li>`).join('')
}

function confirmationMarkup(confirmation) {
  if (!confirmation) return ''
  return `<section class="ops-confirmation"><h3>تأیید دریافت توسط خریدار</h3><p class="ops-text">${esc(confirmation.note)}</p><small>${esc(safeDate(confirmation.confirmed_at))}${confirmation.document_id ? ' · مدرک پیوست ثبت شده است' : ''}</small></section>`
}

function actionButtons(order, role, busy) {
  const actions = nextActions(order, role)
  if (role === 'support' || isAdminRole(role)) actions.push({ action: 'support_note', label: 'یادداشت پشتیبانی' })
  if (!actions.length) return '<p class="ops-status">برای این وضعیت، اقدامی در اختیار این نقش نیست.</p>'
  return actions.map(action => `<button type="button" class="${action.danger ? 'secondary-button ops-danger' : action.action === 'dispatch' ? 'primary-button' : 'secondary-button'}" data-order-action="${esc(action.action)}" data-order-id="${esc(order.id)}" aria-label="${esc(`${action.label} برای سفارش ${order.order_number || 'ثبت نشده'}`)}" ${busy ? 'disabled' : ''}>${esc(action.label)}</button>`).join('')
}

function orderCard(order, role, busy) {
  const items = Array.isArray(order.items) ? order.items : []
  const summary = items.length ? items.map(item => item.product_name || 'محصول').join('، ') : order.request_notes || 'سفارش فولادی'
  const branch = [order.company_name, order.branch_name].filter(Boolean).join(' · ')
  return `<details class="ops-order" data-order-card="${esc(order.id)}">
    <summary>
      <span class="ops-order-main"><b>${esc(order.order_number || 'ثبت نشده')}</b><span class="ops-status ${statusClass(order.status)}">${esc(statusLabel(order.status))}</span><small>${esc(summary)}</small></span>
      <span class="ops-order-side"><small>${esc(order.vendor_name || 'فروشنده ثبت نشده')}</small><b>${esc(amountLabel(order.total_amount, order.currency))}</b><small>${esc(safeDate(order.created_at))}</small></span>
    </summary>
    <div class="ops-order-body">
      <dl class="ops-meta">
        <div><dt>فروشنده</dt><dd>${esc([order.vendor_name, order.vendor_city].filter(Boolean).join(' · ') || 'ثبت نشده')}</dd></div>
        <div><dt>خریدار</dt><dd>${esc(order.customer_name || 'ثبت نشده')}</dd></div>
        ${order.customer_phone ? `<div><dt>تماس خریدار</dt><dd>${esc(order.customer_phone)}</dd></div>` : ''}
        <div><dt>شهر تحویل</dt><dd>${esc(order.delivery_city || 'ثبت نشده')}</dd></div>
        <div><dt>زمان موردانتظار</dt><dd>${esc(safeDate(order.eta))}</dd></div>
        ${branch ? `<div><dt>شرکت / شعبه</dt><dd>${esc(branch)}</dd></div>` : ''}
      </dl>
      ${order.request_notes ? `<section><h3>شرح درخواست</h3><p class="ops-text">${esc(order.request_notes)}</p></section>` : ''}
      <section><h3>اقلام سفارش</h3><ul class="ops-items">${itemMarkup(items, order.currency)}</ul></section>
      <section><h3>تاریخچهٔ وضعیت</h3><ol class="ops-timeline">${historyMarkup(order.history)}</ol></section>
      <section><h3>محموله‌ها</h3><ul class="ops-shipments">${shipmentMarkup(order.shipments)}</ul></section>
      ${confirmationMarkup(order.delivery_confirmation)}
      ${role === 'support' || isAdminRole(role) ? `<section><h3>یادداشت‌های داخلی پشتیبانی</h3><ul class="ops-notes">${notesMarkup(order.support_notes)}</ul></section>` : ''}
      <div class="ops-actions">${actionButtons(order, role, busy)}</div>
    </div>
  </details>`
}

export function mountOperationsPage(db, user, root, role, options = {}) {
  if (!root || typeof document === 'undefined') {
    return { reload: async () => {}, destroy: () => {}, getOrders: () => [] }
  }
  ensureStyles()
  const mountId = ++mountSequence
  root.dataset.operationsMount = String(mountId)
  const state = {
    orders: [], role: role || 'guest', loading: true, error: '',
    search: '', status: 'all', busy: false, loadSequence: 0
  }
  const current = () => mountId === mountSequence && root.isConnected !== false
  const view = () => {
    const config = ROLE_VIEWS[isAdminRole(state.role) ? 'admin' : state.role] || {
      label: 'فضای عملیات', title: 'فضای عملیات سفارش',
      description: 'سفارش‌های ثبت‌شده و مجاز این حساب.', scope: 'دسترسی بر اساس نقش تأییدشدهٔ حساب.'
    }
    return state.role === 'super_admin' ? { ...config, label: 'مدیر ارشد' } : config
  }

  function renderShell() {
    const config = view()
    root.innerHTML = `<section class="ops-page" dir="rtl" aria-labelledby="ops-title-${mountId}">
      <header class="ops-head"><div><p class="ops-kicker">متالینو · <span data-role-label>${esc(config.label)}</span></p><h1 id="ops-title-${mountId}" data-role-title>${esc(config.title)}</h1><p data-role-description>${esc(config.description)}</p></div><button type="button" class="secondary-button ops-refresh" data-ops-action="refresh">به‌روزرسانی سفارش‌ها</button></header>
      <p class="ops-scope" data-role-scope>${esc(config.scope)}</p>
      <section class="ops-kpis" aria-label="خلاصهٔ سفارش‌های فهرست">
        <article class="ops-kpi"><span>سفارش‌های فهرست</span><b data-kpi="all">۰</b><small>حداکثر ۲۰۰ سفارش اخیر</small></article>
        <article class="ops-kpi"><span>در صف اقدام این نقش</span><b data-kpi="queue">۰</b><small>بر اساس آخرین وضعیت ثبت‌شده سفارش</small></article>
        <article class="ops-kpi"><span>ارسال بدون تأیید تحویل</span><b data-kpi="unconfirmed">۰</b><small>سفارش‌های ارسال‌شدهٔ فهرست</small></article>
      </section>
      <section class="ops-filters" aria-label="فیلتر سفارش‌ها">
        <label class="ops-field">جست‌وجو<input type="search" data-filter="search" value="${esc(state.search)}" placeholder="شماره سفارش، فروشنده، خریدار یا کالا" autocomplete="off"></label>
        <label class="ops-field">وضعیت<select data-filter="status"><option value="all">همهٔ وضعیت‌ها</option>${STATUS_ORDER.map(status => `<option value="${status}" ${state.status === status ? 'selected' : ''}>${esc(STATUS_LABELS[status])}</option>`).join('')}</select></label>
        <button type="button" class="secondary-button ops-reset" data-ops-action="reset">پاک کردن فیلترها</button>
      </section>
      <p class="ops-page-status" data-ops-status role="status" aria-live="polite"></p>
      <div class="ops-list" data-ops-list aria-busy="true"></div>
    </section>`
  }

  function filteredOrders() {
    const query = normalizeDigits(state.search).toLocaleLowerCase('fa')
    return state.orders.filter(order => {
      if (state.status !== 'all' && order.status !== state.status) return false
      if (!query) return true
      const haystack = normalizeDigits([
        order.order_number, order.vendor_name, order.customer_name, order.delivery_city,
        ...(Array.isArray(order.items) ? order.items.map(item => item.product_name) : [])
      ].filter(Boolean).join(' ')).toLocaleLowerCase('fa')
      return haystack.includes(query)
    })
  }

  function renderSummary() {
    const values = {
      all: state.orders.length,
      queue: queueCount(state.orders, state.role),
      unconfirmed: state.orders.filter(order => order.status === 'shipped' && !order.delivery_confirmation).length
    }
    Object.entries(values).forEach(([key, value]) => {
      const target = root.querySelector(`[data-kpi="${key}"]`)
      if (target) target.textContent = faNumber(value)
    })
  }

  function renderList() {
    if (!current()) return
    const list = root.querySelector('[data-ops-list]')
    if (!list) return
    list.setAttribute('aria-busy', String(state.loading))
    if (state.loading) {
      list.innerHTML = loading('در حال دریافت سفارش‌های مجاز…')
      return
    }
    if (state.error) {
      list.innerHTML = `${notice(state.error, 'error')}${emptyState('دریافت سفارش‌ها ممکن نشد', 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.', '<button type="button" class="secondary-button" data-ops-action="refresh">تلاش دوباره</button>')}`
      return
    }
    const orders = filteredOrders()
    if (!orders.length) {
      list.innerHTML = emptyState(
        state.orders.length ? 'سفارشی با این فیلتر پیدا نشد' : 'سفارشی در این فهرست نیست',
        state.orders.length ? 'فیلتر وضعیت یا عبارت جست‌وجو را تغییر دهید.' : 'هیچ سفارشی نمایش داده نمی‌شود؛ فقط سفارش‌های ثبت‌شده و مجاز این حساب می‌آیند.',
        state.orders.length ? '<button type="button" class="secondary-button" data-ops-action="reset">پاک کردن فیلترها</button>' : ''
      )
      return
    }
    list.innerHTML = orders.map(order => orderCard(order, state.role, state.busy)).join('')
  }

  function applyServerRole() {
    const config = view()
    const replacements = {
      '[data-role-label]': config.label,
      '[data-role-title]': config.title,
      '[data-role-description]': config.description,
      '[data-role-scope]': config.scope
    }
    Object.entries(replacements).forEach(([selector, value]) => {
      const target = root.querySelector(selector)
      if (target) target.textContent = value
    })
  }

  function setBusy(value) {
    state.busy = value
    root.querySelectorAll('[data-order-action]').forEach(button => { button.disabled = value })
    const refresh = root.querySelector('[data-ops-action="refresh"]')
    if (refresh) refresh.disabled = value || state.loading
  }

  async function reload() {
    const sequence = ++state.loadSequence
    state.loading = true
    state.error = ''
    renderList()
    const status = root.querySelector('[data-ops-status]')
    if (status) status.textContent = 'در حال دریافت اطلاعات مجاز…'
    const refresh = root.querySelector('[data-ops-action="refresh"]')
    if (refresh) refresh.disabled = true
    try {
      if (!user?.id || typeof db?.rpc !== 'function') throw new Error('لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.')
      const { data, error } = await db.rpc(OPERATIONS_RPCS.workspace, { p_limit: 200 })
      if (error) throw error
      if (!current() || sequence !== state.loadSequence) return
      if (!data || !Array.isArray(data.orders)) throw new Error('اطلاعات فضای عملیات معتبر دریافت نشد.')
      state.orders = data.orders
      state.role = data.role || state.role
      applyServerRole()
      if (status) status.textContent = `${faNumber(state.orders.length)} سفارش دریافت شد؛ آخرین به‌روزرسانی ${safeDate(data.generated_at)}.`
    } catch (error) {
      if (!current() || sequence !== state.loadSequence) return
      state.orders = []
      state.error = friendlyError(error, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.')
      if (status) status.textContent = 'اطلاعات سفارش‌ها دریافت نشد.'
    } finally {
      if (current() && sequence === state.loadSequence) {
        state.loading = false
        renderSummary()
        renderList()
        setBusy(state.busy)
      }
    }
  }

  async function dispatchOrder(order) {
    const values = await promptDialog('ثبت و ارسال سفارش', [
      { name: 'city', label: 'شهر مقصد', value: order.delivery_city || '', required: true, maxlength: 100, placeholder: 'شهر تحویل', hint: 'اگر شهر در سفارش ثبت شده باشد، باید دقیقاً همان مقدار باشد.' },
      { name: 'address', label: 'نشانی دقیق تحویل', type: 'textarea', required: true, maxlength: 500, placeholder: 'خیابان، کوچه، پلاک و واحد', hint: 'حداقل ۸ نویسه.' },
      { name: 'recipient', label: 'نام گیرنده', required: true, maxlength: 120, autocomplete: 'name' },
      { name: 'contact', label: 'شماره تماس گیرنده', type: 'tel', required: true, maxlength: 16, inputmode: 'tel', autocomplete: 'tel', hint: '۱۰ تا ۱۵ رقم؛ ارقام فارسی و عربی پذیرفته می‌شوند.' },
      { name: 'method', label: 'روش حمل', required: true, maxlength: 80, placeholder: 'مثلاً حمل باربری یا ارسال کامیون' },
      { name: 'cost', label: `کرایه به ${currencyLabel(order.currency)}`, required: true, maxlength: 21, inputmode: 'decimal', hint: 'برای ارسال رایگان صفر وارد کنید؛ حداکثر دو رقم اعشار.' },
      { name: 'carrier', label: 'شرکت حمل یا مسئول ارسال', maxlength: 120 },
      { name: 'tracking', label: 'کد رهگیری محموله', maxlength: 120 }
    ], {
      description: `ارسال سفارش ${order.order_number || 'ثبت نشده'} از مسیر موجود حمل انجام می‌شود و رزرو موجودی مصرف خواهد شد.`,
      confirmText: 'ثبت ارسال و مصرف رزرو'
    })
    if (!values) return false
    const city = String(values.city || '').trim()
    const address = String(values.address || '').trim()
    const recipient = String(values.recipient || '').trim()
    const contact = normalizeDigits(values.contact)
    const method = String(values.method || '').trim()
    const cost = normalizeDigits(values.cost)
    const carrier = String(values.carrier || '').trim()
    const tracking = String(values.tracking || '').trim()
    if (city.length < 2 || city.length > 100) throw new Error('شهر مقصد را با حداقل ۲ نویسه وارد کنید.')
    if (order.delivery_city?.trim() && city !== order.delivery_city.trim()) throw new Error('شهر مقصد باید با شهر ثبت‌شده در سفارش یکسان باشد.')
    if (address.length < 8 || address.length > 500) throw new Error('نشانی دقیق را با حداقل ۸ نویسه وارد کنید.')
    if (recipient.length < 2 || recipient.length > 120) throw new Error('نام گیرنده را با حداقل ۲ نویسه وارد کنید.')
    if (!/^\+?\d{10,15}$/.test(contact)) throw new Error('شماره تماس باید ۱۰ تا ۱۵ رقم و با شمارهٔ معتبر باشد.')
    if (method.length < 2 || method.length > 80) throw new Error('روش حمل را با حداقل ۲ نویسه مشخص کنید.')
    if (!/^\d{1,18}(?:\.\d{1,2})?$/.test(cost)) throw new Error('کرایه را با حداکثر دو رقم اعشار وارد کنید؛ برای رایگان صفر بگذارید.')
    if (carrier.length > 120 || tracking.length > 120) throw new Error('نام حامل و کد رهگیری حداکثر ۱۲۰ نویسه می‌توانند باشند.')
    const { error } = await db.rpc(OPERATIONS_RPCS.dispatch, {
      p_order: order.id, p_city: city, p_address: address, p_recipient: recipient,
      p_contact: contact, p_method: method, p_cost: cost,
      p_carrier: carrier || null, p_tracking: tracking || null
    })
    if (error) throw error
    return true
  }

  async function addSupportNote(order) {
    const values = await promptDialog('یادداشت داخلی پشتیبانی', [
      { name: 'note', label: 'شرح پیگیری یا مشکل سفارش', type: 'textarea', required: true, maxlength: 2000, placeholder: 'یادداشت داخلی؛ بدون اطلاعات حساس یا غیرضروری' }
    ], {
      description: `این یادداشت به سفارش ${order.order_number || 'ثبت نشده'} افزوده می‌شود و وضعیت سفارش را تغییر نمی‌دهد.`,
      confirmText: 'ثبت یادداشت'
    })
    if (!values) return false
    const note = String(values.note || '').trim()
    if (note.length < 3 || note.length > 2000 || !NOTE_LETTERS.test(note)) {
      throw new Error('یادداشت پشتیبانی باید بین ۳ تا ۲۰۰۰ نویسه و دارای متن معتبر باشد.')
    }
    const { error } = await db.rpc(OPERATIONS_RPCS.supportNote, { p_order_id: order.id, p_note: note })
    if (error) throw error
    return true
  }

  async function runOrderAction(action, orderId) {
    if (state.busy) return
    const order = state.orders.find(item => String(item.id) === String(orderId))
    if (!order) {
      notify(options, 'سفارش در فهرست پیدا نشد؛ اطلاعات را تازه کنید.', 'error')
      return
    }
    setBusy(true)
    const status = root.querySelector('[data-ops-status]')
    try {
      let changed = false
      if (action === 'dispatch') {
        changed = await dispatchOrder(order)
      } else if (action === 'support_note') {
        changed = await addSupportNote(order)
      } else {
        const allowed = nextActions(order, state.role).some(item => item.action === action)
        if (!allowed) throw new Error('این اقدام برای نقش یا وضعیت فعلی سفارش مجاز نیست.')
        let note = ''
        if (action === 'cancelled') {
          const accepted = await confirmDialog('لغو سفارش پس از تطبیق مالی', `سفارش ${order.order_number || 'ثبت نشده'} لغو خواهد شد و رزرو موجودی آزاد می‌شود. اگر پرداخت تأییدشده‌ای وجود دارد، ابتدا باید بازگشت وجه کامل در بخش مالی ثبت شود.`, { confirmText: 'بررسی و تأیید لغو', danger: true })
          if (!accepted) return
          note = 'لغو سفارش پس از تطبیق مالی توسط مدیر سامانه'
        } else {
          const labels = {
            confirmed: 'تأیید سفارش', quality_check: 'ثبت کنترل کیفیت',
            loading: 'آماده‌سازی بارگیری', delivered: 'ثبت تحویل سفارش'
          }
          const values = await promptDialog(labels[action] || 'تغییر وضعیت سفارش', [
            { name: 'note', label: 'یادداشت تغییر وضعیت', type: 'textarea', maxlength: 1000, placeholder: 'اختیاری؛ شرح بررسی یا هماهنگی انجام‌شده' }
          ], {
            description: `وضعیت سفارش ${order.order_number || 'ثبت نشده'} به «${statusLabel(action)}» تغییر می‌کند و در تاریخچه ثبت خواهد شد.`,
            confirmText: 'ثبت وضعیت'
          })
          if (!values) return
          note = String(values.note || '').trim()
        }
        const rpc = isAdminRole(state.role) ? OPERATIONS_RPCS.adminTransition : OPERATIONS_RPCS.transition
        const { error } = await db.rpc(rpc, { p_order_id: order.id, p_status: action, p_note: note || null })
        if (error) throw error
        changed = true
      }
      if (!changed) return
      notify(options, action === 'support_note' ? 'یادداشت پشتیبانی ثبت شد.' : action === 'dispatch' ? 'ارسال سفارش و مصرف رزرو ثبت شد.' : 'وضعیت سفارش ثبت شد.')
      await reload()
    } catch (error) {
      const message = friendlyError(error, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.')
      notify(options, message, 'error')
      if (status) status.textContent = message
    } finally {
      if (current()) setBusy(false)
    }
  }

  const onClick = event => {
    const button = event.target.closest('button')
    if (!button || !root.contains(button)) return
    const pageAction = button.dataset.opsAction
    if (pageAction === 'refresh') {
      void reload()
      return
    }
    if (pageAction === 'reset') {
      state.search = ''
      state.status = 'all'
      const search = root.querySelector('[data-filter="search"]')
      const statusFilter = root.querySelector('[data-filter="status"]')
      if (search) search.value = ''
      if (statusFilter) statusFilter.value = 'all'
      renderList()
      return
    }
    const action = button.dataset.orderAction
    if (action) void runOrderAction(action, button.dataset.orderId)
  }
  const onInput = event => {
    if (event.target.matches('[data-filter="search"]')) {
      state.search = event.target.value
      renderList()
    }
  }
  const onChange = event => {
    if (event.target.matches('[data-filter="status"]')) {
      state.status = event.target.value
      renderList()
    }
  }
  root.addEventListener('click', onClick)
  root.addEventListener('input', onInput)
  root.addEventListener('change', onChange)

  renderShell()
  void reload()
  return {
    reload,
    destroy() {
      root.removeEventListener('click', onClick)
      root.removeEventListener('input', onInput)
      root.removeEventListener('change', onChange)
      if (mountId !== mountSequence) return
      mountSequence += 1
      state.loadSequence += 1
      if (root.dataset.operationsMount === String(mountId)) {
        root.replaceChildren()
        delete root.dataset.operationsMount
      }
    },
    getOrders: () => state.orders.slice()
  }
}

export async function confirmOrderDelivery(db, order, options = {}) {
  if (!order?.id || typeof db?.rpc !== 'function') {
    notify(options, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.', 'error')
    return null
  }
  if (typeof document === 'undefined') return null
  ensureStyles()
  const sequence = `ops-delivery-${++dialogSequence}`
  const previousFocus = document.activeElement
  const previousOverflow = document.body.style.overflow
  const backdrop = document.createElement('div')
  backdrop.className = 'sy-dialog-backdrop ops-delivery-backdrop'
  backdrop.innerHTML = `<section class="sy-dialog ops-delivery-dialog" role="dialog" aria-modal="true" aria-labelledby="${sequence}-title" aria-describedby="${sequence}-description">
    <button type="button" class="ops-delivery-close" aria-label="بستن پنجره">×</button>
    <header class="ops-delivery-head"><h2 id="${sequence}-title">تأیید دریافت سفارش</h2><p id="${sequence}-description">دریافت محموله را با یادداشت الزامی و در صورت وجود، مدرک پیوست ثبت کنید.</p></header>
    <form class="ops-delivery-form" novalidate>
      <div data-delivery-body>${loading('در حال بررسی سفارش و مدارک مجاز…')}</div>
      <p class="ops-delivery-error" data-delivery-error role="alert" hidden></p>
      <div class="ops-delivery-actions"><button type="button" class="primary-button" data-delivery-submit disabled>ثبت تأیید تحویل</button><button type="button" class="secondary-button" data-delivery-cancel>انصراف</button></div>
    </form>
  </section>`
  document.body.appendChild(backdrop)
  document.body.style.overflow = 'hidden'
  const panel = backdrop.querySelector('.ops-delivery-dialog')
  const form = panel.querySelector('form')
  const body = panel.querySelector('[data-delivery-body]')
  const errorBox = panel.querySelector('[data-delivery-error]')
  const submit = panel.querySelector('[data-delivery-submit]')
  const cancel = panel.querySelector('[data-delivery-cancel]')
  const closeButton = panel.querySelector('.ops-delivery-close')
  let settled = false
  let submitting = false
  let result = null
  let contextLoaded = false
  let loadSequence = 0
  let resolveDialog = null
  const completion = new Promise(resolve => { resolveDialog = resolve })

  const isOpen = () => !settled && backdrop.isConnected
  const close = value => {
    if (settled || submitting) return
    settled = true
    loadSequence += 1
    backdrop.remove()
    document.body.style.overflow = previousOverflow
    document.removeEventListener('keydown', onKey)
    previousFocus?.focus?.()
    resolveDialog?.(value)
  }
  const onKey = event => {
    if (!isOpen()) return
    if (event.key === 'Escape') {
      event.preventDefault()
      close(null)
      return
    }
    if (event.key !== 'Tab') return
    const focusable = [...panel.querySelectorAll('button:not(:disabled), textarea:not(:disabled), select:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])')]
      .filter(element => !element.hidden && element.offsetParent !== null)
    const first = focusable[0], last = focusable.at(-1)
    if (!first) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
  const showError = message => {
    errorBox.textContent = message
    errorBox.hidden = false
  }
  const clearError = () => {
    errorBox.textContent = ''
    errorBox.hidden = true
    body.querySelectorAll('[aria-invalid="true"]').forEach(element => element.setAttribute('aria-invalid', 'false'))
  }
  const disableControls = disabled => {
    panel.querySelectorAll('button, textarea, select, input').forEach(element => { element.disabled = disabled })
  }

  async function loadContext() {
    const requestSequence = ++loadSequence
    contextLoaded = false
    clearError()
    body.innerHTML = loading('در حال بررسی سفارش و مدارک مجاز…')
    submit.hidden = false
    submit.disabled = true
    submit.textContent = 'ثبت تأیید تحویل'
    try {
      const { data, error } = await db.rpc(OPERATIONS_RPCS.deliveryContext, { p_order_id: order.id })
      if (error) throw error
      if (!isOpen() || requestSequence !== loadSequence) return
      if (!data || !Array.isArray(data.documents)) throw new Error('اطلاعات بررسی تحویل معتبر دریافت نشد.')
      if (data.confirmation) {
        result = {
          ...data.confirmation,
          confirmation_id: data.confirmation.order_id,
          status: data.status || 'delivered',
          already_confirmed: true
        }
        contextLoaded = true
        body.innerHTML = `${notice('این سفارش قبلاً توسط همین حساب خریدار تأیید شده است.', 'success')}<div class="ops-confirmation"><h3>یادداشت تحویل ثبت‌شده</h3><p class="ops-text">${esc(data.confirmation.note)}</p><small>${esc(safeDate(data.confirmation.confirmed_at))}</small></div>`
        submit.hidden = true
        cancel.textContent = 'بستن'
        cancel.focus()
        return
      }
      if (!data.can_confirm) {
        contextLoaded = true
        body.innerHTML = emptyState('این سفارش قابل تأیید تحویل نیست', 'تأیید دریافت فقط برای سفارش ارسال‌شده و متعلق به حساب خریدار مجاز است.')
        submit.hidden = true
        cancel.textContent = 'بستن'
        cancel.focus()
        return
      }
      const documents = data.documents
      const documentOptions = documents.map(document => `<option value="${esc(document.id)}">${esc(document.file_name)} · ${esc(DOC_TYPES[document.doc_type] || 'مدرک')} · ${esc(DOC_STATUS[document.status] || 'وضعیت ثبت‌شده')}</option>`).join('')
      body.innerHTML = `<div class="ops-confirm-summary">سفارش ${esc(data.order_number || order.order_number || 'ثبت نشده')} · ${esc(statusLabel(data.status))}</div>
        <label class="ops-field" for="${sequence}-note">یادداشت دریافت محموله<textarea id="${sequence}-note" name="note" required minlength="5" maxlength="1000" aria-describedby="${sequence}-note-hint" placeholder="مثلاً: محموله کامل و بدون آسیب دریافت شد؛ تعداد و مشخصات با سفارش تطبیق داده شد."></textarea><small id="${sequence}-note-hint">بین ۵ تا ۱۰۰۰ نویسه؛ شرح واقعی دریافت را بنویسید. این متن در تاریخچه و تأیید تحویل ثبت می‌شود.</small></label>
        <label class="ops-field" for="${sequence}-document">مدرک پیوست (اختیاری)<select id="${sequence}-document" name="document_id"><option value="">بدون مدرک</option>${documentOptions}</select><small>فقط مدارک ارسال‌شده توسط شما برای همین سفارش قابل انتخاب‌اند.</small></label>`
      contextLoaded = true
      submit.hidden = false
      submit.disabled = false
      panel.querySelector(`#${sequence}-note`)?.focus()
    } catch (error) {
      if (!isOpen() || requestSequence !== loadSequence) return
      body.innerHTML = `${notice(friendlyError(error, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'), 'error')}<button type="button" class="secondary-button" data-delivery-retry>تلاش دوباره</button>`
      submit.hidden = true
      body.querySelector('[data-delivery-retry]')?.addEventListener('click', () => { void loadContext() })
    }
  }

  closeButton.onclick = () => close(null)
  cancel.onclick = () => close(null)
  backdrop.onclick = event => { if (event.target === backdrop) close(null) }
  body.addEventListener('input', clearError)
  body.addEventListener('change', clearError)
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (submitting || !contextLoaded) return
    const noteField = panel.querySelector(`#${sequence}-note`)
    const documentField = panel.querySelector(`#${sequence}-document`)
    const note = String(noteField?.value || '').trim()
    const documentId = String(documentField?.value || '') || null
    clearError()
    if (note.length < 5 || note.length > 1000 || !NOTE_LETTERS.test(note)) {
      noteField?.setAttribute('aria-invalid', 'true')
      showError('یادداشت تحویل باید بین ۵ تا ۱۰۰۰ نویسه و دارای متن معتبر باشد.')
      noteField?.focus()
      return
    }
    if (/^(test|testing|sample|example|تست|آزمایشی|نمونه)([\s.!_-]*)$/i.test(note)) {
      noteField?.setAttribute('aria-invalid', 'true')
      showError('یادداشت تحویل باید شرح واقعی دریافت محموله باشد.')
      noteField?.focus()
      return
    }
    submitting = true
    disableControls(true)
    submit.textContent = 'در حال ثبت تأیید…'
    try {
      const { data, error } = await db.rpc(OPERATIONS_RPCS.confirmDelivery, {
        p_order_id: order.id, p_note: note, p_document_id: documentId
      })
      if (error) throw error
      if (!isOpen()) return
      result = data
      submitting = false
      close(result)
    } catch (error) {
      if (!isOpen()) return
      showError(friendlyError(error, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'))
    } finally {
      if (isOpen()) {
        submitting = false
        disableControls(false)
        submit.disabled = false
        submit.textContent = 'ثبت تأیید تحویل'
      }
    }
  })
  document.addEventListener('keydown', onKey)
  requestAnimationFrame(() => cancel.focus())
  void loadContext()

  const confirmation = await completion
  if (confirmation && confirmation.already_confirmed !== true) {
    notify(options, 'دریافت سفارش ثبت و وضعیت آن به تحویل‌شده تغییر کرد.')
    try {
      await options?.onConfirmed?.(confirmation)
    } catch (error) {
      notify(options, friendlyError(error, 'تأیید ثبت شد، اما تازه‌سازی فهرست سفارش‌ها ممکن نشد.'), 'warning')
    }
  }
  return confirmation
}
