import { esc, faNumber, faDate, loading, confirmDialog, toast as kitToast, errorText } from './uiKit.js'
import { jpDate } from './jalali.js'
import { formatRemaining, preinvoiceExpired, preinvoiceRemaining, validatePartyIdentity } from './preinvoiceIdentity.js'
import { openProformaAssistantModal } from './virtualStaffUi.js'
import { ensureMlCatalog } from './catalogSource.js'

const STATUS = { draft: 'پیش‌نویس', issued: 'صادرشده', sent: 'ارسال‌شده', accepted: 'پذیرفته‌شده', cancelled: 'ابطال‌شده' }
const STATUS_TONE = { draft: 'neutral', issued: 'primary', sent: 'warning', accepted: 'primary', cancelled: 'danger' }
const PAYMENT = { unpaid: 'پرداخت‌نشده', partial: 'پرداخت جزئی', paid: 'پرداخت‌شده' }
const PAYMENT_TONE = { unpaid: 'warning', partial: 'neutral', paid: 'primary' }
const MOADIAN = { not_sent: 'ثبت‌نشده در مؤدیان', pending: 'در انتظار مؤدیان', registered: 'ثبت‌شده در مؤدیان', failed: 'ناموفق در مؤدیان' }
const REVIEW = { pending: 'بازبینی مالی: در انتظار', approved: 'بازبینی مالی: تأییدشده', rejected: 'بازبینی مالی: ردشده' }
const REVIEW_TONE = { pending: 'warning', approved: 'primary', rejected: 'danger' }
const ORDER_STATUS = { preparing: 'در حال آماده‌سازی', ready: 'آمادهٔ ارسال', shipped: 'ارسال‌شده', delivered: 'تحویل‌شده', cancelled: 'ابطال‌شده' }

const ICON_PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.5-3 2.8-4.7 5.5-4.7s5 1.7 5.5 4.7"/><path d="M16 5.2a3 3 0 0 1 0 5.6"/><path d="M17.5 14.6c1.8.5 3 2 3.3 4.4"/>',
  user: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c.6-3.3 3.2-5.2 7-5.2s6.4 1.9 7 5.2"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6"/><path d="M20 4v7h-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  calendar: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 1.8"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10h17"/><circle cx="16.5" cy="14.5" r="1"/>',
  'file-text': '<path d="M7 3.5h7l5 5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z"/><path d="M13.5 3.5V9H19M9 13h6M9 17h6"/>',
  send: '<path d="M21 4 3 11l7 2.5L12.5 21 21 4Z"/><path d="m10 13.5 5.5-5.5"/>',
  printer: '<path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 16h10v4H7z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V5H5v10h4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12 5 5L19 7"/>',
  truck: '<path d="M3 7h10v9H3z"/><path d="M13 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>'
}
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`

const CSS = `
.pi-page{--pi-gap:.85rem}
.pi-kpis{display:grid;gap:.75rem;grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:900px){.pi-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}}
.pi-form-grid{display:grid;gap:.75rem;grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:760px){.pi-form-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.pi-form-grid .pi-span{grid-column:1/-1}
.pi-items{display:flex;flex-direction:column;gap:.45rem}
.pi-item{display:grid;gap:.4rem;grid-template-columns:minmax(8rem,1.6fr) minmax(4.5rem,.7fr) minmax(5rem,.7fr) minmax(7rem,1fr) auto;align-items:center}
@media(max-width:760px){.pi-item{grid-template-columns:1fr 1fr;padding:.6rem;border:1px solid rgb(var(--mt-line));border-radius:.8rem}.pi-item .pi-item-name{grid-column:1/-1}.pi-item button{grid-column:1/-1}}
.pi-totals{display:flex;flex-wrap:wrap;gap:.6rem 1.2rem;justify-content:flex-start;align-items:center;margin-top:.4rem;font-size:.8rem}
.pi-totals b{font-size:1rem}
.pi-detail-grid{display:grid;gap:.8rem;grid-template-columns:1fr}
@media(min-width:980px){.pi-detail-grid{grid-template-columns:1.4fr .9fr}}
.pi-money{white-space:nowrap}
.pi-num{direction:ltr;unicode-bidi:embed;font-weight:700;letter-spacing:.02em}
.pi-status-grid{display:grid;gap:.6rem;grid-template-columns:1fr;margin:.15rem 0 .1rem}
@media(min-width:860px){.pi-status-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1180px){.pi-status-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.pi-status-tile{display:grid;gap:.15rem;padding:.65rem .85rem;border:1px solid rgb(var(--mt-line));border-radius:.85rem}
.pi-status-tile>span{font-size:.68rem;font-weight:700;opacity:.7}
.pi-status-tile>b{font-size:.88rem}
.pi-status-tile>small{font-size:.66rem;opacity:.65}
.pi-timeline{list-style:none;display:flex;flex-wrap:wrap;gap:.35rem 1.1rem;margin:.1rem 0 .2rem;padding:0;font-size:.7rem}
.pi-timeline li{display:inline-flex;align-items:center;gap:.35rem;opacity:.85}
.pi-timeline li::before{content:"";width:.42rem;height:.42rem;border-radius:50%;background:var(--brand-primary,#0b6b4f)}
.pi-party{display:grid;gap:.75rem;grid-template-columns:1fr}
@media(min-width:760px){.pi-party{grid-template-columns:repeat(2,minmax(0,1fr))}}
.pi-party [data-pi-party][hidden]{display:none}
.pi-field-error{display:block;min-height:1em;font-size:.68rem;font-weight:600;color:#b3261e}
.pi-validity{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem 1rem;padding:.55rem .9rem;border:1px solid rgb(var(--mt-line));border-radius:.85rem;font-size:.75rem;margin:.15rem 0 .5rem}
.pi-validity b{font-size:.95rem;direction:ltr;unicode-bidi:embed}
.pi-validity--expired{border-color:#b3261e;background:color-mix(in srgb,#b3261e 8%,transparent);color:#8c1d17}
.pi-expired-banner{display:grid;gap:.25rem;padding:.7rem .9rem;border:1px solid #b3261e;border-radius:.85rem;background:color-mix(in srgb,#b3261e 7%,transparent);font-size:.75rem;margin:.15rem 0 .5rem}
.pi-expired-banner b{color:#8c1d17}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('pi-styles')) return
  const style = document.createElement('style')
  style.id = 'pi-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const say = (toast, message, tone = 'success') => { try { (toast || kitToast)(message, tone) } catch { kitToast(message, tone) } }
const rpc = async (db, fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message || 'rpc failed'); return data }
const errText = e => /دسترسی|ورود|نامعتبر|لازم|الزامی|یافت نشد|پیش‌فاکتور|تخفیف|مقدار|قیمت|وضعیت|ردیف|مشتری|پرداخت|مؤدیان|تعلق|ثبت شده/.test(String(e?.message || '')) ? String(e.message) : errorText(e)
const digits = v => String(v ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const num = v => { const n = Number(digits(v).replace(/[,٬\s]/g, '').replace(/٫/g, '.')); return Number.isFinite(n) ? n : 0 }
const money = v => v == null ? '—' : `${faNumber(v)} ریال`
const numText = v => String(v == null ? '' : v)
const faDigits = v => String(v ?? '').replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])

export function mountPreinvoicePage(db, user, el, role, { toast } = {}) {
  if (!el) return
  ensureStyles()
  const isAdmin = role === 'admin' || role === 'super_admin'
  const isManager = isAdmin || role === 'sales_manager'
  const canCreate = isAdmin || role === 'sales_agent' || role === 'sales_manager'
  const canApprove = isAdmin || role === 'sales_manager' || role === 'finance_agent'
  const S = {
    rows: null, detail: null, editor: null, busy: false, error: '', leads: null,
    expiry: null,
    filters: { status: '', payment_status: '', q: '' }
  }

  const loadLeads = async () => {
    try {
      const r = await rpc(db, 'ls_sales_lead_options_081', { p_q: null })
      S.leads = Array.isArray(r) ? r : []
    } catch { S.leads = [] }
  }

  const load = async () => {
    S.busy = true
    try {
      const r = await rpc(db, 'ls_preinvoice_list_078', {
        p_filters: { status: S.filters.status || null, payment_status: S.filters.payment_status || null, q: S.filters.q || null }
      })
      S.rows = Array.isArray(r) ? r : []
      S.error = ''
    } catch (e) { S.rows = []; S.error = errText(e) } finally { S.busy = false }
  }

  const openDetail = async id => {
    try {
      const [r, x] = await Promise.all([
        rpc(db, 'ls_preinvoice_get_078', { p_id: id }),
        rpc(db, 'ls_preinvoice_expiry_091', { p_id: id }).catch(() => null)
      ])
      S.detail = r?.invoice || null
      S.expiry = x && Number.isFinite(Number(x.remaining_seconds))
        ? { expired: Boolean(x.expired), deadline: Date.now() + Number(x.remaining_seconds) * 1000 }
        : null
      S.editor = null
      paint()
      el.querySelector('#piDetail')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (e) { say(toast, errText(e), 'error') }
  }

  const openEditor = async (row = null) => {
    let invoice = null
    if (row) {
      try {
        const r = await rpc(db, 'ls_preinvoice_get_078', { p_id: row.id })
        invoice = r?.invoice || null
      } catch (e) { say(toast, errText(e), 'error'); return }
    }
    S.detail = null
    if (S.leads === null) await loadLeads()
    S.editor = invoice ? {
      id: invoice.id,
      lead_id: invoice.lead_id || '',
      customer_name: invoice.customer_name || '',
      customer_phone: invoice.customer_phone || '',
      customer_company: invoice.customer_company || '',
      customer_kind: invoice.customer_kind === 'company' ? 'company' : 'person',
      customer_national_id: invoice.customer_national_id || '',
      customer_legal_id: invoice.customer_legal_id || '',
      customer_economic_code: invoice.customer_economic_code || '',
      price_valid_until: invoice.price_valid_until || '',
      discount: invoice.discount || 0,
      notes: invoice.notes || '',
      items: Array.isArray(invoice.items) && invoice.items.length ? invoice.items : [{}]
    } : {
      id: null, lead_id: '', customer_name: '', customer_phone: '', customer_company: '',
      customer_kind: 'person', customer_national_id: '', customer_legal_id: '', customer_economic_code: '',
      price_valid_until: '', discount: 0, notes: '', items: [{}]
    }
    paint()
    el.querySelector('#piEditor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const kpis = () => {
    const rows = Array.isArray(S.rows) ? S.rows : []
    const openRows = rows.filter(r => ['issued', 'sent', 'accepted'].includes(r.status))
    const unpaidRows = openRows.filter(r => r.payment_status !== 'paid')
    const paidRows = rows.filter(r => r.payment_status === 'paid')
    const sum = list => list.reduce((acc, r) => acc + num(r.total), 0)
    const cards = [
      { label: 'کل پیش‌فاکتورها', value: faNumber(rows.length), hint: `${faNumber(rows.filter(r => r.status === 'draft').length)} پیش‌نویس`, icon: 'file-text' },
      { label: 'صادرشده و باز', value: faNumber(openRows.length), hint: 'در جریان فروش', icon: 'send' },
      { label: 'ماندهٔ دریافتنی', value: money(sum(unpaidRows)), hint: `${faNumber(unpaidRows.length)} فاکتور پرداخت‌نشده`, icon: 'wallet', tone: 'warning' },
      { label: 'دریافت‌شده', value: money(sum(paidRows)), hint: `${faNumber(paidRows.length)} فاکتور تسویه‌شده`, icon: 'check', tone: 'primary' }
    ]
    return `<div class="pi-kpis">${cards.map(c => `<article class="mt-surface mt-stat mt-lift">
      <div class="mt-stat-top"><span class="mt-stat-label">${c.label}</span><span class="mt-stat-icon${c.tone ? ` mt-stat-icon--${c.tone}` : ''}">${icon(c.icon)}</span></div>
      <b class="mt-stat-value mt-num">${esc(c.value)}</b><span class="mt-stat-hint">${c.hint}</span>
    </article>`).join('')}</div>`
  }

  const filtersHtml = () => `<div class="mt-surface mt-panel mt-filterbar">
    <form id="piFilterForm" class="mt-head-tools" style="flex:1 1 auto;min-width:0;margin:0">
      <label class="mt-searchbox">${icon('search')}<input type="search" name="q" maxlength="80" value="${esc(S.filters.q)}" placeholder="شماره، نام مشتری، تلفن، شرکت…" aria-label="جست‌وجوی پیش‌فاکتور"></label>
      <select class="mt-select" name="status" aria-label="وضعیت"><option value="">همهٔ وضعیت‌ها</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${S.filters.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select class="mt-select" name="payment_status" aria-label="وضعیت پرداخت"><option value="">همهٔ پرداخت‌ها</option>${Object.entries(PAYMENT).map(([k, v]) => `<option value="${k}" ${S.filters.payment_status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <button class="mt-btn mt-btn--primary mt-btn--sm" type="submit">${icon('check')} اعمال</button>
    </form>
  </div>`

  const listHtml = () => {
    if (S.rows === null) return `<section class="mt-surface mt-panel">${loading('در حال دریافت پیش‌فاکتورها…')}</section>`
    if (S.error) return `<section class="mt-surface mt-panel"><p class="crm-error" role="alert">${esc(S.error)}</p></section>`
    const rows = S.rows
    if (!rows.length) return `<section class="mt-surface mt-panel"><div class="mt-empty" style="padding:2.4rem 1rem"><b>پیش‌فاکتوری با این فیلترها نیست</b><span>${canCreate ? 'با دکمهٔ «پیش‌فاکتور جدید» اولین فاکتور را ثبت کنید.' : 'پس از ثبت توسط تیم فروش، اینجا نمایش داده می‌شود.'}</span></div></section>`
    return `<section class="mt-surface mt-panel">
      <div class="mt-panel-head"><div><h2>فهرست پیش‌فاکتورها</h2><p>شماره‌گذاری خودکار در زمان صدور انجام می‌شود.</p></div><span class="mt-badge mt-badge--neutral">${icon('users')} ${faNumber(rows.length)} فاکتور</span></div>
      ${filtersHtml()}
      <div class="mt-table-wrap"><table class="mt-table" style="min-width:58rem">
        <thead><tr><th>شماره</th><th>مشتری</th><th>مسئول</th><th>وضعیت</th><th>پرداخت</th><th>مبلغ</th><th>تاریخ</th><th></th></tr></thead>
        <tbody>${rows.map(r => `<tr>
          <td>${r.number ? `<b class="pi-num">${esc(r.number)}</b>` : '<span class="mt-badge mt-badge--neutral">بدون شماره</span>'}<small>${faNumber(r.items_count)} ردیف</small>${r.order_number ? `<small class="pi-num" dir="ltr">${icon('truck')} ${esc(r.order_number)}</small>` : ''}</td>
          <td><b>${esc(r.customer_name)}</b><small>${esc(r.customer_company || r.customer_phone || '—')}</small></td>
          <td>${esc(r.owner_name || '—')}</td>
          <td><span class="mt-badge mt-badge--${STATUS_TONE[r.status] || 'neutral'}">${esc(STATUS[r.status] || r.status)}</span>${preinvoiceExpired(r) ? '<small><span class="mt-badge mt-badge--danger">منقضی</span></small>' : ''}${r.review_status && r.status !== 'draft' ? `<small><span class="mt-badge mt-badge--${REVIEW_TONE[r.review_status] || 'neutral'}">${esc(REVIEW[r.review_status] || r.review_status)}</span></small>` : ''}</td>
          <td><span class="mt-badge mt-badge--${PAYMENT_TONE[r.payment_status] || 'neutral'}">${esc(PAYMENT[r.payment_status] || r.payment_status)}</span></td>
          <td class="pi-money"><b>${money(r.total)}</b>${Number(r.discount) > 0 ? `<small>تخفیف ${money(r.discount)}</small>` : ''}</td>
          <td><small>${esc(faDate(r.updated_at))}</small></td>
          <td><div class="mt-head-tools" style="gap:.3rem">
            <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-open="${esc(r.id)}">جزئیات</button>
            ${r.status === 'draft' && canCreate ? `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-issue="${esc(r.id)}">صدور</button>` : ''}
            ${r.status === 'draft' && canCreate ? `<button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-edit="${esc(r.id)}">ویرایش</button>` : ''}
          </div></td>
        </tr>`).join('')}</tbody>
      </table></div>
    </section>`
  }

  const itemRow = (item = {}) => `<div class="pi-item" data-item-row>
    <input class="mt-input pi-item-name" data-field="name" maxlength="160" placeholder="نام کالا یا خدمت" value="${esc(item.name || '')}">
    <input class="mt-input" data-field="unit" maxlength="20" placeholder="واحد" value="${esc(item.unit || '')}">
    <input class="mt-input" data-field="qty" inputmode="decimal" placeholder="مقدار" value="${esc(numText(item.qty))}">
    <input class="mt-input" data-field="unit_price" inputmode="numeric" placeholder="قیمت واحد (ریال)" value="${esc(numText(item.unit_price))}">
    <button class="mt-btn mt-btn--danger mt-btn--sm" type="button" data-remove-item aria-label="حذف ردیف">حذف</button>
  </div>`

  const editorHtml = () => {
    if (!S.editor) return ''
    const e = S.editor
    return `<section class="mt-surface mt-panel" id="piEditor">
      <div class="mt-panel-head">
        <div><h2>${e.id ? 'ویرایش پیش‌فاکتور' : 'پیش‌فاکتور جدید'}</h2><p>مبالغ ردیف‌ها در سرور بازمحاسبه می‌شود؛ شماره در زمان صدور تعیین می‌شود.</p></div>
        <button class="mt-icon-btn" type="button" data-close-editor aria-label="بستن">${icon('close')}</button>
      </div>
      <form id="piEditorForm" class="pi-form-grid">
        <label class="crm-field pi-span">اتصال به پروندهٔ مشتری (سرنخ) — اختیاری
          <select class="mt-select" name="lead_id">
            <option value="">بدون اتصال</option>
            ${(S.leads || []).map(l => `<option value="${esc(l.id)}" ${e.lead_id === l.id ? 'selected' : ''}>${esc(l.full_name)} · ${esc(l.phone)}${l.city ? ` (${esc(l.city)})` : ''}</option>`).join('')}
          </select>
          <small>با انتخاب سرنخ، نام و تلفن پر می‌شود و مشتری به پروندهٔ CRM متصل می‌ماند.</small>
        </label>
        <label class="crm-field">نام مشتری یا شرکت<input class="mt-input" name="customer_name" maxlength="160" required value="${esc(e.customer_name)}"></label>
        <label class="crm-field">شمارهٔ تماس<input class="mt-input" name="customer_phone" maxlength="20" required inputmode="tel" dir="ltr" value="${esc(e.customer_phone)}"></label>
        <label class="crm-field">نام شرکت (اختیاری)<input class="mt-input" name="customer_company" maxlength="160" value="${esc(e.customer_company)}"></label>
        <div class="pi-party pi-span">
          <label class="crm-field">نوع مشتری
            <select class="mt-select" name="customer_kind" data-pi-kind>
              <option value="person" ${e.customer_kind !== 'company' ? 'selected' : ''}>شخص حقیقی</option>
              <option value="company" ${e.customer_kind === 'company' ? 'selected' : ''}>شخص حقوقی</option>
            </select>
          </label>
          <label class="crm-field" data-pi-party="person">کد ملی (۱۰ رقم)
            <input class="mt-input" name="customer_national_id" inputmode="numeric" maxlength="10" dir="ltr" value="${esc(e.customer_national_id)}">
            <small class="pi-field-error" data-pi-error="customer_national_id"></small>
          </label>
          <label class="crm-field" data-pi-party="company">شناسهٔ ملی حقوقی (۱۱ رقم)
            <input class="mt-input" name="customer_legal_id" inputmode="numeric" maxlength="11" dir="ltr" value="${esc(e.customer_legal_id)}">
            <small class="pi-field-error" data-pi-error="customer_legal_id"></small>
          </label>
          <label class="crm-field" data-pi-party="company">کد اقتصادی (۱۴ رقم)
            <input class="mt-input" name="customer_economic_code" inputmode="numeric" maxlength="14" dir="ltr" value="${esc(e.customer_economic_code)}">
            <small class="pi-field-error" data-pi-error="customer_economic_code"></small>
          </label>
        </div>
        <label class="crm-field">اعتبار قیمت${jpDate('piValid', e.price_valid_until, { name: 'price_valid_until' })}</label>
        <label class="crm-field">تخفیف (ریال)<input class="mt-input" name="discount" inputmode="numeric" maxlength="15" value="${esc(numText(e.discount || ''))}"></label>
        <label class="crm-field pi-span">یادداشت<textarea class="mt-textarea" name="notes" rows="2" maxlength="2000">${esc(e.notes)}</textarea></label>
        <div class="pi-span">
          <div class="mt-panel-head" style="margin-bottom:.4rem"><div><h3 style="font-size:.9rem;margin:0">ردیف‌های فاکتور</h3><p>مقدار می‌تواند اعشاری باشد (تا سه رقم)؛ قیمت واحد به ریال.</p></div><button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-add-item>${icon('plus')} ردیف</button></div>
          <div class="pi-items" id="piItems">${(e.items.length ? e.items : [{}]).map(itemRow).join('')}</div>
          <div class="pi-totals" id="piTotals"></div>
        </div>
        <div class="crm-form-actions pi-span"><button class="mt-btn mt-btn--primary" type="submit" ${canCreate ? '' : 'disabled'}>${icon('check')} ذخیرهٔ پیش‌نویس</button><button class="mt-btn mt-btn--outline" type="button" data-close-editor>انصراف</button></div>
      </form>
    </section>`
  }

  const detailHtml = () => {
    if (!S.detail) return ''
    const i = S.detail
    const items = Array.isArray(i.items) ? i.items : []
    const canTransition = ['admin', 'super_admin', 'sales_manager', 'sales_agent'].includes(role)
    const canOrder = ['admin', 'super_admin', 'sales_manager', 'finance_agent'].includes(role)
    const orderReady = i.status === 'accepted' && i.review_status === 'approved' && i.payment_status === 'paid'
    const liveStatus = ['issued', 'sent'].includes(i.status)
    const remaining = liveStatus ? (S.expiry ? Math.max(0, S.expiry.deadline - Date.now()) : preinvoiceRemaining(i)) : null
    const expired = liveStatus && Number.isFinite(remaining) && remaining <= 0
    const identityBits = i.customer_kind === 'company'
      ? [i.customer_legal_id ? `شناسهٔ ملی: <span dir="ltr">${esc(i.customer_legal_id)}</span>` : '', i.customer_economic_code ? `کد اقتصادی: <span dir="ltr">${esc(i.customer_economic_code)}</span>` : '']
      : [i.customer_national_id ? `کد ملی: <span dir="ltr">${esc(i.customer_national_id)}</span>` : '']
    const identityText = [i.customer_kind === 'company' ? 'شخص حقوقی' : 'شخص حقیقی', ...identityBits.filter(Boolean)].join(' · ')
    return `<section class="mt-surface mt-panel" id="piDetail">
      <div class="mt-panel-head">
        <div>
          <h2 style="display:flex;align-items:center;gap:.5rem;flex-wrap:wrap">${i.number ? `<span class="pi-num">${esc(i.number)}</span>` : 'پیش‌نویس بدون شماره'} <span class="mt-badge mt-badge--${STATUS_TONE[i.status] || 'neutral'}">${esc(STATUS[i.status] || i.status)}</span> <span class="mt-badge mt-badge--${PAYMENT_TONE[i.payment_status] || 'neutral'}">${esc(PAYMENT[i.payment_status] || i.payment_status)}</span>${i.review_status && i.status !== 'draft' ? ` <span class="mt-badge mt-badge--${REVIEW_TONE[i.review_status] || 'neutral'}">${esc(REVIEW[i.review_status] || i.review_status)}</span>` : ''}${expired ? ' <span class="mt-badge mt-badge--danger">منقضی</span>' : ''}</h2>
          <p>${esc(i.customer_name)}${i.customer_company ? ` · ${esc(i.customer_company)}` : ''} · ${esc(i.customer_phone)}${i.lead_name ? ` · سرنخ: ${esc(i.lead_name)}` : ''}</p>
          <p>${identityText}</p>
        </div>
        <div class="mt-head-tools">
          ${!expired ? `<button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-print="${esc(i.id)}">${icon('printer')} چاپ / PDF</button>` : ''}
          ${!expired ? `<button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-copy="${esc(i.id)}">${icon('copy')} کپی برای مشتری</button>` : ''}
          ${i.status === 'accepted' && canApprove ? `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-review="approved" data-id="${esc(i.id)}">${icon('check')} تأیید مالی</button><button class="mt-btn mt-btn--danger mt-btn--sm" type="button" data-review="rejected" data-id="${esc(i.id)}">رد مالی</button>` : ''}
          ${orderReady && !i.sales_order && canOrder ? `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-create-order="${esc(i.id)}">${icon('truck')} ثبت سفارش</button>` : ''}
          ${i.sales_order ? `<button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-open-order="${esc(i.sales_order.id)}">${icon('truck')} پیگیری در انبار</button>` : ''}
          ${i.status === 'issued' && !expired && canTransition ? `<button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-status="sent" data-id="${esc(i.id)}">ثبت ارسال</button>` : ''}
          ${['issued', 'sent'].includes(i.status) && !expired && canTransition ? `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-status="accepted" data-id="${esc(i.id)}">پذیرش مشتری</button>` : ''}
          ${expired && canTransition ? `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-reissue="${esc(i.id)}">${icon('refresh')} صدور مجدد</button>` : ''}
          ${i.status !== 'cancelled' && isManager ? `<button class="mt-btn mt-btn--danger mt-btn--sm" type="button" data-cancel="${esc(i.id)}">ابطال</button>` : ''}
          <button class="mt-icon-btn" type="button" data-close-detail aria-label="بستن">${icon('close')}</button>
        </div>
      </div>
      ${expired ? `<div class="pi-expired-banner" role="status"><b>اعتبار دو ساعتهٔ این پیش‌فاکتور از زمان صدور تمام شده است.</b><span>چاپ، ارسال و پذیرش نسخهٔ منقضی مسدود است. برای ساخت نسخهٔ تازه و معتبر، «صدور مجدد» را بزنید.</span></div>` : liveStatus ? `<div class="pi-validity" data-pi-validity><span>${icon('clock')} اعتبار باقیمانده از زمان صدور</span><b data-pi-countdown>${faDigits(formatRemaining(remaining))}</b><span>پس از پایان این زمان، ارسال و پذیرش مسدود می‌شود.</span></div>` : ''}
      <div class="pi-status-grid">
        <div class="pi-status-tile"><span>وضعیت سند</span><b>${esc(STATUS[i.status] || i.status)}</b><small>${i.issued_at ? `صدور ${esc(faDate(i.issued_at))}` : 'هنوز شماره نگرفته است'}</small></div>
        <div class="pi-status-tile"><span>وضعیت پرداخت</span><b>${esc(PAYMENT[i.payment_status] || i.payment_status)}</b><small>${i.paid_at ? `تسویه ${esc(faDate(i.paid_at))}` : 'در انتظار تسویه'}</small></div>
        <div class="pi-status-tile"><span>مؤدیان</span><b>${esc(MOADIAN[i.moadian_status] || i.moadian_status)}</b><small>${i.moadian_ref ? `مرجع <span dir="ltr">${esc(i.moadian_ref)}</span>` : 'بدون شمارهٔ مرجع'}</small></div>
        <div class="pi-status-tile"><span>بازبینی مالی</span><b>${esc((REVIEW[i.review_status] || i.review_status || '').replace('بازبینی مالی: ', ''))}</b><small>${i.reviewer_name ? `${esc(i.reviewer_name)} · ${esc(faDate(i.reviewed_at))}` : 'پس از پذیرش مشتری'}</small></div>
      </div>
      ${i.sales_order ? `<div class="mt-badge mt-badge--primary" style="margin:.1rem 0 .4rem">${icon('truck')} سفارش <span class="pi-num" dir="ltr">${esc(i.sales_order.order_number)}</span> · ${esc(ORDER_STATUS[i.sales_order.status] || i.sales_order.status)}</div>` : ''}
      ${i.review_note ? `<p class="crm-note">یادداشت بازبینی: ${esc(i.review_note)}</p>` : ''}
      ${timelineHtml(i)}
      <div class="mt-soft" style="padding:.6rem 1rem;display:flex;flex-wrap:wrap;gap:.4rem 1.2rem;font-size:.72rem">
        <span>${icon('user')} مسئول: ${esc(i.owner_name || '—')}</span>
        <span>${icon('calendar')} ثبت: ${esc(faDate(i.created_at))}</span>
        ${i.price_valid_until ? `<span>${icon('clock')} اعتبار قیمت: ${esc(faDate(i.price_valid_until))}</span>` : ''}
        ${i.reviewed_at ? `<span>${icon('file-text')} بازبینی: ${esc(i.reviewer_name || '—')} · ${esc(faDate(i.reviewed_at))}</span>` : ''}
      </div>
      <div class="pi-detail-grid">
        <div>
          <div class="mt-table-wrap"><table class="mt-table"><thead><tr><th>کالا</th><th>واحد</th><th>مقدار</th><th>قیمت واحد</th><th>جمع ردیف</th></tr></thead><tbody>
            ${items.map(it => `<tr><td><b>${esc(it.name)}</b></td><td>${esc(it.unit || '—')}</td><td>${faNumber(it.qty)}</td><td>${money(it.unit_price)}</td><td><b>${money(it.line_total)}</b></td></tr>`).join('') || '<tr><td colspan="5">ردیفی ثبت نشده است.</td></tr>'}
          </tbody></table></div>
          <div class="pi-totals"><span>جمع ردیف‌ها: <b>${money(i.subtotal)}</b></span><span>تخفیف: <b>${money(i.discount)}</b></span><span>مبلغ نهایی: <b>${money(i.total)}</b></span></div>
          ${i.notes ? `<p class="crm-note" style="margin-top:.6rem">یادداشت: ${esc(i.notes)}</p>` : ''}
        </div>
        <div class="mt-soft" style="padding:.9rem">
          ${canApprove ? `<form id="piPaymentForm" class="crm-form-grid">
            <div class="mt-panel-head" style="margin-bottom:.2rem"><div><h3 style="font-size:.9rem;margin:0">وضعیت پرداخت و مؤدیان</h3><p>ثبت دستی توسط مالی؛ جدا از وضعیت فاکتور.</p></div></div>
            <label class="crm-field">وضعیت پرداخت<select class="mt-select" name="payment_status">${Object.entries(PAYMENT).map(([k, v]) => `<option value="${k}" ${i.payment_status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
            <label class="crm-field">وضعیت مؤدیان<select class="mt-select" name="moadian_status"><option value="">بدون تغییر</option>${Object.entries(MOADIAN).map(([k, v]) => `<option value="${k}" ${i.moadian_status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
            <label class="crm-field">شمارهٔ مرجع مؤدیان<input class="mt-input" name="moadian_ref" maxlength="80" dir="ltr" value="${esc(i.moadian_ref || '')}"></label>
            <label class="crm-field">یادداشت مالی<textarea class="mt-textarea" name="payment_note" rows="2" maxlength="1000">${esc(i.payment_note || '')}</textarea></label>
            <div class="crm-form-actions"><button class="mt-btn mt-btn--primary mt-btn--sm" type="submit">${icon('check')} ثبت وضعیت</button></div>
          </form>` : `<div><h3 style="font-size:.9rem;margin:.1rem 0 .4rem">وضعیت مالی</h3><p class="crm-note">وضعیت پرداخت و مؤدیان توسط کارشناس مالی ثبت می‌شود.</p><p class="crm-note">پرداخت: ${esc(PAYMENT[i.payment_status] || i.payment_status)} · مؤدیان: ${esc(MOADIAN[i.moadian_status] || i.moadian_status)}</p>${i.payment_note ? `<p class="crm-note">${esc(i.payment_note)}</p>` : ''}</div>`}
        </div>
      </div>
    </section>`
  }

  const updateTotals = () => {
    const form = el.querySelector('#piEditorForm')
    const box = el.querySelector('#piTotals')
    if (!form || !box) return
    let subtotal = 0
    form.querySelectorAll('[data-item-row]').forEach(row => {
      const qty = num(row.querySelector('[data-field="qty"]')?.value)
      const price = num(row.querySelector('[data-field="unit_price"]')?.value)
      subtotal += qty > 0 && price > 0 ? Math.round(qty * price) : 0
    })
    const discount = num(form.querySelector('[name="discount"]')?.value)
    const total = Math.max(0, subtotal - discount)
    box.innerHTML = `<span>جمع ردیف‌ها: <b>${money(subtotal)}</b></span><span>تخفیف: <b>${money(discount)}</b></span><span>مبلغ نهایی: <b>${money(total)}</b></span>`
  }

  const timelineHtml = i => {
    const events = [
      ['ثبت پیش‌نویس', i.created_at],
      ['صدور و شماره‌گذاری', i.issued_at],
      ['ارسال به مشتری', i.sent_at],
      ['پذیرش مشتری', i.accepted_at],
      ['بازبینی مالی', i.reviewed_at],
      ['تسویه مالی', i.paid_at],
      ['ابطال', i.cancelled_at]
    ].filter(([, at]) => Boolean(at))
    return `<ul class="pi-timeline">${events.map(([label, at]) => `<li>${esc(label)} · ${esc(faDate(at))}</li>`).join('')}</ul>`
  }

  const printInvoice = i => {
    const win = window.open('', '_blank', 'width=920,height=1100')
    if (!win) { say(toast, 'مرورگر پنجرهٔ چاپ را باز نکرد؛ اجازهٔ پنجرهٔ بازشو را فعال کنید.', 'warning'); return }
    const items = Array.isArray(i.items) ? i.items : []
    const partyKind = i.customer_kind === 'company' ? 'شخص حقوقی' : 'شخص حقیقی'
    const partyIds = i.customer_kind === 'company'
      ? [i.customer_legal_id ? `شناسهٔ ملی: <span dir="ltr">${esc(i.customer_legal_id)}</span>` : '', i.customer_economic_code ? `کد اقتصادی: <span dir="ltr">${esc(i.customer_economic_code)}</span>` : ''].filter(Boolean)
      : [i.customer_national_id ? `کد ملی: <span dir="ltr">${esc(i.customer_national_id)}</span>` : ''].filter(Boolean)
    const validUntil = i.issued_at ? faDate(Date.parse(i.issued_at) + 2 * 60 * 60 * 1000) : ''
    const rows = items.map((it, idx) => `<tr><td>${faNumber(idx + 1)}</td><td>${esc(it.name)}</td><td>${esc(it.unit || '—')}</td><td>${faNumber(it.qty)}</td><td>${money(it.unit_price)}</td><td>${money(it.line_total)}</td></tr>`).join('')
    const shell = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>${esc(i.number || 'پیش‌فاکتور')} — متالینو</title>
      <style>
        @page{size:A4;margin:14mm}
        *{box-sizing:border-box}
        body{font-family:"Vazirmatn","IRANSans","Segoe UI",Tahoma,sans-serif;color:#1d2a24;margin:0;font-size:12px}
        header{display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;border-bottom:2px solid #0b6b4f;padding-bottom:.7rem;margin-bottom:.9rem}
        .brand{font-size:1.25rem;font-weight:800;color:#0b6b4f;letter-spacing:.02em}
        .brand small{display:block;font-size:.7rem;font-weight:600;color:#6b7a72;margin-top:.15rem}
        .doc-meta{text-align:left;font-size:.72rem;line-height:1.9}
        h1{font-size:.95rem;margin:.2rem 0 .6rem}
        .badge{display:inline-block;border:1px solid #f28228;color:#b55a0f;border-radius:999px;padding:.1rem .6rem;font-size:.65rem;font-weight:700}
        .customer{background:#f7f4ec;border:1px solid #e6dfd2;border-radius:8px;padding:.6rem .8rem;margin-bottom:.8rem;display:grid;gap:.2rem;font-size:.72rem}
        table{width:100%;border-collapse:collapse;margin-bottom:.7rem}
        th,td{border:1px solid #ddd5c7;padding:.35rem .45rem;text-align:right;font-size:.7rem}
        th{background:#eef3ef;font-weight:700}
        .totals{margin-right:auto;width:min(320px,100%);font-size:.75rem}
        .totals div{display:flex;justify-content:space-between;padding:.25rem 0;border-bottom:1px dashed #ddd5c7}
        .totals div.total{border-bottom:none;font-weight:800;font-size:.85rem;color:#0b6b4f}
        .notes{margin-top:.7rem;font-size:.7rem;color:#4c5a53;background:#faf8f2;border-radius:8px;padding:.55rem .75rem}
        footer{margin-top:1rem;border-top:1px solid #e6dfd2;padding-top:.5rem;font-size:.62rem;color:#7a877f;display:flex;justify-content:space-between}
      </style></head><body>
      <header>
        <div class="brand">متالینو<small>فروش آهن‌آلات و مقاطع فولادی</small></div>
        <div class="doc-meta">
          <div>${i.number ? `<b>شماره: <span dir="ltr">${esc(i.number)}</span></b>` : '<b>پیش‌نویس بدون شماره</b>'}</div>
          <div>تاریخ: ${esc(faDate(i.issued_at || i.created_at))}</div>
          <div><span class="badge">${esc(STATUS[i.status] || i.status)}</span></div>
        </div>
      </header>
      <h1>پیش‌فاکتور فروش</h1>
      <div class="customer">
        <span><b>مشتری:</b> ${esc(i.customer_name)} · ${partyKind}</span>
        ${i.customer_company ? `<span><b>شرکت:</b> ${esc(i.customer_company)}</span>` : ''}
        <span><b>تلفن:</b> <span dir="ltr">${esc(i.customer_phone)}</span></span>
        ${partyIds.map(span => `<span>${span}</span>`).join('')}
        ${i.price_valid_until ? `<span><b>اعتبار قیمت:</b> ${esc(faDate(i.price_valid_until))}</span>` : ''}
        ${validUntil ? `<span><b>اعتبار این پیش‌فاکتور تا:</b> ${esc(validUntil)}</span>` : ''}
      </div>
      <table><thead><tr><th>#</th><th>کالا / خدمت</th><th>واحد</th><th>مقدار</th><th>قیمت واحد</th><th>جمع ردیف</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6">ردیفی ثبت نشده است.</td></tr>'}</tbody></table>
      <div class="totals">
        <div><span>جمع ردیف‌ها</span><b>${money(i.subtotal)}</b></div>
        <div><span>تخفیف</span><b>${money(i.discount)}</b></div>
        <div class="total"><span>مبلغ نهایی</span><b>${money(i.total)}</b></div>
      </div>
      ${i.notes ? `<div class="notes"><b>یادداشت:</b> ${esc(i.notes)}</div>` : ''}
      <footer><span>اعتبار این پیش‌فاکتور دو ساعت پس از صدور است و پس از آن نیاز به صدور مجدد دارد.</span><span>متالینو · metalino</span></footer>
      </body></html>`
    win.document.write(shell)
    win.document.close()
    win.focus()
    setTimeout(() => { try { win.print() } catch { /* manual print stays available */ } }, 350)
  }

  const copyInvoice = async i => {
    const items = Array.isArray(i.items) ? i.items : []
    const lines = items.map(it => `• ${it.name} — ${faNumber(it.qty)} ${it.unit || ''} × ${money(it.unit_price)} = ${money(it.line_total)}`)
    const text = [
      `پیش‌فاکتور ${i.number || '(بدون شماره)'} — متالینو`,
      `مشتری: ${i.customer_name}${i.customer_company ? ` — ${i.customer_company}` : ''}`,
      `نوع مشتری: ${i.customer_kind === 'company' ? 'شخص حقوقی' : 'شخص حقیقی'}`,
      i.customer_kind === 'company' && i.customer_legal_id ? `شناسهٔ ملی: ${i.customer_legal_id}` : '',
      i.customer_kind === 'company' && i.customer_economic_code ? `کد اقتصادی: ${i.customer_economic_code}` : '',
      i.customer_kind !== 'company' && i.customer_national_id ? `کد ملی: ${i.customer_national_id}` : '',
      `تلفن: ${i.customer_phone}`,
      ...lines,
      `جمع: ${money(i.subtotal)}`,
      `تخفیف: ${money(i.discount)}`,
      `مبلغ نهایی: ${money(i.total)}`,
      i.price_valid_until ? `اعتبار قیمت: ${faDate(i.price_valid_until)}` : '',
      i.issued_at ? `اعتبار این پیش‌فاکتور تا: ${faDate(Date.parse(i.issued_at) + 2 * 60 * 60 * 1000)}` : '',
      `وضعیت: ${STATUS[i.status] || i.status}`,
      i.notes ? `یادداشت: ${i.notes}` : ''
    ].filter(Boolean).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      say(toast, 'متن پیش‌فاکتور کپی شد؛ آمادهٔ ارسال برای مشتری است.')
    } catch {
      say(toast, 'کپی خودکار ممکن نشد؛ از «چاپ / PDF» استفاده کنید.', 'warning')
    }
  }

  const paint = () => {
    clearInterval(el._piTimer)
    el._piTimer = null
    el.innerHTML = `<div class="mt-page pi-page">
      <header class="mt-pagehead">
        <div>
          <span class="mt-eyebrow">فروش و دریافت</span>
          <h1>پیش‌فاکتورها</h1>
          <p>ثبت پیش‌فاکتور با شماره‌گذاری متالینو، پیگیری ارسال و پذیرش، و ثبت جداگانهٔ وضعیت پرداخت و مؤدیان — بر پایهٔ دادهٔ واقعی حساب.</p>
        </div>
        <div class="mt-pagehead-actions">
          ${canCreate ? `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-new>${icon('plus')} پیش‌فاکتور جدید</button>` : ''}
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-refresh>${icon('refresh')} تازه‌سازی</button>
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-open-proforma-assistant>دستیار پیش‌فاکتور</button>
        </div>
      </header>
      ${kpis()}
      ${editorHtml()}
      ${detailHtml()}
      ${listHtml()}
    </div>`

    el.querySelector('[data-refresh]')?.addEventListener('click', async () => { await load(); paint(); say(toast, 'فهرست تازه شد.') })
    el.querySelector('[data-open-proforma-assistant]')?.addEventListener('click', async () => openProformaAssistantModal({ role, storage: localStorage, catalog: await ensureMlCatalog(), toast, onChange: () => { try { window.app?.refreshRoleOps?.() } catch { /* ignore */ } } }))
    el.querySelector('[data-new]')?.addEventListener('click', () => openEditor())
    el.querySelector('#piFilterForm')?.addEventListener('submit', async event => {
      event.preventDefault()
      const fd = new FormData(event.currentTarget)
      S.filters = { q: String(fd.get('q') || '').trim(), status: String(fd.get('status') || ''), payment_status: String(fd.get('payment_status') || '') }
      await load()
      paint()
    })
    el.querySelectorAll('#piFilterForm select').forEach(select => select.addEventListener('change', () => el.querySelector('#piFilterForm')?.requestSubmit()))
    el.querySelectorAll('[data-open]').forEach(btn => btn.addEventListener('click', () => openDetail(btn.dataset.open)))
    el.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', () => openEditor({ id: btn.dataset.edit })))
    el.querySelectorAll('[data-print]').forEach(btn => btn.addEventListener('click', () => { if (S.detail) printInvoice(S.detail) }))
    el.querySelectorAll('[data-copy]').forEach(btn => btn.addEventListener('click', () => { if (S.detail) copyInvoice(S.detail) }))
    el.querySelector('#piEditorForm [name="lead_id"]')?.addEventListener('change', event => {
      const lead = (S.leads || []).find(l => l.id === event.target.value)
      if (!lead) return
      const form = event.target.closest('form')
      const name = form?.querySelector('[name="customer_name"]')
      const phone = form?.querySelector('[name="customer_phone"]')
      if (name && !name.value.trim()) name.value = lead.full_name || ''
      if (phone && !phone.value.trim()) phone.value = lead.phone || ''
    })
    el.querySelectorAll('[data-review]').forEach(btn => btn.addEventListener('click', async () => {
      const decision = btn.dataset.review
      if (!await confirmDialog(decision === 'approved' ? 'تأیید مالی' : 'رد مالی', decision === 'approved' ? 'بازبینی مالی این پیش‌فاکتور تأیید شود؟' : 'بازبینی مالی این پیش‌فاکتور رد شود؟', { confirmText: 'تأیید', danger: decision !== 'approved' })) return
      try {
        await rpc(db, 'ls_preinvoice_review_081', { p_id: btn.dataset.id, p_decision: decision, p_note: null })
        await load()
        await openDetail(btn.dataset.id)
        say(toast, decision === 'approved' ? 'بازبینی مالی تأیید شد.' : 'بازبینی مالی رد شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    }))
    el.querySelectorAll('[data-create-order]').forEach(btn => btn.addEventListener('click', async () => {
      if (!await confirmDialog('ثبت سفارش', 'برای این پیش‌فاکتور سفارش انبار ثبت شود؟ پس از ثبت، فاکتور به سفارش متصل می‌ماند.', { confirmText: 'ثبت سفارش', danger: false })) return
      try {
        const r = await rpc(db, 'ls_preinvoice_create_order_081', { p_id: btn.dataset.createOrder })
        await load()
        await openDetail(btn.dataset.createOrder)
        say(toast, `سفارش با شمارهٔ ${r?.order_number || ''} ثبت شد.`)
      } catch (e) { say(toast, errText(e), 'error') }
    }))
    el.querySelectorAll('[data-open-order]').forEach(btn => btn.addEventListener('click', () => {
      try { sessionStorage.setItem('mt_wh_open', btn.dataset.openOrder) } catch { /* navigation still works */ }
      window.location.hash = '#/warehouse'
    }))
    el.querySelectorAll('[data-issue]').forEach(btn => btn.addEventListener('click', async () => {
      try {
        const r = await rpc(db, 'ls_preinvoice_issue_078', { p_id: btn.dataset.issue })
        await load()
        await openDetail(btn.dataset.issue)
        say(toast, `پیش‌فاکتور با شمارهٔ ${r?.number || ''} صادر شد.`)
      } catch (e) { say(toast, errText(e), 'error') }
    }))
    el.querySelectorAll('[data-reissue]').forEach(btn => btn.addEventListener('click', async () => {
      if (!await confirmDialog('صدور مجدد', 'این پیش‌فاکتور منقضی به نسخهٔ تازه با شمارهٔ جدید تبدیل شود؟ نسخهٔ فعلی در سوابق می‌ماند.', { confirmText: 'صدور مجدد', danger: false })) return
      try {
        const r = await rpc(db, 'ls_preinvoice_reissue_091', { p_id: btn.dataset.reissue })
        await load()
        if (r?.id) await openDetail(r.id)
        else paint()
        say(toast, `پیش‌فاکتور با شمارهٔ ${r?.number || ''} دوباره صادر شد.`)
      } catch (e) { say(toast, errText(e), 'error') }
    }))
    el.querySelectorAll('[data-close-editor]').forEach(btn => btn.addEventListener('click', () => { S.editor = null; paint() }))
    el.querySelectorAll('[data-close-detail]').forEach(btn => btn.addEventListener('click', () => { S.detail = null; paint() }))
    el.querySelectorAll('[data-add-item]').forEach(btn => btn.addEventListener('click', () => {
      el.querySelector('#piItems')?.insertAdjacentHTML('beforeend', itemRow())
      updateTotals()
    }))
    el.querySelectorAll('[data-remove-item]').forEach(btn => btn.addEventListener('click', () => {
      const rows = el.querySelectorAll('[data-item-row]')
      if (rows.length <= 1) { say(toast, 'حداقل یک ردیف لازم است.', 'error'); return }
      btn.closest('[data-item-row]')?.remove()
      updateTotals()
    }))
    el.querySelector('#piEditorForm')?.addEventListener('input', updateTotals)
    el.querySelector('#piEditorForm')?.addEventListener('submit', async event => {
      event.preventDefault()
      const form = event.currentTarget
      const fd = new FormData(form)
      const items = [...form.querySelectorAll('[data-item-row]')].map(row => ({
        name: String(row.querySelector('[data-field="name"]')?.value || '').trim(),
        unit: String(row.querySelector('[data-field="unit"]')?.value || '').trim(),
        qty: digits(row.querySelector('[data-field="qty"]')?.value || '').trim(),
        unit_price: digits(row.querySelector('[data-field="unit_price"]')?.value || '').replace(/[^0-9]/g, '')
      })).filter(it => it.name || it.qty || it.unit_price)
      if (!items.length || items.some(it => !it.name || !it.qty || it.unit_price === '')) {
        say(toast, 'نام، مقدار و قیمت واحد همهٔ ردیف‌ها الزامی است.', 'error'); return
      }
      const party = validatePartyIdentity({
        kind: String(fd.get('customer_kind') || 'person'),
        nationalId: fd.get('customer_national_id'),
        legalId: fd.get('customer_legal_id'),
        economicCode: fd.get('customer_economic_code')
      })
      form.querySelectorAll('[data-pi-error]').forEach(node => { node.textContent = '' })
      const errorFields = { nationalId: 'customer_national_id', legalId: 'customer_legal_id', economicCode: 'customer_economic_code' }
      Object.entries(party.errors).forEach(([key, message]) => {
        const slot = form.querySelector(`[data-pi-error="${errorFields[key]}"]`)
        if (slot) slot.textContent = message
      })
      if (!party.ok) {
        form.querySelector(`[name="${errorFields[Object.keys(party.errors)[0]]}"]`)?.focus()
        say(toast, 'اطلاعات هویتی مشتری را اصلاح کنید.', 'error')
        return
      }
      const payload = {
        lead_id: String(fd.get('lead_id') || '') || null,
        customer_name: String(fd.get('customer_name') || '').trim(),
        customer_phone: digits(String(fd.get('customer_phone') || '')).trim(),
        customer_company: String(fd.get('customer_company') || '').trim() || null,
        customer_kind: party.kind,
        customer_national_id: party.kind === 'person' ? (party.nationalId || null) : null,
        customer_legal_id: party.kind === 'company' ? (party.legalId || null) : null,
        customer_economic_code: party.kind === 'company' ? (party.economicCode || null) : null,
        discount: digits(String(fd.get('discount') || '')).replace(/[^0-9]/g, '') || '0',
        price_valid_until: String(fd.get('price_valid_until') || '') || null,
        notes: String(fd.get('notes') || '').trim() || null,
        items
      }
      try {
        const r = await rpc(db, 'ls_preinvoice_save_078', { p_id: S.editor?.id || null, p_payload: payload })
        S.editor = null
        await load()
        if (r?.id) await openDetail(r.id)
        else paint()
        say(toast, 'پیش‌نویس ذخیره شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    })
    el.querySelectorAll('[data-status]').forEach(btn => btn.addEventListener('click', async () => {
      const status = btn.dataset.status
      const labels = { sent: 'ارسال', accepted: 'پذیرش' }
      if (!await confirmDialog(`ثبت ${labels[status] || status}`, 'وضعیت پیش‌فاکتور به‌روزرسانی شود؟', { confirmText: 'تأیید', danger: false })) return
      try {
        await rpc(db, 'ls_preinvoice_set_status_078', { p_id: btn.dataset.id, p_status: status })
        await load()
        await openDetail(btn.dataset.id)
        say(toast, 'وضعیت پیش‌فاکتور به‌روزرسانی شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    }))
    el.querySelectorAll('[data-cancel]').forEach(btn => btn.addEventListener('click', async () => {
      if (!await confirmDialog('ابطال پیش‌فاکتور', 'این پیش‌فاکتور ابطال شود؟ رکورد حذف نمی‌شود و در تاریخچه می‌ماند.', { confirmText: 'ابطال' })) return
      try {
        await rpc(db, 'ls_preinvoice_set_status_078', { p_id: btn.dataset.cancel, p_status: 'cancelled' })
        await load()
        await openDetail(btn.dataset.cancel)
        say(toast, 'پیش‌فاکتور ابطال شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    }))
    el.querySelector('#piPaymentForm')?.addEventListener('submit', async event => {
      event.preventDefault()
      const fd = new FormData(event.currentTarget)
      try {
        await rpc(db, 'ls_preinvoice_set_payment_078', {
          p_id: S.detail.id,
          p_payment_status: String(fd.get('payment_status') || ''),
          p_moadian_status: String(fd.get('moadian_status') || '') || null,
          p_payment_note: String(fd.get('payment_note') || '').trim() || null,
          p_moadian_ref: String(fd.get('moadian_ref') || '').trim() || null
        })
        await load()
        await openDetail(S.detail.id)
        say(toast, 'وضعیت مالی ثبت شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    })
    const editorForm = el.querySelector('#piEditorForm')
    const syncParty = form => {
      if (!form) return
      const kind = form.querySelector('[data-pi-kind]')?.value === 'company' ? 'company' : 'person'
      form.querySelectorAll('[data-pi-party]').forEach(node => { node.hidden = node.dataset.piParty !== kind })
    }
    editorForm?.querySelector('[data-pi-kind]')?.addEventListener('change', event => syncParty(event.target.form))
    syncParty(editorForm)
    updateTotals()
    const countdownNode = el.querySelector('[data-pi-countdown]')
    if (countdownNode && S.detail) {
      const left = S.expiry ? Math.max(0, S.expiry.deadline - Date.now()) : preinvoiceRemaining(S.detail)
      if (Number.isFinite(left) && left > 0) {
        const tick = () => {
          const node = el.querySelector('[data-pi-countdown]')
          const remain = S.expiry ? Math.max(0, S.expiry.deadline - Date.now()) : preinvoiceRemaining(S.detail)
          if (!node || !Number.isFinite(remain) || remain <= 0) {
            clearInterval(el._piTimer)
            el._piTimer = null
            paint()
            return
          }
          node.textContent = faDigits(formatRemaining(remain))
        }
        el._piTimer = setInterval(tick, 1000)
      }
    }
  }

  el.innerHTML = `<div class="mt-page pi-page"><section class="mt-surface mt-panel">${loading('در حال آماده‌سازی میزکار پیش‌فاکتور…')}</section></div>`
  load().then(paint)
}
