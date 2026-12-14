import {
  esc, faNumber, faDate, errorText, unitLabel, loading, emptyState, notice,
  promptDialog, confirmDialog, toast as defaultToast
} from './uiKit.js'
import { jpDateTime } from './jalali.js'

export const STAFF_RPCS = Object.freeze({
  mine: 'ls_my_workspaces_046',
  dashboard: 'ls_workspace_dashboard_046',
  grant: 'ls_workspace_grant_046',
  revoke: 'ls_workspace_revoke_046',
  taskCreate: 'ls_workspace_task_create_046',
  taskUpdate: 'ls_workspace_task_update_046',
  contentCreate: 'ls_workspace_content_create_046',
  contentSubmit: 'ls_workspace_content_submit_046',
  contentReview: 'ls_workspace_content_review_046',
  contentPublish: 'ls_workspace_content_publish_046'
})

const STYLE_ID = 'sazeyar-staff-workspaces-046-styles'
const CAPABILITIES = Object.freeze({ view: 1, operate: 2, approve: 3 })
const CAPABILITY_LABELS = Object.freeze({ view: 'مشاهده', operate: 'عملیات', approve: 'تأیید' })
const TASK_STATUSES = Object.freeze({ open: 'باز', in_progress: 'در حال انجام', blocked: 'مسدود', done: 'انجام‌شده' })
const PRIORITIES = Object.freeze({ low: 'کم', normal: 'عادی', high: 'زیاد', urgent: 'فوری' })
const CONTENT_STATUSES = Object.freeze({ draft: 'پیش‌نویس', in_review: 'در انتظار بازبینی', approved: 'تأییدشده', published: 'منتشرشده' })
const LOCALES = Object.freeze({ fa: 'فارسی', ar: 'عربی', tr: 'ترکی' })
const CONTENT_TYPES = Object.freeze({ page: 'صفحه', product: 'محصول', seo_meta: 'متای سئو', blog: 'مقاله' })
const KIND_LABELS = Object.freeze({ order: 'سفارش', payment: 'پرداخت', refund: 'استرداد', settlement: 'تسویه', credit_score: 'امتیاز اعتباری', rfq: 'استعلام', product: 'محصول', shipment: 'محموله', support_note: 'یادداشت پشتیبانی', page: 'صفحه', seo_meta: 'متای سئو', blog: 'مقاله' })
const WORKSPACE_LABELS = Object.freeze({ business: 'مدیریت کسب‌وکار', accounting: 'حسابداری', credit: 'اعتبار و ضمانت', procurement: 'خرید و تأمین', catalog: 'کاتالوگ', logistics: 'لجستیک و حمل', support: 'پشتیبانی', content_seo: 'محتوا و سئو' })
const RECORD_STATUS_LABELS = Object.freeze({ pending: 'در انتظار', confirmed: 'تأییدشده', quality_check: 'کنترل کیفیت', loading: 'بارگیری', shipped: 'ارسال‌شده', delivered: 'تحویل‌شده', cancelled: 'لغوشده', submitted: 'ارسال‌شده', priced: 'قیمت‌گذاری‌شده', accepted: 'پذیرفته‌شده', rejected: 'ردشده', draft: 'پیش‌نویس', active: 'فعال', archived: 'بایگانی', approved: 'تأییدشده', published: 'منتشرشده', paid: 'پرداخت‌شده', requested: 'درخواست‌شده', refunded: 'بازگشت‌داده‌شده', in_review: 'در حال بررسی', open: 'باز', done: 'انجام‌شده', blocked: 'مسدود', resolved: 'حل‌شده' })
const WORKSPACE_CODES = Object.freeze(Object.keys(WORKSPACE_LABELS))
const PAGE_SIZE = 20

const workspaceLabel = code => WORKSPACE_LABELS[code] || 'فضای کاری'
const ROLE_LABELS = Object.freeze({ customer: 'خریدار', vendor_owner: 'مالک فروشگاه', vendor_staff: 'کارمند فروشگاه', admin: 'مدیر', super_admin: 'مدیر ارشد', operations: 'عملیات', support: 'پشتیبانی', qc: 'کنترل کیفیت', marketer: 'بازاریاب', sales_agent: 'کارشناس فروش', sales_manager: 'مدیر فروش', finance_agent: 'کارشناس مالی', warehouse_agent: 'انباردار', office_agent: 'کارمند اداری', tech_manager: 'مدیر فنی', tech_support: 'پشتیبان فنی' })

const PAGE_CSS = `
.staff-page{--staff-ink:rgb(var(--mt-fg));--staff-mute:rgb(var(--mt-fg-2));--staff-line:rgb(var(--mt-line));--staff-paper:rgb(var(--mt-surface));--staff-soft:rgb(var(--mt-fg)/.03);--staff-forest:rgb(var(--mt-primary));--staff-forest-soft:rgb(var(--mt-primary)/.09);display:grid;gap:1.2rem;direction:rtl;text-align:right;color:var(--staff-ink)}
.staff-page *{box-sizing:border-box}.staff-page [hidden]{display:none!important}.staff-head{display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap}.staff-kicker{margin:0 0 .3rem;color:var(--staff-forest);font-size:.68rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase}.staff-head h1{margin:0;font-size:clamp(1.45rem,2.6vw,2rem);font-weight:800;line-height:1.4;letter-spacing:-.01em}.staff-head p{max-width:47rem;margin:.55rem 0 0;color:var(--staff-mute);font-size:.84rem;line-height:2}.staff-scope{padding:.75rem 1rem;border:1px solid rgb(var(--mt-primary)/.2);border-inline-start:4px solid rgb(var(--mt-primary));border-radius:1.1rem;background:var(--staff-forest-soft);font-size:.78rem;font-weight:600;line-height:1.95}
.staff-tabs{display:flex;gap:.5rem;padding:.4rem;overflow-x:auto;border:1px solid rgb(var(--mt-line)/.75);border-radius:1.25rem;background:rgb(var(--mt-fg)/.03)}.staff-tab{flex:none;display:grid;gap:.2rem;min-width:9rem;padding:.7rem .85rem;border:1px solid transparent;border-radius:1rem;background:transparent;color:var(--staff-ink);font:inherit;text-align:right;cursor:pointer;transition:background .2s,border-color .2s}.staff-tab b{font-size:.8rem}.staff-tab small{color:var(--staff-mute);font-size:.67rem}.staff-tab:hover{border-color:rgb(var(--mt-primary)/.2)}.staff-tab[aria-selected="true"]{border-color:rgb(var(--mt-primary)/.3);background:var(--staff-forest-soft);color:var(--staff-forest)}.staff-tab:focus-visible,.staff-page button:focus-visible{outline:3px solid rgb(var(--mt-primary)/.35);outline-offset:2px}
.staff-summary{display:grid;grid-template-columns:1fr;gap:.75rem}.staff-metric{min-width:0;padding:.95rem 1rem;border:1px solid rgb(var(--mt-line)/.75);border-radius:1.25rem;background:linear-gradient(180deg,var(--mt-sheen),var(--mt-sheen-2)),var(--staff-paper);box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}.staff-metric span{display:block;color:var(--staff-mute);font-size:.7rem;font-weight:700}.staff-metric b{display:block;margin-top:.3rem;font-size:1.5rem;font-weight:800}.staff-toolbar{display:flex;align-items:center;justify-content:space-between;gap:.8rem;flex-wrap:wrap}.staff-toolbar h2{margin:0;font-size:1rem;font-weight:800}.staff-toolbar p{margin:.25rem 0 0;color:var(--staff-mute);font-size:.73rem;line-height:1.8}.staff-actions{display:flex;gap:.55rem;flex-wrap:wrap}.staff-page .staff-actions button{border-radius:999px}.staff-page button:disabled{opacity:.55;cursor:not-allowed}
.staff-panel{min-width:0;padding:1.1rem;border:1px solid rgb(var(--mt-line)/.75);border-radius:1.25rem;background:var(--staff-paper);box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}.staff-panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.8rem;flex-wrap:wrap;margin-bottom:.85rem}.staff-panel-head h2{margin:0;font-size:.98rem;font-weight:800}.staff-panel-head p{margin:.25rem 0 0;color:var(--staff-mute);font-size:.71rem;line-height:1.8}.staff-status{min-height:1.5rem;margin:0;color:var(--staff-mute);font-size:.75rem;line-height:1.8}.staff-list{display:grid;gap:.65rem;margin:0;padding:0;list-style:none}.staff-record{padding:.85rem .95rem;border:1px solid rgb(var(--mt-line)/.7);border-radius:1rem;background:rgb(var(--mt-fg)/.02)}.staff-record-main{display:flex;align-items:flex-start;justify-content:space-between;gap:.75rem;flex-wrap:wrap}.staff-record-main b{font-size:.82rem;line-height:1.8;overflow-wrap:anywhere}.staff-record small{display:block;margin-top:.25rem;color:var(--staff-mute);font-size:.68rem;line-height:1.75}.staff-pill{display:inline-flex;align-items:center;width:max-content;padding:.22rem .6rem;border:1px solid rgb(var(--mt-primary)/.25);border-radius:999px;background:var(--staff-forest-soft);color:var(--staff-forest);font-size:.65rem;font-weight:800;white-space:nowrap}.staff-meta{margin:.55rem 0 0;color:var(--staff-mute);font-size:.71rem;line-height:1.85;white-space:pre-line;overflow-wrap:anywhere}.staff-record-actions{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.7rem;padding-top:.7rem;border-top:1px dashed rgb(var(--mt-line)/.8)}.staff-record-actions button{min-height:2.45rem;border-radius:999px}.staff-page .sy-loading{display:flex;align-items:center;justify-content:center;gap:.6rem;min-height:8rem;border:1px dashed rgb(var(--mt-line)/.9);border-radius:1rem;color:var(--staff-mute)}.staff-page .sy-empty{padding:1.7rem .8rem}.staff-page .sy-notice{margin-bottom:.8rem}
.staff-pagination{display:flex;align-items:center;justify-content:space-between;gap:.7rem;flex-wrap:wrap;margin-top:.85rem;padding-top:.85rem;border-top:1px solid rgb(var(--mt-line)/.7);color:var(--staff-mute);font-size:.72rem}.staff-pagination div{display:flex;gap:.5rem}.staff-pagination button{min-height:2.45rem;border-radius:999px}.staff-grants{display:grid;grid-template-columns:1fr;gap:.65rem}.staff-grant{display:flex;align-items:center;justify-content:space-between;gap:.8rem;flex-wrap:wrap;padding:.75rem .85rem;border:1px solid rgb(var(--mt-line)/.7);border-radius:1rem}.staff-grant b{font-size:.78rem}.staff-grant small{display:block;margin-top:.2rem;color:var(--staff-mute);font-size:.67rem;line-height:1.7}.staff-denied{padding:2rem 1.2rem;border:1px solid rgb(var(--mt-line)/.75);border-radius:1.25rem;background:var(--staff-paper)}
@media(min-width:640px){.staff-summary{grid-template-columns:repeat(4,minmax(0,1fr))}.staff-grants{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(prefers-reduced-motion:reduce){.staff-page *{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`

let mountSequence = 0

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = PAGE_CSS
  ;(document.head || document.documentElement).appendChild(style)
}

function can(workspace, capability) {
  return (CAPABILITIES[workspace?.capability] || 0) >= (CAPABILITIES[capability] || Infinity)
}

function safeDate(value) {
  if (!value) return 'ثبت نشده'
  try {
    return Number.isNaN(new Date(value).getTime()) ? 'تاریخ نامشخص' : faDate(value)
  } catch {
    return 'تاریخ نامشخص'
  }
}

function friendlyError(error) {
  try {
    const message = errorText(error)
    return /ارتباط برقرار نشد|اتصال اینترنت/.test(message)
      ? 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'
      : message
  } catch {
    return 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'
  }
}

function amountLabel(item) {
  if (item.amount == null || item.amount === '') return ''
  const currency = ({ IRR: 'ریال', IRT: 'تومان', USD: 'دلار', EUR: 'یورو' })[item.currency] || 'واحد پول ثبت‌شده'
  return `${faNumber(item.amount)} ${currency}`.trim()
}

function statusLabel(status, content = false) {
  const labels = content ? CONTENT_STATUSES : TASK_STATUSES
  return labels[status] || 'وضعیت ثبت‌شده'
}

function metaLabel(meta) {
  if (!meta || typeof meta !== 'object') return ''
  const labels = Object.entries(meta)
    .filter(([key, value]) => key !== 'slug' && !/(^id$|_id$)/.test(key) && value !== null && value !== undefined && value !== '')
    .map(([key, value]) => {
      const names = { city: 'شهر', eta: 'زمان تحویل', method: 'روش', amount_requested: 'مبلغ درخواستی', score: 'امتیاز', advisory: 'راهنما', request_mode: 'نوع درخواست', excerpt: 'خلاصه', vendor_count: 'تعداد فروشنده', offer_count: 'تعداد پیشنهاد', sku: 'کد کالا', vendor: 'فروشنده', brand: 'برند', unit: 'واحد', order_status: 'وضعیت سفارش', carrier: 'حامل', tracking_code: 'کد رهگیری', author: 'نویسنده', note: 'یادداشت', locale: 'زبان', translation_reviewed: 'بازبینی ترجمه' }
      const keyLabel = names[key] || 'اطلاعات'
      const valueLabel = key === 'advisory' ? (value ? 'بله' : 'خیر') : key === 'translation_reviewed' ? (value ? 'انجام شده' : 'انجام نشده') : key === 'unit' ? unitLabel(value) : key === 'eta' || /_at$/.test(key) ? safeDate(value) : String(value)
      return `${keyLabel}: ${valueLabel}`
    })
  return labels.join(' · ')
}

function recordMarkup(item) {
  return `<li class="staff-record"><div class="staff-record-main"><div><b>${esc(item.title || item.name || 'مورد ثبت‌شده')}</b><small>${esc(KIND_LABELS[item.kind] || 'مورد')} · ${esc(safeDate(item.created_at))}</small></div><span class="staff-pill">${esc(RECORD_STATUS_LABELS[item.status] || 'بدون وضعیت')}</span></div>${amountLabel(item) ? `<p class="staff-meta">${esc(amountLabel(item))}</p>` : ''}${metaLabel(item.meta) ? `<p class="staff-meta">${esc(metaLabel(item.meta))}</p>` : ''}</li>`
}

function taskMarkup(task, operate, busy) {
  return `<li class="staff-record"><div class="staff-record-main"><div><b>${esc(task.title)}</b><small>${esc(task.description || 'توضیحی ثبت نشده است.')}</small></div><span class="staff-pill">${esc(statusLabel(task.status))} · ${esc(PRIORITIES[task.priority] || 'اولویت ثبت‌شده')}</span></div><p class="staff-meta">ایجاد: ${esc(safeDate(task.created_at))} · مهلت: ${esc(safeDate(task.due_at))}</p>${operate ? `<div class="staff-record-actions"><button type="button" class="secondary-button" data-staff-action="task-update" data-id="${esc(task.id)}" ${busy ? 'disabled' : ''}>ویرایش و ثبت یادداشت</button></div>` : ''}</li>`
}

function contentMarkup(content, capability, busy) {
  const actions = []
  if (can(capability, 'operate') && content.status === 'draft') actions.push(`<button type="button" class="secondary-button" data-staff-action="content-submit" data-id="${esc(content.id)}" ${busy ? 'disabled' : ''}>ارسال برای بازبینی</button>`)
  if (can(capability, 'approve') && content.status === 'in_review') {
    actions.push(`<button type="button" class="secondary-button" data-staff-action="content-review" data-id="${esc(content.id)}" ${busy ? 'disabled' : ''}>بازبینی و تصمیم</button>`)
  }
  if (can(capability, 'approve') && content.status === 'approved') actions.push(`<button type="button" class="primary-button" data-staff-action="content-publish" data-id="${esc(content.id)}" ${busy ? 'disabled' : ''}>انتشار محتوا</button>`)
  return `<li class="staff-record" data-id="${esc(content.id)}"><div class="staff-record-main"><div><b>${esc(content.title || content.name || 'بدون عنوان')}</b><small>${esc(LOCALES[content.locale] || 'زبان ثبت‌شده')} · ${esc(CONTENT_TYPES[content.content_type] || 'نوع محتوا')}</small></div><span class="staff-pill">${esc(statusLabel(content.status, true))}</span></div><p class="staff-meta">${esc(content.body || '')}</p><p class="staff-meta">بازبینی ترجمه: ${content.translation_reviewed ? 'ثبت شده' : 'ثبت نشده'} · آخرین تغییر: ${esc(safeDate(content.updated_at))}${content.review_note ? ` · یادداشت بازبینی: ${esc(content.review_note)}` : ''}</p>${actions.length ? `<div class="staff-record-actions">${actions.join('')}</div>` : ''}</li>`
}

function localDateTimeValue(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

export function mountStaffWorkspaces(db, user, root, workspaces = [], options = {}) {
  if (!root || typeof document === 'undefined') return { reload: async () => {}, destroy: () => {} }
  ensureStyles()
  const mountId = ++mountSequence
  root.dataset.staffMount = String(mountId)
  const notify = options.toast || defaultToast
  const state = {
    workspaces: Array.isArray(workspaces) ? [...workspaces] : [],
    selected: '', dashboard: null, tasks: [], content: [], grants: [], profiles: [],
    offset: 0, loading: true, busy: false, error: '', loadSequence: 0, adminLoading: false
  }
  const current = () => mountId === mountSequence && root.isConnected !== false
  const selectedWorkspace = () => state.workspaces.find(workspace => workspace.code === state.selected) || null

  function renderShell() {
    if (!state.workspaces.length) {
      root.innerHTML = `<section class="staff-page staff-denied"><h1>فضای کاری تخصصی در دسترس نیست</h1><p>این حساب فضای کاری فعالی ندارد. دسترسی باید توسط مدیر سامانه و با سطح مشخص اعطا شود؛ نقش عمومی حساب به‌تنهایی دسترسی تخصصی نمی‌دهد.</p></section>`
      return
    }
    root.innerHTML = `<section class="staff-page" dir="rtl" aria-labelledby="staff-title-${mountId}">
      <header class="staff-head"><div><p class="staff-kicker">متالینو · دسترسی تفکیک‌شده</p><h1 id="staff-title-${mountId}">فضاهای کاری تخصصی</h1><p>اطلاعات ثبت‌شده و محدود هر تیم را ببینید و فقط در حد سطح دسترسی مجاز اقدام کنید. این فضاهای کاری نقش عمومی، اختیار مالی یا اختیار تغییر وضعیت سفارش را تغییر نمی‌دهند.</p></div><div class="staff-actions">${options.isAdmin ? '<button type="button" class="secondary-button" data-staff-action="grants-refresh">تازه‌سازی دسترسی‌ها</button><button type="button" class="primary-button" data-staff-action="grant">اعطای دسترسی</button>' : ''}</div></header>
      <p class="staff-scope">دسترسی‌ها بر اساس فهرست فضاهای کاری مجاز این حساب اعطا می‌شوند. مشاهده، عملیات و تأیید سطوح مجزا هستند و هر تغییر در سامانه در سابقه ثبت می‌شود.</p>
      <nav class="staff-tabs" role="tablist" aria-label="فضاهای کاری من">${state.workspaces.map(workspace => `<button type="button" class="staff-tab" role="tab" data-staff-tab="${esc(workspace.code)}" aria-selected="${workspace.code === state.selected}" aria-controls="staff-panel-${mountId}"><b>${esc(workspace.title || workspaceLabel(workspace.code))}</b><small>${esc(CAPABILITY_LABELS[workspace.capability] || 'دسترسی ثبت‌شده')}${workspace.expires_at ? ` · تا ${esc(safeDate(workspace.expires_at))}` : ''}</small></button>`).join('')}</nav>
      <p class="staff-status" data-staff-status role="status" aria-live="polite"></p>
      <section class="staff-summary" aria-label="خلاصه فضای کاری"><article class="staff-metric"><span>موارد صفحه</span><b data-staff-kpi="records">۰</b></article><article class="staff-metric"><span>کل موارد مجاز</span><b data-staff-kpi="total">۰</b></article><article class="staff-metric"><span>کارهای باز</span><b data-staff-kpi="open">۰</b></article><article class="staff-metric"><span>کارهای مسدود</span><b data-staff-kpi="blocked">۰</b></article></section>
      <section class="staff-panel" id="staff-panel-${mountId}" role="tabpanel"><div class="staff-toolbar"><div><h2 data-staff-title></h2><p data-staff-description></p></div><div class="staff-actions"><button type="button" class="secondary-button" data-staff-action="refresh">به‌روزرسانی</button>${selectedWorkspace() && can(selectedWorkspace(), 'operate') ? '<button type="button" class="primary-button" data-staff-action="task-create">کار جدید</button>' : ''}${selectedWorkspace()?.code === 'content_seo' && can(selectedWorkspace(), 'operate') ? '<button type="button" class="primary-button" data-staff-action="content-create">محتوای جدید</button>' : ''}</div></div><div data-staff-records></div><div class="staff-pagination" data-staff-pagination hidden></div></section>
      <section class="staff-panel"><div class="staff-panel-head"><div><h2>صف کار این فضای کاری</h2><p>حداکثر ۵۰ کار اخیر؛ وضعیت، اولویت و مهلت فقط از اطلاعات ثبت‌شده خوانده می‌شود.</p></div></div><ul class="staff-list" data-staff-tasks></ul></section>
      ${state.selected === 'content_seo' ? '<section class="staff-panel"><div class="staff-panel-head"><div><h2>گردش محتوای چندزبانه</h2><p>انتشار فقط پس از تأیید انسانی ممکن است؛ محتوای عربی و ترکی بدون بازبینی ترجمه تأیید نمی‌شود.</p></div></div><ul class="staff-list" data-staff-content></ul></section>' : ''}
      ${options.isAdmin ? '<section class="staff-panel"><div class="staff-panel-head"><div><h2>مدیریت دسترسی تخصصی</h2><p>اعطا و ابطال فقط برای مدیر سامانه است و نقش عمومی را تغییر نمی‌دهد. حداکثر ۲۰۰ سابقهٔ اخیر نمایش داده می‌شود.</p></div></div><div data-staff-grants></div></section>' : ''}
    </section>`
  }

  function renderData() {
    if (!current()) return
    const workspace = selectedWorkspace()
    const status = root.querySelector('[data-staff-status]')
    const records = root.querySelector('[data-staff-records]')
    const pagination = root.querySelector('[data-staff-pagination]')
    const title = root.querySelector('[data-staff-title]')
    const description = root.querySelector('[data-staff-description]')
    if (!workspace || !records) return
    if (title) title.textContent = workspace.title || workspaceLabel(workspace.code)
    if (description) description.textContent = workspace.description || ''
    if (status) status.textContent = state.loading ? 'در حال دریافت اطلاعات مجاز…' : state.error ? 'دریافت اطلاعات این فضای کاری انجام نشد.' : `آخرین به‌روزرسانی: ${safeDate(state.dashboard?.generated_at)}`
    const values = { records: state.dashboard?.items?.length || 0, total: Number(state.dashboard?.total || 0), open: Number(state.dashboard?.tasks?.open || 0), blocked: Number(state.dashboard?.tasks?.blocked || 0) }
    Object.entries(values).forEach(([key, value]) => { const target = root.querySelector(`[data-staff-kpi="${key}"]`); if (target) target.textContent = faNumber(value) })
    if (state.loading) records.innerHTML = loading('در حال دریافت موارد مجاز…')
    else if (state.error) records.innerHTML = `${notice(friendlyError(state.error), 'error')}${emptyState('اطلاعات دریافت نشد', 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.', '<button type="button" class="secondary-button" data-staff-action="refresh">تلاش دوباره</button>')}`
    else if (!state.dashboard?.items?.length) records.innerHTML = emptyState('موردی در این صفحه نیست', 'هیچ داده‌ای ساختگی نمایش داده نمی‌شود؛ اطلاعات ثبت‌شدهٔ این فضای کاری در صورت وجود اینجا قرار می‌گیرند.')
    else records.innerHTML = `<ul class="staff-list">${state.dashboard.items.map(recordMarkup).join('')}</ul>`
    if (pagination) {
      const total = Number(state.dashboard?.total || 0)
      pagination.hidden = state.loading || Boolean(state.error) || total <= PAGE_SIZE
      pagination.innerHTML = `<span>${faNumber(state.offset + 1)}–${faNumber(Math.min(state.offset + (state.dashboard?.items?.length || 0), total))} از ${faNumber(total)}</span><div><button type="button" class="secondary-button" data-staff-action="page-prev" ${state.offset <= 0 || state.busy ? 'disabled' : ''}>قبلی</button><button type="button" class="secondary-button" data-staff-action="page-next" ${!state.dashboard?.has_more || state.busy ? 'disabled' : ''}>بعدی</button></div>`
    }
    const tasks = root.querySelector('[data-staff-tasks]')
    if (tasks) tasks.innerHTML = state.loading ? loading('در حال دریافت کارها…') : state.tasks.length ? state.tasks.map(task => taskMarkup(task, can(workspace, 'operate'), state.busy)).join('') : emptyState('کاری ثبت نشده است', 'برای این فضای کاری هنوز کاری ایجاد نشده است.')
    const content = root.querySelector('[data-staff-content]')
    if (content) content.innerHTML = state.loading ? loading('در حال دریافت محتوا…') : state.content.length ? state.content.map(item => contentMarkup(item, workspace, state.busy)).join('') : emptyState('محتوایی ثبت نشده است', 'پس از ایجاد محتوا، گردش پیش‌نویس، بازبینی و انتشار اینجا پیگیری می‌شود.')
    renderGrants()
  }

  function renderGrants() {
    const target = root.querySelector('[data-staff-grants]')
    if (!target || !options.isAdmin) return
    if (state.adminLoading) { target.innerHTML = loading('در حال دریافت فهرست دسترسی‌ها…'); return }
    if (!state.grants.length) { target.innerHTML = emptyState('دسترسی تخصصی ثبت نشده است', 'مدیر سامانه هنوز به کاربری غیرمدیر فضای کاری اختصاص نداده است.'); return }
    target.innerHTML = `<div class="staff-grants">${state.grants.map(grant => {
      const profile = state.profiles.find(item => item.id === grant.user_id)
      return `<article class="staff-grant"><div><b>${esc(profile?.full_name || 'ثبت نشده')} · ${esc(workspaceLabel(grant.workspace))}</b><small>${esc(CAPABILITY_LABELS[grant.capability] || 'دسترسی ثبت‌شده')} · ${grant.revoked_at ? `ابطال: ${esc(safeDate(grant.revoked_at))}` : grant.expires_at ? `انقضا: ${esc(safeDate(grant.expires_at))}` : 'بدون انقضا'}</small></div>${grant.revoked_at ? '<span class="staff-pill">ابطال‌شده</span>' : `<button type="button" class="secondary-button" data-staff-action="revoke" data-id="${esc(grant.user_id)}" data-workspace="${esc(grant.workspace)}" ${state.busy ? 'disabled' : ''}>ابطال دسترسی</button>`}</article>`
    }).join('')}</div>`
  }

  function setBusy(value) {
    state.busy = value
    root.querySelectorAll('[data-staff-action]').forEach(button => { button.disabled = value })
    const refresh = root.querySelector('[data-staff-action="refresh"]')
    if (refresh) refresh.disabled = value || state.loading
  }

  async function loadAdminGrants() {
    if (!options.isAdmin) return
    state.adminLoading = true
    renderGrants()
    try {
      const [profilesResult, grantsResult] = await Promise.all([
        db.from('ls_profiles').select('id,full_name,role').order('full_name', { ascending: true }).limit(100),
        db.from('ls_workspace_grants_046').select('user_id,workspace,capability,expires_at,revoked_at,granted_at').order('granted_at', { ascending: false }).limit(200)
      ])
      if (profilesResult.error) throw profilesResult.error
      if (grantsResult.error) throw grantsResult.error
      if (!current()) return
      state.profiles = profilesResult.data || []
      state.grants = grantsResult.data || []
    } catch (error) {
      if (current()) notify(`دریافت فهرست دسترسی‌ها انجام نشد: ${friendlyError(error)}`, 'error')
    } finally {
      if (current()) { state.adminLoading = false; renderGrants() }
    }
  }

  async function reload() {
    const workspace = selectedWorkspace()
    if (!workspace) return
    const sequence = ++state.loadSequence
    state.loading = true
    state.error = ''
    renderData()
    try {
      if (!user?.id || typeof db?.rpc !== 'function') throw new Error('لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.')
      const taskQuery = db.from('ls_workspace_tasks_046').select('id,title,description,status,priority,assigned_to,due_at,created_at').eq('workspace', workspace.code).order('created_at', { ascending: false }).limit(50)
      const contentQuery = workspace.code === 'content_seo' ? db.from('ls_workspace_content_046').select('*').eq('workspace', workspace.code).order('updated_at', { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null })
      const [dashboardResult, tasksResult, contentResult] = await Promise.all([
        db.rpc(STAFF_RPCS.dashboard, { p_workspace: workspace.code, p_limit: PAGE_SIZE, p_offset: state.offset }),
        taskQuery,
        contentQuery
      ])
      if (dashboardResult.error) throw dashboardResult.error
      if (tasksResult.error) throw tasksResult.error
      if (contentResult.error) throw contentResult.error
      if (!current() || sequence !== state.loadSequence) return
      if (!dashboardResult.data || !Array.isArray(dashboardResult.data.items)) throw new Error('اطلاعات این فضای کاری معتبر دریافت نشد.')
      state.dashboard = dashboardResult.data
      state.tasks = tasksResult.data || []
      state.content = contentResult.data || []
    } catch (error) {
      if (!current() || sequence !== state.loadSequence) return
      state.dashboard = null
      state.tasks = []
      state.content = []
      state.error = error
    } finally {
      if (current() && sequence === state.loadSequence) { state.loading = false; renderData() }
    }
  }

  async function selectWorkspace(code) {
    if (!state.workspaces.some(workspace => workspace.code === code) || code === state.selected) return
    state.selected = code
    state.offset = 0
    renderShell()
    await Promise.all([reload(), loadAdminGrants()])
  }

  async function createTask() {
    const workspace = selectedWorkspace()
    if (!workspace || !can(workspace, 'operate')) return
    const values = await promptDialog('ایجاد کار تخصصی', [
      { name: 'title', label: 'عنوان کار', required: true, minlength: 3, maxlength: 200 },
      { name: 'description', label: 'شرح کار', type: 'textarea', maxlength: 4000 },
      { name: 'priority', label: 'اولویت', type: 'select', value: 'normal', options: Object.entries(PRIORITIES).map(([value, label]) => ({ value, label })) },
      { name: 'due', label: 'مهلت انجام (اختیاری، شمسی)', html: jpDateTime('', '', { name: 'due' }), hint: 'مهلت را با تاریخ و ساعت شمسی انتخاب کنید.' }
    ], { description: 'کار در همین فضای کاری ثبت و در سابقه اقدامات ثبت می‌شود.', confirmText: 'ثبت کار' })
    if (!values) return
    const due = values.due ? new Date(values.due).toISOString() : null
    if (values.due && (!due || new Date(due).getTime() <= Date.now())) { notify('مهلت باید زمان معتبر و در آینده باشد.', 'error'); return }
    setBusy(true)
    try {
      const { error } = await db.rpc(STAFF_RPCS.taskCreate, { p_workspace: workspace.code, p_title: values.title.trim(), p_description: values.description?.trim() || '', p_priority: values.priority || 'normal', p_due_at: due, p_related_type: 'none', p_related_id: null })
      if (error) throw error
      notify('کار تخصصی ثبت شد.')
      await reload()
    } catch (error) { notify(`ثبت کار انجام نشد: ${friendlyError(error)}`, 'error') }
    finally { setBusy(false) }
  }

  async function updateTask(id) {
    const task = state.tasks.find(item => item.id === id)
    const workspace = selectedWorkspace()
    if (!task || !workspace || !can(workspace, 'operate')) return
    const values = await promptDialog('ویرایش و ثبت یادداشت کار', [
      { name: 'status', label: 'وضعیت', type: 'select', value: task.status, options: Object.entries(TASK_STATUSES).map(([value, label]) => ({ value, label })) },
      { name: 'priority', label: 'اولویت', type: 'select', value: task.priority, options: Object.entries(PRIORITIES).map(([value, label]) => ({ value, label })) },
      { name: 'note', label: 'یادداشت سابقهٔ اقدام', type: 'textarea', maxlength: 1000 }
    ], { description: 'مسئول و مهلت فعلی بدون تغییر باقی می‌مانند.', confirmText: 'ذخیره تغییر' })
    if (!values) return
    if (values.status === task.status && values.priority === task.priority && !values.note.trim()) { notify('تغییری برای ثبت وارد نشده است.', 'warning'); return }
    setBusy(true)
    try {
      const { error } = await db.rpc(STAFF_RPCS.taskUpdate, { p_task: id, p_status: values.status, p_priority: values.priority, p_note: values.note.trim() || null })
      if (error) throw error
      notify('وضعیت کار و یادداشت آن ثبت شد.')
      await reload()
    } catch (error) { notify(`ویرایش کار انجام نشد: ${friendlyError(error)}`, 'error') }
    finally { setBusy(false) }
  }

  async function createContent() {
    const workspace = selectedWorkspace()
    if (workspace?.code !== 'content_seo' || !can(workspace, 'operate')) return
    const values = await promptDialog('ایجاد محتوای چندزبانه', [
      { name: 'locale', label: 'زبان محتوا', type: 'select', value: 'fa', options: Object.entries(LOCALES).map(([value, label]) => ({ value, label })) },
      { name: 'source_locale', label: 'زبان مبدأ', type: 'select', value: 'fa', options: Object.entries(LOCALES).map(([value, label]) => ({ value, label })) },
      { name: 'content_type', label: 'نوع محتوا', type: 'select', value: 'page', options: Object.entries(CONTENT_TYPES).map(([value, label]) => ({ value, label })) },
      { name: 'title', label: 'عنوان', required: true, minlength: 3, maxlength: 200 },
      { name: 'slug', label: 'نشانی یکتا', required: true, pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', maxlength: 160, placeholder: 'مثلاً راهنمای خرید فولاد' },
      { name: 'body', label: 'متن محتوا', type: 'textarea', required: true, minlength: 20, maxlength: 20000 },
      { name: 'seo_title', label: 'عنوان نمایش در جست‌وجو', minlength: 3, maxlength: 160 },
      { name: 'seo_description', label: 'توضیح نمایش در جست‌وجو', type: 'textarea', minlength: 10, maxlength: 320 }
    ], { description: 'محتوای جدید پیش‌نویس می‌شود و بدون بازبینی منتشر نخواهد شد.', confirmText: 'ثبت پیش‌نویس' })
    if (!values) return
    setBusy(true)
    try {
      const { error } = await db.rpc(STAFF_RPCS.contentCreate, { p_locale: values.locale, p_content_type: values.content_type, p_title: values.title.trim(), p_slug: values.slug.trim(), p_body: values.body.trim(), p_seo_title: values.seo_title?.trim() || null, p_seo_description: values.seo_description?.trim() || null, p_source_locale: values.source_locale })
      if (error) throw error
      notify('پیش‌نویس محتوا ثبت شد.')
      await reload()
    } catch (error) { notify(`ثبت محتوا انجام نشد: ${friendlyError(error)}`, 'error') }
    finally { setBusy(false) }
  }

  async function contentAction(action, id) {
    const workspace = selectedWorkspace()
    const content = state.content.find(item => item.id === id)
    if (workspace?.code !== 'content_seo' || !content) return
    if (action === 'content-submit' && !can(workspace, 'operate')) return
    if (['content-review', 'content-publish'].includes(action) && !can(workspace, 'approve')) return
    let params = { p_content: id }
    if (action === 'content-review') {
      const values = await promptDialog('بازبینی محتوای تجاری', [
        { name: 'decision', label: 'تصمیم', type: 'select', value: 'approve', options: [{ value: 'approve', label: 'تأیید' }, { value: 'reject', label: 'رد و بازگشت به پیش‌نویس' }] },
        { name: 'note', label: 'یادداشت بازبینی', type: 'textarea', required: true, minlength: 5, maxlength: 2000 },
        { name: 'translation_reviewed', label: 'بازبینی انسانی ترجمه', type: 'select', value: 'no', options: [{ value: 'yes', label: 'انجام شد و محتوای تجاری بررسی شد' }, { value: 'no', label: 'انجام نشده' }], hint: 'برای تأیید محتوای عربی یا ترکی، انتخاب «انجام شد» الزامی است.' }
      ], { description: `زبان محتوا: ${LOCALES[content.locale] || 'زبان ثبت‌شده'}. تصمیم و یادداشت در سابقهٔ اقدامات ثبت می‌شود.`, confirmText: 'ثبت تصمیم بازبینی' })
      if (!values) return
      params = { ...params, p_decision: values.decision, p_note: values.note.trim(), p_translation_reviewed: values.translation_reviewed === 'yes' }
    } else if (action === 'content-publish') {
      const translated = content.locale !== 'fa' && !content.translation_reviewed
      if (translated) { notify('انتشار بدون بازبینی انسانی ترجمه مجاز نیست.', 'error'); return }
      if (!await confirmDialog('انتشار محتوا', `محتوای «${content.title || content.name || 'بدون عنوان'}» پس از تأیید در زبان ${LOCALES[content.locale] || 'زبان ثبت‌شده'} منتشر می‌شود.`, { confirmText: 'انتشار محتوا' })) return
    }
    setBusy(true)
    try {
      const rpc = { 'content-submit': STAFF_RPCS.contentSubmit, 'content-review': STAFF_RPCS.contentReview, 'content-publish': STAFF_RPCS.contentPublish }[action]
      const { error } = await db.rpc(rpc, params)
      if (error) throw error
      notify('وضعیت محتوا به‌روزرسانی شد.')
      await reload()
    } catch (error) { notify(`عملیات محتوا انجام نشد: ${friendlyError(error)}`, 'error') }
    finally { setBusy(false) }
  }

  async function grantAccess() {
    if (!options.isAdmin) return
    const values = await promptDialog('اعطای دسترسی تخصصی', [
      { name: 'user', label: 'کاربر', type: 'select', required: true, options: state.profiles.map(profile => ({ value: profile.id, label: `${profile.full_name || 'ثبت نشده'} · ${ROLE_LABELS[profile.role] || 'کاربر'}` })) },
      { name: 'workspace', label: 'فضای کاری', type: 'select', required: true, options: WORKSPACE_CODES.map(code => ({ value: code, label: workspaceLabel(code) })) },
      { name: 'capability', label: 'سطح دسترسی', type: 'select', value: 'view', options: Object.entries(CAPABILITY_LABELS).map(([value, label]) => ({ value, label })) },
      { name: 'expires', label: 'تاریخ انقضا (اختیاری، شمسی)', html: jpDateTime('', '', { name: 'expires' }), hint: 'حداکثر پنج سال آینده.' },
      { name: 'note', label: 'یادداشت مدیر', type: 'textarea', maxlength: 500 }
    ], { description: 'این عملیات نقش عمومی کاربر را تغییر نمی‌دهد و در سابقهٔ اقدامات ثبت می‌شود.', confirmText: 'اعطای دسترسی' })
    if (!values) return
    const expires = values.expires ? new Date(values.expires).toISOString() : null
    if (values.expires && (!expires || new Date(expires).getTime() <= Date.now() || new Date(expires).getTime() > Date.now() + 5 * 366 * 86400000)) { notify('زمان انقضا باید معتبر و حداکثر پنج سال آینده باشد.', 'error'); return }
    setBusy(true)
    try {
      const { error } = await db.rpc(STAFF_RPCS.grant, { p_user: values.user, p_workspace: values.workspace, p_capability: values.capability, p_expires_at: expires, p_note: values.note?.trim() || null })
      if (error) throw error
      notify('دسترسی تخصصی اعطا و در سابقه ثبت شد.')
      await loadAdminGrants()
    } catch (error) { notify(`اعطای دسترسی انجام نشد: ${friendlyError(error)}`, 'error') }
    finally { setBusy(false) }
  }

  async function revokeAccess(id, workspace) {
    if (!options.isAdmin || !id || !WORKSPACE_CODES.includes(workspace)) return
    if (!await confirmDialog('ابطال دسترسی تخصصی', `دسترسی «${workspaceLabel(workspace)}» برای این کاربر لغو می‌شود؛ تاریخچه و سوابق اقدامات باقی می‌ماند.`, { confirmText: 'ابطال دسترسی' })) return
    setBusy(true)
    try {
      const { error } = await db.rpc(STAFF_RPCS.revoke, { p_user: id, p_workspace: workspace, p_note: 'ابطال از پنل مدیریت Workspace' })
      if (error) throw error
      notify('دسترسی تخصصی ابطال شد.')
      await loadAdminGrants()
    } catch (error) { notify(`ابطال دسترسی انجام نشد: ${friendlyError(error)}`, 'error') }
    finally { setBusy(false) }
  }

  root.addEventListener('click', async event => {
    const tab = event.target.closest('[data-staff-tab]')
    if (tab) { await selectWorkspace(tab.dataset.staffTab); return }
    const button = event.target.closest('[data-staff-action]')
    if (!button || button.disabled) return
    const action = button.dataset.staffAction
    if (action === 'refresh') await reload()
    else if (action === 'task-create') await createTask()
    else if (action === 'task-update') await updateTask(button.dataset.id)
    else if (action === 'content-create') await createContent()
    else if (['content-submit', 'content-review', 'content-publish'].includes(action)) await contentAction(action, button.dataset.id)
    else if (action === 'grant') await grantAccess()
    else if (action === 'revoke') await revokeAccess(button.dataset.id, button.dataset.workspace)
    else if (action === 'grants-refresh') await loadAdminGrants()
    else if (action === 'page-prev') { state.offset = Math.max(0, state.offset - PAGE_SIZE); await reload() }
    else if (action === 'page-next' && state.dashboard?.has_more) { state.offset += PAGE_SIZE; await reload() }
  })

  state.selected = state.workspaces[0].code
  renderShell()
  if (state.workspaces.length) void Promise.all([reload(), loadAdminGrants()])
  return {
    reload,
    destroy: () => { ++mountSequence; delete root.dataset.staffMount },
    getWorkspace: selectedWorkspace
  }
}
