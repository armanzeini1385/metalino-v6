// مالی فروشنده؛ مستقل از پنل مدیر و متکی به مجوزهای دیتابیس.
import {
  esc, faNumber, faDate, notice, loading, emptyState,
  promptDialog, confirmDialog, toast as emitToast
} from './uiKit.js'
import { chartCard, areaChart, barChart, compareBars, progressRing, numberTable, chartPalette } from './charts.js'
import './charts.css'

const STYLE_ID = 'vendor-finance-styles'
const PAGE_CSS = `
.vf-page{direction:rtl;text-align:right;color:rgb(var(--mt-fg))}
.vf-page *{box-sizing:border-box}
.vf-page button:focus-visible{outline:3px solid rgb(var(--mt-primary)/.35);outline-offset:3px}
.vf-page button:disabled{cursor:not-allowed;opacity:.55}
.vf-page #vendorFinanceMessage:empty{display:none}
.vf-page .sy-notice{margin:0 0 1rem}
.vf-page .sy-empty{padding:1.6rem 1rem;border:1px dashed rgb(var(--mt-line));border-radius:1.25rem;background:rgb(var(--mt-fg)/.02)}
.vf-page .sy-loading{min-height:11rem}
.vf-kpis{grid-template-columns:repeat(2,minmax(0,1fr))!important}
@media(min-width:900px){.vf-kpis{grid-template-columns:repeat(4,minmax(0,1fr))!important}}
.vf-kpi-value{font-size:1.4rem!important;line-height:1.3!important;white-space:nowrap}
.vf-section{display:grid;gap:.95rem;min-width:0;padding:1.25rem;background:linear-gradient(180deg,var(--mt-sheen),var(--mt-sheen-2)),rgb(var(--mt-surface));border:1px solid rgb(var(--mt-line)/.75);border-radius:1.5rem;box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}
.vf-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap}
.vf-section-head h3{margin:0;color:rgb(var(--mt-fg));font-size:1rem;font-weight:800}
.vf-section-head p{margin:.3rem 0 0;max-width:44rem;color:rgb(var(--mt-fg-2));font-size:.74rem;line-height:1.95}
.vf-balances{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:.9rem}
.vf-balance{display:flex;flex-direction:column;gap:.9rem;min-width:0;padding:1rem 1.05rem;border:1px solid rgb(var(--mt-line)/.85);border-radius:1.15rem;background:rgb(var(--mt-fg)/.025)}
.vf-balance h4{margin:0;font-size:.92rem;font-weight:800;color:rgb(var(--mt-fg));overflow-wrap:anywhere}
.vf-balance .mt-btn{width:100%}
.vf-primary{display:grid;gap:.2rem;min-width:0}.vf-primary strong{font-size:.82rem;color:rgb(var(--mt-fg));overflow-wrap:anywhere}.vf-primary small,.vf-sub{color:rgb(var(--mt-fg-2));font-size:.68rem;line-height:1.8;overflow-wrap:anywhere}
.vf-money{font-weight:800;color:rgb(var(--mt-primary));white-space:nowrap;font-variant-numeric:tabular-nums}
.vf-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.5rem;margin:0}.vf-stats div{min-width:0}.vf-stats dt{color:rgb(var(--mt-fg-2));font-size:.65rem}.vf-stats dd{margin:.25rem 0 0;font-size:.76rem;font-weight:800;color:rgb(var(--mt-fg));overflow-wrap:anywhere}
.vf-table-wrap{min-width:0;overflow-x:auto;border:1px solid rgb(var(--mt-line)/.8);border-radius:1.1rem;background:rgb(var(--mt-surface))}
.vf-table{width:100%;min-width:46rem;border-collapse:collapse;font-size:.78rem}.vf-table caption{text-align:right}
.vf-table th{padding:.8rem 1rem;background:rgb(var(--mt-fg)/.03);color:rgb(var(--mt-fg-2));font-size:.66rem;font-weight:700;text-align:right;white-space:nowrap;border-bottom:1px solid rgb(var(--mt-line)/.8)}
.vf-table td{padding:.85rem 1rem;border-top:1px solid rgb(var(--mt-line)/.55);vertical-align:middle;color:rgb(var(--mt-fg))}
.vf-table tbody tr:hover{background:rgb(var(--mt-primary)/.03)}
.vf-table td small{display:block;margin-top:.2rem}
.vf-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.vf-dialog .sy-dialog{max-width:35rem}.vf-dialog .sy-dialog-form label small{font-weight:500}
@media(max-width:640px){.vf-section{padding:.95rem;border-radius:1.25rem}.vf-kpis{grid-template-columns:1fr!important}.vf-table{min-width:0}.vf-table thead{display:none}.vf-table tbody,.vf-table tr,.vf-table td{display:block;width:100%}.vf-table tr{padding:.8rem}.vf-table td{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.4rem 0;border:0;text-align:end}.vf-table td::before{content:attr(data-label);color:rgb(var(--mt-fg-2));font-size:.68rem;font-weight:700;white-space:nowrap}.vf-stats{grid-template-columns:1fr}.vf-stats div{display:flex;justify-content:space-between;gap:1rem}.vf-stats dd{margin:0}}
@media(prefers-reduced-motion:reduce){.vf-page *,.vf-dialog *{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`

const state = {
  db: null, render: () => {}, toast: () => {}, vendorIds: [], vendors: [], scope: '', root: null,
  data: null, error: null, loading: false, pending: null, sequence: 0,
  busyKey: null, feedback: null
}
const boundDocuments = new WeakSet()
const mountedRoots = new WeakMap()
const statusLabels = {
  pending: 'در انتظار تأیید', confirmed: 'تأییدشده', failed: 'ناموفق', refunded: 'بازگشت وجه',
  requested: 'در انتظار بررسی', approved: 'تأییدشده', rejected: 'ردشده', paid: 'پرداخت‌شده'
}
const statusTones = { pending: 'warning', requested: 'warning', approved: 'warning', failed: 'danger', rejected: 'danger', refunded: 'danger' }
const methodLabels = { bank_transfer: 'انتقال بانکی', cash: 'نقدی', cheque: 'چک', other: 'سایر روش‌ها' }

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = PAGE_CSS
  ;(document.head || document.documentElement).appendChild(style)
}

function configure({ db, render, toast, vendorIds, vendors } = {}) {
  const nextDb = db || null
  const ids = [...new Set((Array.isArray(vendorIds) ? vendorIds : [])
    .filter(id => id != null && String(id).trim())
    .map(id => String(id).trim()))]
  const scope = JSON.stringify(ids)
  if (nextDb !== state.db || scope !== state.scope) {
    state.sequence++
    state.data = null
    state.error = null
    state.loading = false
    state.pending = null
    state.feedback = null
  }
  state.db = nextDb
  state.render = typeof render === 'function' ? render : () => {}
  state.toast = typeof toast === 'function' ? toast : emitToast
  state.vendorIds = ids
  state.vendors = Array.isArray(vendors) ? vendors : []
  state.scope = scope
}

const safeRender = () => { try { state.render() } catch { /* نمایش پیام داخل صفحه همچنان ممکن است. */ } }
const money = value => value == null || value === '' || !Number.isFinite(Number(value)) ? 'نامشخص' : faNumber(value)
const safeDate = value => {
  if (!value) return 'ثبت نشده'
  try { return Number.isNaN(new Date(value).getTime()) ? 'تاریخ نامشخص' : faDate(value) } catch { return 'تاریخ نامشخص' }
}
const normalizeDigits = value => String(value ?? '')
  .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/٫/g, '.').replace(/[٬,\s]/g, '').trim()
const parseAmount = value => {
  const text = normalizeDigits(value)
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null
  const amount = Number(text)
  return Number.isFinite(amount) && amount > 0 ? amount : null
}
const rawAmount = value => Number.isFinite(value) ? String(Number(value.toFixed(2))) : ''
const idem = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
const vendorName = id => {
  const vendor = state.vendors.find(row => String(row?.id) === String(id))
  return String(vendor?.name || vendor?.company_name || vendor?.display_name || 'فروشندهٔ ثبت‌شده')
}
const methodLabel = value => Object.hasOwn(methodLabels, value) ? methodLabels[value] : 'روش نامشخص'
const orderOf = payment => Array.isArray(payment.ls_orders) ? payment.ls_orders[0] : payment.ls_orders
const statusBadge = value => {
  const tone = Object.hasOwn(statusTones, value) ? statusTones[value] : 'primary'
  return `<span class="mt-badge mt-badge--${tone}">${esc(statusLabelOf(value))}</span>`
}
const statusLabelOf = value => Object.hasOwn(statusLabels, value) ? statusLabels[value] : 'وضعیت نامشخص'
const vfMonthKey = value => { const date = new Date(value); return Number.isNaN(date.getTime()) ? null : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` }
const vfMonthLabel = key => {
  const [year, month] = String(key).split('-').map(Number)
  try { return new Date(year, month - 1, 1).toLocaleDateString('fa-IR-u-ca-persian', { month: 'long', year: 'numeric' }) } catch { return `${faNumber(month)}/${faNumber(year)}` }
}
const vfMonthKeys = count => {
  const now = new Date()
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
}
const vfSumByMonth = (rows, valueOf, dateOf, key) => rows.reduce((total, row) => vfMonthKey(dateOf(row)) === key ? total + (Number(valueOf(row)) || 0) : total, 0)
const vfSumBy = (rows, keyOf, valueOf) => {
  const map = new Map()
  rows.forEach(row => { const key = keyOf(row); map.set(key, (map.get(key) || 0) + (Number(valueOf(row)) || 0)) })
  return [...map.entries()].filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1])
}
const vfRial = value => `${faNumber(value)} ریال`
const VF_COLORS = [chartPalette.primary, chartPalette.teal, chartPalette.accent, '#4b7fae', '#8a5fa8']

const cell = (value, label) => `<td data-label="${esc(label)}">${value}</td>`
const table = (caption, headers, rows) => `<div class="vf-table-wrap"><table class="vf-table"><caption class="vf-sr-only">${esc(caption)}</caption><thead><tr>${headers.map(label => `<th scope="col">${esc(label)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`

function friendlyError(error, fallback) {
  const raw = String(error?.message || error || '')
  if (/amount exceeds uncommitted vendor balance/i.test(raw)) return 'مبلغ درخواست از موجودی قابل درخواست بیشتر است.'
  if (/below the minimum settlement amount/i.test(raw)) return 'مبلغ درخواست کمتر از حداقل مبلغ تسویه است.'
  if (/minimum .*days between settlements/i.test(raw)) return 'فاصلهٔ زمانی لازم از تسویهٔ قبلی هنوز گذشته است.'
  if (/vendor is not active/i.test(raw)) return 'فروشگاه فعال و تأییدشده نیست.'
  if (/vendor member only|not allowed to read this vendor balance|authentication required|row-level security|permission denied|forbidden|access denied|not authorized|\b403\b/i.test(raw)) return 'دسترسی این حساب به اطلاعات مالی فروشنده مجاز نیست.'
  if (/invalid amount/i.test(raw)) return 'مبلغ درخواست معتبر نیست؛ حداکثر دو رقم اعشار مجاز است.'
  if (/idempotency payload mismatch/i.test(raw)) return 'این درخواست قبلاً با مبلغ متفاوت ثبت شده است.'
  return fallback
}

function notify(message, tone = 'success') {
  state.feedback = { message: String(message), tone }
  safeRender()
  try { state.toast(message, tone) } catch { /* پیام داخل صفحه جایگزین اعلان است. */ }
}

const commitmentAmount = row => Number(row.status === 'approved' ? row.amount_approved : row.amount_requested)
const validCommitment = row => {
  const raw = row.status === 'approved' ? row.amount_approved : row.amount_requested
  return raw != null && raw !== '' && Number.isFinite(Number(raw)) && Number(raw) > 0
}

function balanceFor(data, id) {
  return data?.balances.find(row => String(row.id) === String(id))
}

function committedFor(data, id) {
  if (!data || data.errors.commitments) return null
  const rows = data.commitments.filter(row => String(row.vendor_id) === String(id))
  if (rows.some(row => !validCommitment(row))) return null
  return rows.reduce((sum, row) => sum + commitmentAmount(row), 0)
}

function requestableFor(data, id) {
  const balance = balanceFor(data, id)
  const committed = committedFor(data, id)
  const value = Number(balance?.value)
  if (!balance || balance.error || balance.value == null || balance.value === '' || !Number.isFinite(value) || committed == null || !Number.isFinite(committed)) return null
  return Math.max(0, Math.round((value - committed) * 100) / 100)
}

const VF_ICONS = {
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5A3 3 0 0 1 6.5 5.5h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-10a3 3 0 0 1-3-3z"/><path d="M3.5 9.5h13"/><circle cx="16.5" cy="13.5" r="1.1"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M12 7.8V12l2.9 1.9"/></svg>',
  coin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M12 7.6v8.8M9.4 9.6h3.8a1.9 1.9 0 1 1 0 3.8h-2.4a1.9 1.9 0 1 0 0 3.8h3.8"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4.5h12v15l-2.4-1.6-2.4 1.6-2.4-1.6-2.4 1.6L6 19.5z"/><path d="M9 8.5h6M9 12h6"/></svg>',
  refresh: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4.8V11h-6.2"/></svg>'
}

function summaryPanel(data) {
  const balances = state.vendorIds.map(id => balanceFor(data, id))
  const balancesKnown = balances.every(balance => balance && !balance.error && balance.value != null && Number.isFinite(Number(balance.value)))
  const totalBalance = balancesKnown ? balances.reduce((sum, balance) => sum + Number(balance.value), 0) : null
  const committedRows = state.vendorIds.reduce((rows, id) => rows.concat(data.commitments.filter(row => String(row.vendor_id) === String(id))), [])
  const committedKnown = !data.errors.commitments && state.vendorIds.map(id => committedFor(data, id)).every(value => value != null)
  const totalCommitted = committedKnown ? committedRows.reduce((sum, row) => sum + commitmentAmount(row), 0) : null
  const availableValues = state.vendorIds.map(id => requestableFor(data, id))
  const totalAvailable = availableValues.every(value => value != null) ? availableValues.reduce((sum, value) => sum + value, 0) : null
  const paidRows = data.payments.filter(row => ['confirmed', 'paid'].includes(row.status))
  const totalPaid = paidRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
  const card = (tone, icon, label, value, hint) => `<article class="mt-surface mt-stat"><div class="mt-stat-top"><span class="mt-stat-label">${esc(label)}</span><span class="mt-stat-icon mt-stat-icon--${tone}">${VF_ICONS[icon]}</span></div><span class="mt-stat-value mt-num vf-kpi-value">${value}</span><span class="mt-stat-hint">${hint}</span></article>`
  return `<section class="mt-statgrid vf-kpis" aria-label="خلاصهٔ مالی فروشگاه">
    ${card('deep', 'wallet', 'موجودی کل حساب', totalBalance == null ? 'نامشخص' : `${money(totalBalance)} ریال`, `جمع <b>${faNumber(state.vendorIds.length)}</b> فروشگاه متصل`)}
    ${card('warning', 'clock', 'تسویه در جریان', totalCommitted == null ? 'نامشخص' : `${money(totalCommitted)} ریال`, committedKnown ? `<b>${faNumber(committedRows.length)}</b> درخواست باز` : 'وضعیت درخواست‌های باز نامشخص است')}
    ${card('deep', 'coin', 'قابل درخواست', totalAvailable == null ? 'نامشخص' : `${money(totalAvailable)} ریال`, 'پس از کسر تسویه‌های در جریان')}
    ${card('warning', 'receipt', 'پرداخت قطعی', `${money(totalPaid)} ریال`, `از <b>${faNumber(data.payments.length)}</b> پرداخت ثبت‌شده`)}
  </section>`
}

function balancesPanel(data) {
  return `<section class="vf-section" aria-labelledby="vfBalancesTitle">
    <div class="vf-section-head"><div><h3 id="vfBalancesTitle">موجودی فروشگاه‌ها</h3><p>موجودی از رویدادهای مالی ثبت‌شده محاسبه می‌شود. مبلغ قابل درخواست، پس از کسر تسویه‌های در جریان نمایش داده می‌شود.</p></div></div>
    <div class="vf-balances">${state.vendorIds.map(id => {
      const balance = balanceFor(data, id)
      const committed = committedFor(data, id)
      const available = requestableFor(data, id)
      const busy = state.busyKey === `settlement:${id}`
      const reason = data.errors.commitments ? 'وضعیت تسویه‌های در جریان نامشخص است.'
        : balance?.error ? 'دریافت موجودی ممکن نشد.'
          : available == null ? 'موجودی قابل محاسبه نیست.' : available <= 0 ? 'موجودی قابل درخواستی ندارید.' : ''
      const label = busy ? 'در حال ثبت…' : reason || 'درخواست تسویه'
      return `<article class="vf-balance"><h4>${esc(vendorName(id))}</h4>
        <dl class="vf-stats"><div><dt>موجودی حساب</dt><dd class="vf-money">${balance?.value != null ? `${money(balance.value)} ریال` : 'نامشخص'}</dd></div><div><dt>تسویه در جریان</dt><dd>${committed == null ? 'نامشخص' : `${money(committed)} ریال`}</dd></div><div><dt>قابل درخواست</dt><dd class="vf-money">${available == null ? 'نامشخص' : `${money(available)} ریال`}</dd></div></dl>
        ${balance?.error ? `<p class="vf-sub">${esc(friendlyError(balance.error, 'دریافت موجودی این فروشگاه ممکن نشد.'))}</p>` : ''}
        <button type="button" class="mt-btn mt-btn--primary" data-vendor-finance-action="request-settlement" data-id="${esc(id)}" aria-label="درخواست تسویه برای ${esc(vendorName(id))}" title="${esc(reason)}" ${available == null || available <= 0 || state.loading || state.busyKey ? 'disabled' : ''} ${busy ? 'aria-busy="true"' : ''}>${esc(label)}</button>
      </article>`
    }).join('')}</div>
  </section>`
}

function analyticsPanel(data) {
  const pay = Array.isArray(data.payments) && !data.errors.payments ? data.payments : []
  const set = Array.isArray(data.settlements) && !data.errors.settlements ? data.settlements : []
  if (!pay.length && !set.length) return ''
  const keys = vfMonthKeys(6)
  const paidRows = pay.filter(row => ['confirmed', 'paid'].includes(row.status))
  const settledRows = set.filter(row => row.status === 'paid' && Number(row.amount_approved) > 0)
  const paid = keys.map(key => ({ x: vfMonthLabel(key), y: vfSumByMonth(paidRows, row => row.amount, row => row.paid_at || row.created_at, key) }))
  const settled = keys.map(key => ({ x: vfMonthLabel(key), y: vfSumByMonth(settledRows, row => row.amount_approved, row => row.paid_at || row.created_at, key) }))
  const totalPaid = paid.reduce((sum, point) => sum + point.y, 0)
  const totalSettled = settled.reduce((sum, point) => sum + point.y, 0)
  const half = Math.floor(keys.length / 2)
  const recent = paid.slice(half).reduce((sum, point) => sum + point.y, 0)
  const previous = paid.slice(0, half).reduce((sum, point) => sum + point.y, 0)
  const flowTone = !previous ? 'بدون مبنا' : recent > previous ? `روند صعودی ${faNumber(Math.round(((recent - previous) / previous) * 100))}٪` : recent < previous ? `روند نزولی ${faNumber(Math.round(((previous - recent) / previous) * 100))}٪` : 'روند ثابت'
  const flowCard = chartCard({
    title: 'جریان پول شش ماه اخیر',
    hint: 'جمع پرداخت‌های قطعی سفارش‌های شما در برابر تسویه‌های پرداخت‌شده، ماه به ماه.',
    badge: flowTone,
    tone: recent < previous && previous ? 'warn' : 'neutral',
    body: areaChart({ series: [{ label: 'پرداخت قطعی', color: chartPalette.primary, points: paid }, { label: 'تسویهٔ پرداخت‌شده', color: chartPalette.accent, points: settled }], format: value => faNumber(value) }),
    legend: [{ label: 'پرداخت قطعی', color: chartPalette.primary, value: vfRial(totalPaid) }, { label: 'تسویهٔ پرداخت‌شده', color: chartPalette.accent, value: vfRial(totalSettled) }],
    footer: `<span>اختلاف پرداخت و تسویه: <b>${vfRial(totalPaid - totalSettled)}</b></span><span>میانگین ماهانهٔ پرداخت: <b>${vfRial(Math.round(totalPaid / keys.length))}</b></span>`
  })
  const methodRows = vfSumBy(pay, row => methodLabel(row.method), row => row.amount)
  const methodCard = chartCard({
    title: 'مبلغ پرداخت به تفکیک روش',
    hint: 'روش‌های ثبت‌شده روی همان ردیف‌های جدول پرداخت.',
    badge: `${faNumber(pay.length)} پرداخت`,
    body: barChart({ groups: methodRows.map(([label, value]) => ({ label, values: [{ key: 'amount', y: value }] })), series: [{ key: 'amount', label: 'مبلغ (ریال)', color: chartPalette.teal }], format: value => faNumber(value) })
  })
  const statusRows = vfSumBy(set, row => statusLabelOf(row.status), row => row.amount_requested)
  const approvedByStatus = vfSumBy(set.filter(row => ['approved', 'paid'].includes(row.status)), row => statusLabelOf(row.status), row => row.amount_approved)
  const settleCard = chartCard({
    title: 'جدول درخواست‌های تسویه',
    hint: 'مبلغ درخواستی و تأییدشده به تفکیک وضعیت؛ ستون آخر اختلاف همان ردیف است.',
    body: numberTable({
      columns: [
        { key: 'status', label: 'وضعیت' },
        { key: 'count', label: 'درخواست', numeric: true, render: row => faNumber(row.count) },
        { key: 'requested', label: 'مبلغ درخواستی', numeric: true, render: row => faNumber(row.requested) },
        { key: 'approved', label: 'مبلغ تأییدشده', numeric: true, render: row => row.approved ? faNumber(row.approved) : '—' },
        { key: 'diff', label: 'اختلاف', numeric: true, render: row => faNumber(row.requested - row.approved) }
      ],
      rows: statusRows.map(([label, requested]) => {
        const group = set.filter(row => statusLabelOf(row.status) === label)
        return { status: label, count: group.length, requested, approved: approvedByStatus.find(([name]) => name === label)?.[1] || 0 }
      }),
      totals: {
        label: 'جمع',
        count: faNumber(set.length),
        requested: faNumber(set.reduce((sum, row) => sum + (Number(row.amount_requested) || 0), 0)),
        approved: faNumber(set.reduce((sum, row) => sum + (Number(row.amount_approved) || 0), 0)),
        diff: faNumber(set.reduce((sum, row) => sum + (Number(row.amount_requested) || 0) - (Number(row.amount_approved) || 0), 0))
      }
    })
  })
  const availableRows = state.vendorIds.map((id, index) => ({ label: vendorName(id), value: requestableFor(data, id) || 0, color: VF_COLORS[index % VF_COLORS.length] })).filter(row => row.value > 0)
  const availCard = chartCard({
    title: 'موجودی قابل درخواست هر فروشگاه',
    hint: 'پس از کسر تسویه‌های در جریان؛ فروشگاه‌هایی که محاسبه نمی‌شوند اینجا نیستند.',
    badge: `${faNumber(availableRows.length)} فروشگاه`,
    body: compareBars({ rows: availableRows, format: value => faNumber(value) })
  })
  const paidRate = pay.length ? Math.round((paidRows.length / pay.length) * 100) : 0
  const settledRate = set.length ? Math.round((settledRows.length / set.length) * 100) : 0
  const knownBalance = state.vendorIds.filter(id => requestableFor(data, id) != null).length
  const balanceRate = state.vendorIds.length ? Math.round((knownBalance / state.vendorIds.length) * 100) : 0
  const ratesCard = chartCard({
    title: 'نرخ‌های کلیدی مالی فروشگاه',
    hint: 'درصدها از همان ردیف‌های نمایش‌داده‌شده در این صفحه محاسبه می‌شوند.',
    body: `<div class="ch-rings">${progressRing({ pct: paidRate, label: 'پرداخت قطعی‌شده', sub: `${faNumber(paidRows.length)} از ${faNumber(pay.length)}`, color: chartPalette.primary })}${progressRing({ pct: settledRate, label: 'تسویهٔ پرداخت‌شده', sub: `${faNumber(settledRows.length)} از ${faNumber(set.length)}`, color: chartPalette.teal })}${progressRing({ pct: balanceRate, label: 'موجودی محاسبه‌شده', sub: `${faNumber(knownBalance)} از ${faNumber(state.vendorIds.length)}`, color: chartPalette.accent })}</div>`
  })
  const monthCard = chartCard({
    title: 'جدول ماهانهٔ پرداخت و تسویه',
    hint: 'مبلغ‌ها به ریال و بر پایهٔ تاریخ ثبت همان ردیف است.',
    body: numberTable({
      columns: [
        { key: 'month', label: 'ماه' },
        { key: 'pay', label: 'پرداخت', numeric: true, render: row => faNumber(row.pay) },
        { key: 'set', label: 'تسویه', numeric: true, render: row => faNumber(row.set) },
        { key: 'net', label: 'اختلاف', numeric: true, render: row => faNumber(row.net) }
      ],
      rows: keys.map((key, index) => ({ month: paid[index].x, pay: paid[index].y, set: settled[index].y, net: paid[index].y - settled[index].y })),
      totals: { label: 'جمع شش ماه', pay: faNumber(totalPaid), set: faNumber(totalSettled), net: faNumber(totalPaid - totalSettled) }
    })
  })
  return `<section class="vf-section" aria-labelledby="vfAnalyticsTitle">
    <div class="vf-section-head"><div><h3 id="vfAnalyticsTitle">نمای عددی مالی فروشگاه</h3><p>همهٔ نمودارها و جدول‌ها از ردیف‌های همین صفحه ساخته می‌شوند و دادهٔ نمونه ندارند.</p></div></div>
    <div class="ch-grid-2">${flowCard}${monthCard}</div>
    <div class="ch-grid-2">${methodCard}${settleCard}</div>
    <div class="ch-grid-2">${availCard}${ratesCard}</div>
  </section>`
}

function paymentsPanel(data) {
  const error = data.errors.payments
  const rows = data.payments.map(payment => {
    const order = orderOf(payment)
    const label = order?.order_number ? `سفارش ${order.order_number}` : 'سفارش ثبت نشده'
    const reference = payment.bank_reference || payment.tracking_code
    return `<tr>${cell(`<div class="vf-primary"><strong>${esc(label)}</strong>${order?.delivery_city ? `<small>${esc(order.delivery_city)}</small>` : ''}${reference ? `<small>پیگیری: ${esc(reference)}</small>` : ''}</div>`, 'سفارش')}${cell(`<span class="vf-money">${money(payment.amount)}</span> ریال`, 'مبلغ')}${cell(esc(methodLabel(payment.method)), 'روش پرداخت')}${cell(statusBadge(payment.status), 'وضعیت')}${cell(esc(safeDate(payment.paid_at || payment.created_at)), 'تاریخ')}</tr>`
  }).join('')
  return `<section class="vf-section" aria-labelledby="vfPaymentsTitle">
    <div class="vf-section-head"><div><h3 id="vfPaymentsTitle">پرداخت‌های سفارش‌ها</h3><p>آخرین ۱۰۰ پرداخت ثبت‌شده برای سفارش‌های فروشگاه‌های شما. پرداخت در انتظار تأیید، موجودی را تغییر نمی‌دهد.</p></div></div>
    ${error ? notice(friendlyError(error, 'دریافت پرداخت‌ها ممکن نشد.'), 'error') : rows ? table('پرداخت‌های ثبت‌شده سفارش‌های فروشگاه', ['سفارش', 'مبلغ', 'روش پرداخت', 'وضعیت', 'تاریخ'], rows) : emptyState('پرداختی ثبت نشده است', 'پس از ثبت پرداخت برای سفارش‌های فروشگاه، اطلاعات آن اینجا نمایش داده می‌شود.')}
  </section>`
}

function settlementsPanel(data) {
  const error = data.errors.settlements
  const rows = data.settlements.map(settlement => {
    const note = settlement.status === 'paid' && settlement.bank_reference
      ? `شماره پیگیری بانکی: ${settlement.bank_reference}`
      : settlement.decision_note ? `${settlement.status === 'rejected' ? 'دلیل رد' : 'یادداشت'}: ${settlement.decision_note}` : ''
    return `<tr>${cell(`<div class="vf-primary"><strong>${esc(vendorName(settlement.vendor_id))}</strong>${note ? `<small>${esc(note)}</small>` : ''}</div>`, 'فروشگاه')}${cell(`<span class="vf-money">${money(settlement.amount_requested)}</span> ریال`, 'مبلغ درخواستی')}${cell(settlement.amount_approved == null ? 'ثبت نشده' : `<span class="vf-money">${money(settlement.amount_approved)}</span> ریال`, 'مبلغ تأییدشده')}${cell(statusBadge(settlement.status), 'وضعیت')}${cell(`<span>${esc(safeDate(settlement.created_at))}</span>${settlement.paid_at ? `<small class="vf-sub">پرداخت ثبت‌شده: ${esc(safeDate(settlement.paid_at))}</small>` : ''}`, 'تاریخ')}</tr>`
  }).join('')
  return `<section class="vf-section" aria-labelledby="vfSettlementsTitle">
    <div class="vf-section-head"><div><h3 id="vfSettlementsTitle">تاریخچهٔ تسویه‌ها</h3><p>آخرین ۱۰۰ درخواست ثبت‌شده و وضعیت آن‌ها. ثبت درخواست به معنی پرداخت نیست.</p></div></div>
    ${error ? notice(friendlyError(error, 'دریافت تاریخچهٔ تسویه‌ها ممکن نشد.'), 'error') : rows ? table('تاریخچهٔ تسویهٔ فروشگاه', ['فروشگاه', 'مبلغ درخواستی', 'مبلغ تأییدشده', 'وضعیت', 'تاریخ'], rows) : emptyState('تسویه‌ای ثبت نشده است', 'درخواست‌های تسویه و تصمیم‌های ثبت‌شده دربارهٔ آن‌ها اینجا دیده می‌شوند.')}
  </section>`
}

function pageShell(content) {
  const feedback = state.feedback ? notice(state.feedback.message, state.feedback.tone) : ''
  return `<section class="mt-page vf-page" dir="rtl" lang="fa" data-vendor-finance-page aria-labelledby="vendorFinanceTitle" aria-busy="${state.loading || state.busyKey ? 'true' : 'false'}">
    <header class="mt-pagehead"><div><p class="mt-eyebrow">متالینو · پنل فروشنده</p><h1 id="vendorFinanceTitle">مالی فروشگاه</h1><p>موجودی، پرداخت‌های سفارش‌ها و تسویه‌های فروشگاه‌های متصل به حساب شما؛ همه از رویدادهای واقعی ثبت‌شده.</p></div><div class="mt-pagehead-actions"><button type="button" class="mt-btn mt-btn--outline" data-vendor-finance-action="refresh" data-id="" ${state.loading ? 'disabled' : ''}>${VF_ICONS.refresh}${state.loading ? 'در حال دریافت…' : 'به‌روزرسانی'}</button></div></header>
    <div id="vendorFinanceMessage" aria-live="polite">${feedback}</div>${content}
  </section>`
}

function scheduleAfterInsertion() {
  if (typeof document === 'undefined') return
  const run = () => {
    ensureDelegatedListener()
    if (state.db && state.vendorIds.length && !state.data && !state.loading && !state.error) void loadVendorFinance()
  }
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run)
  else setTimeout(run, 0)
}

function ensureDelegatedListener() {
  if (typeof document === 'undefined' || boundDocuments.has(document)) return
  boundDocuments.add(document)
  document.addEventListener('click', event => {
    const button = event.target?.closest?.('[data-vendor-finance-action]')
    if (!button || button.disabled || !button.closest('[data-vendor-finance-page]')) return
    const handlers = {
      refresh: () => { state.feedback = null; return loadVendorFinance() },
      'request-settlement': id => requestSettlement(id)
    }
    const handler = handlers[button.dataset.vendorFinanceAction]
    if (!handler) return
    event.preventDefault()
    Promise.resolve().then(() => handler(button.dataset.id || '')).catch(error => notify(friendlyError(error, 'انجام این عملیات ممکن نشد.'), 'error'))
  })
}

function tagDialog(promise) {
  if (typeof document !== 'undefined') {
    const dialogs = document.querySelectorAll('.sy-dialog-backdrop')
    dialogs.item(dialogs.length - 1)?.classList.add('vf-dialog')
  }
  return promise
}

async function requestSettlement(vendorId) {
  if (state.busyKey || state.loading || !state.db || !state.vendorIds.includes(vendorId)) return
  const available = requestableFor(state.data, vendorId)
  if (available == null) return notify('موجودی قابل درخواست خوانده نشد؛ اطلاعات را به‌روزرسانی کنید.', 'warning')
  if (available <= 0) return notify('موجودی قابل درخواستی ندارید.', 'warning')
  const key = `settlement:${vendorId}`
  const context = { db: state.db, scope: state.scope }
  state.busyKey = key
  safeRender()
  try {
    const values = await tagDialog(promptDialog('درخواست تسویه', [
      { name: 'amount', label: 'مبلغ درخواست (ریال)', type: 'text', required: true, value: rawAmount(available), max: rawAmount(available), hint: `حداکثر ${money(available)} ریال؛ حداکثر دو رقم اعشار.` }
    ], { description: `فروشگاه: ${vendorName(vendorId)}. این درخواست فقط برای بررسی ثبت می‌شود و مبلغی را پرداخت نمی‌کند.`, confirmText: 'ادامه', cancelText: 'انصراف', danger: false }))
    if (!values) return
    const amount = parseAmount(values.amount)
    if (amount == null) return notify('مبلغ درخواست باید مثبت و حداکثر دو رقم اعشار باشد.', 'error')
    if (amount > available) return notify(`مبلغ واردشده از موجودی قابل درخواست (${money(available)} ریال) بیشتر است.`, 'error')
    const approved = await tagDialog(confirmDialog('تأیید درخواست تسویه', `درخواست ${money(amount)} ریال برای ${vendorName(vendorId)} ثبت شود؟ این کار مبلغی را پرداخت نمی‌کند.`, { confirmText: 'ثبت درخواست', cancelText: 'بازگشت', danger: false }))
    if (!approved) return
    if (context.db !== state.db || context.scope !== state.scope || !state.vendorIds.includes(vendorId)) return notify('اطلاعات فروشگاه تغییر کرده است؛ درخواست را دوباره بررسی کنید.', 'warning')
    const latestAvailable = requestableFor(state.data, vendorId)
    if (latestAvailable == null || amount > latestAvailable) return notify('موجودی نمایش‌داده‌شده تغییر کرده است؛ اطلاعات را تازه کنید.', 'error')
    const result = await context.db.rpc('ls_finance_request_settlement', { p_vendor: vendorId, p_amount: amount, p_idempotency: idem() })
    if (context.db !== state.db || context.scope !== state.scope) return
    const { data, error } = result
    if (error) throw error
    if (!data) throw new Error('Settlement request ID missing')
    notify('درخواست تسویه ثبت شد و در انتظار بررسی است.')
    await loadVendorFinance()
  } catch (error) {
    notify(friendlyError(error, 'درخواست تسویه ثبت نشد. لطفاً دوباره تلاش کنید.'), 'error')
  } finally {
    if (state.busyKey === key) state.busyKey = null
    safeRender()
  }
}

async function loadOpenCommitments(db, ids) {
  const rows = []
  const seen = new Set()
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db.from('ls_settlements')
      .select('id,vendor_id,amount_requested,amount_approved,status')
      .in('vendor_id', ids).in('status', ['requested', 'approved'])
      .order('created_at', { ascending: true }).order('id', { ascending: true })
      .range(offset, offset + pageSize - 1)
    if (error) return { data: rows, error }
    if (data != null && !Array.isArray(data)) return { data: rows, error: new Error('Invalid open settlement data') }
    const batch = data || []
    if (batch.some(row => seen.has(String(row.id)))) return { data: rows, error: new Error('Invalid open settlement page') }
    batch.forEach(row => seen.add(String(row.id)))
    rows.push(...batch)
    if (batch.length < pageSize) return { data: rows, error: null }
  }
}

export async function loadVendorFinance() {
  if (!state.db) {
    state.error = new Error('دریافت اطلاعات مالی ممکن نشد؛ لطفاً دوباره تلاش کنید.')
    state.loading = false
    safeRender()
    return
  }
  if (!state.vendorIds.length) {
    state.data = { balances: [], payments: [], settlements: [], commitments: [], errors: {} }
    state.error = null
    state.loading = false
    safeRender()
    return
  }
  if (state.loading) return state.pending
  const sequence = ++state.sequence
  const ids = [...state.vendorIds]
  const allowed = new Set(ids)
  state.loading = true
  state.error = null
  safeRender()
  const task = (async () => {
    try {
      const [payments, settlements, commitments, balances] = await Promise.all([
        state.db.from('ls_payments')
          .select('id,order_id,amount,currency,method,status,paid_at,created_at,bank_reference,tracking_code,ls_orders!inner(id,order_number,vendor_id,status,total_amount,currency,delivery_city)')
          .in('ls_orders.vendor_id', ids).order('created_at', { ascending: false }).limit(100),
        state.db.from('ls_settlements')
          .select('id,vendor_id,amount_requested,amount_approved,status,decision_note,bank_reference,paid_at,decided_at,created_at')
          .in('vendor_id', ids).order('created_at', { ascending: false }).limit(100),
        loadOpenCommitments(state.db, ids),
        Promise.all(ids.map(async id => {
          try {
            const { data, error } = await state.db.rpc('ls_finance_vendor_balance', { p_vendor: id })
            return { id, value: data, error }
          } catch (error) { return { id, value: null, error } }
        }))
      ])
      if (sequence !== state.sequence) return
      const openRows = (commitments.data || []).filter(row => allowed.has(String(row.vendor_id)) && ['requested', 'approved'].includes(row.status))
      const invalidCommitment = openRows.some(row => !validCommitment(row))
      state.data = {
        payments: (payments.data || []).filter(row => allowed.has(String(orderOf(row)?.vendor_id))),
        settlements: (settlements.data || []).filter(row => allowed.has(String(row.vendor_id))),
        commitments: openRows,
        balances,
        errors: {
          payments: payments.error || null,
          settlements: settlements.error || null,
          commitments: commitments.error || (invalidCommitment ? new Error('Invalid open settlement amount') : null)
        }
      }
    } catch (error) {
      if (sequence === state.sequence) state.error = error
    } finally {
      if (sequence === state.sequence) {
        state.loading = false
        state.pending = null
        safeRender()
      }
    }
  })()
  state.pending = task
  return task
}

export function vendorFinancePage(options = {}) {
  configure(options)
  ensureStyles()
  scheduleAfterInsertion()
  if (!state.vendorIds.length) return pageShell(emptyState('فروشگاهی به حساب شما متصل نیست', 'تا زمانی که مدیر سامانه، فروشگاه فعال و تأییدشده را به حساب شما متصل نکند، اطلاعات مالی نمایش داده نمی‌شود.'))
  if (!state.db) return pageShell(`${notice('دریافت اطلاعات مالی ممکن نشد؛ لطفاً دوباره تلاش کنید.', 'error')}${emptyState('دریافت اطلاعات مالی ممکن نشد', 'لطفاً بعداً دوباره تلاش کنید.')}`)
  if (state.loading) return pageShell(loading('در حال دریافت موجودی، پرداخت‌ها و تسویه‌ها…'))
  if (state.error) return pageShell(`${notice(friendlyError(state.error, 'دریافت اطلاعات مالی ممکن نشد.'), 'error')}${emptyState('دریافت اطلاعات مالی ممکن نشد', 'لطفاً بعداً دوباره تلاش کنید.', '<button type="button" class="mt-btn mt-btn--primary" data-vendor-finance-action="refresh" data-id="">تلاش دوباره</button>')}`)
  if (!state.data) return pageShell(loading('در حال دریافت موجودی، پرداخت‌ها و تسویه‌ها…'))
  const commitmentWarning = state.data.errors.commitments ? notice('وضعیت تسویه‌های در جریان خوانده نشد؛ برای جلوگیری از درخواست بیش از موجودی، ثبت درخواست موقتاً غیرفعال است.', 'warning') : ''
  return pageShell(`${commitmentWarning}${summaryPanel(state.data)}${balancesPanel(state.data)}${analyticsPanel(state.data)}${paymentsPanel(state.data)}${settlementsPanel(state.data)}${notice('درخواست تسویه فقط برای بررسی ثبت می‌شود و مبلغی را پرداخت نمی‌کند.', 'info')}`)
}

export async function mountVendorFinance(root, options = {}) {
  if (!root) return
  configure(options)
  ensureStyles()
  state.root = root
  const previous = mountedRoots.get(root)
  const shouldLoad = !previous || previous.scope !== state.scope || previous.db !== state.db || !state.data
  mountedRoots.set(root, { scope: state.scope, db: state.db })
  const renderRoot = () => {
    root.innerHTML = vendorFinancePage({ db: state.db, render: renderRoot, toast: state.toast, vendorIds: state.vendorIds, vendors: state.vendors })
    root.setAttribute('aria-busy', String(state.loading || Boolean(state.busyKey)))
  }
  state.render = renderRoot
  renderRoot()
  scheduleAfterInsertion()
  if (shouldLoad) await loadVendorFinance()
}
