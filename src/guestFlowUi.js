import { ROLE_LABELS } from './roles.js'
import { routeInquiry, getInquiryHandler } from './roleOps.js'
import {
  loadCart, addToCart, updateCartQty, removeFromCart, clearCart, cartTotals,
  createGuestProformaRequest, loadGuestContact, saveGuestContact, cleanQuantity, normalizeIranMobile
} from './guestRequests.js'
import { syncGuestCart, syncGuestRequest, syncGuestInquiry } from './guestSync.js'

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const fa = s => String(s).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
const fmt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '٬')
const money = n => fa(fmt(n))

function storageSafe() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}

function dbClient() { try { return window.__metalinoDb || null } catch { return null } }

function pushGuest(storage, kind, payload) {
  if (!storage) return
  try {
    const fn = kind === 'cart' ? syncGuestCart : kind === 'request' ? syncGuestRequest : syncGuestInquiry
    Promise.resolve(fn(storage, dbClient(), payload)).catch(() => {})
  } catch { /* ignore */ }
}

function notify(message, tone = 'success') {
  try { document.dispatchEvent(new CustomEvent('sazeyar:toast', { detail: { message, tone } })) } catch { /* ignore */ }
}

let activeBar = null

function closeModal(id) {
  const el = document.getElementById(id)
  if (el) el.remove()
}

function mountModal(id, inner) {
  if (typeof document === 'undefined') return null
  closeModal(id)
  const wrap = document.createElement('div')
  wrap.id = id
  wrap.className = 'gf-backdrop'
  wrap.innerHTML = `<div class="gf-dialog" role="dialog" aria-modal="true" tabindex="-1">${inner}</div>`
  document.body.appendChild(wrap)
  const onKey = e => {
    if (e.key === 'Escape') { wrap.remove(); document.removeEventListener('keydown', onKey) }
  }
  document.addEventListener('keydown', onKey)
  wrap.addEventListener('click', e => { if (e.target === wrap) { wrap.remove(); document.removeEventListener('keydown', onKey) } })
  requestAnimationFrame(() => wrap.querySelector('.gf-dialog')?.focus({ preventScroll: true }))
  return wrap
}

function guestFields(contact = {}) {
  return `<div class="gf-grid">
    <label class="gf-field">نام و نام خانوادگی <i>*</i>
      <input type="text" autocomplete="name" data-gf-name value="${esc(contact.name || '')}" placeholder="مثلاً محمد رضایی">
    </label>
    <label class="gf-field">شمارهٔ موبایل <i>*</i>
      <input type="tel" inputmode="tel" autocomplete="tel" dir="ltr" data-gf-phone value="${esc(contact.phone || '')}" placeholder="09121234567">
    </label>
  </div>`
}

function showError(wrap, message) {
  const box = wrap.querySelector('.gf-error')
  if (box) { box.textContent = message; box.hidden = false }
}

function summaryLine(cart) {
  const t = cartTotals(cart)
  return `${money(t.count)} قلم · ${money(t.totalQty)} تن · مجموع ${money(t.total)} تومان`
}

export function refreshGuestCartBar() {
  if (!activeBar || !activeBar.root || !activeBar.root.isConnected) return
  const storage = storageSafe()
  const cart = loadCart(storage)
  const bar = activeBar.bar
  if (!cart.length) {
    bar.hidden = true
    activeBar.root.classList.remove('has-cartbar')
    return
  }
  bar.hidden = false
  activeBar.root.classList.add('has-cartbar')
  const sum = bar.querySelector('[data-gf-cart-summary]')
  if (sum) sum.textContent = summaryLine(cart)
}

export function mountGuestCartBar(root) {
  if (!root) return () => {}
  if (activeBar?.bar?.isConnected) activeBar.bar.remove()
  const bar = document.createElement('div')
  bar.className = 'mk-cartbar'
  bar.dir = 'rtl'
  bar.dataset.gfCartBar = ''
  bar.hidden = true
  bar.innerHTML = `<div class="mk-cartbar-inner">
    <div class="mk-cartbar-info"><b>سبد پیش‌فاکتور</b><span data-gf-cart-summary></span></div>
    <div class="mk-cartbar-actions">
      <button type="button" class="btn btn-outline" data-gf-open-cart>مشاهدهٔ سبد</button>
      <button type="button" class="btn btn-primary" data-gf-checkout>ثبت پیش‌فاکتور</button>
    </div>
  </div>`
  root.appendChild(bar)
  const onClick = e => {
    if (e.target.closest('[data-gf-open-cart], [data-gf-checkout]')) openCartModal()
  }
  bar.addEventListener('click', onClick)
  activeBar = { root, bar }
  refreshGuestCartBar()
  return () => {
    bar.removeEventListener('click', onClick)
    bar.remove()
    root.classList.remove('has-cartbar')
    if (activeBar?.bar === bar) activeBar = null
  }
}

function itemFromInfo(info, qty) {
  const p = info.product || []
  return {
    sku: info.sku || '',
    name: info.name || p[3] || '',
    factory: info.factory || p[1] || '',
    category: info.category || '',
    size: info.size || p[2] || '',
    unit: 'تن',
    qty,
    unitPrice: Number(info.price) || 0
  }
}

export function openAddToCartModal(info = {}) {
  if (typeof document === 'undefined') return
  const p = info.product || []
  const wrap = mountModal('gfAddModal', `
    <button type="button" class="gf-close" data-gf-close aria-label="بستن">×</button>
    <span class="gf-eyebrow">افزودن به سبد پیش‌فاکتور</span>
    <h3>${esc(info.name || p[3] || 'کالا')}</h3>
    <dl class="gf-meta">
      <div><dt>کد کالا</dt><dd>${esc(info.sku || '—')}</dd></div>
      <div><dt>کارخانه</dt><dd>${esc(info.factory || p[1] || '—')}</dd></div>
      <div><dt>سایز / مدل</dt><dd>${esc(info.size ? fa(info.size) : '—')}</dd></div>
      <div><dt>قیمت واحد</dt><dd>${Number(info.price) > 0 ? `${money(info.price)} تومان${info.vat ? ' (با ارزش افزوده)' : ''}` : 'تماس بگیرید'}</dd></div>
    </dl>
    <label class="gf-field">مقدار موردنیاز (تن) <i>*</i>
      <input type="number" inputmode="decimal" min="0.001" step="0.5" value="1" data-gf-qty>
    </label>
    <p class="gf-error" hidden role="alert"></p>
    <div class="gf-actions">
      <button type="button" class="gf-btn gf-btn--primary" data-gf-add-submit>افزودن به سبد پیش‌فاکتور</button>
      <button type="button" class="gf-btn" data-gf-close>انصراف</button>
    </div>`)
  if (!wrap) return
  wrap.addEventListener('click', e => {
    if (e.target.closest('[data-gf-close]')) { wrap.remove(); return }
    if (!e.target.closest('[data-gf-add-submit]')) return
    const qty = cleanQuantity(wrap.querySelector('[data-gf-qty]')?.value)
    if (!(qty > 0)) { showError(wrap, 'مقدار را بیشتر از صفر وارد کنید.'); return }
    try {
      const addStorage = storageSafe()
      addToCart(addStorage, itemFromInfo(info, qty))
      pushGuest(addStorage, 'cart', loadCart(addStorage))
      refreshGuestCartBar()
      wrap.remove()
      notify('به سبد پیش‌فاکتور اضافه شد')
      try { window.dispatchEvent(new CustomEvent('metalino:cart-updated', { detail: { sku: info.sku } })) } catch { /* ignore */ }
    } catch (err) {
      showError(wrap, String(err.message || err))
    }
  })
  requestAnimationFrame(() => wrap.querySelector('[data-gf-qty]')?.focus())
}

export function openCartModal() {
  if (typeof document === 'undefined') return
  const storage = storageSafe()
  const contact = loadGuestContact(storage)
  const form = { name: contact.name || '', phone: contact.phone || '', note: '' }
  let step = 'cart'
  let succeeded = false
  const actionsHtml = (primaryAttr, primaryLabel, backAttr, backLabel) => `<div class="gf-actions">
      <button type="button" class="gf-btn gf-btn--primary" ${primaryAttr}>${primaryLabel}</button>
      ${backAttr ? `<button type="button" class="gf-btn" ${backAttr}>${backLabel}</button>` : '<button type="button" class="gf-btn" data-gf-close>بستن</button>'}
    </div>`
  const render = wrap => {
    const dialog = wrap.querySelector('.gf-dialog')
    if (!dialog) return
    if (succeeded || step === 'done') {
      dialog.innerHTML = `
        <button type="button" class="gf-close" data-gf-close aria-label="بستن">×</button>
        <span class="gf-eyebrow">ثبت شد</span>
        <h3>درخواست شما ثبت شد</h3>
        <p class="gf-sub">درخواستتون ثبت شد؛ تا چند دقیقهٔ دیگه براتون ارسال می‌شه.</p>
        <div class="gf-actions"><button type="button" class="gf-btn gf-btn--primary" data-gf-close>بستن</button></div>`
      return
    }
    const cart = loadCart(storage)
    if (!cart.length) {
      dialog.innerHTML = `
        <button type="button" class="gf-close" data-gf-close aria-label="بستن">×</button>
        <span class="gf-eyebrow">سبد پیش‌فاکتور</span>
        <h3>سبد پیش‌فاکتور خالی است</h3>
        <p class="gf-sub">برای کالاهای قیمت‌دار از دکمهٔ «افزودن به پیش‌فاکتور» استفاده کنید.</p>
        <div class="gf-actions"><button type="button" class="gf-btn" data-gf-close>بستن</button></div>`
      return
    }
    if (step === 'contact') {
      dialog.innerHTML = `
        <button type="button" class="gf-close" data-gf-close aria-label="بستن">×</button>
        <span class="gf-eyebrow">مرحلهٔ ۲ از ۲ · ثبت پیش‌فاکتور مهمان</span>
        <h3>نام و شمارهٔ موبایل خود را وارد کنید</h3>
        <p class="gf-sub">برای ثبت درخواست، نیازی به ساخت حساب نیست؛ فقط نام و شمارهٔ موبایل خود را وارد کنید.</p>
        ${guestFields({ name: form.name, phone: form.phone })}
        <label class="gf-field">توضیح (اختیاری)
          <textarea rows="2" data-gf-note placeholder="مثلاً شهر تحویل یا زمان تحویل">${esc(form.note)}</textarea>
        </label>
        <p class="gf-error" hidden role="alert"></p>
        ${actionsHtml('data-gf-contact-submit', 'ثبت نهایی', 'data-gf-cart-back', 'بازگشت به سبد')}`
      return
    }
    const totals = cartTotals(cart)
    const rows = cart.map(item => `<li class="gf-item" data-gf-item="${esc(item.sku)}">
        <div class="gf-item-main">
          <b>${esc(item.name)}</b>
          <small>${esc([item.sku, item.factory, item.category, item.size ? `سایز ${fa(item.size)}` : ''].filter(Boolean).join(' · '))}</small>
          <small>قیمت واحد: ${item.unitPrice > 0 ? `${money(item.unitPrice)} تومان` : 'تماس بگیرید'}</small>
        </div>
        <div class="gf-item-controls">
          <label class="gf-qty-label">مقدار (تن)
            <input type="number" inputmode="decimal" min="0.001" step="0.5" value="${esc(String(item.qty))}" data-gf-cart-qty="${esc(item.sku)}">
          </label>
          <span class="gf-line-total">${money(item.qty * item.unitPrice)} تومان</span>
          <button type="button" class="gf-remove" data-gf-cart-remove="${esc(item.sku)}">حذف</button>
        </div>
      </li>`).join('')
    dialog.innerHTML = `
      <button type="button" class="gf-close" data-gf-close aria-label="بستن">×</button>
      <span class="gf-eyebrow">مرحلهٔ ۱ از ۲ · سبد پیش‌فاکتور</span>
      <h3>سبد پیش‌فاکتور شما</h3>
      <p class="gf-sub">اقلام سبد را بررسی کنید؛ با زدن «ثبت پیش‌فاکتور» نام و شمارهٔ موبایل شما خواسته می‌شود.</p>
      <ul class="gf-items">${rows}</ul>
      <div class="gf-total"><span>جمع کل (بدون هزینهٔ حمل)</span><b>${money(totals.total)} تومان</b></div>
      ${actionsHtml('data-gf-cart-next', 'ثبت پیش‌فاکتور')}`
  }
  const wrap = mountModal('gfCartModal', '')
  if (!wrap) return
  render(wrap)
  wrap.addEventListener('change', e => {
    const el = e.target
    if (!(el instanceof HTMLElement) || !el.matches('[data-gf-cart-qty]')) return
    const q = cleanQuantity(el.value)
    if (q > 0) { updateCartQty(storage, el.dataset.gfCartQty, q); pushGuest(storage, 'cart', loadCart(storage)); refreshGuestCartBar(); render(wrap) }
    else el.value = '1'
  })
  wrap.addEventListener('input', e => {
    if (!(e.target instanceof HTMLElement)) return
    if (e.target.matches('[data-gf-name]')) form.name = e.target.value
    if (e.target.matches('[data-gf-phone]')) form.phone = e.target.value
    if (e.target.matches('[data-gf-note]')) form.note = e.target.value
  })
  wrap.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return
    if (e.target.closest('[data-gf-close]')) { wrap.remove(); return }
    const rm = e.target.closest('[data-gf-cart-remove]')
    if (rm) {
      removeFromCart(storage, rm.dataset.gfCartRemove)
      pushGuest(storage, 'cart', loadCart(storage))
      refreshGuestCartBar()
      render(wrap)
      return
    }
    if (e.target.closest('[data-gf-cart-next]')) {
      step = 'contact'
      render(wrap)
      requestAnimationFrame(() => wrap.querySelector('[data-gf-name]')?.focus())
      return
    }
    if (e.target.closest('[data-gf-cart-back]')) {
      step = 'cart'
      render(wrap)
      return
    }
    if (!e.target.closest('[data-gf-contact-submit]')) return
    form.name = wrap.querySelector('[data-gf-name]')?.value.trim() || ''
    form.phone = wrap.querySelector('[data-gf-phone]')?.value.trim() || ''
    form.note = wrap.querySelector('[data-gf-note]')?.value.trim() || ''
    try {
      const cart = loadCart(storage)
      const createdReq = createGuestProformaRequest(storage, {
        name: form.name, phone: form.phone, note: form.note,
        items: cart, vatIncluded: false
      })
      saveGuestContact(storage, { name: form.name, phone: form.phone })
      clearCart(storage)
      pushGuest(storage, 'request', createdReq)
      pushGuest(storage, 'cart', loadCart(storage))
      succeeded = true
      refreshGuestCartBar()
      notify('درخواست پیش‌فاکتور شما ثبت شد')
      try { window.dispatchEvent(new CustomEvent('metalino:guest-proforma-created', { detail: null })) } catch { /* ignore */ }
      try { window.app?.refreshRoleOps?.() } catch { /* ignore */ }
      render(wrap)
    } catch (err) {
      showError(wrap, String(err.message || err))
    }
  })
  requestAnimationFrame(() => wrap.querySelector('[data-gf-cart-next], [data-gf-close]')?.focus())
}

export function openGuestInquiryModal(info = {}) {
  if (typeof document === 'undefined') return
  const storage = storageSafe()
  const contact = loadGuestContact(storage)
  const p = info.product || []
  const handler = getInquiryHandler(storage)
  const wrap = mountModal('gfInquiryModal', `
    <button type="button" class="gf-close" data-gf-close aria-label="بستن">×</button>
    <span class="gf-eyebrow">استعلام کالای بدون قیمت</span>
    <h3>${esc(info.name || p[3] || 'کالای بدون قیمت')}</h3>
    <p class="gf-sub">این کالا قیمت ثبت‌شده ندارد؛ درخواست استعلام شما برای بررسی در پنل «${esc(ROLE_LABELS[handler] || handler)}» ثبت می‌شود.</p>
    <dl class="gf-meta">
      <div><dt>کد کالا</dt><dd>${esc(info.sku || '—')}</dd></div>
      <div><dt>کارخانه</dt><dd>${esc(info.factory || p[1] || '—')}</dd></div>
      <div><dt>سایز / مدل</dt><dd>${esc(info.size ? fa(info.size) : '—')}</dd></div>
    </dl>
    ${guestFields(contact)}
    <div class="gf-grid">
      <label class="gf-field">مقدار موردنیاز (تن) <i>*</i>
        <input type="number" inputmode="decimal" min="0.001" step="0.5" value="1" data-gf-qty>
      </label>
      <label class="gf-field">توضیح (اختیاری)
        <input type="text" data-gf-msg placeholder="شهر تحویل یا زمان تحویل">
      </label>
    </div>
    <p class="gf-error" hidden role="alert"></p>
    <div class="gf-actions">
      <button type="button" class="gf-btn gf-btn--primary" data-gf-inquiry-submit>ارسال استعلام</button>
      <button type="button" class="gf-btn" data-gf-close>انصراف</button>
    </div>`)
  if (!wrap) return
  wrap.addEventListener('click', e => {
    if (e.target.closest('[data-gf-close]')) { wrap.remove(); return }
    if (!e.target.closest('[data-gf-inquiry-submit]')) return
    const name = wrap.querySelector('[data-gf-name]')?.value.trim() || ''
    const phoneRaw = wrap.querySelector('[data-gf-phone]')?.value.trim() || ''
    const qty = cleanQuantity(wrap.querySelector('[data-gf-qty]')?.value)
    const msg = wrap.querySelector('[data-gf-msg]')?.value.trim() || ''
    if (!name) { showError(wrap, 'نام و نام خانوادگی را وارد کنید.'); return }
    try {
      if (!normalizeIranMobile(phoneRaw)) throw new Error('شمارهٔ موبایل معتبر ایران را وارد کنید؛ مثال: ۰۹۱۲۱۲۳۴۵۶۷')
      if (!(qty > 0)) throw new Error('مقدار را بیشتر از صفر وارد کنید.')
      const item = routeInquiry(storage, {
        sku: info.sku, name: info.name || p[3] || '', category: info.category || '', factory: info.factory || p[1] || '',
        size: info.size || p[2] || '', qty, unit: 'تن', phone: normalizeIranMobile(phoneRaw), customer: name, message: msg
      })
      saveGuestContact(storage, { name, phone: phoneRaw })
      pushGuest(storage, 'inquiry', item)
      notify('درخواست استعلام ثبت شد')
      try { window.dispatchEvent(new CustomEvent('metalino:guest-inquiry-created', { detail: item })) } catch { /* ignore */ }
      info.onDone?.(item)
      try { window.app?.refreshRoleOps?.() } catch { /* ignore */ }
      wrap.querySelector('.gf-dialog').innerHTML = `
        <button type="button" class="gf-close" data-gf-close aria-label="بستن">×</button>
        <span class="gf-eyebrow">ثبت شد</span>
        <h3>درخواست استعلام ثبت شد</h3>
        <dl class="gf-meta">
          <div><dt>کالا</dt><dd>${esc(info.name || p[3] || '—')}</dd></div>
          <div><dt>وضعیت</dt><dd>در انتظار پاسخ</dd></div>
          <div><dt>پنل رسیدگی</dt><dd>${esc(ROLE_LABELS[item.assignedRole] || item.assignedRole)}</dd></div>
        </dl>
        <p class="gf-sub">درخواست شما در پنل «${esc(ROLE_LABELS[item.assignedRole] || item.assignedRole)}» ثبت شد تا کارشناس مربوطه قیمت و موجودی را اعلام کند.</p>
        <div class="gf-actions"><button type="button" class="gf-btn gf-btn--primary" data-gf-close>بستن</button></div>`
    } catch (err) {
      showError(wrap, String(err.message || err))
    }
  })
  requestAnimationFrame(() => wrap.querySelector('[data-gf-name]')?.focus())
}
