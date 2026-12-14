import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { registerHooks } from 'node:module'
import { navigationGroups, routeAvailable, ROUTES } from '../src/routes.js'
import { accountNavigationHtml } from '../src/accountNavigation.js'
import { preferredAgent, pickAgent, replyText } from '../src/assistantPage.js'
import { detectPlatform, isStandalone, pwaModalBodyHtml, pwaInstallSectionHtml, IOS_STEPS, ANDROID_STEPS } from '../src/pwa.js'

const brandUrl = new URL('../src/brand.js', import.meta.url).href
registerHooks({
  load(url, context, nextLoad) {
    if (url === brandUrl) {
      return { format: 'module', shortCircuit: true, source: 'export const brandFull=\'\';export const brandMark=\'\';export const brandInverseFull=\'\';export const brandInverseMark=\'\';' }
    }
    return nextLoad(url, context)
  }
})
const { deskSidebarHtml, deskTopbarHtml, deskDrawerHtml } = await import('../src/deskShell.js')

const root = new URL('..', import.meta.url)
const read = path => fs.readFileSync(new URL(path, root), 'utf8')
const icon = () => '<svg class="icon"></svg>'
const ctx = (role, extra = {}) => ({ user: { id: 'u1' }, role, workspaces: ['ws'], flags: {}, permissions: new Set(), ...extra })

const ACCOUNT_ROUTES = Object.values(ROUTES).filter(route => route.group).map(route => route.key)

const ROLE_MATRIX = {
  customer: ['customer', 'orders', 'rfq', 'tickets', 'ai', 'vendorOnboarding', 'credit', 'crmform', 'companies', 'calc3d', 'mapfreight', 'documents', 'favorites', 'settings', 'guide', 'staff'],
  vendor_owner: ['vendor', 'orders', 'rfq', 'tickets', 'ai', 'prices', 'inventory', 'ads', 'vendorOnboarding', 'vendorFinance', 'credit', 'crmform', 'companies', 'calc3d', 'mapfreight', 'documents', 'favorites', 'settings', 'guide', 'staff'],
  vendor_staff: ['vendor', 'orders', 'rfq', 'tickets', 'ai', 'prices', 'inventory', 'ads', 'vendorFinance', 'credit', 'crmform', 'companies', 'calc3d', 'mapfreight', 'documents', 'favorites', 'settings', 'guide', 'staff'],
  admin: ['vendor', 'admin', 'operations', 'orders', 'rfq', 'preinvoice', 'warehouse', 'tickets', 'ai', 'prices', 'inventory', 'ads', 'finance', 'credit', 'crm', 'crmform', 'users', 'contactRequests', 'companies', 'carriers', 'calc3d', 'mapfreight', 'documents', 'favorites', 'settings', 'guide', 'staff', 'reports', 'intl', 'content', 'theme'],
  super_admin: ['vendor', 'admin', 'operations', 'orders', 'rfq', 'preinvoice', 'warehouse', 'tickets', 'ai', 'prices', 'inventory', 'ads', 'finance', 'credit', 'crm', 'crmform', 'users', 'contactRequests', 'companies', 'carriers', 'calc3d', 'mapfreight', 'documents', 'favorites', 'settings', 'guide', 'staff', 'reports', 'intl', 'content', 'theme', 'control'],
  operations: ['operations', 'orders', 'rfq', 'tickets', 'ai', 'crm', 'crmform', 'carriers', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff', 'reports', 'intl', 'content'],
  support: ['operations', 'orders', 'rfq', 'tickets', 'ai', 'crm', 'crmform', 'carriers', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff', 'reports'],
  qc: ['operations', 'orders', 'rfq', 'ai', 'crmform', 'carriers', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff', 'reports'],
  marketer: ['orders', 'rfq', 'preinvoice', 'ai', 'crm', 'crmform', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff'],
  sales_agent: ['orders', 'rfq', 'preinvoice', 'ai', 'crm', 'crmform', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff'],
  sales_manager: ['orders', 'rfq', 'preinvoice', 'warehouse', 'ai', 'crm', 'crmform', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff'],
  finance_agent: ['orders', 'rfq', 'preinvoice', 'ai', 'crmform', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff'],
  warehouse_agent: ['orders', 'rfq', 'warehouse', 'ai', 'crmform', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff'],
  office_agent: ['orders', 'rfq', 'preinvoice', 'warehouse', 'ai', 'prices', 'crmform', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff'],
  tech_manager: ['orders', 'rfq', 'ai', 'crmform', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff'],
  tech_support: ['orders', 'rfq', 'ai', 'crmform', 'calc3d', 'mapfreight', 'settings', 'guide', 'staff']
}

test('every role sees exactly the management sections allowed for it', () => {
  assert.equal(Object.keys(ROLE_MATRIX).length, 16)
  assert.equal(new Set(Object.keys(ROLE_MATRIX)).size, 16)
  for (const [role, expected] of Object.entries(ROLE_MATRIX)) {
    const seen = navigationGroups(ctx(role)).flatMap(group => group.routes.map(route => route.key))
    assert.deepEqual([...seen].sort(), [...expected].sort(), `${role} navigation sections`)
    for (const key of expected) assert.equal(routeAvailable(key, ctx(role)), true, `${role} can open ${key}`)
    for (const key of ACCOUNT_ROUTES.filter(key => !expected.includes(key))) {
      assert.equal(routeAvailable(key, ctx(role)), false, `${role} must not open ${key}`)
    }
    const groups = navigationGroups(ctx(role))
    for (const group of groups) {
      assert.ok(group.routes.length > 0)
      for (const route of group.routes) assert.equal(route.group, group.key)
    }
    const flat = groups.flatMap(group => group.routes.map(route => route.key))
    assert.equal(new Set(flat).size, flat.length, `${role} has no duplicate route in navigation`)
  }
})

test('workspace routes stay hidden without a workspace and module flags/permissions hide sections for every role', () => {
  for (const role of Object.keys(ROLE_MATRIX)) {
    const noWorkspace = navigationGroups(ctx(role, { workspaces: [] })).flatMap(group => group.routes.map(route => route.key))
    assert.equal(noWorkspace.includes('staff'), false, `${role} staff hidden without workspace`)
    const flagged = navigationGroups(ctx(role, { flags: { 'sales.preinvoice': false, 'core.orders': false, 'support.ticketing': false } })).flatMap(group => group.routes.map(route => route.key))
    for (const blocked of ['preinvoice', 'orders', 'tickets']) assert.equal(flagged.includes(blocked), false, `${role} ${blocked} hidden by flag`)
    const denied = navigationGroups(ctx(role, { permissions: new Set(['core.ai_gateway', 'sales.crm']) })).flatMap(group => group.routes.map(route => route.key))
    assert.equal(denied.includes('ai'), false)
    assert.equal(denied.includes('crm'), false)
  }
})

test('panel sidebar, topbar and drawer markup expose only permitted routes for each role', () => {
  for (const [role, expected] of Object.entries(ROLE_MATRIX)) {
    const context = ctx(role)
    const allowed = new Set(expected)
    const shared = { view: expected[0], counts: {}, icon, name: 'کاربر آزمون', roleText: 'نقش', ...context }
    const sidebar = deskSidebarHtml(shared)
    const sideLinks = [...sidebar.matchAll(/data-go="([^"]+)"/g)].map(match => match[1]).filter(key => ACCOUNT_ROUTES.includes(key))
    assert.deepEqual([...new Set(sideLinks)].sort(), [...expected].sort(), `${role} sidebar links`)
    for (const key of ACCOUNT_ROUTES) {
      if (!allowed.has(key)) assert.equal(sidebar.includes(`data-go="${key}"`), false, `${role} sidebar leaks ${key}`)
    }
    assert.match(sidebar, /aria-label="خروج از حساب"/)
    assert.match(sidebar, /href="#\/settings"/)

    const noAccountNav = deskDrawerHtml({ ...shared, view: 'home', accountNav: '' })
    const drawerLinks = [...noAccountNav.matchAll(/data-go="([^"]+)"/g)].map(match => match[1]).filter(key => ACCOUNT_ROUTES.includes(key))
    assert.deepEqual([...new Set(drawerLinks)].sort(), [...expected].sort(), `${role} drawer full navigation`)
    for (const key of ACCOUNT_ROUTES) {
      if (!allowed.has(key)) assert.equal(noAccountNav.includes(`data-go="${key}"`), false, `${role} drawer leaks ${key}`)
    }
    assert.match(noAccountNav, /class="dsk-drawer-account"/)
    assert.match(noAccountNav, /class="dsk-drawer-panel-link"/)
    assert.match(noAccountNav, /data-pwa-install/)
    assert.match(noAccountNav, /onclick="app\.signOut\(\)"/)

    const view = expected[0]
    const accountNav = accountNavigationHtml(view, context, {})
    const drawer = deskDrawerHtml({ ...shared, view, accountNav })
    for (const key of ACCOUNT_ROUTES) {
      if (!allowed.has(key)) assert.equal(drawer.includes(`data-go="${key}"`), false, `${role} drawer account nav leaks ${key}`)
    }
    for (const match of drawer.matchAll(/data-go="([^"]+)"/g)) {
      assert.ok(allowed.has(match[1]) || match[1] === 'products' || match[1] === 'home', `${role} drawer link ${match[1]} must be permitted`)
    }
  }

  const topbar = deskTopbarHtml({ view: 'customer', groupLabel: 'کار روزانه', inbox: '', icon, dark: false })
  assert.doesNotMatch(topbar, /dsk-user-chip|header-account|header-panel-link|header-logout|data-go="admin"/)
  assert.match(topbar, /data-pwa-install/)
  assert.match(topbar, /data-dsk-menu-open/)
})

test('assistant page is pure chat with role-scoped agent selection', () => {
  const source = read('src/assistantPage.js')
  assert.ok(source.includes('data-assistant-form'))
  assert.ok(source.includes('data-assistant-input'))
  assert.ok(source.includes('data-assistant-messages'))
  assert.ok(source.includes('data-assistant-new'))
  assert.ok(source.includes("request('/ai/chat'"))
  for (const forbidden of ['data-assistant-agent', 'data-assistant-locale', 'data-assistant-conversation', 'assistant-history', 'assistant-toolbar', 'assistant-approval', 'assistant-citations', 'assistant-speak', 'data-assistant-mic', 'speechSynthesis', 'webkitSpeechRecognition', 'data-assistant-refresh', 'assistant-scope', 'assistant-status']) {
    assert.equal(source.includes(forbidden), false, `assistant page must not render ${forbidden}`)
  }
  const main = read('src/main.js')
  assert.ok(main.includes("!['login','signup','resetPassword','ai'].includes(state.view)"))
  assert.deepEqual(preferredAgent('customer'), 'orchestrator')
  assert.deepEqual(preferredAgent('vendor_owner'), 'seller')
  assert.deepEqual(preferredAgent('vendor_staff'), 'seller')
  assert.deepEqual(preferredAgent('qc'), 'quality_compliance')
  assert.deepEqual(preferredAgent('operations'), 'logistics')
  assert.deepEqual(preferredAgent('admin'), 'orchestrator')
  const scoped = [{ code: 'logistics' }, { code: 'support' }]
  assert.equal(pickAgent(scoped, 'operations'), 'logistics')
  assert.equal(pickAgent(scoped, 'vendor_owner'), 'logistics')
  assert.equal(pickAgent([{ code: 'orchestrator' }, { code: 'buyer' }], 'customer'), 'orchestrator')
  assert.equal(pickAgent([], 'qc'), 'quality_compliance')
  assert.equal(replyText({ output: { summary: 'خلاصه', answer: 'پاسخ کامل' } }), 'پاسخ کامل')
  assert.equal(replyText({ output: { summary: 'خلاصه', answer: '' } }), 'خلاصه')
  assert.equal(replyText({ content: 'متن ساده' }), 'متن ساده')
  assert.equal(replyText({}), '')
})

test('PWA manifest, icons, service worker and install UI cover iPhone and Android for everyone', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'))
  assert.equal(manifest.short_name, 'متالینو')
  assert.equal(manifest.lang, 'fa')
  assert.equal(manifest.dir, 'rtl')
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.start_url, './')
  assert.equal(manifest.scope, './')
  assert.equal(manifest.theme_color, '#0C2019')
  assert.ok(manifest.icons.some(icon => icon.src === './icons/icon-192.png' && icon.sizes === '192x192'))
  assert.ok(manifest.icons.some(icon => icon.src === './icons/icon-512.png' && icon.sizes === '512x512'))
  assert.ok(manifest.icons.some(icon => icon.src === './icons/icon-maskable-512.png' && icon.sizes === '512x512' && icon.purpose === 'maskable'))

  const pngSize = path => {
    const buffer = fs.readFileSync(new URL(path, root))
    assert.equal(buffer.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)]
  }
  assert.deepEqual(pngSize('public/icons/icon-192.png'), [192, 192])
  assert.deepEqual(pngSize('public/icons/icon-512.png'), [512, 512])
  assert.deepEqual(pngSize('public/icons/icon-maskable-512.png'), [512, 512])
  assert.deepEqual(pngSize('public/icons/apple-touch-icon.png'), [180, 180])

  const html = read('index.html')
  assert.match(html, /rel="manifest" href="\.\/manifest\.webmanifest"/)
  assert.match(html, /apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png"/)
  assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/)
  assert.match(html, /name="apple-mobile-web-app-title" content="متالینو"/)

  const sw = read('public/sw.js')
  assert.ok(sw.includes("request.method !== 'GET'"))
  assert.ok(sw.includes("url.origin !== self.location.origin"))
  for (const skipped of ["'/functions/'", "'/auth/'", "'/rest/'", "'/storage/'", "'/realtime/'"]) assert.ok(sw.includes(skipped), `sw skips ${skipped}`)
  assert.ok(sw.includes("request.mode === 'navigate'"))
  assert.ok(sw.includes('caches.match'))

  assert.equal(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'), 'ios')
  assert.equal(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), 'ios')
  assert.equal(detectPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'), 'android')
  assert.equal(detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36'), 'other')
  assert.equal(isStandalone(() => ({ matches: true })), true)
  assert.equal(isStandalone(() => ({ matches: false })), false)

  const manual = pwaModalBodyHtml({ installed: false, platform: 'ios', canPrompt: false })
  assert.ok(manual.includes('اشتراک‌گذاری'))
  assert.ok(manual.includes('افزودن به صفحهٔ اصلی'))
  assert.ok(manual.includes('اندروید') && manual.includes('نصب برنامه'))
  assert.ok(manual.includes('data-pwa-platform="ios"'))
  const direct = pwaModalBodyHtml({ installed: false, platform: 'android', canPrompt: true })
  assert.ok(direct.includes('data-pwa-install-cta'))
  assert.ok(direct.includes('نصب مستقیم متالینو'))
  const installed = pwaModalBodyHtml({ installed: true, platform: 'ios', canPrompt: false })
  assert.ok(installed.includes('نصب است'))
  assert.equal(installed.includes('data-pwa-install-cta'), false)

  const section = pwaInstallSectionHtml()
  assert.ok(section.includes('data-pwa-install'))
  assert.ok(section.includes('نصب متالینو روی گوشی'))
  for (const step of [...IOS_STEPS, ...ANDROID_STEPS]) assert.ok(section.includes(step))

  const main = read('src/main.js')
  assert.ok(main.includes("import { initPwa, openPwaModal, pwaInstallSectionHtml } from './pwa.js'"))
  assert.ok(main.includes('initPwa({ enableServiceWorker: import.meta.env.PROD })'))
  assert.ok(main.includes('data-pwa-install'))
  assert.ok(main.includes('date-pwa-install') === false)
  assert.ok(main.includes('pwaInstallSectionHtml()'))
  assert.ok(read('src/ref/header.html').includes('{{DRAWER_INSTALL}}'))
  assert.ok(read('src/deskShell.js').includes('data-pwa-install'))
  assert.ok(read('src/pwa.css').includes('.pwa-modal'))
})
