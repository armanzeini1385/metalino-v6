import { loadModules, setModuleFlag, moduleState, isMissingFunction } from './modules/flags.js'
import { MOTION_PRESETS, currentMotion, applyMotion } from './motion/motion.js'
import { applyAppearance, loadAppearance } from './appearance.js'
import { confirmDialog, errorText } from './uiKit.js'
import { mountEnterpriseCenter } from './enterprise.js'
import { mountContentStudio } from './contentStudio.js'

const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]))
const PHASE_LABEL = { 1: 'زیرساخت', 2: 'مدیریت', 3: 'فروش و عملیات', 4: 'لجستیک', 5: 'هوش مصنوعی', 6: 'بازاریابی', 7: 'ابزارها', 8: 'انتشار' }
const STATUS_FA = { live: 'فعال', beta: 'آزمایشی', planned: 'در برنامه', retired: 'بازنشسته' }
const ROLE_FA = { customer: 'مشتری', vendor_owner: 'مدیر فروشگاه', vendor_staff: 'کاربر فروشگاه', operations: 'عملیات', support: 'پشتیبانی', qc: 'کنترل کیفیت', admin: 'مدیر', super_admin: 'مدیر ارشد' }
const dateFmt = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })
const ACTION_FA = { seed: 'نسخه پایه', save: 'ذخیره', restore: 'بازگشت' }
const PERMISSION_FA = { view: 'مشاهده', create: 'ایجاد', edit: 'ویرایش', delete: 'حذف', approve: 'تأیید', export: 'خروجی', publish: 'انتشار' }
const DEMO_TABLE_FA = {
  ls_orders: 'سفارش‌ها', ls_quotes: 'استعلام‌ها', 'auth.users': 'حساب‌ها', ls_tickets: 'تیکت‌ها',
  ls_vendors: 'فروشندگان', ls_products: 'محصولات', ls_crm_tasks: 'وظایف مشتریان', ls_settlements: 'تسویه‌ها',
  ls_carriers_059: 'باربران', ls_quote_offers: 'پیشنهادها', ls_crm_leads_060: 'سرنخ‌ها',
  ls_daily_reports_062: 'گزارش روزانه', ls_phone_reports_062: 'گزارش تماس',
  ls_workspace_tasks_046: 'وظایف کاری', ls_workspace_content_046: 'محتوای کاری'
}

export function mountControlCenter(el, { db, role, toast, onSaved, onAppearanceRestored } = {}) {
  if (!el) return { destroy() {} }
  const isSuper = role === 'super_admin'
  const canContent = ['admin', 'super_admin', 'operations'].includes(role)
  let filter = 'all'
  let query = ''
  let busyKey = null
  let tab = 'modules'
  let auditTimer = null
  let restoringId = null
  let enterpriseMount = null
  let contentMount = null
  const audit = { loading: false, loaded: false, error: null, rows: [], total: 0, query: '', action: '', offset: 0, limit: 20 }
  const settings = { loading: false, loaded: false, error: null, versions: [] }
  const permissions = { loading: false, loaded: false, error: null, actions: [], roles: [], modules: [], canManage: false, selected: null, busy: null }
  const demo = { loading: false, loaded: false, error: null, active: false, lastRun: null, counts: null, busy: false }

  el.addEventListener('click', onClick)
  el.addEventListener('input', onInput)
  el.addEventListener('change', onChange)

  void refresh(true)

  async function refresh(initial) {
    enterpriseMount?.destroy?.()
    enterpriseMount = null
    el.innerHTML = shellMarkup()
    await loadModules(db, { force: !initial })
    paint()
  }

  function onClick(event) {
    const tabButton = event.target.closest('[data-cc-tab]')
    if (tabButton) {
      switchTab(tabButton.dataset.ccTab)
      return
    }
    const filterButton = event.target.closest('[data-cc-filter]')
    if (filterButton) {
      filter = filterButton.dataset.ccFilter
      el.querySelectorAll('[data-cc-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.ccFilter === filter)))
      paintList()
      return
    }
    const motionButton = event.target.closest('[data-cc-motion]')
    if (motionButton) {
      const preset = applyMotion(motionButton.dataset.ccMotion)
      el.querySelectorAll('[data-cc-motion]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.ccMotion === preset)))
      toast?.('حالت حرکت برای این دستگاه ذخیره شد.')
      return
    }
    const retry = event.target.closest('[data-cc-retry]')
    if (retry) { void refresh(false); return }
    const auditRefresh = event.target.closest('[data-cc-audit-refresh]')
    if (auditRefresh) { void refreshAudit(true); return }
    const settingsRefresh = event.target.closest('[data-cc-settings-refresh]')
    if (settingsRefresh) { void refreshSettings(); return }
    const rbacRefresh = event.target.closest('[data-cc-rbac-refresh]')
    if (rbacRefresh) { void refreshPermissions(); return }
    const rbacCell = event.target.closest('[data-rbac-cell]')
    if (rbacCell) { void handlePermissionToggle(rbacCell.dataset.rbacRole, rbacCell.dataset.rbacAction); return }
    const restore = event.target.closest('[data-cc-restore]')
    if (restore) { void handleRestore(restore.dataset.ccRestore); return }
    const pager = event.target.closest('[data-cc-audit-page]')
    if (pager && !pager.disabled) {
      audit.offset = Math.max(0, audit.offset + (pager.dataset.ccAuditPage === 'next' ? audit.limit : -audit.limit))
      void refreshAudit(false)
      return
    }
    const toggle = event.target.closest('[data-cc-toggle]')
    if (toggle) void handleToggle(toggle)
    const demoRefresh = event.target.closest('[data-cc-demo-refresh]')
    if (demoRefresh) { void refreshDemo(); return }
    const demoSeed = event.target.closest('[data-cc-demo-seed]')
    if (demoSeed) { void handleDemoSeed(); return }
    const demoPurge = event.target.closest('[data-cc-demo-purge]')
    if (demoPurge) { void handleDemoPurge(); return }
  }

  function onInput(event) {
    if (event.target.id === 'ccSearch') {
      query = event.target.value.trim()
      paintList()
      return
    }
    if (event.target.id === 'ccAuditSearch' || event.target.id === 'ccAuditAction') {
      audit.query = (el.querySelector('#ccAuditSearch')?.value || '').trim()
      audit.action = (el.querySelector('#ccAuditAction')?.value || '').trim()
      clearTimeout(auditTimer)
      auditTimer = setTimeout(() => { void refreshAudit(true) }, 350)
    }
  }

  function onChange(event) {
    if (event.target.id === 'ccRbacModule') {
      permissions.selected = event.target.value
      paintRbac()
    }
  }

  function switchTab(next) {
    if (!['modules', 'audit', 'settings', 'access', 'org', 'content', 'demo'].includes(next)) return
    if (next === 'demo' && !isSuper) return
    if (next === 'content' && !canContent) return
    tab = next
    if (tab === 'audit' && !audit.loaded && !audit.loading) void refreshAudit(true)
    if (tab === 'settings' && !settings.loaded && !settings.loading) void refreshSettings()
    if (tab === 'access' && !permissions.loaded && !permissions.loading) void refreshPermissions()
    if (tab === 'demo' && !demo.loaded && !demo.loading) void refreshDemo()
    paint()
  }

  async function refreshAudit(reset) {
    if (!db) return
    if (reset) audit.offset = 0
    audit.loading = true
    audit.error = null
    paintAudit()
    const { data, error } = await db.rpc('ls_search_audit_052', {
      p_query: audit.query || null,
      p_action: audit.action || null,
      p_limit: audit.limit,
      p_offset: audit.offset
    })
    audit.loading = false
    audit.loaded = true
    if (error) {
      audit.error = error
      paintAudit()
      return
    }
    audit.rows = Array.isArray(data?.rows) ? data.rows : []
    audit.total = Number(data?.total || 0)
    paintAudit()
  }

  async function handleToggle(button) {
    const key = button.dataset.ccToggle
    const mod = moduleState.list.find(item => item.key === key)
    if (!mod || !mod.flag_key || !isSuper) return
    const next = !Boolean(mod.enabled)
    const approved = await confirmDialog(
      next ? 'فعال‌سازی ماژول' : 'غیرفعال‌سازی ماژول',
      next
        ? `«${mod.title}» برای نقش‌های مجاز باز می‌شود. تغییر در Audit Log ثبت می‌شود.`
        : `«${mod.title}» از دسترس خارج می‌شود. دسترسی داده در سرور باید با همان فلگ کنترل شود.`,
      { confirmText: next ? 'فعال کن' : 'غیرفعال کن', danger: !next }
    )
    if (!approved) return
    if (!db) { toast?.('اتصال دیتابیس در دسترس نیست.', 'error'); return }
    busyKey = key
    paintList()
    const { data, error } = await setModuleFlag(db, key, next)
    busyKey = null
    if (error) {
      toast?.(`ثبت تغییر ناموفق بود: ${errorText(error)}`, 'error')
      paintList()
      return
    }
    mod.enabled = data?.enabled ?? next
    if (data?.scope) mod.scope = data.scope
    if (data?.roles !== undefined) mod.roles = data.roles
    if (data?.rolled_out_percent !== undefined) mod.rolled_out_percent = data.rolled_out_percent
    onSaved?.(moduleState.list)
    toast?.(next ? 'ماژول فعال شد و در Audit ثبت شد.' : 'ماژول غیرفعال شد و در Audit ثبت شد.')
    window.dispatchEvent(new CustomEvent('sazeyar:module-flags-changed'))
    paint()
  }

  async function refreshDemo() {
    if (!db) return
    demo.loading = true
    demo.error = null
    paintDemo()
    const { data, error } = await db.rpc('ls_demo_status_070')
    demo.loading = false
    demo.loaded = true
    if (error) { demo.error = error; paintDemo(); return }
    demo.active = Boolean(data?.active)
    demo.lastRun = data?.last_run || null
    demo.counts = data?.counts || null
    paintDemo()
  }

  function paintDemo() {
    const host = el.querySelector('#ccDemoStatus')
    if (!host) return
    if (demo.busy) { host.innerHTML = '<p class="cc-panel-hint">در حال اجرا…</p>'; return }
    if (demo.loading) { host.innerHTML = '<p class="cc-panel-hint">در حال بررسی وضعیت دادهٔ نمایشی…</p>'; return }
    if (demo.error) { host.innerHTML = `<div class="cc-notice">وضعیت دادهٔ نمایشی خوانده نشد: ${esc(errorText(demo.error))}</div>`; return }
    const counts = demo.counts && typeof demo.counts === 'object'
      ? Object.entries(demo.counts).map(([key, value]) => `<li><span>${esc(DEMO_TABLE_FA[key] || 'رکورد')}</span><b>${Number(value).toLocaleString('fa-IR')}</b></li>`).join('')
      : ''
    const seededAt = demo.lastRun?.seeded_at ? dateFmt.format(new Date(demo.lastRun.seeded_at)) : ''
    host.innerHTML = `<div class="cc-notice ${demo.active ? 'cc-notice--ok' : ''}">
      <b>${demo.active ? 'حالت نمایشی فعال است' : 'دادهٔ نمایشی بارگذاری نشده'}</b>
      <p>${demo.active ? 'همهٔ رکوردهای نمایشی با عنوان «نمایشی» ثبت شده‌اند و با یک دکمه کامل پاک می‌شوند.' : 'برای دیدن پلتفرم در حالت «اوج فعالیت»، دادهٔ نمایشی را بارگذاری کنید.'}</p>
      ${seededAt ? `<small>آخرین بارگذاری: ${esc(seededAt)}</small>` : ''}
      ${counts ? `<ul class="cc-demo-counts">${counts}</ul>` : ''}
    </div>`
  }

  async function handleDemoSeed() {
    if (!db || !isSuper) return
    const approved = await confirmDialog(
      'بارگذاری دادهٔ نمایشی',
      'دادهٔ نمایشی برای نمایش اوج فعالیت پلتفرم ساخته می‌شود. همهٔ رکوردها «نمایشی» هستند و با یک دکمه پاک می‌شوند.',
      { confirmText: 'بارگذاری' }
    )
    if (!approved) return
    demo.busy = true
    demo.error = null
    paintDemo()
    const { data, error } = await db.rpc('ls_demo_seed_070')
    demo.busy = false
    if (error) { toast?.(`بارگذاری انجام نشد: ${errorText(error)}`, 'error'); await refreshDemo(); return }
    const orders = Number(data?.ls_orders || 0).toLocaleString('fa-IR')
    toast?.(`دادهٔ نمایشی بارگذاری شد (${orders} سفارش نمایشی).`)
    window.dispatchEvent(new CustomEvent('sazeyar:demo-changed'))
    await refreshDemo()
  }

  async function handleDemoPurge() {
    if (!db || !isSuper) return
    const input = el.querySelector('#ccDemoConfirm')
    if ((input?.value || '').trim() !== 'پاک کن') {
      toast?.('برای پاک‌سازی، عبارت «پاک کن» را دقیقاً در کادر بنویسید.', 'warning')
      input?.focus()
      return
    }
    const approved = await confirmDialog(
      'پاک‌سازی دادهٔ نمایشی',
      'همهٔ داده‌های نمایشی و حساب‌های demo.* حذف می‌شوند. این عمل بازگشت‌ناپذیر است.',
      { confirmText: 'پاک کن', danger: true }
    )
    if (!approved) return
    demo.busy = true
    demo.error = null
    paintDemo()
    const { error } = await db.rpc('ls_demo_purge_070', { p_confirm: 'پاک کن' })
    demo.busy = false
    if (error) { toast?.(`پاک‌سازی انجام نشد: ${errorText(error)}`, 'error'); await refreshDemo(); return }
    if (input) input.value = ''
    toast?.('دادهٔ نمایشی کامل پاک شد.')
    window.dispatchEvent(new CustomEvent('sazeyar:demo-changed'))
    await refreshDemo()
  }

  function shellMarkup() {
    return `<section class="cc-hero">
      <div class="cc-hero-copy">
        <span class="cc-eyebrow">METALINO · Enterprise Control Center</span>
        <h1>مرکز کنترل سازمانی</h1>
        <p>ماژول‌ها، دسترسی‌ها و پرچم‌های قابلیت در یک جای مستقل. هر تغییر ثبت و قابل پیگیری است.</p>
      </div>
      <div class="cc-hero-badge">نسخه ۱ · فاز ۲<small>${isSuper ? 'مدیر ارشد' : 'مشاهده محدود'}</small></div>
    </section>
    <section class="content-section cc-body">
      <div class="cc-tabs" role="tablist" aria-label="بخش‌های مرکز کنترل">
        <button type="button" role="tab" class="cc-tab" data-cc-tab="modules" aria-selected="${tab === 'modules'}">ماژول‌ها</button>
        <button type="button" role="tab" class="cc-tab" data-cc-tab="audit" aria-selected="${tab === 'audit'}">رویدادها</button>
        <button type="button" role="tab" class="cc-tab" data-cc-tab="settings" aria-selected="${tab === 'settings'}">تنظیمات</button>
        <button type="button" role="tab" class="cc-tab" data-cc-tab="access" aria-selected="${tab === 'access'}">دسترسی‌ها</button>
        <button type="button" role="tab" class="cc-tab" data-cc-tab="org" aria-selected="${tab === 'org'}">سازمان و رشد</button>
        ${canContent ? `<button type="button" role="tab" class="cc-tab" data-cc-tab="content" aria-selected="${tab === 'content'}">تولید و انتشار</button>` : ''}
        ${isSuper ? `<button type="button" role="tab" class="cc-tab" data-cc-tab="demo" aria-selected="${tab === 'demo'}">دادهٔ نمایشی</button>` : ''}
      </div>
      <div id="ccModulesPanel" ${tab === 'modules' ? '' : 'hidden'}>
        <div id="ccStats" class="cc-stats" aria-live="polite"></div>
        <div id="ccNotice"></div>
        <div class="cc-toolbar">
          <div class="cc-filters" role="group" aria-label="فیلتر وضعیت ماژول">${filterButtons()}</div>
          <div class="cc-tools">
            <div class="cc-motion" role="group" aria-label="حالت حرکت رابط">${motionButtons()}</div>
            <label class="cc-search"><span class="cc-sr">جست‌وجوی ماژول</span><input id="ccSearch" type="search" value="${esc(query)}" placeholder="جست‌وجوی نام یا کلید ماژول…" autocomplete="off"></label>
          </div>
        </div>
        <div class="cc-groups" id="ccList"></div>
      </div>
      <div id="ccAuditPanel" ${tab === 'audit' ? '' : 'hidden'}>
        <div class="cc-toolbar">
          <label class="cc-search"><span class="cc-sr">جست‌وجوی رویداد</span><input id="ccAuditSearch" type="search" value="${esc(audit.query)}" placeholder="جست‌وجو در عمل، موجودیت یا جزئیات…" autocomplete="off"></label>
          <label class="cc-search"><span class="cc-sr">فیلتر عمل</span><input id="ccAuditAction" type="search" value="${esc(audit.action)}" placeholder="عمل دقیق، مثل module.flag.set" autocomplete="off"></label>
          <button type="button" class="secondary-button" data-cc-audit-refresh>تازه‌سازی</button>
        </div>
        <div id="ccAuditNotice"></div>
        <div id="ccAuditList" class="cc-audit-list" aria-live="polite"></div>
        <div id="ccAuditPager" class="cc-pager"></div>
      </div>
      <div id="ccSettingsPanel" ${tab === 'settings' ? '' : 'hidden'}>
        <div class="cc-toolbar">
          <p class="cc-panel-hint">تاریخچه تنظیمات ظاهر. بازگشت به هر نسخه، یک نسخه جدید می‌سازد و در Audit ثبت می‌شود.</p>
          <button type="button" class="secondary-button" data-cc-settings-refresh>تازه‌سازی</button>
        </div>
        <div id="ccSettingsNotice"></div>
        <div id="ccSettingsList" class="cc-settings-list" aria-live="polite"></div>
      </div>
      <div id="ccAccessPanel" ${tab === 'access' ? '' : 'hidden'}>
        <div class="cc-toolbar">
          <p class="cc-panel-hint">ماتریس نقش × عمل. مبنای دسترسی از رجیستری می‌آید؛ هر تغییر، یک Override ثبت‌شده در Audit است. مدیر ارشد همیشه دسترسی کامل دارد.</p>
          <button type="button" class="secondary-button" data-cc-rbac-refresh>تازه‌سازی</button>
        </div>
        <div id="ccRbacNotice"></div>
        <div id="ccRbacMatrix"></div>
      </div>
      <div id="ccOrgPanel" ${tab === 'org' ? '' : 'hidden'}></div>
      ${canContent ? `<div id="ccContentPanel" ${tab === 'content' ? '' : 'hidden'}></div>` : ''}
      ${isSuper ? `<div id="ccDemoPanel" ${tab === 'demo' ? '' : 'hidden'}>
        <div class="cc-toolbar">
          <p class="cc-panel-hint">دادهٔ نمایشی، پلتفرم را در حالت «اوج فعالیت» نشان می‌دهد: سفارش‌ها در همهٔ مراحل، پرداخت، حمل، تیکت، استعلام، تسویه و گزارش. همهٔ رکوردها با عنوان «نمایشی» ثبت می‌شوند و با یک دکمه کامل پاک می‌شوند.</p>
          <button type="button" class="secondary-button" data-cc-demo-refresh>تازه‌سازی</button>
        </div>
        <div id="ccDemoNotice"></div>
        <div id="ccDemoStatus" class="cc-settings-list" aria-live="polite"></div>
        <div class="cc-demo-actions">
          <div>
            <button type="button" class="primary-button" data-cc-demo-seed>بارگذاری دادهٔ نمایشی</button>
            <p class="cc-panel-hint">حساب‌های نمایشی قبلی باید موجود باشند؛ در غیر این صورت ابتدا آن‌ها را بسازید.</p>
          </div>
          <div>
            <label class="cc-panel-hint" for="ccDemoConfirm">برای پاک‌سازی، عبارت «پاک کن» را در کادر بنویسید.</label>
            <div class="cc-demo-purge-row">
              <input id="ccDemoConfirm" type="text" autocomplete="off" placeholder="پاک کن">
              <button type="button" class="danger-button" data-cc-demo-purge>پاک‌سازی کامل دادهٔ نمایشی</button>
            </div>
          </div>
        </div>
      </div>` : ''}
    </section>`
  }

  function filterButtons() {
    const options = [['all', 'همه'], ['live', 'فعال'], ['beta', 'آزمایشی'], ['planned', 'در برنامه']]
    return options.map(([key, label]) => `<button type="button" class="cc-filter" data-cc-filter="${key}" aria-pressed="${filter === key}">${label}</button>`).join('')
  }

  function motionButtons() {
    const active = currentMotion()
    return MOTION_PRESETS.map(({ key, label }) => `<button type="button" class="cc-filter cc-filter--motion" data-cc-motion="${key}" aria-pressed="${active === key}" title="حالت حرکت این دستگاه">${label}</button>`).join('')
  }

  function paint() {
    el.querySelectorAll('[data-cc-tab]').forEach(button => {
      const active = button.dataset.ccTab === tab
      button.setAttribute('aria-selected', String(active))
      button.classList.toggle('is-active', active)
    })
    const modulesPanel = el.querySelector('#ccModulesPanel')
    const auditPanel = el.querySelector('#ccAuditPanel')
    const settingsPanel = el.querySelector('#ccSettingsPanel')
    const accessPanel = el.querySelector('#ccAccessPanel')
    const orgPanel = el.querySelector('#ccOrgPanel')
    const contentPanel = el.querySelector('#ccContentPanel')
    const demoPanel = el.querySelector('#ccDemoPanel')
    if (modulesPanel) modulesPanel.hidden = tab !== 'modules'
    if (auditPanel) auditPanel.hidden = tab !== 'audit'
    if (settingsPanel) settingsPanel.hidden = tab !== 'settings'
    if (accessPanel) accessPanel.hidden = tab !== 'access'
    if (orgPanel) {
      orgPanel.hidden = tab !== 'org'
      if (tab === 'org' && !enterpriseMount && db) enterpriseMount = mountEnterpriseCenter(orgPanel, { db, role, toast })
    }
    if (contentPanel) {
      contentPanel.hidden = tab !== 'content'
      if (tab === 'content' && !contentMount) contentMount = mountContentStudio(contentPanel, { db, toast, role })
    }
    if (demoPanel) demoPanel.hidden = tab !== 'demo'
    if (tab === 'demo') {
      paintDemo()
      return
    }
    if (tab === 'modules') {
      paintStats()
      paintNotice()
      paintList()
      return
    }
    if (tab === 'audit') {
      paintAudit()
      return
    }
    if (tab === 'settings') {
      paintSettings()
      return
    }
    if (tab === 'content') return
    paintRbac()
  }

  function paintStats() {
    const host = el.querySelector('#ccStats')
    if (!host) return
    const list = moduleState.list
    if (!list.length) { host.innerHTML = ''; return }
    const count = state => list.filter(item => item.status === state).length
    const activeFlags = list.filter(item => item.flag_key && item.enabled).length
    host.innerHTML = [
      ['کل ماژول‌ها', list.length],
      ['فعال', count('live')],
      ['آزمایشی', count('beta')],
      ['در برنامه', count('planned')],
      ['فلگ روشن', activeFlags]
    ].map(([label, value]) => `<div class="cc-stat"><span>${label}</span><b class="num">${value}</b></div>`).join('')
  }

  function paintNotice() {
    const host = el.querySelector('#ccNotice')
    if (!host) return
    if (moduleState.loading && !moduleState.list.length) {
      host.innerHTML = '<div class="cc-notice cc-notice--info">در حال خواندن رجیستری ماژول از دیتابیس…</div>'
      return
    }
    if (moduleState.migrationReady === false || isMissingFunction(moduleState.error)) {
      host.innerHTML = `<div class="cc-notice cc-notice--warn">
        <b>زیرساخت مرکز کنترل هنوز روی این دیتابیس اجرا نشده است.</b>
        <p>پس از تأیید شما، فایل <code>supabase/migrations/050_module_registry.sql</code> باید در SQL Editor اجرا شود. تا آن زمان هیچ تغییری ثبت نمی‌شود و همه سوییچ‌ها غیرفعال هستند.</p>
        <button type="button" class="secondary-button" data-cc-retry>بررسی دوباره</button>
      </div>`
      return
    }
    if (moduleState.error) {
      host.innerHTML = `<div class="cc-notice cc-notice--warn"><b>خواندن رجیستری ناموفق بود.</b><p>${esc(errorText(moduleState.error))}</p><button type="button" class="secondary-button" data-cc-retry>تلاش دوباره</button></div>`
      return
    }
    host.innerHTML = ''
  }

  function paintList() {
    const host = el.querySelector('#ccList')
    if (!host) return
    const list = visible()
    if (moduleState.loading && !moduleState.list.length) { host.innerHTML = '<div class="cc-skeleton"></div><div class="cc-skeleton"></div><div class="cc-skeleton"></div>'; return }
    if (!list.length) {
      host.innerHTML = `<div class="panel cc-empty"><b>ماژولی با این فیلتر پیدا نشد.</b><p>${moduleState.list.length ? 'عبارت جست‌وجو یا فیلتر را تغییر دهید.' : 'رجیستری از دیتابیس دریافت نشد.'}</p></div>`
      return
    }
    const groups = new Map()
    for (const mod of list) {
      const phase = PHASE_LABEL[mod.phase] || `فاز ${mod.phase}`
      if (!groups.has(phase)) groups.set(phase, [])
      groups.get(phase).push(mod)
    }
    host.innerHTML = [...groups.entries()].map(([phase, items]) => `<section class="cc-group"><h2>${esc(phase)}</h2><div class="cc-grid">${items.map(card).join('')}</div></section>`).join('')
  }

  function visible() {
    const term = query.toLowerCase()
    return moduleState.list.filter(mod => {
      if (filter !== 'all' && mod.status !== filter) return false
      if (!term) return true
      return `${mod.title} ${mod.key} ${mod.description || ''}`.toLowerCase().includes(term)
    })
  }

  function paintAudit() {
    const list = el.querySelector('#ccAuditList')
    const notice = el.querySelector('#ccAuditNotice')
    const pager = el.querySelector('#ccAuditPager')
    if (!list || !notice || !pager) return
    if (audit.loading && !audit.rows.length) {
      notice.innerHTML = '<div class="cc-notice cc-notice--info">در حال خواندن Audit Log…</div>'
    } else if (audit.error) {
      notice.innerHTML = isMissingFunction(audit.error)
        ? `<div class="cc-notice cc-notice--warn"><b>جست‌وجوی Audit هنوز روی این دیتابیس فعال نیست.</b><p>پس از تأیید شما، فایل <code>supabase/migrations/052_audit_search.sql</code> باید در SQL Editor اجرا شود.</p></div>`
        : `<div class="cc-notice cc-notice--warn"><b>خواندن رویدادها ناموفق بود.</b><p>${esc(errorText(audit.error))}</p></div>`
    } else {
      notice.innerHTML = ''
    }
    if (!audit.rows.length) {
      list.innerHTML = audit.loading
        ? '<div class="cc-skeleton"></div><div class="cc-skeleton"></div>'
        : audit.loaded && !audit.error
          ? '<div class="panel cc-empty"><b>رویدادی با این فیلتر پیدا نشد.</b></div>'
          : ''
    } else {
      list.innerHTML = audit.rows.map(auditRow).join('')
    }
    const from = audit.offset + 1
    const to = audit.offset + audit.rows.length
    pager.innerHTML = audit.total
      ? `<span class="cc-pager-info">${from.toLocaleString('fa-IR')} تا ${to.toLocaleString('fa-IR')} از ${audit.total.toLocaleString('fa-IR')} رویداد</span>
         <div class="cc-pager-actions">
           <button type="button" class="secondary-button" data-cc-audit-page="prev" ${audit.offset === 0 ? 'disabled' : ''}>قبلی</button>
           <button type="button" class="secondary-button" data-cc-audit-page="next" ${to >= audit.total ? 'disabled' : ''}>بعدی</button>
         </div>`
      : ''
  }

  function auditRow(row) {
    const when = row.created_at ? dateFmt.format(new Date(row.created_at)) : '—'
    return `<article class="cc-audit-row">
      <div class="cc-audit-main">
        <span class="cc-audit-action">${esc(row.action)}</span>
        <span class="cc-audit-meta">${esc(row.entity_type || 'بدون موجودیت')} · ${esc(when)}</span>
        <span class="cc-audit-actor">${row.actor_id ? esc(String(row.actor_id).slice(0, 8)) : 'سیستم'}</span>
      </div>
      <details><summary>جزئیات</summary><pre>${esc(JSON.stringify(row.metadata ?? {}, null, 2))}</pre></details>
    </article>`
  }

  async function refreshPermissions() {
    if (!db) return
    permissions.loading = true
    permissions.error = null
    paintRbac()
    const { data, error } = await db.rpc('ls_list_permissions_053')
    permissions.loading = false
    permissions.loaded = true
    if (error) {
      permissions.error = error
      paintRbac()
      return
    }
    permissions.actions = Array.isArray(data?.actions) ? data.actions : []
    permissions.roles = Array.isArray(data?.roles) ? data.roles : []
    permissions.modules = Array.isArray(data?.modules) ? data.modules : []
    permissions.canManage = Boolean(data?.can_manage)
    const keys = permissions.modules.map(mod => mod.key)
    if (!keys.includes(permissions.selected)) permissions.selected = keys[0] || null
    paintRbac()
  }

  function resolvedPermission(mod, role, action) {
    if (role === 'super_admin') return true
    const override = mod.overrides?.[`${role}:${action}`]
    if (override) return Boolean(override.allowed)
    return action === 'view' && Array.isArray(mod.permission) && mod.permission.includes(role)
  }

  async function handlePermissionToggle(role, action) {
    const mod = permissions.modules.find(item => item.key === permissions.selected)
    if (!mod || role === 'super_admin' || !isSuper) return
    const next = !resolvedPermission(mod, role, action)
    const approved = await confirmDialog(
      next ? 'اعطای دسترسی' : 'سلب دسترسی',
      `«${ROLE_FA[role] || role}» برای عمل «${PERMISSION_FA[action] || action}» در «${mod.title}» ${next ? 'مجاز' : 'غیرمجاز'} می‌شود. تغییر در Audit ثبت می‌شود.`,
      { confirmText: next ? 'اعطا کن' : 'سلب کن', danger: !next }
    )
    if (!approved) return
    if (!db) { toast?.('اتصال دیتابیس در دسترس نیست.', 'error'); return }
    permissions.busy = `${role}:${action}`
    paintRbac()
    const { data, error } = await db.rpc('ls_set_permission_053', {
      p_role: role,
      p_module_key: mod.key,
      p_action: action,
      p_allowed: next
    })
    permissions.busy = null
    if (error) {
      toast?.(`ثبت دسترسی ناموفق بود: ${errorText(error)}`, 'error')
      paintRbac()
      return
    }
    mod.overrides = { ...(mod.overrides || {}), [`${role}:${action}`]: { allowed: Boolean(data?.allowed ?? next) } }
    toast?.('دسترسی به‌روزرسانی شد و در Audit ثبت شد.')
    paintRbac()
  }

  function paintRbac() {
    const host = el.querySelector('#ccRbacMatrix')
    const notice = el.querySelector('#ccRbacNotice')
    if (!host || !notice) return
    if (permissions.loading && !permissions.modules.length) {
      notice.innerHTML = '<div class="cc-notice cc-notice--info">در حال خواندن ماتریس دسترسی…</div>'
      host.innerHTML = '<div class="cc-skeleton"></div>'
      return
    }
    if (permissions.error) {
      notice.innerHTML = isMissingFunction(permissions.error)
        ? `<div class="cc-notice cc-notice--warn"><b>ماتریس دسترسی هنوز روی این دیتابیس فعال نیست.</b><p>پس از تأیید شما، فایل <code>supabase/migrations/053_rbac_matrix.sql</code> باید در SQL Editor اجرا شود.</p></div>`
        : `<div class="cc-notice cc-notice--warn"><b>خواندن ماتریس دسترسی ناموفق بود.</b><p>${esc(errorText(permissions.error))}</p></div>`
      host.innerHTML = ''
      return
    }
    notice.innerHTML = ''
    const mod = permissions.modules.find(item => item.key === permissions.selected)
    if (!mod) {
      host.innerHTML = '<div class="panel cc-empty"><b>ماژولی برای نمایش دسترسی‌ها پیدا نشد.</b></div>'
      return
    }
    const options = permissions.modules.map(item => `<option value="${esc(item.key)}" ${item.key === mod.key ? 'selected' : ''}>${esc(item.title)} — ${esc(item.key)}</option>`).join('')
    host.innerHTML = `<div class="cc-rbac-head">
      <label class="cc-rbac-select"><span>ماژول</span><select id="ccRbacModule">${options}</select></label>
      <span class="cc-rbac-state">${isSuper ? 'قابل ویرایش توسط مدیر ارشد' : 'فقط خواندنی'}</span>
    </div>
    <div class="cc-matrix-wrap"><table class="cc-matrix">
      <thead><tr><th scope="col">عمل</th>${permissions.roles.map(role => `<th scope="col">${esc(ROLE_FA[role] || role)}</th>`).join('')}</tr></thead>
      <tbody>${permissions.actions.map(action => `<tr><th scope="row">${esc(PERMISSION_FA[action] || action)}</th>${permissions.roles.map(role => {
        const allowed = resolvedPermission(mod, role, action)
        const locked = !isSuper || role === 'super_admin'
        const busy = permissions.busy === `${role}:${action}`
        return `<td><button type="button" class="cc-cell ${allowed ? 'is-on' : 'is-off'}" data-rbac-cell data-rbac-role="${esc(role)}" data-rbac-action="${esc(action)}" aria-pressed="${allowed}" aria-label="${esc(ROLE_FA[role] || role)} · ${esc(PERMISSION_FA[action] || action)}" ${locked ? 'disabled' : ''} ${busy ? 'aria-busy="true"' : ''}>${allowed ? '✓' : '✕'}</button></td>`
      }).join('')}</tr>`).join('')}</tbody>
    </table></div>`
  }

  async function refreshSettings() {
    if (!db) return
    settings.loading = true
    settings.error = null
    paintSettings()
    const { data, error } = await db.rpc('ls_list_settings_versions_051', { p_key: 'appearance', p_limit: 20 })
    settings.loading = false
    settings.loaded = true
    if (error) {
      settings.error = error
      paintSettings()
      return
    }
    settings.versions = Array.isArray(data?.versions) ? data.versions : []
    paintSettings()
  }

  async function handleRestore(versionId) {
    const version = settings.versions.find(item => String(item.id) === String(versionId))
    if (!version || !isSuper) return
    const approved = await confirmDialog(
      'بازگشت نسخه تنظیمات',
      `نسخه ${version.version} (${ACTION_FA[version.action] || version.action}) جایگزین پالت فعلی می‌شود. این عمل یک نسخه جدید می‌سازد و در Audit ثبت می‌شود.`,
      { confirmText: 'بازگردان', danger: true }
    )
    if (!approved) return
    if (!db) { toast?.('اتصال دیتابیس در دسترس نیست.', 'error'); return }
    restoringId = version.id
    paintSettings()
    const { data: current } = await db.from('ls_appearance_settings_049').select('updated_at').eq('id', 1).maybeSingle()
    const { error } = await db.rpc('ls_restore_settings_051', {
      p_version_id: Number(version.id),
      p_expected_updated_at: current?.updated_at || null
    })
    restoringId = null
    if (error) {
      toast?.(`بازگشت نسخه ناموفق بود: ${errorText(error)}`, 'error')
      paintSettings()
      return
    }
    const palette = await loadAppearance(db)
    applyAppearance(palette)
    onAppearanceRestored?.(palette)
    toast?.(`نسخه ${version.version} بازگردانی شد و در Audit ثبت شد.`)
    await refreshSettings()
  }

  function paintSettings() {
    const list = el.querySelector('#ccSettingsList')
    const notice = el.querySelector('#ccSettingsNotice')
    if (!list || !notice) return
    if (settings.loading && !settings.versions.length) {
      notice.innerHTML = '<div class="cc-notice cc-notice--info">در حال خواندن تاریخچه تنظیمات…</div>'
    } else if (settings.error) {
      notice.innerHTML = isMissingFunction(settings.error)
        ? `<div class="cc-notice cc-notice--warn"><b>تاریخچه تنظیمات هنوز روی این دیتابیس فعال نیست.</b><p>پس از تأیید شما، فایل <code>supabase/migrations/051_settings_versions.sql</code> باید در SQL Editor اجرا شود.</p></div>`
        : `<div class="cc-notice cc-notice--warn"><b>خواندن تاریخچه تنظیمات ناموفق بود.</b><p>${esc(errorText(settings.error))}</p></div>`
    } else {
      notice.innerHTML = ''
    }
    if (!settings.versions.length) {
      list.innerHTML = settings.loading
        ? '<div class="cc-skeleton"></div>'
        : settings.loaded && !settings.error
          ? '<div class="panel cc-empty"><b>هنوز نسخه‌ای ثبت نشده است.</b></div>'
          : ''
      return
    }
    list.innerHTML = settings.versions.map((version, index) => settingsRow(version, index === 0)).join('')
  }

  function settingsRow(version, isCurrent) {
    const snapshot = version.snapshot || {}
    const when = version.created_at ? dateFmt.format(new Date(version.created_at)) : '—'
    const swatches = ['primary_color', 'accent_color', 'background_color']
      .map(key => `<i class="cc-swatch" style="background:${esc(snapshot[key] || '#000')}" title="${esc(key)}"></i>`)
      .join('')
    return `<article class="cc-settings-row" data-version="${esc(version.version)}">
      <div class="cc-settings-main">
        <span class="cc-settings-version">نسخه ${esc(version.version)}</span>
        <span class="cc-pill cc-pill--${esc(version.action)}">${ACTION_FA[version.action] || esc(version.action)}</span>
        <span class="cc-swatches">${swatches}</span>
        <span class="cc-audit-meta">${esc(when)}</span>
        <span class="cc-audit-actor">${version.actor_id ? esc(String(version.actor_id).slice(0, 8)) : 'سیستم'}</span>
      </div>
      ${isCurrent
        ? '<span class="cc-locked">نسخه جاری</span>'
        : `<button type="button" class="secondary-button" data-cc-restore="${esc(version.id)}" ${restoringId === version.id ? 'aria-busy="true"' : ''}>بازگرداندن</button>`}
    </article>`
  }

  function card(mod) {
    const canToggle = isSuper && Boolean(mod.flag_key) && ['live', 'beta'].includes(mod.status) && moduleState.migrationReady !== false
    const roles = Array.isArray(mod.permission) ? mod.permission : []
    const switchLabel = mod.flag_key
      ? (mod.enabled ? 'روشن' : 'خاموش')
      : 'بدون فلگ'
    const planned = mod.status === 'planned'
    return `<article class="cc-card cc-card--${esc(mod.status)}" data-module="${esc(mod.key)}">
      <header>
        <div>
          <span class="cc-key">${esc(mod.key)}</span>
          <h3>${esc(mod.title)}</h3>
        </div>
        <span class="cc-pill cc-pill--${esc(mod.status)}">${STATUS_FA[mod.status] || esc(mod.status)}</span>
      </header>
      <p class="cc-desc">${esc(mod.description || 'بدون توضیح')}</p>
      <div class="cc-meta">
        <span>فاز ${esc(mod.phase)}</span>
        ${mod.route ? `<span class="cc-route">#/${esc(mod.route)}</span>` : '<span>بدون مسیر عمومی</span>'}
        ${mod.parent ? `<span>زیرمجموعه ${esc(mod.parent)}</span>` : ''}
      </div>
      <div class="cc-roles">${roles.map(r => `<span>${ROLE_FA[r] || esc(r)}</span>`).join('')}</div>
      <footer>
        <div class="cc-flag">
          <b>${esc(mod.flag_key || '—')}</b>
          <small>${esc(switchLabel)}</small>
        </div>
        ${planned
          ? `<span class="cc-locked">در فاز ${esc(mod.phase)} پیاده‌سازی می‌شود</span>`
          : mod.flag_key
            ? `<button type="button" class="cc-switch ${mod.enabled ? 'is-on' : ''}" role="switch" aria-checked="${Boolean(mod.enabled)}" aria-label="تغییر وضعیت ${esc(mod.title)}" data-cc-toggle="${esc(mod.key)}" ${canToggle ? '' : 'disabled'} ${busyKey === mod.key ? 'aria-busy="true"' : ''}><span></span></button>`
            : '<span class="cc-locked">بدون پرچم قابل تغییر</span>'}
      </footer>
      ${isSuper ? '' : '<p class="cc-readonly">فقط مدیر ارشد می‌تواند وضعیت را تغییر دهد.</p>'}
    </article>`
  }

  return { destroy() { contentMount?.destroy?.(); contentMount = null; enterpriseMount?.destroy?.(); enterpriseMount = null; clearTimeout(auditTimer); el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); el.removeEventListener('change', onChange) } }
}