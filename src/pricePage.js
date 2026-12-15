import { esc, faNumber, faDate, unitLabel, errorText, toast as kitToast } from './uiKit.js'
import { parsePriceRows, parseCatalogCsv } from './priceImport.js'
import { pageModel } from './pagination.js'
import { openSupplierAssistantModal, openDataCleanerModal, openAhanSyncModal, openMarkupModal } from './virtualStaffUi.js'
import { ensureMlCatalog, catalogFromPricePageRows } from './catalogSource.js'
import { canManageMarkup } from './priceMarkup.js'

const ICON_PATHS = {
  tag: '<path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9z"/><circle cx="8" cy="8" r="1.4"/>',
  upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 1.8"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6"/><path d="M20 4v7h-7"/>',
  check: '<path d="m5 12 5 5L19 7"/>',
  file: '<path d="M7 3.5h7l5 5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z"/><path d="M13.5 3.5V9H19M9 13h6M9 17h4"/>',
  alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17.2v.2"/>'
}
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`

const CSS = `
.pr-tabs{display:flex;gap:.4rem;flex-wrap:wrap;margin:0 0 .9rem}
.pr-tab{display:inline-flex;align-items:center;gap:.4rem;border:1px solid rgb(var(--mt-line));background:transparent;color:inherit;border-radius:999px;padding:.42rem .95rem;font-size:.78rem;cursor:pointer;transition:all .15s}
.pr-tab.is-active{background:var(--brand-primary,#0b6b4f);border-color:var(--brand-primary,#0b6b4f);color:#fff}
.pr-tab .icon{width:16px;height:16px}
.pr-grid{display:grid;gap:.8rem;grid-template-columns:1fr}
@media(min-width:1020px){.pr-grid{grid-template-columns:1.05fr .95fr}}
.pr-form{display:grid;gap:.6rem;grid-template-columns:repeat(2,minmax(0,1fr))}
.pr-form .pr-span{grid-column:1/-1}
.pr-field{display:grid;gap:.35rem;font-size:.7rem;font-weight:600;color:rgb(var(--mt-fg-2))}
.pr-field .mt-input,.pr-field .mt-select,.pr-field .mt-textarea{width:100%}
.pr-actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.25rem}
.pr-error{padding:.6rem .85rem;border-radius:.9rem;border:1px solid rgb(var(--mt-bad)/.35);background:rgb(var(--mt-bad)/.08);color:rgb(var(--mt-bad));font-size:.74rem;font-weight:600;display:flex;align-items:center;gap:.4rem}
.pr-hint{font-size:.7rem;opacity:.75;line-height:1.7;margin:.1rem 0 0}
.pr-code{direction:ltr;unicode-bidi:embed;font-size:.72rem;opacity:.8}
.pr-status{display:inline-flex;align-items:center;gap:.25rem;border-radius:999px;padding:.1rem .5rem;font-size:.66rem;border:1px solid rgb(var(--mt-line))}
.pr-status.ok{color:#0b6b4f;border-color:rgba(11,107,79,.35);background:rgba(11,107,79,.08)}
.pr-status.bad{color:#a1251b;border-color:rgba(161,37,27,.35);background:rgba(161,37,27,.08)}
.pr-num{direction:ltr;unicode-bidi:embed;font-weight:700;letter-spacing:.02em}
.pr-pager{display:flex;align-items:center;gap:.5rem;justify-content:center;margin-top:.7rem;font-size:.75rem}
.pr-note{font-size:.72rem;opacity:.8;border:1px dashed rgb(var(--mt-line));border-radius:.7rem;padding:.55rem .7rem;line-height:1.8}
.pr-importbox{display:grid;gap:.55rem;border:1px solid rgb(var(--mt-line));border-radius:.8rem;padding:.75rem}
.pr-progress{font-size:.72rem;color:var(--brand-primary,#0b6b4f)}
.pr-batch{margin-top:.7rem}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('pr-styles')) return
  const style = document.createElement('style')
  style.id = 'pr-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const say = (toast, message, tone = 'success') => { try { (toast || kitToast)(message, tone) } catch { kitToast(message, tone) } }
const rpc = async (db, fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message || 'rpc failed'); return data }
const errText = e => /دسترسی|ورود|مجاز|تعلق|پیدا|نامعتبر|قیمت|کالا|ردیف|خالی|کاتالوگ|فهرست/.test(String(e?.message || '')) ? String(e.message) : errorText(e)
const money = (value, currency) => value == null || value === '' ? 'ثبت نشده' : `${faNumber(value)} ${currency && currency !== 'IRR' ? esc(currency) : 'ریال'}`

export function mountPricePage(db, user, el, role, { toast } = {}) {
  if (!el) return
  ensureStyles()
  const canImportCatalog = ['office_agent', 'admin', 'super_admin'].includes(role)
  const S = {
    tab: 'import',
    busy: false,
    error: '',
    preview: null,
    source: '',
    note: '',
    catalog: { rows: [], total: 0, page: 1, size: 25, q: '', category: '' },
    cats: { tops: [], subs: [] },
    history: [],
    batch: null,
    catalogBusy: false,
    importBusy: false,
    importMsg: ''
  }

  const loadCategories = async () => {
    try { S.cats = await rpc(db, 'ls_price_categories_082') } catch (e) { S.cats = { tops: [], subs: [] } }
  }
  const loadCatalog = async () => {
    S.catalogBusy = true
    try {
      const result = await rpc(db, 'ls_price_catalog_082', {
        p_filters: {
          q: S.catalog.q || null,
          category: S.catalog.category || null,
          page: S.catalog.page,
          page_size: S.catalog.size
        }
      })
      S.catalog.rows = Array.isArray(result?.rows) ? result.rows : []
      S.catalog.total = Number(result?.total || 0)
      S.catalog.page = Number(result?.page || 1)
      S.error = ''
    } catch (e) { S.catalog.rows = []; S.catalog.total = 0; S.error = errText(e) } finally { S.catalogBusy = false }
  }
  const loadHistory = async () => {
    try { S.history = await rpc(db, 'ls_price_batches_082', { p_limit: 50 }) } catch (e) { S.history = []; S.error = S.error || errText(e) }
  }

  const previewRows = async () => {
    const text = el.querySelector('#prRows')?.value || ''
    const rows = parsePriceRows(text)
    if (!rows.length) { say(toast, 'ابتدا فهرست کد کالا و قیمت را وارد کنید.', 'error'); return }
    S.busy = true
    try {
      S.preview = await rpc(db, 'ls_price_preview_082', { p_rows: rows })
      S.error = ''
    } catch (e) { S.preview = null; S.error = errText(e); say(toast, S.error, 'error') } finally { S.busy = false; paint() }
  }

  const applyRows = async () => {
    if (!S.preview?.ok) return
    const text = el.querySelector('#prRows')?.value || ''
    const rows = parsePriceRows(text)
    S.busy = true
    try {
      const result = await rpc(db, 'ls_price_apply_082', {
        p_rows: rows,
        p_source: el.querySelector('#prSource')?.value?.trim() || 'ورود دستی',
        p_note: el.querySelector('#prNote')?.value?.trim() || null
      })
      say(toast, `${faNumber(result?.applied || rows.length)} قیمت روز ثبت شد.`)
      S.preview = null
      const rowsBox = el.querySelector('#prRows')
      if (rowsBox) rowsBox.value = ''
      const noteBox = el.querySelector('#prNote')
      if (noteBox) noteBox.value = ''
      await Promise.all([loadCatalog(), loadHistory()])
      S.tab = 'history'
    } catch (e) { S.error = errText(e); say(toast, S.error, 'error') } finally { S.busy = false; paint() }
  }

  const importBundledCatalog = async () => {
    S.importBusy = true
    S.importMsg = 'در حال خواندن فایل کاتالوگ…'
    paint()
    try {
      const response = await fetch('/data/ahan-catalog-clean.csv')
      if (!response.ok) throw new Error('فایل کاتالوگ در دسترس نیست.')
      const rows = parseCatalogCsv(await response.text())
      if (!rows.length) throw new Error('فایل کاتالوگ خالی است.')
      const chunkSize = 400
      let written = 0
      for (let start = 0; start < rows.length; start += chunkSize) {
        const chunk = rows.slice(start, start + chunkSize).map(({ line, ...rest }) => rest)
        const result = await rpc(db, 'ls_catalog_import_083', { p_rows: chunk })
        written += Number(result?.products || 0)
        S.importMsg = `ورود کاتالوگ: ${faNumber(Math.min(start + chunkSize, rows.length))} از ${faNumber(rows.length)} ردیف…`
        paint()
      }
      say(toast, `کاتالوگ با ${faNumber(written)} کالا به‌روز شد.`)
      S.importMsg = ''
      await Promise.all([loadCatalog(), loadCategories()])
      S.catalog.page = 1
      await loadCatalog()
    } catch (e) { S.importMsg = ''; S.error = errText(e); say(toast, S.error, 'error') } finally { S.importBusy = false; paint() }
  }

  const importCustomCatalog = async file => {
    S.importBusy = true
    S.importMsg = 'در حال خواندن فایل انتخابی…'
    paint()
    try {
      const rows = parseCatalogCsv(await file.text())
      if (!rows.length) throw new Error('فایل انتخابی ردیف کاتالوگ ندارد.')
      const chunkSize = 400
      let written = 0
      for (let start = 0; start < rows.length; start += chunkSize) {
        const chunk = rows.slice(start, start + chunkSize).map(({ line, ...rest }) => rest)
        const result = await rpc(db, 'ls_catalog_import_083', { p_rows: chunk })
        written += Number(result?.products || 0)
        S.importMsg = `ورود کاتالوگ: ${faNumber(Math.min(start + chunkSize, rows.length))} از ${faNumber(rows.length)} ردیف…`
        paint()
      }
      say(toast, `${faNumber(written)} کالا از فایل وارد شد.`)
      S.importMsg = ''
      await Promise.all([loadCatalog(), loadCategories()])
    } catch (e) { S.importMsg = ''; S.error = errText(e); say(toast, S.error, 'error') } finally { S.importBusy = false; paint() }
  }

  const openBatch = async id => {
    try {
      S.batch = await rpc(db, 'ls_price_batch_get_082', { p_id: id })
      paint()
      el.querySelector('#prBatch')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (e) { say(toast, errText(e), 'error') }
  }

  const unitName = unit => unitLabel(unit)

  const importTab = () => `
    <div class="pr-grid">
      <section class="mt-surface mt-panel">
        <div class="mt-panel-head"><div><h2>ورود گروهی قیمت روز</h2><p>هر ردیف یک کد کالا و قیمت جدید. می‌توانید از اکسل کپی کنید (ستون‌ها با تب یا کاما) یا فایل CSV بدهید.</p></div></div>
        <form id="prForm" class="pr-form">
          <label class="pr-field pr-span">فهرست قیمت‌ها<textarea class="mt-textarea" id="prRows" rows="8" placeholder="AH-0001, 450000&#10;DEMO-0001, 42000000&#10;AH-0002, 250000, USD" spellcheck="false"></textarea></label>
          <label class="pr-field">فایل CSV<input class="mt-input" type="file" id="prFile" accept=".csv,.txt,text/csv"></label>
          <label class="pr-field">منبع قیمت<input class="mt-input" id="prSource" maxlength="160" placeholder="مثلاً قیمت‌نامهٔ بورس کالا"></label>
          <label class="pr-field pr-span">یادداشت (اختیاری)<input class="mt-input" id="prNote" maxlength="500" placeholder="توضیح کوتاه برای تاریخچه"></label>
          <div class="pr-actions pr-span">
            <button class="mt-btn mt-btn--outline mt-btn--sm" type="submit" ${S.busy ? 'disabled' : ''}>${icon('search')} پیش‌نمایش و اعتبارسنجی</button>
            <button class="mt-btn mt-btn--sm" type="button" id="prApply" ${S.preview?.ok && !S.busy ? '' : 'disabled'}>${icon('check')} ثبت نهایی ${S.preview?.ok ? `(${faNumber(S.preview.ok_count)})` : ''}</button>
          </div>
        </form>
        <p class="pr-hint">اعتبارسنجی کامل است و ثبت «همه یا هیچ» انجام می‌شود: اگر یک ردیف ایراد داشته باشد هیچ قیمتی ذخیره نمی‌شود. قیمت قبلی همان کالا تا لحظهٔ ثبت قیمت جدید معتبر می‌ماند.</p>
      </section>
      <section class="mt-surface mt-panel">
        <div class="mt-panel-head"><div><h2>نتیجهٔ بررسی</h2><p>${S.preview ? `${faNumber(S.preview.ok_count)} ردیف سالم از ${faNumber(S.preview.total)} ردیف` : 'پس از پیش‌نمایش، وضعیت هر ردیف این‌جا می‌آید.'}</p></div></div>
        ${previewHtml()}
      </section>
    </div>`

  const previewHtml = () => {
    if (!S.preview) return `<p class="pr-note">فهرست را وارد کنید و «پیش‌نمایش و اعتبارسنجی» را بزنید. ردیف‌های ناسالم با دلیل مشخص می‌شوند.</p>`
    const rows = S.preview.rows || []
    return `<div class="mt-table-wrap"><table class="mt-table"><thead><tr><th>خط</th><th>کد کالا</th><th>نام کالا</th><th>قیمت</th><th>وضعیت</th></tr></thead><tbody>
      ${rows.map(row => `<tr><td>${faNumber(row.line)}</td><td class="pr-num">${esc(row.sku || '—')}</td><td>${esc(row.product_name || '—')}</td><td>${money(row.price, row.currency)}</td>
        <td>${row.status === 'ok' ? '<span class="pr-status ok">سالم</span>' : `<span class="pr-status bad">${esc(row.problem || 'ایراد')}</span>`}</td></tr>`).join('')}
    </tbody></table></div>`
  }

  const categoryOptions = () => {
    const tops = S.cats?.tops || []
    const subs = S.cats?.subs || []
    return `<option value="">همهٔ دسته‌ها</option>${tops.map(top => {
      const children = subs.filter(sub => sub.parent_id === top.id)
      return `<optgroup label="${esc(top.name)}"><option value="${esc(top.id)}" ${S.catalog.category === top.id ? 'selected' : ''}>همهٔ ${esc(top.name)}</option>${children.map(sub => `<option value="${esc(sub.id)}" ${S.catalog.category === sub.id ? 'selected' : ''}>${esc(sub.name)}</option>`).join('')}</optgroup>`
    }).join('')}`
  }

  const catalogTab = () => {
    const model = pageModel(S.catalog.total, S.catalog.page, S.catalog.size)
    return `
      ${canImportCatalog ? `<div class="pr-importbox" style="margin-bottom:.8rem">
        <div class="mt-panel-head" style="margin:0"><div><h2>ورود کاتالوگ مرجع</h2><p>فایل استاندارد متالینو (۳۱۲۹ کالا) یا فایل CSV خودتان با ستون‌های کد، دسته، زیردسته، نام، سایز، برند، مشخصات، شهر.</p></div></div>
        <div class="pr-actions">
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" id="prBundled" ${S.importBusy ? 'disabled' : ''}>${icon('file')} بارگذاری کاتالوگ کامل متالینو</button>
          <label class="mt-btn mt-btn--outline mt-btn--sm" style="cursor:pointer">${icon('upload')} فایل CSV دیگر<input type="file" id="prCatFile" accept=".csv,.txt,text/csv" hidden></label>
        </div>
        ${S.importMsg ? `<span class="pr-progress">${esc(S.importMsg)}</span>` : ''}
      </div>` : ''}
      <section class="mt-surface mt-panel">
        <div class="mt-panel-head"><div><h2>کاتالوگ و آخرین قیمت</h2><p>جست‌وجو با نام، کد کالا، برند یا مشخصات؛ قیمت معتبر همان لحظه نمایش داده می‌شود.</p></div></div>
        <form id="prCatalogFilter" class="pr-form" style="margin-bottom:.6rem">
          <label class="pr-field">جست‌وجو<input class="mt-input" name="q" value="${esc(S.catalog.q)}" placeholder="نام کالا، کد یا برند"></label>
          <label class="pr-field">دسته<select class="mt-select" name="category">${categoryOptions()}</select></label>
          <div class="pr-actions pr-span">
            <button class="mt-btn mt-btn--sm" type="submit">${icon('search')} جست‌وجو</button>
            <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-refresh-catalog>${icon('refresh')} تازه‌سازی</button>
          </div>
        </form>
        <div class="mt-table-wrap"><table class="mt-table"><thead><tr><th>کالا</th><th>دسته</th><th>برند</th><th>واحد</th><th>آخرین قیمت</th><th>از تاریخ</th></tr></thead><tbody>
          ${S.catalogBusy ? '<tr><td colspan="6">در حال دریافت…</td></tr>' : (S.catalog.rows.map(row => `<tr>
            <td><b>${esc(row.name)}</b><br><span class="pr-code">${esc(row.sku)}</span></td>
            <td>${esc(row.category || '—')}</td><td>${esc(row.brand || '—')}</td>
            <td>${esc(unitName(row.unit))}</td><td class="pr-num">${money(row.price, row.currency)}</td>
            <td>${row.price_from ? esc(faDate(row.price_from)) : '—'}</td></tr>`).join('') || '<tr><td colspan="6">کالایی با این مشخصات پیدا نشد.</td></tr>')}
        </tbody></table></div>
        <div class="pr-pager">
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-page="${model.page - 1}" ${model.hasPrev ? '' : 'disabled'}>قبلی</button>
          <span>${faNumber(model.from)} تا ${faNumber(model.to)} از ${faNumber(model.count)}</span>
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-page="${model.page + 1}" ${model.hasNext ? '' : 'disabled'}>بعدی</button>
        </div>
      </section>`
  }

  const historyTab = () => `
    <section class="mt-surface mt-panel">
      <div class="mt-panel-head"><div><h2>تاریخچهٔ ورود قیمت</h2><p>هر ثبت، منبع و تعداد ردیف‌هایش برای پیگیری نگه داشته می‌شود.</p></div>
      <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-refresh-history>${icon('refresh')} تازه‌سازی</button></div>
      <div class="mt-table-wrap"><table class="mt-table"><thead><tr><th>منبع</th><th>زمان ثبت</th><th>ردیف</th><th>ثبت‌کننده</th><th>یادداشت</th><th></th></tr></thead><tbody>
        ${S.history.map(batch => `<tr>
          <td><b>${esc(batch.source || 'ورود دستی')}</b></td><td>${esc(faDate(batch.created_at))}</td>
          <td>${faNumber(batch.created_count)}</td><td>${esc(batch.creator_name || '—')}</td><td>${esc(batch.note || '—')}</td>
          <td><button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-batch="${esc(batch.id)}">جزئیات</button></td></tr>`).join('') || '<tr><td colspan="6">هنوز دستهٔ قیمتی ثبت نشده است.</td></tr>'}
      </tbody></table></div>
      ${batchHtml()}
    </section>`

  const batchHtml = () => {
    if (!S.batch) return ''
    const b = S.batch.batch || {}
    const rows = S.batch.rows || []
    return `<div class="pr-batch" id="prBatch">
      <div class="mt-panel-head"><div><h2>${esc(b.source || 'دستهٔ قیمت')}</h2><p>${esc(faDate(b.created_at))} · ${faNumber(b.created_count)} ردیف · ${esc(b.creator_name || '—')}${b.note ? ` · ${esc(b.note)}` : ''}</p></div>
      <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-close-batch>بستن</button></div>
      <div class="mt-table-wrap"><table class="mt-table"><thead><tr><th>خط</th><th>کد کالا</th><th>کالا</th><th>قیمت</th><th>وضعیت</th></tr></thead><tbody>
        ${rows.map(row => `<tr><td>${faNumber(row.line)}</td><td class="pr-num">${esc(row.sku || '—')}</td><td>${esc(row.product_name || '—')}</td><td>${money(row.price, row.currency)}</td><td><span class="pr-status ${row.status === 'ok' ? 'ok' : 'bad'}">${row.status === 'ok' ? 'ثبت‌شده' : esc(row.problem || 'خطا')}</span></td></tr>`).join('')}
      </tbody></table></div>
    </div>`
  }

  const tabs = [
    { key: 'import', label: 'ورود قیمت', icon: 'upload' },
    { key: 'catalog', label: 'کاتالوگ و قیمت‌ها', icon: 'tag' },
    { key: 'history', label: 'تاریخچه', icon: 'clock' }
  ]

  const paint = () => {
    el.innerHTML = `<div class="mt-page">
      <header class="mt-pagehead">
        <div>
          <span class="mt-eyebrow">کالا و فروش</span>
          <h1>قیمت روز</h1>
          <p>قیمت‌های روز را گروهی وارد کنید، پیش از ثبت همه را ببینید، آخرین قیمت کاتالوگ را جست‌وجو کنید و تاریخچهٔ هر ورود را مرور کنید.</p>
        </div>
        <div class="mt-pagehead-actions">
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-refresh-all>${icon('refresh')} تازه‌سازی</button>
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-open-supplier>خواندن فایل قیمت تأمین‌کننده</button>
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-open-cleaner>تمیزکار داده و قیمت</button>
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-open-ahan>همگام‌ساز ساعت‌به‌ساعت قیمت</button>
          ${canManageMarkup(role) ? '<button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-open-markup>درصد مدیریت</button>' : ''}
        </div>
      </header>
      ${S.error ? `<div class="pr-error" role="alert" style="margin-bottom:.7rem">${icon('alert')} ${esc(S.error)}</div>` : ''}
      <div class="pr-tabs" role="tablist">
        ${tabs.map(tab => `<button class="pr-tab ${S.tab === tab.key ? 'is-active' : ''}" type="button" role="tab" aria-selected="${S.tab === tab.key}" data-tab="${tab.key}">${icon(tab.icon)} ${tab.label}</button>`).join('')}
      </div>
      ${S.tab === 'import' ? importTab() : S.tab === 'catalog' ? catalogTab() : historyTab()}
    </div>`

    el.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', () => { S.tab = btn.dataset.tab; S.error = ''; paint() }))
    el.querySelector('[data-refresh-all]')?.addEventListener('click', async () => {
      await Promise.all([loadCategories(), loadCatalog(), loadHistory()])
      paint(); say(toast, 'اطلاعات تازه شد.')
    })
    const staffCatalog = async () => { const list = await ensureMlCatalog(); return list.length ? list : catalogFromPricePageRows(S.catalog?.rows || []) }
    el.querySelector('[data-open-supplier]')?.addEventListener('click', async () => openSupplierAssistantModal({ role, storage: localStorage, catalog: await staffCatalog(), toast, onChange: () => paint() }))
    el.querySelector('[data-open-cleaner]')?.addEventListener('click', async () => openDataCleanerModal({ role, storage: localStorage, catalog: await staffCatalog(), toast, onChange: () => paint() }))
    el.querySelector('[data-open-ahan]')?.addEventListener('click', async () => openAhanSyncModal({ role, storage: localStorage, catalog: await staffCatalog(), toast, onChange: () => paint() }))
    el.querySelector('[data-open-markup]')?.addEventListener('click', async () => openMarkupModal({ role, storage: localStorage, toast, onChange: () => paint() }))
    el.querySelector('#prForm')?.addEventListener('submit', event => { event.preventDefault(); previewRows() })
    el.querySelector('#prFile')?.addEventListener('change', async event => {
      const file = event.target.files?.[0]
      if (!file) return
      const text = await file.text()
      const box = el.querySelector('#prRows')
      if (box) box.value = text
      const source = el.querySelector('#prSource')
      if (source && !source.value) source.value = file.name
      S.preview = null
    })
    el.querySelector('#prApply')?.addEventListener('click', applyRows)
    el.querySelector('#prCatalogFilter')?.addEventListener('submit', async event => {
      event.preventDefault()
      const fd = new FormData(event.currentTarget)
      S.catalog.q = String(fd.get('q') || '').trim()
      S.catalog.category = String(fd.get('category') || '')
      S.catalog.page = 1
      await loadCatalog(); paint()
    })
    el.querySelector('[data-refresh-catalog]')?.addEventListener('click', async () => { await loadCatalog(); paint() })
    el.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', async () => {
      const page = Number(btn.dataset.page)
      if (!Number.isFinite(page) || page < 1) return
      S.catalog.page = page
      await loadCatalog(); paint()
    }))
    el.querySelector('#prBundled')?.addEventListener('click', importBundledCatalog)
    el.querySelector('#prCatFile')?.addEventListener('change', event => {
      const file = event.target.files?.[0]
      if (file) importCustomCatalog(file)
    })
    el.querySelector('[data-refresh-history]')?.addEventListener('click', async () => { await loadHistory(); paint() })
    el.querySelectorAll('[data-batch]').forEach(btn => btn.addEventListener('click', () => openBatch(btn.dataset.batch)))
    el.querySelector('[data-close-batch]')?.addEventListener('click', () => { S.batch = null; paint() })
  }

  paint()
  Promise.all([loadCategories(), loadCatalog(), loadHistory()]).then(paint).catch(() => {})
  return { refresh: async () => { await Promise.all([loadCategories(), loadCatalog(), loadHistory()]); paint() } }
}
