import { PREINVOICE_VALIDITY_MS } from './preinvoiceIdentity.js'

export const PROFORMA_STORAGE_KEY = 'metalino.proforma.requests'

export const PROFORMA_BRAND = Object.freeze({
  green: '#2F6951',
  deep: '#20513C',
  orange: '#D99548',
  mute: '#747C78',
  white: '#FFFFFF',
  name: 'متالینو',
  latin: 'METALINO',
  slogan: 'BUILD • TRADE • GROW'
})

const faDigits = s => String(s).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
const group = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '٬')
export const proformaMoney = n => faDigits(group(n))

function pad(n, len = 2) { return String(n).padStart(len, '0') }

function faDate(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
  } catch {
    return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}`
  }
}

export function proformaNumber(date = new Date(), seq = 1) {
  return `PF-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(seq, 4)}`
}

export function normalizeProformaItem(item = {}) {
  const qty = Number(item.qty)
  const unitPrice = Number(item.unitPrice)
  return {
    sku: String(item.sku || ''),
    name: String(item.name || ''),
    factory: String(item.factory || ''),
    category: String(item.category || ''),
    size: String(item.size || ''),
    unit: String(item.unit || 'تن'),
    qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
    unitPrice: Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0
  }
}

export function buildProformaDoc(items = [], meta = {}) {
  const now = meta.now instanceof Date ? meta.now : new Date()
  const seq = Number(meta.seq) > 0 ? Number(meta.seq) : 1
  const rows = (Array.isArray(items) ? items : [items]).map(normalizeProformaItem)
  const total = rows.reduce((sum, r) => sum + r.qty * r.unitPrice, 0)
  const branch = ['marketer', 'sales_agent', 'office_agent', 'finance_agent'].includes(meta.role) ? meta.role : 'sales_agent'
  return {
    number: meta.number || proformaNumber(now, seq),
    createdAt: now.toISOString(),
    validUntil: new Date(now.getTime() + PREINVOICE_VALIDITY_MS).toISOString(),
    customer: String(meta.customer || ''),
    buyerPhone: String(meta.buyerPhone || ''),
    note: String(meta.note || ''),
    rows,
    total,
    vatIncluded: Boolean(meta.vatIncluded),
    status: 'draft',
    requestedBy: String(meta.requestedBy || 'خریدار'),
    currentRole: branch,
    chain: ['marketer', 'sales_agent', 'office_agent', 'finance_agent'],
    brand: PROFORMA_BRAND
  }
}

export function proformaRowsTableHtml(doc) {
  const rows = (doc.rows || []).map((r, i) => `<tr>
    <td>${faDigits(i + 1)}</td>
    <td><b>${escapeHtml(r.name)}</b><small>${escapeHtml([r.sku, r.factory, r.category, r.size].filter(Boolean).join(' · '))}</small></td>
    <td>${faDigits(r.qty)} ${escapeHtml(r.unit)}</td>
    <td>${r.unitPrice > 0 ? proformaMoney(r.unitPrice) : 'تماس بگیرید'}</td>
    <td>${r.unitPrice > 0 ? proformaMoney(r.qty * r.unitPrice) : '—'}</td>
  </tr>`).join('')
  return `<table class="ml-pf-table">
    <thead><tr><th>#</th><th>کالا / مشخصات</th><th>مقدار</th><th>مبلغ واحد (تومان)</th><th>جمع (تومان)</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function proformaHtml(doc) {
  const b = PROFORMA_BRAND
  const valid = doc.validUntil ? new Date(doc.validUntil) : null
  const validText = valid ? faDate(valid) + ' — ' + faDigits(pad(valid.getHours()) + ':' + pad(valid.getMinutes())) : ''
  return `<article class="ml-pf" dir="rtl" style="--pf-green:${b.green};--pf-deep:${b.deep};--pf-orange:${b.orange};--pf-mute:${b.mute};--pf-white:${b.white}">
    <header class="ml-pf-head">
      <div class="ml-pf-brand">
        <span class="ml-pf-mark" aria-hidden="true"><svg viewBox="0 0 64 40" width="52" height="34"><path d="M4 34 22 8l12 16 8-10 18 20Z" fill="${b.orange}"/><path d="M22 8 34 24 28 34 4 34Z" fill="${b.green}"/></svg></span>
        <div><b>${b.name}</b><small>${b.latin} · ${b.slogan}</small></div>
      </div>
      <div class="ml-pf-title"><h2>پیش‌فاکتور فروش</h2><span>شماره: ${escapeHtml(doc.number)}</span></div>
    </header>
    <section class="ml-pf-meta">
      <div><small>تاریخ صدور</small><b>${faDate(new Date(doc.createdAt))}</b></div>
      <div><small>اعتبار تا</small><b>${validText}</b></div>
      <div><small>خریدار</small><b>${escapeHtml(doc.customer || 'مشتری متالینو')}</b></div>
      <div><small>وضعیت</small><b>پیش‌فاکتور اولیه</b></div>
    </section>
    ${proformaRowsTableHtml(doc)}
    <section class="ml-pf-total">
      <span>${doc.vatIncluded ? 'مبالغ با ارزش افزوده درج شده است.' : 'مبالغ بدون ارزش افزوده درج شده است.'}</span>
      <div><small>جمع کل</small><b>${proformaMoney(doc.total)} <i>تومان</i></b></div>
    </section>
    ${doc.note ? `<p class="ml-pf-note">${escapeHtml(doc.note)}</p>` : ''}
    <footer class="ml-pf-foot">
      <p>این پیش‌فاکتور بر پایهٔ قیمت ثبت‌شدهٔ کاتالوگ متالینو در زمان صدور ساخته شده و تا پایان اعتبار اعلام‌شده معتبر است.</p>
      <p>${b.name} · ${b.latin} · ${b.slogan}</p>
    </footer>
  </article>`
}

export function loadProformaRequests(storage = globalThis.localStorage) {
  if (!storage) return []
  try {
    const raw = storage.getItem(PROFORMA_STORAGE_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch { return [] }
}

export function saveProformaRequest(storage, doc) {
  if (!storage) return doc
  try {
    const list = loadProformaRequests(storage)
    list.unshift(doc)
    storage.setItem(PROFORMA_STORAGE_KEY, JSON.stringify(list.slice(0, 100)))
  } catch { /* ignore */ }
  return doc
}

export function proformaPayload(doc) {
  return {
    proforma_number: doc.number,
    customer: doc.customer,
    note: doc.note,
    vat_included: doc.vatIncluded,
    items: doc.rows.map(r => ({ sku: r.sku, name: r.name, factory: r.factory, category: r.category, size: r.size, qty: r.qty, unit: r.unit, unit_price: r.unitPrice })),
    total: doc.total,
    brand: PROFORMA_BRAND
  }
}

export function openProformaModal(info = {}) {
  if (typeof document === 'undefined') return null
  const prev = document.getElementById('mlProformaModal')
  if (prev) prev.remove()
  const storage = (() => { try { return localStorage } catch { return null } })()
  const seq = loadProformaRequests(storage).length + 1
  const p = info.product || info.row || []
  const item = {
    sku: info.sku || '',
    name: p[3] || info.name || '',
    factory: p[1] || info.factory || '',
    category: info.category || '',
    size: p[2] || info.size || '',
    unit: 'تن',
    qty: 1,
    unitPrice: Number(info.price) || 0
  }
  const doc = buildProformaDoc([item], {
    now: new Date(), seq,
    customer: info.customer || '',
    vatIncluded: Boolean(info.vat),
    note: 'مقدار و مشخصات در این پیش‌نمایش قابل ویرایش است؛ تأیید نهایی پس از بررسی کارشناس انجام می‌شود.'
  })
  saveProformaRequest(storage, doc)
  const wrap = document.createElement('div')
  wrap.id = 'mlProformaModal'
  wrap.className = 'ml-pf-backdrop'
  wrap.innerHTML = `<div class="ml-pf-dialog" role="dialog" aria-modal="true" aria-labelledby="mlPfTitle" tabindex="-1">
    <div class="ml-pf-toolbar">
      <b id="mlPfTitle">پیش‌نمایش پیش‌فاکتور</b>
      <span class="ml-pf-ready">قالب متالینو آماده شد</span>
      <button type="button" class="ml-pf-btn" data-pf-print>چاپ / ذخیرهٔ PDF</button>
      <button type="button" class="ml-pf-btn ml-pf-btn--close" data-pf-close aria-label="بستن">بستن</button>
    </div>
    <div class="ml-pf-scroll">${proformaHtml(doc)}</div>
  </div>`
  document.body.appendChild(wrap)
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey) }
  const onKey = e => { if (e.key === 'Escape') close() }
  document.addEventListener('keydown', onKey)
  wrap.addEventListener('click', e => {
    if (e.target === wrap || e.target.closest('[data-pf-close]')) { close(); return }
    if (e.target.closest('[data-pf-print]')) printProforma(doc)
  })
  requestAnimationFrame(() => wrap.querySelector('.ml-pf-dialog')?.focus({ preventScroll: true }))
  try { window.dispatchEvent(new CustomEvent('metalino:proforma-created', { detail: doc })) } catch { /* ignore */ }
  return doc
}

export function printProforma(doc) {
  if (typeof window === 'undefined') return
  try {
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;inset:0;width:0;height:0;border:0;opacity:0'
    document.body.appendChild(frame)
    const d = frame.contentDocument
    d.open()
    d.write(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(doc.number)}</title><style>${proformaPrintCss()}</style></head><body>${proformaHtml(doc)}</body></html>`)
    d.close()
    const go = () => { try { frame.contentWindow.focus(); frame.contentWindow.print() } catch {} setTimeout(() => frame.remove(), 1200) }
    if (d.readyState === 'complete') setTimeout(go, 120) ; else frame.onload = () => setTimeout(go, 120)
  } catch {
    window.print()
  }
}

export function proformaPrintCss() {
  const b = PROFORMA_BRAND
  return `*{box-sizing:border-box}body{margin:0;padding:18px;background:#fff;font-family:Tahoma,'Segoe UI',sans-serif;color:#1f2e28}
.ml-pf{max-width:820px;margin:0 auto;border:1px solid ${b.green};border-radius:14px;overflow:hidden}
.ml-pf-head{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:16px 18px;background:linear-gradient(135deg,${b.deep},${b.green});color:${b.white}}
.ml-pf-brand{display:flex;align-items:center;gap:10px}.ml-pf-brand b{display:block;font-size:18px}.ml-pf-brand small{display:block;font-size:10px;letter-spacing:1px;opacity:.85}
.ml-pf-title{text-align:left}.ml-pf-title h2{margin:0 0 4px;font-size:17px;color:${b.white}}.ml-pf-title span{font-size:11px;opacity:.9}
.ml-pf-meta{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:12px 18px;background:#F7F4EC}
.ml-pf-meta div{display:flex;flex-direction:column;gap:2px}.ml-pf-meta small{font-size:10px;color:${b.mute}}.ml-pf-meta b{font-size:12px}
.ml-pf-table{width:100%;border-collapse:collapse;margin:0}.ml-pf-table th{background:${b.green};color:${b.white};font-size:11px;padding:8px 10px;text-align:right}
.ml-pf-table td{padding:9px 10px;border-bottom:1px solid #E3E7E2;font-size:12px;vertical-align:top}.ml-pf-table td small{display:block;color:${b.mute};font-size:10px;margin-top:2px}
.ml-pf-total{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 18px;background:#F7F4EC;border-top:2px solid ${b.orange}}
.ml-pf-total span{font-size:11px;color:${b.mute}}.ml-pf-total div{text-align:left}.ml-pf-total small{display:block;font-size:10px;color:${b.mute}}
.ml-pf-total b{font-size:18px;color:${b.deep}}.ml-pf-total i{font-style:normal;font-size:11px}
.ml-pf-note{margin:0;padding:10px 18px;font-size:11px;color:${b.mute};line-height:1.9}
.ml-pf-foot{padding:12px 18px;border-top:1px solid #E3E7E2;font-size:10px;color:${b.mute};line-height:1.9}.ml-pf-foot p{margin:0}
@media print{body{padding:0}.ml-pf{border-radius:0;max-width:none;border:0}}
@media(max-width:640px){.ml-pf-meta{grid-template-columns:repeat(2,1fr)}.ml-pf-head{flex-direction:column;align-items:flex-start}.ml-pf-title{text-align:right}}
`
}
