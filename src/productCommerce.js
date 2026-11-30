import { confirmDialog, emptyState, errorText, faDate, faNumber, loading, notice, promptDialog } from './uiKit.js'

const STYLE_ID = 'product-commerce-styles'
const PAGE_CSS = `
.pc-dialog{--pc-danger:#a43d35;--pc-info-bg:#eef5f1;--pc-info:#27634b;position:fixed;inset:0;z-index:150;display:grid;place-items:center;padding:1rem;background:color-mix(in srgb,var(--brand-primary) 58%,transparent);backdrop-filter:blur(5px);direction:rtl;color:var(--color-ink)}
.pc-dialog .sy-dialog{position:relative;width:100%;max-width:34rem;max-height:90vh;max-height:calc(100dvh - 2rem);overflow:auto;padding:1.5rem;border:1px solid var(--color-line);border-radius:1.25rem;background:var(--color-paper);box-shadow:var(--shadow-lift,0 12px 30px #0003);direction:rtl;text-align:right;font-family:inherit}
.pc-dialog .sy-dialog-close{position:absolute;inset-inline-end:.85rem;top:.85rem;display:grid;place-items:center;width:2.2rem;height:2.2rem;padding:0;border:0;border-radius:50%;background:var(--color-paper-2);color:var(--color-ink-2);font-size:1.35rem;line-height:1;cursor:pointer}
.pc-dialog .sy-dialog-head{display:grid;gap:.45rem;padding-inline-end:2rem}.pc-dialog .sy-dialog-head h2{margin:0;color:var(--color-forest-950);font-size:1.2rem;font-weight:900;line-height:1.7}.pc-dialog .sy-dialog-head p{margin:0;color:var(--color-mute);font-size:.78rem;line-height:1.95;white-space:pre-line}
.pc-dialog .sy-dialog-form{display:grid;gap:1rem;margin-top:1.25rem}.pc-dialog .sy-dialog-form label{display:grid;gap:.4rem;font-size:.78rem;font-weight:800}.pc-dialog .sy-dialog-form label small{color:var(--color-mute);font-size:.7rem;font-weight:500;line-height:1.8}
.pc-dialog .sy-dialog-form input,.pc-dialog .sy-dialog-form textarea{width:100%;min-width:0;padding:.72rem .85rem;border:1px solid var(--color-line);border-radius:.7rem;background:var(--color-paper-2);color:var(--color-ink);font:inherit;font-size:.84rem}.pc-dialog .sy-dialog-form textarea{min-height:6.5rem;resize:vertical;line-height:1.9}
.pc-dialog .pc-number-input{direction:ltr;text-align:right;font-variant-numeric:tabular-nums}
.pc-dialog .sy-dialog-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:.65rem;padding-top:.25rem}.pc-dialog .sy-dialog-actions button{min-width:7rem;min-height:2.7rem}.pc-dialog [hidden]{display:none!important}
.pc-dialog button:focus-visible,.pc-dialog input:focus-visible,.pc-dialog textarea:focus-visible{outline:3px solid var(--color-forest-300);outline-offset:3px}
.pc-history-dialog .sy-dialog{max-width:46rem}.pc-journal{min-width:0}.pc-journal-list{display:grid;gap:.8rem;margin:0;padding:0;list-style:none}
.pc-journal-card{display:grid;gap:.75rem;min-width:0;padding:1rem;border:1px solid var(--color-line);border-radius:.9rem;background:var(--color-paper-2)}.pc-journal-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.75rem;flex-wrap:wrap}.pc-journal-card-head h3{margin:0;color:var(--color-ink);font-size:.9rem;font-weight:900;line-height:1.8}.pc-journal-card-head time{color:var(--color-mute);font-size:.7rem;line-height:1.9}
.pc-journal-reason{margin:0;color:var(--color-ink-2);font-size:.8rem;line-height:1.95;white-space:pre-wrap;overflow-wrap:anywhere}.pc-journal-stock{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.5rem;margin:0}.pc-journal-stock>div{min-width:0;padding:.65rem;border:1px solid var(--color-line);border-radius:.65rem;background:var(--color-paper)}.pc-journal-stock dt{color:var(--color-mute);font-size:.66rem;line-height:1.7}.pc-journal-stock dd{margin:.2rem 0 0;color:var(--color-ink);font-size:.8rem;font-weight:900;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.pc-journal-refs{display:flex;flex-wrap:wrap;gap:.45rem .9rem;padding-top:.65rem;border-top:1px dashed var(--color-line)}.pc-reference{display:flex;align-items:baseline;gap:.3rem;min-width:0;margin:0;color:var(--color-mute);font-size:.68rem}.pc-reference bdi{color:var(--color-ink-2);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.66rem;unicode-bidi:plaintext;overflow-wrap:anywhere}.pc-journal .sy-empty,.pc-journal .sy-loading{padding:1.5rem .5rem}.pc-journal .sy-empty h3{margin:0;font-size:.95rem}.pc-journal .sy-empty p{max-width:28rem;margin:0;color:var(--color-mute);font-size:.78rem;line-height:1.95}.pc-journal .sy-notice{margin:0;font-size:.78rem;line-height:1.9}
:root[data-theme="dark"] .pc-dialog{--pc-danger:#f0b2ac;--pc-info-bg:color-mix(in srgb,var(--brand-primary) 22%,var(--t-surface));--pc-info:var(--color-forest-300);background:color-mix(in srgb,var(--brand-primary) 58%,transparent);border-color:var(--color-line)}:root[data-theme="dark"] .pc-dialog .sy-dialog{background:var(--t-surface);border-color:var(--color-line)}:root[data-theme="dark"] .pc-journal-card{background:var(--t-surface);border-color:var(--color-line)}:root[data-theme="dark"] .pc-journal-stock>div{background:var(--t-surface);border-color:var(--color-line)}
@media(max-width:560px){.pc-dialog{padding:.75rem}.pc-dialog .sy-dialog{padding:1.15rem}.pc-journal-stock{grid-template-columns:repeat(2,minmax(0,1fr))}.pc-dialog .sy-dialog-actions{flex-direction:column-reverse}.pc-dialog .sy-dialog-actions button{width:100%}}
@media(max-width:380px){.pc-journal-stock{grid-template-columns:1fr}.pc-journal-card{padding:.8rem}}
@media(prefers-reduced-motion:reduce){.pc-dialog *{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`

const KIND_LABELS = {
  manual: 'تعدیل دستی',
  opening: 'ثبت موجودی اولیه',
  reserve: 'رزرو برای سفارش',
  release: 'آزادسازی رزرو',
  dispatch: 'مصرف رزرو سفارش'
}
const CLEARABLE_ADJUSTMENT_ERRORS = new Set([
  'Missing stock row or adjustment outside available balance',
  'Missing inventory or invalid balance',
  'Invalid adjustment'
])
const ERROR_LABELS = {
  'Invalid price': 'قیمت واردشده معتبر نیست؛ مقدار مثبت و حداکثر با دو رقم اعشار باشد.',
  'قیمت نامعتبر': 'قیمت واردشده معتبر نیست؛ مقدار مثبت و حداکثر با دو رقم اعشار باشد.',
  'Invalid adjustment': 'مقدار یا دلیل تعدیل معتبر نیست؛ مقدار باید غیرصفر و حداکثر با سه رقم اعشار باشد.',
  'مقدار یا دلیل نامعتبر': 'مقدار یا دلیل تعدیل معتبر نیست؛ مقدار باید غیرصفر و حداکثر با سه رقم اعشار باشد.',
  'ابتدا وارد حساب شوید': 'برای ادامه، دوباره وارد حساب شوید.',
  'Missing stock row or adjustment outside available balance': 'اطلاعات موجودی پیدا نشد یا مقدار تعدیل از موجودی آزاد بیشتر است؛ مقدار را بررسی و دوباره تلاش کنید.',
  'Missing inventory or invalid balance': 'اطلاعات موجودی پیدا نشد یا موجودی آزاد برای این تعدیل کافی نیست؛ دوباره تلاش کنید.',
  'Store access denied': 'تغییر قیمت یا موجودی این کالا ممکن نشد؛ لطفاً دوباره تلاش کنید.',
  'Request key mismatch': 'این درخواست با اطلاعات قبلی یکسان نیست؛ درخواست را دوباره بررسی کنید.',
  'Scheduled or nonstandard prices require reconciliation': 'قیمت‌های این کالا نیازمند بررسی مدیر است؛ لطفاً دوباره تلاش کنید.'
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = PAGE_CSS
  ;(document.head || document.documentElement).appendChild(style)
}

function normalizeDecimal(value) {
  return String(value ?? '')
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/٫/g, '.')
    .replace(/٬/g, '')
    .replace(/−/g, '-')
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
}

function formatQuantity(value) {
  if (value == null || value === '') return 'ثبت نشده'
  const number = Number(value)
  return Number.isFinite(number) ? faNumber(number) : 'ثبت نشده'
}

function safeDate(value) {
  if (!value) return 'ثبت نشده'
  try {
    return Number.isNaN(new Date(value).getTime()) ? 'تاریخ نامشخص' : faDate(value)
  } catch {
    return 'تاریخ نامشخص'
  }
}

function commerceError(error, fallback) {
  const raw = String(error?.message || error || '').trim()
  if (!raw) return fallback
  if (ERROR_LABELS[raw]) return ERROR_LABELS[raw]
  try {
    const localized = errorText(error)
    return localized !== raw && /[\u0600-\u06FF]/.test(localized) ? localized : fallback
  } catch { return fallback }
}

function notify(callback, message, tone = 'success') {
  try { callback?.(message, tone) } catch { /* The operation result must not depend on toast rendering. */ }
}

function openStyledDialog(open, className) {
  const existing = new Set(document.querySelectorAll('.sy-dialog-backdrop'))
  const promise = open()
  const backdrop = [...document.querySelectorAll('.sy-dialog-backdrop')].find(element => !existing.has(element))
  backdrop?.classList.add(...className.split(' ').filter(Boolean))
  return { promise, backdrop }
}

function focusNumberField(backdrop) {
  const input = backdrop?.querySelector('.pc-number-input')
  if (!input) return
  input.inputMode = 'decimal'
  input.dir = 'ltr'
  requestAnimationFrame(() => input.focus())
}

function element(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = String(text)
  return node
}

function reference(label, value) {
  const row = element('p', 'pc-reference')
  row.append(document.createTextNode(`${label}: `))
  const code = element('bdi', '', value || 'ثبت نشده')
  code.dir = 'ltr'
  row.append(code)
  return row
}

function journalMetric(label, value) {
  const row = element('div')
  row.append(element('dt', '', label), element('dd', '', formatQuantity(value)))
  return row
}

function journalCard(entry) {
  const card = element('article', 'pc-journal-card')
  const head = element('div', 'pc-journal-card-head')
  const heading = element('div')
  const order = Array.isArray(entry?.ls_orders) ? entry.ls_orders[0] : entry?.ls_orders
  const orderNumber = entry?.order_number || order?.order_number
  heading.append(
    element('h3', '', KIND_LABELS[entry?.kind] || 'نوع گردش ثبت نشده'),
    element('time', '', safeDate(entry?.recorded_at))
  )
  head.append(heading)
  const stock = element('dl', 'pc-journal-stock')
  stock.append(
    journalMetric('آزاد قبل', entry?.free_before),
    journalMetric('آزاد پس از', entry?.free_after),
    journalMetric('رزرو قبل', entry?.reserved_before),
    journalMetric('رزرو پس از', entry?.reserved_after)
  )
  const refs = element('div', 'pc-journal-refs')
  refs.append(reference('شماره درخواست', entry?.request_number))
  if (entry?.order_id || orderNumber) refs.append(reference('شماره سفارش', orderNumber))
  card.append(head, element('p', 'pc-journal-reason', entry?.reason || 'دلیل ثبت نشده'), stock, refs)
  return card
}

function renderJournal(content, entries) {
  if (!entries.length) {
    content.innerHTML = emptyState('گردشی ثبت نشده است', 'برای این کالا هنوز رویدادی در سابقه موجودی ثبت نشده است.')
    return
  }
  const list = element('ol', 'pc-journal-list')
  list.setAttribute('aria-label', 'آخرین رویدادهای ثبت‌شدهٔ سابقه موجودی')
  entries.forEach(entry => {
    const row = element('li')
    row.append(journalCard(entry))
    list.append(row)
  })
  content.replaceChildren(list)
}

async function showJournal(db, id) {
  ensureStyles()
  const { promise, backdrop } = openStyledDialog(() => promptDialog('سابقه موجودی کالا', [], {
    description: 'آخرین ۳۰ رویداد ثبت‌شدهٔ سابقه موجودی این کالا نمایش داده می‌شود.',
    confirmText: 'بستن',
    cancelText: 'انصراف',
    submitLabel: 'بستن'
  }), 'pc-dialog pc-history-dialog')
  const form = backdrop?.querySelector('form')
  const content = element('div', 'pc-journal')
  content.setAttribute('aria-busy', 'true')
  content.innerHTML = loading('در حال دریافت سابقه موجودی…')
  form?.prepend(content)
  const cancel = form?.querySelector('[data-cancel]')
  if (cancel) {
    cancel.disabled = true
    cancel.hidden = true
  }

  try {
    const { data, error } = await db.from('ls_stock_journal')
      .select('request_id,recorded_at,kind,reason,free_before,free_after,reserved_before,reserved_after,order_id,ls_orders(order_number)')
      .eq('product_id', id)
      .order('recorded_at', { ascending: false })
      .limit(30)
    if (!backdrop || backdrop.isConnected === false) return false
    if (error) throw error
    if (!Array.isArray(data) || data.some(entry => !entry || typeof entry !== 'object')) throw new Error('دریافت سابقه موجودی ممکن نشد؛ لطفاً دوباره تلاش کنید.')
    content.removeAttribute('aria-busy')
    renderJournal(content, data)
  } catch (error) {
    if (!backdrop || backdrop.isConnected === false) return false
    content.removeAttribute('aria-busy')
    content.innerHTML = notice(commerceError(error, 'دریافت سابقه موجودی ممکن نشد؛ لطفاً دوباره تلاش کنید.'), 'error')
  }

  await promise
  return false
}

function clearableAdjustmentError(error) {
  const code = String(error?.code || '')
  return (!code || code === 'P0001') && CLEARABLE_ADJUSTMENT_ERRORS.has(String(error?.message || '').trim())
}

export async function changeValue(db, id, action, btn, toast) {
  if (btn.disabled) return false
  ensureStyles()
  const originalText = btn.textContent
  btn.disabled = true
  btn.setAttribute('aria-busy', 'true')
  try {
    if (action === 'history') {
      btn.textContent = 'در حال دریافت…'
      return await showJournal(db, id)
    }

    btn.textContent = 'در حال ثبت…'
    if (action === 'price') {
      const { promise, backdrop } = openStyledDialog(() => promptDialog('ویرایش قیمت کالا', [{
        name: 'price',
        label: 'قیمت جدید هر واحد (ریال)',
        type: 'text',
        required: true,
        placeholder: 'مثلاً ۱۲۵۰۰۰۰',
        hint: 'ارقام فارسی، عربی و انگلیسی پذیرفته می‌شوند؛ اعشار را با نقطه یا ممیز فارسی بنویسید.'
      }], {
        description: 'قیمت هر واحد فروش را بر اساس اطلاعات ثبت‌شدهٔ کالا وارد کنید.',
        confirmText: 'ذخیره قیمت'
      }), 'pc-dialog pc-form-dialog')
      const input = backdrop?.querySelector('input[name="price"]')
      if (input) input.classList.add('pc-number-input')
      focusNumberField(backdrop)
      const values = await promise
      if (!values) return false
      const price = normalizeDecimal(values.price)
      if (!/^\d{1,16}(?:\.\d{1,2})?$/.test(price) || !Number(price) || !Number.isFinite(Number(price))) throw new Error('قیمت نامعتبر')
      const { error } = await db.rpc('ls_manage_product_value', { p_product: id, p_action: 'price', p_value: price })
      if (error) throw error
    } else {
      const { data: { user }, error: authError } = await db.auth.getUser()
      if (authError || !user) throw new Error('ابتدا وارد حساب شوید')
      const key = `sazeyar.adjust.016.${user.id}.${id}`
      let req = JSON.parse(localStorage.getItem(key) || 'null')
      if (req) {
        const { promise: retryPromise } = openStyledDialog(() => confirmDialog('ارسال مجدد درخواست تعدیل', `ارسال مجدد همان درخواست قبلی؟\nمقدار: ${formatQuantity(req.p_value)}\nدلیل: ${req.p_reason || 'ثبت نشده'}`, {
          confirmText: 'ارسال مجدد',
          cancelText: 'فعلاً نه'
        }), 'pc-dialog pc-form-dialog')
        const retry = await retryPromise
        if (!retry) return false
      } else {
        const { promise, backdrop } = openStyledDialog(() => promptDialog('اصلاح موجودی آزاد', [{
          name: 'value',
          label: 'مقدار تعدیل',
          type: 'text',
          required: true,
          placeholder: 'مثلاً ۱۲٫۵ یا ‎-۳',
          hint: 'مقدار مثبت موجودی را افزایش و مقدار منفی آن را کاهش می‌دهد؛ حداکثر سه رقم اعشار.'
        }, {
          name: 'reason',
          label: 'دلیل تعدیل',
          type: 'textarea',
          required: true,
          maxlength: 300,
          placeholder: 'دلیل این تغییر را بدون اطلاعات شخصی بنویسید.'
        }], {
          description: 'مقدار و دلیل تعدیل را بررسی کنید و سپس ثبت را تأیید کنید.',
          confirmText: 'ثبت تعدیل'
        }), 'pc-dialog pc-form-dialog')
        const input = backdrop?.querySelector('input[name="value"]')
        if (input) input.classList.add('pc-number-input')
        focusNumberField(backdrop)
        const values = await promise
        if (!values) return false
        const value = normalizeDecimal(values.value).replace(/^\+/, '')
        const reason = String(values.reason ?? '').trim()
        if (!/^[+-]?\d{1,11}(?:\.\d{1,3})?$/.test(value) || !Number(value) || Math.abs(Number(value)) >= 1e11 || !reason || reason.length > 300) throw new Error('مقدار یا دلیل نامعتبر')
        req = { p_product: id, p_value: value, p_reason: reason, p_request: crypto.randomUUID() }
        localStorage.setItem(key, JSON.stringify(req))
      }

      const { data, error } = await db.rpc('ls_adjust_free', req)
      if (error) {
        if (clearableAdjustmentError(error)) localStorage.removeItem(key)
        throw error
      }
      if (data !== req.p_request) throw new Error('ثبت تعدیل کامل نشد؛ لطفاً دوباره تلاش کنید.')
      localStorage.removeItem(key)
    }

    notify(toast, 'تغییر ثبت شد')
    return true
  } catch (error) {
    const fallback = action === 'price'
      ? 'ثبت قیمت ممکن نشد؛ لطفاً دوباره تلاش کنید.'
      : 'ثبت تعدیل ممکن نشد؛ لطفاً دوباره تلاش کنید.'
    notify(toast, commerceError(error, fallback), 'error')
    return false
  } finally {
    btn.disabled = false
    btn.removeAttribute('aria-busy')
    btn.textContent = originalText
    if (btn.isConnected) btn.focus?.({ preventScroll: true })
  }
}
