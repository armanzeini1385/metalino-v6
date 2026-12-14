import { esc, faNumber, faDate, loading, confirmDialog, toast as kitToast, errorText } from './uiKit.js'

const STATUS = { preparing: 'در حال آماده‌سازی', ready: 'آمادهٔ ارسال', shipped: 'ارسال‌شده', delivered: 'تحویل‌شده', cancelled: 'ابطال‌شده' }
const TONE = { preparing: 'warning', ready: 'primary', shipped: 'neutral', delivered: 'primary', cancelled: 'danger' }

const ICON_PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6"/><path d="M20 4v7h-7"/>',
  truck: '<path d="M3 7h10v9H3z"/><path d="M13 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
  check: '<path d="m5 12 5 5L19 7"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 1.8"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  box: '<path d="m12 3 9 4.5v9L12 21l-9-4.5v-9z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
  doc: '<path d="M7 3.5h7l5 5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z"/><path d="M13.5 3.5V9H19M9 13h6M9 17h4"/>'
}
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`

const CSS = `
.wh-kpis{display:grid;gap:.75rem;grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:980px){.wh-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}}
.wh-grid{display:grid;gap:.8rem;grid-template-columns:1fr}
@media(min-width:1020px){.wh-grid{grid-template-columns:1.25fr .95fr}}
.wh-info{display:grid;gap:.45rem;grid-template-columns:repeat(2,minmax(0,1fr));font-size:.76rem}
.wh-info>div{display:grid;gap:.1rem;padding:.5rem .7rem;border:1px solid rgb(var(--mt-line));border-radius:.7rem}
.wh-info span{font-size:.66rem;opacity:.7}
.wh-events{list-style:none;margin:.2rem 0 0;padding:0;display:grid;gap:.4rem}
.wh-events li{display:grid;grid-template-columns:auto 1fr;gap:.55rem;align-items:start;padding:.45rem .6rem;border:1px solid rgb(var(--mt-line));border-radius:.7rem;font-size:.74rem}
.wh-events li::before{content:"";width:.5rem;height:.5rem;border-radius:50%;background:var(--brand-primary,#0b6b4f);margin-top:.3rem}
.wh-num{direction:ltr;unicode-bidi:embed;font-weight:700;letter-spacing:.02em}
.wh-form{display:grid;gap:.6rem;grid-template-columns:repeat(2,minmax(0,1fr))}
.wh-form .wh-span{grid-column:1/-1}
.wh-money{white-space:nowrap}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('wh-styles')) return
  const style = document.createElement('style')
  style.id = 'wh-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const say = (toast, message, tone = 'success') => { try { (toast || kitToast)(message, tone) } catch { kitToast(message, tone) } }
const rpc = async (db, fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message || 'rpc failed'); return data }
const errText = e => /دسترسی|ورود|نامعتبر|یافت نشد|سفارش|وضعیت|مجاز|تحویل|ابطال|آماده‌سازی|ارسال/.test(String(e?.message || '')) ? String(e.message) : errorText(e)
const digits = v => String(v ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const num = v => { const n = Number(digits(v).replace(/[,٬\s]/g, '')); return Number.isFinite(n) ? n : 0 }
const money = v => v == null ? '—' : `${faNumber(v)} ریال`

export function mountWarehousePage(db, user, el, role, { toast } = {}) {
  if (!el) return
  ensureStyles()
  const canEdit = ['warehouse_agent', 'office_agent', 'admin', 'super_admin'].includes(role)
  const isManager = ['admin', 'super_admin', 'sales_manager'].includes(role)
  const S = { rows: null, detail: null, busy: false, error: '', filters: { status: '', q: '' } }

  const load = async () => {
    S.busy = true
    try {
      const r = await rpc(db, 'ls_sales_orders_list_081', {
        p_filters: { status: S.filters.status || null, q: S.filters.q || null }
      })
      S.rows = Array.isArray(r) ? r : []
      S.error = ''
    } catch (e) { S.rows = []; S.error = errText(e) } finally { S.busy = false }
  }

  const openDetail = async id => {
    try {
      const r = await rpc(db, 'ls_sales_order_get_081', { p_id: id })
      S.detail = r || null
      paint()
      el.querySelector('#whDetail')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (e) { say(toast, errText(e), 'error') }
  }

  const kpis = () => {
    const rows = Array.isArray(S.rows) ? S.rows : []
    const count = s => rows.filter(r => r.status === s).length
    const cards = [
      { label: 'در حال آماده‌سازی', value: faNumber(count('preparing')), hint: 'در انتظار بسته‌بندی و بارگیری', icon: 'box', tone: 'warning' },
      { label: 'آمادهٔ ارسال', value: faNumber(count('ready')), hint: 'منتظر تخصیص راننده', icon: 'truck', tone: 'primary' },
      { label: 'ارسال‌شده', value: faNumber(count('shipped')), hint: 'در مسیر مشتری', icon: 'clock' },
      { label: 'تحویل‌شده', value: faNumber(count('delivered')), hint: 'سند تحویل ثبت شده', icon: 'check', tone: 'primary' }
    ]
    return `<div class="wh-kpis">${cards.map(c => `<article class="mt-surface mt-stat mt-lift">
      <div class="mt-stat-top"><span class="mt-stat-label">${c.label}</span><span class="mt-stat-icon${c.tone ? ` mt-stat-icon--${c.tone}` : ''}">${icon(c.icon)}</span></div>
      <b class="mt-stat-value mt-num">${esc(c.value)}</b><span class="mt-stat-hint">${c.hint}</span>
    </article>`).join('')}</div>`
  }

  const filtersHtml = () => `<form id="whFilterForm" class="mt-head-tools" style="flex:1 1 auto;min-width:0;margin:0">
    <label class="mt-searchbox">${icon('search')}<input type="search" name="q" maxlength="80" value="${esc(S.filters.q)}" placeholder="شمارهٔ سفارش، پیش‌فاکتور، نام مشتری، پلاک…" aria-label="جست‌وجوی سفارش"></label>
    <select class="mt-select" name="status" aria-label="وضعیت"><option value="">همهٔ وضعیت‌ها</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${S.filters.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <button class="mt-btn mt-btn--primary mt-btn--sm" type="submit">${icon('check')} اعمال</button>
  </form>`

  const listHtml = () => {
    if (S.rows === null) return `<section class="mt-surface mt-panel">${loading('در حال دریافت سفارش‌ها…')}</section>`
    if (S.error) return `<section class="mt-surface mt-panel"><p class="crm-error" role="alert">${esc(S.error)}</p></section>`
    const rows = S.rows
    if (!rows.length) return `<section class="mt-surface mt-panel"><div class="mt-empty" style="padding:2.4rem 1rem"><b>سفارشی با این فیلترها نیست</b><span>سفارش‌ها پس از تأیید مالی و پرداخت پیش‌فاکتور، از صفحهٔ پیش‌فاکتورها ثبت می‌شوند.</span></div></section>`
    return `<section class="mt-surface mt-panel">
      <div class="mt-panel-head"><div><h2>فهرست سفارش‌ها</h2><p>آماده‌سازی، بارگیری، باسکول و سند تحویل در یک مسیر.</p></div><span class="mt-badge mt-badge--neutral">${icon('truck')} ${faNumber(rows.length)} سفارش</span></div>
      ${filtersHtml()}
      <div class="mt-table-wrap"><table class="mt-table" style="min-width:56rem">
        <thead><tr><th>شمارهٔ سفارش</th><th>مشتری</th><th>پیش‌فاکتور</th><th>وضعیت</th><th>مبلغ</th><th>پلاک / محل</th><th>آخرین تغییر</th><th></th></tr></thead>
        <tbody>${rows.map(r => `<tr>
          <td><b class="wh-num">${esc(r.order_number)}</b><small>${faNumber(r.items_count)} ردیف</small></td>
          <td><b>${esc(r.customer_name)}</b><small>${esc(r.customer_company || r.customer_phone || '—')}</small></td>
          <td>${r.preinvoice_number ? `<span class="wh-num">${esc(r.preinvoice_number)}</span>` : '—'}</td>
          <td><span class="mt-badge mt-badge--${TONE[r.status] || 'neutral'}">${esc(STATUS[r.status] || r.status)}</span></td>
          <td class="wh-money"><b>${money(r.total)}</b></td>
          <td>${esc(r.plate || '—')}${r.location ? `<small>${esc(r.location)}</small>` : ''}</td>
          <td><small>${esc(faDate(r.updated_at))}</small></td>
          <td><button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-open="${esc(r.id)}">جزئیات</button></td>
        </tr>`).join('')}</tbody>
      </table></div>
    </section>`
  }

  const eventsHtml = events => `<ul class="wh-events">${(events || []).map(e => `<li><div><b>${esc(STATUS[e.status] || e.status || 'به‌روزرسانی')}</b>${e.note ? ` — ${esc(e.note)}` : ''}<br><small>${esc(e.actor_name || '—')} · ${esc(faDate(e.created_at))}</small></div></li>`).join('') || '<li><div>رویدادی ثبت نشده است.</div></li>'}</ul>`

  const actionsHtml = o => {
    if (!canEdit || ['delivered', 'cancelled'].includes(o.status)) return ''
    if (o.status === 'preparing') return `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-move="ready">${icon('box')} آماده شد</button>`
    if (o.status === 'ready') return `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-move="shipped">${icon('truck')} ثبت ارسال</button>`
    if (o.status === 'shipped') return `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-move="delivered">${icon('check')} ثبت تحویل</button>`
    return ''
  }

  const detailHtml = () => {
    if (!S.detail) return ''
    const o = S.detail.order || {}
    const items = Array.isArray(o.items) ? o.items : []
    return `<section class="mt-surface mt-panel" id="whDetail">
      <div class="mt-panel-head">
        <div>
          <h2 style="display:flex;align-items:center;gap:.5rem;flex-wrap:wrap"><span class="wh-num">${esc(o.order_number)}</span> <span class="mt-badge mt-badge--${TONE[o.status] || 'neutral'}">${esc(STATUS[o.status] || o.status)}</span></h2>
          <p>${esc(o.customer_name)}${o.customer_company ? ` · ${esc(o.customer_company)}` : ''} · ${esc(o.customer_phone || '—')}${o.preinvoice_number ? ` · پیش‌فاکتور ${esc(o.preinvoice_number)}` : ''}</p>
        </div>
        <div class="mt-head-tools">
          ${actionsHtml(o)}
          ${isManager && !['delivered', 'cancelled', 'shipped'].includes(o.status) ? `<button class="mt-btn mt-btn--danger mt-btn--sm" type="button" data-cancel-order="${esc(o.id)}">ابطال</button>` : ''}
          <button class="mt-icon-btn" type="button" data-close-detail aria-label="بستن">${icon('close')}</button>
        </div>
      </div>
      <div class="wh-info">
        <div><span>مبلغ سفارش</span><b>${money(o.total)}</b></div>
        <div><span>وضعیت پرداخت پیش‌فاکتور</span><b>${esc(o.payment_status === 'paid' ? 'پرداخت‌شده' : o.payment_status === 'partial' ? 'پرداخت جزئی' : 'پرداخت‌نشده')}</b></div>
        <div><span>محل بارگیری</span><b>${esc(o.location || '—')}</b></div>
        <div><span>راننده</span><b>${esc(o.driver_name || '—')}${o.driver_phone ? ` · <span dir="ltr">${esc(o.driver_phone)}</span>` : ''}</b></div>
        <div><span>پلاک</span><b>${esc(o.plate || '—')}</b></div>
        <div><span>مرجع باسکول</span><b dir="ltr">${esc(o.weighbridge_ref || '—')}</b></div>
        <div><span>سند تحویل</span><b dir="ltr">${esc(o.delivery_doc_ref || '—')}</b></div>
        <div><span>زمان ارسال</span><b>${o.shipped_at ? esc(faDate(o.shipped_at)) : '—'}</b></div>
      </div>
      <div class="wh-grid" style="margin-top:.8rem">
        <div>
          <div class="mt-table-wrap"><table class="mt-table"><thead><tr><th>کالا</th><th>واحد</th><th>مقدار</th><th>قیمت واحد</th><th>جمع</th></tr></thead><tbody>
            ${items.map(it => `<tr><td><b>${esc(it.name)}</b></td><td>${esc(it.unit || '—')}</td><td>${faNumber(it.qty)}</td><td>${money(it.unit_price)}</td><td><b>${money(it.line_total)}</b></td></tr>`).join('') || '<tr><td colspan="5">ردیفی ثبت نشده است.</td></tr>'}
          </tbody></table></div>
          ${o.notes ? `<p class="crm-note" style="margin-top:.6rem">یادداشت پیش‌فاکتور: ${esc(o.notes)}</p>` : ''}
          ${o.loading_note ? `<p class="crm-note">یادداشت بارگیری: ${esc(o.loading_note)}</p>` : ''}
        </div>
        <div class="mt-soft" style="padding:.8rem">
          <h3 style="font-size:.88rem;margin:.1rem 0 .4rem">مسیر سفارش</h3>
          ${eventsHtml(S.detail.events)}
        </div>
      </div>
      ${canEdit && !['delivered', 'cancelled'].includes(o.status) ? `<form id="whInfoForm" class="wh-form" style="margin-top:.8rem">
        <div class="mt-panel-head wh-span" style="margin-bottom:0"><div><h3 style="font-size:.9rem;margin:0">اطلاعات بارگیری و تحویل</h3><p>این اطلاعات همراه سفارش ذخیره می‌شود و در سند تحویل استفاده خواهد شد.</p></div></div>
        <label class="crm-field">محل بارگیری<input class="mt-input" name="location" maxlength="200" value="${esc(o.location || '')}"></label>
        <label class="crm-field">نام راننده<input class="mt-input" name="driver_name" maxlength="120" value="${esc(o.driver_name || '')}"></label>
        <label class="crm-field">تلفن راننده<input class="mt-input" name="driver_phone" inputmode="tel" dir="ltr" maxlength="20" value="${esc(o.driver_phone || '')}"></label>
        <label class="crm-field">پلاک خودرو<input class="mt-input" name="plate" maxlength="40" value="${esc(o.plate || '')}"></label>
        <label class="crm-field">مرجع باسکول<input class="mt-input" name="weighbridge_ref" maxlength="80" dir="ltr" value="${esc(o.weighbridge_ref || '')}"></label>
        <label class="crm-field">شمارهٔ سند تحویل<input class="mt-input" name="delivery_doc_ref" maxlength="80" dir="ltr" value="${esc(o.delivery_doc_ref || '')}"></label>
        <label class="crm-field wh-span">یادداشت بارگیری<textarea class="mt-textarea" name="loading_note" rows="2" maxlength="1000">${esc(o.loading_note || '')}</textarea></label>
        <div class="crm-form-actions wh-span"><button class="mt-btn mt-btn--outline mt-btn--sm" type="submit">${icon('check')} ذخیرهٔ اطلاعات</button></div>
      </form>` : ''}
    </section>`
  }

  const paint = () => {
    el.innerHTML = `<div class="mt-page">
      <header class="mt-pagehead">
        <div>
          <span class="mt-eyebrow">فروش و تحویل</span>
          <h1>سفارش‌ها و انبار</h1>
          <p>هر پیش‌فاکتور تأییدشده و پرداخت‌شده به یک سفارش تبدیل می‌شود: آماده‌سازی، بارگیری با راننده و پلاک، باسکول و سند تحویل.</p>
        </div>
        <div class="mt-pagehead-actions">
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-refresh>${icon('refresh')} تازه‌سازی</button>
        </div>
      </header>
      ${kpis()}
      ${detailHtml()}
      ${listHtml()}
    </div>`

    el.querySelector('[data-refresh]')?.addEventListener('click', async () => { await load(); paint(); say(toast, 'فهرست تازه شد.') })
    el.querySelector('#whFilterForm')?.addEventListener('submit', async event => {
      event.preventDefault()
      const fd = new FormData(event.currentTarget)
      S.filters = { q: String(fd.get('q') || '').trim(), status: String(fd.get('status') || '') }
      await load(); paint()
    })
    el.querySelectorAll('#whFilterForm select').forEach(sel => sel.addEventListener('change', () => el.querySelector('#whFilterForm')?.requestSubmit()))
    el.querySelectorAll('[data-open]').forEach(btn => btn.addEventListener('click', () => openDetail(btn.dataset.open)))
    el.querySelectorAll('[data-close-detail]').forEach(btn => btn.addEventListener('click', () => { S.detail = null; paint() }))
    el.querySelectorAll('[data-move]').forEach(btn => btn.addEventListener('click', async () => {
      const next = btn.dataset.move
      const label = STATUS[next] || next
      if (!await confirmDialog(`ثبت ${label}`, `وضعیت سفارش به «${label}» تغییر کند؟`, { confirmText: 'تأیید', danger: false })) return
      try {
        await rpc(db, 'ls_sales_order_update_081', { p_id: S.detail.order.id, p_status: next, p_payload: {} })
        await load(); await openDetail(S.detail.order.id)
        say(toast, `وضعیت سفارش به «${label}» تغییر کرد.`)
      } catch (e) { say(toast, errText(e), 'error') }
    }))
    el.querySelectorAll('[data-cancel-order]').forEach(btn => btn.addEventListener('click', async () => {
      if (!await confirmDialog('ابطال سفارش', 'این سفارش ابطال شود؟ رکورد حذف نمی‌شود.', { confirmText: 'ابطال' })) return
      try {
        await rpc(db, 'ls_sales_order_update_081', { p_id: btn.dataset.cancelOrder, p_status: 'cancelled', p_payload: {} })
        await load(); await openDetail(btn.dataset.cancelOrder)
        say(toast, 'سفارش ابطال شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    }))
    el.querySelector('#whInfoForm')?.addEventListener('submit', async event => {
      event.preventDefault()
      const fd = new FormData(event.currentTarget)
      const payload = {
        location: String(fd.get('location') || '').trim() || null,
        driver_name: String(fd.get('driver_name') || '').trim() || null,
        driver_phone: digits(String(fd.get('driver_phone') || '')).replace(/[^0-9+]/g, '') || null,
        plate: String(fd.get('plate') || '').trim() || null,
        weighbridge_ref: String(fd.get('weighbridge_ref') || '').trim() || null,
        delivery_doc_ref: String(fd.get('delivery_doc_ref') || '').trim() || null,
        loading_note: String(fd.get('loading_note') || '').trim() || null
      }
      try {
        await rpc(db, 'ls_sales_order_update_081', { p_id: S.detail.order.id, p_status: null, p_payload: payload })
        await load(); await openDetail(S.detail.order.id)
        say(toast, 'اطلاعات سفارش ذخیره شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    })
  }

  el.innerHTML = `<div class="mt-page"><section class="mt-surface mt-panel">${loading('در حال آماده‌سازی انبار…')}</section></div>`
  load().then(async () => {
    paint()
    let pending = null
    try { pending = sessionStorage.getItem('mt_wh_open'); if (pending) sessionStorage.removeItem('mt_wh_open') } catch { /* ignore */ }
    if (pending) await openDetail(pending)
  })
}
