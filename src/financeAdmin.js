// پنل مالی مدیر. همه کنترل‌های دسترسی داخل دیتابیس انجام می‌شود؛ این فایل فقط رابط است.
import { esc, faNumber, faDate, errorText, setMessage, loading, emptyState, promptDialog, confirmDialog } from './uiKit.js'
import { jpDateTime } from './jalali.js'
import { chartCard, areaChart, barChart, donutChart, progressRing, compareBars, numberTable, chartPalette, chartDigits } from './charts.js'
import './charts.css'

const PAGE_CSS = `
.fin-page{direction:rtl;text-align:right;color:rgb(var(--mt-fg))}
.fin-page .fin-hero{display:flex;align-items:flex-start;justify-content:space-between;gap:1.5rem;flex-wrap:wrap;margin-bottom:1.5rem}
.fin-page .fin-kicker{margin:0 0 .3rem;color:rgb(var(--mt-primary));font-size:.68rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase}
.fin-page .fin-hero h2{margin:0;color:rgb(var(--mt-fg));font-size:clamp(1.45rem,2.6vw,2rem);font-weight:800;line-height:1.4;letter-spacing:-.01em}
.fin-page .fin-hero p{max-width:46rem;margin:.55rem 0 0;color:rgb(var(--mt-fg-2));font-size:.84rem;line-height:2}
.fin-page .fin-actions{display:flex;flex-wrap:wrap;gap:.6rem}.fin-page .fin-actions button{min-height:2.7rem;white-space:nowrap;border-radius:999px}
.fin-page #fin-message:empty{display:none}.fin-page #fin-message .sy-notice{margin:0 0 1rem}
.fin-page .fin-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.8rem;margin:0 0 1.3rem}
.fin-page .fin-kpi{position:relative;display:grid;gap:.45rem;min-width:0;padding:1.15rem;background:linear-gradient(180deg,var(--mt-sheen),var(--mt-sheen-2)),rgb(var(--mt-surface));border:1px solid rgb(var(--mt-line)/.75);border-radius:1.25rem;box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset);overflow:hidden}
.fin-page .fin-kpi::after{content:"";position:absolute;inset-inline-start:0;top:0;bottom:0;width:.28rem;background:rgb(var(--mt-primary))}
.fin-page .fin-kpi--warning::after{background:rgb(var(--mt-accent))}.fin-page .fin-kpi span{color:rgb(var(--mt-fg-2));font-size:.74rem;font-weight:700}
.fin-page .fin-kpi b{color:rgb(var(--mt-fg));font-size:clamp(1.25rem,4vw,1.75rem);font-weight:800;line-height:1.5;overflow-wrap:anywhere}
.fin-page .fin-tabs{display:flex;gap:.35rem;overflow-x:auto;scrollbar-width:none;margin-bottom:1rem;padding:.35rem;background:rgb(var(--mt-fg)/.035);border:1px solid rgb(var(--mt-line)/.7);border-radius:999px}
.fin-page .fin-tabs::-webkit-scrollbar{display:none}.fin-page .fin-tab{display:inline-flex;align-items:center;gap:.4rem;flex:none;min-height:2.5rem;padding:.55rem .95rem;border-radius:999px;background:transparent;color:rgb(var(--mt-fg-2));font-size:.78rem;font-weight:800;white-space:nowrap;transition:background .2s,color .2s}
.fin-page .fin-tab:hover{color:rgb(var(--mt-fg))}
.fin-page .fin-tab[aria-selected="true"]{background:rgb(var(--mt-surface));color:rgb(var(--mt-primary));box-shadow:var(--mt-card-shadow)}
.fin-page .fin-tab .fin-count{display:grid;place-items:center;min-width:1.4rem;height:1.4rem;padding:0 .3rem;border-radius:999px;background:rgb(var(--mt-fg)/.06);font-size:.65rem}
.fin-page .fin-tab[aria-selected="true"] .fin-count{background:rgb(var(--mt-primary)/.12);color:rgb(var(--mt-primary))}
.fin-page .fin-section[hidden]{display:none}
.fin-page .fin-section{display:grid;gap:.9rem;min-width:0;padding:1.1rem;background:rgb(var(--mt-surface));border:1px solid rgb(var(--mt-line)/.75);border-radius:1.25rem;box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}
.fin-page .fin-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.8rem;flex-wrap:wrap}
.fin-page .fin-section-head h3{margin:0;font-size:1rem;font-weight:800;color:rgb(var(--mt-fg))}.fin-page .fin-section-head p{margin:.3rem 0 0;color:rgb(var(--mt-fg-2));font-size:.76rem;line-height:1.9}
.fin-page .fin-table-wrap{display:none;overflow-x:auto;border:1px solid rgb(var(--mt-line)/.75);border-radius:1rem}
.fin-page .fin-table{width:100%;min-width:46rem;border-collapse:collapse;font-size:.79rem}.fin-page .fin-table th{padding:.8rem .9rem;background:rgb(var(--mt-fg)/.03);color:rgb(var(--mt-fg-2));font-size:.68rem;font-weight:800;text-align:right;white-space:nowrap}
.fin-page .fin-table td{padding:.9rem;border-top:1px solid rgb(var(--mt-line)/.6);vertical-align:middle}.fin-page .fin-table tbody tr:hover{background:rgb(var(--mt-primary)/.04)}
.fin-page .fin-primary{display:grid;gap:.3rem;min-width:9rem}.fin-page .fin-primary strong{font-size:.82rem;color:rgb(var(--mt-fg))}.fin-page .fin-primary small,.fin-page .fin-sub{color:rgb(var(--mt-fg-2));font-size:.68rem;line-height:1.8;overflow-wrap:anywhere}
.fin-page .fin-money{font-weight:800;color:rgb(var(--mt-primary));white-space:nowrap;font-variant-numeric:tabular-nums}
.fin-page .fin-status{display:inline-flex;align-items:center;gap:.3rem;padding:.25rem .6rem;border-radius:999px;background:rgb(var(--mt-ok-bg));color:rgb(var(--mt-ok));font-size:.68rem;font-weight:800;white-space:nowrap}
.fin-page .fin-status::before{content:"";width:.35rem;height:.35rem;border-radius:50%;background:currentColor}.fin-page .fin-status--warning{background:rgb(var(--mt-warn-bg));color:rgb(var(--mt-warn))}.fin-page .fin-status--danger{background:rgb(var(--mt-bad-bg));color:rgb(var(--mt-bad))}
.fin-page .fin-row-actions{display:flex;gap:.4rem;flex-wrap:wrap}.fin-page .fin-row-actions button{min-height:2.2rem;padding:.42rem .75rem;font-size:.7rem;border-radius:999px;white-space:nowrap}
.fin-page .fin-danger{color:rgb(var(--mt-bad));border-color:rgb(var(--mt-bad)/.5);background:transparent}
.fin-page .fin-cards{display:grid;gap:.8rem}.fin-page .fin-card{display:grid;gap:.85rem;padding:1rem;border:1px solid rgb(var(--mt-line)/.75);border-radius:1.1rem;background:rgb(var(--mt-surface))}
.fin-page .fin-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.6rem}.fin-page .fin-card-head h4{margin:0;font-size:.86rem;font-weight:800;line-height:1.8;overflow-wrap:anywhere}.fin-page .fin-card-head small{display:block;margin-top:.2rem;color:rgb(var(--mt-fg-2));font-size:.68rem}
.fin-page .fin-card-meta{display:grid;grid-template-columns:1fr 1fr;gap:.65rem;margin:0;padding:.75rem;border-radius:.9rem;background:rgb(var(--mt-fg)/.03)}
.fin-page .fin-card-meta dt{color:rgb(var(--mt-fg-2));font-size:.66rem}.fin-page .fin-card-meta dd{margin:.2rem 0 0;font-size:.78rem;font-weight:800;overflow-wrap:anywhere}
.fin-page .fin-card .fin-row-actions{padding-top:.75rem;border-top:1px dashed rgb(var(--mt-line)/.8)}
.fin-page .fin-review-orders{display:grid;gap:.65rem}.fin-page .fin-review-order{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap}.fin-page .fin-review-order strong{font-size:.75rem;overflow-wrap:anywhere}
.fin-page .fin-id{direction:ltr;unicode-bidi:plaintext;overflow-wrap:anywhere}.fin-page .fin-review-error{padding-block:.5rem}
.fin-page .fin-empty{padding:1.3rem .5rem}.fin-page .fin-loading{min-height:12rem}.fin-page .sy-notice{margin:0 0 1rem;font-size:.8rem;line-height:1.9}
.fin-page button:focus-visible{outline:3px solid rgb(var(--mt-primary)/.35);outline-offset:3px}
.fin-page button:disabled{cursor:not-allowed;opacity:.55}
.fin-page .fin-tabs:focus-within{outline:2px solid rgb(var(--mt-primary)/.35);outline-offset:3px}
.fin-dialog .sy-dialog{max-width:35rem;direction:rtl}.fin-dialog .sy-dialog-form{gap:.9rem}.fin-dialog .sy-dialog-form label small{font-weight:500}
.fin-dialog .fin-dialog-note{margin:0;padding:.7rem .85rem;border-radius:.9rem;background:rgb(var(--mt-fg)/.03);color:rgb(var(--mt-fg-2));font-size:.74rem;line-height:1.9}
.fin-dialog .fin-dialog-error{margin:0;color:rgb(var(--mt-bad));font-size:.74rem;font-weight:700;line-height:1.8}
.fin-dialog .sy-dialog-actions button{min-height:2.7rem;border-radius:999px}
@media(min-width:640px){.fin-page .fin-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}.fin-page .fin-card-meta{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(min-width:900px){.fin-page .fin-table-wrap{display:block}.fin-page .fin-cards{display:none}.fin-page .fin-section{padding:1.25rem}.fin-page .fin-empty{padding:2rem}}
@media(max-width:480px){.fin-page .fin-kpi{padding:.9rem}.fin-page .fin-section{padding:.9rem}.fin-page .fin-hero{gap:1rem}.fin-page .fin-actions{width:100%}.fin-page .fin-actions button{flex:1}.fin-page .fin-card-meta{grid-template-columns:1fr 1fr}.fin-dialog .sy-dialog-actions{flex-direction:column-reverse}.fin-dialog .sy-dialog-actions button{width:100%}}
@media(prefers-reduced-motion:reduce){.fin-page *,.fin-dialog *{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`

const f = { db: null, render: () => {}, toast: () => {}, vendors: () => [], orders: () => [], data: null, loading: false, loaded: false, tab: 'payments', busy: new Set() }
let styleSequence = 0
let dialogSequence = 0

function ensureStyles() {
  if (typeof document === 'undefined') return ''
  const id = 'finance-admin-styles'
  if (!document.getElementById(id)) {
    const style = document.createElement('style')
    style.id = id
    style.textContent = PAGE_CSS
    ;(document.head || document.documentElement).appendChild(style)
  }
  return id
}

const STYLE_ATTR = `data-fin-styles="${ensureStyles() || 'finance-admin-styles'}"`
const faDigits = value => String(value ?? '').replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[digit])
const normalizeDigits = value => String(value ?? '').replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/٬/g, '').replace(/\s+/g, ' ').trim()
const money = value => value == null || value === '' || !Number.isFinite(Number(value)) ? 'نامشخص' : faNumber(value)
const safeDate = value => { if (!value) return 'ثبت نشده'; try { return Number.isNaN(new Date(value).getTime()) ? 'تاریخ نامشخص' : faDate(value) } catch { return 'تاریخ نامشخص' } }
const friendlyError = (error, fallback) => {
  const raw = String(error?.message || error || '')
  if (/payment exceeds order total/i.test(raw)) return 'مبلغ پرداخت از باقی‌ماندهٔ سفارش بیشتر است.'
  if (/refund exceeds the original payment/i.test(raw)) return 'مبلغ بازگشت وجه از پرداخت باقی‌مانده بیشتر است.'
  if (/invalid (amount|refund amount)/i.test(raw)) return 'مبلغ واردشده معتبر نیست؛ حداکثر دو رقم اعشار مجاز است.'
  if (/authentication required/i.test(raw)) return 'برای ثبت این عملیات باید وارد سامانه شوید.'
  if (/purchase not found/i.test(raw)) return 'خرید پیدا نشد؛ فهرست بررسی‌ها را تازه کنید.'
  if (/purchase is not awaiting review/i.test(raw)) return 'این خرید دیگر در انتظار بررسی نیست؛ فهرست را تازه کنید.'
  if (/review access denied/i.test(raw)) return 'بررسی این خرید ممکن نشد؛ لطفاً دوباره تلاش کنید.'
  if (/invalid review decision/i.test(raw)) return 'اطلاعات تصمیم بررسی معتبر نیست.'
  if (/order not found/i.test(raw)) return 'سفارش پیدا نشد؛ فهرست سفارش‌ها را تازه کنید.'
  if (/invalid method/i.test(raw)) return 'روش پرداخت انتخاب‌شده پشتیبانی نمی‌شود.'
  if (/settlement is not approved/i.test(raw)) return 'این تسویه دیگر در وضعیت قابل پرداخت نیست.'
  if (/approved amount exceeds current vendor balance/i.test(raw)) return 'مبلغ تأییدشده از موجودی فعلی فروشنده بیشتر است.'
  if (/bank reference required/i.test(raw)) return 'شماره پیگیری بانکی معتبر وارد کنید.'
  if (/duplicate bank reference/i.test(raw)) return 'این شماره پیگیری بانکی قبلاً ثبت شده است.'
  try {
    const localized = errorText(error)
    return localized !== raw && /[\u0600-\u06FF]/.test(localized) ? localized : fallback
  } catch { /* Use a safe Persian fallback. */ }
  return fallback
}
const statusLabels = {
  pending: 'در انتظار بررسی', confirmed: 'تأییدشده', requested: 'در انتظار بررسی', approved: 'تأییدشده', rejected: 'ردشده', paid: 'پرداخت‌شده', failed: 'ناموفق', refunded: 'بازگشت وجه', processing: 'در حال پردازش', cancelled: 'لغوشده', completed: 'تکمیل‌شده', active: 'فعال', inactive: 'غیرفعال'
}
const statusFa = value => statusLabels[value] || 'وضعیت نامشخص'
const methodLabels = { bank_transfer: 'انتقال بانکی', cash: 'نقدی', cheque: 'چک', other: 'سایر روش‌ها' }
const methodFa = value => methodLabels[value] || 'روش نامشخص'
const checkoutMethodLabels = {
  direct_payment: 'پرداخت مستقیم',
  proforma: 'پیش‌فاکتور',
  expert_confirmation: 'تأیید کارشناسی',
  post_settlement: 'تسویه پس از تحویل',
  deposit: 'پیش‌پرداخت',
  approved_credit: 'اعتبار تأییدشده برای این خرید'
}
const checkoutMethodFa = value => checkoutMethodLabels[value] || 'روش نامشخص'
const purchaseLabel = purchase => {
  const number = purchase?.purchase_number || purchase?.request_number
  return number ? `خرید ${number}` : 'خرید ثبت نشده'
}
const customerLabel = purchase => purchase?.customer_name || purchase?.profile?.full_name || purchase?.full_name || 'ثبت نشده'
const rawValue = value => typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value) ? value : ''
const idem = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
const vendors = () => { try { return Array.isArray(f.data?.financeVendors) ? f.data.financeVendors : Array.isArray(f.vendors()) ? f.vendors() : [] } catch { return [] } }
const orders = () => { try { return Array.isArray(f.data?.financeOrders) ? f.data.financeOrders : Array.isArray(f.orders()) ? f.orders() : [] } catch { return [] } }
const vendorName = id => vendors().find(v => String(v.id) === String(id))?.name || vendors().find(v => String(v.id) === String(id))?.company_name || vendors().find(v => String(v.id) === String(id))?.display_name || 'فروشندهٔ ثبت‌شده'
const orderMap = () => new Map(orders().map(o => [String(o.id), o]))
const orderLabel = (id, map = orderMap()) => {
  if (!id) return 'سفارش ثبت نشده'
  const order = map.get(String(id))
  if (order?.order_number) return `سفارش ${esc(order.order_number)}`
  const city = order?.delivery_city || order?.city
  return city ? `سفارش ثبت‌شده · ${esc(city)}` : 'سفارش ثبت‌شده'
}
const statusBadge = value => `<span class="fin-status ${['pending', 'requested', 'processing'].includes(value) ? 'fin-status--warning' : ['rejected', 'failed', 'cancelled'].includes(value) ? 'fin-status--danger' : ''}">${statusFa(value)}</span>`
const finAction = (name, ...args) => ({ name, args })
const btn = (label, action, variant = '', disabled = false, attributes = '') => `<button type="button" class="${variant === 'danger' ? 'secondary-button fin-danger' : variant === 'primary' ? 'primary-button' : 'secondary-button'}" data-fin-action="${esc(action.name)}" data-fin-args="${esc(JSON.stringify(action.args))}" ${disabled || f.busy.size ? 'disabled' : ''} ${attributes}>${label}</button>`
const actions = (...buttons) => `<div class="fin-row-actions">${buttons.filter(Boolean).join('')}</div>`
const recordById = (kind, id) => f.data?.[kind]?.find(row => String(row.id) === String(id))
const dataError = () => f.data?.err || f.data?.balanceError || f.data?.vendorsError || f.data?.ordersError
const friendlyLoadError = () => f.data?.balanceError ? 'دریافت موجودی برخی فروشندگان ممکن نشد؛ اطلاعات دیگری نمایش داده می‌شود. لطفاً دوباره تلاش کنید.' : friendlyError(dataError(), 'دریافت بخشی از اطلاعات مالی ممکن نشد. دوباره تلاش کنید.')

function notify(message, tone = 'success') {
  try { f.toast(message, tone) } catch { /* The injected page notice remains available. */ }
  try { setMessage(document, '#fin-message', message, tone) } catch { /* Toast callbacks already attempted. */ }
}

let activeDialog = null
let dialogOpener = null
let pendingDialogFocus = null
let actionsBound = false
function bindFinanceActions() {
  if (actionsBound || typeof document === 'undefined') return
  actionsBound = true
  document.addEventListener('click', event => {
    const tab = event.target?.closest?.('[data-fin-tab]')
    if (tab && tab.closest('.fin-page')) {
      window.finApp?.setTab(tab.dataset.finTab)
      return
    }
    const button = event.target?.closest?.('button[data-fin-action]')
    if (!button || button.disabled || !button.closest('.fin-page')) return
    const handler = window.finApp?.[button.dataset.finAction]
    if (typeof handler !== 'function') return
    dialogOpener = button
    let args = []
    try {
      args = JSON.parse(button.dataset.finArgs || '[]')
      if (!Array.isArray(args)) throw new Error('invalid action arguments')
    } catch {
      notify('اجرای این عملیات ممکن نشد. دوباره تلاش کنید.', 'error')
      return
    }
    Promise.resolve(handler(...args)).catch(error => notify(friendlyError(error, 'اجرای این عملیات ممکن نشد. دوباره تلاش کنید.'), 'error')).finally(() => {
      if (dialogOpener === button) dialogOpener = null
    })
  })
  document.addEventListener('keydown', event => {
    const tab = event.target?.closest?.('[data-fin-tab]')
    if (tab && tab.closest('.fin-page')) tabKeydown(event)
  })
}
function bindDialog(promise, className) {
  const opener = dialogOpener
  dialogOpener = null
  if (typeof document !== 'undefined') {
    activeDialog = [...document.querySelectorAll('.sy-dialog-backdrop')].at(-1) || null
    activeDialog?.classList.add(className)
    if (activeDialog) activeDialog.dataset.finDialog = String(++dialogSequence)
  }
  const pending = Promise.resolve(promise).finally(() => {
    if (activeDialog?.classList.contains(className) && !activeDialog.isConnected) activeDialog = null
    if (opener?.isConnected) return
    const action = opener?.dataset.finAction
    const args = opener?.dataset.finArgs || '[]'
    pendingDialogFocus = { action, args }
  })
  return pending
}
function restoreDialogFocus() {
  if (!pendingDialogFocus) return
  const { action, args } = pendingDialogFocus
  pendingDialogFocus = null
  const matches = [...document.querySelectorAll('.fin-page button[data-fin-action]')].filter(button => button.dataset.finAction === action && button.dataset.finArgs === args && !button.disabled)
  // Every row renders a table copy and a card copy; only one is laid out at the current width.
  const target = matches.find(button => button.getClientRects().length) || matches[0]
  target?.focus()
}
function dialogForm() { return activeDialog?.querySelector('form') || null }
function configureDialog(form, submit, error, onValid) {
  if (!form || !submit) return
  form.noValidate = true
  error.hidden = true
  error.setAttribute('role', 'alert')
  const showError = message => {
    error.textContent = message
    error.hidden = false
    const invalid = form.querySelector('[aria-invalid="true"]')
    ;(invalid || form.querySelector('input, select, textarea'))?.focus()
  }
  form.addEventListener('input', () => { error.hidden = true; form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid')) })
  form.addEventListener('change', () => { error.hidden = true; form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid')) })
  form.addEventListener('submit', event => {
    event.preventDefault()
    event.stopImmediatePropagation()
    if (submit.disabled) return
    submit.disabled = true
    const restore = () => { if (form.isConnected) submit.disabled = false }
    Promise.resolve().then(() => onValid(new FormData(form), showError)).catch(() => showError('ثبت این عملیات ممکن نشد. دوباره تلاش کنید.')).finally(restore)
  })
}

function dialogError(form) {
  if (!form) return null
  const error = document.createElement('p')
  error.className = 'fin-dialog-error'
  form.appendChild(error)
  return error
}

function tabKeydown(event) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const tabs = [...document.querySelectorAll('[data-fin-tab]')]
  const current = event.target?.closest?.('[data-fin-tab]') || event.currentTarget
  const index = tabs.indexOf(current)
  if (index < 0 || !tabs.length) return
  event.preventDefault()
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowLeft' ? 1 : -1) + tabs.length) % tabs.length
  window.finApp?.setTab(tabs[next].dataset.finTab)
}

function validAmount(value) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : null
}

function addRowBusy(kind, id) {
  const key = `${kind}:${id}`
  if (f.busy.has(key)) return false
  f.busy.add(key)
  f.render()
  return true
}
function removeRowBusy(kind, id) { f.busy.delete(`${kind}:${id}`); f.render(); restoreDialogFocus() }

async function rpc(fn, args, okMessage, fallback = 'عملیات مالی ثبت نشد. لطفاً دوباره تلاش کنید.') {
  try {
    const { data, error } = await f.db.rpc(fn, args)
    if (error) throw error
    notify(okMessage)
    await loadFinance()
    return data ?? true
  } catch (error) {
    notify(friendlyError(error, fallback), 'error')
    return null
  }
}

export function initFinance({ db, render, toast: notifyToast, getVendors, getOrders }) {
  f.db = db
  f.render = typeof render === 'function' ? render : () => {}
  f.toast = typeof notifyToast === 'function' ? notifyToast : () => {}
  f.vendors = typeof getVendors === 'function' ? getVendors : () => []
  f.orders = typeof getOrders === 'function' ? getOrders : () => []
  bindFinanceActions()
}

export async function loadFinance() {
  if (!f.db) { f.loading = false; return }
  if (f.loading) return
  f.loading = true
  f.data = { pay: [], set: [], st: [], ref: [], purchases: [], financeVendors: [], financeOrders: [], bal: {}, ...(f.data || {}), err: null, balanceError: null, vendorsError: null, ordersError: null, purchasesError: null }
  f.render()
  try {
    const [pay, set, st, ref, purchases, financeVendors, financeOrders] = await Promise.all([
      () => f.db.from('ls_payments').select('*').order('created_at', { ascending: false }).limit(50),
      () => f.db.from('ls_settlements').select('*').order('created_at', { ascending: false }).limit(50),
      () => f.db.from('ls_finance_settings').select('*'),
      () => f.db.from('ls_refunds').select('*').order('created_at', { ascending: false }).limit(30),
      () => f.db.from('ls_purchases_021').select('id,customer_id,checkout_method,total_amount,deposit_percent,review_status,created_at,offers,ls_purchase_parts_021(order_id,ls_orders(order_number,status,total_amount))').eq('review_status', 'pending').in('checkout_method', ['expert_confirmation', 'approved_credit']).order('created_at', { ascending: false }),
      () => f.db.from('ls_vendors').select('id,name').order('name', { ascending: true }),
      () => f.db.from('ls_orders').select('id,order_number,total_amount,currency,status').order('created_at', { ascending: false })
    ].map(request => Promise.resolve().then(request).catch(error => ({ data: null, error }))))
    const vendorRows = financeVendors.error ? vendors() : financeVendors.data || []
    const orderRows = financeOrders.error ? orders() : financeOrders.data || []
    const vids = [...new Set([...vendorRows, ...(set.data || []).map(x => x.vendor_id)].map(v => v?.id || v).filter(Boolean))]
    const bal = {}
    const balanceResults = await Promise.all(vids.map(async id => {
      try {
        const { data, error } = await f.db.rpc('ls_finance_vendor_balance', { p_vendor: id })
        return [id, error ? null : data]
      } catch { return [id, null] }
    }))
    const failedBalances = balanceResults.some(([, value]) => value == null)
    for (const [id, value] of balanceResults) bal[id] = value
    f.data = { pay: pay.data || [], set: set.data || [], st: st.data || [], ref: ref.data || [], purchases: purchases.data || [], financeVendors: vendorRows, financeOrders: orderRows, bal, err: pay.error || set.error || st.error || ref.error || null, balanceError: failedBalances ? new Error('some vendor balances are unavailable') : null, vendorsError: financeVendors.error || null, ordersError: financeOrders.error || null, purchasesError: purchases.error || null }
  } catch (error) {
    f.data = { pay: [], set: [], st: [], ref: [], purchases: [], financeVendors: [], financeOrders: [], bal: {}, err: error, balanceError: null, vendorsError: null, ordersError: null, purchasesError: error }
  } finally {
    f.loading = false
    f.loaded = true
    f.render()
  }
}

const reload = () => loadFinance()

window.finApp = {
  reload,
  tabKeydown,
  setTab(tab) {
    if (!['payments', 'settlements', 'balances', 'settings', 'reviews'].includes(tab)) return
    f.tab = tab
    f.render()
    requestAnimationFrame(() => document.querySelector(`[data-fin-tab="${tab}"]`)?.focus())
  },
  async confirmPay(id) {
    if (!addRowBusy('pay', id)) return
    try {
      const payment = recordById('pay', id)
      const approved = await bindDialog(confirmDialog('تأیید پرداخت مشتری', `پرداخت ${money(payment?.amount)} ریال برای ${orderLabel(payment?.order_id)} تأیید شود؟ پس از تأیید، اثر آن در موجودی فروشنده ثبت می‌شود.`, { confirmText: 'تأیید پرداخت', cancelText: 'بازگشت', danger: false }), 'fin-dialog')
      if (!approved) return
      await rpc('ls_finance_confirm_payment', { p_payment: id }, 'پرداخت با موفقیت تأیید شد.')
    } finally { removeRowBusy('pay', id) }
  },
  async approveSet(id) {
    if (!addRowBusy('set', id)) return
    try {
      await approveSettlementDialog(id)
    } finally { removeRowBusy('set', id) }
  },
  async rejectSet(id) {
    if (!addRowBusy('set', id)) return
    try {
      await rejectSettlementDialog(id)
    } finally { removeRowBusy('set', id) }
  },
  async paySet(id) {
    if (!addRowBusy('set', id)) return
    try {
      await paySettlementDialog(id)
    } finally { removeRowBusy('set', id) }
  },
  async approvePurchase(id) {
    if (!addRowBusy('purchase', id)) return
    try {
      const purchase = recordById('purchases', id)
      const approved = await bindDialog(confirmDialog('تأیید بررسی خرید', `این تصمیم فقط برای همین خرید اعمال می‌شود و اعتبار عمومی برای مشتری ایجاد نمی‌کند. خرید ${money(purchase?.total_amount)} ریال با روش ${checkoutMethodFa(purchase?.checkout_method)} تأیید شود؟`, { confirmText: 'تأیید همین خرید', cancelText: 'بازگشت', danger: false }), 'fin-dialog')
      if (!approved) return
      await rpc('ls_review_purchase_036', { p_purchase: id, p_approve: true, p_note: 'تأیید بررسی این خرید توسط مدیر مالی' }, 'بررسی این خرید تأیید شد.', 'ثبت تأیید این خرید ممکن نشد. لطفاً دوباره تلاش کنید.')
    } finally { removeRowBusy('purchase', id) }
  },
  async rejectPurchase(id) {
    if (!addRowBusy('purchase', id)) return
    try {
      await rejectPurchaseDialog(id)
    } finally { removeRowBusy('purchase', id) }
  },
  async recordPay() {
    if (f.busy.size) return
    const key = 'recordPay'
    f.busy.add(key)
    f.render()
    try {
      const available = orders()
      const fields = available.length
        ? [{ name: 'order', label: 'سفارش', type: 'select', required: true, options: [{ value: '', label: 'یک سفارش را انتخاب کنید' }, ...available.map(order => ({ value: order.id, label: `${orderLabel(order.id)} · ${order.total_amount != null && Number.isFinite(Number(order.total_amount)) ? `${money(order.total_amount)} ریال` : 'مبلغ ثبت‌شده'}` }))] }]
        : [{ name: 'order', label: 'شماره سفارش', required: true, value: '', placeholder: 'شماره سفارش را وارد کنید', hint: 'فهرست سفارش‌ها دریافت نشد؛ شماره سفارش را از بخش سفارش‌ها بردارید.' }]
      fields.push(
        { name: 'amount', label: 'مبلغ پرداخت (ریال)', type: 'text', inputmode: 'decimal', required: true, placeholder: 'مبلغ را به ریال وارد کنید', hint: 'حداکثر دو رقم اعشار.' },
        { name: 'method', label: 'روش پرداخت', type: 'select', required: true, value: 'bank_transfer', options: Object.entries(methodLabels).map(([value, label]) => ({ value, label })) },
        { name: 'reference', label: 'شماره پیگیری بانکی (اختیاری)', maxlength: 120, placeholder: 'در صورت وجود' },
        { name: 'paid_at', label: 'تاریخ و ساعت پرداخت (اختیاری، شمسی)', html: jpDateTime('', '', { name: 'paid_at' }), hint: 'خالی باشد، زمان ثبت در سامانه استفاده می‌شود.' }
      )
      const pending = bindDialog(promptDialog('ثبت پرداخت دستی', fields, { description: 'پرداخت پس از بررسی، برای سفارش انتخاب‌شده ثبت و تأیید می‌شود. مبلغ از باقی‌ماندهٔ سفارش بیشتر نمی‌تواند باشد.', confirmText: 'ثبت و تأیید پرداخت', cancelText: 'انصراف', danger: false }), 'fin-dialog')
      const form = dialogForm()
      const submit = form?.querySelector('button[type="submit"]')
      const error = dialogError(form)
      if (form && submit) configureDialog(form, submit, error, async (values, showError) => {
        const order = String(values.get('order') || '').trim()
        const amount = validAmount(normalizeDigits(values.get('amount')))
        if (!order) { form.querySelector('[name="order"]')?.setAttribute('aria-invalid', 'true'); return showError('سفارش را انتخاب کنید یا شماره سفارش را وارد کنید.') }
        if (amount === null) { form.querySelector('[name="amount"]')?.setAttribute('aria-invalid', 'true'); return showError('مبلغ پرداخت باید مثبت و حداکثر دو رقم اعشار باشد.') }
        const paid = values.get('paid_at')?.trim()
        const paidAt = paid ? new Date(paid) : null
        if (paid && Number.isNaN(paidAt.getTime())) { form.querySelector('[name="paid_at"]')?.closest('.jp')?.querySelector('.jp-text')?.setAttribute('aria-invalid', 'true'); return showError('تاریخ و ساعت را به شکل شمسی مانند ۱۴۰۵/۰۸/۲۹ ۱۳:۳۰ وارد کنید.') }
        const paymentId = idem()
        submit.textContent = 'در حال ثبت پرداخت…'
        try {
          const { error: rpcError } = await f.db.rpc('ls_finance_record_payment', { p_order: order, p_amount: amount, p_method: values.get('method'), p_bank_reference: (values.get('reference') || '').trim(), p_tracking: '', p_paid_at: paidAt ? paidAt.toISOString() : null, p_idempotency: paymentId })
          if (rpcError) throw rpcError
          notify('پرداخت ثبت و تأیید شد.')
          form.closest('.sy-dialog-backdrop')?.querySelector('.sy-dialog-close')?.click()
          await loadFinance()
        } catch (rpcError) {
          showError(friendlyError(rpcError, 'پرداخت ثبت نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.'))
        } finally {
          if (form.isConnected) submit.textContent = 'ثبت و تأیید پرداخت'
        }
      })
      await pending
    } finally {
      f.busy.delete(key)
      f.render()
      restoreDialogFocus()
    }
  },
  async refund(id) {
    if (!addRowBusy('pay', id)) return
    try {
      await refundDialog(id)
    } finally { removeRowBusy('pay', id) }
  },
  async saveSetting(key, current) {
    if (f.busy.size) return
    f.busy.add(`setting:${key}`)
    f.render()
    try {
      await editSettingDialog(key, current)
    } finally {
      f.busy.delete(`setting:${key}`)
      f.render()
      restoreDialogFocus()
    }
  }
}

async function editSettingDialog(key, current) {
  const info = settingInfo[key]
  const numeric = ['settlement_min_amount', 'settlement_min_days', 'checkout_deposit_percent'].includes(key)
  const field = info?.choices
    ? { name: 'value', label: 'مقدار تنظیم', type: 'select', required: true, value: String(current ?? ''), options: Object.entries(info.choices).map(([value, label]) => ({ value, label })) }
    : { name: 'value', label: 'مقدار جدید', type: 'text', inputmode: numeric ? 'decimal' : 'text', required: true, value: current ?? '', hint: numeric ? info?.hint : 'مقدار معتبر این تنظیم را وارد کنید.' }
  const pending = bindDialog(promptDialog(info?.title || 'ویرایش تنظیم مالی', [field], { description: info?.hint || 'این تنظیم اختصاصی است؛ مقدار آن با احتیاط و طبق سیاست‌های سامانه تغییر می‌کند.', confirmText: 'ذخیره تنظیم', cancelText: 'انصراف', danger: false }), 'fin-dialog')
  const form = dialogForm()
  const submit = form?.querySelector('button[type="submit"]')
  const error = dialogError(form)
  if (!form || !submit) return pending
  configureDialog(form, submit, error, async (values, showError) => {
    const value = normalizeDigits(values.get('value'))
    if (!value) { form.querySelector('[name="value"]')?.setAttribute('aria-invalid', 'true'); return showError('مقدار تنظیم نمی‌تواند خالی باشد.') }
    if (numeric && !/^\d+(?:\.\d{1,2})?$/.test(value)) { form.querySelector('[name="value"]')?.setAttribute('aria-invalid', 'true'); return showError('مقدار عددی معتبر و حداکثر دو رقم اعشار وارد کنید.') }
    if (key === 'settlement_min_days' && !/^\d+$/.test(value)) { form.querySelector('[name="value"]')?.setAttribute('aria-invalid', 'true'); return showError('فاصلهٔ تسویه باید تعداد روزهای صحیح باشد.') }
    if (key === 'checkout_deposit_percent' && (Number(value) <= 0 || Number(value) > 100)) { form.querySelector('[name="value"]')?.setAttribute('aria-invalid', 'true'); return showError('درصد پیش‌پرداخت باید مثبت و حداکثر ۱۰۰ باشد.') }
    submit.textContent = 'در حال ذخیره…'
    try {
      const { error: updateError } = await f.db.from('ls_finance_settings').update({ value }).eq('key', key)
      if (updateError) throw updateError
      notify('تنظیم مالی ذخیره شد.')
      form.closest('.sy-dialog-backdrop')?.querySelector('.sy-dialog-close')?.click()
      await loadFinance()
    } catch (updateError) {
      showError(friendlyError(updateError, 'ذخیرهٔ تنظیم مالی ممکن نشد. دوباره تلاش کنید.'))
    } finally {
      if (form.isConnected) submit.textContent = 'ذخیره تنظیم'
    }
  })
  return pending
}

async function decideSettlement(id, approve, values) {
  const reason = (values.get('reason') || '').trim()
  const reference = (values.get('reference') || '').trim() || null
  const amountText = normalizeDigits(values.get('amount'))
  const amount = amountText ? validAmount(amountText) : null
  if (!approve && reason.length < 5) return 'دلیل رد را با حداقل ۵ نویسه وارد کنید.'
  if (approve && amountText && amount === null) return 'مبلغ تأییدی باید مثبت و حداکثر دو رقم اعشار باشد.'
  return rpc('ls_finance_decide_settlement', { p_settlement: id, p_approve: approve, p_amount: approve ? amount : null, p_reference: approve ? reference : reason }, approve ? 'درخواست تسویه تأیید شد.' : 'درخواست تسویه رد شد.')
}

async function approveSettlementDialog(id) {
  const settlement = recordById('set', id)
  bindDialog(promptDialog('تأیید درخواست تسویه', [
    { name: 'amount', label: 'مبلغ تأییدی (ریال)', type: 'text', inputmode: 'decimal', required: false, value: rawValue(settlement?.amount_requested), hint: 'خالی بگذارید تا مبلغ درخواستی استفاده شود؛ حداکثر دو رقم اعشار.' },
    { name: 'reference', label: 'یادداشت تأیید (اختیاری)', value: settlement?.decision_note || '', maxlength: 500, hint: 'این یادداشت در تصمیم تسویه ذخیره می‌شود؛ شماره پیگیری بانکی در مرحلهٔ پرداخت ثبت می‌شود.' }
  ], { description: `فروشنده: ${vendorName(settlement?.vendor_id)} · درخواست: ${money(settlement?.amount_requested)} ریال`, confirmText: 'تأیید درخواست', cancelText: 'انصراف', danger: false }), 'fin-dialog')
  const form = dialogForm()
  const submit = form?.querySelector('button[type="submit"]')
  const error = dialogError(form)
  if (form && submit) configureDialog(form, submit, error, async (values, showError) => {
    const text = normalizeDigits(values.get('amount'))
    if (text && validAmount(text) === null) {
      form.querySelector('[name="amount"]')?.setAttribute('aria-invalid', 'true')
      return showError('مبلغ تأییدی باید مثبت و حداکثر دو رقم اعشار باشد.')
    }
    await decideSettlement(id, true, values)
  })
}

async function rejectSettlementDialog(id) {
  const settlement = recordById('set', id)
  bindDialog(promptDialog('رد درخواست تسویه', [
    { name: 'reason', label: 'دلیل رد', type: 'textarea', required: true, minlength: 5, maxlength: 1000, placeholder: 'دلیل قابل‌فهم برای بررسی بعدی بنویسید…', hint: 'دلیل باید حداقل ۵ نویسه باشد.' }
  ], { description: `فروشنده: ${vendorName(settlement?.vendor_id)} · مبلغ درخواستی: ${money(settlement?.amount_requested)} ریال`, confirmText: 'رد درخواست', cancelText: 'انصراف' }), 'fin-dialog')
  const form = dialogForm()
  const submit = form?.querySelector('button[type="submit"]')
  const error = dialogError(form)
  if (form && submit) configureDialog(form, submit, error, async (values, showError) => {
    if ((values.get('reason') || '').trim().length < 5) {
      form.querySelector('textarea')?.setAttribute('aria-invalid', 'true')
      return showError('دلیل رد را با حداقل ۵ نویسه وارد کنید.')
    }
    await decideSettlement(id, false, values)
  })
}

async function paySettlementDialog(id) {
  const settlement = recordById('set', id)
  bindDialog(promptDialog('ثبت پرداخت تسویه', [
    { name: 'reference', label: 'شماره پیگیری بانکی', required: true, minlength: 4, maxlength: 120, value: settlement?.bank_reference || '', placeholder: 'شماره پیگیری واریز بانکی', hint: 'این شماره باید معتبر و تکراری نباشد.' }
  ], { description: `پرداخت ${money(settlement?.amount_approved)} ریال به ${vendorName(settlement?.vendor_id)} ثبت شود؟`, confirmText: 'ثبت پرداخت', cancelText: 'انصراف', danger: false }), 'fin-dialog')
  const form = dialogForm()
  const submit = form?.querySelector('button[type="submit"]')
  const error = dialogError(form)
  if (form && submit) configureDialog(form, submit, error, async (values, showError) => {
    const reference = (values.get('reference') || '').trim()
    if (reference.length < 4) {
      form.querySelector('input')?.setAttribute('aria-invalid', 'true')
      return showError('شماره پیگیری بانکی را با حداقل ۴ نویسه وارد کنید.')
    }
    await rpc('ls_finance_pay_settlement', { p_settlement: id, p_bank_reference: reference }, 'پرداخت تسویه با موفقیت ثبت شد.')
  })
}

async function refundDialog(id) {
  const payment = recordById('pay', id)
  const already = (f.data?.ref || []).filter(r => String(r.payment_id) === String(id) && r.status !== 'rejected').reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const remaining = Math.max(0, Number(payment?.amount || 0) - already)
  bindDialog(promptDialog('ثبت بازگشت وجه', [
    { name: 'amount', label: 'مبلغ بازگشت وجه (ریال)', type: 'text', inputmode: 'decimal', required: true, value: rawValue(remaining), hint: `حداکثر باقی‌ماندهٔ این پرداخت: ${money(remaining)} ریال؛ حداکثر دو رقم اعشار.` },
    { name: 'reason', label: 'دلیل بازگشت وجه', type: 'textarea', required: true, minlength: 5, maxlength: 1000, placeholder: 'دلیل بازگشت وجه را بنویسید…', hint: 'حداقل ۵ نویسه.' }
  ], { description: `بازگشت وجه برای ${orderLabel(payment?.order_id)} ثبت می‌شود. رفتار کمیسیون طبق تنظیم مالی فعلی اعمال خواهد شد.`, confirmText: 'ثبت بازگشت وجه', cancelText: 'انصراف' }), 'fin-dialog')
  const form = dialogForm()
  const submit = form?.querySelector('button[type="submit"]')
  const error = dialogError(form)
  if (form && submit) configureDialog(form, submit, error, async (values, showError) => {
    const amount = validAmount(normalizeDigits(values.get('amount')))
    const reason = (values.get('reason') || '').trim()
    if (amount === null) {
      form.querySelector('[name="amount"]')?.setAttribute('aria-invalid', 'true')
      return showError('مبلغ بازگشت وجه باید مثبت و حداکثر دو رقم اعشار باشد.')
    }
    if (amount > remaining) return showError(`مبلغ واردشده از باقی‌ماندهٔ ${money(remaining)} ریال بیشتر است.`)
    if (reason.length < 5) {
      form.querySelector('textarea')?.setAttribute('aria-invalid', 'true')
      return showError('دلیل بازگشت وجه را با حداقل ۵ نویسه وارد کنید.')
    }
    await rpc('ls_finance_record_refund', { p_payment: id, p_amount: amount, p_reason: reason, p_idempotency: idem() }, 'بازگشت وجه با موفقیت ثبت شد.')
  })
}

async function rejectPurchaseDialog(id) {
  const purchase = recordById('purchases', id)
  const pending = bindDialog(promptDialog('رد بررسی خرید', [
    { name: 'note', label: 'دلیل رد', type: 'textarea', required: true, minlength: 3, maxlength: 1000, placeholder: 'دلیل قابل‌فهم برای بررسی بعدی بنویسید…', hint: 'دلیل باید حداقل ۳ نویسه باشد.' }
  ], { description: `خرید ${money(purchase?.total_amount)} ریال با روش ${checkoutMethodFa(purchase?.checkout_method)} رد شود؟ این تصمیم فقط برای همین خرید اعمال می‌شود.`, confirmText: 'رد این خرید', cancelText: 'بازگشت' }), 'fin-dialog')
  const form = dialogForm()
  const submit = form?.querySelector('button[type="submit"]')
  const error = dialogError(form)
  if (form && submit) {
    form.onsubmit = null
    configureDialog(form, submit, error, async (values, showError) => {
      const note = (values.get('note') || '').trim()
      if (note.length < 3) {
        form.querySelector('textarea')?.setAttribute('aria-invalid', 'true')
        return showError('دلیل رد را با حداقل ۳ نویسه وارد کنید.')
      }
      submit.textContent = 'در حال ثبت…'
      try {
        const result = await rpc('ls_review_purchase_036', { p_purchase: id, p_approve: false, p_note: note }, 'بررسی این خرید رد شد.', 'ثبت رد این خرید ممکن نشد. لطفاً دوباره تلاش کنید.')
        if (result !== null) form.closest('.sy-dialog-backdrop')?.querySelector('.sy-dialog-close')?.click()
      } finally {
        if (form.isConnected) submit.textContent = 'رد این خرید'
      }
    })
  }
  return pending
}

const settingInfo = {
  refund_commission_mode: { title: 'کمیسیون در بازگشت وجه', hint: 'در بازگشت جزئی وجه، انتخاب کنید کمیسیون سامانه حفظ شود، کاملاً برگردد یا به همان نسبت کاهش یابد.', choices: { keep: 'حفظ کمیسیون سامانه', refund: 'بازگرداندن کامل کمیسیون', proportional: 'بازگرداندن متناسب با مبلغ' } },
  settlement_min_amount: { title: 'حداقل مبلغ درخواست تسویه (ریال)', hint: 'فروشنده نمی‌تواند مبلغ کمتر از این حد تسویه بخواهد.' },
  settlement_min_days: { title: 'حداقل فاصله بین تسویه‌ها (روز)', hint: 'تعداد روزهای لازم از پرداخت قبلی تا ثبت درخواست تازه.' },
  checkout_deposit_percent: { title: 'درصد پیش‌پرداخت پیش‌فرض', hint: 'درصد پیش‌پرداخت پیش‌فرض برای خریدهای جدید با روش پرداخت پیش‌پرداخت است. خریدهای موجود درصد ذخیره‌شدهٔ خود را نگه می‌دارند.' }
}
const settingName = key => esc(settingInfo[key]?.title || 'تنظیم مالی اختصاصی')
const settingValue = setting => {
  const info = settingInfo[setting.key]
  return esc(info?.choices?.[String(setting.value)] || 'تنظیم ثبت‌شده')
}
const balanceValue = value => {
  if (value == null) return null
  if (typeof value === 'object') {
    const preferred = value.balance ?? value.available_balance ?? value.settlable_balance ?? value.amount
    if (preferred != null) return Number.isFinite(Number(preferred)) ? Number(preferred) : null
    const numbers = Object.values(value).filter(v => v != null && Number.isFinite(Number(v)))
    return numbers.length === 1 ? Number(numbers[0]) : null
  }
  return Number.isFinite(Number(value)) ? Number(value) : null
}
const balanceCount = () => Object.values(f.data?.bal || {}).filter(value => balanceValue(value) !== null).length

function table(head, rows) {
  const body = Array.isArray(rows) ? rows.join('') : rows
  return `<div class="fin-table-wrap"><table class="fin-table"><thead><tr>${head.map(([label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`
}
const td = (value, label = '') => `<td data-label="${esc(label)}">${value}</td>`

function paymentSection() {
  const rows = f.data.pay
  const map = orderMap()
  const body = rows.map(p => {
    const label = orderLabel(p.order_id, map)
    const actionsHtml = actions(p.status === 'pending' ? btn('تأیید پرداخت', finAction('confirmPay', p.id), 'primary') : '', p.status === 'confirmed' ? btn('ثبت بازگشت وجه', finAction('refund', p.id), 'danger') : '')
    return `<tr>${td(`<div class="fin-primary"><strong>${label}</strong><small>${safeDate(p.paid_at || p.created_at)}</small></div>`, 'سفارش')}${td(`<span class="fin-money">${money(p.amount)}</span> ریال`, 'مبلغ')}${td(methodFa(p.method), 'روش پرداخت')}${td(statusBadge(p.status), 'وضعیت')}${td(actionsHtml, 'عملیات')}</tr>`
  }).join('')
  const cards = rows.map(p => {
    const actionsHtml = actions(p.status === 'pending' ? btn('تأیید پرداخت', finAction('confirmPay', p.id), 'primary') : '', p.status === 'confirmed' ? btn('ثبت بازگشت وجه', finAction('refund', p.id), 'danger') : '')
    return `<article class="fin-card"><div class="fin-card-head"><div><h4>${orderLabel(p.order_id, map)}</h4><small>${safeDate(p.paid_at || p.created_at)}</small></div>${statusBadge(p.status)}</div><dl class="fin-card-meta"><div><dt>مبلغ پرداخت</dt><dd class="fin-money">${money(p.amount)} ریال</dd></div><div><dt>روش پرداخت</dt><dd>${methodFa(p.method)}</dd></div><div><dt>شماره پیگیری</dt><dd>${esc(p.bank_reference || p.tracking_code || 'ثبت نشده')}</dd></div></dl>${actionsHtml}</article>`
  }).join('')
  const empty = emptyState('پرداختی ثبت نشده است', 'پس از ثبت پرداخت، اطلاعات آن اینجا نمایش داده می‌شود.', btn('ثبت پرداخت دستی', finAction('recordPay'), 'primary'))
  return section('payments', 'پرداخت‌های مشتریان', 'پرداخت‌های ثبت‌شده را بررسی کنید؛ پرداخت در انتظار نیاز به تأیید دارد.', rows.length, table([['سفارش'], ['مبلغ'], ['روش پرداخت'], ['وضعیت'], ['عملیات']], body), `<div class="fin-cards">${cards}</div>`, empty)
}

function settlementSection() {
  const rows = f.data.set
  const body = rows.map(s => {
    const actionsHtml = actions(s.status === 'requested' ? btn('تأیید درخواست', finAction('approveSet', s.id), 'primary') + btn('رد درخواست', finAction('rejectSet', s.id), 'danger') : '', s.status === 'approved' ? btn('ثبت پرداخت بانکی', finAction('paySet', s.id), 'primary') : '')
    const note = s.bank_reference ? `<div class="fin-sub">پیگیری بانکی: ${esc(s.bank_reference)}</div>` : s.decision_note ? `<div class="fin-sub">${s.status==='rejected'?'دلیل رد':'یادداشت تصمیم'}: ${esc(s.decision_note)}</div>` : ''
    return `<tr>${td(`<div class="fin-primary"><strong>${esc(vendorName(s.vendor_id))}</strong><small>${safeDate(s.created_at)}</small>${note}</div>`, 'فروشنده')}${td(`<span class="fin-money">${money(s.amount_requested)}</span> ریال`, 'مبلغ درخواستی')}${td(s.amount_approved == null ? 'ثبت نشده' : `<span class="fin-money">${money(s.amount_approved)}</span> ریال`, 'مبلغ تأییدی')}${td(statusBadge(s.status), 'وضعیت')}${td(actionsHtml, 'عملیات')}</tr>`
  }).join('')
  const cards = rows.map(s => {
    const actionsHtml = actions(s.status === 'requested' ? btn('تأیید درخواست', finAction('approveSet', s.id), 'primary') + btn('رد درخواست', finAction('rejectSet', s.id), 'danger') : '', s.status === 'approved' ? btn('ثبت پرداخت بانکی', finAction('paySet', s.id), 'primary') : '')
    return `<article class="fin-card"><div class="fin-card-head"><div><h4>${esc(vendorName(s.vendor_id))}</h4><small>${safeDate(s.created_at)}</small></div>${statusBadge(s.status)}</div><dl class="fin-card-meta"><div><dt>مبلغ درخواستی</dt><dd class="fin-money">${money(s.amount_requested)} ریال</dd></div><div><dt>مبلغ تأییدی</dt><dd>${s.amount_approved == null ? 'ثبت نشده' : `${money(s.amount_approved)} ریال`}</dd></div></dl>${s.bank_reference ? `<div class="fin-sub">شماره پیگیری بانکی: ${esc(s.bank_reference)}</div>` : s.decision_note ? `<div class="fin-sub">${s.status==='rejected'?'دلیل رد':'یادداشت تصمیم'}: ${esc(s.decision_note)}</div>` : ''}${actionsHtml}</article>`
  }).join('')
  const empty = emptyState('درخواست تسویه‌ای نیست', 'درخواست‌های فروشندگان پس از ثبت در این بخش دیده می‌شوند.')
  return section('settlements', 'تسویهٔ فروشندگان', 'مبلغ درخواست را تأیید یا رد کنید و پس از ثبت واریز، شماره پیگیری بانکی را ثبت کنید.', rows.length, table([['فروشنده'], ['مبلغ درخواستی'], ['مبلغ تأییدی'], ['وضعیت'], ['عملیات']], body), `<div class="fin-cards">${cards}</div>`, empty)
}

function balancesSection() {
  const rows = Object.entries(f.data.bal)
  const body = rows.map(([id, raw]) => {
    const value = balanceValue(raw)
    return `<tr>${td(`<div class="fin-primary"><strong>${esc(vendorName(id))}</strong><small>${value === null ? 'اطلاعات موجودی دریافت نشد' : 'محاسبه‌شده از رویدادهای مالی'}</small></div>`, 'فروشنده')}${td(value === null ? '<span class="fin-sub">نامشخص</span>' : `<span class="fin-money">${money(value)}</span> ریال`, 'موجودی قابل تسویه')}</tr>`
  }).join('')
  const cards = rows.map(([id, raw]) => {
    const value = balanceValue(raw)
    return `<article class="fin-card"><div class="fin-card-head"><h4>${esc(vendorName(id))}</h4></div><dl class="fin-card-meta"><div><dt>موجودی قابل تسویه</dt><dd class="fin-money">${value === null ? 'نامشخص' : `${money(value)} ریال`}</dd></div></dl><div class="fin-sub">${value === null ? 'دریافت موجودی ممکن نشد؛ لطفاً دوباره تلاش کنید.' : 'این مبلغ از رویدادهای ثبت‌شده محاسبه شده است.'}</div></article>`
  }).join('')
  const empty = emptyState('فروشنده‌ای برای محاسبهٔ موجودی نیست', 'فروشندگان ثبت‌شده پس از دریافت اطلاعات، با موجودی محاسبه‌شده اینجا نمایش داده می‌شوند.')
  return section('balances', 'موجودی فروشندگان', 'موجودی همهٔ فروشندگان در دسترس، حتی فروشندگانی که اخیراً تسویه نکرده‌اند.', rows.length, table([['فروشنده'], ['موجودی قابل تسویه']], body), `<div class="fin-cards">${cards}</div>`, empty)
}

function settingsSection() {
  const rows = f.data.st.filter(s => !['platform_pricing_enabled','platform_pricing_default_markup'].includes(s.key))
  const body = rows.map(s => `<tr>${td(`<div class="fin-primary"><strong>${settingName(s.key)}</strong><small>${esc(settingInfo[s.key]?.hint || 'مقدار این تنظیم بر سیاست‌های مالی سامانه اثر دارد.')}</small></div>`, 'تنظیم مالی')}${td(settingValue(s), 'مقدار فعلی')}${td(btn('ویرایش تنظیم', finAction('saveSetting', s.key, s.value)), 'عملیات')}</tr>`).join('')
  const cards = rows.map(s => `<article class="fin-card"><div class="fin-card-head"><h4>${settingName(s.key)}</h4></div><p class="fin-sub">${esc(settingInfo[s.key]?.hint || 'این یک تنظیم اختصاصی است و مقدار آن بر سیاست‌های مالی سامانه اثر دارد.')}</p><dl class="fin-card-meta"><div><dt>مقدار فعلی</dt><dd>${settingValue(s)}</dd></div></dl>${actions(btn('ویرایش تنظیم', finAction('saveSetting', s.key, s.value), 'primary'))}</article>`).join('')
  const empty = emptyState('تنظیم مالی ثبت نشده است', 'مقادیر پیش‌فرض پس از آماده‌سازی بخش مالی نمایش داده می‌شوند.')
  return section('settings', 'تنظیمات مالی', 'سیاست‌های پرداخت، تسویه و کمیسیون را با دقت مدیریت کنید. کنترل‌های قیمت‌گذاری سامانه هنوز فعال نیستند و نمایش داده نمی‌شوند.', rows.length, table([['تنظیم مالی'], ['مقدار فعلی'], ['عملیات']], body), `<div class="fin-cards">${cards}</div>`, empty)
}

const purchaseOrderList = purchase => {
  const parts = Array.isArray(purchase?.ls_purchase_parts_021) ? purchase.ls_purchase_parts_021 : []
  if (!parts.length) return '<span class="fin-sub">سفارشی ثبت نشده است</span>'
  return `<div class="fin-review-orders">${parts.map(part => {
    const order = Array.isArray(part?.ls_orders) ? part.ls_orders[0] : part?.ls_orders
    const number = order?.order_number
    return `<div class="fin-review-order"><strong>${number ? `سفارش ${esc(number)}` : 'سفارش ثبت نشده'}</strong>${statusBadge(order?.status)}</div>`
  }).join('')}</div>`
}
const reviewActions = purchase => actions(btn('تأیید خرید', finAction('approvePurchase', purchase.id), 'primary'), btn('رد خرید', finAction('rejectPurchase', purchase.id), 'danger'))

function reviewsSection() {
  const rows = Array.isArray(f.data.purchases) ? f.data.purchases : []
  const title = 'بررسی خریدهای مشتریان'
  const description = 'تصمیم تأیید یا رد فقط برای خرید انتخاب‌شده اعمال می‌شود و اعتبار عمومی مشتری را تغییر نمی‌دهد.'
  if (f.loading) return section('reviews', title, description, 0, '', '', `<div class="fin-loading">${loading('در حال دریافت خریدهای در انتظار بررسی…')}</div>`)
  if (f.data.purchasesError) return section('reviews', title, description, 0, '', '', `<div class="fin-review-error" role="alert">${emptyState('دریافت لیست بررسی ممکن نشد', friendlyError(f.data.purchasesError, 'دریافت خریدهای در انتظار بررسی ممکن نشد. دوباره تلاش کنید.'), btn('تلاش دوباره', finAction('reload'), 'primary'))}</div>`)
  const body = rows.map(p => `<tr>${td(`<div class="fin-primary"><strong>${esc(customerLabel(p))}</strong><small>${esc(purchaseLabel(p))}</small></div>`, 'خریدار')}${td(checkoutMethodFa(p.checkout_method), 'روش تسویه')}${td(`<span class="fin-money">${money(p.total_amount)}</span> ریال`, 'مبلغ کل')}${td(purchaseOrderList(p), 'سفارش‌های مرتبط')}${td(safeDate(p.created_at), 'تاریخ ثبت')}${td(reviewActions(p), 'عملیات')}</tr>`).join('')
  const cards = rows.map(p => `<article class="fin-card"><div class="fin-card-head"><div><h4>${esc(purchaseLabel(p))}</h4><small>${safeDate(p.created_at)}</small></div>${statusBadge(p.review_status)}</div><dl class="fin-card-meta"><div><dt>خریدار</dt><dd>${esc(customerLabel(p))}</dd></div><div><dt>روش تسویه</dt><dd>${checkoutMethodFa(p.checkout_method)}</dd></div><div><dt>مبلغ کل</dt><dd class="fin-money">${money(p.total_amount)} ریال</dd></div></dl><div><div class="fin-sub">سفارش‌های مرتبط</div>${purchaseOrderList(p)}</div>${reviewActions(p)}</article>`).join('')
  const empty = emptyState('خریدی برای بررسی نیست', 'خریدهای در انتظار بررسی با روش تأیید کارشناسی یا اعتبار تأییدشده اینجا نمایش داده می‌شوند.')
  return section('reviews', title, description, rows.length, table([['خریدار'], ['روش تسویه'], ['مبلغ کل'], ['سفارش‌های مرتبط'], ['تاریخ ثبت'], ['عملیات']], body), `<div class="fin-cards">${cards}</div>`, empty)
}

function section(tab, title, description, count, desktop, mobile, empty) {
  const hidden = f.tab !== tab
  return `<section class="fin-section" id="fin-panel-${tab}" role="tabpanel" aria-labelledby="fin-tab-${tab}" ${hidden ? 'hidden' : ''}><div class="fin-section-head"><div><h3>${title}</h3><p>${description}</p></div><span class="fin-status">${faNumber(count)} مورد</span></div>${count ? desktop + mobile : empty}</section>`
}

const FIN_COLORS = [chartPalette.primary, chartPalette.teal, chartPalette.accent, chartPalette.slate, chartPalette.amber, chartPalette.coral]
const finMonthKey = value => { const date = new Date(value); return Number.isNaN(date.getTime()) ? null : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` }
const finMonthLabel = key => {
  const [year, month] = String(key).split('-').map(Number)
  try { return new Date(year, month - 1, 1).toLocaleDateString('fa-IR-u-ca-persian', { month: 'long', year: 'numeric' }) } catch { return `${chartDigits(month)}/${chartDigits(year)}` }
}
const finMonthKeys = count => {
  const now = new Date()
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
}
const finSumByMonth = (rows, valueOf, dateOf, key) => rows.reduce((total, row) => finMonthKey(dateOf(row)) === key ? total + (Number(valueOf(row)) || 0) : total, 0)
const finCountBy = (rows, valueOf) => {
  const map = new Map()
  rows.forEach(row => { const key = valueOf(row); map.set(key, (map.get(key) || 0) + 1) })
  return [...map.entries()].sort((a, b) => b[1] - a[1])
}
const finSumBy = (rows, keyOf, valueOf) => {
  const map = new Map()
  rows.forEach(row => { const key = keyOf(row); map.set(key, (map.get(key) || 0) + (Number(valueOf(row)) || 0)) })
  return [...map.entries()].filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1])
}
const finRial = value => `${faNumber(value)} ریال`

function financeAnalytics() {
  const pay = Array.isArray(f.data?.pay) ? f.data.pay : []
  const set = Array.isArray(f.data?.set) ? f.data.set : []
  const keys = finMonthKeys(6)
  const paidRows = pay.filter(row => ['confirmed', 'paid'].includes(row.status))
  const settledRows = set.filter(row => Number(row.amount_approved) > 0)
  const paid = keys.map(key => ({ x: finMonthLabel(key), y: finSumByMonth(paidRows, row => row.amount, row => row.paid_at || row.created_at, key) }))
  const settled = keys.map(key => ({ x: finMonthLabel(key), y: finSumByMonth(settledRows, row => row.amount_approved, row => row.paid_at || row.updated_at || row.created_at, key) }))
  const totalPaid = paid.reduce((sum, point) => sum + point.y, 0)
  const totalSettled = settled.reduce((sum, point) => sum + point.y, 0)
  const half = Math.floor(keys.length / 2)
  const recent = paid.slice(half).reduce((sum, point) => sum + point.y, 0)
  const previous = paid.slice(0, half).reduce((sum, point) => sum + point.y, 0)
  const flowTone = !previous ? 'بدون مبنا' : recent > previous ? `روند صعودی ${chartDigits(Math.round(((recent - previous) / previous) * 100))}٪` : recent < previous ? `روند نزولی ${chartDigits(Math.round(((previous - recent) / previous) * 100))}٪` : 'روند ثابت'
  const approvedSets = set.filter(row => ['approved', 'paid'].includes(row.status)).length
  const settleRate = set.length ? Math.round((approvedSets / set.length) * 100) : 0
  const confirmedPayRate = pay.length ? Math.round((paidRows.length / pay.length) * 100) : 0
  const balanceEntries = Object.entries(f.data?.bal || {}).map(([id, raw]) => ({ label: vendorName(id), value: balanceValue(raw) }))
  const knownBalance = balanceEntries.filter(row => row.value !== null).length
  const balanceRate = balanceEntries.length ? Math.round((knownBalance / balanceEntries.length) * 100) : 0
  const topBalances = balanceEntries.filter(row => Number.isFinite(row.value) && row.value > 0).sort((a, b) => b.value - a.value).slice(0, 6)
    .map((row, index) => ({ label: row.label, value: row.value, color: FIN_COLORS[index % FIN_COLORS.length] }))
  const paySlices = finCountBy(pay, row => statusFa(row.status)).map(([label, value], index) => ({ label, value, color: FIN_COLORS[index % FIN_COLORS.length] }))
  const methodGroups = finCountBy(pay, row => methodFa(row.method))
  const tableRows = keys.map((key, index) => ({ month: paid[index].x, pay: paid[index].y, set: settled[index].y, net: paid[index].y - settled[index].y }))
  const flowCard = chartCard({
    title: 'جریان نقد شش ماه اخیر',
    hint: 'جمع پرداخت‌های قطعی مشتریان در برابر تسویه‌های تأییدشدهٔ فروشندگان، ماه به ماه.',
    badge: flowTone,
    tone: recent < previous && previous ? 'warn' : 'neutral',
    body: areaChart({ series: [{ label: 'پرداخت قطعی', color: chartPalette.primary, points: paid }, { label: 'تسویهٔ تأییدشده', color: chartPalette.accent, points: settled }], format: value => `${faNumber(value)}` }),
    legend: [{ label: 'پرداخت قطعی', color: chartPalette.primary, value: finRial(totalPaid) }, { label: 'تسویهٔ تأییدشده', color: chartPalette.accent, value: finRial(totalSettled) }],
    footer: `<span>اختلاف پرداخت و تسویه: <b>${finRial(totalPaid - totalSettled)}</b></span><span>میانگین ماهانهٔ پرداخت: <b>${finRial(Math.round(totalPaid / keys.length))}</b></span>`
  })
  const statusCard = chartCard({
    title: 'ترکیب وضعیت پرداخت‌ها',
    hint: 'سهم هر وضعیت از کل پرداخت‌های ثبت‌شده.',
    badge: `${chartDigits(pay.length)} پرداخت`,
    body: donutChart({ slices: paySlices, centerValue: chartDigits(pay.length), centerLabel: 'پرداخت' }),
    legend: paySlices.map(slice => ({ label: slice.label, color: slice.color, value: `${chartDigits(slice.value)} مورد` }))
  })
  const methodCard = chartCard({
    title: 'مبلغ پرداخت به تفکیک روش',
    hint: 'انتقال بانکی، نقدی، چک و سایر روش‌های ثبت‌شده.',
    body: barChart({ groups: methodGroups.map(([label]) => ({ label, values: [{ key: 'amount', y: pay.filter(row => methodFa(row.method) === label).reduce((sum, row) => sum + (Number(row.amount) || 0), 0) }] })), series: [{ key: 'amount', label: 'مبلغ (ریال)', color: chartPalette.teal }], format: value => `${faNumber(value)}` }),
    footer: methodGroups.length ? `<span>پرداخت‌های بدون روش مشخص: <b>${chartDigits(pay.filter(row => !methodLabels[row.method]).length)}</b></span>` : ''
  })
  const balanceCard = chartCard({
    title: 'بیشترین موجودی قابل تسویه',
    hint: 'شش فروشندهٔ برتر، محاسبه‌شده از رویدادهای مالی ثبت‌شده.',
    badge: `${chartDigits(balanceEntries.length)} فروشنده`,
    body: compareBars({ rows: topBalances, format: value => `${faNumber(value)}` })
  })
  const ratesCard = chartCard({
    title: 'نرخ‌های کلیدی مالی',
    hint: 'درصدها از همان ردیف‌های موجود در این صفحه محاسبه می‌شوند.',
    body: `<div class="ch-rings">${progressRing({ pct: confirmedPayRate, label: 'پرداخت قطعی‌شده', sub: `${chartDigits(paidRows.length)} از ${chartDigits(pay.length)}`, color: chartPalette.primary })}${progressRing({ pct: settleRate, label: 'تسویهٔ تأییدشده', sub: `${chartDigits(approvedSets)} از ${chartDigits(set.length)}`, color: chartPalette.teal })}${progressRing({ pct: balanceRate, label: 'موجودی محاسبه‌شده', sub: `${chartDigits(knownBalance)} از ${chartDigits(balanceEntries.length)}`, color: chartPalette.accent })}</div>`
  })
  const tableCard = chartCard({
    title: 'جدول ماهانهٔ پرداخت و تسویه',
    hint: 'مبلغ‌ها به ریال و بر پایهٔ تاریخ ثبت همان ردیف است.',
    body: numberTable({
      columns: [{ key: 'month', label: 'ماه' }, { key: 'pay', label: 'پرداخت', numeric: true, render: row => faNumber(row.pay) }, { key: 'set', label: 'تسویه', numeric: true, render: row => faNumber(row.set) }, { key: 'net', label: 'اختلاف', numeric: true, render: row => faNumber(row.net) }],
      rows: tableRows,
      totals: { label: 'جمع شش ماه', pay: faNumber(totalPaid), set: faNumber(totalSettled), net: faNumber(totalPaid - totalSettled) }
    })
  })
  return `<div class="fin-analytics"><div class="ch-grid-2">${flowCard}${statusCard}</div><div class="ch-grid-2">${balanceCard}${ratesCard}</div><div class="ch-grid-2">${methodCard}${tableCard}</div></div>`
}

export function financePage() {
  ensureStyles()
  if (!f.data) {
    if (!f.loading) loadFinance()
    return `<section class="content-section fin-page" dir="rtl" lang="fa" ${STYLE_ATTR}><div class="fin-hero"><div><h2>مدیریت مالی</h2><p>پرداخت‌ها، تسویه فروشندگان و موجودی‌ها را در یک نمای یکپارچه مدیریت کنید.</p></div></div>${loading('در حال دریافت اطلاعات مالی…')}</section>`
  }
  if (f.loading && !f.loaded) return `<section class="content-section fin-page" dir="rtl" lang="fa" ${STYLE_ATTR}><div class="fin-hero"><div><h2>مدیریت مالی</h2><p>اطلاعات مالی در حال تازه‌سازی است.</p></div></div>${loading('در حال تازه‌سازی اطلاعات مالی…')}</section>`
  const waitingPay = f.data.pay.filter(p => p.status === 'pending').length
  const waitingSet = f.data.set.filter(s => s.status === 'requested').length
  const waitingReviews = (Array.isArray(f.data.purchases) ? f.data.purchases : []).filter(p => p.review_status === 'pending').length
  const visibleSettings = f.data.st.filter(s => !['platform_pricing_enabled','platform_pricing_default_markup'].includes(s.key))
  const error = dataError()
  const errorBanner = error ? `<div class="sy-notice sy-notice-error" role="alert">${esc(friendlyLoadError())}</div>` : ''
  const counts = { payments: f.data.pay.length, settlements: f.data.set.length, balances: Object.keys(f.data.bal).length, settings: visibleSettings.length, reviews: waitingReviews }
  const tabs = [['payments', 'پرداخت‌ها'], ['settlements', 'تسویه‌ها'], ['balances', 'موجودی فروشندگان'], ['reviews', 'بررسی خریدها'], ['settings', 'تنظیمات']]
  return `<section class="content-section fin-page" dir="rtl" lang="fa" ${STYLE_ATTR}>
    <div class="fin-hero"><div><p class="fin-kicker">متالینو · مالی و تسویه</p><h2>مدیریت مالی</h2><p>پرداخت‌های مشتریان، درخواست‌های فروشندگان و سیاست‌های مالی را بر اساس اطلاعات ثبت‌شدهٔ سامانه پیگیری کنید.</p></div><div class="fin-actions">${btn('ثبت پرداخت دستی', finAction('recordPay'), 'primary', false, 'aria-label="ثبت پرداخت دستی"')}${btn('بازخوانی اطلاعات', finAction('reload'))}</div></div>
    ${errorBanner}
    <div class="fin-kpis" aria-label="خلاصهٔ وضعیت مالی">
      <article class="fin-kpi fin-kpi--warning"><span>پرداخت در انتظار تأیید</span><b>${faNumber(waitingPay)}</b></article>
      <article class="fin-kpi fin-kpi--warning"><span>تسویه در انتظار بررسی</span><b>${faNumber(waitingSet)}</b></article>
      <article class="fin-kpi fin-kpi--warning"><span>خرید در انتظار بررسی</span><b>${faNumber(waitingReviews)}</b></article>
      <article class="fin-kpi"><span>فروشنده با موجودی مشخص</span><b>${faNumber(balanceCount())}</b></article>
    </div>
    ${financeAnalytics()}
    <div class="fin-tabs" role="tablist" aria-label="بخش‌های مالی">${tabs.map(([id, label]) => `<button type="button" role="tab" id="fin-tab-${id}" data-fin-tab="${id}" aria-controls="fin-panel-${id}" aria-selected="${f.tab === id}" tabindex="${f.tab === id ? '0' : '-1'}" class="fin-tab">${label}<span class="fin-count" aria-label="${faNumber(counts[id])} مورد">${faNumber(counts[id])}</span></button>`).join('')}</div>
    <div id="fin-message" aria-live="polite"></div>
    ${paymentSection()}${settlementSection()}${balancesSection()}${reviewsSection()}${settingsSection()}
  </section>`
}
