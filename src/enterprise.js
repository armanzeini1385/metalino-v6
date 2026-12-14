import { confirmDialog, promptDialog, errorText } from './uiKit.js'
import { jpDate, jpDateTime } from './jalali.js'

const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]))
const faNum = value => new Intl.NumberFormat('fa-IR').format(Number(value || 0))
const dateFa = value => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(date)
}
const digits = value => String(value ?? '')
  .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/[٫،]/g, '.')
  .replace(/[٬,\s]/g, '')
const num = value => {
  const parsed = Number(digits(value))
  return Number.isFinite(parsed) ? parsed : 0
}

export const TEMPLATES = [
  { key: 'industrial', label: 'شرکتی صنعتی', hint: 'لحن رسمی، بلوک‌های ایزومتریک و تأکید بر عملیات' },
  { key: 'marketplace', label: 'بازار مدرن', hint: 'تمرکز بر کاتالوگ، دسته‌بندی و مقایسه' },
  { key: 'premium', label: 'ساختمانی ممتاز', hint: 'پروژه‌محور با فضای تصویری باز' },
  { key: 'interactive', label: 'فرود تعاملی سه‌بعدی', hint: 'حرکت ملایم و نمایش مرحله‌ای' },
  { key: 'minimal', label: 'سازمانی مینیمال', hint: 'ساده، سریع و متن‌محور' },
  { key: 'product', label: 'محصول‌محور', hint: 'تمرکز بر یک خانواده محصول' }
]
export const HEROES = [
  { key: 'split', label: 'دو ستونی' },
  { key: 'image', label: 'تصویر تمام‌عرض' },
  { key: 'slider', label: 'اسلایدر' },
  { key: 'minimal', label: 'مینیمال' },
  { key: 'product', label: 'محصول‌محور' },
  { key: 'video', label: 'ویدیویی (جایگاه)' }
]

export const PIPELINE_FALLBACK = [
  { key: 'placed', label: 'ثبت سفارش', maps_to: 'pending', enabled: true, internal: false },
  { key: 'credit', label: 'بررسی اعتبار خریدار', maps_to: 'pending', enabled: true, internal: true },
  { key: 'confirmed', label: 'تأیید سفارش', maps_to: 'confirmed', enabled: true, internal: false },
  { key: 'assigned', label: 'تخصیص فروشنده', maps_to: 'confirmed', enabled: true, internal: true },
  { key: 'qc_start', label: 'شروع کنترل کیفی', maps_to: 'quality_check', enabled: true, internal: false },
  { key: 'qc_done', label: 'تأیید کیفیت', maps_to: 'quality_check', enabled: true, internal: false },
  { key: 'staging', label: 'آماده‌سازی بارگیری', maps_to: 'loading', enabled: true, internal: false },
  { key: 'loading', label: 'بارگیری محموله', maps_to: 'loading', enabled: true, internal: false },
  { key: 'waybill', label: 'صدور بارنامه', maps_to: 'loading', enabled: true, internal: true },
  { key: 'left_warehouse', label: 'خروج از انبار', maps_to: 'shipped', enabled: true, internal: true },
  { key: 'on_road', label: 'حمل جاده‌ای', maps_to: 'shipped', enabled: true, internal: false },
  { key: 'arrived', label: 'رسیدن به مقصد', maps_to: 'shipped', enabled: true, internal: true },
  { key: 'delivered', label: 'تحویل محموله', maps_to: 'delivered', enabled: true, internal: false },
  { key: 'receipt', label: 'تأیید دریافت', maps_to: 'delivered', enabled: true, internal: false },
  { key: 'settlement', label: 'تسویه مالی', maps_to: 'delivered', enabled: true, internal: true },
  { key: 'archive', label: 'بایگانی پرونده', maps_to: 'delivered', enabled: true, internal: true }
]

export const DEFAULT_LANDING = {
  template: 'industrial',
  hero: 'split',
  sections: [
    { id: 'intro', enabled: true, order: 1, title: 'بازار فولاد، شفاف و قابل پیگیری', body: 'قیمت، موجودی و استعلام را در یک محیط یکپارچه ببینید.' },
    { id: 'categories', enabled: true, order: 2, title: 'دسته‌بندی محصولات', body: 'میلگرد، تیرآهن، ورق، لوله و پروفیل از فروشندگان تأییدشده.' },
    { id: 'trust', enabled: true, order: 3, title: 'کنترل کیفیت و مدارک', body: 'هر سفارش مسیر کیفیت، بارگیری و تحویل را با سابقه وضعیت طی می‌کند.' },
    { id: 'estimate', enabled: true, order: 4, title: 'برآورد و استعلام پروژه', body: 'فهرست اقلام موردنیاز پروژه را بسازید و برای فروشندگان بفرستید.' },
    { id: 'vendors', enabled: false, order: 5, title: 'شبکه فروشندگان', body: 'فروشندگان تأییدشده با موجودی و قیمت به‌روز.' },
    { id: 'cta', enabled: true, order: 6, title: 'همین حالا استعلام بگیرید', body: 'ثبت درخواست قیمت رایگان است و شما را به خرید متعهد نمی‌کند.' }
  ]
}

const FEATURE_META = {
  dual_ui: { title: 'رابط دوگانه', desc: 'انتخاب رابط اصلی یا جایگزین و پیش‌نمایش' },
  landing_builder: { title: 'سازنده صفحه فرود', desc: 'قالب، هیرو و ترتیب بخش‌ها' },
  org_structure: { title: 'ساختار سازمانی', desc: 'چارت واحدها و سمت‌ها' },
  workforce_planning: { title: 'برنامه‌ریزی نیروی انسانی', desc: 'برنامه جذب و برآورد ظرفیت' },
  kpi: { title: 'شاخص و عملکرد', desc: 'گزارش دوره‌ای از داده واقعی' },
  legal: { title: 'مخزن حقوقی', desc: 'اسناد نسخه‌دار با تأیید انسانی' },
  promotions: { title: 'تخفیف و کمپین', desc: 'کد تخفیف با کنترل حاشیه سود' },
  pipeline: { title: 'خط لوله سفارش', desc: 'نمایش ۱۶ مرحله‌ای برای سفارش' }
}
const ROLES = [
  ['customer', 'مشتری'], ['vendor_owner', 'مدیر فروشگاه'], ['vendor_staff', 'کاربر فروشگاه'],
  ['operations', 'عملیات'], ['support', 'پشتیبانی'], ['qc', 'کنترل کیفیت'],
  ['marketer', 'بازاریاب'], ['sales_agent', 'کارشناس فروش'], ['sales_manager', 'مدیر فروش'],
  ['finance_agent', 'کارشناس مالی'], ['warehouse_agent', 'انباردار'], ['office_agent', 'کارمند اداری'],
  ['tech_manager', 'مدیر فنی'], ['tech_support', 'پشتیبان فنی'],
  ['admin', 'مدیر'], ['super_admin', 'مدیر ارشد']
]
const ROLE_FA = Object.fromEntries(ROLES)
const STATUS_RANK = { pending: 1, confirmed: 2, quality_check: 3, loading: 4, shipped: 5, delivered: 6, cancelled: 0 }
const STATUS_FA = { pending: 'در انتظار تأیید', confirmed: 'تأییدشده', quality_check: 'کنترل کیفی', loading: 'در حال بارگیری', shipped: 'ارسال‌شده', delivered: 'تحویل‌شده', cancelled: 'لغوشده' }
const CATEGORY_FA = { law: 'قانون', regulation: 'آیین‌نامه', contract: 'قرارداد', standard: 'استاندارد', internal: 'دستور داخلی' }
const LEGAL_STATUS_FA = { draft: 'پیش‌نویس', in_review: 'در بازبینی', approved: 'تأییدشده', archived: 'بایگانی' }
const PLAN_STATUS_FA = { proposed: 'پیشنهادشده', approved: 'تأییدشده', pending: 'در انتظار اقدام', interviewing: 'مصاحبه', completed: 'تکمیل‌شده', paused: 'متوقف' }
const NEXT_PLAN_STATUS = { proposed: 'approved', approved: 'pending', pending: 'interviewing', interviewing: 'completed', paused: 'approved' }

const cache = {
  loaded: false,
  ui: 'original',
  steps: PIPELINE_FALLBACK,
  landing: DEFAULT_LANDING,
  home: { sections: [] }
}

export const HOME_SECTIONS = [
  { id: 'hero', label: 'هیرو و جستجوی اصلی' },
  { id: 'ticker', label: 'نوار قیمت متحرک' },
  { id: 'categories', label: 'دسته‌بندی محصولات' },
  { id: 'quickbuy', label: 'خرید سریع و آسان' },
  { id: 'journey', label: 'مسیر شفاف سفارش' },
  { id: 'prices', label: 'جدول قیمت ثبت‌شده' },
  { id: 'vendors', label: 'شبکه فروشندگان' },
  { id: 'freight', label: 'برآورد کرایه حمل' },
  { id: 'multi_supplier', label: 'چند فروشنده در یک مسیر' },
  { id: 'trust', label: 'اعتماد و کنترل کیفیت' },
  { id: 'seller', label: 'فروش کالا توسط شما' },
  { id: 'insights', label: 'نکات پیش از خرید' },
  { id: 'faq', label: 'پرسش‌های متداول' },
  { id: 'cta', label: 'دعوت پایانی' }
]

function normalizeHome (value) {
  const rows = new Map(HOME_SECTIONS.map((section, index) => [section.id, { ...section, enabled: true, order: index + 1 }]))
  const stored = Array.isArray(value?.sections) ? value.sections : []
  for (const row of stored) {
    const entry = rows.get(String(row?.id || ''))
    if (!entry) continue
    entry.enabled = row.enabled !== false
    const order = Number(row.order)
    if (Number.isFinite(order) && order >= 1) entry.order = order
  }
  return { sections: [...rows.values()].sort((a, b) => a.order - b.order) }
}

cache.home = normalizeHome(null)

export function getHomeConfig () {
  return cache.home
}

export function getPlatformConfig () {
  return cache
}

function normalizeLanding (value) {
  const source = value && typeof value === 'object' ? value : {}
  const template = TEMPLATES.some(item => item.key === source.template) ? source.template : DEFAULT_LANDING.template
  const hero = HEROES.some(item => item.key === source.hero) ? source.hero : DEFAULT_LANDING.hero
  const sections = Array.isArray(source.sections) && source.sections.length
    ? source.sections.map((section, index) => ({
      id: String(section?.id || `section_${index + 1}`).slice(0, 32),
      enabled: section?.enabled !== false,
      order: Number.isFinite(Number(section?.order)) ? Number(section.order) : index + 1,
      title: String(section?.title || '').slice(0, 160),
      body: String(section?.body || '').slice(0, 600)
    }))
    : DEFAULT_LANDING.sections
  return { template, hero, sections }
}

function normalizeSteps (value) {
  const steps = value && Array.isArray(value.steps) ? value.steps : null
  if (!steps || !steps.length) return PIPELINE_FALLBACK
  return steps.map(step => ({
    key: String(step.key || ''),
    label: String(step.label || ''),
    maps_to: String(step.maps_to || 'pending'),
    enabled: step.enabled !== false,
    internal: Boolean(step.internal)
  }))
}

export function applyUiMode () {
  document.documentElement.dataset.ui = cache.ui === 'alternative' ? 'alternative' : 'original'
}

export async function initPlatform (db, force = false) {
  if (!db) { applyUiMode(); return cache }
  if (cache.loaded && !force) { applyUiMode(); return cache }
  try {
    const { data, error } = await db.rpc('ls_public_platform_057')
    if (error) throw error
    if (data && typeof data === 'object') {
      const mode = data['ui.mode']?.mode
      cache.ui = mode === 'alternative' ? 'alternative' : 'original'
      cache.steps = normalizeSteps(data['pipeline.steps'])
      cache.landing = normalizeLanding(data['landing.config'])
      cache.home = normalizeHome(data['home.config'])
      cache.loaded = true
    }
  } catch {
    applyUiMode()
  }
  applyUiMode()
  return cache
}

function roleSteps (role) {
  const steps = cache.steps.filter(step => step.enabled)
  if (role === 'customer') return steps.filter(step => !step.internal)
  if (role === 'vendor_owner' || role === 'vendor_staff') return steps.filter(step => !step.internal && step.maps_to !== 'pending')
  return steps
}

export function pipelineHtml (order, role = 'customer') {
  const status = order?.status || 'pending'
  if (status === 'cancelled') {
    return `<div class="pipe pipe--cancelled" role="group" aria-label="خط لوله سفارش"><span class="pipe-cancel">سفارش لغو شده است</span></div>`
  }
  const steps = roleSteps(role)
  if (!steps.length) return ''
  const rank = STATUS_RANK[status] || 1
  const done = steps.filter(step => (STATUS_RANK[step.maps_to] || 0) < rank).length
  const active = steps.filter(step => (STATUS_RANK[step.maps_to] || 0) === rank)
  const percent = Math.round(((done + active.length * 0.5) / steps.length) * 100)
  const currentLabel = active.length ? active[0].label : (STATUS_FA[status] || 'در جریان')
  const items = steps.map(step => {
    const stepRank = STATUS_RANK[step.maps_to] || 0
    const state = stepRank < rank ? 'is-done' : stepRank === rank ? 'is-current' : 'is-upcoming'
    return `<li class="pipe-step ${state}"><i aria-hidden="true"></i><span>${esc(step.label)}</span></li>`
  }).join('')
  return `<div class="pipe" role="group" aria-label="خط لوله سفارش" data-status="${esc(status)}">
    <div class="pipe-head"><span class="pipe-current">${esc(currentLabel)}</span><span class="pipe-percent num">${faNum(percent)}٪</span></div>
    <div class="pipe-bar"><i style="width:${percent}%"></i></div>
    <ol class="pipe-steps">${items}</ol>
  </div>`
}

export function landingPageHtml (config = cache.landing) {
  const landing = normalizeLanding(config)
  const sections = [...landing.sections].filter(section => section.enabled).sort((a, b) => a.order - b.order)
  const intro = sections.find(section => section.id === 'intro') || sections[0] || {}
  const rest = sections.filter(section => section !== intro)
  const template = TEMPLATES.find(item => item.key === landing.template) || TEMPLATES[0]
  return `<div class="landing" data-template="${esc(landing.template)}" data-hero="${esc(landing.hero)}">
    <section class="landing-hero">
      <div class="landing-copy">
        <span class="landing-kicker">METALINO · بازار آهن و مصالح</span>
        <h1>${esc(intro.title || 'بازار فولاد، شفاف و قابل پیگیری')}</h1>
        <p>${esc(intro.body || '')}</p>
        <div class="landing-actions">
          <button type="button" class="primary-button" onclick="app.go('products')">مشاهده بازار محصولات</button>
          <button type="button" class="secondary-button" onclick="app.go('rfq')">ثبت درخواست قیمت</button>
        </div>
        <ul class="landing-facts">
          <li>وضعیت سفارش بر پایه داده ثبت‌شده</li>
          <li>دسترسی بر اساس نقش و مجوز سرور</li>
          <li>مدارک در فضای خصوصی</li>
        </ul>
        <small class="landing-template">قالب فعال: ${esc(template.label)}</small>
      </div>
      <div class="landing-art" aria-hidden="true">
        <div class="iso-scene"><span class="iso-base"></span><span class="iso-box iso-box--one"></span><span class="iso-box iso-box--two"></span><span class="iso-box iso-box--three"></span></div>
      </div>
    </section>
    <section class="landing-sections">
      ${rest.map(section => `<article class="landing-card">
        <h2>${esc(section.title)}</h2>
        <p>${esc(section.body)}</p>
        <button type="button" class="link-button" onclick="app.go('products')">ورود به بخش مرتبط</button>
      </article>`).join('')}
    </section>
    <section class="landing-cta">
      <h2>${esc(rest.find(section => section.id === 'cta')?.title || 'ثبت درخواست قیمت')}</h2>
      <p>${esc(rest.find(section => section.id === 'cta')?.body || 'درخواست قیمت رایگان است و شما را به خرید متعهد نمی‌کند.')}</p>
      <button type="button" class="primary-button" onclick="app.go('rfq')">شروع استعلام</button>
    </section>
  </div>`
}

/* ───────────────────────── admin center ───────────────────────── */

export function mountEnterpriseCenter (el, { db, role, toast } = {}) {
  if (!el) return { destroy () {} }
  let tab = 'ui'
  let busy = false
  let notice = ''
  const ctx = {
    settings: [],
    features: [],
    versions: { 'ui.mode': [], 'landing.config': [], 'pipeline.steps': [] },
    org: { units: [], positions: [], recruiting: [] },
    selectedUnit: null,
    kpi: null,
    kpiRange: null,
    legal: [],
    conflicts: [],
    promos: [],
    planResult: null,
    promoCheck: null
  }

  el.addEventListener('click', onClick)
  el.addEventListener('change', onChange)
  void open('ui')

  const api = async (name, args) => {
    const { data, error } = await db.rpc(name, args)
    if (error) throw error
    return data
  }

  async function guard (task) {
    if (busy) return
    busy = true
    notice = ''
    try { await task() } catch (error) {
      notice = `انجام عمل ناموفق بود: ${errorText(error)}`
      toast?.(notice, 'error')
      paint()
    } finally { busy = false }
  }

  async function open (next) {
    tab = next
    el.innerHTML = shellMarkup()
    await load()
    paint()
  }

  async function load () {
    if (!db) return
    try {
      if (tab === 'ui') {
        ctx.settings = await api('ls_list_platform_settings_057')
        for (const key of Object.keys(ctx.versions)) {
          const data = await api('ls_list_settings_versions_051', { p_key: key, p_limit: 10 })
          ctx.versions[key] = Array.isArray(data?.versions) ? data.versions : []
        }
      } else if (tab === 'org' || tab === 'workforce') {
        ctx.org = await api('ls_org_tree_058')
        if (!ctx.selectedUnit || !ctx.org.units.some(unit => unit.id === ctx.selectedUnit)) {
          ctx.selectedUnit = ctx.org.units.find(unit => unit.active)?.id || null
        }
      } else if (tab === 'kpi') {
        const today = new Date()
        const from = new Date(today.getTime() - 29 * 86400000)
        const iso = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
        ctx.kpiRange = ctx.kpiRange || { from: iso(from), to: iso(today) }
        ctx.kpi = await api('ls_kpi_report_058', { p_from: ctx.kpiRange.from, p_to: ctx.kpiRange.to })
      } else if (tab === 'legal') {
        ctx.legal = await api('ls_legal_list_058')
        ctx.conflicts = await api('ls_legal_conflicts_058')
      } else if (tab === 'promo') {
        ctx.promos = await api('ls_list_discounts_058')
      } else if (tab === 'features') {
        ctx.features = await api('ls_list_features_057')
      }
    } catch (error) {
      notice = `خواندن اطلاعات ناموفق بود: ${errorText(error)}`
    }
  }

  function shellMarkup () {
    const tabs = [
      ['ui', 'رابط و صفحه فرود'], ['org', 'سازمان'], ['workforce', 'جذب و ظرفیت'],
      ['kpi', 'شاخص‌ها'], ['legal', 'حقوقی'], ['promo', 'تخفیف'], ['features', 'کنترل قابلیت']
    ]
    return `<div class="ent">
      <div class="ent-subtabs" role="tablist" aria-label="بخش‌های سازمان و رشد">
        ${tabs.map(([key, label]) => `<button type="button" role="tab" class="ent-subtab" data-ent-tab="${key}" aria-selected="${tab === key}">${label}</button>`).join('')}
      </div>
      <div id="entNotice">${notice ? `<div class="cc-notice cc-notice--warn">${esc(notice)}</div>` : ''}</div>
      <div id="entPanel" aria-live="polite"></div>
    </div>`
  }

  function paint () {
    el.querySelectorAll('[data-ent-tab]').forEach(button => {
      const active = button.dataset.entTab === tab
      button.setAttribute('aria-selected', String(active))
      button.classList.toggle('is-active', active)
    })
    const noticeHost = el.querySelector('#entNotice')
    if (noticeHost) noticeHost.innerHTML = notice ? `<div class="cc-notice cc-notice--warn">${esc(notice)}</div>` : ''
    const panel = el.querySelector('#entPanel')
    if (!panel) return
    if (tab === 'ui') panel.innerHTML = uiMarkup()
    else if (tab === 'org') panel.innerHTML = orgMarkup()
    else if (tab === 'workforce') panel.innerHTML = workforceMarkup()
    else if (tab === 'kpi') panel.innerHTML = kpiMarkup()
    else if (tab === 'legal') panel.innerHTML = legalMarkup()
    else if (tab === 'promo') panel.innerHTML = promoMarkup()
    else panel.innerHTML = featuresMarkup()
  }

  function settingValue (key) {
    return ctx.settings.find(row => row.key === key)?.value || null
  }

  function uiMarkup () {
    const mode = settingValue('ui.mode')?.mode === 'alternative' ? 'alternative' : 'original'
    const landing = normalizeLanding(settingValue('landing.config'))
    const steps = normalizeSteps(cache.steps)
    return `<div class="ent-grid">
      <article class="ent-card">
        <h3>رابط فعال</h3>
        <p class="ent-hint">دو رابط مستقل روی یک بک‌اند و داده مشترک. تغییر بلافاصله برای همین حساب اعمال می‌شود و در Audit ثبت می‌شود.</p>
        <div class="ent-choice" role="group" aria-label="انتخاب رابط">
          <button type="button" data-ent="ui-mode" data-mode="original" aria-pressed="${mode === 'original'}">رابط اصلی متالینو</button>
          <button type="button" data-ent="ui-mode" data-mode="alternative" aria-pressed="${mode === 'alternative'}">رابط جایگزین</button>
        </div>
        <p class="ent-hint">پیش‌نمایش صفحه فرود: <a class="link-button" href="#/landing">باز کردن</a></p>
      </article>
      <article class="ent-card">
        <h3>سریع‌ترین مسیر</h3>
        <p class="ent-hint">قالب، متن بخش‌ها و ترتیب صفحه فرود را همین‌جا تغییر دهید؛ بدون کد و بدون انتشار مجدد.</p>
        <button type="button" class="secondary-button" data-ent="goto" data-tab="features">کنترل قابلیت‌ها</button>
      </article>
      <article class="ent-card ent-card--wide">
        <h3>صفحه فرود</h3>
        <div class="ent-form-row">
          <label>قالب<select id="entLandingTemplate">${TEMPLATES.map(item => `<option value="${item.key}" ${landing.template === item.key ? 'selected' : ''}>${item.label} — ${item.hint}</option>`).join('')}</select></label>
          <label>هیرو<select id="entLandingHero">${HEROES.map(item => `<option value="${item.key}" ${landing.hero === item.key ? 'selected' : ''}>${item.label}</option>`).join('')}</select></label>
        </div>
        <div class="ent-sections">
          ${landing.sections.map((section, index) => `<div class="ent-section-row" data-section-row>
            <label class="ent-inline"><input type="checkbox" data-sec-enabled ${section.enabled ? 'checked' : ''}> فعال</label>
            <input type="number" data-sec-order value="${section.order}" min="1" max="20" aria-label="ترتیب">
            <input type="text" data-sec-title value="${esc(section.title)}" maxlength="160" aria-label="عنوان بخش">
            <textarea data-sec-body maxlength="600" aria-label="متن بخش">${esc(section.body)}</textarea>
            <span class="ent-id">${esc(section.id)}</span>
          </div>`).join('')}
        </div>
        <div class="ent-actions">
          <button type="button" class="primary-button" data-ent="landing-save" ${busy ? 'disabled' : ''}>ذخیره صفحه فرود</button>
          <a class="secondary-button" href="#/landing">پیش‌نمایش</a>
        </div>
      </article>
      <article class="ent-card ent-card--wide">
        <h3>ترتیب بخش‌های صفحه اصلی</h3>
        <p class="ent-hint">جابه‌جایی بالا/پایین، ترتیب نمایش بخش‌های صفحه نخست را برای همه کاربران تغییر می‌دهد؛ تیک «فعال» بخش را پنهان می‌کند. هر ذخیره در Audit ثبت و نسخه‌دار می‌شود.</p>
        <ol class="ent-pipe-list" aria-label="ترتیب بخش‌های صفحه اصلی">
          ${normalizeHome(settingValue('home.config')).sections.map((section, index) => `<li data-home-row data-home-id="${esc(section.id)}">
            <label class="ent-inline"><input type="checkbox" data-home-enabled ${section.enabled ? 'checked' : ''} aria-label="فعال بودن ${esc(section.label)}"></label>
            <span class="ent-home-label">${esc(section.label)}</span>
            <span class="ent-id">${esc(section.id)}</span>
            <button type="button" class="secondary-button" data-ent="home-move" data-index="${index}" data-dir="-1" aria-label="بالا" ${index === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="secondary-button" data-ent="home-move" data-index="${index}" data-dir="1" aria-label="پایین">↓</button>
          </li>`).join('')}
        </ol>
        <button type="button" class="primary-button" data-ent="home-save" ${busy ? 'disabled' : ''}>ذخیره ترتیب صفحه اصلی</button>
      </article>
      <article class="ent-card ent-card--wide">
        <h3>خط لوله سفارش (۱۶ مرحله)</h3>
        <p class="ent-hint">هر مرحله فقط از وضعیت واقعی سفارش تغذیه می‌شود؛ مرحله «داخلی» برای مشتری پنهان است.</p>
        <ol class="ent-pipe-list">
          ${steps.map((step, index) => `<li>
            <label class="ent-inline"><input type="checkbox" data-pipe-enabled ${step.enabled ? 'checked' : ''}></label>
            <input type="text" data-pipe-label value="${esc(step.label)}" maxlength="60" aria-label="عنوان مرحله">
            <span class="ent-id">${esc(step.maps_to)}</span>
            <button type="button" class="secondary-button" data-ent="pipe-move" data-index="${index}" data-dir="-1" aria-label="بالا">↑</button>
            <button type="button" class="secondary-button" data-ent="pipe-move" data-index="${index}" data-dir="1" aria-label="پایین">↓</button>
          </li>`).join('')}
        </ol>
        <button type="button" class="primary-button" data-ent="pipeline-save" ${busy ? 'disabled' : ''}>ذخیره مراحل</button>
      </article>
      <article class="ent-card ent-card--wide">
        <h3>تاریخچه تنظیمات</h3>
        <div class="ent-versions">
          ${Object.entries(ctx.versions).map(([key, versions]) => `<div>
            <h4>${esc(key)}</h4>
            ${versions.length ? versions.map(version => `<div class="ent-version-row">
              <span>نسخه ${faNum(version.version)} · ${version.action === 'restore' ? 'بازگردانی' : version.action === 'seed' ? 'پایه' : 'ذخیره'} · ${dateFa(version.created_at)}</span>
              <button type="button" class="secondary-button" data-ent="restore-version" data-id="${version.id}" ${busy ? 'disabled' : ''}>بازگرداندن</button>
            </div>`).join('') : '<p class="ent-hint">نسخه‌ای ثبت نشده است.</p>'}
          </div>`).join('')}
        </div>
      </article>
    </div>`
  }

  function unitOptions (excludeId) {
    return ctx.org.units.filter(unit => unit.active && unit.id !== excludeId)
      .map(unit => ({ value: unit.id, label: unit.name }))
  }

  function orgMarkup () {
    const units = ctx.org.units
    const active = units.filter(unit => unit.active)
    const childrenOf = id => active.filter(unit => (unit.parent_id || null) === id)
    const roots = active.filter(unit => !unit.parent_id || !active.some(parent => parent.id === unit.parent_id))
    const renderUnit = (unit, depth) => {
      const kids = childrenOf(unit.id)
      const positions = ctx.org.positions.filter(position => position.unit_id === unit.id && position.active)
      return `<li class="ent-tree-item" data-depth="${depth}">
        <details ${depth < 2 ? 'open' : ''}>
          <summary>
            <b>${esc(unit.name)}</b>
            <span>${esc(unit.manager_name || 'بدون سرپرست')}</span>
            <span class="ent-num">${faNum(unit.headcount_current)} / ${faNum(unit.headcount_planned)} نفر</span>
            <span class="ent-badge">${faNum(positions.length)} سمت</span>
          </summary>
          <div class="ent-unit-actions">
            <button type="button" class="link-button" data-ent="org-select" data-id="${unit.id}">سمت‌ها</button>
            <button type="button" class="link-button" data-ent="org-edit" data-id="${unit.id}">ویرایش</button>
            <button type="button" class="link-button" data-ent="org-move" data-id="${unit.id}">جابه‌جایی</button>
            <button type="button" class="link-button" data-ent="org-off" data-id="${unit.id}">غیرفعال‌سازی</button>
          </div>
          ${positions.length ? `<ul class="ent-position-list">${positions.map(position => `<li><span>${esc(position.title)} · ${esc(position.level)} · ${faNum(position.headcount)} نفر</span><button type="button" class="link-button" data-ent="position-off" data-id="${position.id}">حذف سمت</button></li>`).join('')}</ul>` : '<p class="ent-hint">سمتی ثبت نشده است.</p>'}
          ${kids.length ? `<ul>${kids.map(child => renderUnit(child, depth + 1)).join('')}</ul>` : ''}
        </details>
      </li>`
    }
    const selectedUnit = units.find(unit => unit.id === ctx.selectedUnit)
    const selectedPositions = ctx.org.positions.filter(position => position.unit_id === ctx.selectedUnit && position.active)
    return `<div class="ent-toolbar">
      <button type="button" class="primary-button" data-ent="org-add">افزودن واحد</button>
      <button type="button" class="secondary-button" data-ent="reload">تازه‌سازی</button>
      <span class="ent-hint">جابه‌جایی درخت با انتخاب والد انجام می‌شود و چرخه سازمانی مسدود است.</span>
    </div>
    <div class="ent-grid">
      <article class="ent-card ent-card--wide">
        <h3>چارت سازمانی</h3>
        ${roots.length ? `<ul class="ent-tree">${roots.map(unit => renderUnit(unit, 0)).join('')}</ul>` : '<p class="ent-hint">هنوز واحدی ثبت نشده است. با «افزودن واحد» شروع کنید.</p>'}
      </article>
      <article class="ent-card ent-card--wide">
        <h3>سمت‌های ${esc(selectedUnit?.name || 'واحد انتخاب‌شده')}</h3>
        ${selectedUnit ? `<button type="button" class="secondary-button" data-ent="position-add" data-unit="${selectedUnit.id}">افزودن سمت</button>` : ''}
        ${selectedPositions.length ? `<ul class="ent-position-table">${selectedPositions.map(position => `<li>
          <b>${esc(position.title)}</b>
          <span>${esc(ROLE_FA[position.role] || 'نقش نامشخص')} · ${esc(position.level)} · ${faNum(position.headcount)} نفر</span>
          <span>${esc(position.direct_manager || 'بدون سرپرست مستقیم')}</span>
          <button type="button" class="link-button" data-ent="position-off" data-id="${position.id}">غیرفعال</button>
        </li>`).join('')}</ul>` : '<p class="ent-hint">برای واحد انتخاب‌شده سمتی ثبت نشده است.</p>'}
      </article>
    </div>`
  }

  function workforceMarkup () {
    const plans = ctx.org.recruiting || []
    const rows = plans.map(plan => {
      const unit = ctx.org.units.find(item => item.id === plan.unit_id)
      const next = NEXT_PLAN_STATUS[plan.status]
      return `<tr>
        <td>${esc(plan.position_title)}<small>${esc(unit?.name || 'واحد حذف‌شده')}</small></td>
        <td>${faNum(plan.headcount)}</td>
        <td><span class="ent-badge ent-badge--${esc(plan.status)}">${esc(PLAN_STATUS_FA[plan.status] || plan.status)}</span></td>
        <td>${plan.budget_min != null ? `${faNum(plan.budget_min)} تا ${faNum(plan.budget_max ?? plan.budget_min)}` : '—'}</td>
        <td>${plan.target_date ? dateFa(plan.target_date) : '—'}</td>
        <td>${next ? `<button type="button" class="link-button" data-ent="plan-next" data-id="${plan.id}" data-status="${next}">${esc(PLAN_STATUS_FA[next])}</button>` : '—'}</td>
      </tr>`
    }).join('')
    return `<div class="ent-toolbar">
      <button type="button" class="primary-button" data-ent="plan-add">برنامه جذب جدید</button>
      <button type="button" class="secondary-button" data-ent="reload">تازه‌سازی</button>
    </div>
    <div class="ent-grid">
      <article class="ent-card ent-card--wide">
        <h3>برنامه جذب</h3>
        <div class="ent-table-wrap"><table class="ent-table">
          <thead><tr><th>عنوان</th><th>تعداد</th><th>وضعیت</th><th>بودجه (ریال)</th><th>تاریخ هدف</th><th>اقدام</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="6">برنامه‌ای ثبت نشده است.</td></tr>'}</tbody>
        </table></div>
      </article>
      <article class="ent-card">
        <h3>برآورد ظرفیت (قاعده‌بناد)</h3>
        <p class="ent-hint">بدون حجم سفارش، درآمد و بودجه، هیچ عددی پیشنهاد نمی‌شود. خروجی جایگزین تصمیم مدیر نیست.</p>
        <label>سفارش ماهانه<input id="entWfOrders" inputmode="numeric" placeholder="مثلاً ۴۸۰"></label>
        <label>درآمد ماهانه (ریال)<input id="entWfRevenue" inputmode="numeric" placeholder="مثلاً ۸۰۰۰۰۰۰۰۰۰۰"></label>
        <label>بودجه ماهانه نیروی انسانی (ریال)<input id="entWfBudget" inputmode="numeric" placeholder="مثلاً ۹۰۰۰۰۰۰۰۰"></label>
        <button type="button" class="primary-button" data-ent="wf-calc" ${busy ? 'disabled' : ''}>محاسبه ظرفیت</button>
        ${ctx.planResult ? `<div class="ent-result">
          <b>${faNum(ctx.planResult.suggested_headcount)} نفر پیشنهادی</b>
          <span>سقف سفارش: ${faNum(ctx.planResult.limit_by_orders)} · سقف درآمد: ${faNum(ctx.planResult.limit_by_revenue)} · سقف بودجه: ${faNum(ctx.planResult.limit_by_budget)}</span>
          <ul>${(ctx.planResult.assumptions || []).map(item => `<li>${esc(item)}</li>`).join('')}</ul>
        </div>` : ''}
      </article>
    </div>`
  }

  function kpiMarkup () {
    const report = ctx.kpi
    const range = ctx.kpiRange || { from: '', to: '' }
    if (!report) return '<p class="ent-hint">گزارشی بارگذاری نشد.</p>'
    const kpiRows = (report.kpis || []).map(kpi => `<tr>
      <td>${esc(kpi.title)}<small>${esc(kpi.unit_label)}</small></td>
      <td>${faNum(kpi.actual)}</td>
      <td>${faNum(kpi.target)}</td>
      <td>${faNum(kpi.score)}</td>
      <td>${faNum(kpi.weight)}</td>
      <td><button type="button" class="link-button" data-ent="kpi-edit" data-id="${kpi.id}">ویرایش</button></td>
    </tr>`).join('')
    const units = (report.units || []).map(unit => `<li>
      <span>${esc(unit.unit_label)}</span>
      <div class="ent-meter"><i style="width:${Math.min(100, Number(unit.score) || 0)}%"></i></div>
      <b class="num">${faNum(unit.score)}</b>
      <small>رتبه ${faNum(unit.rank)}</small>
    </li>`).join('')
    return `<div class="ent-toolbar">
      <label>از${jpDate('entKpiFrom', range.from)}</label>
      <label>تا${jpDate('entKpiTo', range.to)}</label>
      <button type="button" class="primary-button" data-ent="kpi-run" ${busy ? 'disabled' : ''}>محاسبه گزارش</button>
    </div>
    <div class="ent-grid">
      <article class="ent-card ent-stat-card"><span>امتیاز کل</span><b class="num">${faNum(report.overall_score)}</b><small>از ۱۰۰</small></article>
      <article class="ent-card ent-stat-card"><span>سفارش در بازه</span><b class="num">${faNum(report.samples)}</b><small>داده واقعی ثبت‌شده</small></article>
      <article class="ent-card ent-stat-card"><span>واحد ضعیف</span><b class="num">${faNum((report.weak_units || []).length)}</b><small>امتیاز کمتر از ۶۰</small></article>
      <article class="ent-card ent-card--wide">
        <h3>شاخص‌ها</h3>
        <p class="ent-hint">محاسبه از سفارش، پرداخت تأییدشده، استعلام، پیشنهاد و مدرک ثبت‌شده. هدف‌ها پیش‌فرض و قابل ویرایش‌اند.</p>
        <div class="ent-table-wrap"><table class="ent-table">
          <thead><tr><th>شاخص</th><th>واقعی</th><th>هدف</th><th>امتیاز</th><th>وزن</th><th>اقدام</th></tr></thead>
          <tbody>${kpiRows || '<tr><td colspan="6">شاخص فعالی وجود ندارد.</td></tr>'}</tbody>
        </table></div>
      </article>
      <article class="ent-card">
        <h3>رتبه‌بندی واحدها</h3>
        ${units ? `<ul class="ent-ranking">${units}</ul>` : '<p class="ent-hint">واحد فعالی نیست.</p>'}
        ${(report.weak_units || []).length ? `<p class="ent-warn">واحدهای نیازمند بهبود: ${report.weak_units.map(item => esc(item.unit_label)).join('، ')}</p>` : ''}
      </article>
    </div>`
  }

  function legalMarkup () {
    const rows = ctx.legal.map(doc => `<tr>
      <td><details><summary>${esc(doc.title)}<small>${esc(doc.doc_no || 'بدون شماره')} · نسخه ${faNum(doc.version)}</small></summary><pre>${esc(doc.content_length)} کاراکتر ثبت‌شده</pre></details></td>
      <td>${esc(CATEGORY_FA[doc.category] || doc.category)}</td>
      <td><span class="ent-badge ent-badge--${esc(doc.status)}">${esc(LEGAL_STATUS_FA[doc.status] || doc.status)}</span></td>
      <td>${dateFa(doc.effective_from)}${doc.effective_to ? ` تا ${dateFa(doc.effective_to)}` : ''}</td>
      <td class="ent-row-actions">
        ${doc.status === 'draft' || doc.status === 'in_review' ? `<button type="button" class="link-button" data-ent="legal-approve" data-id="${doc.id}">تأیید</button><button type="button" class="link-button" data-ent="legal-return" data-id="${doc.id}">بازگشت</button>` : ''}
        <button type="button" class="link-button" data-ent="legal-version" data-id="${doc.id}">نسخه جدید</button>
        <button type="button" class="link-button" data-ent="legal-compare" data-id="${doc.id}">مقایسه</button>
      </td>
    </tr>`).join('')
    return `<div class="ent-toolbar">
      <button type="button" class="primary-button" data-ent="legal-add">ثبت سند حقوقی</button>
      <button type="button" class="secondary-button" data-ent="reload">تازه‌سازی</button>
    </div>
    ${ctx.conflicts.length ? `<div class="cc-notice cc-notice--warn">
      <b>${faNum(ctx.conflicts.length)} تداخل زمان اعتبار شناسایی شد؛ نیازمند بررسی انسانی است.</b>
      <p>${ctx.conflicts.map(item => `${esc(item.doc_no)} · ${esc(item.title_a)} / ${esc(item.title_b)}`).join(' · ')}</p>
    </div>` : ''}
    <article class="ent-card ent-card--wide">
      <h3>مخزن اسناد</h3>
      <p class="ent-hint">متن تأییدنشده هرگز «قانون رسمی» حساب نمی‌شود. تأیید فقط پس از بازبینی انسانی انجام می‌شود و متن تأییدشده تغییرپذیر نیست.</p>
      <div class="ent-table-wrap"><table class="ent-table">
        <thead><tr><th>سند</th><th>دسته</th><th>وضعیت</th><th>اعتبار</th><th>اقدام</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">سندی ثبت نشده است.</td></tr>'}</tbody>
      </table></div>
    </article>`
  }

  function promoMarkup () {
    const rows = ctx.promos.map(discount => `<tr>
      <td><b>${esc(discount.code)}</b><small>${esc(discount.title)}</small></td>
      <td>${discount.kind === 'percent' ? `${faNum(discount.value)}٪` : `${faNum(discount.value)} ریال`}</td>
      <td>${dateFa(discount.starts_at)} تا ${dateFa(discount.ends_at)}</td>
      <td><span class="ent-badge ent-badge--${esc(discount.status)}">${esc(discount.status)}</span>${discount.margin_checked_pct != null ? `<small>حاشیه بررسی‌شده: ${faNum(discount.margin_checked_pct)}٪</small>` : ''}</td>
      <td>${faNum(discount.redemptions)}</td>
      <td class="ent-row-actions">
        ${discount.status === 'active'
          ? `<button type="button" class="link-button" data-ent="promo-pause" data-id="${discount.id}">توقف</button>`
          : `<button type="button" class="link-button" data-ent="promo-activate" data-id="${discount.id}">فعال‌سازی</button>`}
        <button type="button" class="link-button" data-ent="promo-end" data-id="${discount.id}">پایان</button>
      </td>
    </tr>`).join('')
    return `<div class="ent-toolbar">
      <button type="button" class="primary-button" data-ent="promo-add">کد تخفیف جدید</button>
      <button type="button" class="secondary-button" data-ent="reload">تازه‌سازی</button>
    </div>
    <article class="ent-card">
      <h3>آزمون کد</h3>
      <div class="ent-form-row">
        <label>کد<input id="entPromoCode" placeholder="مثلاً NOWRUZ15"></label>
        <label>مبلغ سبد (ریال)<input id="entPromoSubtotal" inputmode="numeric"></label>
        <button type="button" class="secondary-button" data-ent="promo-check" ${busy ? 'disabled' : ''}>اعتبارسنجی</button>
      </div>
      ${ctx.promoCheck ? `<div class="ent-result ${ctx.promoCheck.valid ? '' : 'is-bad'}">
        <b>${ctx.promoCheck.valid ? `تخفیف ${faNum(ctx.promoCheck.amount)} ریال` : 'کد نامعتبر'}</b>
        <span>${esc(ctx.promoCheck.reason)}</span>
      </div>` : ''}
    </article>
    <article class="ent-card ent-card--wide">
      <h3>کدهای تخفیف</h3>
      <p class="ent-hint">فعال‌سازی فقط با قیمت فروش و بهای تمام‌شده انجام می‌شود و حاشیه سود باید از حداقل تعیین‌شده بیشتر باشد.</p>
      <div class="ent-table-wrap"><table class="ent-table">
        <thead><tr><th>کد</th><th>مقدار</th><th>بازه</th><th>وضعیت</th><th>استفاده</th><th>اقدام</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6">کدی ثبت نشده است.</td></tr>'}</tbody>
      </table></div>
    </article>`
  }

  function featuresMarkup () {
    return `<div class="ent-grid">${ctx.features.map(feature => {
      const meta = FEATURE_META[feature.feature_key] || { title: feature.feature_key, desc: '' }
      const roles = new Set(feature.allowed_roles || [])
      return `<article class="ent-card ent-card--wide" data-feature-card="${esc(feature.feature_key)}">
        <div class="ent-feature-head">
          <div><h3>${esc(meta.title)}</h3><p class="ent-hint">${esc(meta.desc)}</p></div>
          <button type="button" class="cc-switch ${feature.enabled ? 'is-on' : ''}" role="switch" aria-checked="${Boolean(feature.enabled)}" data-ent="feature-toggle" data-key="${esc(feature.feature_key)}"><span></span></button>
        </div>
        <div class="ent-form-row">
          <label>سطح دسترسی<select data-feature-access>
            <option value="public" ${feature.access_level === 'public' ? 'selected' : ''}>عمومی</option>
            <option value="authenticated" ${feature.access_level === 'authenticated' ? 'selected' : ''}>همه کاربران واردشده</option>
            <option value="roles" ${feature.access_level === 'roles' ? 'selected' : ''}>نقش‌های انتخابی</option>
          </select></label>
          <label>واحد مسئول<input data-feature-unit value="${esc(feature.responsible_unit || '')}" maxlength="120"></label>
          <label class="ent-inline"><input type="checkbox" data-feature-mobile ${feature.mobile_enabled ? 'checked' : ''}> موبایل</label>
          <label class="ent-inline"><input type="checkbox" data-feature-desktop ${feature.desktop_enabled ? 'checked' : ''}> دسکتاپ</label>
        </div>
        <div class="ent-role-chips" role="group" aria-label="نقش‌های مجاز">
          ${ROLES.map(([key, label]) => `<label class="ent-inline"><input type="checkbox" data-feature-role="${key}" ${roles.has(key) ? 'checked' : ''}> ${label}</label>`).join('')}
        </div>
        <button type="button" class="secondary-button" data-ent="feature-save" data-key="${esc(feature.feature_key)}" ${busy ? 'disabled' : ''}>ذخیره</button>
      </article>`
    }).join('')}</div>`
  }

  async function savePlatform (key, value) {
    const current = ctx.settings.find(row => row.key === key)
    const data = await api('ls_save_platform_setting_057', {
      p_key: key,
      p_value: value,
      p_expected_updated_at: current?.updated_at || null
    })
    cache.loaded = false
    await initPlatform(db, true)
    toast?.(`تنظیم «${key}» ذخیره و در Audit ثبت شد.`)
    return data
  }

  async function onClick (event) {
    const tabButton = event.target.closest('[data-ent-tab]')
    if (tabButton) { await open(tabButton.dataset.entTab); return }
    const action = event.target.closest('[data-ent]')?.dataset.ent
    if (!action) return
    const button = event.target.closest('[data-ent]')

    if (action === 'goto') { await open(button.dataset.tab); return }
    if (action === 'reload') { await guard(async () => { await load(); paint() }); return }

    if (action === 'ui-mode') {
      const mode = button.dataset.mode === 'alternative' ? 'alternative' : 'original'
      await guard(async () => {
        await savePlatform('ui.mode', { mode })
        ctx.settings = await api('ls_list_platform_settings_057')
        applyUiMode()
        paint()
      })
      return
    }

    if (action === 'landing-save') {
      await guard(async () => {
        const template = el.querySelector('#entLandingTemplate')?.value
        const hero = el.querySelector('#entLandingHero')?.value
        const rows = [...el.querySelectorAll('[data-section-row]')]
        const sections = rows.map((row, index) => {
          const previous = normalizeLanding(settingValue('landing.config')).sections[index]
          return {
            id: previous?.id || `section_${index + 1}`,
            enabled: row.querySelector('[data-sec-enabled]')?.checked !== false,
            order: num(row.querySelector('[data-sec-order]')?.value) || index + 1,
            title: row.querySelector('[data-sec-title]')?.value?.trim() || 'بخش صفحه',
            body: row.querySelector('[data-sec-body]')?.value || ''
          }
        })
        await savePlatform('landing.config', { template, hero, sections })
        ctx.settings = await api('ls_list_platform_settings_057')
        paint()
      })
      return
    }

    if (action === 'home-move') {
      const list = [...el.querySelectorAll('[data-home-row]')]
      const index = Number(button.dataset.index)
      const dir = Number(button.dataset.dir)
      const target = index + dir
      if (target < 0 || target >= list.length) return
      const node = list[index]
      if (dir < 0) list[target].before(node); else list[target].after(node)
      ;[...el.querySelectorAll('[data-home-row]')].forEach((row, i) => {
        const up = row.querySelector('[data-ent="home-move"][data-dir="-1"]')
        if (up) up.disabled = i === 0
      })
      return
    }

    if (action === 'home-save') {
      await guard(async () => {
        const rows = [...el.querySelectorAll('[data-home-row]')]
        const sections = rows.map((row, index) => ({
          id: row.dataset.homeId,
          enabled: row.querySelector('[data-home-enabled]')?.checked !== false,
          order: index + 1
        }))
        await savePlatform('home.config', { sections })
        ctx.settings = await api('ls_list_platform_settings_057')
        paint()
      })
      return
    }

    if (action === 'pipe-move') {
      const list = [...el.querySelectorAll('.ent-pipe-list li')]
      const index = Number(button.dataset.index)
      const dir = Number(button.dataset.dir)
      const target = index + dir
      if (target < 0 || target >= list.length) return
      const node = list[index]
      if (dir < 0) list[target].before(node); else list[target].after(node)
      return
    }

    if (action === 'pipeline-save') {
      await guard(async () => {
        const rows = [...el.querySelectorAll('.ent-pipe-list li')]
        const steps = rows.map((row, index) => ({ ...cache.steps[index], enabled: row.querySelector('[data-pipe-enabled]')?.checked !== false, label: row.querySelector('[data-pipe-label]')?.value?.trim() || 'مرحله' }))
        if (steps.length > 16) throw new Error('حداکثر ۱۶ مرحله مجاز است')
        await savePlatform('pipeline.steps', { steps })
        ctx.settings = await api('ls_list_platform_settings_057')
        paint()
      })
      return
    }

    if (action === 'restore-version') {
      const id = Number(button.dataset.id)
      const approved = await confirmDialog('بازگردانی نسخه تنظیمات', 'نسخه انتخاب‌شده جایگزین مقدار فعلی می‌شود و یک نسخه جدید در تاریخچه ثبت خواهد شد.', { confirmText: 'بازگردان', danger: true })
      if (!approved) return
      await guard(async () => {
        await api('ls_restore_platform_setting_057', { p_version_id: id })
        cache.loaded = false
        await initPlatform(db, true)
        await load()
        paint()
        toast?.('نسخه تنظیمات بازگردانی شد.')
      })
      return
    }

    if (action === 'org-add') {
      const values = await promptDialog('افزودن واحد سازمانی', [
        { name: 'name', label: 'نام واحد', required: true, maxlength: 120 },
        { name: 'parent', label: 'واحد بالادست', type: 'select', options: [{ value: '', label: 'بدون والد' }, ...unitOptions()] },
        { name: 'manager', label: 'سرپرست واحد', maxlength: 120 },
        { name: 'planned', label: 'ظرفیت برنامه‌ریزی‌شده (نفر)', type: 'number', min: 0, value: 0 },
        { name: 'current', label: 'نفرات فعلی', type: 'number', min: 0, value: 0 },
        { name: 'description', label: 'شرح', type: 'textarea', maxlength: 1000 }
      ], { confirmText: 'ذخیره واحد' })
      if (!values) return
      await guard(async () => {
        await api('ls_save_org_unit_058', {
          p_id: null,
          p_name: values.name,
          p_parent_id: values.parent || null,
          p_manager_name: values.manager || null,
          p_headcount_planned: num(values.planned),
          p_headcount_current: num(values.current),
          p_description: values.description || null,
          p_sort_order: 100
        })
        await load(); paint(); toast?.('واحد سازمانی ثبت شد.')
      })
      return
    }

    if (action === 'org-edit') {
      const unit = ctx.org.units.find(item => item.id === button.dataset.id)
      if (!unit) return
      const values = await promptDialog('ویرایش واحد', [
        { name: 'name', label: 'نام واحد', value: unit.name, required: true, maxlength: 120 },
        { name: 'parent', label: 'واحد بالادست', type: 'select', value: unit.parent_id || '', options: [{ value: '', label: 'بدون والد' }, ...unitOptions(unit.id)] },
        { name: 'manager', label: 'سرپرست واحد', value: unit.manager_name || '', maxlength: 120 },
        { name: 'planned', label: 'ظرفیت برنامه‌ریزی‌شده', value: unit.headcount_planned, type: 'number', min: 0 },
        { name: 'current', label: 'نفرات فعلی', value: unit.headcount_current, type: 'number', min: 0 },
        { name: 'description', label: 'شرح', value: unit.description || '', type: 'textarea', maxlength: 1000 }
      ], { confirmText: 'ذخیره' })
      if (!values) return
      await guard(async () => {
        await api('ls_save_org_unit_058', {
          p_id: unit.id,
          p_name: values.name,
          p_parent_id: values.parent || null,
          p_manager_name: values.manager || null,
          p_headcount_planned: num(values.planned),
          p_headcount_current: num(values.current),
          p_description: values.description || null,
          p_sort_order: unit.sort_order
        })
        await load(); paint(); toast?.('واحد به‌روزرسانی شد.')
      })
      return
    }

    if (action === 'org-move') {
      const unit = ctx.org.units.find(item => item.id === button.dataset.id)
      if (!unit) return
      const values = await promptDialog('جابه‌جایی واحد', [
        { name: 'parent', label: 'واحد بالادست جدید', type: 'select', value: unit.parent_id || '', options: [{ value: '', label: 'بدون والد' }, ...unitOptions(unit.id)] }
      ], { confirmText: 'جابه‌جا کن', description: 'جابه‌جایی زیر مجموعه خودِ واحد مسدود است.' })
      if (!values) return
      await guard(async () => {
        await api('ls_save_org_unit_058', {
          p_id: unit.id,
          p_name: unit.name,
          p_parent_id: values.parent || null,
          p_manager_name: unit.manager_name,
          p_headcount_planned: unit.headcount_planned,
          p_headcount_current: unit.headcount_current,
          p_description: unit.description,
          p_sort_order: unit.sort_order
        })
        await load(); paint(); toast?.('ساختار سازمانی به‌روزرسانی شد.')
      })
      return
    }

    if (action === 'org-off') {
      const approved = await confirmDialog('غیرفعال‌سازی واحد', 'واحد و سمت‌های آن غیرفعال می‌شوند. ابتدا باید واحدهای زیرمجموعه جابه‌جا یا غیرفعال شوند.', { confirmText: 'غیرفعال کن', danger: true })
      if (!approved) return
      await guard(async () => {
        await api('ls_deactivate_org_unit_058', { p_id: button.dataset.id })
        await load(); paint(); toast?.('واحد غیرفعال شد.')
      })
      return
    }

    if (action === 'org-select') {
      ctx.selectedUnit = button.dataset.id
      paint()
      return
    }

    if (action === 'position-add') {
      const values = await promptDialog('افزودن سمت', [
        { name: 'title', label: 'عنوان سمت', required: true, maxlength: 120 },
        { name: 'role', label: 'نقش سیستمی', type: 'select', options: ROLES.map(([value, label]) => ({ value, label })) },
        { name: 'level', label: 'سطح', type: 'select', options: [{ value: 'junior', label: 'جونیور' }, { value: 'mid', label: 'میانی' }, { value: 'senior', label: 'ارشد' }, { value: 'lead', label: 'سرپرست' }, { value: 'head', label: 'مدیر' }] },
        { name: 'headcount', label: 'تعداد نفرات', type: 'number', min: 1, value: 1 },
        { name: 'manager', label: 'سرپرست مستقیم', maxlength: 120 },
        { name: 'description', label: 'شرح', type: 'textarea', maxlength: 1000 }
      ], { confirmText: 'ذخیره سمت' })
      if (!values) return
      await guard(async () => {
        await api('ls_save_position_058', {
          p_id: null,
          p_unit_id: button.dataset.unit,
          p_title: values.title,
          p_role: values.role,
          p_level: values.level,
          p_headcount: num(values.headcount) || 1,
          p_direct_manager: values.manager || null,
          p_description: values.description || null
        })
        ctx.selectedUnit = button.dataset.unit
        await load(); paint(); toast?.('سمت ثبت شد.')
      })
      return
    }

    if (action === 'position-off') {
      const approved = await confirmDialog('حذف سمت', 'سمت غیرفعال می‌شود و از چارت فعال خارج خواهد شد.', { confirmText: 'غیرفعال کن', danger: true })
      if (!approved) return
      await guard(async () => {
        await api('ls_deactivate_position_058', { p_id: button.dataset.id })
        await load(); paint(); toast?.('سمت غیرفعال شد.')
      })
      return
    }

    if (action === 'plan-add') {
      const values = await promptDialog('برنامه جذب جدید', [
        { name: 'title', label: 'عنوان سمت', required: true, maxlength: 120 },
        { name: 'unit', label: 'واحد', type: 'select', options: [{ value: '', label: 'بدون واحد' }, ...unitOptions()] },
        { name: 'headcount', label: 'تعداد', type: 'number', min: 1, value: 1 },
        { name: 'priority', label: 'اولویت', type: 'select', options: [{ value: 'normal', label: 'عادی' }, { value: 'high', label: 'بالا' }, { value: 'low', label: 'پایین' }] },
        { name: 'budget_min', label: 'حداقل بودجه (ریال)', inputmode: 'numeric' },
        { name: 'budget_max', label: 'حداکثر بودجه (ریال)', inputmode: 'numeric' },
        { name: 'target_date', label: 'تاریخ هدف (شمسی)', html: jpDate('', '', { name: 'target_date' }) },
        { name: 'notes', label: 'توضیح', type: 'textarea', maxlength: 1000 }
      ], { confirmText: 'ثبت برنامه' })
      if (!values) return
      await guard(async () => {
        await api('ls_save_recruiting_058', {
          p_id: null,
          p_unit_id: values.unit || null,
          p_position_title: values.title,
          p_headcount: num(values.headcount) || 1,
          p_priority: values.priority,
          p_budget_min: values.budget_min ? num(values.budget_min) : null,
          p_budget_max: values.budget_max ? num(values.budget_max) : null,
          p_target_date: values.target_date || null,
          p_notes: values.notes || null
        })
        await load(); paint(); toast?.('برنامه جذب ثبت شد.')
      })
      return
    }

    if (action === 'plan-next') {
      await guard(async () => {
        await api('ls_advance_recruiting_058', { p_id: button.dataset.id, p_status: button.dataset.status })
        await load(); paint(); toast?.('وضعیت برنامه جذب به‌روزرسانی شد.')
      })
      return
    }

    if (action === 'wf-calc') {
      await guard(async () => {
        const orders = num(el.querySelector('#entWfOrders')?.value)
        const revenue = num(el.querySelector('#entWfRevenue')?.value)
        const budget = num(el.querySelector('#entWfBudget')?.value)
        ctx.planResult = await api('ls_plan_workforce_058', { p_monthly_orders: orders, p_monthly_revenue: revenue, p_monthly_budget: budget })
        paint()
      })
      return
    }

    if (action === 'kpi-run') {
      await guard(async () => {
        const from = el.querySelector('#entKpiFrom')?.value
        const to = el.querySelector('#entKpiTo')?.value
        if (!from || !to) throw new Error('بازه گزارش را کامل کنید')
        ctx.kpiRange = { from, to }
        ctx.kpi = await api('ls_kpi_report_058', { p_from: from, p_to: to })
        paint()
      })
      return
    }

    if (action === 'kpi-edit') {
      const kpi = (ctx.kpi?.kpis || []).find(item => item.id === button.dataset.id)
      if (!kpi) return
      const values = await promptDialog('ویرایش شاخص', [
        { name: 'title', label: 'عنوان', value: kpi.title, required: true, maxlength: 120 },
        { name: 'unit', label: 'واحد', value: kpi.unit_label, required: true, maxlength: 80 },
        { name: 'target', label: 'هدف دوره', value: kpi.target, inputmode: 'numeric', required: true },
        { name: 'weight', label: 'وزن', value: kpi.weight, type: 'number', min: 1, max: 100, required: true },
        { name: 'direction', label: 'جهت', type: 'select', value: kpi.direction, options: [{ value: 'higher', label: 'بیشتر بهتر' }, { value: 'lower', label: 'کمتر بهتر' }] },
        { name: 'active', label: 'فعال', type: 'select', value: kpi.active ? '1' : '0', options: [{ value: '1', label: 'بله' }, { value: '0', label: 'خیر' }] }
      ], { confirmText: 'ذخیره شاخص' })
      if (!values) return
      await guard(async () => {
        await api('ls_save_kpi_def_058', {
          p_id: kpi.id,
          p_title: values.title,
          p_unit_label: values.unit,
          p_target: num(values.target),
          p_weight: num(values.weight),
          p_direction: values.direction,
          p_active: values.active === '1'
        })
        ctx.kpi = await api('ls_kpi_report_058', { p_from: ctx.kpiRange.from, p_to: ctx.kpiRange.to })
        paint(); toast?.('شاخص به‌روزرسانی شد.')
      })
      return
    }

    if (action === 'legal-add') {
      const values = await promptDialog('ثبت سند حقوقی', [
        { name: 'title', label: 'عنوان سند', required: true, maxlength: 200 },
        { name: 'category', label: 'دسته', type: 'select', options: Object.entries(CATEGORY_FA).map(([value, label]) => ({ value, label })) },
        { name: 'doc_no', label: 'شماره سند', maxlength: 80 },
        { name: 'from', label: 'شروع اعتبار (شمسی)', html: jpDate('', '', { name: 'from', required: true }) },
        { name: 'to', label: 'پایان اعتبار (شمسی)', html: jpDate('', '', { name: 'to' }) },
        { name: 'content', label: 'متن (استخراج‌شده یا تایپ‌شده)', type: 'textarea', maxlength: 20000, required: true },
        { name: 'source', label: 'منبع و توضیح', maxlength: 500 }
      ], { confirmText: 'ثبت پیش‌نویس', description: 'متن پس از ثبت، پیش‌نویس است و تا تأیید انسانی «قانون رسمی» محسوب نمی‌شود.' })
      if (!values) return
      await guard(async () => {
        await api('ls_legal_save_058', {
          p_id: null,
          p_title: values.title,
          p_category: values.category,
          p_doc_no: values.doc_no || null,
          p_effective_from: values.from,
          p_effective_to: values.to || null,
          p_content: values.content,
          p_source_note: values.source || null
        })
        await load(); paint(); toast?.('پیش‌نویس حقوقی ثبت شد.')
      })
      return
    }

    if (action === 'legal-approve' || action === 'legal-return') {
      const approve = action === 'legal-approve'
      const approved = await confirmDialog(approve ? 'تأیید سند حقوقی' : 'بازگرداندن سند', approve ? 'تأیید شما یعنی متن بازبینی شده است. متن تأییدشده دیگر قابل ویرایش نیست.' : 'سند به پیش‌نویس برمی‌گردد و نیازمند بازبینی دوباره است.', { confirmText: approve ? 'تأیید می‌کنم' : 'بازگردان', danger: !approve })
      if (!approved) return
      await guard(async () => {
        await api('ls_legal_review_058', { p_id: button.dataset.id, p_approve: approve, p_note: null })
        await load(); paint(); toast?.(approve ? 'سند تأیید شد.' : 'سند بازگردانده شد.')
      })
      return
    }

    if (action === 'legal-version') {
      await guard(async () => {
        await api('ls_legal_new_version_058', { p_id: button.dataset.id })
        await load(); paint(); toast?.('نسخه جدید پیش‌نویس ساخته شد.')
      })
      return
    }

    if (action === 'legal-compare') {
      const source = ctx.legal.find(doc => doc.id === button.dataset.id)
      if (!source) return
      const values = await promptDialog('مقایسه سند', [
        { name: 'other', label: 'سند دیگر', type: 'select', options: ctx.legal.filter(doc => doc.id !== source.id).map(doc => ({ value: doc.id, label: `${doc.title} · نسخه ${doc.version}` })) }
      ], { confirmText: 'مقایسه' })
      if (!values?.other) return
      await guard(async () => {
        const result = await api('ls_legal_compare_058', { p_doc_id: source.id, p_other_id: values.other })
        notice = `مقایسه: ${result.same_content ? 'متن یکسان' : 'متن متفاوت'} · طول ${faNum(result.length_a)} / ${faNum(result.length_b)} · خطوط ${faNum(result.lines_a)} / ${faNum(result.lines_b)} · ${result.effective_overlap ? 'بازه اعتبار همپوشان' : 'بازه اعتبار جدا'}`
        paint(); toast?.('مقایسه انجام شد.')
      })
      return
    }

    if (action === 'promo-add') {
      const values = await promptDialog('کد تخفیف جدید', [
        { name: 'code', label: 'کد (حروف بزرگ و رقم)', required: true, pattern: '[A-Za-z0-9_-]{3,32}', maxlength: 32 },
        { name: 'title', label: 'عنوان کمپین', required: true, maxlength: 120 },
        { name: 'kind', label: 'نوع', type: 'select', options: [{ value: 'percent', label: 'درصدی' }, { value: 'fixed', label: 'مبلغ ثابت' }] },
        { name: 'value', label: 'مقدار (درصد یا ریال)', inputmode: 'numeric', required: true },
        { name: 'min', label: 'حداقل مبلغ سبد (ریال)', inputmode: 'numeric', value: '0' },
        { name: 'max', label: 'سقف تخفیف (ریال)', inputmode: 'numeric' },
        { name: 'starts', label: 'شروع (شمسی)', html: jpDateTime('', '', { name: 'starts', required: true }) },
        { name: 'ends', label: 'پایان (شمسی)', html: jpDateTime('', '', { name: 'ends', required: true }) },
        { name: 'total', label: 'سقف کل استفاده', inputmode: 'numeric' },
        { name: 'perUser', label: 'سقف هر کاربر', inputmode: 'numeric' },
        { name: 'margin', label: 'حداقل حاشیه سود (درصد)', inputmode: 'numeric', value: '15' },
        { name: 'note', label: 'مبنای بهای تمام‌شده', maxlength: 300 }
      ], { confirmText: 'ذخیره کد', description: 'کد ابتدا پیش‌نویس است و تا بررسی حاشیه سود فعال نمی‌شود.' })
      if (!values) return
      await guard(async () => {
        await api('ls_save_discount_058', {
          p_id: null,
          p_code: values.code,
          p_title: values.title,
          p_kind: values.kind,
          p_value: num(values.value),
          p_min_subtotal: num(values.min),
          p_max_discount: values.max ? num(values.max) : null,
          p_starts_at: new Date(values.starts).toISOString(),
          p_ends_at: new Date(values.ends).toISOString(),
          p_total_limit: values.total ? num(values.total) : null,
          p_per_user_limit: values.perUser ? num(values.perUser) : null,
          p_min_margin_pct: num(values.margin),
          p_cost_note: values.note || null
        })
        await load(); paint(); toast?.('کد تخفیف ثبت شد.')
      })
      return
    }

    if (action === 'promo-activate') {
      const values = await promptDialog('فعال‌سازی با کنترل حاشیه سود', [
        { name: 'price', label: 'قیمت فروش واحد (ریال)', inputmode: 'numeric', required: true },
        { name: 'cost', label: 'بهای تمام‌شده واحد (ریال)', inputmode: 'numeric', required: true }
      ], { confirmText: 'بررسی و فعال‌سازی', description: 'اگر حاشیه سود کمتر از حداقل تعیین‌شده باشد، فعال‌سازی انجام نمی‌شود.' })
      if (!values) return
      await guard(async () => {
        await api('ls_set_discount_status_058', { p_id: button.dataset.id, p_status: 'active', p_sales_price: num(values.price), p_unit_cost: num(values.cost) })
        await load(); paint(); toast?.('کد فعال شد و حاشیه سود ثبت شد.')
      })
      return
    }

    if (action === 'promo-pause' || action === 'promo-end') {
      const status = action === 'promo-pause' ? 'paused' : 'ended'
      await guard(async () => {
        await api('ls_set_discount_status_058', { p_id: button.dataset.id, p_status: status })
        await load(); paint(); toast?.('وضعیت کد به‌روزرسانی شد.')
      })
      return
    }

    if (action === 'promo-check') {
      await guard(async () => {
        const code = el.querySelector('#entPromoCode')?.value || ''
        const subtotal = num(el.querySelector('#entPromoSubtotal')?.value)
        ctx.promoCheck = await api('ls_validate_discount_058', { p_code: code, p_subtotal: subtotal, p_user_id: null })
        paint()
      })
      return
    }

    if (action === 'feature-toggle') {
      const card = button.closest('[data-feature-card]')
      if (!card) return
      button.classList.toggle('is-on')
      const checked = button.classList.contains('is-on')
      button.setAttribute('aria-checked', String(checked))
      void saveFeature(card, button.dataset.key)
      return
    }

    if (action === 'feature-save') {
      const card = button.closest('[data-feature-card]')
      if (card) await saveFeature(card, button.dataset.key)
    }
  }

  async function saveFeature (card, key) {
    const enabled = card.querySelector('[data-ent="feature-toggle"]')?.classList.contains('is-on')
    const access = card.querySelector('[data-feature-access]')?.value || 'roles'
    const unit = card.querySelector('[data-feature-unit]')?.value || null
    const mobile = card.querySelector('[data-feature-mobile]')?.checked !== false
    const desktop = card.querySelector('[data-feature-desktop]')?.checked !== false
    const roles = [...card.querySelectorAll('[data-feature-role]')].filter(input => input.checked).map(input => input.dataset.featureRole)
    await guard(async () => {
      await api('ls_set_feature_control_057', {
        p_feature_key: key,
        p_enabled: enabled,
        p_access_level: access,
        p_allowed_roles: access === 'roles' ? roles : [],
        p_responsible_unit: unit,
        p_mobile_enabled: mobile,
        p_desktop_enabled: desktop
      })
      ctx.features = await api('ls_list_features_057')
      paint(); toast?.('کنترل قابلیت ذخیره شد.')
    })
  }

  function onChange (event) {
    if (event.target.matches('[data-feature-access]')) {
      const card = event.target.closest('[data-feature-card]')
      if (card) card.querySelectorAll('[data-feature-role]').forEach(input => { input.disabled = event.target.value !== 'roles' })
    }
  }

  return {
    destroy () {
      el.removeEventListener('click', onClick)
      el.removeEventListener('change', onChange)
    }
  }
}
