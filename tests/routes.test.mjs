import test from 'node:test'
import assert from 'node:assert/strict'
import { ROUTES, VIEW_MODULE_MAP, ACCOUNT_VIEWS, routeBlock, navigationGroups } from '../src/routes.js'
import { VALID_ROLES, ADMIN_ROLES, SALES_ROLES } from '../src/roles.js'
import { dockItems } from '../src/mobileDock.js'
import { accountNavigationHtml } from '../src/accountNavigation.js'

const previous = {
  credit: ['customer', 'vendor_owner', 'vendor_staff', ...ADMIN_ROLES],
  documents: ['customer', 'vendor_owner', 'vendor_staff', ...ADMIN_ROLES],
  companies: ['customer', 'vendor_owner', 'vendor_staff', ...ADMIN_ROLES],
  favorites: ['customer', 'vendor_owner', 'vendor_staff', ...ADMIN_ROLES],
  customer: ['customer'], vendorOnboarding: ['customer', 'vendor_owner'],
  vendor: ['vendor_owner', 'vendor_staff', ...ADMIN_ROLES], vendorFinance: ['vendor_owner', 'vendor_staff'],
  inventory: ['vendor_owner', 'vendor_staff', ...ADMIN_ROLES], ads: ['vendor_owner', 'vendor_staff', ...ADMIN_ROLES],
  admin: ADMIN_ROLES, finance: ADMIN_ROLES, users: ADMIN_ROLES, contactRequests: ADMIN_ROLES,
  operations: ['operations', 'support', 'qc', ...ADMIN_ROLES], carriers: ['operations', 'support', 'qc', ...ADMIN_ROLES],
  crm: ['operations', 'support', ...SALES_ROLES, ...ADMIN_ROLES], crmform: [...VALID_ROLES], reports: ['operations', 'support', 'qc', ...ADMIN_ROLES],
  preinvoice: [...SALES_ROLES, ...ADMIN_ROLES, 'finance_agent', 'office_agent'],
  warehouse: ['warehouse_agent', 'office_agent', 'sales_manager', ...ADMIN_ROLES],
  prices: ['vendor_owner', 'vendor_staff', 'office_agent', ...ADMIN_ROLES],
  intl: ['operations', ...ADMIN_ROLES], guide: [...VALID_ROLES], settings: [...VALID_ROLES], orders: [...VALID_ROLES], ai: [...VALID_ROLES],
  tickets: ['customer', 'vendor_owner', 'vendor_staff', 'operations', 'support', ...ADMIN_ROLES],
  content: ['admin', 'super_admin', 'operations'], control: ['super_admin']
}

test('shared route definitions preserve every existing role guard exactly', () => {
  assert.equal(Object.keys(ROUTES).filter(key => key !== 'notFound').length, 52)
  assert.equal(ROUTES.cooperation.title, 'همکاری تجاری با متالینو')
  assert.equal(ROUTES.careers.title, 'فرصت‌های شغلی')
  assert.equal(ROUTES.cooperation.roles, undefined)
  assert.equal(ROUTES.careers.roles, undefined)
  for (const [key, roles] of Object.entries(previous)) {
    assert.deepEqual([...ROUTES[key].roles].sort(), [...roles].sort(), key)
    assert.equal(routeBlock(key), 'login', key)
    for (const role of [...VALID_ROLES, 'guest']) assert.equal(routeBlock(key, { user: { id: 'test' }, role }), roles.includes(role) ? null : 'role', `${key}/${role}`)
  }
  assert.equal(ROUTES.mapfreight.roles, undefined)
  assert.equal(routeBlock('mapfreight'), null)
  assert.equal(routeBlock('mapfreight', { user: { id: 'test' }, role: 'customer', flags: { 'logistics.carriers': false } }), 'module')
  const customerRoutes = navigationGroups({ user: { id: 'test' }, role: 'customer', workspaces: [] }).flatMap(group => group.routes.map(route => route.key))
  assert.ok(customerRoutes.includes('mapfreight'))
})

test('all roles get unique available navigation routes and matching dock permissions', () => {
  for (const role of VALID_ROLES) {
    const context = { user: { id: 'test' }, role, workspaces: [] }
    const keys = navigationGroups(context).flatMap(group => group.routes.map(route => route.key))
    assert.equal(keys.length, new Set(keys).size)
    assert.ok(keys.every(key => !routeBlock(key, context)))
    assert.ok(!keys.includes('staff'))
    assert.ok(dockItems(context).every(item => !routeBlock(item.key, context)))
    for (const route of Object.values(ROUTES).filter(route => route.group && !routeBlock(route.key, context))) assert.ok(keys.includes(route.key), route.key)
  }
})

test('workspace and explicit module blocks remove the same routes from all menus', () => {
  const context = { user: { id: 'test' }, role: 'super_admin', workspaces: [{ code: 'finance' }], flags: { 'core.orders': false, 'core.ai_gateway': false, 'core.operations': false } }
  const routes = navigationGroups(context).flatMap(group => group.routes)
  assert.ok(routes.some(route => route.key === 'staff'))
  assert.equal(routeBlock('staff', { ...context, workspaces: [] }), 'workspace')
  for (const key of ['orders', 'ai', 'operations']) {
    assert.equal(routeBlock(key, context), 'module')
    assert.ok(!routes.some(route => route.key === key))
    assert.ok(!dockItems(context).some(item => item.key === key))
  }
  assert.equal(routeBlock('orders', { ...context, flags: {} }), null)
  assert.equal(routeBlock('products', { flags: { 'core.market': false } }), 'module')
})

test('navigation renders one group, current path and all permitted group choices', () => {
  const html = accountNavigationHtml('control', { user: { id: 'test' }, role: 'super_admin' })
  assert.match(html, /جست‌وجوی امکانات حساب/)
  assert.equal((html.match(/aria-selected="true"/g) || []).length, 1)
  assert.equal((html.match(/data-go=/g) || []).length, 3)
  assert.match(html, /aria-current="page"/)
  assert.equal(accountNavigationHtml('home', { user: { id: 'test' }, role: 'super_admin' }), '')
  assert.equal(accountNavigationHtml('orders', {}), '')
  const blockedMarket = accountNavigationHtml('settings', { user: { id: 'test' }, role: 'super_admin', flags: { 'core.market': false } })
  assert.doesNotMatch(blockedMarket, /data-go="products"/)
  assert.match(blockedMarket, /data-go="home"/)
  assert.equal(VIEW_MODULE_MAP.staff, 'core.staff')
  assert.equal(VIEW_MODULE_MAP.warehouse, 'sales.orders')
  assert.equal(VIEW_MODULE_MAP.prices, 'sales.prices')
  assert.ok(ACCOUNT_VIEWS.has('rfq'))
})
