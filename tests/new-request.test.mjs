import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { passwordStrength, passwordIssues, isStrongPassword, passwordScore } from '../src/passwordStrength.js'
import { ACCOUNT_AUTO_LIMIT, MOBILE_DEVICE_LIMIT, canAutoTour, ensureDeviceId, deviceSeen, markDeviceSeen, isMobileViewport } from '../src/tourLimits.js'
import {
  REFERRAL_CHAIN, managerOf, managerChain, subordinatesOf, canSupervise, effectiveRoles,
  nextReferralRole, createReferral, advanceReferral, submitReferral, referralsFor, advanceStoredReferral,
  getInquiryHandler, setInquiryHandler, routeInquiry, inquiriesFor,
  dailyMenuFor, extractTargetCustomers, distributeTargets
} from '../src/roleOps.js'
import { buildProformaDoc, proformaHtml, proformaMoney, proformaPayload, saveProformaRequest, loadProformaRequests, PROFORMA_BRAND } from '../src/proforma.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8')

function memoryStorage() {
  const map = new Map()
  return {
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: k => { map.delete(k) }
  }
}

test('password strength moves from red to orange to yellow to green and rejects simple passwords', () => {
  const weak = passwordStrength('123456')
  assert.equal(weak.color, '#c0392b')
  const redSimple = passwordStrength('abcdefgh')
  assert.equal(redSimple.color, '#c0392b')
  const fair = passwordStrength('abcdefg1')
  assert.equal(fair.color, '#e07b39')
  const good = passwordStrength('Abcdef12')
  assert.equal(good.color, '#d9a441')
  const strong = passwordStrength('Abcdef12!')
  assert.equal(strong.color, '#2F6951')
  assert.equal(passwordScore('password'), 0)
  assert.ok(passwordIssues('password').length > 0)
  assert.ok(passwordIssues('123456').length > 0)
  assert.ok(passwordIssues('Ab1!abc').length > 0, 'short password must fail')
  assert.equal(isStrongPassword('Ab1!abc'), false)
  assert.equal(isStrongPassword('Abcdef12!'), true)
  assert.equal(isStrongPassword('Abcdef12! '), false, 'spaces are rejected')
})

test('auth screens include password eye toggle and signup strength meter wired in main', () => {
  const main = read('src/main.js')
  assert.ok(main.includes('data-auth-pass-toggle="authPassword"'))
  assert.ok(main.includes("togglePassword('authPassword',this)"))
  assert.ok(main.includes('data-auth-strength'))
  assert.ok(main.includes('data-auth-strength-label'))
  assert.ok(main.includes('passwordIssues(password)'))
  assert.ok(main.includes('onPasswordInput(this.value)'))
  const css = read('src/inner.css')
  for (const c of ['#c0392b', '#e07b39', '#d9a441', '#2F6951']) assert.ok(css.includes(c), `strength color ${c} missing`)
})

test('tour limits: two automatic tours per account and one per mobile device', () => {
  assert.equal(ACCOUNT_AUTO_LIMIT, 2)
  assert.equal(MOBILE_DEVICE_LIMIT, 1)
  assert.equal(isMobileViewport(390), true)
  assert.equal(isMobileViewport(1280), false)
  assert.equal(canAutoTour({ loginCount: 1, mobile: false }), true)
  assert.equal(canAutoTour({ loginCount: 2, mobile: false }), true)
  assert.equal(canAutoTour({ loginCount: 3, mobile: false }), false)
  assert.equal(canAutoTour({ loginCount: 1, mobile: true, seenOnDevice: false }), true)
  assert.equal(canAutoTour({ loginCount: 1, mobile: true, seenOnDevice: true }), false)
  const storage = memoryStorage()
  const id = ensureDeviceId(storage, () => 'abc')
  assert.equal(id, 'dev-abc')
  assert.equal(ensureDeviceId(storage, () => 'different'), 'dev-abc', 'device id stays stable')
  assert.equal(deviceSeen(storage, id), false)
  markDeviceSeen(storage, id)
  assert.equal(deviceSeen(storage, id), true)
  const tour = read('src/tour.js')
  assert.ok(tour.includes('canAutoTour'))
  assert.ok(tour.includes('markDeviceSeen'))
  assert.ok(!tour.includes('AUTO_LOGIN_LIMIT'))
  assert.ok(!tour.includes('innerWidth >= 1024 }'))
})

test('referral chain flows marketer to sales_agent to office_agent to finance_agent', () => {
  assert.deepEqual(REFERRAL_CHAIN, ['marketer', 'sales_agent', 'office_agent', 'finance_agent'])
  assert.equal(nextReferralRole('marketer'), 'sales_agent')
  assert.equal(nextReferralRole('sales_agent'), 'office_agent')
  assert.equal(nextReferralRole('office_agent'), 'finance_agent')
  assert.equal(nextReferralRole('finance_agent'), null)
  let ref = createReferral({ id: 'r1', customer: 'پروژهٔ الف', fromRole: 'marketer', note: 'سرنخ آماده' })
  assert.equal(ref.toRole, 'sales_agent')
  assert.equal(ref.status, 'pending')
  const untouched = advanceReferral(ref, 'office_agent', 'نقش نامرتبط')
  assert.equal(untouched.toRole, 'sales_agent', 'only the current assignee can advance')
  ref = advanceReferral(ref, 'sales_agent', 'تأیید فروش')
  assert.equal(ref.toRole, 'office_agent')
  ref = advanceReferral(ref, 'office_agent', 'مدارک کامل')
  assert.equal(ref.toRole, 'finance_agent')
  ref = advanceReferral(ref, 'finance_agent', 'ثبت مالی')
  assert.equal(ref.status, 'completed')
  assert.equal(ref.history.length >= 4, true)
  assert.throws(() => createReferral({ fromRole: 'finance_agent' }), /مرحلهٔ بعد/)
})

test('account hierarchy: sales_agent sits under sales_manager without inheriting manager permissions', () => {
  assert.equal(managerOf('sales_agent'), 'sales_manager')
  assert.equal(managerOf('marketer'), 'sales_agent')
  assert.deepEqual(managerChain('marketer'), ['sales_agent', 'sales_manager', 'admin', 'super_admin'])
  assert.ok(subordinatesOf('sales_manager').includes('sales_agent'))
  assert.ok(subordinatesOf('sales_agent').includes('marketer'))
  assert.equal(canSupervise('sales_manager', 'sales_agent'), true)
  assert.equal(canSupervise('sales_manager', 'marketer'), true)
  assert.equal(canSupervise('sales_agent', 'sales_manager'), false)
  assert.deepEqual(effectiveRoles('sales_agent'), ['sales_agent'])
  assert.deepEqual(effectiveRoles('sales_agent', ['sales_manager']), ['sales_agent', 'sales_manager'])
  const menu = dailyMenuFor('sales_agent')
  assert.ok(menu.tasks.length >= 2)
  assert.equal(menu.managerLabel, 'مدیر فروش')
  const managerMenu = dailyMenuFor('sales_manager')
  assert.ok(managerMenu.subordinates.some(s => s.role === 'sales_agent'))
})

test('daily work menu exists for every role and referrals persist in order', () => {
  const roles = ['marketer', 'sales_agent', 'sales_manager', 'office_agent', 'finance_agent', 'warehouse_agent', 'operations', 'support', 'qc', 'tech_manager', 'tech_support', 'admin', 'super_admin', 'customer', 'vendor_owner', 'vendor_staff']
  for (const role of roles) {
    const menu = dailyMenuFor(role)
    assert.ok(menu.title && menu.tasks.length >= 1, `daily menu missing for ${role}`)
    assert.ok(menu.tasks.every(t => t.title && t.description))
  }
  const storage = memoryStorage()
  submitReferral(storage, { id: 'a1', customer: 'خریدار نمونه', fromRole: 'marketer' })
  assert.equal(referralsFor(storage, 'sales_agent').length, 1)
  advanceStoredReferral(storage, 'a1', 'sales_agent')
  assert.equal(referralsFor(storage, 'sales_agent').length, 0)
  assert.equal(referralsFor(storage, 'office_agent').length, 1)
})

test('target customer extraction uses only real leads and daily distribution is deterministic', () => {
  assert.deepEqual(extractTargetCustomers([]), [])
  const leads = [
    { id: 'l1', company: 'ساختمان الف', city: 'تهران', volume: 60, source: 'calculator3d', stage: 'qualified', phone: '0912' },
    { id: 'l2', name: 'سرنخ سرد', source: 'manual' },
    { id: 'l3', company: 'پروژهٔ ب', city: 'کرج', volume: 12, source: 'referral', stage: 'contacted' }
  ]
  const targets = extractTargetCustomers(leads)
  assert.deepEqual(targets.map(t => t.id), ['l1', 'l3'])
  assert.ok(!targets.some(t => t.id === 'l2'))
  const marketers = ['m1', 'm2']
  const a = distributeTargets(targets, marketers, '2026-12-15')
  const b = distributeTargets(targets, marketers, '2026-12-15')
  assert.deepEqual(a, b)
  assert.equal(a.m1.length + a.m2.length, targets.length)
  assert.deepEqual(distributeTargets(targets, [], '2026-12-15'), {})
})

test('unpriced inquiries route to the previously selected inquiry handler panel', () => {
  const storage = memoryStorage()
  assert.equal(getInquiryHandler(storage), 'sales_agent')
  setInquiryHandler(storage, 'sales_manager')
  assert.equal(getInquiryHandler(storage), 'sales_manager')
  const item = routeInquiry(storage, { sku: 'MP-0001', name: 'میلگرد بدون قیمت', message: 'مقدار ۲۰ تن برای تهران' })
  assert.equal(item.assignedRole, 'sales_manager')
  assert.equal(inquiriesFor(storage, 'sales_manager').length, 1)
  assert.equal(inquiriesFor(storage, 'sales_agent').length, 0)
  routeInquiry(storage, { sku: 'MP-0002', name: 'کالای دوم', message: 'استعلام دوم' })
  assert.equal(inquiriesFor(storage, 'sales_manager').length, 2)
})

test('product catalog limits each factory group to five rows with per-factory show more', () => {
  const src = read('src/productsMarket.js')
  assert.ok(src.includes('export const FACTORY_PAGE = 5'))
  assert.ok(src.includes('ms.groupLimits'))
  assert.ok(src.includes('const visibleRows = g.rows.slice(0, limit)'))
  assert.ok(src.includes('data-mk-more-group='))
  assert.ok(src.includes('نمایش بیشتر'))
  assert.ok(src.includes('ms.groupLimits.set(key, (ms.groupLimits.get(key) || FACTORY_PAGE) + FACTORY_PAGE)'))
  assert.ok(src.includes("resetPaging() { ms.blocks = 6; ms.visible = 60; ms.groupLimits = new Map() }"))
})

test('priced products get proforma button and unpriced products go to inquiry routing', () => {
  const src = read('src/productsMarket.js')
  assert.ok(src.includes('data-mk-proforma='))
  assert.ok(src.includes('دریافت پیش‌فاکتور'))
  assert.ok(src.includes('ارسال به استعلام'))
  assert.ok(src.includes('priceOf(p) != null'))
  assert.ok(src.includes("const pro = e.target.closest('[data-mk-proforma]')"))
  const main = read('src/main.js')
  assert.ok(main.includes('openProformaModal(info)'))
  assert.ok(main.includes('openInquiryComposer({row,sku})'))
  const routes = read('src/routes.js')
  assert.ok(routes.includes("title: 'درخواست پیش‌فاکتور'"))
})

test('proforma template uses fixed Metalino brand theme and catalog-derived totals only', () => {
  const doc = buildProformaDoc([{ sku: 'MP-0001', name: 'میلگرد آجدار A3', factory: 'کارخانهٔ نمونه', size: '۱۶', qty: 2, unitPrice: 50000000 }], { now: new Date('2026-12-15T10:00:00Z'), seq: 4, customer: 'خریدار آزمون', vatIncluded: false })
  assert.equal(doc.total, 100000000)
  assert.equal(doc.number, 'PF-20261215-0004')
  assert.equal(doc.currentRole, 'sales_agent')
  assert.deepEqual(doc.chain, ['marketer', 'sales_agent', 'office_agent', 'finance_agent'])
  const html = proformaHtml(doc)
  for (const color of ['#2F6951', '#20513C', '#D99548', '#747C78', '#FFFFFF']) assert.ok(html.includes(color), `brand color ${color} missing`)
  assert.ok(html.includes('متالینو') && html.includes('METALINO') && html.includes('BUILD • TRADE • GROW'))
  assert.ok(html.includes('پیش‌فاکتور فروش'))
  assert.ok(html.includes('میلگرد آجدار A3'))
  assert.ok(html.includes(proformaMoney(100000000)))
  assert.ok(!html.includes('undefined'))
  const payload = proformaPayload(doc)
  assert.equal(payload.total, 100000000)
  assert.equal(payload.items[0].unit_price, 50000000)
  assert.equal(payload.brand.deep, PROFORMA_BRAND.deep)
  const storage = memoryStorage()
  saveProformaRequest(storage, doc)
  assert.equal(loadProformaRequests(storage).length, 1)
  const zero = buildProformaDoc([{ name: 'کالای بدون قیمت', qty: 1, unitPrice: 0 }], { now: new Date('2026-12-15T10:00:00Z') })
  assert.equal(zero.total, 0)
  assert.ok(proformaHtml(zero).includes('تماس بگیرید'))
})

test('daily card wires marketer targets, admin org tree and CRM lead cache', () => {
  const ui = read('src/roleOpsUi.js')
  assert.ok(ui.includes("role === 'marketer' ? dailyTargetsHtml(storage, operatorId || 'me')"))
  assert.ok(ui.includes('data-roleops-targets'))
  assert.ok(ui.includes('export const CACHED_LEADS_KEY'))
  assert.ok(ui.includes('function orgTreeHtml()'))
  assert.ok(ui.includes('data-roleops-org'))
  assert.ok(ui.includes('ساختار مجموعه و زیرمجموعه حساب‌ها'))
  const crm = read('src/crmPage.js')
  assert.ok(crm.includes("localStorage.setItem('metalino.roleOps.leads'"))
  const main = read('src/main.js')
  assert.ok(main.includes('dailyCardHtml(state.role'))
})

test('n8n proforma workflow is inactive, guarded, themed and validates input', () => {
  const file = 'n8n/metalino-ai-proforma.json'
  const data = JSON.parse(read(file))
  assert.equal(data.active, false)
  const names = new Set(data.nodes.map(n => n.name))
  assert.equal(names.size, data.nodes.length)
  for (const [source, groups] of Object.entries(data.connections)) {
    assert.ok(names.has(source))
    for (const group of groups.main || []) for (const c of group) assert.ok(names.has(c.node))
  }
  const webhook = data.nodes.find(n => n.type === 'n8n-nodes-base.webhook')
  const http = data.nodes.find(n => n.type === 'n8n-nodes-base.httpRequest')
  assert.equal(webhook.parameters.authentication, 'none')
  assert.equal(webhook.parameters.responseMode, 'responseNode')
  assert.equal(http.parameters.sendHeaders, true)
  assert.equal(http.parameters.headerParameters.parameters[0].name, 'Authorization')
  assert.equal(http.parameters.headerParameters.parameters[0].value, "={{ $('Authenticated Proforma Webhook').first().json.headers.authorization }}")
  assert.ok(http.parameters.url.includes('ai-gateway/ai/chat'))
  assert.equal(http.retryOnFail, true)
  assert.ok(http.maxTries >= 1 && http.maxTries <= 3)
  assert.ok(data.nodes.some(n => n.type === 'n8n-nodes-base.respondToWebhook'))
  assert.equal(data.connections[webhook.name].main[0][0].node, 'Require Caller Bearer')
  for (const node of data.nodes) {
    assert.equal(node.credentials, undefined)
    if (node.type === 'n8n-nodes-base.code') assert.doesNotThrow(() => new Function(node.parameters.jsCode))
  }
  const serialized = JSON.stringify(data)
  assert.doesNotMatch(serialized, /service_role|AI_API_KEY|SUPABASE_SERVICE|password|httpHeaderAuth|REPLACE_WITH_/)
  const run = (name, input) => {
    const node = data.nodes.find(n => n.name === name)
    const items = [{ json: input }]
    return new Function('$input', node.parameters.jsCode)({ first: () => items[0], all: () => items })
  }
  const token = 'eyJhbGciOi.abcdefghijklmnopqrstuvwxyz.0123456789'
  assert.throws(() => run('Require Caller Bearer', { headers: {} }), /caller bearer token is required/)
  const valid = { headers: { authorization: `Bearer ${token}` }, body: { proforma_number: 'PF-20261215-0001', customer: 'خریدار', items: [{ name: 'میلگرد', qty: 2, unit_price: 50000000 }], vat_included: false } }
  const out = run('Validate Proforma Request', valid)[0].json
  assert.equal(out.total, 100000000)
  assert.ok(out.payload.message.includes('#2F6951') && out.payload.message.includes('#20513C') && out.payload.message.includes('#D99548'))
  assert.ok(out.payload.message.includes('متالینو') && out.payload.message.includes('BUILD • TRADE • GROW'))
  assert.match(out.payload.idempotency_key, /^[A-Za-z0-9_-]{16,100}$/)
  assert.equal(out.payload.agent, 'finance')
  assert.throws(() => run('Validate Proforma Request', { body: { items: [] } }), /items/)
  assert.throws(() => run('Validate Proforma Request', { body: { items: [{ name: 'x', qty: -1, unit_price: 10 }] } }), /qty/)
  assert.throws(() => run('Validate Proforma Request', { body: { items: [{ name: 'x', qty: 1, unit_price: 10 }], service_role: 'no' } }), /Unsupported field/)
})
