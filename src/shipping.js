// Form stays in the DOM only while open. Do not put recipient data in URLs or storage.
import { esc, faNumber, faDate, setMessage, toast, loading, emptyState } from './uiKit.js'

const STYLE_ID = 'shipping-dialog-styles'
const PAGE_CSS = `
.ship-page{--ship-danger:#a43d35;direction:rtl;text-align:right;color:var(--color-ink)}
.ship-page .ship-kicker{margin:0 0 .35rem;color:var(--color-forest-700);font-size:.7rem;font-weight:900;letter-spacing:.02em}
.ship-page .ship-head{display:grid;gap:.65rem;margin-bottom:1.1rem;padding-inline-end:2rem}.ship-page .ship-head h2{margin:0;color:var(--color-forest-950);font-size:1.2rem;font-weight:900;line-height:1.65}.ship-page .ship-head p{margin:0;color:var(--color-mute);font-size:.78rem;line-height:1.95}
.ship-page .ship-order{display:grid;gap:.45rem;margin:0;padding:.85rem;border:1px solid var(--color-line);border-radius:.8rem;background:var(--color-paper-2)}.ship-page .ship-order div{display:flex;align-items:flex-start;justify-content:space-between;gap:.8rem}.ship-page .ship-order dt{color:var(--color-mute);font-size:.7rem;font-weight:700}.ship-page .ship-order dd{margin:0;color:var(--color-ink);font-size:.78rem;font-weight:800;text-align:left;overflow-wrap:anywhere}
.ship-page .ship-grid{display:grid;gap:.85rem}.ship-page .ship-grid label{margin:0}.ship-page .ship-grid label small{display:block;margin-top:.35rem;color:var(--color-mute);font-size:.68rem;font-weight:500;line-height:1.8}
.ship-page .ship-grid .ship-wide{grid-column:1/-1}.ship-page input[readonly]{background:var(--color-paper-2);color:var(--color-ink-2);cursor:not-allowed}
.ship-page .ship-hint{margin:0;padding:.7rem .85rem;border-radius:.7rem;background:var(--color-paper-2);color:var(--color-ink-2);font-size:.72rem;line-height:1.9}
.ship-page .ship-error{margin:0;color:var(--ship-danger);font-size:.75rem;font-weight:700;line-height:1.8}
.ship-page .ship-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:.65rem;padding-top:.3rem}.ship-page .ship-actions button{min-width:7rem;min-height:2.7rem}
.ship-page .ship-loading{display:flex;align-items:center;justify-content:center;gap:.65rem;min-height:9rem;border:1px dashed var(--color-line);border-radius:.8rem;color:var(--color-mute);font-size:.78rem;background:var(--color-paper)}
.ship-page .ship-loading .sy-spinner{display:inline-block;width:1.1rem;height:1.1rem;border:2px solid currentColor;border-inline-start-color:transparent;border-radius:50%;animation:ship-spin .8s linear infinite}
.ship-page .ship-empty-mark{display:grid;place-items:center;width:3rem;height:3rem;border:0;border-radius:.9rem;background:var(--color-forest-100);color:var(--color-forest-800);font-size:1.1rem;font-weight:900;animation:none}
.ship-page .ship-card-head{display:flex;align-items:center;justify-content:space-between;gap:.7rem;margin:1.1rem 0 .65rem}.ship-page .ship-card-head h3{margin:0;font-size:.95rem;font-weight:900}.ship-page .ship-records{display:grid;gap:.6rem}
.ship-page .ship-status{display:inline-flex;align-items:center;gap:.35rem;padding:.25rem .65rem;border-radius:999px;background:var(--color-forest-100);color:var(--color-forest-800);font-size:.68rem;font-weight:900;white-space:nowrap}.ship-page .ship-status::before{content:"";width:.38rem;height:.38rem;border-radius:50%;background:currentColor}
.ship-page .ship-details{display:grid;gap:0;margin:0;border:1px solid var(--color-line);border-radius:.85rem;overflow:hidden}.ship-page .ship-detail{display:grid;grid-template-columns:8.5rem minmax(0,1fr);gap:.75rem;padding:.8rem .9rem;border-top:1px solid var(--color-line);background:var(--t-surface)}.ship-page .ship-detail:first-child{border-top:0}.ship-page .ship-detail dt{color:var(--color-mute);font-size:.7rem;font-weight:700}.ship-page .ship-detail dd{margin:0;color:var(--color-ink);font-size:.8rem;font-weight:700;line-height:1.9;overflow-wrap:anywhere;unicode-bidi:plaintext}.ship-page .ship-detail--wide{grid-template-columns:1fr;gap:.25rem}
.ship-page .ship-freight{display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.8rem .9rem;background:var(--color-forest-100);color:var(--color-forest-900);font-size:.78rem;font-weight:800}.ship-page .ship-freight b{font-size:.95rem}
.ship-page .ship-empty{display:grid;justify-items:center;gap:.5rem;padding:1.8rem .8rem;text-align:center}.ship-page .ship-empty h3{margin:0;font-size:.95rem;font-weight:900}.ship-page .ship-empty p{max-width:27rem;margin:0;color:var(--color-mute);font-size:.76rem;line-height:1.95}
.ship-page button:focus-visible{outline:3px solid var(--color-forest-300);outline-offset:3px}
.ship-page button:disabled{opacity:.55;cursor:not-allowed}
.ship-page [hidden]{display:none!important}
:root[data-theme="dark"] .ship-page{--ship-danger:#f0b2ac}
:root[data-theme="dark"] .ship-page .ship-detail{background:var(--t-surface);border-color:var(--color-line)}
@media(min-width:560px){.ship-page .ship-grid{grid-template-columns:1fr 1fr}.ship-page .ship-detail{grid-template-columns:10rem minmax(0,1fr)}}
@media(max-width:480px){.ship-page .ship-detail{grid-template-columns:7.5rem minmax(0,1fr);padding:.75rem}.ship-page .ship-actions{flex-direction:column-reverse}.ship-page .ship-actions button{width:100%}}
@media(prefers-reduced-motion:reduce){.ship-page *{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
@keyframes ship-spin{to{transform:rotate(360deg)}}
`

let activeSequence = 0
const pendingResults = new WeakMap()
const faDigits = value => String(value ?? '').replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[digit])
const normalizeDigits = value => String(value ?? '').replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/٫/g, '.').replace(/٬/g, '').replace(/\s+/g, ' ').trim()
const safeDate = value => { if (!value) return 'ثبت نشده'; try { return Number.isNaN(new Date(value).getTime()) ? 'تاریخ نامشخص' : faDate(value) } catch { return 'تاریخ نامشخص' } }
const shipmentStatus = value => ({ shipped: 'ارسال‌شده', delivered: 'تحویل‌شده', pending: 'در انتظار ارسال', cancelled: 'لغوشده' }[value] || 'وضعیت نامشخص')
const currencyLabel = value => ({ IRR: 'ریال', IRT: 'تومان', USD: 'دلار', EUR: 'یورو' }[String(value || '').toUpperCase()] || 'واحد پول ثبت‌شده')
const freightLabel = shipment => {
  if (shipment.freight == null || shipment.freight === '' || !Number.isFinite(Number(shipment.freight))) return 'ثبت نشده'
  const amount = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(Number(shipment.freight))
  return `${amount} ${currencyLabel(shipment.freight_currency)}`
}
const notify = (message, tone = 'success') => { try { toast(message, tone) } catch { /* Dialog feedback remains visible. */ } }

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = PAGE_CSS
  ;(document.head || document.documentElement).appendChild(style)
}

function friendlyError(error, fallback) {
  const raw = String(error?.message || error || '')
  if (/already dispatched|not ready/i.test(raw)) return 'این سفارش قبلاً ارسال شده یا در وضعیت مناسب برای ارسال نیست. فهرست سفارش‌ها را تازه کنید.'
  if (/destination differs/i.test(raw)) return 'شهر مقصد با شهر ثبت‌شده در سفارش متفاوت است؛ شهر سفارش را بررسی کنید.'
  if (/dispatch not permitted/i.test(raw)) return 'این حساب اجازهٔ ثبت ارسال برای سفارش را ندارد.'
  if (/not found/i.test(raw)) return 'سفارش پیدا نشد؛ فهرست سفارش‌ها را تازه کنید.'
  if (/network|fetch/i.test(raw)) return 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'
  // Do not expose an unexpected error object.
  return fallback
}

function createDialog({ title, description, content, submitLabel = 'بستن', readOnly = false }) {
  ensureStyles()
  const previousFocus = document.activeElement
  const sequence = `shipping-dialog-${Date.now()}-${++activeSequence}`
  const backdrop = document.createElement('div')
  backdrop.className = 'sy-dialog-backdrop ship-page'
  backdrop.innerHTML = `<section class="sy-dialog ship-dialog" role="dialog" aria-modal="true" aria-labelledby="${sequence}-title" aria-describedby="${sequence}-description">
    <button class="sy-dialog-close" type="button" aria-label="بستن پنجره">×</button>
    <div class="ship-head"><span class="ship-kicker">متالینو · عملیات ارسال</span><h2 id="${sequence}-title">${esc(title)}</h2><p id="${sequence}-description">${esc(description)}</p></div>
    ${content}
    <div class="ship-actions"><button class="${readOnly ? 'primary-button' : 'secondary-button'}" type="button" data-cancel>${esc(submitLabel)}</button>${readOnly ? '' : '<button class="primary-button" type="submit">ثبت ارسال و مصرف رزرو</button>'}</div>
  </section>`
  const panel = backdrop.querySelector('.sy-dialog')
  if (readOnly) panel.classList.add('ship-details-dialog')
  document.body.appendChild(backdrop)
  const oldOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  let settled = false
  const close = () => {
    if (settled) return
    settled = true
    backdrop.remove()
    document.body.style.overflow = oldOverflow
    document.removeEventListener('keydown', onKey)
    previousFocus?.focus?.()
  }
  const onKey = event => {
    if (event.key === 'Escape') { event.preventDefault(); close(); return }
    if (event.key !== 'Tab') return
    const focusable = [...panel.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')]
    const first = focusable[0], last = focusable.at(-1)
    if (!first) return
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
  backdrop.querySelector('.sy-dialog-close').onclick = close
  backdrop.querySelector('[data-cancel]').onclick = close
  backdrop.onclick = event => { if (event.target === backdrop) close() }
  document.addEventListener('keydown', onKey)
  requestAnimationFrame(() => panel.querySelector('input, select, textarea, button')?.focus())
  return { backdrop, panel, form: panel.querySelector('form'), close, isOpen: () => !settled }
}

function fieldMarkup(name, label, value, options = {}) {
  const attributes = `${options.required ? 'required' : ''} ${options.readOnly ? 'readonly' : ''} ${options.maxlength ? `maxlength="${options.maxlength}"` : ''}`
  const hint = options.hint ? `<small id="${name}-hint">${esc(options.hint)}</small>` : ''
  const describedBy = options.hint ? ` aria-describedby="${name}-hint"` : ''
  if (options.multiline) return `<label class="ship-wide" for="${name}">${esc(label)}<textarea id="${name}" name="${name}" rows="3" placeholder="${esc(options.placeholder || '')}" ${attributes} aria-invalid="false"${describedBy}>${esc(value)}</textarea>${hint}</label>`
  return `<label class="${options.wide ? 'ship-wide' : ''}" for="${name}">${esc(label)}<input id="${name}" name="${name}" type="${options.type || 'text'}" value="${esc(value)}" placeholder="${esc(options.placeholder || '')}" inputmode="${options.inputmode || 'text'}" autocomplete="${options.autocomplete || 'off'}" ${attributes} aria-invalid="false"${describedBy}>${hint}</label>`
}

export async function dispatchOrder(db, order) {
  if (!order?.id || !db?.rpc) return null
  const cityLocked = Boolean(order.delivery_city?.trim())
  const fields = [
    fieldMarkup('city', 'شهر مقصد', order.delivery_city || '', { required: true, readOnly: cityLocked, maxlength: 100, autocomplete: 'address-level2', hint: cityLocked ? 'این شهر در سفارش ثبت شده و قابل تغییر نیست.' : 'شهر واقعی تحویل را وارد کنید.', placeholder: 'نام شهر' }),
    fieldMarkup('address', 'نشانی دقیق تحویل', order.delivery_address || '', { required: true, multiline: true, maxlength: 500, autocomplete: 'street-address', hint: 'حداقل ۸ نویسه؛ خیابان، پلاک و واحد را بنویسید.', placeholder: 'خیابان، کوچه، پلاک و واحد' }),
    fieldMarkup('recipient', 'نام گیرنده', order.recipient || '', { required: true, maxlength: 120, autocomplete: 'name', hint: 'نام فردی که محموله را تحویل می‌گیرد.', placeholder: 'نام و نام خانوادگی گیرنده' }),
    fieldMarkup('contact', 'شماره تماس گیرنده', normalizeDigits(order.contact || order.recipient_phone || ''), { required: true, maxlength: 16, type: 'tel', inputmode: 'tel', autocomplete: 'tel', hint: '۱۰ تا ۱۵ رقم؛ ارقام فارسی و عربی نیز پذیرفته می‌شوند.', placeholder: '۰۹۱۲۱۲۳۴۵۶۷' }),
    fieldMarkup('method', 'روش حمل', order.shipping_method || '', { required: true, maxlength: 80, placeholder: 'مثلاً حمل باربری یا ارسال کامیون', hint: 'روش واقعی این ارسال را مشخص کنید.' }),
    fieldMarkup('cost', `کرایه به ${currencyLabel(order.currency)}`, '', { required: true, maxlength: 21, inputmode: 'decimal', type: 'text', hint: 'برای ارسال رایگان صفر وارد کنید؛ حداکثر دو رقم اعشار.' }),
    fieldMarkup('carrier', 'شرکت حمل یا مسئول ارسال', order.carrier || '', { maxlength: 120, autocomplete: 'organization', hint: 'اختیاری؛ نام حامل واقعی محموله.' }),
    fieldMarkup('tracking', 'کد رهگیری محموله', '', { maxlength: 120, hint: 'اختیاری؛ کد رهگیری دریافتی از حامل را وارد کنید.' })
  ]
  const orderSummary = order.order_number ? `سفارش ${order.order_number}` : 'سفارش انتخاب‌شده'
  const content = `<form class="ship-form" novalidate><dl class="ship-order"><div><dt>سفارش</dt><dd>${esc(orderSummary)}</dd></div>${order.delivery_city ? `<div><dt>مقصد ثبت‌شده</dt><dd>${esc(order.delivery_city)}</dd></div>` : ''}${order.status ? `<div><dt>وضعیت فعلی</dt><dd>${esc(({ loading: 'آمادهٔ ارسال', confirmed: 'تأییدشده', pending: 'در انتظار بررسی' })[order.status] || 'در حال پردازش')}</dd></div>` : ''}</dl><div class="ship-grid">${fields.join('')}</div><p class="ship-hint">با ثبت این فرم، وضعیت سفارش به «ارسال‌شده» تغییر می‌کند و رزرو موجودی مصرف خواهد شد. اطلاعات گیرنده فقط برای همین عملیات استفاده می‌شود.</p><p class="ship-error" id="ship-form-error" role="alert" hidden></p></form>`
  const dialog = createDialog({ title: 'ثبت و ارسال سفارش', description: 'مقصد، اطلاعات گیرنده و کرایه را پیش از ارسال بررسی کنید.', content, submitLabel: 'انصراف' })
  const form = dialog.form
  const error = dialog.panel.querySelector('#ship-form-error')
  const submit = dialog.panel.querySelector('button[type="submit"]')
  let submitting = false
  let submitted = false
  let submittedResult = null
  pendingResults.set(dialog.backdrop, () => submittedResult)

  form.addEventListener('input', () => { error.hidden = true; form.querySelectorAll('[aria-invalid="true"]').forEach(el => el.setAttribute('aria-invalid', 'false')) })
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (submitting || submitted) return
    error.hidden = true
    const data = Object.fromEntries([...new FormData(form)].map(([key, value]) => [`p_${key}`, String(value).trim()]))
    data.p_contact = normalizeDigits(data.p_contact)
    data.p_cost = normalizeDigits(data.p_cost)
    const city = data.p_city.trim()
    const address = data.p_address.trim()
    const recipient = data.p_recipient.trim()
    const method = data.p_method.trim()
    const fail = (name, message) => {
      const input = form.elements[name]
      input?.setAttribute('aria-invalid', 'true')
      error.textContent = message
      error.hidden = false
      input?.focus()
      return false
    }
    if (city.length < 2 || city.length > 100) return fail('city', 'شهر مقصد را با حداقل ۲ نویسه وارد کنید.')
    if (order.delivery_city?.trim() && city !== order.delivery_city.trim()) return fail('city', 'شهر مقصد باید با شهر ثبت‌شده در سفارش یکسان باشد.')
    if (address.length < 8 || address.length > 500) return fail('address', 'نشانی دقیق را با حداقل ۸ نویسه وارد کنید.')
    if (recipient.length < 2 || recipient.length > 120) return fail('recipient', 'نام گیرنده را با حداقل ۲ نویسه وارد کنید.')
    if (!/^\+?\d{10,15}$/.test(data.p_contact)) return fail('contact', 'شماره تماس باید ۱۰ تا ۱۵ رقم و با شمارهٔ معتبر باشد.')
    if (method.length < 2 || method.length > 80) return fail('method', 'روش حمل را با حداقل ۲ نویسه مشخص کنید.')
    if (!/^\d{1,18}(?:\.\d{1,2})?$/.test(data.p_cost)) return fail('cost', 'کرایه را با ارقام انگلیسی یا فارسی و حداکثر دو رقم اعشار وارد کنید؛ برای رایگان صفر بگذارید.')
    if (data.p_carrier.length > 120 || data.p_tracking.length > 120) return fail(data.p_carrier.length > 120 ? 'carrier' : 'tracking', 'نام حامل و کد رهگیری حداکثر ۱۲۰ نویسه می‌توانند باشند.')

    submitting = true
    submitted = true
    submit.disabled = true
    submit.textContent = 'در حال ثبت ارسال…'
    dialog.panel.querySelector('[data-cancel]').disabled = true
    dialog.panel.querySelector('.sy-dialog-close').disabled = true
    form.querySelectorAll('input, textarea').forEach(el => { el.disabled = true })
    try {
      const result = await db.rpc('ls_operations_dispatch_037', { ...data, p_order: order.id })
      submittedResult = result ?? { data: true, error: null }
      if (!dialog.isOpen()) return submittedResult
      if (result?.error) {
        submitted = false
        error.textContent = friendlyError(result.error, 'ثبت ارسال ممکن نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.')
        error.hidden = false
        return result
      }
      dialog.close()
      return result
    } catch (rpcError) {
      if (!dialog.isOpen()) return null
      submitted = false
      error.textContent = friendlyError(rpcError, 'ثبت ارسال ممکن نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.')
      error.hidden = false
      return null
    } finally {
      submitting = false
      if (dialog.isOpen()) {
        submit.disabled = false
        submit.textContent = 'ثبت ارسال و مصرف رزرو'
        dialog.panel.querySelector('[data-cancel]').disabled = false
        dialog.panel.querySelector('.sy-dialog-close').disabled = false
        form.querySelectorAll('input, textarea').forEach(el => { el.disabled = false })
      }
    }
  })
  return new Promise(resolve => {
    const observer = new MutationObserver(() => {
      if (dialog.backdrop.isConnected) return
      observer.disconnect()
      resolve(pendingResults.get(backdrop)?.() || null)
    })
    observer.observe(document.body, { childList: true, subtree: true })
  })
}

export async function showShipment(db, id, userId, currentUser) {
  if (!db?.from || !id) return
  try {
    if (!userId || currentUser?.() !== userId) return
  } catch { return }
  ensureStyles()
  const loadingDialog = createDialog({ title: 'مشخصات ارسال سفارش', description: 'در حال دریافت اطلاعات ثبت‌شدهٔ محموله…', content: `<div class="ship-loading">${loading('در حال خواندن مشخصات حمل و گیرنده…')}</div>`, submitLabel: 'بستن', readOnly: true })
  let response
  try {
    response = await db.from('ls_shipments').select('status,carrier,tracking_code,destination_city,destination_address,recipient,contact,method,freight,freight_currency,created_at').eq('order_id', id).limit(2)
  } catch (error) {
    if (loadingDialog.isOpen()) renderShipmentError(loadingDialog, friendlyError(error, 'خواندن مشخصات ارسال ممکن نشد.'))
    return
  }
  if (!loadingDialog.isOpen()) return
  if (response?.error) {
    renderShipmentError(loadingDialog, friendlyError(response.error, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'))
    return
  }
  const shipments = Array.isArray(response?.data) ? response.data : []
  if (!shipments.length) {
    renderShipmentError(loadingDialog, 'محموله‌ای برای این سفارش ثبت نشده است.', 'ارسال ثبت نشده')
    return
  }
  const cards = shipments.map((shipment, index) => {
    const detail = (label, value, wide = false) => `<div class="ship-detail ${wide ? 'ship-detail--wide' : ''}"><dt>${esc(label)}</dt><dd>${esc(value || 'ثبت نشده')}</dd></div>`
    return `<article class="ship-record"><div class="ship-card-head"><h3>${shipments.length > 1 ? `محمولهٔ ${faNumber(index + 1)}` : 'مشخصات محموله'}</h3><span class="ship-status">${esc(shipmentStatus(shipment.status))}</span></div><dl class="ship-details">
      ${detail('شهر مقصد', shipment.destination_city)}
      ${detail('روش حمل', shipment.method)}
      ${detail('نشانی تحویل', shipment.destination_address, true)}
      ${detail('نام گیرنده', shipment.recipient)}
      ${detail('شماره تماس', shipment.contact ? faDigits(normalizeDigits(shipment.contact)) : '')}
      ${detail('شرکت حامل', shipment.carrier)}
      ${detail('کد رهگیری', shipment.tracking_code ? faDigits(normalizeDigits(shipment.tracking_code)) : '')}
      ${detail('تاریخ ثبت', safeDate(shipment.created_at))}
    </dl><div class="ship-freight"><span>کرایهٔ ثبت‌شده</span><b>${esc(freightLabel(shipment))}</b></div></article>`
  }).join('')
  const content = `<div class="ship-records">${cards}</div><p class="ship-hint">این اطلاعات فقط برای مشاهده است. برای اصلاح محموله یا وضعیت سفارش، از مدیریت عملیات استفاده کنید.</p>`
  replaceDialogContent(loadingDialog, 'مشخصات ارسال سفارش', 'جزئیات حمل، گیرنده و کرایه به‌صورت فقط‌خواندنی نمایش داده می‌شود.', content)
}

function replaceDialogContent(dialog, title, description, content) {
  const head = dialog.panel.querySelector('.ship-head')
  if (head) {
    head.querySelector('h2').textContent = title
    head.querySelector('p').textContent = description
  }
  const form = dialog.panel.querySelector('form')
  if (form) form.remove()
  dialog.panel.querySelectorAll('.ship-order, .ship-grid, .ship-hint, .ship-error, .ship-records, .ship-loading').forEach(el => el.remove())
  dialog.panel.insertBefore(createContentNode(content), dialog.panel.querySelector('.ship-actions'))
  dialog.panel.querySelector('[data-cancel]')?.focus()
}

function createContentNode(html) {
  const template = document.createElement('template')
  template.innerHTML = html
  return template.content
}

function renderShipmentError(dialog, message, title = 'مشخصات ارسال در دسترس نیست') {
  replaceDialogContent(dialog, title, 'امکان نمایش این بخش فعلاً فراهم نشد.', `<div class="ship-empty">${emptyState(title, message)}</div><p class="ship-hint">می‌توانید پنجره را بسته و بعداً دوباره تلاش کنید.</p>`)
  notify(message, 'error')
}
