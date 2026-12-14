import { esc, faNumber, faDate, toast as kitToast, loading, emptyState, promptDialog, confirmDialog } from './uiKit.js'
import { sceneBand, freightHighway } from './scenes.js'

const VEHICLES = { truck: 'کامیون', trailer: 'ترله', van: 'ون', pickup: 'وانت' }
const CURRENCIES = { IRT: 'تومان', IRR: 'ریال', USD: 'دلار', EUR: 'یورو' }
const CARRIER_STATUS = { pending: 'در انتظار تأیید', verified: 'تأییدشده', suspended: 'معلق', rejected: 'ردشده' }
const DOC_STATUS = { pending: 'در انتظار بازبینی', verified: 'تأییدشده', rejected: 'ردشده' }
const DOC_TYPES = { license: 'مجوز فعالیت', insurance: 'بیمه', vehicle: 'مدارک خودرو', contract: 'قرارداد', other: 'سایر' }
const BUCKET = 'sazeyar-docs'

const CSS = `
.logi-page{display:grid;gap:1.2rem;direction:rtl;text-align:right;color:rgb(var(--mt-fg))}
.logi-page *{box-sizing:border-box}
.logi-page .scene-band{width:100%;max-width:none;margin:0}
.logi-page > .content-section{width:100%;max-width:none;margin:0}
.logi-page .content-section{display:grid;gap:1rem}
.logi-page h2{font-size:1.05rem;font-weight:800;color:rgb(var(--mt-fg))}
.logi-page .logi-intro{margin:0;color:rgb(var(--mt-fg-2));font-size:.8rem;line-height:1.95}
.logi-page .logi-form{display:grid;gap:.8rem;margin:0}
.logi-page .logi-form label{margin:0;font-size:.72rem;font-weight:600;color:rgb(var(--mt-fg-2))}
.logi-page .logi-form input,.logi-page .logi-form select{width:100%;min-height:2.6rem;margin-top:.3rem;padding:.5rem .9rem;border:1px solid rgb(var(--mt-line) / .9);border-radius:.9rem;background:rgb(var(--mt-surface) / .85);color:rgb(var(--mt-fg));font:inherit;font-size:.8rem;outline:none}
.logi-page .logi-form input:focus,.logi-page .logi-form select:focus{border-color:rgb(var(--mt-primary) / .45);box-shadow:0 0 0 3px rgb(var(--mt-primary) / .12)}
.logi-page .logi-note{margin:0;padding:.65rem .85rem;border:1px solid rgb(var(--mt-line) / .7);border-radius:.9rem;background:rgb(var(--mt-fg) / .03);color:rgb(var(--mt-fg-2));font-size:.72rem;line-height:1.9}
.logi-page .logi-quotes{display:grid;gap:.75rem;margin:0}
.logi-page .logi-quote{display:grid;gap:.5rem;padding:1rem;border:1px solid rgb(var(--mt-line) / .75);border-radius:1.1rem;background:rgb(var(--mt-fg) / .015)}
.logi-page .logi-quote-top{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap}
.logi-page .logi-quote-top b{font-size:.95rem;font-weight:800;color:rgb(var(--mt-fg))}
.logi-page .logi-rank{display:inline-grid;place-items:center;width:1.8rem;height:1.8rem;border-radius:50%;background:rgb(var(--mt-primary) / .1);color:rgb(var(--mt-primary));font-size:.74rem;font-weight:800}
.logi-page .logi-price{font-size:1.05rem;font-weight:800;color:rgb(var(--mt-primary));letter-spacing:-.01em}
.logi-page .logi-meta{display:flex;flex-wrap:wrap;gap:.45rem .9rem;color:rgb(var(--mt-fg-2));font-size:.72rem}
.logi-page .logi-badge{display:inline-flex;align-items:center;gap:.3rem;padding:.3rem .7rem;border:1px solid rgb(var(--mt-primary) / .28);border-radius:999px;background:rgb(var(--mt-primary) / .1);color:rgb(var(--mt-primary));font-size:.66rem;font-weight:800;white-space:nowrap}
.logi-page .logi-badge--warn{border-color:rgb(var(--mt-warn) / .3);background:rgb(var(--mt-warn-bg));color:rgb(var(--mt-warn))}
.logi-page .logi-badge--mute{border-color:rgb(var(--mt-line) / .9);background:rgb(var(--mt-fg) / .03);color:rgb(var(--mt-fg-2))}
.logi-page .logi-card{display:grid;gap:.6rem;min-width:0;padding:1.1rem 1.15rem;border:1px solid rgb(var(--mt-line) / .75);border-radius:1.25rem;background:rgb(var(--mt-surface));box-shadow:var(--mt-card-shadow),inset 0 1px 0 var(--mt-inset);overflow-x:auto}
.logi-page .logi-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.6rem;flex-wrap:wrap}
.logi-page .logi-card-head h3{margin:0;font-size:.95rem;font-weight:800;color:rgb(var(--mt-fg))}
.logi-page .logi-card-head select{min-height:2.6rem;padding:.45rem 2.1rem .45rem .9rem;border:1px solid rgb(var(--mt-line) / .9);border-radius:999px;background:rgb(var(--mt-surface));color:rgb(var(--mt-fg));font:inherit;font-size:.76rem;font-weight:600;outline:none}
.logi-page .logi-card-head select:focus{border-color:rgb(var(--mt-primary) / .45);box-shadow:0 0 0 3px rgb(var(--mt-primary) / .12)}
.logi-page .logi-actions{display:flex;flex-wrap:wrap;gap:.4rem}
.logi-page .logi-actions button{min-height:2.2rem;padding:.35rem .8rem;font-size:.7rem;border-radius:999px}
.logi-page .logi-table{width:100%;border-collapse:collapse;font-size:.72rem}
.logi-page .logi-table th,.logi-page .logi-table td{padding:.55rem .45rem;border-bottom:1px solid rgb(var(--mt-line) / .7);text-align:right;white-space:nowrap}
.logi-page .logi-table tbody tr:last-child td{border-bottom:0}
.logi-page .logi-table th{background:rgb(var(--mt-fg) / .03);color:rgb(var(--mt-fg-2));font-weight:700;font-size:.68rem}
.logi-page .logi-sub{padding:.85rem;border:1px dashed rgb(var(--mt-line) / .9);border-radius:1rem;margin-top:.35rem;background:rgb(var(--mt-fg) / .015)}
.logi-page .logi-sub h4{margin:0 0 .6rem;font-size:.8rem;font-weight:800;color:rgb(var(--mt-fg))}
.logi-page .logi-doc-upload{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-top:.6rem}
.logi-page .logi-doc-upload input[type=file]{max-width:14rem;font-size:.7rem}
.logi-page .logi-error{margin:0;color:rgb(var(--mt-bad));font-size:.74rem;font-weight:700}
.logi-page .logi-empty{padding:1.8rem .8rem;text-align:center;color:rgb(var(--mt-fg-2));font-size:.78rem;line-height:2;border:1px dashed rgb(var(--mt-line) / .9);border-radius:1rem;background:rgb(var(--mt-fg) / .015)}
.logi-page .logi-form .logi-wide{margin:0}
.logi-page .logi-form .logi-wide .primary-button{width:100%;min-height:2.7rem;border-radius:999px}
.logi-page .primary-button,.logi-page .secondary-button{border-radius:999px}
@media(min-width:640px){.logi-page .logi-form{grid-template-columns:repeat(4,minmax(0,1fr));align-items:end}.logi-page .logi-form .logi-wide{grid-column:span 4}.logi-page .logi-form .logi-span2{grid-column:span 2}.logi-page .logi-form .logi-wide .primary-button{width:auto;min-width:12rem}}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('logi-styles')) return
  const style = document.createElement('style')
  style.id = 'logi-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const say = (toast, message, tone = 'success') => { try { (toast || kitToast)(message, tone) } catch { kitToast(message, tone) } }
const digits = v => String(v ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const num = v => { const n = Number(digits(v).replace(/[,٬\s]/g, '').replace(/٫/g, '.')); return Number.isFinite(n) ? n : NaN }
const money = (v, currency) => `${faNumber(v)} ${CURRENCIES[currency] || ''}`.trim()
const splitList = v => String(v || '').split(/[,،]/).map(s => s.trim()).filter(Boolean).slice(0, 40)
const rpc = async (db, fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message || 'rpc failed'); return data }
const errText = e => /دسترسی|ورود|نامعتبر|لازم است|پیدا نشد/.test(String(e?.message || '')) ? String(e.message) : 'انجام این عملیات ممکن نشد؛ دوباره تلاش کنید.'

/* ---------------- public directory + estimate ---------------- */

export function mountLogisticsPublic(db, el, { toast } = {}) {
  if (!el) return
  ensureStyles()
  el.innerHTML = `<div class="logi-page">
    ${sceneBand({
      scene: freightHighway,
      eyebrow: 'حمل و باربری',
      title: 'از در انبار تا پای کار، با باربری تأییدشده',
      text: 'مبدأ، مقصد و وزن بار را ثبت کنید تا کرایهٔ برآوردی فقط از تعرفهٔ ثبت‌شدهٔ باربری‌های تأییدشده همین مسیر محاسبه شود؛ زمان و مسافت هم از همان تعرفه خوانده می‌شود.',
      actions: '<a class="btn-light" href="#/mapfreight" data-go="mapfreight">انتخاب مبدأ و مقصد روی نقشه</a><a class="btn border border-forest-500 text-paper hover:bg-forest-800" href="#/rfq" data-go="rfq">ثبت استعلام حمل</a>',
      compact: true,
      className: 'scene-band--page'
    })}
    <section class="content-section panel">
      <h2 style="margin-top:0">محاسبه کرایه حمل</h2>
      <p class="logi-intro">مبدأ، مقصد و وزن بار را وارد کنید تا کرایهٔ برآوردی باربری‌های تأییدشده برای همان مسیر نمایش داده شود. مسافت و زمان از تعرفهٔ ثبت‌شدهٔ هر باربری خوانده می‌شود و عددی به‌صورت خودکار حدس زده نمی‌شود.</p>
      <form class="logi-form" id="logiEstimateForm" novalidate>
        <label>مبدأ<input name="origin" list="logiCities" placeholder="مثلاً تهران" required maxlength="80"></label>
        <label>مقصد<input name="dest" list="logiCities" placeholder="مثلاً اصفهان" required maxlength="80"></label>
        <label>وزن بار (تن)<input name="tons" inputmode="decimal" placeholder="مثلاً ۲" required maxlength="8"></label>
        <label>نوع خودرو<select name="vehicle">${Object.entries(VEHICLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <p class="logi-wide" style="margin:0"><button class="primary-button" type="submit">محاسبهٔ کرایه</button></p>
      </form>
      <datalist id="logiCities">${['تهران', 'اصفهان', 'مشهد', 'شیراز', 'تبریز', 'کرج', 'قم', 'اهواز', 'بندرعباس', 'اراک', 'یزد', 'کرمان'].map(c => `<option value="${c}">`).join('')}</datalist>
      <p class="logi-error" id="logiEstimateMsg" role="alert" hidden></p>
      <div id="logiEstimateOut"></div>
    </section>
    <section class="content-section panel" style="margin-top:1rem">
      <h2 style="margin-top:0">باربری‌های تأییدشده</h2>
      <p class="logi-note">فقط باربری‌هایی نمایش داده می‌شوند که مدارکشان توسط مدیر تأیید شده و وضعیتشان «تأییدشده» است. اطلاعات تماس تنها در صورت اجازهٔ خود باربری منتشر می‌شود.</p>
      <div id="logiDirectory">${loading('در حال دریافت فهرست باربری‌ها…')}</div>
    </section>
  </div>`

  const form = el.querySelector('#logiEstimateForm')
  const msg = el.querySelector('#logiEstimateMsg')
  const out = el.querySelector('#logiEstimateOut')
  const dir = el.querySelector('#logiDirectory')

  const paintDirectory = (rows, lane) => {
    const list = Array.isArray(rows) ? rows : []
    if (!list.length) {
      dir.innerHTML = `<div class="logi-empty">هیچ باربری تأییدشده‌ای برای این مسیر ثبت نشده است. پس از افزودن باربری و تعرفه توسط تیم عملیات، اینجا نمایش داده می‌شود.</div>`
      return
    }
    dir.innerHTML = list.map(c => `<article class="logi-quote">
      <div class="logi-quote-top"><b>${esc(c.name)}</b><span class="logi-badge">${c.docs_verified ? 'مدارک تأییدشده' : 'در حال تکمیل مدارک'}</span></div>
      <div class="logi-meta">
        ${c.score != null ? `<span>امتیاز ${faNumber(c.score)} از ۵ (${faNumber(c.review_count)} نظر)</span>` : '<span>بدون امتیاز ثبت‌شده</span>'}
        <span>ظرفیت تا ${faNumber(c.capacity_tons)} تن</span>
        <span>${faNumber(c.fleet_size)} خودرو</span>
        ${(c.vehicle_types || []).length ? `<span>${(c.vehicle_types || []).map(v => esc(VEHICLES[v] || v)).join('، ')}</span>` : ''}
        ${(c.services || []).length ? `<span>${(c.services || []).map(esc).join('، ')}</span>` : ''}
      </div>
      ${(c.routes || []).length ? `<div class="logi-meta">${(c.routes || []).map(r => `<span>${esc(r.origin_city)} ← ${esc(r.dest_city)} · ${faNumber(r.distance_km)} کیلومتر · ${faNumber(r.eta_hours)} ساعت</span>`).join('')}</div>` : ''}
      ${c.phone ? `<div class="logi-meta"><span>تماس: ${esc(digits(c.phone))}</span></div>` : ''}
      ${lane ? '' : '<span class="logi-badge logi-badge--mute">برای دیدن کرایه، مسیر را محاسبه کنید</span>'}
    </article>`).join('')
  }

  const loadDirectory = async (lane = null) => {
    try {
      const data = await rpc(db, 'ls_public_carriers_059', {
        p_origin_city: lane?.origin || null, p_dest_city: lane?.dest || null, p_tons: lane?.tons || null, p_vehicle: lane?.vehicle || null
      })
      paintDirectory(data?.carriers, lane)
    } catch {
      dir.innerHTML = `<div class="logi-empty">دریافت فهرست باربری‌ها ممکن نشد. صفحه را تازه کنید یا بعداً دوباره تلاش کنید.</div>`
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault()
    msg.hidden = true
    const values = Object.fromEntries(new FormData(form))
    const origin = String(values.origin || '').trim()
    const dest = String(values.dest || '').trim()
    const tons = num(values.tons)
    const vehicle = String(values.vehicle || 'truck')
    if (origin.length < 2 || dest.length < 2) { msg.textContent = 'مبدأ و مقصد را با حداقل دو نویسه وارد کنید.'; msg.hidden = false; return }
    if (!Number.isFinite(tons) || tons <= 0) { msg.textContent = 'وزن بار را به تن و بزرگ‌تر از صفر وارد کنید.'; msg.hidden = false; return }
    const submit = form.querySelector('button[type=submit]')
    submit.disabled = true
    out.innerHTML = loading('در حال محاسبه بر اساس تعرفه‌های ثبت‌شده…')
    try {
      const est = await rpc(db, 'ls_freight_estimate_059', { p_origin: origin, p_dest: dest, p_tons: tons, p_vehicle: vehicle })
      const quotes = Array.isArray(est?.quotes) ? est.quotes : []
      if (!quotes.length) {
        out.innerHTML = `<p class="logi-note">برای مسیر «${esc(origin)}» به «${esc(dest)}» با خودروی ${esc(VEHICLES[vehicle] || vehicle)} و وزن ${faNumber(tons)} تن، تعرفه‌ای ثبت نشده است. این یعنی عددی برای نمایش وجود ندارد؛ نه اینکه حمل ممکن نیست.</p>`
      } else {
        out.innerHTML = `<h3 style="font-size:.9rem">کرایهٔ برآوردی — ${esc(origin)} ← ${esc(dest)} · ${faNumber(tons)} تن · ${esc(VEHICLES[vehicle] || vehicle)}</h3>
          <div class="logi-quotes">${quotes.map((q, i) => `<article class="logi-quote">
            <div class="logi-quote-top"><span class="logi-rank">${faNumber(i + 1)}</span><b>${esc(q.name)}</b><span class="logi-price">${money(q.price, q.currency)}</span></div>
            <div class="logi-meta"><span>مسیر ${faNumber(q.distance_km)} کیلومتر</span><span>زمان تقریبی ${faNumber(q.eta_hours)} ساعت</span>${q.score != null ? `<span>امتیاز ${faNumber(q.score)} از ۵</span>` : ''}</div>
          </article>`).join('')}</div>
          <p class="logi-note">این اعداد از تعرفهٔ ثبت‌شدهٔ همان باربری برای همین مسیر محاسبه شده است (پایه + نرخ هر تن با رعایت حداقل کرایه). برای قیمت قطعی، با باربری هماهنگ کنید.</p>`
      }
      await loadDirectory({ origin, dest, tons, vehicle })
    } catch (error) {
      out.innerHTML = ''
      msg.textContent = errText(error)
      msg.hidden = false
    } finally {
      submit.disabled = false
    }
  })

  loadDirectory()
}

/* ---------------- admin / operations carrier management ---------------- */

export function mountCarriersAdmin(db, user, el, role, { toast } = {}) {
  if (!el || !user) return
  ensureStyles()
  const isAdmin = role === 'admin' || role === 'super_admin'
  const state = { carriers: [], filter: '', open: {}, routes: {}, docs: {}, busy: false }

  el.innerHTML = `<div class="logi-page">
    <section class="content-section panel">
      <div class="logi-card-head" style="margin-bottom:.8rem">
        <div><h2 style="margin:0">مدیریت باربری‌ها</h2><p class="logi-intro" style="margin:.3rem 0 0">شرکت‌ها، تعرفه‌ها، مدارک و امتیاز عملکرد. تأیید نهایی و بازبینی مدارک فقط با مدیر است.</p></div>
        <div class="logi-actions">
          <button class="primary-button" data-action="new" type="button">ثبت باربری جدید</button>
          <select data-action="filter" aria-label="فیلتر وضعیت">
            <option value="">همهٔ وضعیت‌ها</option>${Object.entries(CARRIER_STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select>
        </div>
      </div>
      <p class="logi-error" id="logiAdminMsg" role="alert" hidden></p>
      <div id="logiAdminList">${loading('در حال دریافت باربری‌ها…')}</div>
    </section>
  </div>`

  const list = el.querySelector('#logiAdminList')
  const msg = el.querySelector('#logiAdminMsg')
  const fail = e => { msg.textContent = errText(e); msg.hidden = false }
  const ok = text => { msg.hidden = true; say(toast, text) }

  const load = async () => {
    try {
      const data = await rpc(db, 'ls_carriers_list_059', { p_status: state.filter || null })
      state.carriers = Array.isArray(data?.carriers) ? data.carriers : []
      paint()
    } catch (error) {
      list.innerHTML = `<div class="logi-empty">دریافت فهرست ممکن نشد.</div>`
      fail(error)
    }
  }

  const badge = s => `<span class="logi-badge ${s === 'verified' ? '' : s === 'pending' ? 'logi-badge--warn' : 'logi-badge--mute'}">${esc(CARRIER_STATUS[s] || 'نامشخص')}</span>`

  const paint = () => {
    if (!state.carriers.length) {
      list.innerHTML = `<div class="logi-empty">هنوز باربری‌ای ثبت نشده است. با دکمهٔ «ثبت باربری جدید» شروع کنید.</div>`
      return
    }
    list.innerHTML = state.carriers.map(c => {
      const openR = state.open[c.id] === 'routes'
      const openD = state.open[c.id] === 'docs'
      return `<article class="logi-card" data-carrier="${esc(c.id)}">
        <div class="logi-card-head">
          <div><h3>${esc(c.name)}</h3>
            <div class="logi-meta" style="margin-top:.3rem">
              ${badge(c.status)}
              <span>${faNumber(c.route_count)} مسیر</span>
              <span>${c.score != null ? `امتیاز ${faNumber(c.score)} از ۵ (${faNumber(c.review_count)})` : 'بدون امتیاز'}</span>
              <span>${c.docs_verified ? 'مدارک کامل' : 'مدارک ناقص'}</span>
              <span>${faNumber(c.fleet_size)} خودرو · تا ${faNumber(c.capacity_tons)} تن</span>
            </div>
            <div class="logi-meta" style="margin-top:.25rem">
              ${(c.coverage_provinces || []).length ? `<span>پوشش: ${c.coverage_provinces.map(esc).join('، ')}</span>` : '<span>پوشش ثبت نشده</span>'}
              ${(c.vehicle_types || []).length ? `<span>${c.vehicle_types.map(v => esc(VEHICLES[v] || v)).join('، ')}</span>` : ''}
              ${c.phone ? `<span>${esc(digits(c.phone))}</span>` : ''}
            </div>
          </div>
          <div class="logi-actions">
            <button class="secondary-button" data-action="edit" data-id="${esc(c.id)}" type="button">ویرایش</button>
            <button class="secondary-button" data-action="routes" data-id="${esc(c.id)}" type="button">${openR ? 'بستن مسیرها' : 'مسیرها و تعرفه'}</button>
            <button class="secondary-button" data-action="docs" data-id="${esc(c.id)}" type="button">${openD ? 'بستن مدارک' : 'مدارک'}</button>
            <button class="secondary-button" data-action="review" data-id="${esc(c.id)}" type="button">ثبت امتیاز</button>
            ${isAdmin && c.status !== 'verified' ? `<button class="primary-button" data-action="verify" data-id="${esc(c.id)}" type="button">تأیید</button>` : ''}
            ${isAdmin && c.status === 'verified' ? `<button class="secondary-button" data-action="suspend" data-id="${esc(c.id)}" type="button">تعلیق</button>` : ''}
          </div>
        </div>
        <div data-slot="${esc(c.id)}">${openR ? routesMarkup(c.id) : openD ? docsMarkup(c.id) : ''}</div>
      </article>`
    }).join('')
  }

  const routeRows = id => {
    const rows = state.routes[id]
    if (!rows) return loading('در حال دریافت مسیرها…')
    if (!rows.length) return `<p class="logi-note">مسیری ثبت نشده است.</p>`
    return `<div style="overflow:auto"><table class="logi-table"><thead><tr><th>مبدأ</th><th>مقصد</th><th>مسافت</th><th>خودرو</th><th>پایه</th><th>هر تن</th><th>حداقل</th><th>زمان</th><th></th></tr></thead><tbody>${rows.map(r => `<tr>
      <td>${esc(r.origin_city)}</td><td>${esc(r.dest_city)}</td><td>${faNumber(r.distance_km)} کیلومتر</td><td>${esc(VEHICLES[r.vehicle_type] || r.vehicle_type)}</td>
      <td>${money(r.base_price, r.currency)}</td><td>${money(r.price_per_ton, r.currency)}</td><td>${money(r.min_charge, r.currency)}</td><td>${faNumber(r.eta_hours)} ساعت</td>
      <td><button class="secondary-button" data-action="route-del" data-id="${esc(id)}" data-route="${esc(r.id)}" type="button">حذف</button></td>
    </tr>`).join('')}</tbody></table></div>`
  }

  const routesMarkup = id => `<div class="logi-sub"><h4>مسیرها و تعرفه</h4>${routeRows(id)}<p style="margin:.6rem 0 0"><button class="primary-button" data-action="route-add" data-id="${esc(id)}" type="button">افزودن مسیر</button></p></div>`

  const docsMarkup = id => {
    const docs = state.docs[id]
    const body = !docs ? loading('در حال دریافت مدارک…') : !docs.length ? `<p class="logi-note">مدرکی ثبت نشده است.</p>` : `<div style="overflow:auto"><table class="logi-table"><thead><tr><th>عنوان</th><th>نوع</th><th>وضعیت</th><th>تاریخ</th><th></th></tr></thead><tbody>${docs.map(d => `<tr>
      <td>${esc(d.title)}</td><td>${esc(DOC_TYPES[d.doc_type] || 'سایر')}</td><td>${esc(DOC_STATUS[d.status] || 'نامشخص')}</td><td>${esc(faDate(d.created_at))}</td>
      <td><div class="logi-actions"><button class="secondary-button" data-action="doc-open" data-id="${esc(id)}" data-path="${esc(d.storage_path)}" type="button">مشاهده</button>
      ${isAdmin && d.status === 'pending' ? `<button class="primary-button" data-action="doc-verify" data-id="${esc(id)}" data-doc="${esc(d.id)}" type="button">تأیید</button><button class="secondary-button" data-action="doc-reject" data-id="${esc(id)}" data-doc="${esc(d.id)}" type="button">رد</button>` : ''}</div></td>
    </tr>`).join('')}</tbody></table></div>`
    return `<div class="logi-sub"><h4>مدارک باربری</h4>${body}
      <div class="logi-doc-upload">
        <select data-doc-type="${esc(id)}" aria-label="نوع مدرک">${Object.entries(DOC_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" data-doc-file="${esc(id)}" aria-label="انتخاب فایل مدرک">
        <button class="primary-button" data-action="doc-upload" data-id="${esc(id)}" type="button">بارگذاری مدرک</button>
      </div>
      <p class="logi-note" style="margin-top:.5rem">فایل‌ها در فضای خصوصی ذخیره می‌شوند؛ مشاهدهٔ فایل فقط با پیوند امضاشدهٔ کوتاه‌مدت انجام می‌شود.</p>
    </div>`
  }

  const refreshSlot = id => {
    const slot = list.querySelector(`[data-slot="${CSS.escape(id)}"]`)
    if (!slot) return
    slot.innerHTML = state.open[id] === 'routes' ? routesMarkup(id) : state.open[id] === 'docs' ? docsMarkup(id) : ''
  }

  const loadRoutes = async id => { try { state.routes[id] = await rpc(db, 'ls_carrier_routes_list_059', { p_carrier: id }) } catch (e) { fail(e); state.routes[id] = [] } }
  const loadDocs = async id => { try { state.docs[id] = await rpc(db, 'ls_carrier_docs_list_059', { p_carrier: id }) } catch (e) { fail(e); state.docs[id] = [] } }

  const carrierForm = async carrier => {
    const values = await promptDialog(carrier ? 'ویرایش باربری' : 'ثبت باربری جدید', [
      { name: 'name', label: 'نام شرکت باربری', required: true, value: carrier?.name || '', maxlength: 120 },
      { name: 'contact_name', label: 'نام رابط', value: carrier?.contact_name || '', maxlength: 120 },
      { name: 'phone', label: 'شماره تماس', value: digits(carrier?.phone || ''), maxlength: 20, inputmode: 'tel' },
      { name: 'fleet_size', label: 'تعداد خودرو', type: 'number', min: 0, value: carrier?.fleet_size ?? 0 },
      { name: 'capacity_tons', label: 'بیشترین ظرفیت هر محموله (تن)', type: 'number', min: 0, step: '0.1', value: carrier?.capacity_tons ?? 0 },
      { name: 'coverage', label: 'استان‌های تحت پوشش', value: (carrier?.coverage_provinces || []).join('، '), hint: 'با ویرگول جدا کنید', maxlength: 400 },
      { name: 'vehicles', label: 'نوع خودروهای اصلی', value: (carrier?.vehicle_types || []).map(v => VEHICLES[v] || v).join('، '), hint: 'کامیون، ترله، ون، وانت', maxlength: 200 },
      { name: 'services', label: 'خدمات تکمیلی', type: 'textarea', value: (carrier?.services || []).join('، '), hint: 'مثلاً بیمه بار، بارگیری، حمل درب کارخانه', maxlength: 400 },
      { name: 'public_contact', label: 'انتشار شماره تماس در مقایسهٔ عمومی', type: 'select', options: [{ value: 'false', label: 'خیر' }, { value: 'true', label: 'بله' }], value: carrier?.public_contact ? 'true' : 'false' }
    ], { description: 'اطلاعات شرکت باربری را وارد کنید. وضعیت اولیه «در انتظار تأیید» است.', confirmText: carrier ? 'ذخیرهٔ تغییرات' : 'ثبت باربری' })
    if (!values) return
    const name = String(values.name || '').trim()
    if (name.length < 2) { fail(new Error('نام شرکت باربری لازم است')); return }
    const fleet = Math.trunc(num(values.fleet_size) || 0), capacity = num(values.capacity_tons) || 0
    if (fleet < 0 || capacity < 0) { fail(new Error('تعداد خودرو و ظرفیت نامعتبر است')); return }
    const vehicleCodes = splitList(values.vehicles).map(v => Object.keys(VEHICLES).find(k => VEHICLES[k] === v) || v.toLowerCase()).filter(v => Object.hasOwn(VEHICLES, v))
    try {
      await rpc(db, 'ls_carrier_save_059', { p_id: carrier?.id || null, p_payload: {
        name, contact_name: String(values.contact_name || '').trim(), phone: digits(String(values.phone || '')).trim(),
        coverage_provinces: splitList(values.coverage), vehicle_types: vehicleCodes, services: splitList(values.services),
        fleet_size: fleet, capacity_tons: capacity, public_contact: String(values.public_contact) === 'true'
      } })
      ok(carrier ? 'باربری ویرایش شد.' : 'باربری ثبت شد و در انتظار تأیید است.')
      await load()
    } catch (error) { fail(error) }
  }

  const routeForm = async carrierId => {
    const values = await promptDialog('افزودن مسیر و تعرفه', [
      { name: 'origin_city', label: 'شهر مبدأ', required: true, maxlength: 80 },
      { name: 'dest_city', label: 'شهر مقصد', required: true, maxlength: 80 },
      { name: 'distance_km', label: 'مسافت (کیلومتر)', type: 'number', min: 1, step: '0.1', required: true },
      { name: 'vehicle_type', label: 'نوع خودرو', type: 'select', options: Object.entries(VEHICLES).map(([k, v]) => ({ value: k, label: v })) },
      { name: 'base_price', label: 'کرایهٔ پایه', type: 'number', min: 0, value: 0 },
      { name: 'price_per_ton', label: 'نرخ هر تن', type: 'number', min: 0, value: 0 },
      { name: 'min_charge', label: 'حداقل کرایه', type: 'number', min: 0, value: 0 },
      { name: 'currency', label: 'واحد پول', type: 'select', options: Object.entries(CURRENCIES).map(([k, v]) => ({ value: k, label: v })), value: 'IRT' },
      { name: 'eta_hours', label: 'زمان تقریبی (ساعت)', type: 'number', min: 0.5, step: '0.5', required: true }
    ], { description: 'مسافت باید واقعی باشد؛ همین عدد مبنای برآورد کرایه و زمان است.', confirmText: 'ذخیرهٔ مسیر' })
    if (!values) return
    const distance = num(values.distance_km), eta = num(values.eta_hours)
    if (!(distance > 0) || !(eta > 0)) { fail(new Error('مسافت و زمان باید بزرگ‌تر از صفر باشند')); return }
    try {
      await rpc(db, 'ls_carrier_route_save_059', { p_id: null, p_carrier: carrierId, p_payload: {
        origin_city: String(values.origin_city).trim(), dest_city: String(values.dest_city).trim(), distance_km: distance,
        vehicle_type: values.vehicle_type, base_price: num(values.base_price) || 0, price_per_ton: num(values.price_per_ton) || 0,
        min_charge: num(values.min_charge) || 0, currency: values.currency, eta_hours: eta
      } })
      await loadRoutes(carrierId); refreshSlot(carrierId); ok('مسیر ذخیره شد.')
    } catch (error) { fail(error) }
  }

  const reviewForm = async carrierId => {
    const values = await promptDialog('ثبت امتیاز عملکرد', [
      { name: 'rating', label: 'امتیاز', type: 'select', options: [5, 4, 3, 2, 1].map(n => ({ value: String(n), label: `${n} از ۵` })), value: '5' },
      { name: 'on_time', label: 'تحویل به‌موقع', type: 'select', options: [{ value: 'true', label: 'بله' }, { value: 'false', label: 'خیر' }], value: 'true' },
      { name: 'comment', label: 'توضیح', type: 'textarea', maxlength: 500 }
    ], { description: 'امتیاز بر پایهٔ تجربهٔ واقعی حمل ثبت می‌شود و میانگین آن در مقایسهٔ عمومی نمایش داده می‌شود.', confirmText: 'ثبت امتیاز' })
    if (!values) return
    try {
      await rpc(db, 'ls_carrier_review_save_059', { p_carrier: carrierId, p_order: null, p_rating: Number(values.rating), p_on_time: values.on_time === 'true', p_comment: String(values.comment || '') })
      await load(); ok('امتیاز ثبت شد.')
    } catch (error) { fail(error) }
  }

  const uploadDoc = async (carrierId, fileInput) => {
    const file = fileInput?.files?.[0]
    if (!file) { fail(new Error('فایلی انتخاب نشده است')); return }
    if (file.size > 10 * 1024 * 1024) { fail(new Error('حجم فایل بیش از حد مجاز (۱۰ مگابایت) است')); return }
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    if (!['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(ext)) { fail(new Error('فرمت فایل مجاز نیست')); return }
    const typeSel = list.querySelector(`[data-doc-type="${CSS.escape(carrierId)}"]`)
    const docType = typeSel?.value || 'other'
    const path = `${user.id}/carrier-${carrierId}-${Date.now()}.${ext}`
    try {
      const storage = db.storage?.from?.(BUCKET)
      if (!storage) throw new Error('storage unavailable')
      const uploaded = await storage.upload(path, await file.arrayBuffer(), { contentType: file.type || 'application/octet-stream', cacheControl: '3600', upsert: false })
      if (uploaded?.error) throw new Error(uploaded.error.message || 'upload failed')
      await rpc(db, 'ls_carrier_doc_save_059', { p_id: null, p_carrier: carrierId, p_title: file.name.slice(0, 120), p_path: path, p_type: docType })
      if (fileInput) fileInput.value = ''
      await loadDocs(carrierId); await load(); refreshSlot(carrierId); ok('مدرک بارگذاری شد و در انتظار بازبینی است.')
    } catch (error) { fail(error) }
  }

  const openDoc = async (path) => {
    try {
      const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, 120)
      if (error || !data?.signedUrl) throw new Error('link failed')
      window.open(data.signedUrl, '_blank', 'noopener')
    } catch { fail(new Error('ساخت پیوند مشاهده ممکن نشد.')) }
  }

  list.addEventListener('click', async event => {
    const btn = event.target.closest('button[data-action]')
    if (!btn || state.busy) return
    const action = btn.dataset.action
    const id = btn.dataset.id
    const carrier = state.carriers.find(c => c.id === id)
    state.busy = true
    try {
      if (action === 'new') return await carrierForm(null)
      if (action === 'edit') return await carrierForm(carrier)
      if (action === 'routes' || action === 'docs') {
        state.open[id] = state.open[id] === action ? '' : action
        if (state.open[id] === 'routes' && !state.routes[id]) await loadRoutes(id)
        if (state.open[id] === 'docs' && !state.docs[id]) await loadDocs(id)
        paint()
        return
      }
      if (action === 'verify') {
        if (!await confirmDialog(`تأیید باربری «${carrier?.name || ''}»`, 'پس از تأیید، این باربری در مقایسهٔ عمومی نمایش داده می‌شود. مدارک را قبلاً بررسی کرده‌اید؟', { confirmText: 'تأیید می‌کنم' })) return
        await rpc(db, 'ls_carrier_set_status_059', { p_id: id, p_status: 'verified' }); await load(); ok('باربری تأیید شد.')
        return
      }
      if (action === 'suspend') {
        if (!await confirmDialog(`تعلیق باربری «${carrier?.name || ''}»`, 'باربری معلق از مقایسهٔ عمومی حذف می‌شود و تعرفه‌هایش در محاسبهٔ کرایه نمی‌آید.', { confirmText: 'تعلیق کن' })) return
        await rpc(db, 'ls_carrier_set_status_059', { p_id: id, p_status: 'suspended' }); await load(); ok('باربری معلق شد.')
        return
      }
      if (action === 'route-add') return await routeForm(id)
      if (action === 'route-del') {
        if (!await confirmDialog('حذف مسیر', 'این مسیر و تعرفهٔ آن حذف می‌شود. ادامه می‌دهید؟', { confirmText: 'حذف' })) return
        await rpc(db, 'ls_carrier_route_delete_059', { p_id: btn.dataset.route }); await loadRoutes(id); await load(); refreshSlot(id); ok('مسیر حذف شد.')
        return
      }
      if (action === 'review') return await reviewForm(id)
      if (action === 'doc-upload') { await uploadDoc(id, list.querySelector(`[data-doc-file="${CSS.escape(id)}"]`)); return }
      if (action === 'doc-open') { await openDoc(btn.dataset.path); return }
      if (action === 'doc-verify' || action === 'doc-reject') {
        const status = action === 'doc-verify' ? 'verified' : 'rejected'
        if (!await confirmDialog(action === 'doc-verify' ? 'تأیید مدرک' : 'رد مدرک', action === 'doc-verify' ? 'این مدرک تأیید می‌شود. اگر آخرین مدرک بازبینی‌نشده باشد، وضعیت مدارک باربری «کامل» می‌شود.' : 'این مدرک رد می‌شود و وضعیت مدارک باربری «کامل» نخواهد بود.', { confirmText: action === 'doc-verify' ? 'تأیید' : 'رد مدرک' })) return
        await rpc(db, 'ls_carrier_doc_review_059', { p_id: btn.dataset.doc, p_status: status }); await loadDocs(id); await load(); refreshSlot(id); ok('بازبینی مدرک ثبت شد.')
      }
    } catch (error) { fail(error) } finally { state.busy = false }
  })

  el.querySelector('[data-action="filter"]')?.addEventListener('change', event => { state.filter = event.target.value; state.open = {}; load() })
  el.querySelector('button[data-action="new"]')?.addEventListener('click', () => { if (!state.busy) { state.busy = true; carrierForm(null).finally(() => { state.busy = false }) } })

  load()
}
