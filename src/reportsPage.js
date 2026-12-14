import { esc, faNumber, faDate, loading, emptyState, confirmDialog, toast as kitToast, errorText } from './uiKit.js'
import { jpDate, jpDateTime } from './jalali.js'

const ROLES = { operations: 'عملیات', support: 'پشتیبانی', qc: 'کیفیت', admin: 'مدیر', super_admin: 'مدیر ارشد', marketer: 'بازاریاب', sales_agent: 'کارشناس فروش', sales_manager: 'مدیر فروش', finance_agent: 'کارشناس مالی', warehouse_agent: 'انباردار', office_agent: 'کارمند اداری', tech_manager: 'مدیر فنی', tech_support: 'پشتیبان فنی' }
const STATUS = { draft: 'پیش‌نویس', submitted: 'ارسال‌شده', reviewed: 'بازبینی‌شده' }
const DIRECTIONS = { out: 'خروجی', in: 'ورودی' }
const OUTCOMES = {
  answered: 'پاسخ داده شد', no_answer: 'پاسخ نداد', left_message: 'پیام گذاشته شد',
  wrong_number: 'شماره اشتباه', callback: 'درخواست تماس مجدد', interested: 'علاقه‌مند',
  not_interested: 'بی‌علاقه', done: 'انجام شد', open: 'باز'
}

const CSS = `
.reports-page{direction:rtl;text-align:right;color:rgb(var(--mt-fg))}
.reports-page .rp-kicker{margin:0 0 .3rem;color:rgb(var(--mt-primary));font-size:.68rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase}
.reports-page .rp-intro{margin:.55rem 0 1rem;color:rgb(var(--mt-fg-2));font-size:.82rem;line-height:2;max-width:50rem}
.reports-page .rp-hero{display:flex;flex-wrap:wrap;gap:.7rem;align-items:flex-end;justify-content:space-between;margin-bottom:.2rem}
.reports-page .rp-hero h1{margin:0;font-size:clamp(1.45rem,2.6vw,2rem);font-weight:800;line-height:1.4;letter-spacing:-.01em}
.reports-page .rp-badges{display:flex;flex-wrap:wrap;gap:.4rem}
.reports-page .rp-badge{display:inline-flex;align-items:center;padding:.25rem .65rem;border:1px solid rgb(var(--mt-primary)/.25);border-radius:999px;background:rgb(var(--mt-primary)/.09);color:rgb(var(--mt-primary));font-size:.66rem;font-weight:800}
.reports-page .rp-badge--mute{background:rgb(var(--mt-fg)/.04);border-color:rgb(var(--mt-line)/.8);color:rgb(var(--mt-fg-2))}
.reports-page .rp-badge--warn{background:rgb(var(--mt-warn-bg));border-color:rgb(var(--mt-warn)/.3);color:rgb(var(--mt-warn))}
.reports-page .rp-card{padding:1.1rem;border:1px solid rgb(var(--mt-line)/.75);border-radius:1.25rem;background:rgb(var(--mt-surface));box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset);margin-bottom:.9rem}
.reports-page .rp-card h3,.reports-page .rp-card h4{margin:0 0 .7rem;font-size:.88rem;font-weight:800;color:rgb(var(--mt-fg))}
.reports-page .rp-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5rem,1fr));gap:.6rem;margin-bottom:.9rem}
.reports-page .rp-stat{padding:.85rem .9rem;border:1px solid rgb(var(--mt-line)/.75);border-radius:1.1rem;background:linear-gradient(180deg,var(--mt-sheen),var(--mt-sheen-2)),rgb(var(--mt-surface));box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}
.reports-page .rp-stat b{display:block;font-size:1.2rem;font-weight:800;color:rgb(var(--mt-fg))}
.reports-page .rp-stat span{font-size:.68rem;color:rgb(var(--mt-fg-2))}
.reports-page .rp-form{display:grid;gap:.7rem}
.reports-page .rp-form label{margin:0;font-size:.73rem;font-weight:700;color:rgb(var(--mt-fg-2))}
.reports-page .rp-form input,.reports-page .rp-form select,.reports-page .rp-form textarea{width:100%;margin-top:.28rem}
.reports-page .rp-form small{display:block;margin-top:.2rem;font-size:.65rem;color:rgb(var(--mt-fg-2));line-height:1.8}
.reports-page .rp-grid{display:grid;gap:.7rem}
.reports-page .rp-actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.2rem}
.reports-page .rp-actions button{border-radius:999px}
.reports-page .rp-msg{margin:.4rem 0 0;min-height:1rem;font-size:.72rem;font-weight:800;color:rgb(var(--mt-bad))}
.reports-page .rp-hint{margin:0;padding:.6rem .8rem;border-radius:1rem;background:rgb(var(--mt-fg)/.03);color:rgb(var(--mt-fg-2));font-size:.7rem;line-height:1.9}
.reports-page .rp-review{margin:.5rem 0 0;padding:.6rem .8rem;border-radius:1rem;background:rgb(var(--mt-ok-bg));color:rgb(var(--mt-ok));font-size:.72rem;line-height:1.9}
.reports-page .rp-range{display:flex;flex-wrap:wrap;gap:.5rem;align-items:end;margin-bottom:.9rem}
.reports-page .rp-range label{margin:0;font-size:.7rem;font-weight:700;color:rgb(var(--mt-fg-2))}
.reports-page .rp-range input{margin-top:.25rem}
.reports-page .rp-table{width:100%;border-collapse:collapse;font-size:.72rem}
.reports-page .rp-table th,.reports-page .rp-table td{padding:.55rem .5rem;border-bottom:1px solid rgb(var(--mt-line)/.6);text-align:right;vertical-align:top}
.reports-page .rp-table th{color:rgb(var(--mt-fg-2));font-weight:800;white-space:nowrap;background:rgb(var(--mt-fg)/.03)}
.reports-page .rp-table td small{display:block;color:rgb(var(--mt-fg-2));font-size:.63rem;line-height:1.7}
.reports-page .rp-follow{display:flex;flex-wrap:wrap;gap:.45rem;align-items:center;justify-content:space-between;padding:.55rem .7rem;border:1px solid rgb(var(--mt-line)/.7);border-radius:.9rem;margin-bottom:.45rem;font-size:.72rem}
.reports-page .rp-follow b{color:rgb(var(--mt-primary))}
.reports-page .rp-empty{padding:1.1rem .7rem;text-align:center;color:rgb(var(--mt-fg-2));font-size:.75rem;line-height:2}
.reports-page .rp-list{margin:0;padding:0;list-style:none;display:grid;gap:.35rem}
.reports-page .rp-list li{display:flex;flex-wrap:wrap;gap:.4rem .8rem;align-items:center;justify-content:space-between;padding:.5rem .65rem;border:1px solid rgb(var(--mt-line)/.7);border-radius:.85rem;font-size:.7rem}
@media(min-width:760px){.reports-page .rp-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:1rem;align-items:start}.reports-page .rp-form{grid-template-columns:repeat(3,minmax(0,1fr))}.reports-page .rp-form .rp-wide{grid-column:1/-1}}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('reports-styles')) return
  const style = document.createElement('style')
  style.id = 'reports-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const say = (toast, message, tone = 'success') => { try { (toast || kitToast)(message, tone) } catch { kitToast(message, tone) } }
const digits = v => String(v ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const num = v => { const n = Number(digits(v).replace(/[,٬\s]/g, '')); return Number.isFinite(n) ? n : 0 }
const rpc = async (db, fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message || 'خطا در ارتباط با سرور'); return data }
const errText = e => /دسترسی|ورود|نامعتبر|معتبر|لازم|مجاز|یافت نشد|بازبینی|بیشتر|عدد|نویسه|آینده|گزارش|تاریخ|موضوع|شناسه|مدت|زمان|تماس/.test(String(e?.message || '')) ? String(e.message) : errorText(e)
const isoDay = d => { const x = d ? new Date(d) : new Date(); if (Number.isNaN(x.getTime())) return ''; return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoDay(d) }
const timeFa = iso => { if (!iso) return '—'; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(d) }
const toISO = v => v ? new Date(v).toISOString() : null
const roleFa = r => ROLES[r] || r || '—'

export function mountReports(db, user, el, role, { toast } = {}) {
  ensureStyles()
  const today = isoDay()
  const team = ['operations', 'support', 'admin', 'super_admin'].includes(role)
  const st = { from: addDays(today, -6), to: today, data: null, busy: false }

  const statusBadge = s => `<span class="rp-badge ${s === 'reviewed' ? '' : s === 'submitted' ? 'rp-badge--warn' : 'rp-badge--mute'}">${esc(STATUS[s] || s)}</span>`

  function hero() {
    return `<div class="rp-hero"><div><p class="rp-kicker">متالینو · گزارش عملیات</p><h1>گزارش روزانه و تلفنی</h1></div><div class="rp-badges">
      <span class="rp-badge">${esc(roleFa(role))}</span>
      <span class="rp-badge ${team ? '' : 'rp-badge--mute'}">${team ? 'نمای تیمی' : 'نمای شخصی'}</span>
      <span class="rp-badge rp-badge--mute">امروز ${esc(faDate(today))}</span>
    </div></div>
    <p class="rp-intro">گزارش پایان شیفت را ثبت و ارسال کنید؛ تماس‌های مهم را با نتیجه و پیگیری ثبت کنید. گزارش‌های ارسال‌شده برای بازبینی مدیر نمایش داده می‌شوند.</p>`
  }

  function statsHtml(d) {
    const s = d.daily_stats || {}, p = d.phone_stats || {}
    const rate = s.calls_made ? Math.round((s.calls_answered / s.calls_made) * 100) : 0
    return `<div class="rp-stats">
      <div class="rp-stat"><b>${faNumber(s.calls_made || 0)}</b><span>تماس ثبت‌شده در گزارش‌ها</span></div>
      <div class="rp-stat"><b>${faNumber(rate)}٪</b><span>پاسخ تماس‌ها</span></div>
      <div class="rp-stat"><b>${faNumber(s.leads_touched || 0)}</b><span>سرنخ پیگیری‌شده</span></div>
      <div class="rp-stat"><b>${faNumber(s.orders_touched || 0)}</b><span>سفارش بررسی‌شده</span></div>
      <div class="rp-stat"><b>${faNumber(s.rfqs_handled || 0)}</b><span>استعلام انجام‌شده</span></div>
      <div class="rp-stat"><b>${faNumber(p.calls || 0)}</b><span>تماس تلفنی در بازه</span></div>
      <div class="rp-stat"><b>${faNumber(p.open_followups || 0)}</b><span>پیگیری تلفنی باز</span></div>
    </div>`
  }

  function dailyForm(d) {
    const t = d.today || {}
    const locked = t.status === 'reviewed'
    const val = (k, fallback) => t[k] == null ? fallback : t[k]
    return `<div class="rp-card"><h3>گزارش امروز</h3>
      <p class="rp-hint">${locked ? 'این گزارش بازبینی شده و قابل ویرایش نیست.' : t.status === 'submitted' ? 'گزارش ارسال شده است؛ ویرایش آن را به پیش‌نویس برمی‌گرداند و باید دوباره ارسال شود.' : 'پیش‌نویس را هر زمان می‌توانید ذخیره کنید؛ برای بازبینی مدیر باید ارسال شود.'}</p>
      <form class="rp-form" id="rpForm" onsubmit="return false">
        <label>تعداد تماس<input id="rpCalls" type="number" min="0" max="500" value="${esc(val('calls_made', 0))}" ${locked ? 'disabled' : ''}></label>
        <label>پاسخ داده‌شده<input id="rpAnswered" type="number" min="0" max="500" value="${esc(val('calls_answered', 0))}" ${locked ? 'disabled' : ''}></label>
        <label>سرنخ پیگیری‌شده<input id="rpLeads" type="number" min="0" max="500" value="${esc(val('leads_touched', 0))}" ${locked ? 'disabled' : ''}></label>
        <label>سفارش بررسی‌شده<input id="rpOrders" type="number" min="0" max="500" value="${esc(val('orders_touched', 0))}" ${locked ? 'disabled' : ''}></label>
        <label>استعلام انجام‌شده<input id="rpRfqs" type="number" min="0" max="500" value="${esc(val('rfqs_handled', 0))}" ${locked ? 'disabled' : ''}></label>
        <label class="rp-wide">خلاصهٔ کار<textarea id="rpSummary" rows="3" maxlength="2000" ${locked ? 'disabled' : ''} placeholder="مثلاً: پیگیری سرنخ‌های تهران و هماهنگی ارسال دو سفارش">${esc(t.summary || '')}</textarea><small>حداقل ۱۰ نویسه؛ این متن برای بازبینی مدیر استفاده می‌شود.</small></label>
        <label class="rp-wide">مشکلات<textarea id="rpIssues" rows="2" maxlength="2000" ${locked ? 'disabled' : ''} placeholder="اختیاری">${esc(t.issues || '')}</textarea></label>
        <label class="rp-wide">برنامهٔ روز بعد<textarea id="rpPlan" rows="2" maxlength="2000" ${locked ? 'disabled' : ''} placeholder="اختیاری">${esc(t.plan_next || '')}</textarea></label>
      </form>
      ${locked ? `<div class="rp-review">بازبینی‌شده${t.review_note ? ` — ${esc(t.review_note)}` : ''}</div>` : `<div class="rp-actions"><button type="button" class="secondary-button" data-act="save-report" data-submit="0">ذخیرهٔ پیش‌نویس</button><button type="button" data-act="save-report" data-submit="1">ارسال گزارش</button></div>`}
      <p class="rp-msg" id="rpFormMsg" role="alert"></p>
    </div>`
  }

  function callForm(d) {
    return `<div class="rp-card"><h3>ثبت گزارش تماس</h3>
      <form class="rp-form" id="rpCallForm" onsubmit="return false">
        <label>جهت<select id="rpDirection"><option value="out">خروجی (ما تماس گرفتیم)</option><option value="in">ورودی (مشتری تماس گرفت)</option></select></label>
        <label>شمارهٔ تماس<input id="rpPhone" type="tel" inputmode="tel" maxlength="30" placeholder="۰۹۱۲…"></label>
        <label>نام مخاطب<input id="rpContact" maxlength="120" placeholder="اختیاری"></label>
        <label>موضوع<input id="rpSubject" maxlength="160" placeholder="مثلاً پیگیری استعلام میلگرد"></label>
        <label>نتیجه<select id="rpOutcome">${Object.entries(OUTCOMES).map(([k, v]) => `<option value="${k}" ${k === 'interested' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>مدت (ثانیه)<input id="rpDuration" type="number" min="0" max="7200" placeholder="اختیاری"></label>
        <label>پیگیری در${jpDateTime('rpFollow', '')}<small>اختیاری؛ شمسی. در داشبورد پیگیری‌ها یادآوری می‌شود.</small></label>
        ${team ? `<label>شناسهٔ سرنخ CRM<input id="rpLead" maxlength="36" placeholder="اختیاری؛ برای اتصال به خط زمانی سرنخ"><small>اگر پر شود، تماس در CRM همان سرنخ هم ثبت می‌شود.</small></label>` : ''}
        <label class="rp-wide">یادداشت<textarea id="rpNotes" rows="2" maxlength="2000" placeholder="اختیاری">${esc(d ? '' : '')}</textarea></label>
      </form>
      <div class="rp-actions"><button type="button" data-act="add-call">ثبت تماس</button></div>
      <p class="rp-msg" id="rpCallMsg" role="alert"></p>
    </div>`
  }

  function followups(d) {
    if (!d.followups?.length) return ''
    return `<div class="rp-card"><h3>پیگیری‌های تلفنی نزدیک</h3>${d.followups.map(f => `<div class="rp-follow">
      <span><b>${esc(f.contact_name || 'مخاطب بدون نام')}</b> — ${esc(f.phone)}<small style="display:block;color:var(--color-mute);font-size:.64rem">${timeFa(f.follow_up_at)} · ${esc(OUTCOMES[f.outcome] || f.outcome)}${team && f.author_name ? ` · ${esc(f.author_name)}` : ''}</small></span>
      <button type="button" class="secondary-button" data-act="followup-done" data-id="${esc(f.id)}">انجام شد</button>
    </div>`).join('')}</div>`
  }

  function callsTable(d) {
    const rows = d.recent_phone || []
    return `<div class="rp-card"><h3>آخرین تماس‌ها</h3>${rows.length ? `<div style="overflow-x:auto"><table class="rp-table"><thead><tr><th>زمان</th>${team ? '<th>کارشناس</th>' : ''}<th>مخاطب</th><th>جهت</th><th>نتیجه</th><th>موضوع</th><th>پیگیری</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${timeFa(r.occurred_at)}</td>${team ? `<td>${esc(r.author_name || '—')}</td>` : ''}<td>${esc(r.contact_name || '—')}<small>${esc(r.phone)}</small></td><td>${esc(DIRECTIONS[r.direction] || r.direction)}</td><td>${esc(OUTCOMES[r.outcome] || r.outcome)}</td><td>${esc(r.subject)}${r.lead_id ? '<small>متصل به سرنخ CRM</small>' : ''}</td><td>${r.follow_up_at ? `${timeFa(r.follow_up_at)}${r.follow_up_done ? ' ✓' : ''}` : '—'}</td></tr>`).join('')}
    </tbody></table></div>` : `<p class="rp-empty">در این بازه تماسی ثبت نشده است.</p>`}</div>`
  }

  function reportsTable(d) {
    const rows = d.reports || []
    return `<div class="rp-card"><h3>${team ? 'گزارش‌های تیم' : 'گزارش‌های من'} <span class="rp-badge rp-badge--mute">${faNumber(rows.length)}</span></h3>
      ${rows.length ? `<div style="overflow-x:auto"><table class="rp-table"><thead><tr><th>تاریخ</th>${team ? '<th>کارشناس</th>' : ''}<th>تماس/پاسخ</th><th>سرنخ</th><th>سفارش</th><th>استعلام</th><th>وضعیت</th><th>خلاصه</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(faDate(r.report_date))}</td>${team ? `<td>${esc(r.author_name || '—')}<small>${esc(roleFa(r.role))}</small></td>` : ''}<td>${faNumber(r.calls_made)} / ${faNumber(r.calls_answered)}</td><td>${faNumber(r.leads_touched)}</td><td>${faNumber(r.orders_touched)}</td><td>${faNumber(r.rfqs_handled)}</td><td>${statusBadge(r.status)}${r.review_note ? `<small>${esc(r.review_note)}</small>` : ''}</td><td>${esc((r.summary || '').slice(0, 70))}${(r.summary || '').length > 70 ? '…' : ''}</td><td>${d.can_review && r.status === 'submitted' && r.user_id !== user.id ? `<button type="button" class="secondary-button" data-act="review" data-id="${esc(r.id)}">بازبینی</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : `<p class="rp-empty">در این بازه گزارشی ثبت نشده است.</p>`}</div>`
  }

  function teamTable(d) {
    if (!team) return ''
    const rows = d.team_rows || []
    return `<div class="rp-card"><h3>جمع‌بندی هر کارشناس</h3>${rows.length ? `<div style="overflow-x:auto"><table class="rp-table"><thead><tr><th>کارشناس</th><th>نقش</th><th>گزارش</th><th>تماس</th><th>پاسخ</th><th>سرنخ</th><th>سفارش</th><th>استعلام</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(r.author_name || '—')}</td><td>${esc(roleFa(r.role))}</td><td>${faNumber(r.reports)}</td><td>${faNumber(r.calls)}</td><td>${faNumber(r.answered)}</td><td>${faNumber(r.leads)}</td><td>${faNumber(r.orders)}</td><td>${faNumber(r.rfqs)}</td></tr>`).join('')}
    </tbody></table></div>` : `<p class="rp-empty">در این بازه گزارشی ثبت نشده است.</p>`}</div>`
  }

  function myHistory(d) {
    const rows = d.my_reports || []
    if (!rows.length) return ''
    return `<div class="rp-card"><h3>تاریخچهٔ گزارش‌های من</h3><ul class="rp-list">${rows.map(r => `<li><span>${esc(faDate(r.report_date))} · ${faNumber(r.calls_made)} تماس</span>${statusBadge(r.status)}</li>`).join('')}</ul></div>`
  }

  function render() {
    const d = st.data
    if (!d) return
    el.innerHTML = `<section class="reports-page" dir="rtl">
      ${hero()}
      <div class="rp-range">
        <label>از تاریخ${jpDate('rpFrom', st.from, { max: today })}</label>
        <label>تا تاریخ${jpDate('rpTo', st.to, { max: today })}</label>
        <button type="button" class="secondary-button" data-act="apply-range">اعمال بازه</button>
      </div>
      ${statsHtml(d)}
      ${d.can_review ? '<p class="rp-hint" style="margin-bottom:.9rem">بازبینی فقط برای گزارش‌های ارسال‌شدهٔ همکاران فعال است؛ گزارش خودتان قابل بازبینی نیست.</p>' : ''}
      <div class="rp-split">
        ${dailyForm(d)}
        ${callForm(d)}
      </div>
      ${followups(d)}
      ${callsTable(d)}
      ${reportsTable(d)}
      ${teamTable(d)}
      ${myHistory(d)}
    </section>`
    el.dataset.ready = '1'
  }

  async function load() {
    try {
      if (!el.dataset.ready) loading(el)
      st.data = await rpc(db, 'ls_reports_overview_062', { p_from: st.from, p_to: st.to })
      render()
    } catch (e) {
      el.innerHTML = `<section class="reports-page">${hero()}<div class="rp-card"><p class="rp-empty">${esc(errText(e))}</p><div class="rp-actions"><button type="button" data-act="retry">تلاش دوباره</button></div></div></section>`
    }
  }

  function formNumber(id) { return num(el.querySelector(id)?.value) }
  function formText(id) { return (el.querySelector(id)?.value || '').trim() }

  async function saveReport(submit) {
    const msg = el.querySelector('#rpFormMsg')
    if (msg) msg.textContent = ''
    const payload = {
      report_date: today,
      calls_made: formNumber('#rpCalls'),
      calls_answered: formNumber('#rpAnswered'),
      leads_touched: formNumber('#rpLeads'),
      orders_touched: formNumber('#rpOrders'),
      rfqs_handled: formNumber('#rpRfqs'),
      summary: formText('#rpSummary'),
      issues: formText('#rpIssues'),
      plan_next: formText('#rpPlan'),
      submit: !!submit
    }
    try {
      await rpc(db, 'ls_daily_report_save_062', { p_payload: payload })
      say(toast, submit ? 'گزارش روزانه ارسال شد.' : 'پیش‌نویس گزارش ذخیره شد.')
      st.data = await rpc(db, 'ls_reports_overview_062', { p_from: st.from, p_to: st.to })
      render()
    } catch (e) {
      if (msg) msg.textContent = errText(e)
    }
  }

  async function addCall() {
    const msg = el.querySelector('#rpCallMsg')
    if (msg) msg.textContent = ''
    const payload = {
      phone: formText('#rpPhone'),
      direction: formText('#rpDirection') || 'out',
      contact_name: formText('#rpContact'),
      subject: formText('#rpSubject'),
      outcome: formText('#rpOutcome') || 'answered',
      duration_seconds: formText('#rpDuration') ? num(formText('#rpDuration')) : null,
      follow_up_at: el.querySelector('#rpFollow')?.value ? toISO(el.querySelector('#rpFollow').value) : null,
      notes: formText('#rpNotes')
    }
    const lead = team ? formText('#rpLead') : ''
    if (lead) payload.lead_id = lead
    try {
      await rpc(db, 'ls_phone_report_add_062', { p_payload: payload })
      say(toast, 'گزارش تماس ثبت شد.')
      if (lead) say(toast, 'تماس در خط زمانی سرنخ CRM هم ثبت شد.')
      st.data = await rpc(db, 'ls_reports_overview_062', { p_from: st.from, p_to: st.to })
      render()
    } catch (e) {
      if (msg) msg.textContent = errText(e)
    }
  }

  el.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-act]')
    if (!btn) return
    const act = btn.dataset.act
    if (act === 'retry') return load()
    if (act === 'apply-range') {
      const from = el.querySelector('#rpFrom')?.value, to = el.querySelector('#rpTo')?.value
      if (!from || !to) return say(toast, 'هر دو تاریخ بازه را انتخاب کنید.', 'warning')
      if (to < from) return say(toast, 'تاریخ پایان نباید قبل از شروع باشد.', 'warning')
      st.from = from
      st.to = to
      return load()
    }
    if (act === 'save-report') return saveReport(btn.dataset.submit === '1')
    if (act === 'add-call') return addCall()
    if (act === 'followup-done') {
      try {
        await rpc(db, 'ls_phone_followup_done_062', { p_id: btn.dataset.id })
        say(toast, 'پیگیری بسته شد.')
        st.data = await rpc(db, 'ls_reports_overview_062', { p_from: st.from, p_to: st.to })
        render()
      } catch (e) { say(toast, errText(e), 'error') }
      return
    }
    if (act === 'review') {
      const ok = await confirmDialog('بازبینی گزارش', 'این گزارش تأیید و به‌عنوان بازبینی‌شده ثبت شود؟ بعد از بازبینی، نویسنده نمی‌تواند آن را ویرایش کند.', { confirmText: 'ثبت بازبینی' })
      if (!ok) return
      try {
        await rpc(db, 'ls_daily_report_review_062', { p_id: btn.dataset.id })
        say(toast, 'گزارش بازبینی شد.')
        st.data = await rpc(db, 'ls_reports_overview_062', { p_from: st.from, p_to: st.to })
        render()
      } catch (e) { say(toast, errText(e), 'error') }
    }
  })

  load()
  return () => {}
}
