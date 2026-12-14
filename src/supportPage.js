import { esc, faNumber, faDate, loading, emptyState, errorText, toast as kitToast } from './uiKit.js'

const STATUS = { open: 'باز', in_progress: 'در حال بررسی', waiting_customer: 'در انتظار مشتری', resolved: 'حل‌شده', closed: 'بسته' }
const CATEGORY = { general: 'عمومی', order: 'سفارش', shipping: 'ارسال', payment: 'پرداخت', quality: 'کیفیت', account: 'حساب کاربری' }
const PRIORITY = { 1: 'فوری', 2: 'معمولی', 3: 'کم‌اهمیت' }
const SLA_STATE = { pending: 'در مهلت', due_soon: 'نزدیک مهلت', overdue: 'گذشته از مهلت', done: 'حل به‌موقع', done_late: 'حل با تأخیر' }
const ROLE_FA = { support: 'پشتیبانی', operations: 'عملیات', admin: 'مدیر', super_admin: 'مدیر ارشد', customer: 'مشتری', vendor_owner: 'فروشنده', vendor_staff: 'فروشنده', qc: 'کیفیت', system: 'سیستم', marketer: 'بازاریاب', sales_agent: 'کارشناس فروش', sales_manager: 'مدیر فروش', finance_agent: 'کارشناس مالی', warehouse_agent: 'انباردار', office_agent: 'کارمند اداری', tech_manager: 'مدیر فنی', tech_support: 'پشتیبان فنی' }
const STAFF_ROLES = ['support', 'operations', 'admin', 'super_admin']
const OPEN_STATUSES = ['open', 'in_progress', 'waiting_customer']

const CSS = `
.sup-page{display:grid;gap:1.2rem;direction:rtl;text-align:right;color:rgb(var(--mt-fg))}
.sup-page *{box-sizing:border-box}
.sp-hero{display:flex;flex-wrap:wrap;gap:.9rem;align-items:flex-start;justify-content:space-between;margin:0}
.sp-kicker{margin:0 0 .3rem;color:rgb(var(--mt-primary));font-size:.68rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase}
.sp-hero h2{margin:0;font-size:clamp(1.45rem,2.6vw,2rem);font-weight:800;line-height:1.4;letter-spacing:-.01em}
.sp-badges{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center}
.sp-badge{display:inline-flex;align-items:center;padding:.4rem .9rem;border:1px solid rgb(var(--mt-primary) / .28);border-radius:999px;background:rgb(var(--mt-primary) / .1);color:rgb(var(--mt-primary));font-size:.7rem;font-weight:800;white-space:nowrap}
.sup-page .sp-badge--mute{border-color:rgb(var(--mt-line) / .9);background:rgb(var(--mt-fg) / .03);color:rgb(var(--mt-fg-2))}
.sup-page .sp-badge--warn{border-color:rgb(var(--mt-warn) / .3);background:rgb(var(--mt-warn-bg));color:rgb(var(--mt-warn))}
.sup-page .sp-badge--danger{border-color:rgb(var(--mt-bad) / .3);background:rgb(var(--mt-bad-bg));color:rgb(var(--mt-bad))}
.sup-page .sp-badge--ok{border-color:rgb(var(--mt-ok) / .3);background:rgb(var(--mt-ok-bg));color:rgb(var(--mt-ok))}
.sp-intro{margin:0;padding:.75rem 1rem;border:1px solid rgb(var(--mt-line) / .7);border-inline-start:4px solid rgb(var(--mt-primary));border-radius:1.1rem;background:rgb(var(--mt-primary) / .09);color:rgb(var(--mt-fg-2));font-size:.78rem;font-weight:600;line-height:1.95}
.sp-card{margin:0;padding:1.1rem 1.15rem;border:1px solid rgb(var(--mt-line) / .75);border-radius:1.25rem;background:rgb(var(--mt-surface));box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}
.sp-card h3,.sp-card h4{margin:0 0 .75rem;font-size:.92rem;font-weight:800;color:rgb(var(--mt-fg))}
.sp-card h4{font-size:.84rem}
.sp-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5rem,1fr));gap:.8rem;margin:0}
.sp-stat{padding:1rem 1.1rem;border:1px solid rgb(var(--mt-line) / .75);border-radius:1.25rem;background:linear-gradient(180deg,var(--mt-sheen),var(--mt-sheen-2)),rgb(var(--mt-surface));box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset)}
.sp-stat b{display:block;font-size:1.5rem;font-weight:800;letter-spacing:-.02em;color:rgb(var(--mt-fg))}
.sp-stat span{display:block;margin-top:.25rem;font-size:.7rem;font-weight:600;color:rgb(var(--mt-fg-2));line-height:1.7}
.sp-form{display:grid;gap:.65rem}
.sp-form label{margin:0;font-size:.72rem;font-weight:600;color:rgb(var(--mt-fg-2))}
.sp-form input,.sp-form select,.sp-form textarea{width:100%;min-height:2.6rem;margin-top:.3rem;padding:.55rem .9rem;border:1px solid rgb(var(--mt-line) / .9);border-radius:.9rem;background:rgb(var(--mt-surface) / .8);color:rgb(var(--mt-fg));font:inherit;font-size:.78rem;font-weight:500;outline:none}
.sp-form textarea{min-height:6rem;line-height:1.9;resize:vertical}
.sp-form input:focus,.sp-form select:focus,.sp-form textarea:focus{border-color:rgb(var(--mt-primary) / .45);box-shadow:0 0 0 3px rgb(var(--mt-primary) / .12)}
.sp-form input[type="checkbox"]{width:auto;min-height:auto;margin:0;padding:0}
.sp-form small{display:block;margin-top:.2rem;color:rgb(var(--mt-fg-2));font-size:.66rem;line-height:1.7}
.sp-filters{display:flex;flex-wrap:wrap;gap:.55rem;align-items:end;margin-bottom:.9rem}
.sp-filters label{flex:1 1 9rem;margin:0;font-size:.7rem;font-weight:600;color:rgb(var(--mt-fg-2))}
.sp-filters input,.sp-filters select{width:100%;min-height:2.6rem;margin-top:.3rem;padding:.45rem .8rem;border:1px solid rgb(var(--mt-line) / .9);border-radius:.9rem;background:rgb(var(--mt-surface) / .8);color:rgb(var(--mt-fg));font:inherit;font-size:.76rem;outline:none}
.sp-filters input:focus,.sp-filters select:focus{border-color:rgb(var(--mt-primary) / .45);box-shadow:0 0 0 3px rgb(var(--mt-primary) / .12)}
.sp-filters button{flex:0 0 auto;border-radius:999px}
.sp-actions{display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.75rem}
.sp-actions button{min-height:2.2rem;padding:.3rem .8rem;font-size:.7rem;border-radius:999px}
.sp-table{width:100%;border-collapse:collapse;font-size:.72rem}
.sp-table th,.sp-table td{padding:.55rem .45rem;border-bottom:1px solid rgb(var(--mt-line) / .7);text-align:right;vertical-align:top}
.sp-table th{color:rgb(var(--mt-fg-2));font-weight:700;font-size:.68rem;white-space:nowrap}
.sp-table td small{display:block;color:rgb(var(--mt-fg-2));font-size:.64rem;line-height:1.7}
.sp-table tbody tr:last-child td{border-bottom:0}
.sp-table tr.is-clickable{cursor:pointer}
.sp-table tr.is-clickable:hover{background:rgb(var(--mt-fg) / .03)}
.sp-table .secondary-button{border-radius:999px;white-space:nowrap}
.sp-list{display:grid;gap:.6rem;margin:0;padding:0;list-style:none}
.sp-list li{padding:.8rem .9rem;border:1px solid rgb(var(--mt-line) / .75);border-radius:1rem;background:rgb(var(--mt-fg) / .015);transition:border-color .18s ease,background .18s ease}
.sp-list li:hover{border-color:rgb(var(--mt-primary) / .28);background:rgb(var(--mt-fg) / .03)}
.sp-list li.is-active{border-color:rgb(var(--mt-primary) / .45);background:rgb(var(--mt-primary) / .05)}
.sp-item-head{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;justify-content:space-between}
.sp-item-head b{font-size:.8rem;font-weight:800;color:rgb(var(--mt-fg))}
.sp-item-head h3{margin:0}
.sp-meta{display:flex;flex-wrap:wrap;gap:.35rem .85rem;color:rgb(var(--mt-fg-2));font-size:.68rem;margin:.4rem 0 .3rem;line-height:1.7}
.sp-meta b{color:rgb(var(--mt-fg));font-weight:700}
.sp-thread{display:grid;gap:.55rem;margin:0;padding:0;list-style:none}
.sp-thread li{padding:.7rem .85rem;border:1px solid rgb(var(--mt-line) / .75);border-radius:.9rem;font-size:.74rem;line-height:1.9;background:rgb(var(--mt-surface))}
.sup-page .sp-thread li.is-staff{background:rgb(var(--mt-primary) / .045);border-color:rgb(var(--mt-primary) / .2)}
.sup-page .sp-thread li.is-internal{border-style:dashed;background:rgb(var(--mt-warn-bg));border-color:rgb(var(--mt-warn) / .3)}
.sp-thread b{color:rgb(var(--mt-fg));font-weight:800}
.sp-thread small{display:block;margin-top:.3rem;color:rgb(var(--mt-fg-2));font-size:.64rem}
.sp-empty{padding:1.6rem .8rem;text-align:center;color:rgb(var(--mt-fg-2));font-size:.76rem;line-height:2;border:1px dashed rgb(var(--mt-line) / .9);border-radius:1rem;background:rgb(var(--mt-fg) / .015)}
.sp-hint{margin:0;padding:.65rem .85rem;border:1px solid rgb(var(--mt-bad) / .25);border-radius:.9rem;background:rgb(var(--mt-bad-bg));color:rgb(var(--mt-bad));font-size:.74rem;font-weight:600;line-height:1.9}
.sp-note{margin:0;padding:.6rem .8rem;border:1px solid rgb(var(--mt-line) / .7);border-radius:.9rem;background:rgb(var(--mt-fg) / .03);color:rgb(var(--mt-fg-2));font-size:.68rem;line-height:1.85}
.sp-flag{display:inline-flex;align-items:center;padding:.3rem .65rem;border-radius:999px;font-size:.66rem;font-weight:800;white-space:nowrap}
@media(min-width:760px){.sup-page .sp-split{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:1rem;align-items:start}.sup-page .sp-form{grid-template-columns:repeat(2,minmax(0,1fr))}.sup-page .sp-form .sp-wide{grid-column:1/-1}}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('support-styles')) return
  const style = document.createElement('style')
  style.id = 'support-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const say = (toast, message, tone = 'success') => { try { (toast || kitToast)(message, tone) } catch { kitToast(message, tone) } }
const rpc = async (db, fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message || 'خطا در ارتباط با سرور'); return data }
const errText = e => /دسترسی|ورود|متعلق|نامعتبر|بسته|مدیر|کارشناس|موضوع|متن|دسته|اولویت|پیدا نشد|۸۰/.test(String(e?.message || '')) ? String(e.message) : errorText(e)
const statusFa = s => STATUS[s] || 'نامشخص'
const categoryFa = c => CATEGORY[c] || 'نامشخص'
const priorityFa = p => PRIORITY[Number(p)] || 'معمولی'
const roleFa = r => ROLE_FA[r] || 'کاربر'
const stateFa = s => SLA_STATE[s] || 'در مهلت'
const stateClass = s => s === 'overdue' ? 'sp-badge--danger' : s === 'due_soon' ? 'sp-badge--warn' : s === 'done' ? 'sp-badge--ok' : s === 'done_late' ? 'sp-badge--warn' : 'sp-badge--mute'
const isStaffRole = role => STAFF_ROLES.includes(role)
const openTicket = t => OPEN_STATUSES.includes(t?.status)
const optionList = (map, current) => Object.entries(map).map(([value, label]) => `<option value="${esc(value)}" ${String(current) === String(value) ? 'selected' : ''}>${esc(label)}</option>`).join('')
const minutesFa = m => { const n = Number(m || 0); if (!n) return '—'; if (n < 60) return `${faNumber(Math.round(n))} دقیقه`; const h = n / 60; if (h < 24) return `${faNumber(Math.round(h * 10) / 10)} ساعت`; return `${faNumber(Math.round(h / 24 * 10) / 10)} روز` }

function slaFlags(sla) {
  if (!sla) return ''
  const state = sla.state || 'pending'
  return `<span class="sp-flag ${stateClass(state)}">${esc(stateFa(state))}</span>`
}

export function mountSupport(db, user, el, role, { toast } = {}) {
  ensureStyles()
  const staff = isStaffRole(role)
  const st = {
    mode: staff ? 'queue' : 'mine',
    filters: { status: '', category: '', priority: '', scope: 'all', search: '' },
    overview: null,
    mine: null,
    detail: null,
    detailMode: staff ? 'staff' : 'mine',
    orders: [],
    busy: false,
    error: ''
  }

  function shell(inner) {
    return `<div class="sup-page">
      <header class="sp-hero"><div><p class="sp-kicker">متالینو · پشتیبانی و پیگیری</p><h2>تیکت پشتیبانی</h2></div><div class="sp-badges">
        <span class="sp-badge">${esc(roleFa(role))}</span>
        <span class="sp-badge sp-badge--mute">SLA پاسخ اولیه و حل</span>
      </div></header>
      <p class="sp-intro">${staff
        ? 'صف تیکت‌ها با مهلت پاسخ اولیه و حل بر اساس اولویت نمایش داده می‌شود. تخصیص کارشناس، تغییر وضعیت، اولویت‌گذاری و پاسخ عمومی یا یادداشت داخلی فقط برای نقش‌های مجاز فعال است و هر اقدام در سابقهٔ سازمانی ثبت می‌شود.'
        : 'تیکت خود را با دسته و سفارش مرتبط ثبت کنید و پاسخ‌های پشتیبانی را همین‌جا ببینید. یادداشت‌های داخلی کارشناسان برای شما نمایش داده نمی‌شود.'}</p>
      ${st.error ? `<div class="sp-hint" role="alert">${esc(st.error)}</div>` : ''}
      ${inner}
    </div>`
  }

  function slaTable(policy) {
    if (!policy) return ''
    return `<div class="sp-note">مهلت پاسخ اولیه / حل: ${policy.map(p => `${esc(priorityFa(p.priority))} ${faNumber(p.first_hours)}/${faNumber(p.resolution_hours)} ساعت`).join(' • ')}</div>`
  }

  function staffStats(o) {
    const s = o.stats || {}
    return `<div class="sp-stats">
      <div class="sp-stat"><b>${faNumber(s.total || 0)}</b><span>کل تیکت‌ها</span></div>
      <div class="sp-stat"><b>${faNumber(s.open || 0)}</b><span>باز</span></div>
      <div class="sp-stat"><b>${faNumber(s.in_progress || 0)}</b><span>در حال بررسی</span></div>
      <div class="sp-stat"><b>${faNumber(s.waiting_customer || 0)}</b><span>در انتظار مشتری</span></div>
      <div class="sp-stat"><b>${faNumber(s.unassigned || 0)}</b><span>بدون کارشناس</span></div>
      <div class="sp-stat"><b>${faNumber(s.overdue || 0)}</b><span>گذشته از مهلت</span></div>
      <div class="sp-stat"><b>${faNumber(s.due_soon || 0)}</b><span>نزدیک مهلت</span></div>
      <div class="sp-stat"><b>${minutesFa(s.avg_first_response_minutes)}</b><span>میانگین پاسخ اولیه</span></div>
      <div class="sp-stat"><b>${minutesFa(s.avg_resolution_minutes)}</b><span>میانگین حل</span></div>
    </div>`
  }

  function staffFilters() {
    const f = st.filters
    return `<form class="sp-filters" data-form="filters">
      <label>وضعیت<select name="status">${optionList({ '': 'همه', ...STATUS }, f.status)}</select></label>
      <label>دسته<select name="category">${optionList({ '': 'همه', ...CATEGORY }, f.category)}</select></label>
      <label>اولویت<select name="priority">${optionList({ '': 'همه', '1': 'فوری', '2': 'معمولی', '3': 'کم‌اهمیت' }, f.priority)}</select></label>
      <label>دامنه<select name="scope">${optionList({ all: 'همه', unassigned: 'بدون کارشناس', mine: 'تیکت‌های من' }, f.scope)}</select></label>
      <label>جست‌وجو<input name="search" value="${esc(f.search)}" maxlength="80" placeholder="شماره، موضوع یا نام مشتری"></label>
      <button class="primary-button" type="submit">اعمال</button>
      <button class="secondary-button" type="button" data-act="reset-filters">پاک کردن</button>
    </form>`
  }

  function staffRows(o) {
    const rows = o.rows || []
    if (!rows.length) return `<p class="sp-empty">تیکتی با این فیلترها پیدا نشد.</p>`
    return `<div style="overflow-x:auto"><table class="sp-table"><thead><tr>
      <th>شماره</th><th>موضوع</th><th>مشتری</th><th>وضعیت</th><th>اولویت</th><th>SLA</th><th>کارشناس</th><th>پیام</th><th>ثبت</th><th></th>
    </tr></thead><tbody>${rows.map(r => `<tr class="is-clickable" data-act="open" data-id="${esc(r.id)}" data-mode="staff">
      <td>${esc(r.ticket_number)}</td>
      <td>${esc(r.subject)}<small>${esc(categoryFa(r.category))}</small></td>
      <td>${esc(r.customer_name)}<small>${esc(r.customer_phone || 'شماره ثبت نشده')}</small></td>
      <td>${esc(statusFa(r.status))}</td>
      <td>${esc(priorityFa(r.priority))}</td>
      <td>${slaFlags(r.sla)}</td>
      <td>${esc(r.assigned_name || 'بدون تخصیص')}</td>
      <td>${faNumber(r.message_count || 0)}</td>
      <td>${esc(faDate(r.created_at))}</td>
      <td><button class="secondary-button" type="button" data-act="open" data-id="${esc(r.id)}" data-mode="staff">باز کردن</button></td>
    </tr>`).join('')}</tbody></table></div>`
  }

  function staffDetail(d) {
    const t = d.ticket || {}
    const staffList = st.overview?.staff || []
    const canReopen = ['admin', 'super_admin'].includes(role)
    return `<section class="sp-card" id="spDetail">
      <div class="sp-item-head"><h3>${esc(t.ticket_number)} — ${esc(t.subject)}</h3><div class="sp-badges">
        <span class="sp-badge">${esc(statusFa(t.status))}</span>
        <span class="sp-badge sp-badge--mute">${esc(priorityFa(t.priority))}</span>
        ${slaFlags(d.sla)}
      </div></div>
      <div class="sp-meta">
        <span>مشتری: <b>${esc(d.customer?.name || 'مشتری')}</b>${d.customer?.phone ? ` — ${esc(d.customer.phone)}` : ''}</span>
        <span>دسته: ${esc(categoryFa(t.category))}</span>
        <span>ثبت: ${esc(faDate(t.created_at))}</span>
        <span>پاسخ اولیه: ${t.first_response_at ? esc(faDate(t.first_response_at)) : 'ثبت نشده'}</span>
        <span>حل: ${t.resolved_at ? esc(faDate(t.resolved_at)) : 'ثبت نشده'}</span>
        ${t.order_id ? `<span>سفارش مرتبط: ${esc(String(t.order_id).slice(0, 8))}</span>` : ''}
      </div>
      ${d.sla ? `<div class="sp-note">مهلت پاسخ اولیه: ${esc(faDate(d.sla.first_due_at))} • مهلت حل: ${esc(faDate(d.sla.resolution_due_at))}</div>` : ''}
      ${st.overview ? slaTable(st.overview.sla_policy) : ''}
      <div class="sp-split" style="margin-top:.8rem">
        <div>
          <h4>گفتگو</h4>
          ${messagesHtml(d.messages || [], true)}
          <form class="sp-form" data-form="staff-reply" data-id="${esc(t.id)}" style="margin-top:.7rem">
            <label class="sp-wide">پاسخ کارشناس<textarea name="body" required maxlength="8000" rows="4" placeholder="پاسخ عمومی برای مشتری یا یادداشت داخلی…"></textarea></label>
            <label class="sp-wide" style="display:flex;align-items:center;gap:.45rem;font-weight:700"><input type="checkbox" name="internal" style="width:auto"> یادداشت داخلی (برای مشتری نمایش داده نمی‌شود و پاسخ اولیه ثبت نمی‌کند)</label>
            <button class="primary-button" type="submit">ثبت پاسخ</button>
          </form>
        </div>
        <div>
          <h4>اقدامات</h4>
          <form class="sp-form" data-form="assign" data-id="${esc(t.id)}">
            <label>کارشناس مسئول<select name="assignee"><option value="">بدون تخصیص</option>${staffList.map(s => `<option value="${esc(s.id)}" ${t.assigned_to === s.id ? 'selected' : ''}>${esc(s.name)} — ${esc(roleFa(s.role))}</option>`).join('')}</select></label>
            <button class="secondary-button" type="submit">ثبت تخصیص</button>
          </form>
          <form class="sp-form" data-form="triage" data-id="${esc(t.id)}" style="margin-top:.7rem">
            <label>اولویت<select name="priority">${optionList(PRIORITY, t.priority)}</select></label>
            <label>دسته<select name="category">${optionList(CATEGORY, t.category)}</select></label>
            <button class="secondary-button" type="submit">ثبت اولویت و دسته</button>
          </form>
          <form class="sp-form" data-form="status" data-id="${esc(t.id)}" style="margin-top:.7rem">
            <label>وضعیت<select name="status">${optionList(STATUS, t.status)}</select></label>
            <button class="secondary-button" type="submit">تغییر وضعیت</button>
          </form>
          ${!canReopen && ['resolved', 'closed'].includes(t.status) ? '<p class="sp-note">بازگشایی تیکت حل‌شده یا بسته فقط برای مدیر مجاز است.</p>' : ''}
        </div>
      </div>
    </section>`
  }

  function messagesHtml(messages, staffView) {
    if (!messages.length) return `<p class="sp-empty">هنوز پیامی ثبت نشده است.</p>`
    return `<ul class="sp-thread">${messages.map(m => `<li class="${m.is_staff ? 'is-staff' : ''} ${m.is_internal ? 'is-internal' : ''}">
      <b>${esc(m.author_name || roleFa(m.author_role) || 'کاربر')}</b>${m.is_internal ? ' <span class="sp-badge sp-badge--warn">یادداشت داخلی</span>' : ''}
      <div>${esc(m.body).replace(/\n/g, '<br>')}</div>
      <small>${esc(faDate(m.created_at))}${staffView && m.author_role ? ` — ${esc(roleFa(m.author_role))}` : ''}</small>
    </li>`).join('')}</ul>`
  }

  function mineStats(m) {
    const tickets = m.tickets || []
    const open = tickets.filter(openTicket).length
    return `<div class="sp-stats">
      <div class="sp-stat"><b>${faNumber(tickets.length)}</b><span>تیکت‌های من</span></div>
      <div class="sp-stat"><b>${faNumber(open)}</b><span>در جریان</span></div>
      <div class="sp-stat"><b>${faNumber(tickets.length - open)}</b><span>حل‌شده یا بسته</span></div>
    </div>`
  }

  function mineList(m) {
    const tickets = m.tickets || []
    if (!tickets.length) return `<p class="sp-empty">هنوز تیکتی ثبت نکرده‌اید. از فرم بالا اولین تیکت را بسازید.</p>`
    return `<ul class="sp-list">${tickets.map(t => `<li class="${st.detail?.ticket?.id === t.id ? 'is-active' : ''}">
      <div class="sp-item-head"><b>${esc(t.subject)}</b><div class="sp-badges">
        <span class="sp-badge">${esc(statusFa(t.status))}</span>
        ${slaFlags(t.sla)}
      </div></div>
      <div class="sp-meta">
        <span>${esc(t.ticket_number)}</span><span>${esc(categoryFa(t.category))}</span>
        <span>${faNumber(t.message_count || 0)} پیام</span>
        <span>آخرین پیام: ${t.last_message_at ? esc(faDate(t.last_message_at)) : '—'}</span>
      </div>
      ${t.last_body ? `<div class="sp-note">${esc(t.last_body)}</div>` : ''}
      <div class="sp-actions"><button class="secondary-button" type="button" data-act="open" data-id="${esc(t.id)}" data-mode="mine">مشاهدهٔ گفتگو</button></div>
    </li>`).join('')}</ul>`
  }

  function mineDetail(d) {
    const t = d.ticket || {}
    const closed = t.status === 'closed'
    return `<section class="sp-card">
      <div class="sp-item-head"><h3>${esc(t.ticket_number)} — ${esc(t.subject)}</h3><div class="sp-badges">
        <span class="sp-badge">${esc(statusFa(t.status))}</span>
        ${slaFlags(d.sla)}
      </div></div>
      <div class="sp-meta">
        <span>دسته: ${esc(categoryFa(t.category))}</span>
        <span>ثبت: ${esc(faDate(t.created_at))}</span>
        <span>پاسخ پشتیبانی: ${t.first_response_at ? esc(faDate(t.first_response_at)) : 'در انتظار پاسخ'}</span>
      </div>
      ${messagesHtml(d.messages || [], false)}
      ${closed
        ? '<p class="sp-note">این تیکت بسته شده است. برای پیگیری موضوع جدید، تیکت تازه ثبت کنید.</p>'
        : `<form class="sp-form" data-form="my-reply" data-id="${esc(t.id)}" style="margin-top:.7rem">
            <label class="sp-wide">پاسخ شما<textarea name="body" required maxlength="8000" rows="4" placeholder="پاسخ یا توضیح تکمیلی…"></textarea></label>
            <button class="primary-button" type="submit">ارسال پاسخ</button>
          </form>`}
    </section>`
  }

  function mineForm() {
    const opts = st.orders.map(o => `<option value="${esc(o.id)}">${esc(o.order_number || String(o.id).slice(0, 8))} — ${esc(statusLabel(o.status))}</option>`).join('')
    return `<section class="sp-card"><h3>ثبت تیکت جدید</h3>
      <form class="sp-form" data-form="create">
        <label>موضوع<input name="subject" required minlength="3" maxlength="200" placeholder="مثلاً تأخیر در ارسال سفارش"></label>
        <label>دسته<select name="category">${optionList(CATEGORY, 'general')}</select></label>
        <label class="sp-wide">سفارش مرتبط (اختیاری)<select name="order"><option value="">بدون سفارش</option>${opts}</select></label>
        <label class="sp-wide">توضیحات<textarea name="body" required maxlength="8000" rows="4" placeholder="جزئیات درخواست خود را بنویسید…"></textarea></label>
        <button class="primary-button" type="submit">ثبت تیکت</button>
      </form>
      ${!st.orders.length ? '<p class="sp-note">سفارشی برای پیوند پیدا نشد؛ می‌توانید بدون سفارش تیکت ثبت کنید.</p>' : ''}
    </section>`
  }

  function statusLabel(s) {
    return ({ draft: 'پیش‌نویس', submitted: 'ثبت‌شده', priced: 'قیمت‌گذاری‌شده', accepted: 'پذیرفته‌شده', expired: 'منقضی‌شده', rejected: 'ردشده', pending: 'در انتظار تأیید', active: 'فعال', approved: 'تأییدشده', paused: 'متوقف', completed: 'تکمیل‌شده', confirmed: 'تأییدشده', quality_check: 'کنترل کیفی', loading: 'در حال بارگیری', shipped: 'ارسال‌شده', delivered: 'تحویل‌شده', cancelled: 'لغوشده' })[s] || 'وضعیت نامشخص'
  }

  function staffBody() {
    if (!st.overview) return loading('در حال دریافت صف تیکت‌ها…')
    const o = st.overview
    return `${staffStats(o)}${slaTable(o.sla_policy)}
      <section class="sp-card"><h3>صف تیکت‌ها <span class="sp-badge sp-badge--mute">${faNumber(o.total || 0)} نتیجه</span></h3>
        ${staffFilters()}${staffRows(o)}
      </section>
      ${st.detail && st.detailMode === 'staff' ? staffDetail(st.detail) : ''}`
  }

  function mineBody() {
    if (!st.mine) return loading('در حال دریافت تیکت‌های شما…')
    return `${mineStats(st.mine)}${mineForm()}
      <section class="sp-card"><h3>تیکت‌های من</h3>${mineList(st.mine)}</section>
      ${st.detail && st.detailMode === 'mine' ? mineDetail(st.detail) : ''}`
  }

  function render() {
    el.innerHTML = shell(staff ? staffBody() : mineBody())
  }

  async function loadOverview() {
    const f = st.filters
    st.overview = await rpc(db, 'ls_tickets_overview_064', {
      p_status: f.status || null,
      p_category: f.category || null,
      p_priority: f.priority ? Number(f.priority) : null,
      p_scope: f.scope || 'all',
      p_search: f.search || null,
      p_limit: 50
    })
    if (st.detailMode === 'staff' && st.detail?.ticket?.id) {
      try { st.detail = await rpc(db, 'ls_tickets_detail_064', { p_ticket: st.detail.ticket.id }) } catch { st.detail = null }
    }
  }

  async function loadMine() {
    st.mine = await rpc(db, 'ls_my_tickets_064')
    if (st.detailMode === 'mine' && st.detail?.ticket?.id) {
      try { st.detail = await rpc(db, 'ls_my_ticket_detail_064', { p_ticket: st.detail.ticket.id }) } catch { st.detail = null }
    }
  }

  async function loadOrders() {
    if (staff) return
    try {
      const { data } = await db.from('ls_orders').select('id,order_number,status,created_at').eq('customer_id', user.id).order('created_at', { ascending: false }).limit(30)
      st.orders = Array.isArray(data) ? data : []
    } catch { st.orders = [] }
  }

  async function refresh() {
    st.busy = true
    st.error = ''
    try {
      if (staff) await loadOverview()
      else { await Promise.all([loadMine(), loadOrders()]) }
    } catch (e) {
      st.error = errText(e)
    } finally {
      st.busy = false
      render()
    }
  }

  async function openTicketDetail(id) {
    try {
      st.detail = staff ? await rpc(db, 'ls_tickets_detail_064', { p_ticket: id }) : await rpc(db, 'ls_my_ticket_detail_064', { p_ticket: id })
      st.detailMode = staff ? 'staff' : 'mine'
      render()
      el.querySelector('#spDetail')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    } catch (e) { say(toast, errText(e), 'error') }
  }

  el.addEventListener('submit', async event => {
    const form = event.target.closest('form[data-form]')
    if (!form) return
    event.preventDefault()
    if (st.busy) return
    st.busy = true
    const data = Object.fromEntries(new FormData(form))
    const id = form.dataset.id
    try {
      if (form.dataset.form === 'filters') {
        st.filters = { status: data.status || '', category: data.category || '', priority: data.priority || '', scope: data.scope || 'all', search: String(data.search || '').trim() }
        await loadOverview()
        render()
      } else if (form.dataset.form === 'create') {
        const created = await rpc(db, 'ls_ticket_create_064', {
          p_subject: String(data.subject || '').trim(),
          p_body: String(data.body || '').trim(),
          p_category: data.category || 'general',
          p_order: data.order || null
        })
        say(toast, `تیکت ${created?.ticket_number || ''} ثبت شد.`)
        st.detail = null
        await Promise.all([loadMine(), loadOrders()])
        render()
      } else if (form.dataset.form === 'staff-reply') {
        await rpc(db, 'ls_tickets_reply_064', { p_ticket: id, p_body: String(data.body || '').trim(), p_internal: Boolean(data.internal) })
        say(toast, data.internal ? 'یادداشت داخلی ثبت شد.' : 'پاسخ برای مشتری ثبت شد.')
        await loadOverview()
        st.detail = await rpc(db, 'ls_tickets_detail_064', { p_ticket: id })
        render()
      } else if (form.dataset.form === 'my-reply') {
        await rpc(db, 'ls_my_ticket_reply_064', { p_ticket: id, p_body: String(data.body || '').trim() })
        say(toast, 'پاسخ شما ثبت شد.')
        await Promise.all([loadMine(), loadOrders()])
        st.detail = await rpc(db, 'ls_my_ticket_detail_064', { p_ticket: id })
        render()
      } else if (form.dataset.form === 'assign') {
        await rpc(db, 'ls_tickets_assign_064', { p_ticket: id, p_assignee: data.assignee || null })
        say(toast, 'تخصیص تیکت ثبت شد.')
        await loadOverview()
        st.detail = await rpc(db, 'ls_tickets_detail_064', { p_ticket: id })
        render()
      } else if (form.dataset.form === 'triage') {
        await rpc(db, 'ls_tickets_triage_064', { p_ticket: id, p_priority: Number(data.priority), p_category: data.category || null })
        say(toast, 'اولویت و دسته ثبت شد.')
        await loadOverview()
        st.detail = await rpc(db, 'ls_tickets_detail_064', { p_ticket: id })
        render()
      } else if (form.dataset.form === 'status') {
        await rpc(db, 'ls_tickets_status_064', { p_ticket: id, p_status: data.status })
        say(toast, 'وضعیت تیکت تغییر کرد.')
        await loadOverview()
        st.detail = await rpc(db, 'ls_tickets_detail_064', { p_ticket: id })
        render()
      }
    } catch (e) {
      say(toast, errText(e), 'error')
    } finally {
      st.busy = false
    }
  })

  el.addEventListener('click', async event => {
    const trigger = event.target.closest('[data-act]')
    if (!trigger) return
    const act = trigger.dataset.act
    if (act === 'reset-filters') {
      st.filters = { status: '', category: '', priority: '', scope: 'all', search: '' }
      await refresh()
    } else if (act === 'open') {
      event.preventDefault()
      await openTicketDetail(trigger.dataset.id)
    }
  })

  render()
  refresh()
}
