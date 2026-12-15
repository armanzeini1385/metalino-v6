import { MARKET_INDEX } from './marketIndex.js'
import { sectionLoaderHtml } from './loaders.js'
import { openAddToCartModal, openGuestInquiryModal, mountGuestCartBar } from './guestFlowUi.js'
import { resolveBasePrice } from './basePrices.js'
import { applyMarkup, loadMarkup } from './priceMarkup.js'
import { openBuyerGuideModal } from './virtualStaffUi.js'
import { catalogFromWindow } from './catalogSource.js'

const fa = s => String(s).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '٬')
const money = n => fa(fmt(Math.round(n)))
const norm = s => String(s || '').replace(/[يك]/g, m => m === 'ي' ? 'ی' : 'ک').replace(/\s+/g, ' ').trim().toLowerCase()
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const asset = (path) => new URL(path, document.baseURI).href

const scaleIcon = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v18M7 21h10M5 7h14M5 7l-2.5 6a3 3 0 0 0 5 0L5 7ZM19 7l-2.5 6a3 3 0 0 0 5 0L19 7Z"/></svg>'
const heartIcon = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20.5S3.5 15.5 3.5 9.5a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2c0 6-8.5 11-8.5 11Z"/></svg>'
const factoryIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21V8l6 4V8l6 4V4h6v17H3Z"/></svg>'
const calendarIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>'
const openIcon = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/></svg>'
const chevIcon = '<svg class="chev" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 6-6 6 6 6"/></svg>'
const closeSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>'

export const FACTORY_PAGE = 5

const ms = {
  data: null,
  loading: null,
  loadError: null,
  cat: undefined,
  group: null,
  factory: '',
  size: '',
  q: '',
  vat: false,
  view: 'list',
  tab: 'factory',
  blocks: 6,
  visible: 60,
  preview: 0,
  favs: new Set(),
  cmp: new Set(),
  inquiries: new Set(),
  groupLimits: new Map(),
  pending: null
}

let loadPromise = null
let ui = null
let rowById = {}
let rowIndexMap = null
let docCleanup = []

function ensureData() {
  if (window.ML_DATA) {
    ms.data = window.ML_DATA
    return Promise.resolve(ms.data)
  }
  if (!loadPromise) {
    loadPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = asset('./data/metalino-products.js')
      s.async = true
      s.onload = () => window.ML_DATA ? resolve(window.ML_DATA) : reject(new Error('دادهٔ بازار بارگذاری نشد'))
      s.onerror = () => reject(new Error('فایل دادهٔ بازار در دسترس نیست'))
      document.head.appendChild(s)
    })
  }
  return loadPromise.then(data => {
    ms.data = data
    rowIndexMap = null
    return data
  })
}

function rowIndexOf(p) {
  if (!rowIndexMap) {
    rowIndexMap = new Map()
    ms.data.products.forEach((r, i) => rowIndexMap.set(r, i))
  }
  const i = rowIndexMap.get(p)
  return i == null ? 0 : i
}

export function marketSku(index) {
  return 'MP-' + String(index + 1).padStart(4, '0')
}

function cats() { return ms.data.categories }
function defaultCat() {
  const i = cats().findIndex(c => c.name === 'میلگرد آجدار')
  return i >= 0 ? i : 0
}

const CAT_ALIAS = {
  'تسمه': 'تسمه آهن',
  'توری حصاری': ['توری', 'توری حصاری'],
  'سیم آرماتوربندی': 'سیم آرماتور',
  'سیم مفتول': 'سیم مفتول سیاه',
  'تیرآهن لانه‌زنبوری': 'لانه زنبوری',
  'لوله داربست': 'لوله داربستی',
  'پروفیل قوطی': 'پروفیل',
  'پروفیل زد': 'پروفیل Z'
}
CAT_ALIAS['زیگزاگ تیرچه'] = 'زیگزاگ'

function localCatIdxs(names) {
  const out = new Set()
  const list = cats()
  for (const raw of names || []) {
    const name = String(raw || '').trim()
    if (!name) continue
    const direct = list.findIndex(c => c.name === name)
    if (direct >= 0) out.add(direct)
    const alias = CAT_ALIAS[name]
    for (const alt of (alias ? [].concat(alias) : [])) {
      const idx = list.findIndex(c => c.name === alt)
      if (idx >= 0) out.add(idx)
    }
  }
  return out
}

function priceStorage() { try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null } }

function priceOf(p) {
  if (p[6] == null) return null
  const storage = priceStorage()
  const base = resolveBasePrice({ sku: marketSku(rowIndexOf(p)), price: p[6] }, storage)
  const marked = applyMarkup(base == null ? p[6] : base, loadMarkup(storage))
  const unit = marked == null ? p[6] : marked
  return ms.vat ? Math.round(unit * 1.1) : unit
}

function rowsFor(catIdx) {
  const out = []
  const q = norm(ms.q)
  for (const p of ms.data.products) {
    if (ms.group) { if (!ms.group.idxs.has(p[0])) continue }
    else if (catIdx != null && p[0] !== catIdx) continue
    if (ms.factory && p[1] !== ms.factory) continue
    if (ms.size && p[2] !== ms.size) continue
    if (q) {
      const hay = norm(p[3] + ' ' + p[1] + ' ' + cats()[p[0]].name + ' ' + p[2])
      if (!hay.includes(q)) continue
    }
    out.push(p)
  }
  return out
}

function grouped(catIdx) {
  const rows = rowsFor(catIdx)
  const groups = new Map()
  for (const r of rows) {
    const key = r[0] + '|' + r[1]
    if (!groups.has(key)) groups.set(key, { cat: r[0], factory: r[1], rows: [] })
    groups.get(key).rows.push(r)
  }
  const list = [...groups.values()]
  if (catIdx == null) {
    const catOrder = new Map(cats().map((c, i) => [i, c.count]))
    list.sort((a, b) => (catOrder.get(b.cat) - catOrder.get(a.cat)) || a.factory.localeCompare(b.factory, 'fa'))
  } else {
    list.sort((a, b) => b.rows.length - a.rows.length || a.factory.localeCompare(b.factory, 'fa'))
  }
  return { rows, groups: list }
}

const factoryOptionsFor = catIdx => {
  if (catIdx != null) return cats()[catIdx].factories
  return [...new Set(ms.data.products.map(p => p[1]))].sort((a, b) => a.localeCompare(b, 'fa'))
}

const sizeOptionsFor = catIdx => {
  if (catIdx != null) return cats()[catIdx].sizes
  return [...new Set(ms.data.products.map(p => p[2]).filter(Boolean))].sort((a, b) => {
    const na = parseFloat(a), nb = parseFloat(b)
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb
    return a.localeCompare(b, 'fa')
  })
}

function rowKey(p) { return p[0] + '|' + p[1] + '|' + p[2] + '|' + p[3] }
function shortName(name) { return String(name).replace(/^قیمت\s+/, '') }

function kindFor(catName, name) {
  const product = String(name || '')
  if (/بیلت|شمش/.test(product)) return 'billets'
  if (/میلگرد|آجدار|خاموت/.test(product)) return 'rebar'
  if (/نبشی|ناودانی/.test(product)) return 'angle'
  if (/تیرآهن|تیر اهن|تیر/.test(product)) return 'beam'
  if (/لوله/.test(product)) return 'pipe'
  if (/پروفیل|قوطی/.test(product)) return 'profile'
  if (/استیل|ضدزنگ/.test(product)) return 'stainless'
  if (/ورق|کویل/.test(product)) return 'coil'
  if (/سیم|کابل|مفتول|توری/.test(product)) return 'wire'
  const cat = String(catName || '')
  if (/میلگرد|آجدار|خاموت/.test(cat)) return 'rebar'
  if (/نبشی و ناودانی/.test(cat)) return 'sections'
  if (/تیرآهن|تیر اهن|ناودانی/.test(cat)) return 'beam'
  if (/نبشی/.test(cat)) return 'angle'
  if (/ورق|کویل/.test(cat)) return 'coil'
  if (/پروفیل/.test(cat)) return 'profile'
  if (/لوله/.test(cat)) return 'pipe'
  if (/استیل/.test(cat)) return 'stainless'
  if (/سیم|کابل/.test(cat)) return 'wire'
  return 'sections'
}
const photoFor = p => asset(`./images/products/category-${kindFor(cats()[p[0]].name, p[3])}.png`)

function toast(msg) {
  if (!ui || !ui.toast) return
  ui.toast.textContent = msg
  ui.toast.hidden = false
  clearTimeout(ui.toastTimer)
  ui.toastTimer = setTimeout(() => { if (ui && ui.toast) ui.toast.hidden = true }, 2400)
}

export function marketPageHtml() {
  return `<div class="mk" id="mkMarket">
    <section class="hero">
      <div class="container hero-inner">
        <div class="hero-copy">
          <span class="eyebrow">بازار محصولات</span>
          <h1>بازار محصولات فولادی</h1>
          <p>قیمت روز مقاطع فولادی به تفکیک دسته، کارخانه و سایز — بر پایهٔ کاتالوگ ثبت‌شدهٔ متالینو.</p>
        </div>
        <div class="hero-actions">
          <button class="btn btn-ghost" type="button" data-go="market">قیمت روز</button>
          <button class="btn btn-ghost" type="button" data-go="calc3d">برآورد پروژه</button>
          <button class="btn btn-light" type="button" data-go="rfq">ثبت درخواست پیش‌فاکتور</button>
        </div>
        <div class="hero-meta">
          <span><b id="mk-metaTotal">—</b> قیمت محصول</span>
          <span><b id="mk-metaCats">—</b> دستهٔ اصلی</span>
          <span><b id="mk-metaFactories">—</b> کارخانه</span>
          <span class="hero-source">کاتالوگ محصولات متالینو · آخرین به‌روزرسانی <b id="mk-metaDate">—</b></span>
        </div>
      </div>
    </section>
    <main class="container page">
      <div class="page-grid">
        <section class="content">
          <div class="toolbar">
            <label class="search">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
              <input id="mk-search" type="search" placeholder="نام کالا، سایز یا کارخانه…" aria-label="جست‌وجوی محصول" autocomplete="off" />
            </label>
            <div class="view-toggle" role="group" aria-label="نوع نمایش">
              <button class="vt-btn is-active" data-mk-view="list" type="button">لیستی</button>
              <button class="vt-btn" data-mk-view="cards" type="button">کارتی</button>
            </div>
            <button class="btn btn-outline mk-guide-btn" type="button" data-mk-buyer-guide>راهنمای خریدار</button>
            <button class="btn btn-outline filters-toggle" id="mk-filtersToggle" type="button" aria-expanded="false" aria-controls="mk-filtersCard">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M7 12h10M10 18h4"/></svg>
              فیلترها<span class="badge" id="mk-filtersBadge" hidden></span>
            </button>
          </div>
          <div class="chips-row">
            <div class="chips" id="mk-chips" role="group" aria-label="دسته‌بندی"></div>
          </div>
          <div class="resultbar">
            <p id="mk-count" role="status" aria-live="polite"></p>
            <div class="active-filters" id="mk-activeFilters"></div>
          </div>
          <div id="mk-results"><div class="mk-loading">${sectionLoaderHtml('در حال بارگذاری محصولات…',{variant:'l4'})}</div></div>
        </section>
        <aside class="filters-card" id="mk-filtersCard" aria-label="فیلتر محصولات">
          <div class="filters-head">
            <h2>فیلتر محصولات</h2>
            <span class="filters-count" id="mk-filtersHint"></span>
          </div>
          <div class="tabs" role="tablist" aria-label="مبنای فیلتر">
            <button class="tab is-active" data-mk-tab="factory" role="tab" aria-selected="true" type="button">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21V8l6 4V8l6 4V4h6v17H3Z"/></svg>
              براساس کارخانه
            </button>
            <button class="tab" data-mk-tab="size" role="tab" aria-selected="false" type="button">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20 20 4M8 20l12-12M4 16 16 4"/></svg>
              براساس سایز
            </button>
          </div>
          <label class="fld">
            <span>انتخاب کارخانه</span>
            <select id="mk-fFactory"><option value="">همهٔ کارخانه‌ها</option></select>
          </label>
          <label class="fld">
            <span>انتخاب سایز</span>
            <select id="mk-fSize"><option value="">همهٔ سایزها</option></select>
          </label>
          <label class="vat-check">
            <input type="checkbox" id="mk-fVat" />
            <span>نمایش قیمت با ارزش افزوده (۱۰٪)</span>
          </label>
          <div class="filters-actions">
            <button class="btn btn-primary" id="mk-applyFilters" type="button">اعمال فیلتر</button>
            <button class="icon-btn trash" id="mk-clearFilters" type="button" aria-label="پاک‌کردن فیلترها" title="پاک‌کردن فیلترها">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>
            </button>
          </div>
        </aside>
      </div>
    </main>
    <div class="toast" id="mk-toast" role="status" aria-live="polite" hidden></div>
  </div>`
}

/* ───────── rendering ───────── */
function renderMeta() {
  if (!ui) return
  const D = ms.data
  ui.metaTotal.textContent = money(D.products.length)
  ui.metaCats.textContent = money(D.categories.length)
  ui.metaFactories.textContent = money(D.factoryCount)
  ui.metaDate.textContent = fa(D.updated)
}

function renderChips() {
  const c = cats()
  const top = [...c.keys()].sort((a, b) => c[b].count - c[a].count)
  const html = [`<button class="chip ${ms.cat == null && !ms.group ? 'is-active' : ''}" data-mk-cat-chip="" type="button">همه دسته‌ها</button>`]
    .concat(top.map(i => `<button class="chip ${ms.cat === i ? 'is-active' : ''}" data-mk-cat-chip="${i}" type="button" title="${esc(c[i].name)}">${esc(c[i].name)}</button>`))
  ui.chips.innerHTML = html.join('')
}

function renderSelects() {
  if (!ui) return
  const catIdx = ms.cat
  const factories = factoryOptionsFor(catIdx)
  const sizes = sizeOptionsFor(catIdx)
  ui.fFactory.innerHTML = '<option value="">همهٔ کارخانه‌ها</option>' +
    factories.map(f => `<option value="${esc(f)}" ${ms.factory === f ? 'selected' : ''}>${esc(f)}</option>`).join('')
  ui.fSize.innerHTML = '<option value="">همهٔ سایزها</option>' +
    sizes.map(s => `<option value="${esc(s)}" ${ms.size === s ? 'selected' : ''}>${esc(fa(s))}</option>`).join('')
  ui.fVat.checked = ms.vat
  const extra = [ms.factory, ms.size, ms.q].filter(Boolean).length
  ui.filtersBadge.hidden = !extra
  ui.filtersBadge.textContent = extra ? fa(extra) : ''
  ui.filtersHint.textContent = ms.group ? `دستهٔ ${ms.group.label}` : (catIdx == null ? 'همهٔ دسته‌ها' : cats()[catIdx].name)
  ui.fSize.disabled = ms.tab !== 'size'
  ui.fFactory.disabled = ms.tab === 'size'
}

function changeHtml(p) {
  const ch = p[7], dir = p[8]
  if (dir === 'افزایش') return `<span class="change up">▲ ${ch == null ? '' : money(ch)}</span>`
  if (dir === 'کاهش') return `<span class="change down">▼ ${ch == null ? '' : money(ch)}</span>`
  if (ch === 0 || dir === 'بدون تغییر') return `<span class="change flat">بدون تغییر</span>`
  return `<span class="change flat">—</span>`
}

function vatTag() { return ms.vat ? '<span class="vat-tag">با ارزش افزوده</span>' : '' }

function actionHtml(p, id) {
  const key = rowKey(p)
  const fav = ms.favs.has(key), cmp = ms.cmp.has(key)
  const buy = priceOf(p) != null
    ? `<button class="act-cta" type="button" data-mk-add-proforma="${id}">افزودن به پیش‌فاکتور</button>`
    : (() => { const asked = ms.inquiries.has(inquiryKey(p)); return `<button class="act-cta act-cta--ask ${asked ? 'is-added' : ''}" type="button" data-mk-inquire="${id}">${asked ? 'در استعلام' : 'استعلام'}</button>` })()
  return `<div class="row-actions">
      ${buy}
      <button class="act view" data-mk-open="${id}" title="مشاهدهٔ جزئیات محصول" aria-label="مشاهدهٔ جزئیات محصول">${openIcon}</button>
      <button class="act scale ${cmp ? 'is-on' : ''}" data-mk-cmp="${id}" title="افزودن به مقایسه" aria-pressed="${cmp}" aria-label="افزودن به مقایسه">${scaleIcon}</button>
      <button class="act heart ${fav ? 'is-on' : ''}" data-mk-fav="${id}" title="افزودن به علاقه‌مندی" aria-pressed="${fav}" aria-label="افزودن به علاقه‌مندی">${heartIcon}</button>
    </div>`
}

function blockHtml(g, gi) {
  const catName = cats()[g.cat].name
  const id = 'g' + gi
  const factories = cats()[g.cat].factories
  const sel = `<select class="mini-select" data-mk-block-factory="${id}" aria-label="انتخاب کارخانه">
      <option value="">انتخاب کارخانه</option>
      ${factories.map(f => `<option value="${esc(f)}" ${ms.factory === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}
    </select>`
  const vat = `<label class="mini-vat"><input type="checkbox" data-mk-block-vat ${ms.vat ? 'checked' : ''}> نمایش قیمت با ارزش افزوده</label>`
  const gkey = g.cat + '|' + g.factory
  const limit = ms.groupLimits.get(gkey) || FACTORY_PAGE
  const visibleRows = g.rows.slice(0, limit)
  const remaining = g.rows.length - visibleRows.length
  const rows = visibleRows.map(p => {
    const rid = rowIndexUi.get(p)
    const pr = priceOf(p)
    const priceCell = pr == null
      ? '<span class="cell-call">تماس بگیرید</span>'
      : `${money(pr)}${vatTag()}<small>تومان</small>`
    return {
      desk: `<tr class="mk-row" data-mk-row="${rid}">
          <td class="name"><button type="button" class="mk-name-btn" data-mk-open="${rid}">${esc(p[3])}</button></td>
          <td class="size">${p[2] ? esc(fa(p[2])) : '—'}</td>
          <td class="weight">${p[5] ? esc(fa(p[5])) : '—'}</td>
          <td class="price">${priceCell}</td>
          <td>${changeHtml(p)}</td>
          <td class="date">${esc(p[9]) || '—'}</td>
          <td>${actionHtml(p, rid)}</td>
        </tr>`,
      mob: `<div class="m-row mk-row" data-mk-row="${rid}">
          <div class="m-row-top">
            <button type="button" class="m-row-name mk-name-btn" data-mk-open="${rid}">${esc(p[3])}</button>
            <span class="m-row-price">${pr == null ? '<span class="cell-call">تماس بگیرید</span>' : `${money(pr)}${vatTag()}<small>تومان</small>`}</span>
          </div>
          <div class="m-row-meta">
            <span class="pill">سایز ${p[2] ? esc(fa(p[2])) : '—'}</span>
            <span class="pill">وزن ${p[5] ? esc(fa(p[5])) : '—'}</span>
            <span class="pill">${esc(p[9]) || '—'}</span>
            ${changeHtml(p)}
          </div>
          <div class="m-row-foot">${actionHtml(p, rid)}</div>
        </div>`
    }
  })
  return `<section class="fblock" data-group="${id}">
      <div class="fblock-head">
        <div class="fblock-title">
          <b>قیمت ${esc(catName)}${g.factory ? ` ${esc(g.factory)}` : ''}</b>
          <small>${money(g.rows.length)} محصول · آخرین به‌روزرسانی ${fa((g.rows[g.rows.length - 1] || [])[9] || ms.data.updated)}</small>
        </div>
        <div class="fblock-tools">${sel}${vat}</div>
      </div>
      <div class="fblock-body">
        <div class="table-scroll">
          <table class="ptable">
            <thead><tr><th>محصول</th><th>سایز</th><th>وزن</th><th>قیمت</th><th>نوسان</th><th>تاریخ</th><th>دسترسی</th></tr></thead>
            <tbody>${rows.map(r => r.desk).join('')}</tbody>
          </table>
        </div>
        <div class="m-rows">${rows.map(r => r.mob).join('')}</div>
        ${remaining > 0 ? `<div class="fblock-more"><button class="btn btn-outline" type="button" data-mk-more-group="${esc(gkey)}">نمایش بیشتر</button><small>${money(remaining)} محصول دیگر از این کارخانه</small></div>` : ''}
      </div>
    </section>`
}

let rowIndexUi = new WeakMap()
let rowSeq = 0

function indexRows(rows) {
  rowIndexUi = new WeakMap()
  rowSeq = 0
  rowById = {}
  for (const r of rows) {
    const id = 'r' + (++rowSeq)
    rowIndexUi.set(r, id)
    rowById[id] = r
  }
}

function listHtml(catIdx) {
  const { rows, groups } = grouped(catIdx)
  indexRows(rows)
  if (!rows.length) {
    const catName = ms.group ? `دستهٔ ${ms.group.label}` : (catIdx == null ? '' : cats()[catIdx].name)
    return `<div class="empty"><h3>محصولی با این فیلترها پیدا نشد</h3>
        <p>${ms.q ? `برای «${esc(ms.q)}»` : 'با فیلترهای فعلی'} ${catName ? `در ${esc(catName)} ` : ''}نتیجه‌ای نیست. فیلترها را پاک کنید یا دستهٔ دیگری را ببینید.</p>
        <button class="btn btn-primary" data-mk-clear-all type="button">پاک‌کردن فیلترها</button></div>`
  }
  const shown = groups.slice(0, ms.blocks)
  const html = shown.map(blockHtml).join('')
  const moreGroups = groups.slice(ms.blocks)
  const more = moreGroups.length
    ? `<div class="load-more"><button class="btn btn-outline" data-mk-more-blocks type="button">نمایش کارخانه‌های بیشتر</button><small>${money(groups.length - ms.blocks)} کارخانهٔ دیگر</small></div>`
    : ''
  return html + more
}

function inquiryKey(p) { return marketSku(rowIndexOf(p)) }

function cardHtml(p) {
  const pr = priceOf(p)
  const id = rowIndexUi.get(p)
  const fav = ms.favs.has(rowKey(p)), cmp = ms.cmp.has(rowKey(p))
  const asked = ms.inquiries.has(inquiryKey(p))
  const name = shortName(p[3])
  const change = p[8] === 'افزایش'
    ? `<b class="is-up">▲ ${p[7] == null ? '' : money(p[7])}</b>`
    : p[8] === 'کاهش'
      ? `<b class="is-down">▼ ${p[7] == null ? '' : money(p[7])}</b>`
      : '<span>بدون تغییر</span>'
  const photo = photoFor(p)
  const media = `<button type="button" class="p-card-media" data-mk-open="${id}" aria-label="مشاهدهٔ جزئیات ${esc(name)}">
      <img src="${photo}" alt="${esc(p[3])}" loading="lazy">
    </button>`
  return `<article class="p-card mk-row" data-mk-row="${id}">
      <button class="fav-heart ${fav ? 'is-on' : ''}" data-mk-fav="${id}" aria-pressed="${fav}" title="افزودن به علاقه‌مندی" aria-label="افزودن به علاقه‌مندی">${fav ? '♥' : '♡'}</button>
      ${media}
      <div class="p-card-body">
        <div class="p-card-head"><span class="p-cat">${esc(cats()[p[0]].name)}</span><span class="p-brand">${esc(p[1])}</span></div>
        <h3 class="p-name"><button type="button" class="mk-name-btn" data-mk-open="${id}">${esc(name)}</button></h3>
        <p class="p-spec">${p[4] ? `استاندارد ${esc(p[4])}` : 'قیمت روز بازار فولاد'}</p>
        <dl class="p-stats">
          <div><dt>سایز</dt><dd>${p[2] ? esc(fa(p[2])) : '—'}</dd></div>
          <div><dt>وزن</dt><dd>${p[5] ? esc(fa(p[5])) : '—'}</dd></div>
          <div><dt>نوسان</dt><dd>${change}</dd></div>
        </dl>
        <div class="p-meta"><span>${factoryIcon}${esc(p[1])}</span><span>${calendarIcon}${esc(p[9] || ms.data.updated)}</span></div>
        <div class="p-price-row">
          <div class="p-price ${pr == null ? 'is-noprice' : ''}">${pr == null ? '<b>تماس بگیرید</b>' : `<b>${money(pr)}</b><small>تومان</small>${vatTag()}`}</div>
        </div>
        <div class="p-actions">
          ${pr != null
            ? `<button class="btn btn-primary" data-mk-add-proforma="${id}" type="button">افزودن به پیش‌فاکتور</button>`
            : `<button class="btn btn-primary ${asked ? 'is-added' : ''}" data-mk-inquire="${id}" type="button">${asked ? 'در استعلام' : 'استعلام'}</button>`}
          <label class="p-cmp ${cmp ? 'is-on' : ''}"><input type="checkbox" data-mk-cmp="${id}" ${cmp ? 'checked' : ''}><span>مقایسه</span></label>
        </div>
      </div>
    </article>`
}

function cardsHtml(catIdx) {
  const { rows } = grouped(catIdx)
  indexRows(rows)
  if (!rows.length) return `<div class="empty"><h3>محصولی پیدا نشد</h3><p>فیلترها را تغییر دهید.</p></div>`
  const shown = rows.slice(0, ms.visible)
  const more = rows.length > shown.length
    ? `<div class="load-more"><button class="btn btn-outline" data-mk-more-cards type="button">نمایش محصولات بیشتر</button><small>${money(rows.length - shown.length)} محصول دیگر</small></div>`
    : ''
  return `<div class="p-grid">${shown.map(cardHtml).join('')}</div>${more}`
}

function renderResultbar(catIdx, rowsCount, factoriesCount) {
  const catName = ms.group ? `دستهٔ ${ms.group.label}` : (catIdx == null ? 'همهٔ دسته‌ها' : cats()[catIdx].name)
  ui.count.innerHTML = `<b>${money(rowsCount)}</b> محصول · <b>${money(factoriesCount)}</b> کارخانه در ${esc(catName)} <span style="color:var(--faint)">(از ${money(ms.data.products.length)} محصول)</span>`
  const chips = []
  if (ms.group) chips.push(`<span class="afilter">${esc(catName)} <button data-mk-clear="group" aria-label="حذف دسته">×</button></span>`)
  else if (catIdx != null) chips.push(`<span class="afilter">${esc(catName)} <button data-mk-clear="cat" aria-label="حذف دسته">×</button></span>`)
  if (ms.factory) chips.push(`<span class="afilter">کارخانه: ${esc(ms.factory)} <button data-mk-clear="factory" aria-label="حذف کارخانه">×</button></span>`)
  if (ms.size) chips.push(`<span class="afilter">سایز: ${esc(fa(ms.size))} <button data-mk-clear="size" aria-label="حذف سایز">×</button></span>`)
  if (ms.q) chips.push(`<span class="afilter">جست‌وجو: ${esc(ms.q)} <button data-mk-clear="q" aria-label="حذف جست‌وجو">×</button></span>`)
  ui.active.innerHTML = chips.join('')
}

function renderResults() {
  if (!ui || !ms.data) return
  const catIdx = ms.cat
  const { rows, groups } = grouped(catIdx)
  renderResultbar(catIdx, rows.length, groups.length)
  ui.results.innerHTML = ms.view === 'list' ? listHtml(catIdx) : cardsHtml(catIdx)
  renderSelects()
  renderChips()
}

function renderAll() {
  if (!ui || !ms.data) return
  renderMeta()
  renderResults()
}

function syncSearchInputs() {
  if (ui && ui.search) ui.search.value = ms.q
}

/* ───────── filter application ───────── */
function resetPaging() { ms.blocks = 6; ms.visible = 60; ms.groupLimits = new Map() }

export function setMarketPending(patch) {
  ms.pending = patch || null
}

export function applyMarketPending() {
  const p = ms.pending
  ms.pending = null
  if (!p || !ms.data) return
  if ('group' in p) {
    if (p.group) {
      const idxs = localCatIdxs(p.group.names)
      ms.group = { label: p.group.label || '', names: p.group.names || [], idxs }
      ms.cat = null
      ms.factory = ''
      ms.size = ''
    } else {
      ms.group = null
    }
  }
  if ('cat' in p) {
    ms.cat = p.cat
    ms.factory = ''
    ms.size = ''
    if (p.cat != null) { ms.group = null; ms.preview = p.cat }
  }
  if ('factory' in p) ms.factory = p.factory || ''
  if ('size' in p) ms.size = p.size || ''
  if ('q' in p) ms.q = p.q || ''
  if ('all' in p) { ms.cat = null; ms.group = null; ms.factory = ''; ms.size = ''; ms.q = '' }
  resetPaging()
  if (ui) {
    syncSearchInputs()
    renderAll()
  }
}

/* ───────── header mega menu ───────── */
let megaTeardown = null
let megaDeps = null
let megaElRef = null
let megaInnerRef = null

function buildMegaHtml() {
  const c = MARKET_INDEX.cats
  const pv = ms.preview >= 0 && ms.preview < c.length ? ms.preview : 0
  const cat = c[pv]
  const catItems = [...c.keys()].sort((a, b) => c[b].n - c[a].n).map(i => `
      <button class="mega-item ${i === pv ? 'is-preview' : ''}" data-mega-cat="${i}" type="button">
        <span class="mi-name">${esc(c[i].name)}</span><span class="mi-count">${money(c[i].n)}</span>
        ${chevIcon}
      </button>`).join('')
  const factories = cat.f.map(([f, n]) => `
      <button class="mega-item" data-mega-factory="${esc(f)}" type="button">
        <span class="mi-name">${esc(f)}</span>
        <span class="mi-count">${money(n)}</span>
      </button>`).join('')
  const sizes = cat.s.slice(0, 24).map(s => `<button class="mega-size" data-mega-size="${esc(s)}" type="button">سایز ${esc(fa(s))}</button>`).join('')
  return `
      <div class="mega-mobile-head">
        <strong>لیست محصولات</strong>
        <button class="icon-btn" data-mega-close type="button" aria-label="بستن">${closeSvg}</button>
      </div>
      <div class="mega-col mega-col-cats">
        <div class="mega-col-head">دستهٔ محصولات <span>${money(c.length)} دسته</span></div>
        <div class="mega-list">${catItems}</div>
      </div>
      <div class="mega-col mega-col-factories">
        <div class="mega-col-head">کارخانه‌های ${esc(cat.name)} <span>${money(cat.f.length)} کارخانه</span></div>
        <div class="mega-list">
          <button class="mega-item" data-mega-allcat="${pv}" type="button"><span class="mi-name">همهٔ کارخانه‌های ${esc(cat.name)}</span></button>
          ${factories}
        </div>
      </div>
      <div class="mega-col mega-col-sizes">
        <div class="mega-col-head">سایزهای منتخب ${esc(cat.name)} <span>${money(cat.s.length)} سایز</span></div>
        <div class="mega-sizes">${sizes || '<p class="mega-note">برای این دسته سایز تفکیک‌شده ثبت نشده است.</p>'}</div>
        <button class="mega-all" data-mega-allcat="${pv}" type="button">همهٔ محصولات ${esc(cat.name)}
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4h6v6M20 4 10 14"/></svg>
        </button>
        <p class="mega-note">قیمت‌ها و دسته‌بندی از کاتالوگ ثبت‌شدهٔ متالینو خوانده می‌شوند؛ با انتخاب هر دسته، همان فیلترها روی لیست اعمال می‌شود.</p>
      </div>`
}

function renderMega(keepScroll) {
  if (!megaInnerRef || !megaInnerRef.isConnected) return
  const list = megaInnerRef.querySelector('.mega-col-cats .mega-list')
  const top = list ? list.scrollTop : 0
  megaInnerRef.innerHTML = buildMegaHtml()
  if (keepScroll) {
    const next = megaInnerRef.querySelector('.mega-col-cats .mega-list')
    if (next) next.scrollTop = top
  }
}

export function syncMarketMega() {
  const el = document.getElementById('mega')
  const inner = el ? el.querySelector('#mkMegaInner') : null
  if (!inner) return
  megaElRef = el
  megaInnerRef = inner
  if (!megaTeardown) bindMega()
  renderMega(true)
}

function bindMega() {
  const el = megaElRef
  const inner = megaInnerRef
  if (!el || !inner) return
  const onOver = e => {
    const item = e.target.closest('[data-mega-cat]')
    if (!item || item.dataset.megaCat == null) return
    const i = Number(item.dataset.megaCat)
    if (i === ms.preview) return
    ms.preview = i
    renderMega(true)
    const active = inner.querySelector('[data-mega-cat="' + i + '"]')
    active?.scrollIntoView({ block: 'nearest' })
  }
  const onClick = e => {
    const close = () => megaDeps?.closeMega?.()
    if (e.target.closest('[data-mega-close]')) { close(); return }
    const catBtn = e.target.closest('[data-mega-cat]')
    if (catBtn) { ms.preview = Number(catBtn.dataset.megaCat); close(); megaDeps?.onPick?.({ cat: ms.preview }); return }
    const facBtn = e.target.closest('[data-mega-factory]')
    if (facBtn) { close(); megaDeps?.onPick?.({ cat: ms.preview, factory: facBtn.dataset.megaFactory, size: '' }); return }
    const sizeBtn = e.target.closest('[data-mega-size]')
    if (sizeBtn) { close(); megaDeps?.onPick?.({ cat: ms.preview, size: sizeBtn.dataset.megaSize, factory: '' }); return }
    const allBtn = e.target.closest('[data-mega-allcat]')
    if (allBtn) { ms.preview = Number(allBtn.dataset.megaAllcat); close(); megaDeps?.onPick?.({ cat: ms.preview, factory: '', size: '' }); return }
  }
  const onDocClick = e => {
    const drawerCat = e.target.closest('[data-mk-cat]')
    if (!drawerCat) return
    e.preventDefault()
    const i = Number(drawerCat.dataset.mkCat)
    megaDeps?.closeDrawer?.()
    megaDeps?.onPick?.({ cat: i })
  }
  inner.addEventListener('mouseover', onOver)
  inner.addEventListener('click', onClick)
  document.addEventListener('click', onDocClick)
  megaTeardown = () => {
    inner.removeEventListener('mouseover', onOver)
    inner.removeEventListener('click', onClick)
    document.removeEventListener('click', onDocClick)
    megaTeardown = null
  }
}

export function mountMarketMega(headerEl, deps) {
  megaTeardown?.()
  megaDeps = deps || {}
  megaElRef = headerEl ? headerEl.querySelector('#mega') : null
  megaInnerRef = headerEl ? headerEl.querySelector('#mkMegaInner') : null
  if (megaElRef && megaInnerRef) {
    const c = MARKET_INDEX.cats
    if (ms.cat != null) ms.preview = ms.cat
    else if (ms.preview < 0 || ms.preview >= c.length) ms.preview = 0
    bindMega()
    renderMega()
  }
  return () => { megaTeardown?.() }
}

export function marketDrawerCats() {
  const c = MARKET_INDEX.cats
  return [...c.keys()].sort((a, b) => c[b].n - c[a].n).slice(0, 12)
    .map(i => `<a href="#/products" data-mk-cat="${i}">${esc(c[i].name)}</a>`).join('')
}

/* ───────── page mount ───────── */
export function mountProductsMarket(root, deps = {}) {
  if (!root) return () => {}
  const $ = id => root.querySelector('#' + id)
  ui = {
    search: $('mk-search'), chips: $('mk-chips'), results: $('mk-results'),
    count: $('mk-count'), active: $('mk-activeFilters'), fFactory: $('mk-fFactory'), fSize: $('mk-fSize'),
    fVat: $('mk-fVat'), filtersCard: $('mk-filtersCard'), filtersToggle: $('mk-filtersToggle'),
    filtersBadge: $('mk-filtersBadge'), filtersHint: $('mk-filtersHint'), toast: $('mk-toast'),
    metaTotal: $('mk-metaTotal'), metaCats: $('mk-metaCats'), metaFactories: $('mk-metaFactories'), metaDate: $('mk-metaDate'),
    toastTimer: 0
  }
  const cleanups = []
  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); cleanups.push(() => target.removeEventListener(type, fn, opts)) }

  const toastFn = toast

  const guideBtn = root.querySelector('[data-mk-buyer-guide]')
  if (guideBtn) on(guideBtn, 'click', () => openBuyerGuideModal({ catalog: catalogFromWindow(), toast: (msg, tone) => toastFn(msg, tone) }))

  const applyCat = (i, scroll = true) => {
    ms.cat = i
    ms.group = null
    ms.factory = ''
    ms.size = ''
    if (i != null) ms.preview = i
    resetPaging()
    renderResults()
    if (scroll) root.querySelector('.page')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  on(ui.search, 'input', e => {
    clearTimeout(ui.searchTimer)
    const v = e.target.value
    ui.searchTimer = setTimeout(() => { ms.q = v; resetPaging(); renderResults() }, 160)
  })

  root.querySelectorAll('[data-mk-view]').forEach(b => on(b, 'click', () => {
    root.querySelectorAll('[data-mk-view]').forEach(x => x.classList.toggle('is-active', x === b))
    ms.view = b.dataset.mkView
    ms.visible = 60
    renderResults()
  }))

  root.querySelectorAll('[data-mk-tab]').forEach(t => on(t, 'click', () => {
    root.querySelectorAll('[data-mk-tab]').forEach(x => {
      x.classList.toggle('is-active', x === t)
      x.setAttribute('aria-selected', String(x === t))
    })
    ms.tab = t.dataset.mkTab
    ui.fFactory.disabled = ms.tab === 'size'
    ui.fSize.disabled = ms.tab !== 'size'
    ;(ms.tab === 'factory' ? ui.fFactory : ui.fSize).focus()
  }))

  on($('mk-applyFilters'), 'click', () => {
    ms.factory = ui.fFactory.value
    ms.size = ui.fSize.value
    resetPaging()
    renderResults()
    toastFn('فیلتر اعمال شد')
    if (window.innerWidth <= 960) {
      ui.filtersCard.classList.remove('is-open')
      ui.filtersToggle.setAttribute('aria-expanded', 'false')
    }
  })

  on($('mk-clearFilters'), 'click', () => {
    ms.factory = ''
    ms.size = ''
    resetPaging()
    renderResults()
    toastFn('فیلترها پاک شد')
  })

  on(ui.fVat, 'change', () => { ms.vat = ui.fVat.checked; renderResults() })

  on(ui.filtersToggle, 'click', () => {
    const open = ui.filtersCard.classList.toggle('is-open')
    ui.filtersToggle.setAttribute('aria-expanded', String(open))
  })

  on(ui.chips, 'click', e => {
    const b = e.target.closest('[data-mk-cat-chip]')
    if (!b) return
    const raw = b.dataset.mkCatChip
    applyCat(raw === '' ? null : Number(raw), false)
  })

  const productInfo = p => {
    const rid = rowIndexUi.get(p)
    return {
      product: p, sku: marketSku(rowIndexOf(p)), price: priceOf(p), vat: ms.vat,
      name: shortName(p[3]), category: cats()[p[0]].name, factory: p[1], size: p[2],
      fa, money, esc
    }
  }
  const markAsked = sku => {
    ms.inquiries.add(sku)
    root.querySelectorAll('[data-mk-inquire]').forEach(b => {
      const row = rowById[b.dataset.mkInquire]
      if (row && inquiryKey(row) === sku) { b.classList.add('is-added'); b.textContent = 'در استعلام' }
    })
    const modalBtn = modalState?.wrap?.querySelector('[data-mk-modal-inquire]')
    if (modalBtn) { modalBtn.classList.add('is-added'); modalBtn.textContent = 'در استعلام' }
  }
  const requestInquiry = (p, info) => {
    const done = item => {
      if (item) markAsked(info.sku)
      toastFn('درخواست استعلام ثبت شد')
    }
    if (typeof deps.onInquiry === 'function') return deps.onInquiry(p, info.sku, info, done)
    openGuestInquiryModal({ ...info, onDone: done })
  }
  const requestAddToCart = p => {
    const info = productInfo(p)
    if (typeof deps.onAddToCart === 'function') return deps.onAddToCart(info)
    openAddToCartModal(info)
  }
  const requestProductInquiry = p => {
    const info = productInfo(p)
    requestInquiry(p, info)
  }

  let modalState = null
  const closeProductModal = () => {
    if (!modalState) return
    const { wrap, prevOverflow, trigger } = modalState
    modalState = null
    wrap.remove()
    document.body.style.overflow = prevOverflow
    if (trigger && trigger.isConnected && typeof trigger.focus === 'function') trigger.focus()
  }
  const openProductModal = (p, trigger) => {
    if (!ms.data || !p) return
    closeProductModal()
    const pr = priceOf(p)
    const name = shortName(p[3])
    const cat = cats()[p[0]].name
    const id = rowIndexUi.get(p)
    const asked = ms.inquiries.has(inquiryKey(p))
    const desc = `${name}${p[4] ? ` با استاندارد ${p[4]}` : ''}${p[1] ? `، تولید ${p[1]}` : ''}؛ دستهٔ ${cat}${p[2] ? ` در سایز ${fa(p[2])}` : ''}${p[5] ? ` و وزن ${fa(p[5])}` : ''}. قیمت و تاریخ ثبت‌شدهٔ این کالا در همین کارت آمده است.`
    const wrap = document.createElement('div')
    wrap.className = 'mk-pmodal-backdrop'
    wrap.dataset.mkModalBackdrop = ''
    wrap.innerHTML = `<div class="mk-pmodal" role="dialog" aria-modal="true" aria-labelledby="mkPmTitle" tabindex="-1">
      <button type="button" class="mk-pmodal-close" data-mk-modal-close aria-label="بستن کارت محصول" title="بستن">${closeSvg}</button>
      <div class="mk-pmodal-body">
        <div class="mk-pmodal-head"><span class="p-cat">${esc(cat)}</span>${ms.group ? `<span class="mk-pmodal-group">${esc(ms.group.label)}</span>` : ''}<span class="p-brand">${esc(p[1] || 'کارخانه ثبت نشده')}</span></div>
        <h2 id="mkPmTitle" class="mk-pmodal-title">${esc(name)}</h2>
        <p class="mk-pmodal-fullname">${esc(p[3])}</p>
        <p class="mk-pmodal-desc">${esc(desc)}</p>
        <dl class="mk-pmodal-stats">
          <div><dt>سایز</dt><dd>${p[2] ? esc(fa(p[2])) : '—'}</dd></div>
          <div><dt>وزن</dt><dd>${p[5] ? esc(fa(p[5])) : '—'}</dd></div>
          <div><dt>استاندارد</dt><dd>${p[4] ? esc(p[4]) : '—'}</dd></div>
          <div><dt>تاریخ ثبت</dt><dd>${esc(p[9] || ms.data.updated || '—')}</dd></div>
        </dl>
        <div class="mk-pmodal-price-row">
          <div class="mk-pmodal-price ${pr == null ? 'is-noprice' : ''}">${pr == null ? '<b>تماس بگیرید</b>' : `<b>${money(pr)}</b><small>تومان</small>${vatTag()}`}</div>
          <div class="mk-pmodal-change">${changeHtml(p)}</div>
        </div>
        <div class="mk-pmodal-actions">
          ${pr != null
            ? `<button type="button" class="btn btn-primary" data-mk-modal-proforma>افزودن به پیش‌فاکتور</button>`
            : `<button type="button" class="btn btn-primary ${asked ? 'is-added' : ''}" data-mk-modal-inquire>${asked ? 'در استعلام' : 'استعلام'}</button>`}
          <button type="button" class="btn btn-outline" data-mk-modal-close>بستن</button>
        </div>
      </div>
      <div class="mk-pmodal-media">
        <img src="${photoFor(p)}" alt="${esc(p[3])}" loading="lazy">
        <span>${esc(p[4] ? `استاندارد ${p[4]}` : 'تصویر نمادین دسته')}</span>
      </div>
    </div>`
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.body.appendChild(wrap)
    modalState = { wrap, prevOverflow, trigger }
    const dialog = wrap.querySelector('.mk-pmodal')
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); closeProductModal(); return }
      if (e.key !== 'Tab') return
      const focusables = [...dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled && el.offsetParent !== null)
      if (!focusables.length) return
      const first = focusables[0], last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    wrap.addEventListener('keydown', onKey)
    wrap.addEventListener('click', e => {
      if (e.target === wrap || e.target.closest('[data-mk-modal-close]')) { closeProductModal(); return }
      const proBtn = e.target.closest('[data-mk-modal-proforma]')
      if (proBtn) {
        requestAddToCart(p)
        return
      }
      const inqBtn = e.target.closest('[data-mk-modal-inquire]')
      if (inqBtn) {
        requestProductInquiry(p)
      }
    })
    closeBtnFocus(dialog)
  }
  const closeBtnFocus = dialog => {
    const closeBtn = dialog.querySelector('.mk-pmodal-close')
    ;(closeBtn || dialog).focus({ preventScroll: true })
  }

  on(ui.results, 'click', e => {
    const moreGroup = e.target.closest('[data-mk-more-group]')
    if (moreGroup) {
      const key = moreGroup.dataset.mkMoreGroup
      ms.groupLimits.set(key, (ms.groupLimits.get(key) || FACTORY_PAGE) + FACTORY_PAGE)
      renderResults()
      return
    }
    const moreBlocks = e.target.closest('[data-mk-more-blocks]')
    if (moreBlocks) { ms.blocks += 6; renderResults(); return }
    const moreCards = e.target.closest('[data-mk-more-cards]')
    if (moreCards) { ms.visible += 60; renderResults(); return }
    const clr = e.target.closest('[data-mk-clear-all]')
    if (clr) { ms.group = null; ms.factory = ''; ms.size = ''; ms.q = ''; syncSearchInputs(); resetPaging(); renderResults(); return }
    const openBtn = e.target.closest('[data-mk-open]')
    if (openBtn) {
      const row = rowById[openBtn.dataset.mkOpen]
      if (row) openProductModal(row, openBtn)
      return
    }
    const rowEl = e.target.closest('[data-mk-row]')
    if (rowEl && !e.target.closest('button,input,label,a,select')) {
      const row = rowById[rowEl.dataset.mkRow]
      if (row) { openProductModal(row, rowEl); return }
    }
    const fav = e.target.closest('[data-mk-fav]')
    if (fav) {
      const row = rowById[fav.dataset.mkFav]
      if (!row) return
      const key = rowKey(row)
      if (ms.favs.has(key)) ms.favs.delete(key); else ms.favs.add(key)
      fav.classList.toggle('is-on', ms.favs.has(key))
      if (fav.classList.contains('fav-heart')) fav.textContent = ms.favs.has(key) ? '♥' : '♡'
      fav.setAttribute('aria-pressed', String(ms.favs.has(key)))
      toastFn(ms.favs.has(key) ? 'به علاقه‌مندی‌ها اضافه شد' : 'از علاقه‌مندی‌ها حذف شد')
      return
    }
    const cmp = e.target.closest('button[data-mk-cmp]')
    if (cmp) {
      const row = rowById[cmp.dataset.mkCmp]
      if (!row) return
      const key = rowKey(row)
      if (ms.cmp.has(key)) ms.cmp.delete(key); else ms.cmp.add(key)
      cmp.classList.toggle('is-on', ms.cmp.has(key))
      cmp.setAttribute('aria-pressed', String(ms.cmp.has(key)))
      toastFn(`مقایسه: ${money(ms.cmp.size)} محصول انتخاب شده`)
      return
    }
    const add = e.target.closest('[data-mk-add-proforma]')
    if (add) {
      const row = rowById[add.dataset.mkAddProforma]
      if (row) requestAddToCart(row)
      return
    }
    const inq = e.target.closest('[data-mk-inquire]')
    if (inq) {
      const row = rowById[inq.dataset.mkInquire]
      if (row) requestProductInquiry(row)
    }
  })

  on(ui.results, 'change', e => {
    const bf = e.target.closest('[data-mk-block-factory]')
    if (bf) {
      ms.factory = bf.value
      ms.blocks = 6
      renderResults()
      return
    }
    const bv = e.target.closest('[data-mk-block-vat]')
    if (bv) {
      ms.vat = bv.checked
      renderResults()
      return
    }
    const cmp = e.target.closest('input[data-mk-cmp]')
    if (cmp) {
      const row = rowById[cmp.dataset.mkCmp]
      if (!row) return
      const key = rowKey(row)
      if (ms.cmp.has(key)) ms.cmp.delete(key); else ms.cmp.add(key)
      cmp.closest('.p-cmp')?.classList.toggle('is-on', ms.cmp.has(key))
      toastFn(`مقایسه: ${money(ms.cmp.size)} محصول انتخاب شده`)
    }
  })

  on(ui.active, 'click', e => {
    const b = e.target.closest('[data-mk-clear]')
    if (!b) return
    const k = b.dataset.mkClear
    if (k === 'cat') ms.cat = null
    else if (k === 'group') ms.group = null
    else if (k === 'q') { ms.q = ''; syncSearchInputs() }
    else ms[k] = ''
    resetPaging()
    renderResults()
  })

  const onDocClick = e => {
    if (window.innerWidth > 960) return
    if (!ui || !ui.filtersCard.classList.contains('is-open')) return
    if (ui.filtersCard.contains(e.target) || ui.filtersToggle.contains(e.target)) return
    ui.filtersCard.classList.remove('is-open')
    ui.filtersToggle.setAttribute('aria-expanded', 'false')
  }
  document.addEventListener('click', onDocClick)
  cleanups.push(() => document.removeEventListener('click', onDocClick))

  const destroyCartBar = mountGuestCartBar(root)

  const start = () => {
    if (!root.isConnected) return
    if (ms.cat === undefined) {
      ms.cat = defaultCat()
      if (!ms.preview) ms.preview = ms.cat == null ? 0 : ms.cat
    }
    if (ms.preview < 0 || ms.preview >= MARKET_INDEX.cats.length) ms.preview = ms.cat == null ? 0 : ms.cat
    if (ms.pending) applyMarketPending()
    syncSearchInputs()
    renderAll()
  }
  if (ms.data) start()
  else {
    ensureData().then(start).catch(err => {
      if (!root.isConnected || !ui) return
      ui.results.innerHTML = `<div class="empty"><h3>بارگذاری فهرست محصولات انجام نشد</h3><p>${esc(err?.message || 'خطای نامشخص')}</p></div>`
    })
  }

  const teardown = () => {
    closeProductModal()
    destroyCartBar()
    if (ui) {
      clearTimeout(ui.toastTimer)
      clearTimeout(ui.searchTimer)
    }
    cleanups.forEach(fn => { try { fn() } catch {} })
    ui = null
  }
  docCleanup.push(teardown)
  return teardown
}
