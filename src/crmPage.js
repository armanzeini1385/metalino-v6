import { esc, faNumber, faDate, loading, confirmDialog, toast as kitToast, errorText } from './uiKit.js'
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

const LANES = [['new', 'سرنخ جدید'], ['contacted', 'در تماس'], ['qualified', 'واجد شرایط'], ['proposal', 'ارسال پیشنهاد'], ['negotiation', 'مذاکره'], ['won', 'برنده']]
const NEXT_STAGE = { new: ['contacted', 'تماس گرفتم'], contacted: ['qualified', 'واجد شرایط'], qualified: ['proposal', 'ارسال پیشنهاد'], proposal: ['negotiation', 'مذاکره'], negotiation: ['won', 'ثبت برنده'] }
const STAGE_TONE = { new: 'warning', contacted: 'info', qualified: 'primary', proposal: 'neutral', negotiation: 'neutral', won: 'primary', lost: 'danger', archived: 'neutral' }

const ICON_PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/>',
  sparkles: '<path d="M12 3l1.8 4.6 4.7 1.4-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4L12 3Z"/><path d="m19 15 .9 2.3L22 18l-2.1.7L19 21l-.9-2.3L16 18l2.1-.7L19 15Z"/>',
  phone: '<path d="M8 3h3l1.5 4-2 1.5a12 12 0 0 0 5 5L17 11.5 21 13v3a2 2 0 0 1-2.2 2A17 17 0 0 1 6 5.2 2 2 0 0 1 8 3Z"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
  percent: '<path d="M19 5 5 19"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
  trend: '<path d="M4 17l5-5 3.5 3L20 7"/><path d="M20 12V7h-5"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.5-3 2.8-4.7 5.5-4.7s5 1.7 5.5 4.7"/><path d="M16 5.2a3 3 0 0 1 0 5.6"/><path d="M17.5 14.6c1.8.5 3 2 3.3 4.4"/>',
  pin: '<path d="M12 21s6-5.1 6-10a6 6 0 1 0-12 0c0 4.9 6 10 6 10Z"/><circle cx="12" cy="11" r="2.2"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6"/><path d="M20 4v7h-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m15 6-6 6 6 6"/>',
  calendar: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10h17"/><circle cx="16.5" cy="14.5" r="1"/>',
  building: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M9 16h2M13 16h2"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12 5 5L19 7"/>'
}
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`

const CSS = `
.crm-page{--crm-lane-w:17.5rem}
.crm-kpis{display:grid;gap:.85rem;grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:720px){.crm-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(min-width:1180px){.crm-kpis{grid-template-columns:repeat(5,minmax(0,1fr))}}
.crm-rail{display:grid;gap:.75rem;grid-template-columns:repeat(auto-fit,minmax(16rem,1fr));align-items:start;align-content:start}
@media(max-width:719px){.crm-rail{display:flex;overflow-x:auto;padding-bottom:.35rem;scroll-snap-type:x mandatory;scrollbar-width:none}.crm-rail::-webkit-scrollbar{display:none}.crm-rail>*{flex:0 0 min(17.5rem,84vw);scroll-snap-align:start}}
.crm-lane{border:1px solid rgb(var(--mt-line)/.7);border-radius:1.35rem;background:rgb(var(--mt-fg)/.02);padding:.8rem;display:flex;flex-direction:column;gap:.6rem;min-width:0}
.crm-lane-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.15rem .25rem .3rem}
.crm-lane-head b{font-size:.78rem;font-weight:800;color:rgb(var(--mt-fg))}
.crm-lane-empty{margin:.4rem 0;padding:1.6rem .5rem;text-align:center;font-size:.68rem;color:rgb(var(--mt-fg-2))}
.crm-lead{border-radius:1.05rem;border:1px solid rgb(var(--mt-line)/.7);background:rgb(var(--mt-elevated)/.92);box-shadow:inset 0 1px 0 var(--mt-inset);padding:.8rem;display:flex;flex-direction:column;gap:.4rem;transition:border-color .2s ease,transform .2s ease}
.crm-lead:hover{border-color:rgb(var(--mt-primary)/.32);transform:translateY(-1px)}
.crm-lead-top{display:flex;align-items:center;justify-content:space-between;gap:.4rem}
.crm-lead-name{font-size:.8rem;font-weight:800;color:rgb(var(--mt-fg));overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.crm-lead-sub{font-size:.66rem;color:rgb(var(--mt-fg-2));display:flex;flex-wrap:wrap;gap:.25rem .55rem;align-items:center;line-height:1.9}
.crm-lead-sub .icon{width:.78rem;height:.78rem}
.crm-lead-phone{font-size:.66rem;color:rgb(var(--mt-fg-2));direction:ltr;text-align:end}
.crm-lead-budget{font-size:.7rem;font-weight:800;color:rgb(var(--mt-fg));white-space:nowrap}
.crm-lead-foot{display:flex;align-items:center;justify-content:space-between;gap:.4rem;font-size:.62rem;color:rgb(var(--mt-fg-2))}
.crm-lead-actions{display:flex;align-items:center;gap:.35rem;margin-top:.15rem}
.crm-lead-actions .mt-btn{flex:1;min-width:0}
.crm-score{display:inline-grid;place-items:center;min-width:2rem;padding:.08rem .45rem;border-radius:999px;font-size:.64rem;font-weight:800;border:1px solid rgb(var(--mt-line));background:rgb(var(--mt-fg)/.05);color:rgb(var(--mt-fg-2));direction:ltr}
.crm-score--high{border-color:rgb(var(--mt-primary)/.32);background:rgb(var(--mt-primary)/.1);color:rgb(var(--mt-primary))}
.crm-score--mid{border-color:rgb(var(--mt-warn)/.32);background:rgb(var(--mt-warn)/.12);color:rgb(var(--mt-warn))}
.crm-filterbar select{width:auto;min-width:8.5rem;height:2.5rem;border-radius:999px;font-size:.72rem;padding:.35rem 2.1rem .35rem .85rem}
.crm-filterbar .crm-chip{height:2.5rem;padding:0 .85rem}
.crm-detail-grid{display:grid;gap:1rem}
@media(min-width:960px){.crm-detail-grid{grid-template-columns:minmax(0,1fr) minmax(0,.95fr)}}
.crm-form-grid{display:grid;gap:.75rem}
@media(min-width:640px){.crm-form-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.crm-span{grid-column:1/-1}}
.crm-field{display:grid;gap:.35rem;font-size:.7rem;font-weight:600;color:rgb(var(--mt-fg-2))}
.crm-field .mt-input,.crm-field .mt-select,.crm-field .mt-textarea{width:100%}
.crm-page .jp{width:100%}
.crm-page .jp .jp-text{font:inherit;font-size:.8rem;min-height:2.6rem;padding:.6rem .8rem;border-radius:.9rem;border:1px solid rgb(var(--mt-line));background:rgb(var(--mt-elevated));color:rgb(var(--mt-fg));outline:none}
.crm-page .jp .jp-text:focus{border-color:rgb(var(--mt-primary)/.45);box-shadow:0 0 0 3px rgb(var(--mt-primary)/.12)}
.crm-page .jp .jp-btn{min-width:2.6rem;border-radius:.9rem;border:1px solid rgb(var(--mt-line));background:rgb(var(--mt-fg)/.05);color:rgb(var(--mt-fg-2))}
.crm-page .jp .jp-btn:hover{background:rgb(var(--mt-fg)/.09)}
.crm-chips{display:flex;flex-wrap:wrap;gap:.4rem}
.crm-chip{display:inline-flex;align-items:center;gap:.35rem;padding:.3rem .7rem;border:1px solid rgb(var(--mt-line));border-radius:999px;font-size:.7rem;font-weight:600;color:rgb(var(--mt-fg-2));background:rgb(var(--mt-surface));cursor:pointer;transition:border-color .15s ease,background .15s ease,color .15s ease}
.crm-chip input{width:auto;margin:0;accent-color:rgb(var(--mt-primary))}
.crm-chip:has(input:checked){border-color:rgb(var(--mt-primary)/.42);background:rgb(var(--mt-primary)/.1);color:rgb(var(--mt-primary))}
.crm-steps{display:flex;flex-wrap:wrap;gap:.45rem;list-style:none;margin:0;padding:0}
.crm-steps li{flex:1 1 6rem;text-align:center;padding:.55rem .6rem;border-radius:.85rem;border:1px solid rgb(var(--mt-line)/.8);font-size:.7rem;font-weight:700;color:rgb(var(--mt-fg-2));background:rgb(var(--mt-fg)/.02)}
.crm-steps li.is-active{background:rgb(var(--mt-primary));border-color:transparent;color:rgb(var(--mt-on-primary));box-shadow:var(--mt-brand-shadow)}
.crm-steps li.is-done{border-color:rgb(var(--mt-primary)/.3);background:rgb(var(--mt-primary)/.09);color:rgb(var(--mt-primary))}
.crm-note{margin:0;padding:.7rem .9rem;border-radius:1rem;border:1px solid rgb(var(--mt-line)/.7);background:rgb(var(--mt-fg)/.03);font-size:.7rem;line-height:1.95;color:rgb(var(--mt-fg-2))}
.crm-error{margin:0;padding:.6rem .85rem;border-radius:.9rem;border:1px solid rgb(var(--mt-bad)/.35);background:rgb(var(--mt-bad)/.08);color:rgb(var(--mt-bad));font-size:.72rem;font-weight:600}
.crm-bar{display:grid;grid-template-columns:6rem minmax(0,1fr) 2.2rem;gap:.6rem;align-items:center;font-size:.7rem;color:rgb(var(--mt-fg-2));margin-bottom:.45rem}
.crm-bar:last-child{margin-bottom:0}
.crm-bar-track{display:block;height:.5rem;border-radius:999px;background:rgb(var(--mt-fg)/.06);overflow:hidden}
.crm-bar-fill{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,rgb(var(--mt-primary)),rgb(var(--mt-primary)/.5));transition:width .5s ease}
.crm-bar b{font-size:.7rem;color:rgb(var(--mt-fg));text-align:end}
.crm-timeline{list-style:none;margin:0;padding:0;display:grid;gap:.5rem}
.crm-timeline li{border:1px solid rgb(var(--mt-line)/.7);border-radius:1rem;padding:.65rem .8rem;font-size:.72rem;line-height:1.9;color:rgb(var(--mt-fg-2));background:rgb(var(--mt-fg)/.02)}
.crm-timeline b{color:rgb(var(--mt-fg))}
.crm-timeline small{display:block;font-size:.64rem;color:rgb(var(--mt-fg-2)/.85)}
.crm-row-btn{width:100%;text-align:start;background:transparent;border:0;border-bottom:1px solid rgb(var(--mt-line)/.55);cursor:pointer;font:inherit;color:inherit}
.crm-row-btn .mt-vendor-side{flex-wrap:nowrap}
.crm-row-btn .mt-vendor-side b{white-space:nowrap}
.crm-row-btn:last-child{border-bottom:0}
.crm-row-btn:hover{background:rgb(var(--mt-primary)/.04)}
.crm-ministat{grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:720px){.crm-ministat{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(min-width:1180px){.crm-ministat{grid-template-columns:repeat(5,minmax(0,1fr))}}
.crm-form-actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.25rem}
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
const errText = e => /دسترسی|ورود|نامعتبر|لازم|الزامی|یافت نشد|پروفایل|مرحله|دلیل|باید|شماره|تلفن|ایمیل|سرنخ|مسئول|مشتری|ثبت شده|تعلق/.test(String(e?.message || '')) ? String(e.message) : errorText(e)
const money = v => v == null ? '—' : `${faNumber(v)} ریال`
const toInputDT = iso => { if (!iso) return ''; const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
const fromInputDT = v => v ? new Date(v).toISOString() : null
const scoreClass = n => Number(n) >= 70 ? 'crm-score--high' : Number(n) >= 40 ? 'crm-score--mid' : ''
const scoreChip = n => `<span class="crm-score ${scoreClass(n)}">${faNumber(n)}</span>`
const passBadge = s => `<span class="mt-badge mt-badge--${STAGE_TONE[s] || 'neutral'}">${esc(STAGES[s] || s || 'نامشخص')}</span>`
const srcLabel = s => esc(SOURCES[s] || s || 'نامشخص')
const statNum = (v, d = 0) => Number.isFinite(Number(v)) ? Number(v) : d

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
    if (f.type === 'select') return `<select class="mt-select" ${common}><option value="">—</option>${(f.options || []).map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
    if (f.type === 'date') return jpDate('', v, { attrs: common })
    if (f.type === 'number') return `<input class="mt-input" type="number" step="any" ${common} value="${esc(v)}">`
    if (f.type === 'boolean') return `<select class="mt-select" ${common}><option value="">—</option><option value="true" ${v === 'true' ? 'selected' : ''}>بله</option><option value="false" ${v === 'false' ? 'selected' : ''}>خیر</option></select>`
    return `<input class="mt-input" type="text" maxlength="200" ${common} value="${esc(v)}">`
  }

  const stepHtml = () => {
    if (model.step === 1) return `
      <div class="crm-form-grid">
        <label class="crm-field">نام و نام خانوادگی<input class="mt-input" data-field="full_name" maxlength="120" required value="${esc(draft.full_name)}" autocomplete="name"></label>
        <label class="crm-field">شماره تماس<input class="mt-input" data-field="phone" inputmode="tel" maxlength="20" required value="${esc(draft.phone)}" placeholder="۰۹۱۲…"><small>شماره با پیش‌شمارهٔ کشور یا موبایل؛ ارقام فارسی هم پذیرفته می‌شود.</small></label>
        <label class="crm-field">ایمیل<input class="mt-input" data-field="email" type="email" maxlength="120" value="${esc(draft.email)}" autocomplete="email"></label>
        <label class="crm-field">کشور<input class="mt-input" data-field="country" maxlength="80" value="${esc(draft.country)}" placeholder="ایران"></label>
        <label class="crm-field">${draft.country.trim() === 'ایران' ? 'شهر' : 'شهر / منطقه'}<input class="mt-input" data-field="city" maxlength="80" value="${esc(draft.city)}" placeholder="مثلاً تهران"></label>
        <label class="crm-field crm-span">نوع فعالیت<select class="mt-select" data-field="activity_type" data-rerender required>
          <option value="">انتخاب کنید</option>${ACTIVITIES.map(a => `<option ${draft.activity_type === a ? 'selected' : ''}>${a}</option>`).join('')}
        </select><small>با انتخاب «شخصی»، بخش کسب‌وکار در قدم بعد ساده‌تر نمایش داده می‌شود.</small></label>
      </div>`
    if (model.step === 2) return `
      <div class="crm-form-grid">
        <label class="crm-field">نوع کسب‌وکار<select class="mt-select" data-field="business_type" data-rerender ${isPersonal() ? '' : 'required'}>
          <option value="">انتخاب کنید</option>${BUSINESS_TYPES.map(b => `<option ${draft.business_type === b ? 'selected' : ''}>${b}</option>`).join('')}
        </select>${isPersonal() ? '<small>برای خرید شخصی، این فیلد اختیاری است.</small>' : ''}</label>
        <label class="crm-field">نوع پروژه<select class="mt-select" data-field="project_type" required>
          <option value="">انتخاب کنید</option>${PROJECT_TYPES.map(p => `<option ${draft.project_type === p ? 'selected' : ''}>${p}</option>`).join('')}
        </select></label>
        ${isPersonal() ? '' : `<label class="crm-field">حجم خرید احتمالی<input class="mt-input" data-field="purchase_volume" maxlength="80" value="${esc(draft.purchase_volume)}" placeholder="مثلاً ۲۰ تن در ماه"></label>`}
        <p class="crm-note crm-span">این پاسخ‌ها فقط برای ارائهٔ پیشنهاد دقیق‌تر و پیگیری بهتر استفاده می‌شوند؛ هر زمان قابل ویرایش‌اند.</p>
      </div>`
    if (model.step === 3) return `
      <div class="crm-form-grid">
        <div class="crm-span">
          <span class="mt-label">محصولات موردنیاز</span>
          <div class="crm-chips">${PRODUCTS.map(p => `<label class="crm-chip"><input type="checkbox" data-product value="${p}" ${draft.needed_products.includes(p) ? 'checked' : ''}>${p}</label>`).join('')}</div>
        </div>
        <label class="crm-field" id="crmTonnageWrap" ${draft.needed_products.length ? '' : 'hidden'}>تناژ موردنیاز (تن)<input class="mt-input" data-field="tonnage" inputmode="decimal" maxlength="10" value="${esc(draft.tonnage)}"><small>پس از انتخاب محصول نمایش داده می‌شود.</small></label>
        <label class="crm-field">زمان احتمالی خرید<select class="mt-select" data-field="purchase_timing">${Object.entries(TIMINGS).map(([k, v]) => `<option value="${k}" ${draft.purchase_timing === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="crm-field">محل تحویل<input class="mt-input" data-field="delivery_location" maxlength="120" value="${esc(draft.delivery_location)}" placeholder="شهر یا کارگاه"></label>
        <label class="crm-field">بودجهٔ تقریبی (ریال)<input class="mt-input" data-field="budget" inputmode="numeric" maxlength="15" value="${esc(draft.budget)}" placeholder="مثلاً ۶۰۰۰۰۰۰۰۰"><small>اختیاری؛ برای اولویت‌بندی پیشنهاد استفاده می‌شود.</small></label>
      </div>`
    return `
      <div class="crm-form-grid">
        ${isPersonal() ? '' : `<label class="crm-field">نوع همکاری موردنظر<select class="mt-select" data-field="cooperation_type">
          <option value="">انتخاب کنید</option>${COOPS.map(c => `<option ${draft.cooperation_type === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select></label>`}
        <label class="crm-field">روش ارتباط ترجیحی<select class="mt-select" data-field="preferred_contact" required>
          <option value="">انتخاب کنید</option>${Object.entries(CONTACTS).map(([k, v]) => `<option value="${k}" ${draft.preferred_contact === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select></label>
        <label class="crm-field crm-span">توضیح تکمیلی<textarea class="mt-textarea" data-field="notes" maxlength="1500" rows="3">${esc(draft.notes)}</textarea></label>
        ${model.fields.map(f => `<label class="crm-field">${esc(f.label)}${f.required ? ' *' : ''}${customControl(f, draft.custom[f.key])}</label>`).join('')}
        <p class="crm-note crm-span">اطلاعات این فرم در CRM متالینو ذخیره می‌شود و تنها برای نقش‌های مجاز فروش و پشتیبانی قابل مشاهده است.</p>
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
    el.innerHTML = `<div class="mt-page crm-page">
      <header class="mt-pagehead">
        <div>
          <span class="mt-eyebrow">پروفایل خرید</span>
          <h1>پروفایل خرید و همکاری</h1>
          <p>این فرم چندمرحله‌ای هوشمند است؛ بر اساس پاسخ‌های شما سؤال‌های مرتبط نمایش داده می‌شوند تا تیم فروش پیشنهاد دقیق‌تری آماده کند و پیگیری‌ها منظم انجام شود.</p>
        </div>
        <div class="mt-pagehead-actions">
          ${lead ? `<span class="mt-badge mt-badge--neutral">${icon('calendar')} آخرین به‌روزرسانی: ${esc(faDate(lead.updated_at))}</span>` : ''}
          ${lead ? passBadge(lead.stage) : ''}
        </div>
      </header>
      <section class="mt-surface mt-panel">
        <ol class="crm-steps">${[1, 2, 3, 4].map(n => `<li class="${step === n ? 'is-active' : step > n ? 'is-done' : ''}">${['مشخصات', 'کسب‌وکار', 'نیاز خرید', 'همکاری'][n - 1]}</li>`).join('')}</ol>
        ${model.done && model.step === 1 ? `<p class="crm-note" role="status">${icon('check')} پروفایل شما ثبت شده است. با «به‌روزرسانی پروفایل» می‌توانید پاسخ‌ها را به‌روز کنید.</p>` : ''}
        <form id="crmWizardForm" novalidate>
          ${stepHtml()}
          <p class="crm-error" id="crmWizardMsg" role="alert" ${model.error ? '' : 'hidden'}>${esc(model.error)}</p>
          <div class="crm-form-actions">
            ${step > 1 ? '<button class="mt-btn mt-btn--outline" type="button" data-prev>قدم قبل</button>' : (model.done ? '' : '<a class="mt-btn mt-btn--ghost" href="#/customer">بعداً تکمیل می‌کنم</a>')}
            ${step < 4 ? '<button class="mt-btn mt-btn--primary" type="submit">قدم بعد</button>' : `<button class="mt-btn mt-btn--primary" type="submit">${model.done ? 'به‌روزرسانی پروفایل' : 'ثبت نهایی'}</button>`}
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

  el.innerHTML = `<div class="mt-page crm-page"><section class="mt-surface mt-panel">${loading('در حال دریافت پروفایل خرید…')}</section></div>`
  load().then(paint).catch(() => { model.error = 'دریافت پروفایل انجام نشد؛ دوباره تلاش کنید.'; paint() })
}

/* ---------------- staff workspace ---------------- */

export function mountCrmAdmin(db, user, el, role, { toast } = {}) {
  if (!el) return
  ensureStyles()
  const isAdmin = role === 'admin' || role === 'super_admin'
  const isSales = ['marketer', 'sales_agent', 'sales_manager'].includes(role)
  const canPipeline = isAdmin || role === 'operations' || isSales
  const canReassign = isAdmin || role === 'operations' || role === 'sales_manager'
  const canConfig = isAdmin || role === 'operations'
  const canCreate = canPipeline
  const S = {
    tab: 'leads', view: 'board', creating: false,
    filters: { stage: '', q: '', me: false, source: '', city: '', owner: '' },
    leads: null, detail: null, staff: [], segments: null, fields: null, stats: null, busy: false, error: ''
  }

  const staffName = id => {
    if (!id) return 'بدون مسئول'
    const hit = (S.staff || []).find(s => s.id === id)
    return hit?.full_name || 'کارشناس'
  }
  const leadById = id => (Array.isArray(S.leads) ? S.leads.find(l => l.id === id) : null)

  const loadLeads = async () => {
    S.busy = true
    try {
      S.leads = await rpc(db, 'ls_crm_leads_list_060', { p_filters: { stage: S.filters.stage || null, q: S.filters.q || null, owner: S.filters.me ? 'me' : null } })
      if (!Array.isArray(S.leads)) S.leads = []
      try { localStorage.setItem('metalino.roleOps.leads', JSON.stringify(S.leads.map(l => ({ id: l.id, company: l.company || l.full_name || l.name || '', name: l.full_name || l.name || '', city: l.city || '', volume: l.volume || l.estimated_tonnage || l.tonnage || 0, source: l.source || '', stage: l.stage || '', phone: l.phone || l.mobile || '' })))) } catch { /* ignore */ }
      S.error = ''
    } catch (e) { S.leads = []; S.error = errText(e) } finally { S.busy = false }
  }
  const loadStaff = async () => { try { const r = await rpc(db, 'ls_crm_staff_list_060'); S.staff = Array.isArray(r) ? r : [] } catch { S.staff = [] } }
  const loadSegments = async () => { try { const r = await rpc(db, 'ls_crm_segments_list_060'); S.segments = Array.isArray(r) ? r : [] } catch { S.segments = [] } }
  const loadFields = async () => { try { const r = await rpc(db, 'ls_crm_custom_fields_list_060'); S.fields = Array.isArray(r) ? r : [] } catch { S.fields = [] } }
  const loadStats = async () => {
    try { const r = await rpc(db, 'ls_crm_stats_060'); S.stats = r && typeof r === 'object' && !Array.isArray(r) ? r : null } catch { S.stats = null }
  }
  const openLead = async id => {
    try {
      S.detail = await rpc(db, 'ls_crm_lead_detail_060', { p_id: id })
      paint()
      el.querySelector('#crmDetail')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (e) { say(toast, errText(e), 'error') }
  }

  const filteredLeads = () => {
    const needle = S.filters.q.trim().toLowerCase()
    return (Array.isArray(S.leads) ? S.leads : []).filter(l => {
      if (S.filters.stage && l.stage !== S.filters.stage) return false
      if (S.filters.source && (l.source || '') !== S.filters.source) return false
      if (S.filters.city && (l.city || '') !== S.filters.city) return false
      if (S.filters.owner && (l.owner_id || '') !== S.filters.owner) return false
      if (S.filters.me && l.owner_id !== user?.id) return false
      if (needle && !`${l.full_name || ''} ${l.phone || ''} ${l.city || ''} ${l.email || ''} ${l.project_type || ''}`.toLowerCase().includes(needle)) return false
      return true
    })
  }
  const cities = () => [...new Set((S.leads || []).map(l => l.city).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'fa'))
  const sources = () => [...new Set((S.leads || []).map(l => l.source).filter(Boolean))]

  const kpiHtml = () => {
    const s = S.stats || {}
    const by = s.by_stage || {}
    const cards = [
      { label: 'سرنخ جدید', value: faNumber(statNum(by.new)), hint: 'در انتظار تماس اول', icon: 'sparkles', tone: 'warning' },
      { label: 'در تماس', value: faNumber(statNum(by.contacted)), hint: 'منتظر پیشنهاد قیمت', icon: 'phone', tone: 'steel' },
      { label: 'واجد شرایط', value: faNumber(statNum(by.qualified)), hint: 'آمادهٔ تبدیل به استعلام', icon: 'target', tone: '' },
      { label: 'نرخ تبدیل', value: `${faNumber(statNum(s.conversion_rate))}٪`, hint: `${faNumber(statNum(s.won))} سرنخ برنده از ${faNumber(statNum(s.total))}`, icon: 'percent', tone: 'deep' },
      { label: 'میانگین امتیاز', value: faNumber(statNum(s.avg_score)), hint: `${faNumber(statNum(s.followups_due))} پیگیری سررسیدشده`, icon: 'trend', tone: '' }
    ]
    return `<div class="crm-kpis">${cards.map(c => `<article class="mt-surface mt-stat mt-lift">
      <div class="mt-stat-top"><span class="mt-stat-label">${c.label}</span><span class="mt-stat-icon${c.tone ? ` mt-stat-icon--${c.tone}` : ''}">${icon(c.icon)}</span></div>
      <b class="mt-stat-value mt-num">${c.value}</b><span class="mt-stat-hint">${c.hint}</span>
    </article>`).join('')}</div>`
  }

  const filtersHtml = () => `<div class="mt-surface mt-panel mt-filterbar crm-filterbar">
    <form id="crmFilterForm" class="mt-head-tools" style="flex:1 1 auto;min-width:0;margin:0">
      <label class="mt-searchbox">${icon('search')}<input type="search" name="q" maxlength="80" value="${esc(S.filters.q)}" placeholder="نام، شرکت، موضوع، شهر…" aria-label="جست‌وجوی سرنخ"></label>
      <select class="mt-select" name="stage" aria-label="مرحله"><option value="">همهٔ مراحل</option>${Object.entries(STAGES).map(([k, v]) => `<option value="${k}" ${S.filters.stage === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select class="mt-select" name="source" aria-label="منبع"><option value="">همهٔ منابع</option>${sources().map(s => `<option value="${esc(s)}" ${S.filters.source === s ? 'selected' : ''}>${srcLabel(s)}</option>`).join('')}</select>
      <select class="mt-select" name="city" aria-label="شهر"><option value="">همهٔ شهرها</option>${cities().map(c => `<option value="${esc(c)}" ${S.filters.city === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select class="mt-select" name="owner" aria-label="مسئول"><option value="">همهٔ کارشناسان</option>${(S.staff || []).map(st => `<option value="${esc(st.id)}" ${S.filters.owner === st.id ? 'selected' : ''}>${esc(st.full_name || 'کارشناس')}</option>`).join('')}</select>
      <label class="crm-chip"><input type="checkbox" name="me" ${S.filters.me ? 'checked' : ''}> فقط سرنخ‌های من</label>
      <button class="mt-btn mt-btn--primary mt-btn--sm" type="submit">${icon('check')} اعمال</button>
    </form>
  </div>`

  const leadCard = (l, lane) => {
    const next = NEXT_STAGE[lane]
    const activity = l.activity_count ? `${faNumber(l.activity_count)} فعالیت` : 'بدون فعالیت'
    return `<article class="crm-lead">
      <div class="crm-lead-top"><span class="crm-lead-name" title="${esc(l.full_name)}">${esc(l.full_name || 'سرنخ بدون نام')}</span>${scoreChip(l.score)}</div>
      <div class="crm-lead-sub"><span class="mt-badge mt-badge--neutral">${srcLabel(l.source)}</span><span>${icon('pin')} ${esc(l.city || 'شهر نامشخص')}</span></div>
      <p class="crm-lead-sub" style="margin:0">${esc(l.project_type || l.activity_type || 'نیاز ثبت نشده')}</p>
      <p class="crm-lead-phone" style="margin:0">${esc(l.phone || '—')}</p>
      <div class="crm-lead-foot"><span>${esc(staffName(l.owner_id))}</span><span>${esc(faDate(l.created_at))}</span></div>
      <div class="crm-lead-foot"><b class="crm-lead-budget">${l.budget != null ? money(l.budget) : 'بودجه نامشخص'}</b><span>${activity}</span></div>
      <div class="crm-lead-actions">
        <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-open="${esc(l.id)}">جزئیات</button>
        ${canPipeline && next ? `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-advance="${esc(l.id)}" data-next="${next[0]}">${next[1]} ${icon('chevron')}</button>` : ''}
      </div>
    </article>`
  }

  const boardHtml = rows => {
    if (!rows.length) return `<div class="mt-empty" style="padding:2.4rem 1rem"><b>سرنخی با این فیلترها نیست</b><span>فرم تماس وب‌سایت و استعلام‌های قیمت به این فهرست می‌ریزند.</span></div>`
    return `<div class="crm-rail">${LANES.map(([key, label]) => {
      const items = rows.filter(l => l.stage === key)
      return `<div class="crm-lane">
        <div class="crm-lane-head"><b>${label}</b><span class="mt-badge mt-badge--${STAGE_TONE[key] || 'neutral'}">${faNumber(items.length)}</span></div>
        ${items.length ? items.map(l => leadCard(l, key)).join('') : '<p class="crm-lane-empty">سرنخی در این مرحله نیست</p>'}
      </div>`
    }).join('')}</div>`
  }

  const tableHtml = rows => {
    if (!rows.length) return `<div class="mt-empty" style="padding:2.4rem 1rem"><b>سرنخی با این فیلترها نیست</b><span>عبارت جست‌وجو یا فیلترها را تغییر دهید.</span></div>`
    return `<div class="mt-table-wrap"><table class="mt-table" style="min-width:52rem">
      <thead><tr><th>سرنخ</th><th>شهر</th><th>منبع</th><th>مسئول</th><th>بودجه</th><th>پیگیری بعدی</th><th>مرحله</th><th></th></tr></thead>
      <tbody>${rows.map(l => `<tr>
        <td><b>${esc(l.full_name || 'سرنخ بدون نام')} ${scoreChip(l.score)}</b><small>${esc(l.phone || '—')}</small></td>
        <td>${esc(l.city || '—')}</td>
        <td>${srcLabel(l.source)}</td>
        <td>${esc(staffName(l.owner_id))}</td>
        <td>${l.budget != null ? money(l.budget) : '—'}</td>
        <td>${l.next_followup_at ? esc(faDate(l.next_followup_at)) : '<span class="mt-badge mt-badge--neutral">تعیین نشده</span>'}</td>
        <td>${passBadge(l.stage)}</td>
        <td><button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-open="${esc(l.id)}">جزئیات</button></td>
      </tr>`).join('')}</tbody>
    </table></div>`
  }

  const pipelineHtml = () => {
    if (S.leads === null) return `<section class="mt-surface mt-panel">${loading('در حال دریافت سرنخ‌ها…')}</section>`
    const rows = filteredLeads()
    return `<section class="mt-surface mt-panel" id="crmPipeline">
      <div class="mt-panel-head">
        <div><h2>صف تبدیل سرنخ</h2><p>${canPipeline ? 'با دکمه‌های هر کارت، سرنخ را به مرحلهٔ بعد ببرید یا جزئیات را باز کنید.' : 'نمای خواندنی — تغییر مرحله و مسئول نیازمند دسترسی عملیات است.'}</p></div>
        <div class="mt-head-tools"><span class="mt-badge mt-badge--neutral">${icon('users')} ${faNumber(rows.length)} سرنخ</span>${!canPipeline ? '<span class="mt-badge mt-badge--warning">فقط مشاهده</span>' : ''}</div>
      </div>
      ${filtersHtml()}
      ${S.error ? `<p class="crm-error" role="alert">${esc(S.error)}</p>` : ''}
      <div id="crmViewBody">${S.view === 'table' ? tableHtml(rows) : boardHtml(rows)}</div>
    </section>`
  }

  const detailHtml = () => {
    if (!S.detail) return ''
    const l = S.detail.lead || {}
    const act = Array.isArray(S.detail.activities) ? S.detail.activities : []
    const orders = Array.isArray(S.detail.orders) ? S.detail.orders : []
    const stats = S.detail.customer_stats
    const stageOpts = Object.entries(STAGES).map(([k, v]) => `<option value="${k}" ${l.stage === k ? 'selected' : ''}>${v}</option>`).join('')
    const ownerOpts = `<option value="">بدون مسئول</option>${(S.staff || []).map(st => `<option value="${esc(st.id)}" ${l.owner_id === st.id ? 'selected' : ''}>${esc(st.full_name || 'کارشناس')} (${esc(st.role)})</option>`).join('')}`
    return `<section class="mt-surface mt-panel" id="crmDetail">
      <div class="mt-panel-head">
        <div>
          <h2 style="display:flex;align-items:center;gap:.5rem;flex-wrap:wrap">${esc(l.full_name || 'سرنخ بدون نام')} ${scoreChip(l.score)} ${passBadge(l.stage)}</h2>
          <p>تلفن: ${esc(l.phone || '—')} · ایمیل: ${esc(l.email || '—')} · ${esc(l.country || '')} ${esc(l.city || '')}</p>
        </div>
        <div class="mt-head-tools">
          ${l.customer_id ? '<span class="mt-badge mt-badge--primary">حساب ثبت‌نام‌شده</span>' : '<span class="mt-badge mt-badge--neutral">بدون حساب</span>'}
          <button class="mt-icon-btn" type="button" data-close-detail aria-label="بستن جزئیات">${icon('close')}</button>
        </div>
      </div>
      <div class="crm-lead-sub" style="font-size:.7rem;gap:.35rem .9rem">
        <span>${icon('building')} منبع: ${srcLabel(l.source)}</span>
        <span>${icon('calendar')} ثبت: ${esc(faDate(l.created_at))}</span>
        ${stats ? `<span>${icon('wallet')} ${faNumber(stats.order_count)} سفارش · ${money(stats.lifetime_value)}</span>` : ''}
        ${l.activity_count ? `<span>${icon('check')} ${faNumber(l.activity_count)} فعالیت ثبت‌شده</span>` : ''}
      </div>
      <div class="crm-detail-grid">
        <div class="mt-soft" style="padding:1rem;display:flex;flex-direction:column;gap:.75rem">
          <div class="mt-panel-head"><div><h2 style="font-size:.9rem">ویرایش سرنخ</h2><p>مرحله، مسئول و پیگیری بعدی</p></div></div>
          <div class="crm-form-grid">
            <label class="crm-field">مرحلهٔ قیف<select class="mt-select" id="crmStage" ${canPipeline ? '' : 'disabled'}>${stageOpts}</select></label>
            <label class="crm-field">مسئول پیگیری<select class="mt-select" id="crmOwner" ${canReassign ? '' : 'disabled'}>${ownerOpts}</select></label>
            <label class="crm-field">پیگیری بعدی${jpDateTime('crmNext', toInputDT(l.next_followup_at))}</label>
            <label class="crm-field">دلیل از دست رفتن<input class="mt-input" id="crmLostReason" maxlength="300" value="${esc(l.lost_reason || '')}" placeholder="در صورت ثبت مرحلهٔ «از دست رفته» الزامی است"></label>
            <label class="crm-field crm-span">یادداشت داخلی<textarea class="mt-textarea" id="crmNotes" rows="2" maxlength="2000">${esc(l.notes || '')}</textarea></label>
          </div>
          <div class="crm-form-actions"><button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-save-lead>${icon('check')} ذخیرهٔ تغییرات</button></div>
        </div>
        <div class="mt-soft" style="padding:1rem;display:flex;flex-direction:column;gap:.75rem">
          <div class="mt-panel-head"><div><h2 style="font-size:.9rem">ثبت تماس یا یادداشت</h2><p>هر تماس بلافاصله در تاریخچه می‌نشیند</p></div></div>
          <form id="crmActivityForm" class="crm-form-grid">
            <label class="crm-field">نوع<select class="mt-select" name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
            <label class="crm-field">نتیجه<select class="mt-select" name="outcome">${Object.entries(OUTCOMES).map(([k, v]) => `<option value="${k}" ${k === 'answered' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
            <label class="crm-field">تماس بعدی${jpDateTime('', '', { name: 'next' })}</label>
            <label class="crm-field crm-span">یادداشت<textarea class="mt-textarea" name="note" rows="2" maxlength="1000"></textarea></label>
            <div class="crm-form-actions crm-span"><button class="mt-btn mt-btn--outline mt-btn--sm" type="submit">${icon('plus')} ثبت فعالیت</button></div>
          </form>
        </div>
      </div>
      ${Array.isArray(S.detail.custom_fields) && S.detail.custom_fields.some(f => f.active) ? `<form id="crmValuesForm" class="crm-form-grid">
        ${S.detail.custom_fields.filter(f => f.active).map(f => `<label class="crm-field">${esc(f.label)}${f.required ? ' *' : ''}${f.type === 'select' ? `<select class="mt-select" name="${esc(f.key)}"><option value=""></option>${(f.options || []).map(o => `<option ${o === f.value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : f.type === 'date' ? jpDate('', f.value == null ? '' : f.value, { name: f.key }) : `<input class="mt-input" name="${esc(f.key)}" value="${esc(f.value == null ? '' : f.value)}" ${f.type === 'number' ? 'inputmode="decimal"' : 'maxlength="200"'}>`}</label>`).join('')}
        <div class="crm-form-actions crm-span"><button class="mt-btn mt-btn--outline mt-btn--sm" type="submit">ذخیرهٔ فیلدهای سفارشی</button></div>
      </form>` : ''}
      <div>
        <div class="mt-panel-head" style="margin-bottom:.6rem"><div><h2 style="font-size:.9rem">تاریخچهٔ فعالیت (${faNumber(act.length)})</h2></div></div>
        ${act.length ? `<ul class="crm-timeline">${act.map(a => `<li><b>${esc(KINDS[a.kind] || a.kind)}</b> · ${esc(OUTCOMES[a.outcome] || a.outcome)} · ${esc(faDate(a.occurred_at))}${a.actor_name ? ` · ${esc(a.actor_name)}` : ''}${a.note ? `<br>${esc(a.note)}` : ''}${a.next_action_at ? `<small>اقدام بعدی: ${esc(faDate(a.next_action_at))}</small>` : ''}</li>`).join('')}</ul>` : '<p class="crm-note">هنوز فعالیتی ثبت نشده است.</p>'}
      </div>
      <div>
        <div class="mt-panel-head" style="margin-bottom:.6rem"><div><h2 style="font-size:.9rem">تاریخچهٔ خرید</h2></div></div>
        ${orders.length ? `<div class="mt-table-wrap"><table class="mt-table"><thead><tr><th>شماره</th><th>وضعیت</th><th>مبلغ</th><th>تاریخ</th></tr></thead><tbody>${orders.map(o => `<tr><td><b>${esc(o.order_number || '—')}</b></td><td>${esc(o.status)}</td><td>${money(o.total_amount)}</td><td>${esc(faDate(o.created_at))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="crm-note">برای این سرنخ سفارشی ثبت نشده است.</p>'}
      </div>
    </section>`
  }

  const insightCardsHtml = () => {
    const all = Array.isArray(S.leads) ? S.leads : []
    const open = all.filter(l => l.stage === 'proposal' || l.stage === 'negotiation').sort((a, b) => statNum(b.budget) - statNum(a.budget)).slice(0, 5)
    const keys = all.filter(l => l.stage === 'won').sort((a, b) => statNum(b.budget) - statNum(a.budget)).slice(0, 5)
    const rows = (list, empty) => list.length ? list.map(l => `<button class="mt-vendor crm-row-btn" type="button" data-open="${esc(l.id)}">
        <span class="mt-vendor-main"><b>${esc(l.full_name || 'سرنخ بدون نام')}</b><small>${esc(l.city || 'شهر نامشخص')} · ${esc(staffName(l.owner_id))}</small></span>
        <span class="mt-vendor-side"><b style="font-size:.72rem">${l.budget != null ? money(l.budget) : '—'}</b>${passBadge(l.stage)}</span>
      </button>`).join('') : `<p class="crm-note">${empty}</p>`
    return `<div class="mt-grid mt-grid--even">
      <section class="mt-surface mt-panel">
        <div class="mt-panel-head"><div><h2>فرصت‌های باز</h2><p>سرنخ‌های مرحلهٔ پیشنهاد و مذاکره، مرتب بر پایهٔ بودجه</p></div><span class="mt-badge mt-badge--warning">${faNumber(open.length)}</span></div>
        <div class="mt-vendor-list">${rows(open, 'در حال حاضر سرنخی در مرحلهٔ پیشنهاد یا مذاکره نیست.')}</div>
      </section>
      <section class="mt-surface mt-panel">
        <div class="mt-panel-head"><div><h2>حساب‌های کلیدی</h2><p>سرنخ‌های برنده با بیشترین بودجهٔ ثبت‌شده</p></div><span class="mt-badge mt-badge--primary">${faNumber(keys.length)}</span></div>
        <div class="mt-vendor-list">${rows(keys, 'هنوز سرنخی به مرحلهٔ برنده نرسیده است.')}</div>
      </section>
    </div>`
  }

  const segmentsHtml = () => {
    if (S.segments === null) return `<section class="mt-surface mt-panel">${loading('در حال دریافت بخش‌بندی‌ها…')}</section>`
    const rows = Array.isArray(S.segments) ? S.segments : []
    return `<div class="mt-grid mt-grid--even">
      <section class="mt-surface mt-panel">
        <div class="mt-panel-head"><div><h2>بخش‌بندی‌های موجود</h2><p>گروه‌های سرنخ بر پایهٔ قواعد ذخیره‌شده</p></div><span class="mt-badge mt-badge--primary">${faNumber(rows.length)}</span></div>
        <div class="mt-vendor-list">${rows.length ? rows.map(s => `<div class="mt-vendor">
          <div class="mt-vendor-main"><b>${esc(s.name)}</b><small>${faNumber(s.member_count)} سرنخ مطابق · ${esc(ruleSummary(s.rule))}</small></div>
          ${isAdmin ? `<span class="mt-vendor-side"><button class="mt-btn mt-btn--danger mt-btn--sm" type="button" data-del-segment="${esc(s.id)}">حذف</button></span>` : ''}
        </div>`).join('') : '<p class="crm-note">هنوز بخش‌بندی تعریف نشده است.</p>'}</div>
      </section>
      ${canConfig ? `<form class="mt-surface mt-panel" id="crmSegmentForm">
        <div class="mt-panel-head"><div><h2>بخش‌بندی جدید</h2><p>قواعد را انتخاب کنید و گروه را بسازید</p></div></div>
        <label class="crm-field">نام بخش‌بندی<input class="mt-input" name="name" maxlength="80" required placeholder="مثلاً خریداران عمده"></label>
        <div class="crm-chips">${Object.entries(STAGES).map(([k, v]) => `<label class="crm-chip"><input type="checkbox" name="stages" value="${k}">${v}</label>`).join('')}</div>
        <div class="crm-form-grid">
          <label class="crm-field">حداقل بودجه (ریال)<input class="mt-input" name="min_budget" inputmode="numeric" maxlength="15"></label>
          <label class="crm-field">حداقل تناژ (تن)<input class="mt-input" name="min_tonnage" inputmode="decimal" maxlength="10"></label>
          <label class="crm-field">حداقل امتیاز<input class="mt-input" name="min_score" inputmode="numeric" maxlength="3" placeholder="۰ تا ۱۰۰"></label>
        </div>
        <div class="crm-form-actions"><button class="mt-btn mt-btn--primary mt-btn--sm" type="submit">${icon('plus')} ساخت بخش‌بندی</button></div>
      </form>` : ''}
    </div>`
  }

  const fieldsHtml = () => {
    if (S.fields === null) return `<section class="mt-surface mt-panel">${loading('در حال دریافت فیلدها…')}</section>`
    const rows = Array.isArray(S.fields) ? S.fields : []
    return `<div class="mt-grid mt-grid--even">
      <section class="mt-surface mt-panel">
        <div class="mt-panel-head"><div><h2>فیلدهای تعریف‌شده</h2><p>فیلدهای سفارشی فرم پروفایل مشتری</p></div><span class="mt-badge mt-badge--primary">${faNumber(rows.length)}</span></div>
        <div class="mt-vendor-list">${rows.length ? rows.map(f => `<div class="mt-vendor">
          <div class="mt-vendor-main"><b>${esc(f.label)}</b><small>کلید: ${esc(f.key)}${f.required ? ' · الزامی' : ''} · ${f.active ? 'فعال' : 'غیرفعال'}</small></div>
          <span class="mt-vendor-side"><span class="mt-badge mt-badge--neutral">${esc(FIELD_TYPES[f.type] || f.type)}</span>${isAdmin ? `<button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-toggle-field="${esc(f.id)}" data-active="${f.active}">${f.active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}</button>` : ''}</span>
        </div>`).join('') : '<p class="crm-note">هنوز فیلد سفارشی تعریف نشده است.</p>'}</div>
      </section>
      ${isAdmin ? `<form class="mt-surface mt-panel" id="crmFieldForm">
        <div class="mt-panel-head"><div><h2>فیلد سفارشی جدید</h2><p>در فرم پروفایل مشتری نمایش داده می‌شود</p></div></div>
        <div class="crm-form-grid">
          <label class="crm-field">کلید (لاتین کوچک)<input class="mt-input" name="field_key" maxlength="40" required pattern="[a-z][a-z0-9_]{1,40}" placeholder="industry_code"></label>
          <label class="crm-field">برچسب<input class="mt-input" name="label" maxlength="80" required placeholder="کد صنعت"></label>
          <label class="crm-field">نوع<select class="mt-select" name="field_type">${Object.entries(FIELD_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
          <label class="crm-field">گزینه‌ها (برای نوع انتخابی، با ویرگول)<input class="mt-input" name="options" maxlength="400" placeholder="A1، B2"></label>
        </div>
        <label class="crm-chip" style="justify-self:start"><input type="checkbox" name="required"> اجباری در فرم مشتری</label>
        <div class="crm-form-actions"><button class="mt-btn mt-btn--primary mt-btn--sm" type="submit">${icon('plus')} ثبت فیلد</button></div>
      </form>` : ''}
    </div>`
  }

  const statsHtml = () => {
    if (S.stats === null) return `<section class="mt-surface mt-panel">${loading('در حال محاسبهٔ شاخص‌ها…')}</section>`
    const s = S.stats
    const by = s.by_stage || {}
    const max = Math.max(1, ...Object.values(by).map(Number))
    const minis = [
      ['کل سرنخ‌ها', faNumber(statNum(s.total))],
      ['تبدیل‌شده به مشتری', faNumber(statNum(s.won))],
      ['نرخ تبدیل', `${faNumber(statNum(s.conversion_rate))}٪`],
      ['میانگین امتیاز', faNumber(statNum(s.avg_score))],
      ['سرنخ ۳۰ روز اخیر', faNumber(statNum(s.new_30d))],
      ['پیگیری سررسیدشده', faNumber(statNum(s.followups_due))],
      ['ارزش سرنخ‌های باز', money(s.open_value)],
      ['بودجهٔ سرنخ‌های برنده', money(s.won_value)],
      ['ارزش سفارش‌های متصل', money(s.orders_value)],
      ['سفارش متصل به سرنخ', faNumber(statNum(s.orders_linked))]
    ]
    return `<section class="mt-surface mt-panel">
      <div class="mt-panel-head"><div><h2>تحلیل چرخهٔ مشتری</h2><p>شاخص‌های قیف فروش بر پایهٔ دادهٔ همین حساب</p></div><span class="mt-badge mt-badge--neutral">${icon('trend')} لحظه‌ای</span></div>
      <div class="mt-ministat crm-ministat">${minis.map(([label, value]) => `<div class="mt-mini"><span>${label}</span><b>${value}</b></div>`).join('')}</div>
      <div>
        <div class="mt-panel-head" style="margin-bottom:.7rem"><div><h2 style="font-size:.9rem">قیف فروش</h2><p>توزیع سرنخ‌ها در مراحل</p></div></div>
        ${Object.keys(STAGES).map(k => `<div class="crm-bar"><span>${STAGES[k]}</span><span class="crm-bar-track"><span class="crm-bar-fill" style="width:${Math.round(100 * statNum(by[k]) / max)}%"></span></span><b>${faNumber(statNum(by[k]))}</b></div>`).join('')}
      </div>
      <p class="crm-note">این اعداد فقط از دادهٔ واقعی همین دیتابیس محاسبه می‌شوند؛ سفارش و مشتری ساختگی در گزارش‌ها نمایش داده نمی‌شود.</p>
    </section>`
  }

  const newLeadHtml = () => `<section class="mt-surface mt-panel" id="crmNewLead">
    <div class="mt-panel-head">
      <div><h2>ثبت سرنخ جدید</h2><p>پروندهٔ اولیهٔ مشتری با شمارهٔ تماس؛ تلفن تکراری پذیرفته نمی‌شود.</p></div>
      <button class="mt-icon-btn" type="button" data-cancel-new aria-label="بستن فرم سرنخ">${icon('close')}</button>
    </div>
    <form id="crmNewLeadForm" class="crm-form-grid">
      <label class="crm-field">نام مشتری یا شرکت<input class="mt-input" name="full_name" maxlength="120" required placeholder="مثلاً فولاد سازان پارس"></label>
      <label class="crm-field">شمارهٔ تماس<input class="mt-input" name="phone" maxlength="20" required inputmode="tel" dir="ltr" placeholder="09xxxxxxxxx"></label>
      <label class="crm-field">شهر<input class="mt-input" name="city" maxlength="60" placeholder="تهران"></label>
      <label class="crm-field">ایمیل (اختیاری)<input class="mt-input" name="email" maxlength="120" dir="ltr" placeholder="name@company.ir"></label>
      <label class="crm-field">موضوع نیاز<input class="mt-input" name="project_type" maxlength="120" placeholder="میلگرد، ورق، پروفیل…"></label>
      <label class="crm-field">بودجهٔ تقریبی (ریال)<input class="mt-input" name="budget" inputmode="numeric" maxlength="15"></label>
      ${canReassign ? `<label class="crm-field">مسئول پیگیری<select class="mt-select" name="owner_id"><option value="">من (ثبت‌کننده)</option>${(S.staff || []).map(st => `<option value="${esc(st.id)}">${esc(st.full_name || 'کارشناس')} (${esc(st.role)})</option>`).join('')}</select></label>` : ''}
      <label class="crm-field crm-span">یادداشت اولیه<textarea class="mt-textarea" name="notes" rows="2" maxlength="1000" placeholder="نتیجهٔ تماس اول، نیاز مشتری و…"></textarea></label>
      <div class="crm-form-actions crm-span"><button class="mt-btn mt-btn--primary mt-btn--sm" type="submit">${icon('plus')} ثبت پرونده</button><button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-cancel-new>انصراف</button></div>
    </form>
  </section>`

  const tabs = [['leads', 'سرنخ‌ها و قیف فروش'], ['segments', 'بخش‌بندی مشتریان'], ['fields', 'فیلدهای سفارشی'], ['stats', 'تحلیل چرخهٔ مشتری']]
  const tabsHtml = () => `<nav class="mt-tabs" role="tablist">${tabs.map(([k, v]) => `<button class="mt-tab ${S.tab === k ? 'is-active' : ''}" type="button" role="tab" aria-selected="${S.tab === k}" data-tab="${k}">${v}</button>`).join('')}</nav>`

  const bodyHtml = () => {
    if (S.tab === 'segments') return segmentsHtml()
    if (S.tab === 'fields') return fieldsHtml()
    if (S.tab === 'stats') return statsHtml()
    return `${S.creating ? newLeadHtml() : ''}${pipelineHtml()}${detailHtml()}${insightCardsHtml()}`
  }

  const paint = () => {
    el.innerHTML = `<div class="mt-page crm-page">
      <header class="mt-pagehead">
        <div>
          <span class="mt-eyebrow">میز فروش</span>
          <h1>سرنخ‌ها و فرصت‌ها</h1>
          <p>مسیر سرنخ از تماس تا قرارداد، پیگیری تماس‌ها، بخش‌بندی مشتریان و تحلیل چرخهٔ مشتری — همه بر پایهٔ دادهٔ واقعی حساب.</p>
        </div>
        <div class="mt-pagehead-actions">
          ${S.tab === 'leads' && canCreate ? `<button class="mt-btn mt-btn--primary mt-btn--sm" type="button" data-new-lead>${icon('plus')} سرنخ جدید</button>` : ''}
          ${S.tab === 'leads' ? `<div class="mt-tabs" role="group" aria-label="نمای سرنخ‌ها">
            <button class="mt-tab ${S.view === 'board' ? 'is-active' : ''}" type="button" data-view="board">${icon('grid')} صف</button>
            <button class="mt-tab ${S.view === 'table' ? 'is-active' : ''}" type="button" data-view="table">${icon('table')} جدول</button>
          </div>` : ''}
          <button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-refresh>${icon('refresh')} تازه‌سازی</button>
        </div>
      </header>
      ${kpiHtml()}
      ${tabsHtml()}
      ${canPipeline ? '' : '<p class="crm-note">نقش شما اجازهٔ تغییر مرحله و مسئول سرنخ را ندارد؛ ثبت فعالیت و یادداشت مجاز است.</p>'}
      ${bodyHtml()}
    </div>`

    el.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', async () => {
      S.tab = btn.dataset.tab
      S.error = ''
      if (S.tab === 'segments' && S.segments === null) await loadSegments()
      if (S.tab === 'fields' && S.fields === null) await loadFields()
      if (S.tab === 'stats') await loadStats()
      paint()
    }))
    el.querySelectorAll('[data-view]').forEach(btn => btn.addEventListener('click', async () => {
      S.view = btn.dataset.view
      await loadLeads()
      paint()
    }))
    el.querySelector('[data-refresh]')?.addEventListener('click', async () => {
      await Promise.all([loadStaff(), loadLeads(), loadStats()])
      if (S.segments !== null) await loadSegments()
      if (S.fields !== null) await loadFields()
      if (S.detail) await openLead(S.detail.lead?.id)
      else paint()
      say(toast, 'فهرست سرنخ‌ها تازه شد.')
    })
    const filterForm = el.querySelector('#crmFilterForm')
    if (filterForm) {
      filterForm.addEventListener('submit', async event => {
        event.preventDefault()
        const fd = new FormData(filterForm)
        S.filters = {
          q: String(fd.get('q') || '').trim(),
          stage: String(fd.get('stage') || ''),
          source: String(fd.get('source') || ''),
          city: String(fd.get('city') || ''),
          owner: String(fd.get('owner') || ''),
          me: fd.get('me') === 'on'
        }
        await loadLeads()
        paint()
      })
      filterForm.querySelectorAll('select').forEach(select => select.addEventListener('change', () => filterForm.requestSubmit()))
    }
    el.querySelectorAll('[data-new-lead]').forEach(btn => btn.addEventListener('click', () => { S.creating = true; S.detail = null; paint(); el.querySelector('#crmNewLead')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }))
    el.querySelectorAll('[data-cancel-new]').forEach(btn => btn.addEventListener('click', () => { S.creating = false; paint() }))
    const newLeadForm = el.querySelector('#crmNewLeadForm')
    if (newLeadForm) newLeadForm.addEventListener('submit', async event => {
      event.preventDefault()
      const fd = new FormData(newLeadForm)
      const phone = String(fd.get('phone') || '').replace(/[\s-]/g, '')
      if (!/^0\d{10}$/.test(phone)) { say(toast, 'شمارهٔ تماس باید با ۰ شروع شود و ۱۱ رقم باشد.', 'error'); return }
      const payload = {
        full_name: String(fd.get('full_name') || '').trim(),
        phone,
        city: String(fd.get('city') || '').trim() || null,
        email: String(fd.get('email') || '').trim() || null,
        project_type: String(fd.get('project_type') || '').trim() || null,
        budget: String(fd.get('budget') || '').trim() || null,
        notes: String(fd.get('notes') || '').trim() || null
      }
      const owner = String(fd.get('owner_id') || '')
      if (owner) payload.owner_id = owner
      try {
        await rpc(db, 'ls_crm_lead_create_077', { p_payload: payload })
        S.creating = false
        await Promise.all([loadLeads(), loadStats()])
        paint()
        say(toast, 'پروندهٔ سرنخ ثبت شد.')
      } catch (e) { say(toast, errText(e), 'error') }
    })
    el.querySelectorAll('[data-open]').forEach(btn => btn.addEventListener('click', () => openLead(btn.dataset.open)))
    el.querySelectorAll('[data-advance]').forEach(btn => btn.addEventListener('click', async () => {
      const lead = leadById(btn.dataset.advance)
      if (!lead) return
      try {
        const payload = {
          stage: btn.dataset.next,
          lost_reason: lead.lost_reason || null,
          notes: lead.notes || null,
          next_followup_at: lead.next_followup_at || null
        }
        if (canReassign) payload.owner_id = lead.owner_id || null
        await rpc(db, 'ls_crm_lead_save_060', { p_id: lead.id, p_payload: payload })
        await loadLeads()
        await loadStats()
        paint()
        say(toast, `سرنخ به مرحلهٔ «${STAGES[btn.dataset.next] || btn.dataset.next}» رفت.`)
      } catch (e) { say(toast, errText(e), 'error') }
    }))
    el.querySelector('[data-close-detail]')?.addEventListener('click', () => { S.detail = null; paint() })
    const saveLead = el.querySelector('[data-save-lead]')
    if (saveLead) saveLead.addEventListener('click', async () => {
      try {
        const payload = {
          stage: el.querySelector('#crmStage')?.value || null,
          lost_reason: el.querySelector('#crmLostReason')?.value || null,
          notes: el.querySelector('#crmNotes')?.value || null,
          next_followup_at: fromInputDT(el.querySelector('#crmNext')?.value)
        }
        if (canReassign) payload.owner_id = el.querySelector('#crmOwner')?.value || null
        await rpc(db, 'ls_crm_lead_save_060', { p_id: S.detail.lead.id, p_payload: payload })
        await openLead(S.detail.lead.id)
        await loadLeads()
        await loadStats()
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
    paint()
  }

  el.innerHTML = `<div class="mt-page crm-page"><section class="mt-surface mt-panel">${loading('در حال آماده‌سازی میزکار CRM…')}</section></div>`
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
