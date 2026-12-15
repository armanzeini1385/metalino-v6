import { ensureMlCatalog } from './catalogSource.js'
import { answerBuyerQuestion, BUYER_GUIDE_SOURCE_LABEL } from './buyerGuide.js'
import { askLocalBuyerGuide } from './aiBridge.js'
import { assistantForRole, authorizeAssistantAction, ASSISTANT_ACTIONS } from './accountAssistant.js'
import { canApplyPriceChange } from './basePrices.js'
import { parseSupplierPriceFile, evaluateSupplierPrices, buildProposedPriceCsv, saveSupplierReview, applySupplierApproved } from './supplierPrice.js'
import { auditCatalog, applyCleanSuggestions, canApplyClean } from './dataCleaner.js'
import { canManageMarkup, loadMarkup, previewMarkup, saveMarkup, resetMarkup, loadMarkupHistory, markupLabel } from './priceMarkup.js'
import { loadAhanPending, loadAhanHistory, saveAhanPending, applyAhanApproved } from './ahanpriceSync.js'
import { canUseProformaAssistant, buildProformaDraft, submitProformaDecision, loadProformaDrafts, UNPRICED_LABEL } from './preinvoiceAssistant.js'
import { loadGuestRequests, advanceGuestProforma } from './guestRequests.js'

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const fa = n => String(n == null ? '' : n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
const fmt = n => fa(String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '٬'))
const money = n => fmt(n) + ' تومان'

function storageSafe() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}
function notify(toast, message, tone = 'success') {
  try { if (typeof toast === 'function') { toast(message, tone); return } } catch { /* ignore */ }
  try { document.dispatchEvent(new CustomEvent('sazeyar:toast', { detail: { message, tone } })) } catch { /* ignore */ }
}

const CSS = `
.vs-backdrop{position:fixed;inset:0;z-index:1400;background:rgba(8,14,12,.55);display:flex;align-items:flex-end;justify-content:center;padding:0;overflow:auto}
@media(min-width:720px){.vs-backdrop{align-items:center;padding:1.2rem}}
.vs-dialog{background:#fff;color:#16211d;width:min(860px,100%);max-height:92vh;overflow:auto;border-radius:1.1rem 1.1rem 0 0;padding:1.1rem 1.1rem 1.4rem;direction:rtl;box-shadow:0 18px 60px rgba(0,0,0,.28)}
@media(min-width:720px){.vs-dialog{border-radius:1.1rem}}
.vs-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.7rem;margin-bottom:.7rem}
.vs-eyebrow{font-size:.66rem;font-weight:700;color:#0b6b4f;letter-spacing:.02em}
.vs-title{margin:.15rem 0 0;font-size:1.02rem;font-weight:800}
.vs-close{border:1px solid #d7e0dc;background:#fff;color:inherit;border-radius:999px;min-width:38px;min-height:38px;font-size:1.1rem;line-height:1;cursor:pointer}
.vs-body{display:grid;gap:.7rem;font-size:.8rem;line-height:1.9}
.vs-note{font-size:.72rem;line-height:1.85;border:1px dashed #c9d6d1;border-radius:.75rem;padding:.55rem .7rem;background:#f6faf8;color:#2a3b35}
.vs-error{border:1px solid rgba(161,37,27,.35);background:rgba(161,37,27,.07);color:#a1251b;border-radius:.7rem;padding:.5rem .7rem;font-size:.74rem;font-weight:600}
.vs-ok{border:1px solid rgba(11,107,79,.3);background:rgba(11,107,79,.07);color:#0b6b4f;border-radius:.7rem;padding:.5rem .7rem;font-size:.74rem;font-weight:600}
.vs-row{display:flex;flex-wrap:wrap;gap:.45rem;align-items:center}
.vs-btn{border:1px solid #cfdad5;background:#fff;color:#16211d;border-radius:.7rem;padding:.5rem .85rem;min-height:40px;font-size:.76rem;font-weight:700;cursor:pointer}
.vs-btn--primary{background:#0b6b4f;border-color:#0b6b4f;color:#fff}
.vs-btn--danger{background:#a1251b;border-color:#a1251b;color:#fff}
.vs-btn:disabled{opacity:.5;cursor:not-allowed}
.vs-input,.vs-select,.vs-textarea{width:100%;border:1px solid #cfdad5;border-radius:.65rem;padding:.5rem .65rem;font:inherit;font-size:.78rem;color:#16211d;background:#fff}
.vs-textarea{min-height:96px;resize:vertical;line-height:1.8}
.vs-label{display:grid;gap:.25rem;font-size:.72rem;font-weight:700;color:#374842}
.vs-answer{white-space:pre-wrap;background:#f6faf8;border:1px solid #d7e6df;border-radius:.7rem;padding:.6rem .75rem;font-size:.78rem;line-height:2}
.vs-table{width:100%;border-collapse:collapse;font-size:.7rem}
.vs-table th,.vs-table td{border-bottom:1px solid #e4ece8;padding:.4rem .35rem;text-align:right;vertical-align:top}
.vs-table th{font-weight:700;color:#3c4e48;background:#f6faf8}
.vs-table-wrap{overflow:auto;border:1px solid #e0e9e5;border-radius:.7rem;max-height:320px}
.vs-chip{display:inline-flex;align-items:center;border-radius:999px;padding:.1rem .55rem;font-size:.66rem;font-weight:700;border:1px solid #d7e0dc;white-space:nowrap}
.vs-chip--ok{color:#0b6b4f;border-color:rgba(11,107,79,.35);background:rgba(11,107,79,.08)}
.vs-chip--review{color:#8a5a00;border-color:rgba(138,90,0,.3);background:rgba(138,90,0,.08)}
.vs-chip--error{color:#a1251b;border-color:rgba(161,37,27,.3);background:rgba(161,37,27,.08)}
.vs-summary{display:flex;flex-wrap:wrap;gap:.4rem}
.vs-muted{font-size:.68rem;color:#5c6b66}
.vs-list{margin:0;padding-inline-start:1.1rem;display:grid;gap:.25rem;font-size:.75rem}
.vs-grid2{display:grid;gap:.6rem;grid-template-columns:1fr}
@media(min-width:720px){.vs-grid2{grid-template-columns:1fr 1fr}}
.vs-kv{display:grid;grid-template-columns:auto 1fr;gap:.25rem .6rem;font-size:.74rem}
.vs-kv b{font-weight:700;color:#3c4e48}
.vs-suggest{display:flex;flex-wrap:wrap;gap:.4rem}
.vs-suggest button{border:1px dashed #b9c8c2;background:#fff;border-radius:999px;padding:.35rem .7rem;font-size:.7rem;cursor:pointer;color:#27423a}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('vs-styles')) return
  const style = document.createElement('style')
  style.id = 'vs-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

function closeModal(id) {
  const el = document.getElementById(id)
  if (el) el.remove()
}

const openModals = new Set()
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return
    for (const id of [...openModals]) { closeModal(id); openModals.delete(id) }
  })
}

function openShell(id, { eyebrow = 'دستیار متالینو', title = '', inner = '' } = {}) {
  ensureStyles()
  closeModal(id)
  const wrap = document.createElement('div')
  wrap.id = id
  wrap.className = 'vs-backdrop'
  wrap.innerHTML = `<div class="vs-dialog" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1">
    <div class="vs-head">
      <div><span class="vs-eyebrow">${esc(eyebrow)}</span><h3 class="vs-title"></h3></div>
      <button type="button" class="vs-close" data-vs-close aria-label="بستن">×</button>
    </div>
    <div class="vs-body" data-vs-body>${inner}</div>
  </div>`
  wrap.querySelector('.vs-title').textContent = title
  wrap.addEventListener('click', e => {
    if (e.target === wrap || (e.target instanceof Element && e.target.closest('[data-vs-close]'))) {
      closeModal(id); openModals.delete(id)
    }
  })
  document.body.appendChild(wrap)
  openModals.add(id)
  const dialog = wrap.querySelector('.vs-dialog')
  requestAnimationFrame(() => dialog?.focus({ preventScroll: true }))
  return wrap
}

function table(headers, rows) {
  if (!rows.length) return '<p class="vs-muted">موردی برای نمایش نیست.</p>'
  return `<div class="vs-table-wrap"><table class="vs-table"><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}

function statusChip(status, label) {
  const cls = status === 'ok' ? 'ok' : status === 'review' ? 'review' : 'error'
  return `<span class="vs-chip vs-chip--${cls}">${esc(label || '')}</span>`
}

/* ---------------- راهنمای خریدار (شمارهٔ ۴) ---------------- */
export async function openBuyerGuideModal({ catalog = [], toast } = {}) {
  let list = Array.isArray(catalog) && catalog.length ? catalog : await ensureMlCatalog()
  const wrap = openShell('vsBuyerGuide', {
    eyebrow: 'راهنمای خریدار سایت',
    title: 'راهنمای خریدار متالینو',
    inner: `
      <p class="vs-note">پاسخ‌ها فقط از روی فهرست کالای متالینو داده می‌شود و با برچسب منبع مشخص است. اگر کلید مدل زبانی روی سرویس محلی تنظیم باشد، همان پاسخ بر اساس شواهد فهرست بازنویسی می‌شود؛ در غیر این صورت موتور قاعده‌محور محلی پاسخ می‌دهد.</p>
      <label class="vs-label">پرسش شما
        <input class="vs-input" type="text" data-vs-bg-q placeholder="مثلاً میلگرد ۱۲ ذوب آهن دارید؟">
      </label>
      <div class="vs-suggest" data-vs-bg-samples>
        <button type="button" data-vs-bg-sample="میلگرد ۱۲ دارید؟">میلگرد ۱۲ دارید؟</button>
        <button type="button" data-vs-bg-sample="تیرآهن ۱۴ کدام کارخانه‌ها موجود است؟">تیرآهن ۱۴</button>
        <button type="button" data-vs-bg-sample="برای سقف ساختمان چه سایزی لازم است؟">سؤال سایز و سازه</button>
      </div>
      <div class="vs-row"><button type="button" class="vs-btn vs-btn--primary" data-vs-bg-ask>پرسیدن</button></div>
      <div data-vs-bg-result aria-live="polite"></div>`
  })
  const body = wrap.querySelector('[data-vs-body]')
  const input = wrap.querySelector('[data-vs-bg-q]')
  const resultBox = wrap.querySelector('[data-vs-bg-result]')

  const ask = async () => {
    const q = input.value.trim()
    if (!q) { resultBox.innerHTML = '<div class="vs-error">پرسش خود را بنویسید.</div>'; input.focus(); return }
    const rule = answerBuyerQuestion(q, list)
    const render = (res, modeNote = '') => {
      const badge = res.mode === 'llm' ? 'پاسخ با مدل زبانی، مستند به فهرست' : 'پاسخ با موتور قاعده‌محور محلی'
      const evidenceRows = (res.evidence || []).map(e => [
        esc(e.name), esc(e.factory || '—'), esc(e.size || '—'), esc(e.category || '—'), esc(e.priceLabel)
      ])
      resultBox.innerHTML = `
        <div class="vs-note"><b>${esc(res.sourceLabel || BUYER_GUIDE_SOURCE_LABEL)}</b> · ${esc(badge)}${modeNote ? ' · ' + esc(modeNote) : ''}</div>
        <div class="vs-answer" data-vs-bg-answer>${esc(res.answer || '')}</div>
        ${evidenceRows.length ? table(['کالا', 'کارخانه', 'سایز', 'دسته', 'قیمت ثبت‌شده در فهرست'], evidenceRows) : ''}
        ${res.suggestion ? `<div class="vs-note"><b>راه ثبت درخواست:</b> ${esc(res.suggestion)}</div>` : ''}`
    }
    render({ ...rule, mode: 'rules' })
    try {
      const llm = await askLocalBuyerGuide(q, list, { timeoutMs: 3500 })
      if (llm && llm.mode === 'llm' && llm.answer) render(llm)
      else if (llm && llm.mode === 'rules' && llm.fallbackReason && llm.fallbackReason !== 'not_configured') render({ ...rule, mode: 'rules' }, 'سرویس مدل در دسترس نبود؛ موتور قاعده‌محور پاسخ داد')
    } catch { /* rules answer already shown */ }
  }
  wrap.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return
    const sample = e.target.closest('[data-vs-bg-sample]')
    if (sample) { input.value = sample.dataset.vsBgSample || ''; ask(); return }
    if (e.target.closest('[data-vs-bg-ask]')) ask()
  })
  input?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ask() } })
  input?.focus()
}

/* ---------------- دستیار حساب (شمارهٔ ۸) ---------------- */
const ACTION_HINTS = {
  'buyer.guide': 'در صفحهٔ محصولات، دکمهٔ «راهنمای خریدار» یا همین‌جا قابل استفاده است.',
  'supplier.read': 'در صفحهٔ قیمت، دکمهٔ «خواندن فایل قیمت تأمین‌کننده» فایل را می‌خواند.',
  'supplier.apply': 'در صفحهٔ قیمت، پس از بررسی فایل، دکمهٔ «ثبت موارد سالم» فعال است.',
  'catalog.clean.audit': 'در صفحهٔ قیمت، دکمهٔ «تمیزکار داده» فهرست کالا را بازرسی می‌کند.',
  'catalog.clean.apply': 'در صفحهٔ قیمت، دکمهٔ «تمیزکار داده» و سپس «اعمال اصلاحات» فعال است.',
  'ahan.review': 'در صفحهٔ قیمت، دکمهٔ «همگام‌ساز آهن‌پرایس» گزارش را نشان می‌دهد.',
  'ahan.apply': 'در صفحهٔ قیمت، در پنجرهٔ همگام‌ساز، دکمهٔ «ثبت موارد سالم» فعال است.',
  'proforma.draft': 'در پنجرهٔ دستیار پیش‌فاکتور (صفحهٔ پیش‌فاکتورها) پیش‌نویس ساخته می‌شود.',
  'proforma.decide': 'در پنجرهٔ دستیار پیش‌فاکتور، دکمه‌های تأیید و رد فعال است.',
  'proforma.create': 'در صفحهٔ پیش‌فاکتورها، دکمهٔ «پیش‌فاکتور جدید» در دسترس است.',
  'price.markup': 'در صفحهٔ قیمت، دکمهٔ «درصد مدیریت» فقط برای مدیران فعال است.',
  'daily.report': 'گزارش صبحگاهی از دادهٔ محلی رویدادها و درخواست‌ها آماده می‌شود.',
  'warehouse.check': 'بررسی موجودی از دادهٔ انبار و کاتالوگ انجام می‌شود.',
  'finance.review': 'بررسی مالی در صفحهٔ پیش‌فاکتورها (تأیید مالی) انجام می‌شود.',
  'sales.followup': 'پیگیری فروش از پرونده‌های ارجاعی کار روزانه انجام می‌شود.',
  'support.answer': 'پاسخ پشتیبانی از راهنمای خریدار و متن‌های موجود آماده می‌شود.',
  'marketing.content': 'محتوای بازاریابی در بخش محتوا آماده می‌شود.',
  'qc.check': 'بازرسی کنترل کیفیت در بخش مربوط به همان حساب انجام می‌شود.',
  'tech.ticket': 'درخواست فنی در بخش پشتیبانی فنی ثبت می‌شود.',
  'customer.self': 'مشاهدهٔ کالا و ثبت درخواست از صفحه‌های عمومی سایت انجام می‌شود.',
  'vendor.catalog': 'ثبت کالا و قیمت پیشنهادی از پنل فروشنده انجام می‌شود.'
}

export function openAccountAssistantModal({ role, storage = storageSafe(), toast, catalog = [] } = {}) {
  const profile = assistantForRole(role)
  const options = Object.keys(ASSISTANT_ACTIONS).map(code => `<option value="${esc(code)}">${esc(ASSISTANT_ACTIONS[code])}</option>`).join('')
  const wrap = openShell('vsAccountAssistant', {
    eyebrow: 'دستیار حساب',
    title: profile.title,
    inner: `
      <div class="vs-kv">
        <b>حساب:</b><span>${esc(profile.label)}</span>
        <b>وظایف:</b><span>${esc(profile.tasks.join('، '))}</span>
      </div>
      <div class="vs-note">اختیارهای مجاز این حساب در کد:</div>
      <div class="vs-suggest" data-vs-account-actions>${profile.actions.map(a => `<button type="button" data-vs-account-action="${esc(a.code)}">${esc(a.label)}</button>`).join('')}</div>
      <div data-vs-account-msg aria-live="polite"></div>
      <div class="vs-note"><b>قواعد:</b><ul class="vs-list">${profile.restrictions.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>
      <div class="vs-grid2" style="align-items:end">
        <label class="vs-label">آزمایش اختیار: این کار را انجام بده
          <select class="vs-select" data-vs-account-select>${options}</select>
        </label>
        <div class="vs-row"><button type="button" class="vs-btn vs-btn--primary" data-vs-account-run>بررسی و اجرا</button></div>
      </div>`
  })
  const msg = wrap.querySelector('[data-vs-account-msg]')
  const select = wrap.querySelector('[data-vs-account-select]')
  wrap.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return
    const chip = e.target.closest('[data-vs-account-action]')
    if (chip) { select.value = chip.dataset.vsAccountAction || ''; run() }
    else if (e.target.closest('[data-vs-account-run]')) run()
  })
  function run() {
    const action = select?.value || ''
    const auth = authorizeAssistantAction({ role, action, storage, actor: role })
    if (!auth.allowed) {
      msg.innerHTML = `<div class="vs-error" data-vs-account-denied>${esc(auth.message)}</div>`
      notify(toast, auth.message, 'error')
      return
    }
    const hint = ACTION_HINTS[action] || 'این کار در اختیار حساب شماست.'
    msg.innerHTML = `<div class="vs-ok">${esc(hint)}</div>`
    if (action === 'buyer.guide') openBuyerGuideModal({ catalog, toast })
  }
}

/* ---------------- خوانندهٔ فایل قیمت تأمین‌کننده (شمارهٔ ۲) ---------------- */
export async function openSupplierAssistantModal({ role, storage = storageSafe(), catalog = [], toast, onChange } = {}) {
  let list = Array.isArray(catalog) && catalog.length ? catalog : await ensureMlCatalog()
  const allowedApply = canApplyPriceChange(role)
  const state = { text: '', fileName: '', evaluation: null, applied: null, error: '' }
  const wrap = openShell('vsSupplierAssistant', {
    eyebrow: 'خوانندهٔ فایل قیمت تأمین‌کننده',
    title: 'دستیار قیمت تأمین‌کننده',
    inner: '<div data-vs-sup-body></div>'
  })
  const body = wrap.querySelector('[data-vs-sup-body]')

  const render = () => {
    const ev = state.evaluation
    body.innerHTML = `
      <p class="vs-note">فایل متنی (سی‌اس‌وی، تب‌جدا یا نقطه‌ویرگول‌جدا) را اینجا بچسبانید یا انتخاب کنید. ستون‌ها: کد کالا، نام، قیمت، واحد، ارز (اختیاری)، کارخانه، سایز. قیمت ریال به تومان تبدیل می‌شود (÷ ۱۰). فقط ردیف‌های «سالم» قابل ثبت‌اند؛ «نیازمند بررسی» و «خطا» عمداً ثبت نمی‌شوند و علتشان نوشته می‌شود.</p>
      <label class="vs-label">متن فایل قیمت
        <textarea class="vs-textarea" data-vs-sup-text placeholder="sku,name,price,unit,currency,factory,size">${esc(state.text)}</textarea>
      </label>
      <div class="vs-row">
        <label class="vs-btn" style="display:inline-flex;align-items:center;gap:.4rem">انتخاب فایل<input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" data-vs-sup-file style="display:none"></label>
        <button type="button" class="vs-btn vs-btn--primary" data-vs-sup-run>بررسی فایل</button>
        ${ev ? `<button type="button" class="vs-btn" data-vs-sup-csv>دریافت فایل قیمت پیشنهادی</button>` : ''}
      </div>
      ${state.error ? `<div class="vs-error" role="alert">${esc(state.error)}</div>` : ''}
      ${ev ? `
        <div class="vs-summary" data-vs-sup-summary>
          <span class="vs-chip">کل: ${fa(ev.summary.total)}</span>
          <span class="vs-chip vs-chip--ok">سالم: ${fa(ev.summary.ok)}</span>
          <span class="vs-chip vs-chip--review">نیازمند بررسی: ${fa(ev.summary.review)}</span>
          <span class="vs-chip vs-chip--error">خطا: ${fa(ev.summary.error)}</span>
        </div>
        ${table(['خط', 'کد', 'کالا', 'قیمت (تومان)', 'قیمت فعلی', 'وضعیت', 'علت'], ev.rows.map(r => [
          fa(r.line), esc(r.sku || '—'), esc(r.productName || r.rawName || '—'), r.price ? money(r.price) : '—',
          r.currentPrice ? money(r.currentPrice) : '—', statusChip(r.status, r.statusLabel), esc(r.reason || '—')
        ]))}
        <div class="vs-row">
          <button type="button" class="vs-btn vs-btn--primary" data-vs-sup-apply ${allowedApply && !state.applied && ev.summary.ok > 0 ? '' : 'disabled'}>ثبت فقط موارد سالم (${fa(ev.summary.ok)})</button>
          <span class="vs-muted">${allowedApply ? (state.applied ? 'ثبت انجام شد.' : 'قیمت قبلی برای هر کالا نگه داشته می‌شود؛ بقیه ردیف‌ها ثبت نمی‌شوند.') : 'ثبت قیمت فقط برای کارمند اداری یا نقش‌های مدیریتی مجاز است.'}</span>
        </div>
        ${state.applied ? `<div class="vs-ok" data-vs-sup-applied>ثبت شد: ${fa(state.applied.applied)} کالا · ثبت‌نشده: ${fa(state.applied.skipped)} ردیف (با علت در تاریخچه و رویدادنگاری)</div>` : ''}
        ${state.applied?.skippedRows?.length ? table(['خط', 'کد', 'کالا', 'وضعیت', 'علت ثبت‌نشدن'], state.applied.skippedRows.map(r => [fa(r.line), esc(r.sku || '—'), esc(r.productName || '—'), statusChip(r.status, r.status), esc(r.reason || '—')])) : ''}
      ` : ''}`
  }

  const run = () => {
    state.text = body.querySelector('[data-vs-sup-text]')?.value || ''
    state.evaluation = null; state.applied = null; state.error = ''
    const parsed = parseSupplierPriceFile(state.text)
    if (!parsed.length) { state.error = 'در متن واردشده ردیف قیمتی پیدا نشد.'; render(); return }
    const evaluation = evaluateSupplierPrices(parsed, list, { storage })
    state.evaluation = evaluation
    saveSupplierReview(storage, evaluation, { fileName: state.fileName || 'متن چسبانده‌شده' })
    render()
    notify(toast, `فایل بررسی شد: ${fa(evaluation.summary.ok)} سالم، ${fa(evaluation.summary.review)} نیازمند بررسی، ${fa(evaluation.summary.error)} خطا.`)
  }

  wrap.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return
    if (e.target.closest('[data-vs-sup-run]')) { run(); return }
    if (e.target.closest('[data-vs-sup-apply]')) {
      if (!state.evaluation || !canApplyPriceChange(role)) return
      try {
        state.applied = applySupplierApproved(storage, state.evaluation, { role, actor: role })
        onChange?.()
        render()
        notify(toast, `ثبت شد: ${fa(state.applied.applied)} کالا؛ ${fa(state.applied.skipped)} ردیف ثبت نشد.`)
      } catch (err) { state.error = String(err.message || err); render() }
      return
    }
    if (e.target.closest('[data-vs-sup-csv]')) {
      if (!state.evaluation) return
      const csv = buildProposedPriceCsv(state.evaluation)
      try {
        const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'metalino-proposed-prices.csv'
        document.body.appendChild(a); a.click(); a.remove()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
        notify(toast, 'فایل قیمت پیشنهادی آماده شد.')
      } catch { state.error = 'ساخت فایل ممکن نشد.'; render() }
    }
  })
  wrap.addEventListener('change', async e => {
    const input = e.target instanceof Element ? e.target.closest('[data-vs-sup-file]') : null
    if (!input || !input.files?.[0]) return
    const file = input.files[0]
    state.fileName = file.name
    try {
      state.text = await file.text()
      const area = body.querySelector('[data-vs-sup-text]')
      if (area) area.value = state.text
      run()
    } catch { state.error = 'خواندن فایل ممکن نشد.'; render() }
  })
  render()
}

/* ---------------- تمیزکار داده و قیمت (شمارهٔ ۱) ---------------- */
export async function openDataCleanerModal({ role, storage = storageSafe(), catalog = [], toast, onChange } = {}) {
  let list = Array.isArray(catalog) && catalog.length ? catalog : await ensureMlCatalog()
  const audit = auditCatalog(list)
  const allowed = canApplyClean(role)
  const state = { applied: null }
  const wrap = openShell('vsDataCleaner', {
    eyebrow: 'تمیزکار داده و قیمت',
    title: 'بازرسی فهرست کالا',
    inner: '<div data-vs-clean-body></div>'
  })
  const body = wrap.querySelector('[data-vs-clean-body]')
  const render = () => {
    const s = audit.summary
    body.innerHTML = `
      <p class="vs-note">بازرسی روی ${fa(s.total)} کالای فهرست انجام شد. غلط املایی/فاصله و واحد نامعتبر «پیشنهاد اصلاح» دارند؛ قیمت نامعتبر، صفر، خالی یا ردیف تکراری فقط برای بررسی دستی علامت‌گذاری می‌شوند و هیچ قیمتی حدس زده یا خودکار عوض نمی‌شود.</p>
      <div class="vs-summary">
        <span class="vs-chip vs-chip--ok">بدون اشکال: ${fa(s.clean)}</span>
        <span class="vs-chip vs-chip--ok">قابل اصلاح خودکار: ${fa(s.fixable)}</span>
        <span class="vs-chip vs-chip--review">نیازمند بررسی دستی: ${fa(s.review)}</span>
      </div>
      ${table(['کد', 'کالا', 'فیلد', 'مشکل', 'مقدار فعلی', 'پیشنهاد', 'نوع'], audit.issues.slice(0, 200).map(i => [
        esc(i.sku || '—'), esc(i.productName || '—'), esc(i.field === 'name' ? 'نام' : i.field === 'factory' ? 'کارخانه' : i.field === 'size' ? 'سایز' : i.field === 'category' ? 'دسته' : i.field === 'unit' ? 'واحد' : i.field === 'price' ? 'قیمت' : 'ردیف'),
        esc(i.message), esc(i.current || '—'), esc(i.suggestion || '—'),
        i.severity === 'fixable' ? '<span class="vs-chip vs-chip--ok">قابل اصلاح</span>' : '<span class="vs-chip vs-chip--review">بررسی دستی</span>'
      ]))}
      ${audit.issues.length > 200 ? `<p class="vs-muted">فقط ۲۰۰ مورد اول نمایش داده شد؛ مجموع ${fa(audit.issues.length)} مورد.</p>` : ''}
      <div class="vs-row">
        <button type="button" class="vs-btn vs-btn--primary" data-vs-clean-apply ${allowed && s.fixable > 0 && !state.applied ? '' : 'disabled'}>اعمال اصلاحات متنی و واحدی پیشنهادی</button>
        <span class="vs-muted">${allowed ? 'قیمت‌ها هرگز خودکار تغییر نمی‌کنند؛ فقط فیلدهای متنی و واحد ذخیره می‌شود.' : 'اعمال اصلاحات فقط برای کارمند اداری یا نقش‌های مدیریتی مجاز است.'}</span>
      </div>
      ${state.applied ? `<div class="vs-ok" data-vs-clean-applied>اعمال شد: ${fa(state.applied.applied)} مورد · برای بررسی دستی کنار گذاشته شد: ${fa(state.applied.skippedCount)} مورد</div>` : ''}
      ${state.applied?.items?.length ? table(['کد', 'فیلد', 'از', 'به'], state.applied.items.slice(0, 100).map(a => [esc(a.sku || '—'), esc(a.field), esc(a.from || '—'), esc(a.to || '—')])) : ''}`
  }
  wrap.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return
    if (!e.target.closest('[data-vs-clean-apply]') || state.applied || !canApplyClean(role)) return
    try {
      state.applied = applyCleanSuggestions(storage, audit, { role, actor: role })
      onChange?.()
      render()
      notify(toast, `اصلاحات اعمال شد: ${fa(state.applied.applied)} مورد.`)
    } catch (err) { notify(toast, String(err.message || err), 'error') }
  })
  render()
}

/* ---------------- ابزار درصد مدیریت (شمارهٔ ۱۶) ---------------- */
export function openMarkupModal({ role, storage = storageSafe(), toast, onChange } = {}) {
  const allowed = canManageMarkup(role)
  const state = { preview: null, error: '' }
  const wrap = openShell('vsMarkup', {
    eyebrow: 'ابزار درصد مدیریت',
    title: 'ضریب درصدی قیمت‌ها',
    inner: '<div data-vs-mk-body></div>'
  })
  const body = wrap.querySelector('[data-vs-mk-body]')
  const render = () => {
    if (!allowed) {
      body.innerHTML = '<div class="vs-error" data-vs-mk-denied>تغییر ضریب قیمت فقط برای نقش‌های مدیریتی (مدیر یا مدیر ارشد) مجاز است. این ابزار برای حساب شما غیرفعال است.</div>'
      return
    }
    const cur = loadMarkup(storage)
    const history = loadMarkupHistory(storage).slice(0, 10)
    const percentVal = state.percent != null ? state.percent : cur.percent
    const enabledVal = state.enabled != null ? state.enabled : cur.enabled
    body.innerHTML = `
      <p class="vs-note">ضریب جدا از قیمت پایه ذخیره می‌شود؛ قیمت پایهٔ کاتالوگ دست‌نخورده می‌ماند و با خاموش‌کردن ضریب همه‌چیز به حالت قبل برمی‌گردد. تغییر فقط برای مدیر و مدیر ارشد است و در تاریخچه و رویدادنگاری ثبت می‌شود.</p>
      <div class="vs-kv">
        <b>وضعیت فعلی:</b><span data-vs-mk-current>${esc(markupLabel(cur))} ${cur.enabled ? '(روشن)' : '(خاموش)'}</span>
        <b>آخرین تغییر:</b><span>${cur.updatedAt ? esc(cur.updatedAt) + ' · ' + esc(cur.updatedBy || '—') : 'ثبت نشده'}</span>
      </div>
      <div class="vs-grid2">
        <label class="vs-label">درصد ضریب (بین منفی ۹۰ تا ۵۰۰)
          <input class="vs-input" type="number" step="0.1" min="-90" max="500" data-vs-mk-percent value="${esc(percentVal)}">
        </label>
        <label class="vs-label">وضعیت
          <select class="vs-select" data-vs-mk-enabled>
            <option value="1" ${enabledVal ? 'selected' : ''}>روشن</option>
            <option value="0" ${!enabledVal ? 'selected' : ''}>خاموش</option>
          </select>
        </label>
      </div>
      <div class="vs-row">
        <button type="button" class="vs-btn" data-vs-mk-preview>پیش‌نمایش قبل از اعمال</button>
        <button type="button" class="vs-btn vs-btn--primary" data-vs-mk-save>ذخیره و اعمال</button>
        <button type="button" class="vs-btn" data-vs-mk-reset>بازگشت به بدون ضریب</button>
      </div>
      ${state.error ? `<div class="vs-error" role="alert">${esc(state.error)}</div>` : ''}
      ${state.preview ? `<div class="vs-ok" data-vs-mk-preview-box>پیش‌نمایش: نمونهٔ قیمت پایه ${money(state.preview.sampleBase)} ← با ضریب ${esc(markupLabel(state.preview.after))} می‌شود ${money(state.preview.sampleResult)}</div>` : ''}
      <div class="vs-note" data-vs-mk-history><b>تاریخچهٔ تغییرات (${fa(history.length)} مورد اخیر):</b>
        ${history.length ? `<ul class="vs-list">${history.map(h => `<li>${esc(h.at || '')} · ${esc(markupLabel(h.after))} · ${h.after?.enabled ? 'روشن' : 'خاموش'} · توسط ${esc(h.actor || h.role || '—')}</li>`).join('')}</ul>` : '<span class="vs-muted">هنوز تغییری ثبت نشده است.</span>'}
      </div>`
  }
  const readForm = () => {
    state.percent = body.querySelector('[data-vs-mk-percent]')?.value
    state.enabled = body.querySelector('[data-vs-mk-enabled]')?.value === '1'
    return { percent: Number(state.percent), enabled: state.enabled }
  }
  wrap.addEventListener('click', e => {
    if (!(e.target instanceof Element) || !allowed) return
    if (e.target.closest('[data-vs-mk-preview]')) {
      try {
        const f = readForm()
        state.preview = previewMarkup(storage, { percent: f.percent, enabled: f.enabled })
        state.error = ''
      } catch (err) { state.error = String(err.message || err); state.preview = null }
      render(); return
    }
    if (e.target.closest('[data-vs-mk-save]')) {
      try {
        const f = readForm()
        saveMarkup(storage, { percent: f.percent, enabled: f.enabled, role, actor: role })
        state.error = ''; state.preview = null
        onChange?.()
        render()
        notify(toast, 'ضریب درصدی ذخیره شد؛ قیمت‌ها از نو محاسبه می‌شوند.')
      } catch (err) { state.error = String(err.message || err); render() }
      return
    }
    if (e.target.closest('[data-vs-mk-reset]')) {
      try {
        resetMarkup(storage, { role, actor: role })
        state.error = ''; state.preview = null; state.percent = 0; state.enabled = false
        onChange?.()
        render()
        notify(toast, 'ضریب خاموش و به حالت بدون ضریب برگشت.')
      } catch (err) { state.error = String(err.message || err); render() }
    }
  })
  render()
}

/* ---------------- همگام‌ساز آهن‌پرایس (شمارهٔ ۱۵) ---------------- */
export function openAhanSyncModal({ role, storage = storageSafe(), toast, onChange } = {}) {
  const allowedApply = canApplyPriceChange(role)
  const state = { error: '', applied: null }
  const wrap = openShell('vsAhanSync', {
    eyebrow: 'همگام‌ساز ساعت‌به‌ساعت آهن‌پرایس',
    title: 'بازبینی قیمت‌های آهن‌پرایس',
    inner: '<div data-vs-ahan-body></div>'
  })
  const body = wrap.querySelector('[data-vs-ahan-body]')
  const render = () => {
    const pending = loadAhanPending(storage)
    const history = loadAhanHistory(storage).slice(0, 5)
    const rows = Array.isArray(pending?.rows) ? pending.rows : []
    body.innerHTML = `
      <p class="vs-note">گزارش خام این بخش با اجرای محلی «همگام‌سازی قیمت» یا پیک ساعت‌به‌ساعت ساخته می‌شود؛ قیمت سایت به تومان تبدیل می‌شود (ریال ÷ ۱۰) و هیچ قیمتی حدس زده نمی‌شود. فقط ردیف‌های «سالم» و آن هم بعد از تأیید کارمند ثبت می‌شوند و قیمت قبلی ذخیره می‌شود. اگر ساختار سایت عوض شود، خطا ثبت می‌شود.</p>
      <div class="vs-row">
        <label class="vs-btn" style="display:inline-flex;align-items:center;gap:.4rem">بارگذاری گزارش همگام‌ساز (فایل JSON)<input type="file" accept=".json,application/json" data-vs-ahan-file style="display:none"></label>
        <span class="vs-muted">خروجی: <span dir="ltr">.metalino-local/ahanprice/latest.json</span></span>
      </div>
      ${state.error ? `<div class="vs-error" role="alert">${esc(state.error)}</div>` : ''}
      ${!pending ? `<div class="vs-note" data-vs-ahan-empty>گزارش همگام‌سازی آماده‌ای وجود ندارد. پس از اجرای محلی همگام‌ساز، فایل گزارش را اینجا بارگذاری کنید تا ردیف‌ها دسته‌بندی و برای تأیید شما نمایش داده شوند.</div>` : `
        <div class="vs-kv">
          <b>زمان دریافت:</b><span>${esc(pending.fetchedAt || '—')}</span>
          <b>صفحه‌ها:</b><span>${fa(pending.pages || 0)}</span>
          <b>وضعیت تأیید:</b><span>${pending.appliedAt ? 'ثبت‌شده در ' + esc(pending.appliedAt) + ' توسط ' + esc(pending.appliedBy || '—') : 'در انتظار تأیید کارمند'}</span>
        </div>
        ${pending.pageErrors?.length ? `<div class="vs-error">خطاهای صفحه: ${esc(pending.pageErrors.map(e => (e.url || '') + ': ' + (e.error || '')).join(' | '))}</div>` : ''}
        <div class="vs-summary" data-vs-ahan-summary>
          <span class="vs-chip">کل: ${fa(pending.summary?.total || 0)}</span>
          <span class="vs-chip vs-chip--ok">سالم: ${fa(pending.summary?.ok || 0)}</span>
          <span class="vs-chip vs-chip--review">نیازمند بررسی: ${fa(pending.summary?.review || 0)}</span>
          <span class="vs-chip vs-chip--error">خطا: ${fa(pending.summary?.error || 0)}</span>
        </div>
        ${table(['ردیف', 'کد', 'کالا در فهرست', 'عنوان سایت', 'قیمت سایت (تومان)', 'قیمت فعلی', 'تاریخ سایت', 'وضعیت', 'علت'], rows.slice(0, 300).map(r => [
          fa(r.index || ''), esc(r.sku || '—'), esc(r.productName || '—'), esc(r.siteTitle || '—'), r.price ? money(r.price) : '—',
          r.currentPrice ? money(r.currentPrice) : '—', esc(r.date || '—'), statusChip(r.status, r.statusLabel), esc(r.reason || '—')
        ]))}
        <div class="vs-row">
          <button type="button" class="vs-btn vs-btn--primary" data-vs-ahan-apply ${allowedApply && !pending.appliedAt && (pending.summary?.ok || 0) > 0 && !state.applied ? '' : 'disabled'}>تأیید و ثبت فقط ردیف‌های سالم (${fa(pending.summary?.ok || 0)})</button>
          <span class="vs-muted">${allowedApply ? (pending.appliedAt ? 'این گزارش قبلاً ثبت شده است.' : 'ردیف‌های نیازمند بررسی و خطا ثبت نمی‌شوند.') : 'ثبت قیمت فقط برای کارمند اداری یا نقش‌های مدیریتی مجاز است.'}</span>
        </div>
        ${state.applied ? `<div class="vs-ok" data-vs-ahan-applied>ثبت شد: ${fa(state.applied.applied)} کالا · ثبت‌نشده: ${fa(state.applied.skipped)} ردیف</div>` : ''}
      `}
      ${history.length ? `<div class="vs-note"><b>تاریخچهٔ ثبت‌ها:</b><ul class="vs-list">${history.map(h => `<li>${esc(h.at || '')} · ثبت‌شده ${fa(h.appliedCount || 0)} · ثبت‌نشده ${fa(h.skippedCount || 0)} · توسط ${esc(h.actor || h.role || '—')}</li>`).join('')}</ul></div>` : ''}`
  }
  wrap.addEventListener('click', e => {
    if (!(e.target instanceof Element) || !e.target.closest('[data-vs-ahan-apply]')) return
    const pending = loadAhanPending(storage)
    if (!pending || pending.appliedAt || state.applied || !canApplyPriceChange(role)) return
    try {
      state.applied = applyAhanApproved(storage, pending, { role, actor: role })
      state.error = ''
      onChange?.()
      render()
      notify(toast, `ثبت شد: ${fa(state.applied.applied)} کالا از آهن‌پرایس.`)
    } catch (err) { state.error = String(err.message || err); render() }
  })
  wrap.addEventListener('change', async e => {
    const input = e.target instanceof Element ? e.target.closest('[data-vs-ahan-file]') : null
    if (!input || !input.files?.[0]) return
    try {
      const data = JSON.parse(await input.files[0].text())
      if (!data || !Array.isArray(data.rows) || !data.summary) throw new Error('ساختار فایل گزارش همگام‌ساز معتبر نیست.')
      saveAhanPending(storage, data)
      state.error = ''; state.applied = null
      render()
      notify(toast, 'گزارش همگام‌ساز بارگذاری شد؛ در انتظار تأیید شماست.')
    } catch (err) { state.error = String(err.message || err); render() }
  })
  render()
}

/* ---------------- دستیار پیش‌فاکتور کارمند اداری (شمارهٔ ۳) ---------------- */
export async function openProformaAssistantModal({ role, storage = storageSafe(), catalog = [], toast, onChange } = {}) {
  if (!canUseProformaAssistant(role)) {
    const wrap = openShell('vsProformaAssistant', {
      eyebrow: 'دستیار پیش‌فاکتور',
      title: 'دستیار پیش‌فاکتور کارمند اداری',
      inner: '<div class="vs-error" data-vs-pf-denied>تأیید یا رد پیش‌نویس پیش‌فاکتور فقط برای کارمند اداری یا نقش‌های مدیریتی مجاز است. برای حساب شما این بخش فقط نمایشی نیست و غیرفعال است.</div>'
    })
    return wrap
  }
  const list = Array.isArray(catalog) && catalog.length ? catalog : await ensureMlCatalog()
  const state = { requestId: '', draft: null, error: '', copied: false, keptDraft: false }
  const wrap = openShell('vsProformaAssistant', {
    eyebrow: 'دستیار پیش‌فاکتور کارمند اداری',
    title: 'پیش‌نویس خودکار پیش‌فاکتور',
    inner: '<div data-vs-pf-body></div>'
  })
  const body = wrap.querySelector('[data-vs-pf-body]')
  const pendingRequests = () => loadGuestRequests(storage).filter(r => r.status === 'pending')

  const pickRequest = () => {
    const requests = pendingRequests()
    return requests.find(r => r.id === state.requestId) || requests[0] || null
  }

  const render = () => {
    const requests = pendingRequests()
    const req = pickRequest()
    if (req && (!state.draft || state.draft.requestId !== req.id) && !state.keptDraft) {
      state.draft = buildProformaDraft(req, list, { storage })
    }
    const drafts = loadProformaDrafts(storage).slice(0, 5)
    const d = state.draft
    body.innerHTML = `
      <p class="vs-note">درخواست مشتری خوانده و پیش‌نویس خودکار ساخته می‌شود. جمع فقط از اقلام قیمت‌دار است؛ کالای بی‌قیمت جدا و با برچسب «${esc(UNPRICED_LABEL)}» نمایش داده می‌شود؛ مقدار بیشتر از موجودی هشدار می‌گیرد. هیچ پیش‌فاکتوری بدون تأیید شما صادر نمی‌شود.</p>
      <div class="vs-row">
        <label class="vs-label" style="flex:1;min-width:220px">درخواست مهمان در انتظار بررسی
          <select class="vs-select" data-vs-pf-request ${requests.length ? '' : 'disabled'}>
            ${requests.length ? requests.map(r => `<option value="${esc(r.id)}" ${req && r.id === req.id ? 'selected' : ''}>${esc((r.name || 'مشتری') + ' · ' + fa(r.items?.length || 0) + ' قلم · ' + (r.number || ''))}</option>`).join('') : '<option value="">درخواستی در صف نیست</option>'}
          </select>
        </label>
      </div>
      ${state.error ? `<div class="vs-error" role="alert">${esc(state.error)}</div>` : ''}
      ${!d ? `<div class="vs-note" data-vs-pf-empty>درخواست پیش‌فاکتور مهمانی در انتظار بررسی نیست. وقتی مشتری از صفحهٔ محصولات درخواست ثبت کند، اینجا برای ساخت پیش‌نویس ظاهر می‌شود.</div>` : `
        <div class="vs-kv">
          <b>مشتری:</b><span>${esc(d.customerName || '—')} · ${esc(d.customerPhone || '—')}</span>
          <b>وضعیت:</b><span data-vs-pf-status>${d.status === 'issued' ? 'صادرشده' : d.status === 'rejected' ? 'ردشده' : 'پیش‌نویس در انتظار تصمیم'}</span>
          <b>شمارهٔ پیشنهادی:</b><span>${esc(d.suggestedNumber || '—')}</span>
          ${d.number ? `<b>شمارهٔ رسمی:</b><span data-vs-pf-number>${esc(d.number)}</span>` : ''}
          ${d.note ? `<b>یادداشت مشتری:</b><span>${esc(d.note)}</span>` : ''}
        </div>
        <div class="vs-note"><b>اقلام قیمت‌دار (${fa(d.pricedItems.length)}):</b></div>
        ${table(['کالا', 'کارخانه', 'سایز', 'مقدار', 'فی', 'جمع'], d.pricedItems.map(it => [
          esc(it.name), esc(it.factory || '—'), esc(it.size || '—'), `${fa(it.qty)} ${esc(it.unit)}`, money(it.unitPrice), money(it.lineTotal)
        ]))}
        <div class="vs-ok" data-vs-pf-total>جمع کل اقلام قیمت‌دار: ${money(d.pricedTotal)}</div>
        ${d.unpricedItems.length ? `<div class="vs-error" data-vs-pf-unpriced><b>اقلام ${esc(UNPRICED_LABEL)} (${fa(d.unpricedItems.length)}) — در جمع کل نیامده‌اند:</b>
          <ul class="vs-list">${d.unpricedItems.map(it => `<li>${esc(it.name)}${it.size ? ' — سایز ' + esc(it.size) : ''} · مقدار ${fa(it.qty)} ${esc(it.unit)} · <b>${esc(UNPRICED_LABEL)}</b></li>`).join('')}</ul></div>` : ''}
        ${d.warnings.length ? `<div class="vs-error" data-vs-pf-warnings><b>هشدارها:</b><ul class="vs-list">${d.warnings.map(w => `<li>${esc(w.message)}</li>`).join('')}</ul></div>` : ''}
        <label class="vs-label">پیام آمادهٔ مشتری برای کپی
          <textarea class="vs-textarea" readonly data-vs-pf-message>${esc(d.customerMessage || '')}</textarea>
        </label>
        <div class="vs-row">
          <button type="button" class="vs-btn vs-btn--primary" data-vs-pf-approve ${d.status === 'draft' ? '' : 'disabled'}>تأیید و صدور پیش‌فاکتور</button>
          <button type="button" class="vs-btn vs-btn--danger" data-vs-pf-reject ${d.status === 'draft' ? '' : 'disabled'}>رد پیش‌نویس</button>
          <button type="button" class="vs-btn" data-vs-pf-copy>کپی پیام مشتری</button>
        </div>`}
      ${drafts.length ? `<div class="vs-note"><b>آخرین تصمیم‌ها:</b><ul class="vs-list">${drafts.map(x => `<li>${esc(x.decidedAt || x.createdAt || '')} · ${x.status === 'issued' ? 'صادرشده' : x.status === 'rejected' ? 'ردشده' : 'پیش‌نویس'} · ${esc(x.customerName || '—')} ${x.number ? '· شمارهٔ ' + esc(x.number) : ''}</li>`).join('')}</ul></div>` : ''}`
  }

  wrap.addEventListener('change', e => {
    const sel = e.target instanceof Element ? e.target.closest('[data-vs-pf-request]') : null
    if (!sel) return
    state.requestId = sel.value
    state.draft = null; state.error = ''; state.copied = false; state.keptDraft = false
    render()
  })
  wrap.addEventListener('click', async e => {
    if (!(e.target instanceof Element)) return
    const d = state.draft
    if (e.target.closest('[data-vs-pf-approve]') && d && d.status === 'draft') {
      try {
        const updated = submitProformaDecision(storage, d, 'approve', { role, actor: role })
        if (updated.requestId) {
          try { advanceGuestProforma(storage, updated.requestId, role, 'تأیید با دستیار پیش‌فاکتور') } catch { /* admin roles may not be inbox owner */ }
        }
        state.draft = updated; state.error = ''; state.keptDraft = true
        onChange?.()
        render()
        notify(toast, `پیش‌فاکتور با شمارهٔ ${updated.number} صادر شد؛ پیام مشتری آمادهٔ کپی است.`)
        try { window.app?.refreshRoleOps?.() } catch { /* ignore */ }
      } catch (err) { state.error = String(err.message || err); render() }
      return
    }
    if (e.target.closest('[data-vs-pf-reject]') && d && d.status === 'draft') {
      try {
        const updated = submitProformaDecision(storage, d, 'reject', { role, actor: role, note: 'رد توسط کارمند' })
        state.draft = updated; state.error = ''; state.keptDraft = true
        onChange?.()
        render()
        notify(toast, 'پیش‌نویس رد شد و ثبت گردید.', 'warning')
      } catch (err) { state.error = String(err.message || err); render() }
      return
    }
    if (e.target.closest('[data-vs-pf-copy]') && d) {
      try {
        await navigator.clipboard.writeText(d.customerMessage || '')
        notify(toast, 'پیام آمادهٔ مشتری کپی شد.')
      } catch {
        const area = body.querySelector('[data-vs-pf-message]')
        if (area) { area.focus(); area.select(); try { document.execCommand('copy'); notify(toast, 'پیام آمادهٔ مشتری کپی شد.') } catch { notify(toast, 'کپی خودکار ممکن نشد؛ متن را دستی انتخاب و کپی کنید.', 'warning') } }
      }
    }
  })
  render()
}
