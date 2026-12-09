// src/ux.js — v7 UX layer: product search, filters, price/stock status, comparison.
// Frontend-only. Reads the products already loaded by main.js; calls no new API and invents no data.
// Missing facts (delivery time, payment terms, freight) are shown as "not registered", never as numbers.

import { unitLabel } from './uiKit.js'

let D = null
const STORE_KEY = 'sazeyar.products.v1'
const MAX_COMPARE = 3
const CATS = ['همه', 'میلگرد', 'تیرآهن', 'ورق', 'پروفیل', 'نبشی و ناودانی', 'لوله', 'استیل', 'سیم و کابل']
const SORTS = [['default', 'پیش‌فرض'], ['name', 'نام کالا'], ['price', 'قیمت (داخل هر واحد فروش)']]
const FILTER_LABELS = { query: 'جست‌وجو', category: 'دسته', fBrand: 'برند', fCity: 'شهر انبار', fMin: 'حداقل سایز', fMax: 'حداکثر سایز' }
let compareOpener = null

export function initUx(deps) {
  D = deps
  const s = D.state
  s.sort = s.sort || 'default'
  s.filtersOpen = false
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null')
    if (saved) {
      for (const k of ['query', 'category', 'fBrand', 'fCity', 'fMin', 'fMax', 'sort']) if (typeof saved[k] === 'string') s[k] = saved[k]
      if (Array.isArray(saved.compare)) s.compare = saved.compare.slice(0, MAX_COMPARE)
    }
  } catch { /* storage unavailable: filters simply start empty */ }
}

function persist() {
  try {
    const s = D.state
    sessionStorage.setItem(STORE_KEY, JSON.stringify({ query: s.query, category: s.category, fBrand: s.fBrand, fCity: s.fCity, fMin: s.fMin, fMax: s.fMax, sort: s.sort, compare: s.compare }))
  } catch { /* ignore */ }
}

const q = id => document.getElementById(id)
const J = v => D.jsValue(v)

/* ───────── status helpers: price and stock states are distinct ───────── */
export function priceInfo(p) {
  return p.price > 0
    ? { kind: 'priced', value: D.money(p.price), unit: salesUnit(p) }
    : { kind: 'noprice', value: 'قیمت ثبت نشده', unit: '' }
}
export function stockInfo(p) {
  if (p.stockRestricted) return { kind: 'unknown', text: 'موجودی نیازمند ورود', icon: 'clock' }
  if (p.stockQty > 0) return { kind: 'in', text: p.stock, icon: 'check' }
  if (p.stockKnown) return { kind: 'out', text: 'ناموجود', icon: 'close' }
  return { kind: 'unknown', text: 'موجودی ثبت نشده', icon: 'clock' }
}
const warehouse = p => (D.state.specMap.get(p.id)?.warehouse_city) || p.city || '—'
const salesUnit = p => {
  const unit = p.unitCode || String(p.unit || '').replace(/^ریال\s*\/\s*/, '').trim()
  return unit ? unitLabel(unit) : ''
}

/* ───────── filters ───────── */
function hasSizeData() {
  for (const v of D.state.specMap.values()) if (Number.isFinite(Number(v?.size_value))) return true
  return false
}
function sizeUnit() {
  for (const v of D.state.specMap.values()) if (v?.size_unit) return v.size_unit
  return ''
}
function cities() {
  const set = new Set()
  for (const p of D.getProducts()) { const c = warehouse(p); if (c && c !== '—') set.add(c) }
  return [...set].sort((a, b) => a.localeCompare(b, 'fa'))
}
export function activeFilters() {
  const s = D.state, out = []
  if (s.category && s.category !== 'همه') out.push({ key: 'category', label: `دسته: ${s.category}` })
  if (s.query) out.push({ key: 'query', label: `جست‌وجو: «${s.query}»` })
  if (s.fBrand) out.push({ key: 'fBrand', label: `برند: ${s.fBrand}` })
  if (s.fCity) out.push({ key: 'fCity', label: `شهر انبار: ${s.fCity}` })
  if (s.fMin !== '') out.push({ key: 'fMin', label: `حداقل سایز: ${s.fMin}` })
  if (s.fMax !== '') out.push({ key: 'fMax', label: `حداکثر سایز: ${s.fMax}` })
  return out
}
function sorted(list) {
  const s = D.state.sort
  const a = [...list]
  if (s === 'name') return a.sort((x, y) => x.name.localeCompare(y.name, 'fa'))
  if (s === 'price') return a.sort((x, y) => {
    if ((x.price > 0) !== (y.price > 0)) return x.price > 0 ? -1 : 1
    if (x.unit !== y.unit) return x.unit.localeCompare(y.unit, 'fa')
    return x.price - y.price
  })
  return a
}
export function visibleProducts() { return sorted(D.applyFilters()) }

/* ───────── card ───────── */
export function productCardUx(p, opts = {}) {
  const pr = priceInfo(p), st = stockInfo(p), s = D.state
  const inCmp = s.compare.includes(p.id)
  const full = s.compare.length >= MAX_COMPARE && !inCmp
  const brand = p.brand ? `<span>${D.esc(p.brand)}</span>` : ''
  const demo = D.demoProduct?.(p)
  const demoBadge = demo ? '<span class="demo-tag">نمایشی</span>' : ''
  const cmp = opts.compare === false ? '' : `<label class="ux-compare${inCmp ? ' is-on' : ''}${full ? ' is-disabled' : ''}"><input type="checkbox" ${inCmp ? 'checked' : ''} ${full ? 'disabled' : ''} onchange="app.uxToggleCompare('${J(p.id)}')" aria-label="مقایسه ${D.esc(p.name)}"><span>${inCmp ? 'در مقایسه' : full ? 'ظرفیت پر' : 'مقایسه'}</span></label>`
  return `<article class="product-card ux-card" style="--ab-i:${Math.min(opts.index || 0, 8)}" data-pid="${D.esc(p.id)}">
    ${D.heart(p.id, D.fav.ids.has(p.id))}
    <button class="product-image" data-product-id="${J(p.id)}" aria-label="جزئیات ${D.esc(p.name)}" onclick="app.openProduct('${J(p.id)}')">${D.img(p.image, p.kind, p.name)}</button>
    <div class="product-body ux-card-body">
      <span class="product-cat">${D.esc(p.cat)}</span>${demoBadge}
      <h3><button class="ux-name" onclick="app.openProduct('${J(p.id)}')">${D.esc(p.name)}</button></h3>
      <p class="ux-spec">${D.esc(p.spec)}</p>
      <div class="ux-meta"><span>${D.icon('factory')}${D.esc(p.seller)}</span><span>${D.icon('pin')}${D.esc(warehouse(p))}</span>${brand}</div>
      <div class="ux-price ux-price--${pr.kind}"><b>${pr.value}</b>${pr.unit ? `<small>${D.esc(pr.unit)}</small>` : ''}</div>
      <div class="ux-stock ux-stock--${st.kind}">${D.icon(st.icon)}<span>${D.esc(st.text)}</span></div>
      <div class="ux-card-actions">
        <button class="add-button ux-inquire" onclick="app.addToCart('${J(p.id)}')">${D.icon('cart')}${pr.kind === 'priced' ? 'افزودن به استعلام' : 'درخواست قیمت'}</button>
        ${cmp}
      </div>
    </div>
  </article>`
}

/* ───────── results block (count + active filters + grid/empty) ───────── */
function emptyHtml(list) {
  const s = D.state, act = activeFilters(), total = D.getProducts().length
  if (!total) {
    return `<div class="ux-empty" role="status"><h3>هنوز محصولی برای نمایش منتشر نشده است</h3><p>می‌توانید نیاز خود را ثبت کنید تا فروشندگان تأییدشده قیمت بدهند.</p><div class="ux-empty-actions"><button class="primary-button" onclick="app.uxRequestPrice()">ثبت درخواست قیمت</button></div></div>`
  }
  const what = s.query ? `برای «${D.esc(s.query)}»` : 'با این فیلترها'
  const rm = act.map(f => `<button class="secondary-button" onclick="app.uxClear('${f.key}')">حذف ${D.esc(f.label)}</button>`).join('')
  return `<div class="ux-empty" role="status"><h3>${what} محصولی پیدا نشد</h3><p>جست‌وجو و فیلترهای شما حفظ شده‌اند. یکی را حذف کنید یا درخواست قیمت ثبت کنید.</p><div class="ux-empty-actions">${rm}${act.length > 1 ? `<button class="ux-clear-btn" onclick="app.uxClearAll()">${D.icon('close')}<span>پاک‌کردن همه</span></button>` : ''}<button class="primary-button" onclick="app.uxRequestPrice()">درخواست قیمت${s.query ? ' برای این کالا' : ''}</button></div></div>`
}
function resultsHtml() {
  const list = visibleProducts(), act = activeFilters(), total = D.getProducts().length
  const chips = act.length
    ? `<ul class="ux-active" aria-label="فیلترهای فعال">${act.map(f => `<li><span>${D.esc(f.label)}</span><button onclick="app.uxClear('${f.key}')" aria-label="حذف ${D.esc(f.label)}">${D.icon('close')}</button></li>`).join('')}<li class="ux-clear-all"><button type="button" class="ux-clear-btn" onclick="app.uxClearAll()">${D.icon('close')}<span>پاک‌کردن همه</span></button></li></ul>`
    : ''
  const note = D.state.sort === 'price' ? '<p class="ux-note">مرتب‌سازی قیمت فقط داخل هر واحد فروش انجام می‌شود؛ قیمت‌های با واحد متفاوت قابل مقایسهٔ مستقیم نیستند.</p>' : ''
  const demoNote = list.some(p => D.demoProduct?.(p)) ? '<p class="demo-note" role="note">محصولات با برچسب «نمایشی» دادهٔ آزمایشی دارند؛ قیمت و موجودی آن‌ها واقعی نیست.</p>' : ''
  return `<div class="ux-resultbar"><p id="uxCount" role="status" aria-live="polite">${total ? `${D.money(list.length)} محصول از ${D.money(total)}` : 'محصولی منتشر نشده است'}</p></div>${demoNote}${chips}${note}${list.length ? `<div class="product-grid ux-grid">${list.map((p, index) => productCardUx(p, { index })).join('')}</div>` : emptyHtml(list)}`
}

/* ───────── compare tray ───────── */
function compareItems() { return D.state.compare.map(id => D.getProducts().find(p => p.id === id)).filter(Boolean) }
function trayHtml() {
  const items = compareItems()
  if (!items.length) return ''
  const names = items.map(p => `<li><span>${D.esc(p.name)}${D.demoProduct?.(p) ? ' <span class="demo-tag">نمایشی</span>' : ''}</span><button onclick="app.uxToggleCompare('${J(p.id)}')" aria-label="حذف ${D.esc(p.name)} از مقایسه">${D.icon('close')}</button></li>`).join('')
  return `<div class="ux-tray" role="region" aria-label="محصولات انتخاب‌شده برای مقایسه"><div class="ux-tray-info"><b>${D.money(items.length)} از ${D.money(MAX_COMPARE)} محصول برای مقایسه</b><ul>${names}</ul></div><div class="ux-tray-actions"><button class="primary-button" ${items.length < 2 ? 'disabled aria-disabled="true"' : ''} onclick="app.uxOpenCompare(this)">${items.length < 2 ? 'یک محصول دیگر انتخاب کنید' : 'مقایسهٔ پیشنهادها'}</button><button class="link-button" onclick="app.uxClearCompare()">پاک‌کردن</button></div></div>`
}

/* ───────── page ───────── */
function catChips() {
  return CATS.map(c => `<button class="chip ${D.state.category === c ? 'active' : ''}" aria-pressed="${D.state.category === c}" onclick="app.uxSet('category','${c}')">${c}</button>`).join('')
}
function filterFields() {
  const s = D.state, cs = cities()
  const brand = D.getProducts().some(p => p.brand)
    ? `<label class="ux-field"><span>برند</span><input type="text" value="${D.esc(s.fBrand)}" oninput="app.uxSet('fBrand',this.value)" autocomplete="off"></label>` : ''
  const city = cs.length
    ? `<label class="ux-field"><span>شهر انبار</span><select onchange="app.uxSet('fCity',this.value)"><option value="">همهٔ شهرها</option>${cs.map(c => `<option value="${D.esc(c)}" ${s.fCity === c ? 'selected' : ''}>${D.esc(c)}</option>`).join('')}</select></label>` : ''
  const unit = sizeUnit()
  const size = hasSizeData()
    ? `<label class="ux-field"><span>حداقل سایز${unit ? ` (${D.esc(unit)})` : ''}</span><input type="number" inputmode="decimal" min="0" value="${D.esc(s.fMin)}" oninput="app.uxSet('fMin',this.value)"></label><label class="ux-field"><span>حداکثر سایز${unit ? ` (${D.esc(unit)})` : ''}</span><input type="number" inputmode="decimal" min="0" value="${D.esc(s.fMax)}" oninput="app.uxSet('fMax',this.value)"></label>` : ''
  return `${brand}${city}${size}<label class="ux-field"><span>مرتب‌سازی</span><select onchange="app.uxSet('sort',this.value)">${SORTS.map(([k, l]) => `<option value="${k}" ${s.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`
}
export function productsPageUx(pageHead) {
  const s = D.state
  const extra = activeFilters().filter(f => f.key !== 'query' && f.key !== 'category').length
  return `${pageHead}${D.catalogNotice()}<section class="content-section ux-products${s.compare.length ? ' has-tray' : ''}" id="uxProducts">
    <div class="ux-toolbar">
      <div class="search-field ux-search">${D.icon('search')}<input id="productSearch" type="search" value="${D.esc(s.query)}" placeholder="نام کالا، مشخصات، برند یا فروشنده" aria-label="جست‌وجوی محصول" oninput="app.uxSet('query',this.value)"></div>
      <div class="chips ux-cats" id="uxCats" role="group" aria-label="دسته‌بندی">${catChips()}</div>
      <button class="secondary-button ux-filter-toggle" aria-expanded="${s.filtersOpen}" aria-controls="uxFilters" onclick="app.uxToggleFilters(this)">فیلترها${extra ? `<span class="ux-badge" id="uxBadge">${D.money(extra)}</span>` : '<span class="ux-badge" id="uxBadge" hidden></span>'}</button>
      <div class="ux-filters${s.filtersOpen ? ' is-open' : ''}" id="uxFilters">${filterFields()}</div>
    </div>
    <div id="uxResults">${resultsHtml()}</div>
    <div id="uxTray">${trayHtml()}</div>
  </section>`
}

/* ───────── in-place updates (no full render: keeps focus, scroll and typed text) ───────── */
export function uxRefresh() {
  const res = q('uxResults'); if (!res) return false
  res.innerHTML = resultsHtml()
  const tray = q('uxTray'); if (tray) tray.innerHTML = trayHtml()
  const cats = q('uxCats'); if (cats) cats.innerHTML = catChips()
  const root = q('uxProducts'); if (root) root.classList.toggle('has-tray', D.state.compare.length > 0)
  const extra = activeFilters().filter(f => f.key !== 'query' && f.key !== 'category').length
  const b = q('uxBadge'); if (b) { b.hidden = !extra; b.textContent = extra ? D.money(extra) : '' }
  persist()
  return true
}
export function uxSet(k, v) {
  D.state[k] = v
  if (!uxRefresh()) D.render()
  else if (k === 'sort') { /* select keeps its own value */ }
}
export function uxClear(key) {
  D.state[key] = key === 'category' ? 'همه' : ''
  persist(); D.render()
  requestAnimationFrame(() => { const c = q('uxCount'); if (c) { c.tabIndex = -1; c.focus({ preventScroll: true }) } })
}
export function uxClearAll() {
  const s = D.state; s.query = ''; s.category = 'همه'; s.fBrand = ''; s.fCity = ''; s.fMin = ''; s.fMax = ''
  persist(); D.render()
}
export function uxToggleFilters(btn) {
  const s = D.state; s.filtersOpen = !s.filtersOpen
  q('uxFilters')?.classList.toggle('is-open', s.filtersOpen)
  btn?.setAttribute('aria-expanded', String(s.filtersOpen))
}
export function uxRequestPrice() {
  D.state.rfqPrefill = D.state.query || ''
  D.go('rfq')
}

/* ───────── comparison ───────── */
export function uxToggleCompare(id) {
  const s = D.state, i = s.compare.indexOf(id)
  if (i >= 0) s.compare.splice(i, 1)
  else if (s.compare.length < MAX_COMPARE) s.compare.push(id)
  else { D.toast(`حداکثر ${D.money(MAX_COMPARE)} محصول را می‌توان هم‌زمان مقایسه کرد.`, 'warning'); return }
  if (!uxRefresh()) D.render()
  const m = q('uxCompareModal'); if (m) { s.compare.length >= 2 ? renderCompare() : uxCloseCompare() }
}
export function uxClearCompare() {
  D.state.compare = []
  uxCloseCompare(true)
  if (!uxRefresh()) D.render()
}
function compareNotes(items) {
  const priced = items.filter(p => p.price > 0)
  const units = new Set(items.map(p => p.unit))
  const notes = []
  if (units.size > 1) notes.push('واحد فروش این محصولات یکسان نیست؛ بدون مبنای تبدیل معتبر، قیمت‌ها ارزان‌تر یا گران‌تر معرفی نمی‌شوند.')
  if (priced.length < items.length) notes.push('برای محصول بدون قیمت ثبت‌شده، باید استعلام بگیرید.')
  if (items.some(p => D.demoProduct?.(p))) notes.push('ستون‌های دارای برچسب «نمایشی» دادهٔ آزمایشی دارند؛ قیمت و موجودی آن‌ها واقعی نیست و مبنای تصمیم خرید قرار نمی‌گیرد.')
  notes.push('هزینهٔ حمل، زمان تحویل و شرایط پرداخت در داده‌های محصول ثبت نشده‌اند؛ مبلغ نهایی تا تعیین حمل و شرایط توسط فروشنده محاسبه نمی‌شود.')
  return notes
}
function compareHtml() {
  const items = compareItems()
  const sameUnit = new Set(items.map(p => p.unit)).size === 1
  const priced = items.filter(p => p.price > 0)
  const min = sameUnit && priced.length >= 2 ? Math.min(...priced.map(p => p.price)) : null
  const th = items.map(p => `<th scope="col"><button class="ux-name" onclick="app.uxCompareOpen('${J(p.id)}')">${D.esc(p.name)}</button><small>${D.esc(p.cat)}</small>${D.demoProduct?.(p) ? '<span class="demo-tag">نمایشی</span>' : ''}<span class="ux-cmp-actions"><button class="primary-button" onclick="app.addToCart('${J(p.id)}')">${p.price > 0 ? 'افزودن به استعلام' : 'درخواست قیمت'}</button><button class="link-button" onclick="app.uxToggleCompare('${J(p.id)}')">حذف از مقایسه</button></span></th>`).join('')
  const row = (label, fn, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th>${items.map(p => `<td>${fn(p)}</td>`).join('')}</tr>`
  const na = t => `<span class="ux-na">${t}</span>`
  const body = [
    row('فروشنده', p => D.esc(p.seller)),
    row('وضعیت داده', p => D.demoProduct?.(p) ? '<span class="demo-tag">نمایشی</span>' : '<span class="ux-na">واقعی</span>'),
    row('قیمت واحد', p => { const i = priceInfo(p); return i.kind === 'priced' ? `<b class="ux-num">${i.value}</b> <small>${D.esc(i.unit)}</small>${min !== null && p.price === min ? '<em class="ux-best">کمترین قیمت در این واحد</em>' : ''}` : na('قیمت ثبت نشده') }, 'ux-key'),
    row('واحد فروش', p => D.esc(salesUnit(p) || '—')),
    row('مقدار قابل‌تأمین', p => { const s = stockInfo(p); return `<span class="ux-stock ux-stock--${s.kind}">${D.icon(s.icon)}${D.esc(s.text)}</span>` }),
    row('انبار', p => D.esc(warehouse(p))),
    row('برند', p => p.brand ? D.esc(p.brand) : na('ثبت نشده')),
    row('مشخصات', p => D.esc(p.spec)),
    row('حمل', () => na('ثبت نشده؛ با فروشنده هماهنگ می‌شود')),
    row('زمان تحویل', () => na('ثبت نشده')),
    row('شرایط پرداخت', () => na('در مرحلهٔ خرید مشخص می‌شود'))
  ].join('')
  return `<div class="ux-modal-card" role="dialog" aria-modal="true" aria-labelledby="uxCmpTitle" tabindex="-1">
    <div class="ux-modal-head"><h2 id="uxCmpTitle">مقایسهٔ ${D.money(items.length)} محصول</h2><button class="modal-close ux-close" onclick="app.uxCloseCompare()" aria-label="بستن مقایسه">${D.icon('close')}</button></div>
    <div class="ux-table-wrap" tabindex="0" role="region" aria-label="جدول مقایسه، قابل پیمایش افقی"><table class="ux-table"><thead><tr><td></td>${th}</tr></thead><tbody>${body}</tbody></table></div>
    <ul class="ux-notes">${compareNotes(items).map(n => `<li>${n}</li>`).join('')}</ul>
    <div class="ux-modal-foot"><button class="secondary-button" onclick="app.uxCloseCompare()">بازگشت به نتایج</button></div>
  </div>`
}
function renderCompare() {
  const m = q('uxCompareModal'); if (!m) return
  m.innerHTML = compareHtml()
}
export function uxOpenCompare(opener) {
  if (compareItems().length < 2) return
  compareOpener = opener || document.activeElement
  let m = q('uxCompareModal')
  if (!m) {
    m = document.createElement('div'); m.id = 'uxCompareModal'; m.className = 'ux-modal'
    m.addEventListener('click', e => { if (e.target === m) uxCloseCompare() })
    m.addEventListener('keydown', trap)
    document.body.appendChild(m)
  }
  renderCompare()
  document.body.classList.add('ux-lock')
  m.querySelector('.ux-modal-card')?.focus()
}
function trap(e) {
  if (e.key === 'Escape') { uxCloseCompare(); return }
  if (e.key !== 'Tab') return
  const f = [...q('uxCompareModal').querySelectorAll('button:not([disabled]),[tabindex="0"],a[href]')]
  if (!f.length) return
  const first = f[0], last = f[f.length - 1]
  if (e.shiftKey && (document.activeElement === first || document.activeElement === q('uxCompareModal').querySelector('.ux-modal-card'))) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
}
export function uxCloseCompare(silent) {
  const m = q('uxCompareModal'); if (m) m.remove()
  document.body.classList.remove('ux-lock')
  if (!silent && compareOpener && document.contains(compareOpener)) compareOpener.focus()
  else if (!silent) q('uxTray')?.querySelector('button')?.focus()
  compareOpener = null
}
export function uxCompareOpen(id) { uxCloseCompare(true); D.openProduct(id) }
