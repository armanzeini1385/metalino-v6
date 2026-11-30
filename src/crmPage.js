import { esc, faNumber, faDate, loading, emptyState, confirmDialog, toast as kitToast, errorText } from './uiKit.js'
import { jpDate, jpDateTime } from './jalali.js'

const STAGES = { new: 'سرنخ جدید', contacted: 'تماس گرفته‌شده', qualified: 'واجد شرایط', proposal: 'ارسال پیشنهاد', negotiation: 'مذاکره', won: 'برنده', lost: 'از دست رفته', archived: 'بایگانی' }
const SOURCES = { signup_form: 'فرم ثبت‌نام', manual: 'ثبت دستی', call: 'تماس', website: 'وب‌سایت', referral: 'معرفی', campaign: 'کمپین', calculator3d: 'برآورد پروژه' }
const TIMINGS = { immediate: 'فوری (کمتر از ۲ هفته)', '1_month': 'تا یک ماه', '3_months': 'تا سه ماه', '6_months': 'تا شش ماه', unknown: 'نامشخص' }
const CONTACTS = { phone: 'تماس تلفنی', whatsapp: 'واتساپ', email: 'ایمیل', sms: 'پیامک', in_person: 'حضوری' }
const KINDS = { call_in: 'تماس ورودی', call_out: 'تماس خروجی', meeting: 'جلسه', email: 'ایمیل', note: 'یادداشت', task: 'وظیفه' }
const OUTCOMES = { answered: 'پاسخ داده شد', no_answer: 'پاسخ نداد', left_message: 'پیام گذاشته شد', wrong_number: 'شماره اشتباه', callback: 'درخواست تماس مجدد', interested: 'علاقه‌مند', not_interested: 'بی‌علاقه', done: 'انجام شد', open: 'باز' }
const ACTIVITIES = ['پیمانکار', 'تولیدی/کارخانه', 'فروشنده/توزیع‌کننده', 'شرکت ساختمانی', 'مشاور/طراح', 'شخصی', 'دولتی']
const BUSINESS_TYPES = ['شرکت ثبت‌شده', 'کسب‌وکار خرد', 'پروژهٔ شخصی', 'سازمان دولتی']
const PROJECT_TYPES = ['برج/ساختمان مسکونی', 'ساختمان تجاری', 'سوله/کارخانه', 'زیرساخت/راه', 'تولید صنعتی', 'سایر']
const PRODUCTS = ['میلگرد', 'تیرآهن', 'ورق', 'پروفیل', 'لوله', 'قوطی', 'نبشی', 'تسمه', 'سایر']
const COOPS = ['خرید مستقیم', 'قرارداد بلندمدت', 'واسطه/نمایندگی', 'مشارکت در پروژه', 'مشاوره']
const FIELD_TYPES = { text: 'متن', number: 'عدد', select: 'انتخابی', date: 'تاریخ', boolean: 'بله/خیر' }

const CSS = `
.crm-page{direction:rtl;text-align:right}
.crm-page .crm-intro{margin:0 0 1rem;color:var(--color-mute);font-size:.8rem;line-height:2}
.crm-page .crm-steps{display:flex;flex-wrap:wrap;gap:.4rem;margin:0 0 1rem;padding:0;list-style:none}
.crm-page .crm-steps li{flex:1 1 6rem;padding:.5rem .6rem;border:1px solid var(--color-line);border-radius:.7rem;font-size:.7rem;font-weight:800;color:var(--color-mute);text-align:center}
.crm-page .crm-steps li.is-done{background:var(--color-forest-100);color:var(--color-forest-800);border-color:transparent}
.crm-page .crm-steps li.is-active{background:var(--color-forest-900);color:#fff;border-color:transparent}
.crm-page .crm-form{display:grid;gap:.75rem}
.crm-page .crm-form label{margin:0;font-size:.75rem;font-weight:700;color:var(--color-ink-2)}
.crm-page .crm-form input,.crm-page .crm-form select,.crm-page .crm-form textarea{width:100%;margin-top:.3rem}
.crm-page .crm-form small{display:block;margin-top:.25rem;color:var(--color-mute);font-size:.66rem;line-height:1.8}
.crm-page .crm-actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1rem}
.crm-page .crm-chips{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.35rem}
.crm-page .crm-chip{display:inline-flex;align-items:center;gap:.35rem;padding:.3rem .65rem;border:1px solid var(--color-line);border-radius:999px;font-size:.7rem;font-weight:700;background:var(--t-surface);cursor:pointer}
.crm-page .crm-chip input{width:auto;margin:0}
.crm-page .crm-error{margin:.6rem 0 0;color:#a43d35;font-size:.74rem;font-weight:700}
.crm-page .crm-note{margin:0;padding:.65rem .85rem;border-radius:.7rem;background:var(--color-paper-2);color:var(--color-ink-2);font-size:.72rem;line-height:1.9}
.crm-page .crm-tabs{display:flex;flex-wrap:wrap;gap:.4rem;margin:0 0 1rem}
.crm-page .crm-tabs button{border:1px solid var(--color-line);background:var(--t-surface);border-radius:.7rem;padding:.45rem .8rem;font-size:.74rem;font-weight:800;color:var(--color-ink-2);cursor:pointer}
.crm-page .crm-tabs button.is-active{background:var(--color-forest-900);color:#fff;border-color:transparent}
.crm-page .crm-filters{display:flex;flex-wrap:wrap;gap:.5rem;align-items:end;margin-bottom:.8rem}
.crm-page .crm-filters label{margin:0;font-size:.7rem;font-weight:700;color:var(--color-ink-2)}
.crm-page .crm-filters input,.crm-page .crm-filters select{margin-top:.25rem}
.crm-page .crm-table{width:100%;border-collapse:collapse;font-size:.72rem}
.crm-page .crm-table th,.crm-page .crm-table td{padding:.5rem .45rem;border-bottom:1px solid var(--color-line);text-align:right;white-space:nowrap}
.crm-page .crm-table th{color:var(--color-mute);font-weight:800}
.crm-page .crm-score{display:inline-grid;place-items:center;min-width:2.1rem;padding:.15rem .4rem;border-radius:999px;font-size:.68rem;font-weight:900;background:var(--color-paper-2);color:var(--color-ink-2)}
.crm-page .crm-score--high{background:#dff2e4;color:#1d6b3a}
.crm-page .crm-score--mid{background:#fdf1d8;color:#8a5a12}
.crm-page .crm-badge{display:inline-flex;align-items:center;gap:.3rem;padding:.15rem .55rem;border-radius:999px;background:var(--color-forest-100);color:var(--color-forest-800);font-size:.64rem;font-weight:900;white-space:nowrap}
.crm-page .crm-badge--mute{background:var(--color-paper-2);color:var(--color-mute)}
.crm-page .crm-badge--warn{background:#fdf1d8;color:#8a5a12}
.crm-page .crm-card{padding:1rem;border:1px solid var(--color-line);border-radius:1rem;background:var(--t-surface);margin-bottom:.85rem}
.crm-page .crm-card h3,.crm-page .crm-card h4{margin:0 0 .6rem;font-size:.85rem;font-weight:900;color:var(--color-forest-950)}
.crm-page .crm-grid{display:grid;gap:.75rem}
.crm-page .crm-meta{display:flex;flex-wrap:wrap;gap:.4rem .9rem;color:var(--color-mute);font-size:.7rem;margin:.2rem 0 .6rem}
.crm-page .crm-timeline{margin:0;padding:0;list-style:none;display:grid;gap:.55rem}
.crm-page .crm-timeline li{padding:.6rem .7rem;border:1px solid var(--color-line);border-radius:.8rem;font-size:.72rem;line-height:1.9}
.crm-page .crm-timeline b{color:var(--color-forest-900)}
.crm-page .crm-stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:.6rem}
.crm-page .crm-stat{padding:.8rem;border:1px solid var(--color-line);border-radius:.9rem;background:var(--t-surface)}
.crm-page .crm-stat b{display:block;font-size:1.05rem;color:var(--color-forest-900)}
.crm-page .crm-stat span{font-size:.68rem;color:var(--color-mute)}
.crm-page .crm-bar{display:grid;grid-template-columns:6rem 1fr 2.5rem;gap:.5rem;align-items:center;font-size:.7rem;margin-bottom:.35rem}
.crm-page .crm-bar i{display:block;height:.5rem;border-radius:999px;background:var(--color-forest-700)}
.crm-page .crm-empty{padding:1.4rem .8rem;text-align:center;color:var(--color-mute);font-size:.76rem;line-height:2}
.crm-page .crm-inline{display:flex;flex-wrap:wrap;gap:.5rem;align-items:end}
.crm-page .crm-inline label{flex:1 1 9rem;margin:0;font-size:.7rem;font-weight:700;color:var(--color-ink-2)}
.crm-page .crm-inline input,.crm-page .crm-inline select,.crm-page .crm-inline textarea{margin-top:.25rem}
.crm-page .crm-detail-actions{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.6rem}
.crm-page .crm-detail-actions button{min-height:2.1rem;padding:.3rem .7rem;font-size:.7rem}
@media(min-width:720px){.crm-page .crm-split{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:1rem;align-items:start}.crm-page .crm-form{grid-template-columns:repeat(2,minmax(0,1fr))}.crm-page .crm-form .crm-wide{grid-column:1/-1}}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('crm-styles')) return
  const style = document.createElement('style')
  style.id = 'crm-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const say = (toast, message, tone = 'success') => { try { (toast || kitToast)(message, tone) } catch { kitToast(message, tone) } }
const digits = v => String(v ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const num = v => { const n = Number(digits(v).replace(/[,٬\s]/g, '').replace(/٫/g, '.')); return Number.isFinite(n) ? n : NaN }
const splitList = v => String(v || '').split(/[,،]/).map(s => s.trim()).filter(Boolean).slice(0, 40)
const rpc = async (db, fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message || 'rpc failed'); return data }
const errText = e => /دسترسی|ورود|نامعتبر|لازم|الزامی|یافت نشد|پروفایل|مرحله|دلیل|باید/.test(String(e?.message || '')) ? String(e.message) : errorText(e)
const money = v => v == null ? '—' : `${faNumber(v)} ریال`
const toInputDT = iso => { if (!iso) return ''; const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
const fromInputDT = v => v ? new Date(v).toISOString() : null
const scoreClass = n => Number(n) >= 70 ? 'crm-score--high' : Number(n) >= 40 ? 'crm-score--mid' : ''
const stageLabel = s => esc(STAGES[s] || s || 'نامشخص')

/* ---------------- customer wizard ---------------- */

export function mountCrmWizard(db, user, el, { toast } = {}) {
  if (!el) return
  ensureStyles()
  const model = { lead: null, fields: [], values: {}, step: 1, busy: false, done: false, error: '' }
  const draft = {
    full_name: '', phone: '', email: '', country: 'ایران', city: '', activity_type: '', business_type: '',
    project_type: '', purchase_volume: '', needed_products: [], tonnage: '', purchase_timing: 'unknown',
    delivery_location: '', budget: '', cooperation_type: '', preferred_contact: '', notes: '', custom: {}
  }

  const isPersonal = () => draft.activity_type === 'شخصی'

  const customControl = (f, value) => {
    const v = value == null ? '' : String(value)
    const common = `data-custom="${esc(f.key)}"`
    if (f.type === 'select') return `<select ${common}><option value="">—</option>${(f.options || []).map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
    if (f.type === 'date') return jpDate('', v, { attrs: common })
    if (f.type === 'number') return `<input type="number" step="any" ${common} value="${esc(v)}">`
    if (f.type === 'boolean') return `<select ${common}><option value="">—</option><option value="true" ${v === 'true' ? 'selected' : ''}>بله</option><option value="false" ${v === 'false' ? 'selected' : ''}>خیر</option></select>`
    return `<input type="text" maxlength="200" ${common} value="${esc(v)}">`
  }

  const stepHtml = () => {
    if (model.step === 1) return `
      <div class="crm-form">
        <label>نام و نام خانوادگی<input data-field="full_name" maxlength="120" required value="${esc(draft.full_name)}" autocomplete="name"></label>
        <label>شماره تماس<input data-field="phone" inputmode="tel" maxlength="20" required value="${esc(draft.phone)}" placeholder="۰۹۱۲…"><small>شماره با پیش‌شمارهٔ کشور یا موبایل؛ ارقام فارسی هم پذیرفته می‌شود.</small></label>
        <label>ایمیل<input data-field="email" type="email" maxlength="120" value="${esc(draft.email)}" autocomplete="email"></label>
        <label>کشور<input data-field="country" maxlength="80" value="${esc(draft.country)}" placeholder="ایران"></label>
        <label>${draft.country.trim() === 'ایران' ? 'شهر' : 'شهر / منطقه'}<input data-field="city" maxlength="80" value="${esc(draft.city)}" placeholder="مثلاً تهران"></label>
        <label class="crm-wide">نوع فعالیت<select data-field="activity_type" data-rerender required>
          <option value="">انتخاب کنید</option>${ACTIVITIES.map(a => `<option ${draft.activity_type === a ? 'selected' : ''}>${a}</option>`).join('')}
        </select><small>با انتخاب «شخصی»، بخش کسب‌وکار در قدم بعد ساده‌تر نمایش داده می‌شود.</small></label>
      </div>`
    if (model.step === 2) return `
      <div class="crm-form">
        <label>نوع کسب‌وکار<select data-field="business_type" data-rerender ${isPersonal() ? '' : 'required'}>
          <option value="">انتخاب کنید</option>${BUSINESS_TYPES.map(b => `<option ${draft.business_type === b ? 'selected' : ''}>${b}</option>`).join('')}
        </select>${isPersonal() ? '<small>برای خرید شخصی، این فیلد اختیاری است.</small>' : ''}</label>
        <label>نوع پروژه<select data-field="project_type" required>
          <option value="">انتخاب کنید</option>${PROJECT_TYPES.map(p => `<option ${draft.project_type === p ? 'selected' : ''}>${p}</option>`).join('')}
        </select></label>
        ${isPersonal() ? '' : `<label>حجم خرید احتمالی<input data-field="purchase_volume" maxlength="80" value="${esc(draft.purchase_volume)}" placeholder="مثلاً ۲۰ تن در ماه"></label>`}
        <p class="crm-wide crm-note">این پاسخ‌ها فقط برای ارائهٔ پیشنهاد دقیق‌تر و پیگیری بهتر استفاده می‌شوند؛ هر زمان قابل ویرایش‌اند.</p>
      </div>`
    if (model.step === 3) return `
      <div class="crm-form">
        <div class="crm-wide">
          <span style="font-size:.75rem;font-weight:700;color:var(--color-ink-2)">محصولات موردنیاز</span>
          <div class="crm-chips">${PRODUCTS.map(p => `<label class="crm-chip"><input type="checkbox" data-product value="${p}" ${draft.needed_products.includes(p) ? 'checked' : ''}>${p}</label>`).join('')}</div>
        </div>
        <label id="crmTonnageWrap" ${draft.needed_products.length ? '' : 'hidden'}>تناژ موردنیاز (تن)<input data-field="tonnage" inputmode="decimal" maxlength="10" value="${esc(draft.tonnage)}"><small>پس از انتخاب محصول نمایش داده می‌شود.</small></label>
        <label>زمان احتمالی خرید<select data-field="purchase_timing">${Object.entries(TIMINGS).map(([k, v]) => `<option value="${k}" ${draft.purchase_timing === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>محل تحویل<input data-field="delivery_location" maxlength="120" value="${esc(draft.delivery_location)}" placeholder="شهر یا کارگاه"></label>
        <label>بودجهٔ تقریبی (ریال)<input data-field="budget" inputmode="numeric" maxlength="15" value="${esc(draft.budget)}" placeholder="مثلاً ۶۰۰۰۰۰۰۰۰"><small>اختیاری؛ برای اولویت‌بندی پیشنهاد استفاده می‌شود.</small></label>
      </div>`
    return `
      <div class="crm-form">
        ${isPersonal() ? '' : `<label>نوع همکاری موردنظر<select data-field="cooperation_type">
          <option value="">انتخاب کنید</option>${COOPS.map(c => `<option ${draft.cooperation_type === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select></label>`}
        <label>روش ارتباط ترجیحی<select data-field="preferred_contact" required>
          <option value="">انتخاب کنید</option>${Object.entries(CONTACTS).map(([k, v]) => `<option value="${k}" ${draft.preferred_contact === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select></label>
        <label class="crm-wide">توضیح تکمیلی<textarea data-field="notes" maxlength="1500" rows="3">${esc(draft.notes)}</textarea></label>
        ${model.fields.map(f => `<label>${esc(f.label)}${f.required ? ' *' : ''}${customControl(f, draft.custom[f.key])}</label>`).join('')}
        <p class="crm-wide crm-note">اطلاعات این فرم در CRM متالینو ذخیره می‌شود و تنها برای نقش‌های مجاز فروش و پشتیبانی قابل مشاهده است.</p>
      </div>`
  }

  const readStep = () => {
    el.querySelectorAll('[data-field]').forEach(input => { draft[input.dataset.field] = input.value })
    el.querySelectorAll('[data-product]').forEach(cb => {
      const set = new Set(draft.needed_products)
      if (cb.checked) set.add(cb.value); else set.delete(cb.value)
      draft.needed_products = [...set]
    })
    el.querySelectorAll('[data-custom]').forEach(input => { draft.custom[input.dataset.custom] = input.value })
  }

  const validate = () => {
    if (model.step === 1) {
      if (String(draft.full_name).trim().length < 2) return 'نام و نام خانوادگی را کامل وارد کنید.'
      if (!/^\+?[0-9]{7,15}$/.test(digits(draft.phone).replace(/[^0-9+]/g, ''))) return 'شماره تماس معتبر نیست.'
      if (draft.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(draft.email)) return 'ایمیل معتبر نیست.'
      if (!draft.activity_type) return 'نوع فعالیت را انتخاب کنید.'
    }
    if (model.step === 2) {
      if (!isPersonal() && !draft.business_type) return 'نوع کسب‌وکار را انتخاب کنید.'
      if (!draft.project_type) return 'نوع پروژه را انتخاب کنید.'
    }
    if (model.step === 4) {
      if (!draft.preferred_contact) return 'روش ارتباط ترجیحی را انتخاب کنید.'
      for (const f of model.fields) {
        if (f.required && !String(draft.custom[f.key] || '').trim()) return `تکمیل «${f.label}» الزامی است.`
      }
    }
    return ''
  }

  const payload = () => ({
    ...draft,
    tonnage: draft.tonnage === '' ? null : num(draft.tonnage),
    budget: draft.budget === '' ? null : num(draft.budget),
    notes: draft.notes || null
  })

  const load = async () => {
    try {
      const data = await rpc(db, 'ls_crm_my_lead_060')
      const lead = data?.lead || null
      model.fields = Array.isArray(data?.custom_fields) ? data.custom_fields : []
      model.values = data?.custom_values || {}
      if (lead) {
        model.lead = lead
        model.done = true
        Object.assign(draft, {
          full_name: lead.full_name || '', phone: lead.phone || '', email: lead.email || '', country: lead.country || 'ایران',
          city: lead.city || '', activity_type: lead.activity_type || '', business_type: lead.business_type || '',
          project_type: lead.project_type || '', purchase_volume: lead.purchase_volume || '',
          needed_products: Array.isArray(lead.needed_products) ? lead.needed_products : [],
          tonnage: lead.tonnage == null ? '' : String(lead.tonnage), purchase_timing: lead.purchase_timing || 'unknown',
          delivery_location: lead.delivery_location || '', budget: lead.budget == null ? '' : String(lead.budget),
          cooperation_type: lead.cooperation_type || '', preferred_contact: lead.preferred_contact || '',
          notes: lead.notes || '', custom: { ...model.values }
        })
      }
    } catch { model.fields = [] }
  }

  const paint = () => {
    const step = model.step
    const lead = model.lead
    el.innerHTML = `<div class="crm-page">
      <section class="content-section panel">
        <h2 style="margin-top:0">پروفایل خرید و همکاری</h2>
        <p class="crm-intro">این فرم چندمرحله‌ای هوشمند است: بر اساس پاسخ‌های شما، سؤال‌های مرتبط نمایش داده می‌شوند. تکمیل آن به تیم فروش کمک می‌کند پیشنهاد دقیق‌تری برای شما آماده کند و پیگیری‌ها منظم انجام شود.</p>
        ${lead ? `<p class="crm-note">آخرین به‌روزرسانی: ${esc(faDate(lead.updated_at))} · وضعیت پیگیری: ${stageLabel(lead.stage)}</p>` : ''}
        ${model.done && model.step === 1 ? `<p class="crm-note" role="status">پروفایل شما ثبت شده است. با «ویرایش پروفایل» می‌توانید پاسخ‌ها را به‌روز کنید.</p>` : ''}
        <ol class="crm-steps">${[1, 2, 3, 4].map(n => `<li class="${step === n ? 'is-active' : step > n ? 'is-done' : ''}">${['مشخصات', 'کسب‌وکار', 'نیاز خرید', 'همکاری'][n - 1]}</li>`).join('')}</ol>
        <form id="crmWizardForm" novalidate>${stepHtml()}<p class="crm-error" id="crmWizardMsg" role="alert" ${model.error ? '' : 'hidden'}>${esc(model.error)}</p>
          <div class="crm-actions">
            ${step > 1 ? '<button class="secondary-button" type="button" data-prev>قدم قبل</button>' : (model.done ? '' : '<a class="secondary-button" href="#/customer">بعداً تکمیل می‌کنم</a>')}
            ${step < 4 ? '<button class="primary-button" type="submit">قدم بعد</button>' : `<button class="primary-button" type="submit">${model.done ? 'به‌روزرسانی پروفایل' : 'ثبت نهایی'}</button>`}
          </div>
        </form>
      </section>
    </div>`

    const form = el.querySelector('#crmWizardForm')
    const msg = el.querySelector('#crmWizardMsg')
    el.querySelectorAll('[data-rerender]').forEach(select => select.addEventListener('change', () => { readStep(); paint() }))
    el.querySelectorAll('[data-product]').forEach(cb => cb.addEventListener('change', () => {
      readStep()
      const wrap = el.querySelector('#crmTonnageWrap')
      if (wrap) wrap.hidden = !draft.needed_products.length
    }))
    form.addEventListener('submit', async event => {
      event.preventDefault()
      readStep()
      const problem = validate()
      if (problem) { model.error = problem; msg.textContent = problem; msg.hidden = false; return }
      model.error = ''
      if (step < 4) { model.step += 1; paint(); return }
      try {
        await rpc(db, 'ls_crm_lead_submit_060', { p_payload: payload() })
        model.done = true
        model.step = 1
        await load()
        paint()
        say(toast, lead ? 'پروفایل خرید به‌روزرسانی شد.' : 'پروفایل خرید ثبت شد؛ تیم فروش از همین اطلاعات پیگیری می‌کند.')
      } catch (e) {
        model.error = errText(e)
        msg.textContent = model.error
        msg.hidden = false
      }
    })
    const prev = el.querySelector('[data-prev]')
    if (prev) prev.addEventListener('click', () => { readStep(); model.step = Math.max(1, model.step - 1); model.error = ''; paint() })
  }

  el.innerHTML = `<div class="crm-page"><section class="content-section panel">${loading('در حال دریافت پروفایل خرید…')}</section></div>`
  load().then(paint).catch(() => { model.error = 'دریافت پروفایل انجام نشد؛ دوباره تلاش کنید.'; paint() })
}

/* ---------------- staff workspace ---------------- */

export function mountCrmAdmin(db, user, el, role, { toast } = {}) {
  if (!el) return
  ensureStyles()
  const isAdmin = role === 'admin' || role === 'super_admin'
  const canPipeline = isAdmin || role === 'operations'
  const S = { tab: 'leads', filters: { stage: '', q: '', me: false }, leads: null, detail: null, staff: [], segments: null, fields: null, stats: null, busy: false, error: '' }

  const loadLeads = async () => {
    S.busy = true
    try {
      S.leads = await rpc(db, 'ls_crm_leads_list_060', { p_filters: { stage: S.filters.stage || null, q: S.filters.q || null, owner: S.filters.me ? 'me' : null } })
    } catch (e) { S.leads = []; S.error = errText(e) } finally { S.busy = false }
  }
  const loadStaff = async () => { try { S.staff = await rpc(db, 'ls_crm_staff_list_060') } catch { S.staff = [] } }
  const loadSegments = async () => { try { S.segments = await rpc(db, 'ls_crm_segments_list_060') } catch { S.segments = [] } }
  const loadFields = async () => { try { S.fields = await rpc(db, 'ls_crm_custom_fields_list_060') } catch { S.fields = [] } }
  const loadStats = async () => { try { S.stats = await rpc(db, 'ls_crm_stats_060') } catch { S.stats = null } }
  const openLead = async id => {
    try {
      S.detail = await rpc(db, 'ls_crm_lead_detail_060', { p_id: id })
      paint()
    } catch (e) { say(toast, errText(e), 'error') }
  }

  const tabsHtml = () => `<div class="crm-tabs" role="tablist">
    ${[['leads', 'سرنخ‌ها و قیف فروش'], ['segments', 'بخش‌بندی مشتریان'], ['fields', 'فیلدهای سفارشی'], ['stats', 'تحلیل چرخهٔ مشتری']].map(([k, v]) => `<button type="button" role="tab" data-tab="${k}" class="${S.tab === k ? 'is-active' : ''}" aria-selected="${S.tab === k}">${v}</button>`).join('')}
  </div>`

  const leadsHtml = () => {
    if (S.leads === null) return loading('در حال دریافت سرنخ‌ها…')
    const rows = Array.isArray(S.leads) ? S.leads : []
    const list = rows.length
      ? `<div style="overflow-x:auto"><table class="crm-table"><thead><tr><th>نام</th><th>شهر</th><th>امتیاز</th><th>مرحله</th><th>بودجه</th><th>پیگیری بعدی</th><th>فعالیت</th><th></th></tr></thead><tbody>
        ${rows.map(l => `<tr>
          <td>${esc(l.full_name)}${l.customer_id ? ' <span class="crm-badge">ثبت‌نام‌شده</span>' : ''}<br><small>${esc(l.phone || '')}</small></td>
          <td>${esc(l.city || '—')}</td>
          <td><span class="crm-score ${scoreClass(l.score)}">${faNumber(l.score)}</span></td>
          <td>${stageLabel(l.stage)}</td>
          <td>${money(l.budget)}</td>
          <td>${l.next_followup_at ? esc(faDate(l.next_followup_at)) : '<span class="crm-badge crm-badge--mute">تعیین نشده</span>'}</td>
          <td>${faNumber(l.activity_count)}</td>
          <td><button type="button" class="secondary-button" data-open="${esc(l.id)}" style="min-height:2rem;padding:.25rem .6rem;font-size:.7rem">جزئیات</button></td>
        </tr>`).join('')}
      </tbody></table></div>`
      : `<div class="crm-empty">سرنخی با این فیلتر ثبت نشده است. پس از تکمیل فرم توسط مشتری، سرنخ‌ها اینجا نمایش داده می‌شوند.</div>`
    return `<form class="crm-filters" id="crmFilters">
      <label>جست‌وجو<input name="q" maxlength="80" value="${esc(S.filters.q)}" placeholder="نام، تلفن یا شهر"></label>
      <label>مرحله<select name="stage"><option value="">همه</option>${Object.entries(STAGES).map(([k, v]) => `<option value="${k}" ${S.filters.stage === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label style="display:flex;align-items:center;gap:.4rem"><input type="checkbox" name="me" style="width:auto" ${S.filters.me ? 'checked' : ''}> فقط سرنخ‌های من</label>
      <button class="secondary-button" type="submit" style="min-height:2.2rem">اعمال فیلتر</button>
    </form>${list}`
  }

  const detailHtml = () => {
    if (!S.detail) return `<div class="crm-card"><h3>جزئیات سرنخ</h3><p class="crm-empty">یک سرنخ را از فهرست انتخاب کنید.</p></div>`
    const l = S.detail.lead
    const act = S.detail.activities || []
    const orders = S.detail.orders || []
    const stats = S.detail.customer_stats
    const stageOpts = Object.entries(STAGES).map(([k, v]) => `<option value="${k}" ${l.stage === k ? 'selected' : ''}>${v}</option>`).join('')
    const ownerOpts = `<option value="">بدون مسئول</option>${S.staff.map(s => `<option value="${esc(s.id)}" ${l.owner_id === s.id ? 'selected' : ''}>${esc(s.full_name || s.id)} (${esc(s.role)})</option>`).join('')}`
    return `<div class="crm-card">
      <h3>${esc(l.full_name)} <span class="crm-score ${scoreClass(l.score)}">${faNumber(l.score)}</span></h3>
      <div class="crm-meta">
        <span>تلفن: ${esc(l.phone || '—')}</span><span>ایمیل: ${esc(l.email || '—')}</span>
        <span>${esc(l.country || '')} ${esc(l.city || '')}</span><span>منبع: ${esc(SOURCES[l.source] || l.source)}</span>
        <span>ثبت: ${esc(faDate(l.created_at))}</span>
        ${l.customer_id ? '<span class="crm-badge">حساب ثبت‌نام‌شده</span>' : '<span class="crm-badge crm-badge--mute">بدون حساب</span>'}
        ${stats ? `<span>سفارش‌ها: ${faNumber(stats.order_count)} · ارزش: ${money(stats.lifetime_value)}</span>` : ''}
      </div>
      <div class="crm-grid">
        <div class="crm-inline">
          <label>مرحلهٔ قیف<select id="crmStage" ${canPipeline ? '' : 'disabled'}>${stageOpts}</select></label>
          <label>مسئول پیگیری<select id="crmOwner" ${canPipeline ? '' : 'disabled'}>${ownerOpts}</select></label>
          <label>پیگیری بعدی${jpDateTime('crmNext', toInputDT(l.next_followup_at))}</label>
        </div>
        <label style="font-size:.7rem;font-weight:700;color:var(--color-ink-2)">دلیل از دست رفتن<small style="display:block;color:var(--color-mute);font-weight:400">در صورت ثبت مرحلهٔ «از دست رفته» الزامی است.</small>
          <input id="crmLostReason" maxlength="300" value="${esc(l.lost_reason || '')}" style="width:100%"></label>
        <label style="font-size:.7rem;font-weight:700;color:var(--color-ink-2)">یادداشت داخلی<textarea id="crmNotes" rows="2" maxlength="2000" style="width:100%">${esc(l.notes || '')}</textarea></label>
        <div class="crm-detail-actions"><button type="button" class="primary-button" data-save-lead style="min-height:2.1rem;padding:.3rem .8rem;font-size:.72rem">ذخیرهٔ تغییرات</button></div>
      </div>
      <hr style="border:none;border-top:1px solid var(--color-line);margin:.9rem 0">
      <h4>ثبت تماس یا یادداشت</h4>
      <form id="crmActivityForm" class="crm-inline">
        <label>نوع<select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label>نتیجه<select name="outcome">${Object.entries(OUTCOMES).map(([k, v]) => `<option value="${k}" ${k === 'answered' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>تماس بعدی${jpDateTime('', '', { name: 'next' })}</label>
        <label style="flex:1 1 100%">یادداشت<textarea name="note" rows="2" maxlength="1000" style="width:100%"></textarea></label>
        <button class="secondary-button" type="submit" style="min-height:2.2rem">ثبت فعالیت</button>
      </form>
      ${S.detail.custom_fields?.some(f => f.active) ? `<h4 style="margin-top:1rem">فیلدهای سفارشی</h4>
        <form id="crmValuesForm" class="crm-inline">
          ${S.detail.custom_fields.filter(f => f.active).map(f => `<label>${esc(f.label)}${f.required ? ' *' : ''}${f.type === 'select' ? `<select name="${esc(f.key)}"><option value=""></option>${(f.options || []).map(o => `<option ${o === f.value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : f.type === 'date' ? jpDate('', f.value == null ? '' : f.value, { name: f.key }) : `<input name="${esc(f.key)}" value="${esc(f.value == null ? '' : f.value)}" ${f.type === 'number' ? 'inputmode="decimal"' : 'maxlength="200"'}>`}</label>`).join('')}
          <button class="secondary-button" type="submit" style="min-height:2.2rem">ذخیرهٔ فیلدها</button>
        </form>` : ''}
      <h4 style="margin-top:1rem">تاریخچهٔ فعالیت (${faNumber(act.length)})</h4>
      ${act.length ? `<ul class="crm-timeline">${act.map(a => `<li><b>${esc(KINDS[a.kind] || a.kind)}</b> · ${esc(OUTCOMES[a.outcome] || a.outcome)} · ${esc(faDate(a.occurred_at))}${a.actor_name ? ` · ${esc(a.actor_name)}` : ''}${a.note ? `<br>${esc(a.note)}` : ''}${a.next_action_at ? `<br><small>اقدام بعدی: ${esc(faDate(a.next_action_at))}</small>` : ''}</li>`).join('')}</ul>` : '<p class="crm-empty">هنوز فعالیتی ثبت نشده است.</p>'}
      <h4 style="margin-top:1rem">تاریخچهٔ خرید</h4>
      ${orders.length ? `<div style="overflow-x:auto"><table class="crm-table"><thead><tr><th>شماره</th><th>وضعیت</th><th>مبلغ</th><th>تاریخ</th></tr></thead><tbody>${orders.map(o => `<tr><td>${esc(o.order_number || '—')}</td><td>${esc(o.status)}</td><td>${money(o.total_amount)}</td><td>${esc(faDate(o.created_at))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="crm-empty">برای این سرنخ سفارشی ثبت نشده است.</p>'}
      <div class="crm-detail-actions"><button type="button" class="secondary-button" data-close-detail style="min-height:2.1rem;padding:.3rem .7rem;font-size:.7rem">بستن جزئیات</button></div>
    </div>`
  }

  const segmentsHtml = () => {
    if (S.segments === null) return loading('در حال دریافت بخش‌بندی‌ها…')
    const rows = Array.isArray(S.segments) ? S.segments : []
    return `<div class="crm-split">
      <div class="crm-card"><h3>بخش‌بندی‌های موجود</h3>
        ${rows.length ? rows.map(s => `<div class="crm-inline" style="justify-content:space-between;border-bottom:1px solid var(--color-line);padding:.5rem 0">
          <div><b style="font-size:.8rem">${esc(s.name)}</b><br><small>${faNumber(s.member_count)} سرنخ مطابق · ${esc(ruleSummary(s.rule))}</small></div>
          ${isAdmin ? `<button type="button" class="secondary-button" data-del-segment="${esc(s.id)}" style="min-height:2rem;padding:.2rem .55rem;font-size:.68rem">حذف</button>` : ''}
        </div>`).join('') : '<p class="crm-empty">هنوز بخش‌بندی تعریف نشده است.</p>'}
      </div>
      ${canPipeline ? `<form class="crm-card" id="crmSegmentForm"><h3>بخش‌بندی جدید</h3>
        <label style="font-size:.7rem;font-weight:700">نام<input name="name" maxlength="80" required style="width:100%" placeholder="مثلاً خریداران عمده"></label>
        <div class="crm-chips" style="margin:.5rem 0">${Object.entries(STAGES).map(([k, v]) => `<label class="crm-chip"><input type="checkbox" name="stages" value="${k}">${v}</label>`).join('')}</div>
        <div class="crm-inline">
          <label>حداقل بودجه (ریال)<input name="min_budget" inputmode="numeric" maxlength="15"></label>
          <label>حداقل تناژ (تن)<input name="min_tonnage" inputmode="decimal" maxlength="10"></label>
          <label>حداقل امتیاز<input name="min_score" inputmode="numeric" maxlength="3" placeholder="۰ تا ۱۰۰"></label>
        </div>
        <div class="crm-detail-actions"><button class="primary-button" type="submit" style="min-height:2.1rem;padding:.3rem .8rem;font-size:.72rem">ساخت بخش‌بندی</button></div>
      </form>` : ''}
    </div>`
  }

  const fieldsHtml = () => {
    if (S.fields === null) return loading('در حال دریافت فیلدها…')
    const rows = Array.isArray(S.fields) ? S.fields : []
    return `<div class="crm-split">
      <div class="crm-card"><h3>فیلدهای تعریف‌شده</h3>
        ${rows.length ? rows.map(f => `<div class="crm-inline" style="justify-content:space-between;border-bottom:1px solid var(--color-line);padding:.5rem 0">
          <div><b style="font-size:.8rem">${esc(f.label)}</b> <span class="crm-badge crm-badge--mute">${esc(FIELD_TYPES[f.type] || f.type)}</span><br><small>کلید: ${esc(f.key)}${f.required ? ' · الزامی' : ''} · ${f.active ? 'فعال' : 'غیرفعال'}</small></div>
          ${isAdmin ? `<button type="button" class="secondary-button" data-toggle-field="${esc(f.id)}" data-active="${f.active}" style="min-height:2rem;padding:.2rem .55rem;font-size:.68rem">${f.active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}</button>` : ''}
        </div>`).join('') : '<p class="crm-empty">هنوز فیلد سفارشی تعریف نشده است.</p>'}
      </div>
      ${isAdmin ? `<form class="crm-card" id="crmFieldForm"><h3>فیلد سفارشی جدید</h3>
        <label style="font-size:.7rem;font-weight:700">کلید (لاتین کوچک)<input name="field_key" maxlength="40" required pattern="[a-z][a-z0-9_]{1,40}" style="width:100%" placeholder="industry_code"></label>
        <label style="font-size:.7rem;font-weight:700;margin-top:.4rem;display:block">برچسب<input name="label" maxlength="80" required style="width:100%" placeholder="کد صنعت"></label>
        <label style="font-size:.7rem;font-weight:700;margin-top:.4rem;display:block">نوع<select name="field_type">${Object.entries(FIELD_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label style="font-size:.7rem;font-weight:700;margin-top:.4rem;display:block">گزینه‌ها (برای نوع انتخابی، با ویرگول)<input name="options" maxlength="400" style="width:100%" placeholder="A1، B2"></label>
        <label style="display:flex;align-items:center;gap:.4rem;margin-top:.5rem;font-size:.72rem"><input type="checkbox" name="required" style="width:auto"> اجباری در فرم مشتری</label>
        <div class="crm-detail-actions"><button class="primary-button" type="submit" style="min-height:2.1rem;padding:.3rem .8rem;font-size:.72rem">ثبت فیلد</button></div>
      </form>` : ''}
    </div>`
  }

  const statsHtml = () => {
    if (!S.stats) return loading('در حال محاسبهٔ شاخص‌ها…')
    const s = S.stats
    const byStage = s.by_stage || {}
    const max = Math.max(1, ...Object.values(byStage).map(Number))
    return `<div class="crm-card"><h3>شاخص‌های چرخهٔ عمر مشتری</h3>
      <div class="crm-stat-grid">
        <div class="crm-stat"><b>${faNumber(s.total)}</b><span>کل سرنخ‌ها</span></div>
        <div class="crm-stat"><b>${faNumber(s.won)}</b><span>تبدیل‌شده به مشتری</span></div>
        <div class="crm-stat"><b>${s.conversion_rate == null ? '—' : `${faNumber(s.conversion_rate)}٪`}</b><span>نرخ تبدیل (برنده/بسته‌شده)</span></div>
        <div class="crm-stat"><b>${faNumber(s.avg_score)}</b><span>میانگین امتیاز سرنخ</span></div>
        <div class="crm-stat"><b>${faNumber(s.new_30d)}</b><span>سرنخ ۳۰ روز اخیر</span></div>
        <div class="crm-stat"><b>${faNumber(s.followups_due)}</b><span>پیگیری سررسیدشده</span></div>
        <div class="crm-stat"><b>${money(s.open_value)}</b><span>ارزش سرنخ‌های باز</span></div>
        <div class="crm-stat"><b>${money(s.won_value)}</b><span>بودجهٔ سرنخ‌های برنده</span></div>
        <div class="crm-stat"><b>${money(s.orders_value)}</b><span>ارزش سفارش‌های متصل</span></div>
        <div class="crm-stat"><b>${faNumber(s.orders_linked)}</b><span>سفارش متصل به سرنخ</span></div>
      </div>
      <h4 style="margin-top:1rem">قیف فروش</h4>
      ${Object.keys(STAGES).map(k => `<div class="crm-bar"><span>${STAGES[k]}</span><i style="width:${Math.round(100 * Number(byStage[k] || 0) / max)}%"></i><b>${faNumber(byStage[k] || 0)}</b></div>`).join('')}
      <p class="crm-note" style="margin-top:.8rem">این اعداد فقط از دادهٔ واقعی همین دیتابیس محاسبه می‌شوند؛ سفارش و مشتری ساختگی در گزارش‌ها نمایش داده نمی‌شود.</p>
    </div>`
  }

  const bodyHtml = () => {
    if (S.tab === 'segments') return segmentsHtml()
    if (S.tab === 'fields') return fieldsHtml()
    if (S.tab === 'stats') return statsHtml()
    return `<div class="crm-split"><div>${leadsHtml()}</div><div>${detailHtml()}</div></div>`
  }

  const paint = () => {
    el.innerHTML = `<div class="crm-page">
      <section class="content-section panel">
        <h2 style="margin-top:0">CRM — مدیریت هوشمند مشتریان</h2>
        <p class="crm-intro">سرنخ‌های ثبت‌شده از فرم مشتری و ثبت دستی، قیف فروش، پیگیری تماس‌ها، بخش‌بندی، فیلدهای سفارشی و تحلیل چرخهٔ مشتری. اطلاعات حساس فقط برای نقش‌های مجاز (مدیر، عملیات، پشتیبانی) قابل مشاهده است.</p>
        ${canPipeline ? '' : '<p class="crm-note">نقش شما اجازهٔ تغییر مرحله و مسئول سرنخ را ندارد؛ ثبت فعالیت و یادداشت مجاز است.</p>'}
        ${tabsHtml()}
        ${S.error ? `<p class="crm-error" role="alert">${esc(S.error)}</p>` : ''}
        <div id="crmBody">${bodyHtml()}</div>
      </section>
    </div>`

    el.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', async () => {
      S.tab = btn.dataset.tab
      S.error = ''
      if (S.tab === 'segments' && S.segments === null) await loadSegments()
      if (S.tab === 'fields' && S.fields === null) await loadFields()
      if (S.tab === 'stats') await loadStats()
      paint()
    }))
    const filters = el.querySelector('#crmFilters')
    if (filters) filters.addEventListener('submit', async event => {
      event.preventDefault()
      const fd = new FormData(filters)
      S.filters = { stage: String(fd.get('stage') || ''), q: String(fd.get('q') || '').trim(), me: fd.get('me') === 'on' }
      await loadLeads()
      paint()
    })
    el.querySelectorAll('[data-open]').forEach(btn => btn.addEventListener('click', () => openLead(btn.dataset.open)))
    const closeDetail = el.querySelector('[data-close-detail]')
    if (closeDetail) closeDetail.addEventListener('click', () => { S.detail = null; paint() })
    const saveLead = el.querySelector('[data-save-lead]')
    if (saveLead) saveLead.addEventListener('click', async () => {
      try {
        const payload = {
          stage: el.querySelector('#crmStage')?.value || null,
          owner_id: el.querySelector('#crmOwner')?.value || null,
          lost_reason: el.querySelector('#crmLostReason')?.value || null,
          notes: el.querySelector('#crmNotes')?.value || null,
          next_followup_at: fromInputDT(el.querySelector('#crmNext')?.value)
        }
        await rpc(db, 'ls_crm_lead_save_060', { p_id: S.detail.lead.id, p_payload: payload })
        await openLead(S.detail.lead.id)
        await loadLeads()
        say(toast, 'تغییرات سرنخ ذخیره شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    })
    const activityForm = el.querySelector('#crmActivityForm')
    if (activityForm) activityForm.addEventListener('submit', async event => {
      event.preventDefault()
      const fd = new FormData(activityForm)
      try {
        await rpc(db, 'ls_crm_lead_activity_add_060', {
          p_lead: S.detail.lead.id, p_kind: String(fd.get('kind')), p_outcome: String(fd.get('outcome')),
          p_note: String(fd.get('note') || '') || null, p_next_action_at: fromInputDT(fd.get('next')), p_occurred_at: null
        })
        await openLead(S.detail.lead.id)
        await loadLeads()
        say(toast, 'فعالیت ثبت شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    })
    const valuesForm = el.querySelector('#crmValuesForm')
    if (valuesForm) valuesForm.addEventListener('submit', async event => {
      event.preventDefault()
      const values = {}
      new FormData(valuesForm).forEach((v, k) => { values[k] = String(v) })
      try {
        await rpc(db, 'ls_crm_lead_values_save_060', { p_lead: S.detail.lead.id, p_values: values })
        await openLead(S.detail.lead.id)
        say(toast, 'فیلدهای سفارشی ذخیره شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    })
    const segmentForm = el.querySelector('#crmSegmentForm')
    if (segmentForm) segmentForm.addEventListener('submit', async event => {
      event.preventDefault()
      const fd = new FormData(segmentForm)
      const rule = {}
      const stages = fd.getAll('stages').map(String)
      if (stages.length) rule.stages = stages
      if (num(fd.get('min_budget')) > 0) rule.min_budget = num(fd.get('min_budget'))
      if (num(fd.get('min_tonnage')) > 0) rule.min_tonnage = num(fd.get('min_tonnage'))
      if (num(fd.get('min_score')) > 0) rule.min_score = Math.min(100, Math.round(num(fd.get('min_score'))))
      try {
        await rpc(db, 'ls_crm_segment_save_060', { p_id: null, p_payload: { name: String(fd.get('name') || '').trim(), rule } })
        await loadSegments()
        S.tab = 'segments'
        paint()
        say(toast, 'بخش‌بندی ساخته شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    })
    el.querySelectorAll('[data-del-segment]').forEach(btn => btn.addEventListener('click', async () => {
      if (!await confirmDialog('حذف بخش‌بندی', 'این بخش‌بندی حذف شود؟ سرنخ‌ها حذف نمی‌شوند.', { confirmText: 'حذف' })) return
      try {
        await rpc(db, 'ls_crm_segment_delete_060', { p_id: btn.dataset.delSegment })
        await loadSegments()
        paint()
        say(toast, 'بخش‌بندی حذف شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    }))
    const fieldForm = el.querySelector('#crmFieldForm')
    if (fieldForm) fieldForm.addEventListener('submit', async event => {
      event.preventDefault()
      const fd = new FormData(fieldForm)
      try {
        await rpc(db, 'ls_crm_custom_field_save_060', {
          p_id: null,
          p_payload: {
            field_key: String(fd.get('field_key') || '').trim(), label: String(fd.get('label') || '').trim(),
            field_type: String(fd.get('field_type')), options: splitList(fd.get('options')), required: fd.get('required') === 'on'
          }
        })
        await loadFields()
        paint()
        say(toast, 'فیلد سفارشی ثبت شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    })
    el.querySelectorAll('[data-toggle-field]').forEach(btn => btn.addEventListener('click', async () => {
      const field = (S.fields || []).find(f => f.id === btn.dataset.toggleField)
      if (!field) return
      try {
        await rpc(db, 'ls_crm_custom_field_save_060', {
          p_id: field.id,
          p_payload: { label: field.label, field_type: field.type, options: field.options || [], required: field.required, active: btn.dataset.active !== 'true', sort_order: field.sort_order }
        })
        await loadFields()
        paint()
        say(toast, btn.dataset.active !== 'true' ? 'فیلد فعال شد.' : 'فیلد غیرفعال شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    }))
  }

  const initial = async () => {
    await Promise.all([loadStaff(), loadLeads(), loadStats()])
    S.segments = S.tab === 'segments' ? null : S.segments
    paint()
  }

  el.innerHTML = `<div class="crm-page"><section class="content-section panel">${loading('در حال آماده‌سازی میزکار CRM…')}</section></div>`
  initial().catch(e => { S.error = errText(e); paint() })
}

function ruleSummary(rule) {
  if (!rule || !Object.keys(rule).length) return 'همهٔ سرنخ‌ها'
  const parts = []
  if (rule.stages?.length) parts.push('مرحله: ' + rule.stages.map(s => STAGES[s] || s).join('، '))
  if (rule.min_budget) parts.push('بودجه ≥ ' + faNumber(rule.min_budget))
  if (rule.min_tonnage) parts.push('تناژ ≥ ' + faNumber(rule.min_tonnage))
  if (rule.min_score) parts.push('امتیاز ≥ ' + faNumber(rule.min_score))
  if (rule.cities?.length) parts.push('شهر: ' + rule.cities.join('، '))
  if (rule.activity_types?.length) parts.push('فعالیت: ' + rule.activity_types.join('، '))
  if (rule.purchase_timing) parts.push('زمان خرید: ' + (TIMINGS[rule.purchase_timing] || rule.purchase_timing))
  return parts.join(' · ')
}
