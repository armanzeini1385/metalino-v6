import { ROLE_LABELS } from './roles.js'
import {
  dailyMenuFor, inquiriesFor, referralsFor, loadReferrals,
  getInquiryHandler, routeInquiry, advanceStoredReferral,
  extractTargetCustomers, distributeTargets, HIERARCHY, managerOf
} from './roleOps.js'
import { guestRequestsFor, advanceGuestProforma } from './guestRequests.js'
import { openAccountAssistantModal } from './virtualStaffUi.js'

export const CACHED_LEADS_KEY = 'metalino.roleOps.leads'

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const fa = n => String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
const gfa = n => String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
const gfm = n => gfa(String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '٬'))

function storageSafe() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}

function cachedLeads(storage) {
  if (!storage) return []
  try { const raw = storage.getItem(CACHED_LEADS_KEY); const list = raw ? JSON.parse(raw) : []; return Array.isArray(list) ? list : [] } catch { return [] }
}

export function dailyTargetsHtml(storage, operator = 'me') {
  const today = new Date().toISOString().slice(0, 10)
  const targets = extractTargetCustomers(cachedLeads(storage))
  if (!targets.length) return `<div class="roleops-box" data-roleops-targets>
    <b>مشتریان هدف امروز (۰)</b>
    <p class="roleops-empty">هنوز سرنخ واجدشرطی در سامانه ثبت نشده است؛ با ثبت سرنخ در صفحهٔ ارتباط با مشتریان، فهرست هدف امروز خودکار ساخته می‌شود.</p>
  </div>`
  const mine = distributeTargets(targets, [operator], today)[operator] || []
  return `<div class="roleops-box" data-roleops-targets>
    <b>مشتریان هدف امروز (${fa(mine.length)})</b>
    <small>از سرنخ‌های واقعی ثبت‌شده استخراج و برای امروز (${esc(today)}) تقسیم شده است.</small>
    <ul>${mine.map(t => `<li class="roleops-item"><div><b>${esc(t.company || t.name || t.full_name || 'سرنخ')}</b><small>${esc([t.city, t.volume ? t.volume + ' تن' : '', t.stage].filter(Boolean).join(' · ') || 'بدون جزئیات تکمیلی')}</small></div><span class="roleops-chip">امتیاز ${fa(t.targetScore)}</span></li>`).join('')}</ul>
  </div>`
}

function orgTreeHtml() {
  const roles = Object.keys(HIERARCHY)
  return `<div class="roleops-box" data-roleops-org>
    <b>ساختار مجموعه و زیرمجموعه حساب‌ها</b>
    <table class="roleops-org-table"><thead><tr><th>نقش</th><th>سرپرست مستقیم</th></tr></thead><tbody>
    ${roles.map(r => `<tr><td>${esc(ROLE_LABELS[r] || r)}</td><td>${esc(ROLE_LABELS[managerOf(r)] || managerOf(r))}</td></tr>`).join('')}
    </tbody></table>
    <small>سرپرستی فقط برای نظارت است و هیچ دسترسی اضافه‌ای به زیرمجموعه نمی‌دهد.</small>
  </div>`
}

function inquiryHtml(item) {
  const meta = [item.sku, item.category, item.factory, item.size, item.qty ? `${gfa(item.qty)} ${esc(item.unit || 'تن')}` : ''].filter(Boolean).join(' · ')
  return `<li class="roleops-item" data-roleops-inquiry="${esc(item.id)}">
    <div><b>${esc(item.name || 'کالای بدون قیمت')}</b><small>${esc(meta)}</small>
    ${item.customer || item.phone ? `<small>مشتری: ${esc(item.customer || '—')}${item.phone ? ` · تلفن: ${esc(item.phone)}` : ''}</small>` : ''}
    ${item.message ? `<p>${esc(item.message)}</p>` : ''}</div>
    <button type="button" class="roleops-mini" data-roleops-inquiry-close="${esc(item.id)}">پاسخ داده شد</button>
  </li>`
}

function guestProformaHtml(req, role) {
  const items = (req.items || []).map(it => `<li>${esc(it.name)}<small>${esc([it.sku, it.size ? 'سایز ' + gfa(it.size) : '', it.factory].filter(Boolean).join(' · '))} · ${gfa(it.qty)} ${esc(it.unit || 'تن')} · ${it.unitPrice > 0 ? `${gfm(it.qty * it.unitPrice)} تومان` : 'تماس بگیرید'}</small></li>`).join('')
  return `<li class="roleops-item roleops-item--gpf" data-roleops-gpf="${esc(req.id)}">
    <div><b>${esc(req.number || 'درخواست پیش‌فاکتور')} · ${esc(req.customer || 'مشتری')}</b>
      <small>تلفن: <span dir="ltr">${esc(req.phone || '—')}</span> · وضعیت: ${esc(req.statusLabel || 'در انتظار بررسی')}</small>
      <ul class="roleops-gpf-items">${items}</ul>
      <small>جمع کل: ${gfm(req.total)} تومان${req.note ? ` · یادداشت: ${esc(req.note)}` : ''}</small>
      ${(req.history || []).length > 1 ? `<small>آخرین اقدام: ${esc(req.history[req.history.length - 1].note || '')}</small>` : ''}
    </div>
    <button type="button" class="roleops-mini" data-roleops-gpf-advance="${esc(req.id)}">تأیید و صدور پیش‌فاکتور</button>
  </li>`
}

export function dailyCardHtml(role, storage = storageSafe(), operatorId = 'me') {
  if (!role) return ''
  const isAdmin = role === 'admin' || role === 'super_admin'
  const inquiries = inquiriesFor(storage, role)
  const gpfReqs = guestRequestsFor(storage, role)
  const referrals = referralsFor(storage, role)
  const sent = loadReferrals(storage).filter(r => r.fromRole === role && r.status === 'pending' && r.toRole !== role)
  const menu = dailyMenuFor(role, { inboxCount: inquiries.length, referralCount: referrals.length })
  const handler = getInquiryHandler(storage)
  const chain = ['marketer', 'sales_agent', 'office_agent', 'finance_agent'].map(r => ROLE_LABELS[r] || r).join(' ← ')
  return `<section class="roleops-card" data-roleops-card data-roleops-role="${esc(role)}" dir="rtl">
    <header class="roleops-head">
      <div><span class="roleops-eyebrow">کار روزانه · ${esc(ROLE_LABELS[role] || role)}</span><h2>${esc(menu.title)}</h2></div><button type="button" class="roleops-mini" data-roleops-assistant>دستیار حساب</button></header>
      <div class="roleops-badges">
        ${menu.managerLabel ? `<span class="roleops-chip">سرپرست: ${esc(menu.managerLabel)}</span>` : ''}
        ${menu.subordinates.length ? `<span class="roleops-chip">زیرمجموعه: ${esc(menu.subordinates.map(s => s.label).join('، '))}</span>` : ''}
        <span class="roleops-chip roleops-chip--chain">زنجیرهٔ ارجاع: ${esc(chain)}</span>
      </div>
    </header>
    <div class="roleops-grid">
      <div class="roleops-tasks">
        <b>وظایف و توضیحات امروز</b>
        <ol>${menu.tasks.map(t => `<li><strong>${esc(t.title)}</strong><span>${esc(t.description)}</span></li>`).join('')}</ol>
      </div>
      <div class="roleops-side">
        <div class="roleops-box">
          <b>استعلام‌های بدون قیمت ارجاع‌شده (${fa(inquiries.length)})</b>
          <small>گیرندهٔ استعلام: ${esc(ROLE_LABELS[handler] || handler)}</small>
          ${inquiries.length ? `<ul>${inquiries.map(inquiryHtml).join('')}</ul>` : '<p class="roleops-empty">درخواست بازی برای این نقش ثبت نشده است.</p>'}
        </div>
        <div class="roleops-box" data-roleops-gpf-inbox>
          <b>درخواست‌های پیش‌فاکتور مهمان (${fa(gpfReqs.length)})</b>
          <small>درخواست‌های ثبت‌شدهٔ مشتریان بدون حساب که برای صدور پیش‌فاکتور به کارمند اداری ارجاع شده‌اند.</small>
          ${gpfReqs.length ? `<ul>${gpfReqs.map(r => guestProformaHtml(r, role)).join('')}</ul>` : '<p class="roleops-empty">درخواست پیش‌فاکتور مهمانی در انتظار این نقش نیست.</p>'}
        </div>
        <div class="roleops-box">
          <b>پرونده‌های ارجاعی در انتظار شما (${fa(referrals.length)})</b>
          ${referrals.length ? `<ul>${referrals.map(r => `<li class="roleops-item"><div><b>${esc(r.customer || r.title || 'پروندهٔ ارجاعی')}</b><small>از ${esc(ROLE_LABELS[r.fromRole] || r.fromRole)} · ${esc(r.note || '')}</small></div><button type="button" class="roleops-mini" data-roleops-advance="${esc(r.id)}">${r.toRole === 'finance_agent' ? 'تأیید نهایی' : 'ارجاع به مرحلهٔ بعد'}</button></li>`).join('')}</ul>` : '<p class="roleops-empty">پروندهٔ جدیدی به شما ارجاع نشده است.</p>'}
        </div>
        <div class="roleops-box">
          <b>ارجاع پروندهٔ جدید</b>
          <label class="roleops-field">نام مشتری / پرونده<input type="text" data-roleops-customer placeholder="مثلاً پروژهٔ ساختمانی ثبت‌شده"></label>
          <label class="roleops-field">توضیح کوتاه<input type="text" data-roleops-note placeholder="خلاصهٔ درخواست یا نتیجهٔ پیگیری"></label>
          <button type="button" class="roleops-btn" data-roleops-create>ارجاع به مرحلهٔ بعد</button>
          ${sent.length ? `<small>${fa(sent.length)} پرونده از شما در انتظار اقدام مرحلهٔ بعد است.</small>` : ''}
        </div>
        ${role === 'marketer' ? dailyTargetsHtml(storage, operatorId || 'me') : ''}
        ${isAdmin ? orgTreeHtml() : ''}
      </div>
    </div>
  </section>`
}

let composerInfo = null

export function openInquiryComposer(info = {}) {
  if (typeof document === 'undefined') return
  const prev = document.getElementById('roleOpsInquiryModal')
  if (prev) prev.remove()
  composerInfo = info
  const storage = storageSafe()
  const handler = getInquiryHandler(storage)
  const p = info.row || info.product || []
  const wrap = document.createElement('div')
  wrap.id = 'roleOpsInquiryModal'
  wrap.className = 'roleops-modal-backdrop'
  wrap.innerHTML = `<div class="roleops-modal" role="dialog" aria-modal="true" aria-labelledby="roleOpsInqTitle" tabindex="-1">
    <button type="button" class="roleops-modal-close" data-roleops-inquiry-cancel aria-label="بستن">×</button>
    <span class="roleops-eyebrow">گفت‌وگوی استعلام</span>
    <h3 id="roleOpsInqTitle">${esc(p[3] || info.name || 'کالای بدون قیمت')}</h3>
    <p class="roleops-modal-sub">این کالا قیمت ثبت‌شده ندارد؛ درخواست شما در پنل «${esc(ROLE_LABELS[handler] || handler)}» به‌عنوان گیرندهٔ استعلام ثبت می‌شود.</p>
    <dl class="roleops-modal-meta">
      <div><dt>کد کالا</dt><dd>${esc(info.sku || '—')}</dd></div>
      <div><dt>کارخانه</dt><dd>${esc(p[1] || '—')}</dd></div>
      <div><dt>سایز</dt><dd>${esc(p[2] || '—')}</dd></div>
    </dl>
    <label class="roleops-field">متن درخواست شما
      <textarea rows="4" data-roleops-inquiry-msg placeholder="مثلاً مقدار موردنیاز، شهر تحویل و زمان تحویل را بنویسید."></textarea>
    </label>
    <div class="roleops-modal-actions">
      <button type="button" class="roleops-btn" data-roleops-inquiry-send>ارسال به ${esc(ROLE_LABELS[handler] || handler)}</button>
      <button type="button" class="roleops-mini" data-roleops-inquiry-cancel>انصراف</button>
    </div>
  </div>`
  document.body.appendChild(wrap)
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey) }
  const onKey = e => { if (e.key === 'Escape') close() }
  document.addEventListener('keydown', onKey)
  wrap.addEventListener('click', e => {
    if (e.target === wrap || e.target.closest('[data-roleops-inquiry-cancel]')) { close(); return }
    if (e.target.closest('[data-roleops-inquiry-send]')) {
      const msg = wrap.querySelector('[data-roleops-inquiry-msg]')?.value.trim() || ''
      if (!msg) { wrap.querySelector('[data-roleops-inquiry-msg]')?.focus(); return }
      routeInquiry(storage, { sku: info.sku, name: p[3] || info.name, category: info.category, factory: p[1], size: p[2], message: msg, customer: info.customer || '' })
      const sub = wrap.querySelector('.roleops-modal-sub')
      if (sub) sub.textContent = `درخواست شما ثبت شد و در پنل ${ROLE_LABELS[getInquiryHandler(storage)] || 'کارمند اداری'} نمایش داده می‌شود.`
      wrap.querySelector('[data-roleops-inquiry-msg]').disabled = true
      const btn = wrap.querySelector('[data-roleops-inquiry-send]')
      if (btn) { btn.textContent = 'ثبت شد'; btn.disabled = true }
      try { window.app?.render?.() } catch { /* ignore */ }
    }
  })
  requestAnimationFrame(() => wrap.querySelector('.roleops-modal')?.focus({ preventScroll: true }))
}

let bound = false
export function bindRoleOps() {
  if (bound || typeof document === 'undefined') return
  bound = true
  document.addEventListener('click', e => {
    const target = e.target instanceof Element ? e.target : null
    if (!target) return
    if (target.closest('[data-roleops-inquiry-close]')) {
      const id = target.closest('[data-roleops-inquiry-close]').dataset.roleopsInquiryClose
      const storage = storageSafe()
      if (!storage) return
      try {
        const list = JSON.parse(storage.getItem('metalino.roleOps.inquiries') || '[]')
        const next = list.map(i => i.id === id ? { ...i, status: 'done' } : i)
        storage.setItem('metalino.roleOps.inquiries', JSON.stringify(next))
        window.app?.render?.()
      } catch { /* ignore */ }
      return
    }
    if (target.closest('[data-roleops-advance]')) {
      const id = target.closest('[data-roleops-advance]').dataset.roleopsAdvance
      const role = document.querySelector('.roleops-card') ? window.__mlRole : ''
      const storage = storageSafe()
      if (storage && role) { advanceStoredReferral(storage, id, role, 'اقدام توسط ' + (ROLE_LABELS[role] || role)); window.app?.refreshRoleOps?.() }
      return
    }
    if (target.closest('[data-roleops-create]')) {
      const card = target.closest('.roleops-card')
      const storage = storageSafe()
      const role = window.__mlRole
      if (!card || !storage || !role) return
      const customer = card.querySelector('[data-roleops-customer]')?.value.trim() || ''
      const note = card.querySelector('[data-roleops-note]')?.value.trim() || ''
      if (!customer && !note) { card.querySelector('[data-roleops-customer]')?.focus(); return }
      try {
        window.app?.createReferral?.({ customer, note, fromRole: role })
      } catch (err) {
        if (window.app?.toast) window.app.toast(String(err.message || err), 'warning')
      }
      return
    }
    if (target.closest('[data-roleops-assistant]')) {
      const card = target.closest('.roleops-card')
      const role = card?.dataset.roleopsRole || window.__mlRole || ''
      const storage = storageSafe()
      if (role) openAccountAssistantModal({ role, storage, toast: (m, t) => window.app?.toast?.(m, t) })
      return
    }
    if (target.closest('[data-roleops-gpf-advance]')) {
      const id = target.closest('[data-roleops-gpf-advance]').dataset.roleopsGpfAdvance
      const card = target.closest('.roleops-card')
      const role = card?.dataset.roleopsRole || window.__mlRole || ''
      const storage = storageSafe()
      if (storage && role) { advanceGuestProforma(storage, id, role, 'تأیید و صدور پیش‌فاکتور'); window.app?.refreshRoleOps?.() }
      return
    }
  })
}
