import { esc, faNumber, loading, confirmDialog, toast as kitToast, errorText } from './uiKit.js'

const ROLE_LABELS = { customer: 'خریدار', vendor_owner: 'مدیر فروشگاه', vendor_staff: 'کاربر فروشگاه', operations: 'کارشناس عملیات', support: 'کارشناس پشتیبانی', qc: 'کارشناس کنترل کیفیت', admin: 'مدیر سیستم', super_admin: 'مدیر ارشد' }
const SCOPES = [['all', 'همهٔ نقش‌ها'], ['customer', 'خریدار'], ['vendor', 'همهٔ نقش‌های فروشگاه'], ['vendor_owner', 'مدیر فروشگاه'], ['vendor_staff', 'کاربر فروشگاه'], ['operations', 'عملیات'], ['support', 'پشتیبانی'], ['qc', 'کنترل کیفیت'], ['admin', 'مدیر سیستم'], ['super_admin', 'مدیر ارشد']]
const scopeLabel = s => (SCOPES.find(([k]) => k === s) || ['', s])[1]

const CSS = `
.guide-page{direction:rtl;text-align:right}
.guide-page .gp-hero{display:grid;gap:1rem;padding:1.2rem;border:1px solid var(--color-line);border-radius:1.1rem;background:linear-gradient(135deg,var(--color-forest-950),var(--color-forest-800));color:var(--color-paper)}
.guide-page .gp-hero small{font-size:.7rem;font-weight:800;letter-spacing:.02em;color:var(--color-forest-200)}
.guide-page .gp-hero h2{margin:.2rem 0 0;font-size:1.25rem;font-weight:900;color:#fff}
.guide-page .gp-hero p{margin:.4rem 0 0;font-size:.75rem;line-height:2;color:var(--color-forest-100)}
.guide-page .gp-progress{display:grid;gap:.4rem}
.guide-page .gp-progress .gp-bar{height:.55rem;border-radius:999px;background:#ffffff2b;overflow:hidden}
.guide-page .gp-progress .gp-bar i{display:block;height:100%;border-radius:999px;background:#8ee6b8;transition:width .4s}
.guide-page .gp-progress span{font-size:.7rem;font-weight:800;color:var(--color-forest-100)}
.guide-page .gp-actions{display:flex;flex-wrap:wrap;gap:.5rem}
.guide-page .gp-actions .btn-light,.guide-page .gp-actions .btn-outline{min-height:2.4rem}
.guide-page .gp-body{display:grid;gap:1rem;margin-top:1rem}
.guide-page .gp-layout{display:grid;gap:1rem}
.guide-page .gp-card{padding:1rem;border:1px solid var(--color-line);border-radius:1rem;background:var(--t-surface)}
.guide-page .gp-card h3{margin:0 0 .7rem;font-size:.9rem;font-weight:900;color:var(--color-forest-950)}
.guide-page .gp-steps{margin:0;padding:0;list-style:none;display:grid;gap:.6rem}
.guide-page .gp-step{display:grid;grid-template-columns:2rem minmax(0,1fr);gap:.7rem;padding:.75rem;border:1px solid var(--color-line);border-radius:.9rem;background:var(--color-paper-2)}
.guide-page .gp-step.is-done{background:var(--color-forest-100);border-color:transparent}
.guide-page .gp-step .gp-num{display:grid;place-items:center;width:2rem;height:2rem;border-radius:999px;background:var(--color-forest-900);color:#fff;font-size:.75rem;font-weight:900}
.guide-page .gp-step.is-done .gp-num{background:var(--color-forest-700)}
.guide-page .gp-step b{display:block;font-size:.8rem;font-weight:900;color:var(--color-forest-950)}
.guide-page .gp-step p{margin:.3rem 0 0;font-size:.72rem;line-height:1.9;color:var(--color-ink-2)}
.guide-page .gp-step .gp-links{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.55rem}
.guide-page .gp-step .gp-links a,.guide-page .gp-step .gp-links button{display:inline-flex;align-items:center;gap:.3rem;min-height:2rem;padding:.25rem .7rem;border-radius:.6rem;font-size:.68rem;font-weight:800;border:1px solid var(--color-line);background:var(--t-surface);color:var(--color-forest-800);cursor:pointer}
.guide-page .gp-step .gp-links button[data-act="complete"]{background:var(--color-forest-900);border-color:transparent;color:#fff}
.guide-page .gp-step .gp-done-tag{display:inline-flex;align-items:center;gap:.25rem;font-size:.66rem;font-weight:900;color:var(--color-forest-700)}
.guide-page .gp-faq{display:grid;gap:.5rem}
.guide-page .gp-faq details{border:1px solid var(--color-line);border-radius:.8rem;padding:.6rem .8rem;background:var(--color-paper-2)}
.guide-page .gp-faq summary{cursor:pointer;font-size:.75rem;font-weight:800;color:var(--color-forest-950)}
.guide-page .gp-faq p{margin:.5rem 0 0;font-size:.72rem;line-height:2;color:var(--color-ink-2)}
.guide-page .gp-bot{display:grid;gap:.6rem}
.guide-page .gp-bot form{display:flex;gap:.5rem}
.guide-page .gp-bot input{flex:1;min-width:0}
.guide-page .gp-bot .gp-results{display:grid;gap:.5rem}
.guide-page .gp-bot .gp-result{padding:.65rem .75rem;border:1px solid var(--color-line);border-radius:.8rem;background:var(--color-paper-2);font-size:.72rem;line-height:1.9}
.guide-page .gp-bot .gp-result b{display:block;color:var(--color-forest-900);margin-bottom:.2rem}
.guide-page .gp-bot .gp-result a{font-weight:800;color:var(--color-forest-700)}
.guide-page .gp-chips{display:flex;flex-wrap:wrap;gap:.35rem}
.guide-page .gp-chips button{padding:.25rem .6rem;border-radius:999px;border:1px solid var(--color-line);background:var(--t-surface);font-size:.66rem;font-weight:700;color:var(--color-ink-2);cursor:pointer}
.guide-page .gp-muted{margin:0;font-size:.7rem;color:var(--color-mute);line-height:1.9}
.guide-page .gp-admin{margin-top:1rem}
.guide-page .gp-admin .gp-tabs{display:flex;gap:.4rem;margin-bottom:.8rem}
.guide-page .gp-admin .gp-tabs button{padding:.35rem .7rem;border-radius:.6rem;border:1px solid var(--color-line);background:var(--t-surface);font-size:.7rem;font-weight:800;color:var(--color-ink-2);cursor:pointer}
.guide-page .gp-admin .gp-tabs button.is-active{background:var(--color-forest-900);color:#fff;border-color:transparent}
.guide-page .gp-admin details{border:1px solid var(--color-line);border-radius:.8rem;padding:.6rem .8rem;margin-bottom:.5rem;background:var(--color-paper-2)}
.guide-page .gp-admin summary{cursor:pointer;font-size:.74rem;font-weight:800;color:var(--color-forest-950)}
.guide-page .gp-admin summary small{font-weight:600;color:var(--color-mute)}
.guide-page .gp-admin .gp-form{display:grid;gap:.5rem;margin-top:.6rem}
.guide-page .gp-admin .gp-form label{margin:0;font-size:.68rem;font-weight:700;color:var(--color-ink-2)}
.guide-page .gp-admin .gp-form input,.guide-page .gp-admin .gp-form select,.guide-page .gp-admin .gp-form textarea{margin-top:.2rem}
.guide-page .gp-admin .gp-form .gp-row{display:flex;flex-wrap:wrap;gap:.5rem}
.guide-page .gp-admin .gp-form .gp-row label{flex:1 1 8rem}
.guide-page .gp-admin .gp-check{display:flex;align-items:center;gap:.35rem}
.guide-page .gp-admin .gp-check input{width:auto;margin:0}
.guide-page .gp-empty{padding:1rem;text-align:center;font-size:.74rem;color:var(--color-mute)}
@media(min-width:860px){.guide-page .gp-layout{grid-template-columns:minmax(0,1.25fr) minmax(0,.75fr)}.guide-page .gp-hero{grid-template-columns:1.2fr .8fr;align-items:center}}
.guide-dock{position:fixed;z-index:130;inset-inline-end:1.1rem;bottom:5.6rem;display:flex;flex-direction:column;align-items:flex-end;gap:.6rem;direction:rtl;max-width:calc(100vw - 2rem)}
body.dsk-active .guide-dock{bottom:1.1rem}
body.dsk-active:has(.ux-tray) .guide-dock{bottom:4.6rem}
.guide-dock .gd-launch{display:inline-flex;align-items:center;gap:.45rem;padding:.65rem .9rem;border-radius:999px;border:1px solid #2b8060;background:linear-gradient(145deg,#176448,#0d3e2d);color:#eafff3;font-size:.75rem;font-weight:900;box-shadow:0 8px 25px #073c2b45;cursor:pointer}
.guide-dock .gd-launch small{display:inline-grid;place-items:center;min-width:1.5rem;height:1.5rem;padding:0 .3rem;border-radius:999px;background:#d7f4e5;color:#12563f;font-size:.66rem;font-weight:900}
.guide-dock .gd-panel{width:min(23rem,calc(100vw - 2rem));max-height:min(34rem,70vh);overflow:auto;border:1px solid var(--color-line);border-radius:1rem;background:var(--t-surface);box-shadow:0 18px 45px #073c2b45;padding:.9rem;display:grid;gap:.65rem}
.guide-dock .gd-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem}
.guide-dock .gd-head b{font-size:.85rem;color:var(--color-forest-950)}
.guide-dock .gd-head button{border:1px solid var(--color-line);background:var(--t-surface);border-radius:.6rem;padding:.2rem .55rem;font-size:.7rem;color:var(--color-mute);cursor:pointer}
.guide-dock .gd-progress{display:grid;gap:.3rem}
.guide-dock .gd-progress .gd-bar{height:.4rem;border-radius:999px;background:var(--color-paper-2);overflow:hidden}
.guide-dock .gd-progress .gd-bar i{display:block;height:100%;background:var(--color-forest-700)}
.guide-dock .gd-progress span{font-size:.66rem;color:var(--color-mute);font-weight:700}
.guide-dock .gd-step{padding:.6rem .7rem;border:1px solid var(--color-line);border-radius:.8rem;background:var(--color-paper-2)}
.guide-dock .gd-step b{display:block;font-size:.75rem;color:var(--color-forest-950)}
.guide-dock .gd-step p{margin:.25rem 0 0;font-size:.68rem;line-height:1.85;color:var(--color-ink-2)}
.guide-dock .gd-actions{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.5rem}
.guide-dock .gd-actions a,.guide-dock .gd-actions button{min-height:2rem;padding:.25rem .65rem;border-radius:.6rem;border:1px solid var(--color-line);background:var(--t-surface);font-size:.66rem;font-weight:800;color:var(--color-forest-800);cursor:pointer}
.guide-dock .gd-actions button[data-gd="complete"]{background:var(--color-forest-900);color:#fff;border-color:transparent}
.guide-dock .gd-list{display:grid;gap:.3rem;max-height:9.5rem;overflow:auto}
.guide-dock .gd-list a{display:flex;justify-content:space-between;gap:.4rem;padding:.3rem .5rem;border-radius:.5rem;font-size:.66rem;font-weight:700;color:var(--color-ink-2);background:var(--color-paper-2)}
.guide-dock .gd-list a.is-done{color:var(--color-forest-700)}
.guide-dock .gd-list a span:last-child{color:var(--color-mute)}
.guide-dock .gd-bot{display:flex;gap:.4rem}
.guide-dock .gd-bot input{flex:1;min-width:0}
.guide-dock .gd-bot button{padding:.3rem .7rem;border-radius:.6rem;border:1px solid transparent;background:var(--color-forest-900);color:#fff;font-size:.68rem;font-weight:800;cursor:pointer}
.guide-dock .gd-answers{display:grid;gap:.4rem}
.guide-dock .gd-answer{padding:.5rem .6rem;border:1px solid var(--color-line);border-radius:.7rem;background:var(--color-paper-2);font-size:.68rem;line-height:1.85}
.guide-dock .gd-answer b{display:block;color:var(--color-forest-900);margin-bottom:.2rem}
.guide-dock .gd-foot{font-size:.64rem;color:var(--color-mute);display:flex;justify-content:space-between;gap:.4rem}
.guide-home{margin:0 0 1rem}
.guide-home .gh-card{display:grid;gap:.6rem;padding:1rem 1.1rem;border:1px solid #2b8060;border-radius:1rem;background:linear-gradient(135deg,#0d3e2d,#176448);color:#eafff3}
.guide-home .gh-card b{font-size:.9rem}
.guide-home .gh-card p{margin:0;font-size:.72rem;line-height:1.9;color:#d6f5e6}
.guide-home .gh-bar{height:.4rem;border-radius:999px;background:#ffffff2b;overflow:hidden}
.guide-home .gh-bar i{display:block;height:100%;background:#8ee6b8}
.guide-home .gh-actions{display:flex;flex-wrap:wrap;gap:.45rem}
.guide-home .gh-actions a,.guide-home .gh-actions button{min-height:2.2rem;padding:.3rem .8rem;border-radius:.65rem;font-size:.7rem;font-weight:800;cursor:pointer;border:1px solid #ffffff55;background:#ffffff1a;color:#fff}
.guide-home .gh-actions a{background:#eafff3;color:#0d3e2d;border-color:transparent}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('guide-styles')) return
  const style = document.createElement('style')
  style.id = 'guide-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const say = (toast, message, tone = 'success') => { try { (toast || kitToast)(message, tone) } catch { kitToast(message, tone) } }
const rpc = async (db, fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message || 'rpc failed'); return data }
const errText = e => /دسترسی|ورود|نامعتبر|لازم|الزامی|یافت نشد|پروفایل|مرحله|پرسش|مدیر|کلید|تکراری|دامنه/.test(String(e?.message || '')) ? String(e.message) : errorText(e)
const notifyChanged = () => { try { document.dispatchEvent(new CustomEvent('sazeyar:guide-changed')) } catch { /* ignore */ } }

const progressHtml = (d, cls = 'gp') => `<div class="${cls}-progress"><div class="${cls}-bar"><i style="width:${Number(d?.percent || 0)}%"></i></div><span>${faNumber(d?.done || 0)} از ${faNumber(d?.total || 0)} گام تکمیل شده · ${faNumber(d?.percent || 0)}٪</span></div>`

function stepsHtml(d) {
  const steps = Array.isArray(d?.steps) ? d.steps : []
  if (!steps.length) return `<p class="gp-muted">هنوز گامی برای نقش شما تعریف نشده است.</p>`
  return `<ol class="gp-steps">${steps.map((s, i) => `<li class="gp-step ${s.completed ? 'is-done' : ''}">
    <span class="gp-num">${s.completed ? '✓' : faNumber(i + 1)}</span>
    <div>
      <b>${esc(s.title)}</b>
      <p>${esc(s.body)}</p>
      <div class="gp-links">
        ${s.route ? `<a href="#/${esc(s.route)}" data-go="${esc(s.route)}">${esc(s.action_label || 'رفتن به بخش')}</a>` : ''}
        ${s.completed ? '<span class="gp-done-tag">✓ انجام شد</span>' : `<button type="button" data-act="complete" data-key="${esc(s.key)}">انجام دادم</button>`}
      </div>
    </div>
  </li>`).join('')}</ol>`
}

function faqHtml(d) {
  const list = Array.isArray(d?.faq_suggestions) ? d.faq_suggestions : []
  if (!list.length) return `<p class="gp-muted">پرسش متداولی برای نمایش نیست.</p>`
  return `<div class="gp-faq">${list.map(f => `<details><summary>${esc(f.question)}</summary><p>${esc(f.answer || 'پاسخ این پرسش را از ربات راهنما بپرسید.')}</p></details>`).join('')}</div>`
}

function botResultHtml(matches, suggestions) {
  const list = Array.isArray(matches) ? matches : []
  if (!list.length) {
    const sugg = Array.isArray(suggestions) ? suggestions : []
    return `<p class="gp-muted">پاسخی پیدا نشد.${sugg.length ? ' یکی از این پرسش‌ها را امتحان کنید:' : ' عبارت کوتاه‌تری بنویسید.'}</p>${sugg.length ? `<div class="gp-chips">${sugg.map(s => `<button type="button" data-act="ask" data-q="${esc(s.question)}">${esc(s.question)}</button>`).join('')}</div>` : ''}`
  }
  return `<div class="gp-results">${list.map(m => `<div class="gp-result"><b>${esc(m.question)}</b><span>${esc(m.answer)}</span>${m.route ? ` <a href="#/${esc(m.route)}" data-go="${esc(m.route)}">رفتن به این بخش</a>` : ''}</div>`).join('')}</div>`
}

export function mountGuide(db, user, el, role, { toast } = {}) {
  if (!el) return
  ensureStyles()
  const canAdmin = role === 'admin' || role === 'super_admin'
  const S = { data: null, admin: null, tab: 'steps', bot: null, busy: false, error: '' }

  const load = async () => {
    try { S.data = await rpc(db, 'ls_guide_overview_061') } catch (e) { S.error = errText(e) }
  }
  const loadAdmin = async () => {
    if (!canAdmin) return
    try { S.admin = await rpc(db, 'ls_guide_admin_overview_061') } catch { S.admin = { steps: [], faq: [], stats: {} } }
  }
  const ask = async q => {
    const query = String(q || '').trim()
    if (query.length < 2) { say(toast, 'پرسش را کامل‌تر بنویسید.', 'warning'); return }
    try {
      const r = await rpc(db, 'ls_guide_bot_ask_061', { p_query: query })
      S.bot = { query, matches: r?.matches || [], suggestions: r?.suggestions || [] }
    } catch (e) { say(toast, errText(e), 'error') }
    paint()
  }

  const complete = async key => {
    try {
      S.data = await rpc(db, 'ls_guide_complete_061', { p_step_key: key })
      say(toast, 'این گام تکمیل شد.')
      notifyChanged()
      if (canAdmin) await loadAdmin()
    } catch (e) { say(toast, errText(e), 'error') }
    paint()
  }

  const reset = async () => {
    const ok = await confirmDialog('شروع دوبارهٔ مسیر آموزش', 'پیشرفت گام‌های شما پاک می‌شود. محتوای آموزشی تغییری نمی‌کند.', { confirmText: 'پاک کردن پیشرفت' })
    if (!ok) return
    try {
      S.data = await rpc(db, 'ls_guide_reset_061')
      say(toast, 'مسیر آموزش از ابتدا شروع شد.')
      notifyChanged()
      if (canAdmin) await loadAdmin()
      paint()
    } catch (e) { say(toast, errText(e), 'error') }
  }

  const stepPayload = form => {
    const v = name => form.querySelector(`[data-f="${name}"]`)?.value ?? ''
    return {
      key: v('key'), title: v('title'), body: v('body'), route: v('route'),
      action_label: v('action_label'), role_scope: v('role_scope'),
      sort_order: Number(v('sort_order') || 100), active: form.querySelector('[data-f="active"]')?.checked !== false
    }
  }
  const faqPayload = form => {
    const v = name => form.querySelector(`[data-f="${name}"]`)?.value ?? ''
    return {
      question: v('question'), answer: v('answer'), role_scope: v('role_scope'),
      keywords: String(v('keywords') || '').split(/[,،]/).map(s => s.trim()).filter(Boolean),
      sort_order: Number(v('sort_order') || 100), active: form.querySelector('[data-f="active"]')?.checked !== false
    }
  }
  const saveStep = async (id, form) => {
    try {
      await rpc(db, 'ls_guide_step_save_061', { p_id: id || null, p_payload: stepPayload(form) })
      say(toast, 'مرحله ذخیره شد.')
      await loadAdmin(); await load(); notifyChanged(); paint()
    } catch (e) { say(toast, errText(e), 'error') }
  }
  const saveFaq = async (id, form) => {
    try {
      await rpc(db, 'ls_guide_faq_save_061', { p_id: id || null, p_payload: faqPayload(form) })
      say(toast, 'پرسش ذخیره شد.')
      await loadAdmin(); paint()
    } catch (e) { say(toast, errText(e), 'error') }
  }

  const scopeOptions = selected => SCOPES.map(([k, v]) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${v}</option>`).join('')
  const stepForm = (s = {}) => `<div class="gp-form" data-form="step">
    <div class="gp-row">
      <label>کلید (انگلیسی)<input data-f="key" maxlength="41" value="${esc(s.key || '')}" placeholder="first_rfq"></label>
      <label>دامنهٔ نقش<select data-f="role_scope">${scopeOptions(s.role_scope || 'all')}</select></label>
      <label>ترتیب<input data-f="sort_order" type="number" min="0" max="999" value="${esc(s.sort_order ?? 100)}"></label>
    </div>
    <label>عنوان<input data-f="title" maxlength="120" value="${esc(s.title || '')}"></label>
    <label>متن راهنما<textarea data-f="body" rows="3" maxlength="2000">${esc(s.body || '')}</textarea></label>
    <div class="gp-row">
      <label>مقصد (کلید صفحه)<input data-f="route" maxlength="41" value="${esc(s.route || '')}" placeholder="rfq"></label>
      <label>برچسب دکمه<input data-f="action_label" maxlength="40" value="${esc(s.action_label || '')}"></label>
    </div>
    <label class="gp-check"><input data-f="active" type="checkbox" ${s.active === false ? '' : 'checked'}> فعال برای نمایش</label>
    <div><button type="button" class="btn-primary" data-act="save-step" data-id="${esc(s.id || '')}">ذخیرهٔ مرحله</button></div>
  </div>`
  const faqForm = (f = {}) => `<div class="gp-form" data-form="faq">
    <label>پرسش<input data-f="question" maxlength="200" value="${esc(f.question || '')}"></label>
    <label>پاسخ<textarea data-f="answer" rows="3" maxlength="2000">${esc(f.answer || '')}</textarea></label>
    <div class="gp-row">
      <label>کلیدواژه‌ها (با ویرگول)<input data-f="keywords" value="${esc((f.keywords || []).join('، '))}"></label>
      <label>دامنهٔ نقش<select data-f="role_scope">${scopeOptions(f.role_scope || 'all')}</select></label>
      <label>ترتیب<input data-f="sort_order" type="number" min="0" max="999" value="${esc(f.sort_order ?? 100)}"></label>
    </div>
    <label class="gp-check"><input data-f="active" type="checkbox" ${f.active === false ? '' : 'checked'}> فعال</label>
    <div><button type="button" class="btn-primary" data-act="save-faq" data-id="${esc(f.id || '')}">ذخیرهٔ پرسش</button></div>
  </div>`

  const adminHtml = () => {
    if (!canAdmin) return ''
    if (!S.admin) return `<section class="gp-card gp-admin">${loading('در حال دریافت محتوای آموزش…')}</section>`
    const steps = Array.isArray(S.admin.steps) ? S.admin.steps : []
    const faqs = Array.isArray(S.admin.faq) ? S.admin.faq : []
    const body = S.tab === 'faq'
      ? `<details><summary>افزودن پرسش جدید</summary>${faqForm()}</details>${faqs.map(f => `<details><summary>${esc(f.question)} <small>${esc(scopeLabel(f.role_scope))}${f.active ? '' : ' · غیرفعال'}</small></summary>${faqForm(f)}</details>`).join('')}`
      : `<details><summary>افزودن مرحلهٔ جدید</summary>${stepForm()}</details>${steps.map(s => `<details><summary>${esc(s.title)} <small>${esc(scopeLabel(s.role_scope))} · ${faNumber(s.completed_users || 0)} کاربر${s.active ? '' : ' · غیرفعال'}</small></summary>${stepForm(s)}</details>`).join('')}`
    return `<section class="gp-card gp-admin">
      <h3>مدیریت محتوای آموزش</h3>
      <div class="gp-tabs" role="tablist">
        <button type="button" class="${S.tab === 'steps' ? 'is-active' : ''}" data-act="tab" data-tab="steps">مراحل (${faNumber(steps.length)})</button>
        <button type="button" class="${S.tab === 'faq' ? 'is-active' : ''}" data-act="tab" data-tab="faq">پرسش‌های متداول (${faNumber(faqs.length)})</button>
      </div>
      <p class="gp-muted">${faNumber(S.admin.stats?.learners || 0)} کاربر مسیر آموزش را آغاز کرده‌اند و ${faNumber(S.admin.stats?.completions || 0)} گام تکمیل شده است. هر تغییر در گزارش رویدادها ثبت می‌شود.</p>
      ${body || '<p class="gp-empty">محتوایی ثبت نشده است.</p>'}
    </section>`
  }

  const pageHtml = () => {
    if (!S.data && S.error) return `<div class="guide-page"><section class="gp-card"><h3>راهنمای متالینو در دسترس نیست</h3><p class="gp-muted">${esc(S.error)}</p></section></div>`
    if (!S.data) return `<div class="guide-page">${loading('در حال آماده‌سازی مسیر آموزش…')}</div>`
    const d = S.data
    const next = (d.steps || []).find(s => !s.completed)
    return `<div class="guide-page" dir="rtl">
      <section class="gp-hero">
        <div>
          <small>مسیر آموزش نقش‌ها · ${esc(ROLE_LABELS[d.role] || d.role || 'کاربر')}</small>
          <h2>راهنمای شروع متالینو</h2>
          <p>گام‌های پیشنهادی برای نقش شما به‌ترتیب نمایش داده شده‌اند. هر گام را انجام دهید و همان‌جا «انجام دادم» را بزنید. پیشرفت شما فقط برای خودتان محاسبه می‌شود.</p>
        </div>
        <div>
          ${progressHtml(d)}
          <div class="gp-actions" style="margin-top:.6rem">
            ${next?.route ? `<a class="btn-light" href="#/${esc(next.route)}" data-go="${esc(next.route)}">ادامه: ${esc(next.title)}</a>` : '<span class="gp-done-tag">✓ همهٔ گام‌ها تکمیل شده است</span>'}
            ${d.dismissed ? '<button type="button" class="btn-outline" data-act="undismiss">نمایش یادآوری در خانه</button>' : ''}
            <button type="button" class="btn-outline" data-act="reset">شروع دوباره</button>
          </div>
        </div>
      </section>
      <div class="gp-layout">
        <div class="gp-body">
          <section class="gp-card"><h3>گام‌های مسیر شما</h3>${stepsHtml(d)}</section>
          ${adminHtml()}
        </div>
        <div class="gp-body">
          <section class="gp-card gp-bot">
            <h3>ربات راهنما</h3>
            <p class="gp-muted">پرسش خود را بنویسید؛ پاسخ از میان همین گام‌ها و پرسش‌های متداول انتخاب می‌شود.</p>
            <form data-form="bot"><input name="q" maxlength="300" placeholder="مثلاً: چطور سفارشم را پیگیری کنم؟" aria-label="پرسش از ربات راهنما"><button type="submit" class="btn-primary">بپرس</button></form>
            ${S.bot ? botResultHtml(S.bot.matches, S.bot.suggestions) : `<div class="gp-chips">${(d.faq_suggestions || []).map(f => `<button type="button" data-act="ask" data-q="${esc(f.question)}">${esc(f.question)}</button>`).join('')}</div>`}
          </section>
          <section class="gp-card"><h3>پرسش‌های متداول</h3>${faqHtml(d)}</section>
        </div>
      </div>
    </div>`
  }

  const paint = () => { el.innerHTML = pageHtml() }
  el.addEventListener('click', e => {
    const askBtn = e.target.closest('[data-act="ask"]')
    if (askBtn) { e.preventDefault(); ask(askBtn.dataset.q); return }
    const btn = e.target.closest('button[data-act]')
    if (!btn) return
    const act = btn.dataset.act
    if (act === 'complete') { btn.disabled = true; complete(btn.dataset.key) }
    else if (act === 'reset') reset()
    else if (act === 'undismiss') {
      rpc(db, 'ls_guide_dismiss_061', { p_dismissed: false })
        .then(async () => { await load(); notifyChanged(); paint(); say(toast, 'یادآوری مسیر آموزش در صفحهٔ اصلی نمایش داده می‌شود.') })
        .catch(e => say(toast, errText(e), 'error'))
    }
    else if (act === 'tab') { S.tab = btn.dataset.tab; paint() }
    else if (act === 'save-step') saveStep(btn.dataset.id || null, btn.closest('[data-form="step"]'))
    else if (act === 'save-faq') saveFaq(btn.dataset.id || null, btn.closest('[data-form="faq"]'))
  })
  el.addEventListener('submit', e => {
    const form = e.target.closest('form[data-form="bot"]')
    if (!form) return
    e.preventDefault()
    ask(new FormData(form).get('q'))
  })

  paint()
  Promise.all([load(), loadAdmin()]).then(paint).catch(e => { S.error = errText(e); paint() })
}

export function mountGuideHome(db, el, { toast } = {}) {
  if (!el) return
  ensureStyles()
  let dismissed = false
  const load = async () => {
    try {
      const d = await rpc(db, 'ls_guide_overview_061')
      if (!d || d.percent >= 100 || d.dismissed) { el.innerHTML = ''; return }
      const next = (d.steps || []).find(s => !s.completed)
      if (!next) { el.innerHTML = ''; return }
      el.innerHTML = `<section class="guide-home"><div class="gh-card">
        <b>مسیر شروع متالینو · ${faNumber(d.percent)}٪</b>
        <p>گام بعدی: ${esc(next.title)}</p>
        <div class="gh-bar"><i style="width:${Number(d.percent || 0)}%"></i></div>
        <div class="gh-actions">
          <a href="#/guide" data-go="guide">${next.route ? 'ادامهٔ مسیر' : 'مشاهدهٔ مسیر'}</a>
          <button type="button" data-gh="dismiss">الان نه</button>
        </div>
      </div></section>`
    } catch { el.innerHTML = '' }
  }
  el.addEventListener('click', async e => {
    if (!e.target.closest('[data-gh="dismiss"]')) return
    try {
      await rpc(db, 'ls_guide_dismiss_061', { p_dismissed: true })
      dismissed = true
      el.innerHTML = ''
      say(toast, 'راهنمای شروع پنهان شد؛ از منوی حساب به آن دسترسی دارید.')
    } catch (err) { say(toast, errText(err), 'error') }
  })
  const onChange = () => { if (!dismissed) load() }
  document.addEventListener('sazeyar:guide-changed', onChange)
  void load()
  return () => document.removeEventListener('sazeyar:guide-changed', onChange)
}

export function mountGuideBot(db, { toast } = {}) {
  ensureStyles()
  if (typeof document === 'undefined') return () => {}
  const root = document.createElement('div')
  root.className = 'guide-dock'
  document.body.appendChild(root)
  const S = { data: null, open: false, bot: null, busy: false, hidden: false }

  const shellHtml = () => {
    if (S.hidden) return ''
    const d = S.data
    const next = (d?.steps || []).find(s => !s.completed)
    const answers = S.bot ? (S.bot.matches || []) : []
    return `${S.open ? `<div class="gd-panel" role="dialog" aria-label="ربات راهنما">
      <div class="gd-head"><b>ربات راهنما</b><button type="button" data-gd="close" aria-label="بستن">بستن</button></div>
      ${d ? progressHtml(d, 'gd') : '<p class="gp-muted">در حال دریافت مسیر…</p>'}
      ${next ? `<div class="gd-step"><b>گام بعدی: ${esc(next.title)}</b><p>${esc(next.body)}</p><div class="gd-actions">
        ${next.route ? `<a href="#/${esc(next.route)}" data-go="${esc(next.route)}" data-gd="nav">${esc(next.action_label || 'رفتن')}</a>` : ''}
        <button type="button" data-gd="complete" data-key="${esc(next.key)}">انجام دادم</button>
      </div></div>` : (d ? '<p class="gp-muted">✓ همهٔ گام‌های مسیر شما تکمیل شده است.</p>' : '')}
      <div class="gd-list">${(d?.steps || []).map(s => `<a href="#/${esc(s.route || 'guide')}" data-go="${esc(s.route || 'guide')}" data-gd="nav" class="${s.completed ? 'is-done' : ''}"><span>${s.completed ? '✓ ' : ''}${esc(s.title)}</span><span>${s.completed ? 'تکمیل' : ''}</span></a>`).join('')}</div>
      <form class="gd-bot" data-gd-form><input name="q" maxlength="300" placeholder="پرسش شما…" aria-label="پرسش از ربات راهنما"><button type="submit">بپرس</button></form>
      ${answers.length ? `<div class="gd-answers">${answers.map(m => `<div class="gd-answer"><b>${esc(m.question)}</b>${esc(m.answer)}${m.route ? ` <a href="#/${esc(m.route)}" data-go="${esc(m.route)}" data-gd="nav">رفتن</a>` : ''}</div>`).join('')}</div>` : ''}
      <div class="gd-foot"><a href="#/guide" data-go="guide" data-gd="nav" style="font-weight:800;color:var(--color-forest-700)">صفحهٔ آموزش</a><span>پاسخ‌ها از محتوای ثبت‌شده است</span></div>
    </div>` : ''}
    <button type="button" class="gd-launch" data-gd="toggle" aria-expanded="${S.open}">راهنما${d ? `<small>${faNumber(d.percent)}٪</small>` : ''}</button>`
  }
  const paint = () => { root.innerHTML = shellHtml() }
  const load = async () => { try { S.data = await rpc(db, 'ls_guide_overview_061') } catch { S.data = null; S.hidden = true } paint() }
  const ask = async q => {
    const query = String(q || '').trim()
    if (query.length < 2) { say(toast, 'پرسش را کامل‌تر بنویسید.', 'warning'); return }
    try { S.bot = await rpc(db, 'ls_guide_bot_ask_061', { p_query: query }); paint() } catch (e) { say(toast, errText(e), 'error') }
  }

  root.addEventListener('click', async e => {
    const t = e.target.closest('[data-gd]')
    if (!t) return
    const act = t.dataset.gd
    if (act === 'toggle') { S.open = !S.open; paint(); if (S.open && !S.data) await load() }
    else if (act === 'close') { S.open = false; paint() }
    else if (act === 'nav') { S.open = false; setTimeout(paint, 0) }
    else if (act === 'complete') {
      t.disabled = true
      try {
        S.data = await rpc(db, 'ls_guide_complete_061', { p_step_key: t.dataset.key })
        say(toast, 'این گام تکمیل شد.')
        notifyChanged()
      } catch (err) { say(toast, errText(err), 'error') }
      paint()
    }
  })
  root.addEventListener('submit', e => {
    if (!e.target.closest('[data-gd-form]')) return
    e.preventDefault()
    ask(new FormData(e.target).get('q'))
  })
  const onChange = () => { if (S.data) load() }
  document.addEventListener('sazeyar:guide-changed', onChange)

  paint()
  load()
  return () => {
    document.removeEventListener('sazeyar:guide-changed', onChange)
    root.remove()
  }
}
