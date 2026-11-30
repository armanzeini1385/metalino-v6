import { esc, faNumber, faDate, loading, emptyState, errorText } from './uiKit.js'
import { jpDate } from './jalali.js'

const STAGES = {
  new: 'جدید', contacted: 'تماس گرفته‌شده', qualified: 'واجد شرایط', proposal: 'پیشنهاد',
  negotiation: 'مذاکره', won: 'برنده', lost: 'از‌دست‌رفته', archived: 'بایگانی'
}
const CURRENCIES = { USD: 'دلار آمریکا', EUR: 'یورو', AED: 'درهم امارات', GBP: 'پوند', CNY: 'یوان', TRY: 'لیر', IRR: 'ریال ایران', 'نامشخص': 'نامشخص' }

const CSS = `
.intl-page{direction:rtl;text-align:right}
.intl-page .ip-intro{margin:0 0 1rem;color:var(--color-mute);font-size:.8rem;line-height:2}
.intl-page .ip-hero{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;justify-content:space-between;margin-bottom:.9rem}
.intl-page .ip-hero h2{margin:0;font-size:1.05rem;color:var(--color-forest-950)}
.intl-page .ip-badges{display:flex;flex-wrap:wrap;gap:.4rem}
.intl-page .ip-badge{display:inline-flex;align-items:center;padding:.2rem .6rem;border-radius:999px;background:var(--color-forest-100);color:var(--color-forest-800);font-size:.66rem;font-weight:900}
.intl-page .ip-badge--mute{background:var(--color-paper-2);color:var(--color-mute)}
.intl-page .ip-card{padding:1rem;border:1px solid var(--color-line);border-radius:1rem;background:var(--t-surface);margin-bottom:.9rem}
.intl-page .ip-card h3{margin:0 0 .7rem;font-size:.86rem;font-weight:900;color:var(--color-forest-950)}
.intl-page .ip-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5rem,1fr));gap:.6rem;margin-bottom:.9rem}
.intl-page .ip-stat{padding:.75rem .8rem;border:1px solid var(--color-line);border-radius:.9rem;background:var(--t-surface)}
.intl-page .ip-stat b{display:block;font-size:1.1rem;color:var(--color-forest-900)}
.intl-page .ip-stat span{font-size:.68rem;color:var(--color-mute)}
.intl-page .ip-range{display:flex;flex-wrap:wrap;gap:.5rem;align-items:end;margin-bottom:.9rem}
.intl-page .ip-range label{margin:0;font-size:.7rem;font-weight:700;color:var(--color-ink-2)}
.intl-page .ip-range input{margin-top:.25rem}
.intl-page .ip-table{width:100%;border-collapse:collapse;font-size:.7rem}
.intl-page .ip-table th,.intl-page .ip-table td{padding:.45rem .4rem;border-bottom:1px solid var(--color-line);text-align:right;vertical-align:top}
.intl-page .ip-table th{color:var(--color-mute);font-weight:800;white-space:nowrap}
.intl-page .ip-table td small{display:block;color:var(--color-mute);font-size:.63rem;line-height:1.7}
.intl-page .ip-bar{height:.42rem;border-radius:999px;background:var(--color-paper-2);overflow:hidden;min-width:3rem}
.intl-page .ip-bar i{display:block;height:100%;border-radius:999px;background:var(--color-forest-600, #3f7a5c)}
.intl-page .ip-split{display:grid;gap:.9rem}
.intl-page .ip-trend{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:.35rem;align-items:end;min-height:9rem}
.intl-page .ip-trend .ip-col{display:flex;flex-direction:column;gap:.2rem;align-items:center;font-size:.6rem;color:var(--color-mute)}
.intl-page .ip-trend .ip-bars{display:flex;gap:.15rem;align-items:end;height:6.5rem}
.intl-page .ip-trend .ip-bars i{display:block;width:.55rem;border-radius:.2rem .2rem 0 0;background:var(--color-forest-600, #3f7a5c);min-height:.15rem}
.intl-page .ip-trend .ip-bars i.ip-dom{background:var(--color-paper-3, #d8d2c4)}
.intl-page .ip-trend .ip-bars i.ip-ord{background:#b9782e}
.intl-page .ip-legend{display:flex;flex-wrap:wrap;gap:.9rem;margin-top:.6rem;font-size:.66rem;color:var(--color-mute)}
.intl-page .ip-legend span::before{content:'';display:inline-block;width:.55rem;height:.55rem;border-radius:.15rem;margin-inline-end:.3rem;background:var(--color-forest-600, #3f7a5c)}
.intl-page .ip-legend .ip-dom::before{background:var(--color-paper-3, #d8d2c4)}
.intl-page .ip-legend .ip-ord::before{background:#b9782e}
.intl-page .ip-empty{padding:1.1rem .7rem;text-align:center;color:var(--color-mute);font-size:.75rem;line-height:2}
.intl-page .ip-hint{margin:0 0 .9rem;padding:.55rem .75rem;border-radius:.7rem;background:var(--color-paper-2);color:var(--color-ink-2);font-size:.7rem;line-height:1.9}
@media(min-width:860px){.intl-page .ip-split{grid-template-columns:repeat(2,minmax(0,1fr))}}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('intl-styles')) return
  const style = document.createElement('style')
  style.id = 'intl-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const rpc = async (db, fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message || 'خطا در ارتباط با سرور'); return data }
const errText = e => /دسترسی|ورود|نامعتبر|جلوتر|بازه|داشبورد|سرور/.test(String(e?.message || '')) ? String(e.message) : errorText(e)
const isoDay = d => { const x = d ? new Date(d) : new Date(); if (Number.isNaN(x.getTime())) return ''; return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoDay(d) }
const stageFa = s => STAGES[s] || s || '—'
const currencyFa = c => CURRENCIES[c] || c || 'نامشخص'
const monthFa = m => { const d = new Date(`${m}-01T12:00:00`); return Number.isNaN(d.getTime()) ? m : new Intl.DateTimeFormat('fa-IR', { year: '2-digit', month: 'short' }).format(d) }
const share = (part, total) => total ? Math.round((Number(part) / Number(total)) * 100) : 0

export function mountIntl(db, el, role) {
  ensureStyles()
  const today = isoDay()
  const st = { from: addDays(today, -89), to: today, data: null }

  function hero() {
    return `<div class="ip-hero"><h2>داشبورد بین‌المللی</h2><div class="ip-badges">
      <span class="ip-badge">${esc(role === 'super_admin' ? 'مدیر ارشد' : role === 'admin' ? 'مدیر' : 'عملیات')}</span>
      <span class="ip-badge ip-badge--mute">دادهٔ واقعی CRM، سفارش و پیشنهاد</span>
    </div></div>
    <p class="ip-intro">سرنخ‌ها بر پایهٔ کشور و سفارش‌ها و پیشنهادها بر پایهٔ ارز گزارش می‌شوند. ارزها جداگانه نمایش داده می‌شوند و تبدیل ارز یا دادهٔ ساختگی در این داشبورد وجود ندارد.</p>`
  }

  function statsHtml(d) {
    const l = d.leads || {}, o = d.orders || {}
    return `<div class="ip-stats">
      <div class="ip-stat"><b>${faNumber(l.international || 0)}</b><span>سرنخ بین‌المللی</span></div>
      <div class="ip-stat"><b>${faNumber(share(l.international, l.total))}٪</b><span>سهم از کل سرنخ‌ها (${faNumber(l.total || 0)})</span></div>
      <div class="ip-stat"><b>${faNumber(l.countries || 0)}</b><span>کشور فعال</span></div>
      <div class="ip-stat"><b>${faNumber(l.open || 0)}</b><span>سرنخ باز</span></div>
      <div class="ip-stat"><b>${faNumber(l.won || 0)}</b><span>سرنخ برنده</span></div>
      <div class="ip-stat"><b>${faNumber(l.lost || 0)}</b><span>از‌دست‌رفته</span></div>
      <div class="ip-stat"><b>${faNumber(o.total || 0)}</b><span>سفارش در بازه</span></div>
      <div class="ip-stat"><b>${faNumber(o.currencies || 0)}</b><span>ارز سفارش</span></div>
    </div>`
  }

  function countryTable(d) {
    const rows = d.countries || []
    if (!rows.length) return `<div class="ip-card"><h3>کشورها</h3><p class="ip-empty">در این بازه سرنخی با کشور خارج از ایران ثبت نشده است.</p></div>`
    const max = Math.max(...rows.map(r => Number(r.leads) || 0), 1)
    return `<div class="ip-card"><h3>سرنخ‌ها بر پایهٔ کشور <span class="ip-badge ip-badge--mute">${faNumber(rows.length)}</span></h3>
      <div style="overflow-x:auto"><table class="ip-table"><thead><tr><th>کشور</th><th>سهم</th><th>سرنخ</th><th>باز</th><th>برنده</th><th>از‌دست‌رفته</th><th>میانگین امتیاز</th><th>بودجهٔ اعلامی سرنخ‌ها</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(r.country)}</td><td><div class="ip-bar"><i style="width:${Math.max(4, Math.round((Number(r.leads) / max) * 100))}%"></i></div></td><td>${faNumber(r.leads)}</td><td>${faNumber(r.open)}</td><td>${faNumber(r.won)}</td><td>${faNumber(r.lost)}</td><td>${faNumber(r.avg_score)}</td><td>${faNumber(r.budget)}<small>بدون ارز مشخص</small></td></tr>`).join('')}
      </tbody></table></div></div>`
  }

  function moneyTable(title, block, note) {
    const rows = block?.rows || []
    return `<div class="ip-card"><h3>${esc(title)}</h3>
      ${rows.length ? `<div style="overflow-x:auto"><table class="ip-table"><thead><tr><th>ارز</th><th>تعداد</th><th>جمع مبلغ</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(currencyFa(r.currency))}<small>${esc(r.currency)}</small></td><td>${faNumber(r.count)}</td><td>${faNumber(r.amount)}</td></tr>`).join('')}
      </tbody></table></div>` : `<p class="ip-empty">در این بازه رکوردی ثبت نشده است.</p>`}
      <p class="ip-hint" style="margin:.6rem 0 0">${esc(note)}</p></div>`
  }

  function trend(d) {
    const rows = d.trend || []
    if (!rows.length) return ''
    const max = Math.max(...rows.map(r => Math.max(Number(r.intl_leads) || 0, Number(r.domestic_leads) || 0, Number(r.orders) || 0)), 1)
    const h = v => `${Math.max(2, Math.round((Number(v) / max) * 100))}%`
    return `<div class="ip-card"><h3>روند ۱۲ ماه اخیر</h3>
      <div class="ip-trend">${rows.map(r => `<div class="ip-col">
        <div class="ip-bars"><i style="height:${h(r.intl_leads)}" title="سرنخ بین‌المللی: ${faNumber(r.intl_leads)}"></i><i class="ip-dom" style="height:${h(r.domestic_leads)}" title="سرنخ داخلی: ${faNumber(r.domestic_leads)}"></i><i class="ip-ord" style="height:${h(r.orders)}" title="سفارش: ${faNumber(r.orders)}"></i></div>
        <span>${esc(monthFa(r.month))}</span>
      </div>`).join('')}</div>
      <div class="ip-legend"><span>سرنخ بین‌المللی</span><span class="ip-dom">سرنخ داخلی</span><span class="ip-ord">سفارش</span></div>
      <p class="ip-hint" style="margin:.7rem 0 0">روند مستقل از بازهٔ انتخابی است و همیشه ۱۲ ماه اخیر را نشان می‌دهد.</p></div>`
  }

  function recent(d) {
    const rows = d.recent_leads || []
    return `<div class="ip-card"><h3>آخرین سرنخ‌های بین‌المللی</h3>${rows.length ? `<div style="overflow-x:auto"><table class="ip-table"><thead><tr><th>نام</th><th>کشور</th><th>شهر</th><th>مرحله</th><th>امتیاز</th><th>ثبت</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(r.full_name)}</td><td>${esc(r.country)}</td><td>${esc(r.city || '—')}</td><td>${esc(stageFa(r.stage))}</td><td>${faNumber(r.score)}</td><td>${esc(faDate(r.created_at))}</td></tr>`).join('')}
    </tbody></table></div>` : `<p class="ip-empty">هنوز سرنخ بین‌المللی ثبت نشده است.</p>`}
      <p class="ip-hint" style="margin:.6rem 0 0">شماره تماس و ایمیل سرنخ‌ها عمداً در این داشبورد نمایش داده نمی‌شود؛ برای مشاهده به صفحهٔ CRM بروید.</p></div>`
  }

  function render() {
    const d = st.data
    if (!d) return
    el.innerHTML = `<section class="intl-page" dir="rtl">
      ${hero()}
      <div class="ip-range">
        <label>از تاریخ${jpDate('ipFrom', st.from, { max: today })}</label>
        <label>تا تاریخ${jpDate('ipTo', st.to, { max: today })}</label>
        <button type="button" class="secondary-button" data-act="apply-range">اعمال بازه</button>
      </div>
      <p class="ip-hint">بازهٔ پیش‌فرض ۹۰ روز است و حداکثر ۳۶۶ روز را پوشش می‌دهد.</p>
      ${statsHtml(d)}
      ${countryTable(d)}
      <div class="ip-split">
        ${moneyTable('سفارش‌ها بر پایهٔ ارز', d.orders, 'جمع هر ارز جداگانه است؛ برای مقایسهٔ بین‌المللی، تبدیل ارز به نرخ روز انجام نمی‌شود.')}
        ${moneyTable('پیشنهادها بر پایهٔ ارز', d.offers, 'فقط پیشنهادهای ثبت‌شده در بازه؛ مبلغ‌ها به ارز خود پیشنهاد هستند.')}
      </div>
      ${trend(d)}
      ${recent(d)}
    </section>`
    el.dataset.ready = '1'
  }

  async function load() {
    try {
      if (!el.dataset.ready) loading(el)
      st.data = await rpc(db, 'ls_intl_overview_063', { p_from: st.from, p_to: st.to })
      render()
    } catch (e) {
      el.innerHTML = `<section class="intl-page">${hero()}<div class="ip-card"><p class="ip-empty">${esc(errText(e))}</p><div><button type="button" class="secondary-button" data-act="retry">تلاش دوباره</button></div></div></section>`
    }
  }

  el.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-act]')
    if (!btn) return
    if (btn.dataset.act === 'retry') return load()
    if (btn.dataset.act === 'apply-range') {
      const from = el.querySelector('#ipFrom')?.value, to = el.querySelector('#ipTo')?.value
      if (!from || !to) return
      if (to < from) return
      st.from = from
      st.to = to
      load()
    }
  })

  load()
  return () => {}
}
