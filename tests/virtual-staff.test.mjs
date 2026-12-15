import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  TOMAN_PER_RIAL, toLatinDigits, parseNumber, cleanUnit, priceToToman,
  catalogFromMlData, catalogFromCsvRows, matchCatalogItem, itemSearchText
} from '../src/catalogMatch.js'
import {
  loadMarkup, saveMarkup, toggleMarkup, resetMarkup, previewMarkup, applyMarkup,
  loadMarkupHistory, markupLabel, canManageMarkup, isValidPercent
} from '../src/priceMarkup.js'
import { applyBasePriceRows, resolveBasePrice, loadBaseOverrides, canApplyPriceChange } from '../src/basePrices.js'
import {
  parseSupplierPriceFile, evaluateSupplierPrices, buildProposedPriceCsv,
  saveSupplierReview, applySupplierApproved, loadSupplierHistory
} from '../src/supplierPrice.js'
import {
  parseAhanHtml, extractProductsFromNuxt, evaluateAhanProducts, createAhanReport,
  saveAhanPending, loadAhanPending, applyAhanApproved, loadAhanHistory
} from '../src/ahanpriceSync.js'
import { answerBuyerQuestion, BUYER_GUIDE_SOURCE_LABEL, BUYER_GUIDE_NOT_FOUND } from '../src/buyerGuide.js'
import {
  buildProformaDraft, submitProformaDecision, loadProformaDrafts,
  UNPRICED_LABEL, canUseProformaAssistant
} from '../src/preinvoiceAssistant.js'
import { auditCatalog, applyCleanSuggestions, applyCleanOverrides, loadCleanOverrides } from '../src/dataCleaner.js'
import {
  assistantForRole, authorizeAssistantAction, listAssistantRoles,
  canAssistantDo, ALL_ACTIONS
} from '../src/accountAssistant.js'
import {
  guestSessionId, queueGuestSync, loadGuestSyncQueue, syncGuestCart,
  syncGuestRequest, syncGuestInquiry, flushGuestSync, loadGuestMirror, guestSyncStats
} from '../src/guestSync.js'
import { loadEvents, eventsOfType } from '../src/localEvents.js'
import { addToCart } from '../src/guestRequests.js'
import { parseEnvFile, loadLocalSecrets, publicSecretStatus, defaultAiEnvPath } from '../ai/local-secrets.mjs'
import { createAssistantCore } from '../ai/assistant-core.mjs'
import { createLocalAssistantServer } from '../ai/local-server.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null },
    setItem(k, v) { map.set(k, String(v)) },
    removeItem(k) { map.delete(k) },
    clear() { map.clear() },
    key(i) { return [...map.keys()][i] ?? null },
    get length() { return map.size }
  }
}

const ML_DATA = {
  categories: [{ name: 'میلگرد' }, { name: 'تیرآهن' }],
  products: [
    [0, 'ذوب آهن اصفهان', '12', 'قیمت میلگرد 12 ذوب آهن اصفهان', 'A3', '10.5', 125909, 124000, '', '1405/09/21', ''],
    [1, 'فولاد مبارکه', '14', 'قیمت تیرآهن 14 فولاد مبارکه', 'A3', '', null, null, '', '1405/09/21', ''],
    [0, 'فولاد خوزستان', '16', 'قیمت میلگرد 16 فولاد خوزستان', 'A3', '', 150000, 149000, '', '1405/09/21', '']
  ]
}
const CATALOG = catalogFromMlData(ML_DATA)

test('catalogMatch: digits, numbers, units, rial toman, ml catalog, matching', () => {
  assert.equal(toLatinDigits('۱۲۳۴۵۶۷۸۹۰'), '1234567890')
  assert.equal(parseNumber('۱۲۵٬۹۰۹'), 125909)
  assert.ok(Number.isNaN(parseNumber('نامعتبر')))
  assert.equal(cleanUnit('کیلو'), 'کیلوگرم')
  assert.equal(cleanUnit('تن'), 'تن')
  assert.equal(priceToToman('1259090', 'ریال'), 125909)
  assert.equal(priceToToman('125909', 'تومان'), 125909)
  assert.equal(TOMAN_PER_RIAL, 10)
  assert.equal(CATALOG.length, 3)
  assert.equal(CATALOG[0].sku, 'MP-0001')
  assert.equal(CATALOG[0].name, 'میلگرد 12 ذوب آهن اصفهان')
  assert.equal(CATALOG[0].price, 125909)
  assert.equal(CATALOG[1].price, null)
  assert.equal(matchCatalogItem({ sku: 'mp-0001' }, CATALOG).matchType, 'sku')
  const byName = matchCatalogItem({ name: 'میلگرد 12 ذوب آهن اصفهان', factory: 'ذوب آهن اصفهان', size: '12' }, CATALOG)
  assert.equal(byName.item.sku, 'MP-0001')
  assert.ok(['exact', 'strong'].includes(byName.matchType))
  assert.equal(matchCatalogItem({ name: 'کالای ناموجود' }, CATALOG).matchType, 'none')
  assert.ok(itemSearchText(CATALOG[0]).includes('ذوب'))
  const csvCatalog = catalogFromCsvRows([{ sku: 'AH-0001', name: 'بست تک پیچ', brand: 'بنگاه تهران', unit: 'عدد' }])
  assert.equal(csvCatalog[0].sku, 'AH-0001')
})

test('priceMarkup: manager-only, preview, base untouched, revertible, history and events', () => {
  const storage = memoryStorage()
  assert.equal(canManageMarkup('admin'), true)
  assert.equal(canManageMarkup('sales_agent'), false)
  assert.equal(isValidPercent(-90), true)
  assert.equal(isValidPercent(501), false)
  assert.throws(() => saveMarkup(storage, { percent: 2, enabled: true, role: 'office_agent' }), /فقط برای نقش/)
  const saved = saveMarkup(storage, { percent: 2, enabled: true, role: 'admin', actor: 'مدیر' })
  assert.equal(saved.percent, 2)
  assert.equal(saved.enabled, true)
  assert.equal(applyMarkup(100000, loadMarkup(storage)), 102000)
  const preview = previewMarkup(storage, { percent: 10, enabled: true })
  assert.equal(preview.sampleBase, 100000)
  assert.equal(preview.sampleResult, 110000)
  assert.equal(loadMarkup(storage).percent, 2)
  assert.equal(markupLabel(loadMarkup(storage)).includes('+2'), true)
  assert.equal(loadMarkupHistory(storage).length, 1)
  assert.equal(eventsOfType(storage, 'pricing.markup_changed').length, 1)
  const baseItem = { sku: 'MP-0001', price: 125909, indexPrice: 125909 }
  assert.equal(resolveBasePrice(baseItem, storage), 125909)
  toggleMarkup(storage, false, { role: 'admin' })
  assert.equal(applyMarkup(100000, loadMarkup(storage)), 100000)
  resetMarkup(storage, { role: 'super_admin' })
  assert.equal(loadMarkup(storage).percent, 0)
  assert.equal(loadMarkupHistory(storage).length, 3)
})

test('basePrices: override applies after markup and never rewrites the catalog price', () => {
  const storage = memoryStorage()
  const item = CATALOG[0]
  assert.throws(() => applyBasePriceRows(storage, [{ sku: 'MP-0001', price: 130000 }], { role: 'sales_agent' }), err => err.code === 'forbidden')
  assert.equal(canApplyPriceChange('office_agent'), true)
  const res = applyBasePriceRows(storage, [{ sku: 'MP-0001', price: 130000, previousPrice: 125909 }], { source: 'آزمون', role: 'office_agent', actor: 'کارمند' })
  assert.equal(res.applied, 1)
  assert.equal(resolveBasePrice(item, storage), 130000)
  assert.equal(item.price, 125909)
  assert.equal(Object.keys(loadBaseOverrides(storage)).length, 1)
  saveMarkup(storage, { percent: 2, enabled: true, role: 'admin' })
  const baseAfter = resolveBasePrice(item, storage)
  assert.equal(baseAfter, 130000)
  assert.equal(applyMarkup(baseAfter, loadMarkup(storage)), 132600)
})

test('supplierPrice: three categories, rial conversion, only ok rows applied', () => {
  const text = [
    'کد کالا,نام کالا,قیمت,واحد,ارز',
    'MP-0001,میلگرد 12 ذوب آهن اصفهان,1320000,تن,ریال',
    'MP-0001,میلگرد 12 ذوب آهن اصفهان,130000,تن,تومان',
    ',میلگرد 16 فولاد خوزستان,70000,کیلوگرم,تومان',
    'MP-0002,تیرآهن 14 فولاد مبارکه,200000,تن,تومان',
    'MP-0002,تیرآهن 14 فولاد مبارکه,0,تن,تومان',
    ',کالای ناشناس,50000,تن,تومان',
    'MP-0002,تیرآهن 14 فولاد مبارکه,abc,تن,تومان'
  ].join('\n')
  const parsed = parseSupplierPriceFile(text)
  assert.equal(parsed.length, 7)
  assert.equal(parsed[0].price, 132000)
  assert.equal(parsed[2].unit, 'کیلوگرم')
  const storage = memoryStorage()
  const ev = evaluateSupplierPrices(parsed, CATALOG, { storage })
  assert.equal(ev.summary.total, 7)
  assert.equal(ev.rows[0].status, 'ok')
  assert.equal(ev.rows[0].price, 132000)
  assert.equal(ev.rows[0].currentPrice, 125909)
  assert.equal(ev.rows[1].status, 'error')
  assert.match(ev.rows[1].reason, /تکراری/)
  assert.equal(ev.rows[2].status, 'review')
  assert.match(ev.rows[2].reason, /واحد ناهمخوان/)
  assert.match(ev.rows[2].reason, /بیش از ۳۰٪/)
  assert.equal(ev.rows[3].status, 'ok')
  assert.equal(ev.rows[4].status, 'error')
  assert.match(ev.rows[4].reason, /قیمت نامعتبر یا صفر/)
  assert.equal(ev.rows[5].status, 'error')
  assert.match(ev.rows[5].reason, /کالای ناشناس/)
  assert.equal(ev.rows[6].status, 'error')
  assert.equal(ev.summary.ok, 2)
  assert.equal(ev.summary.review, 1)
  assert.equal(ev.summary.error, 4)
  const csv = buildProposedPriceCsv(ev)
  const csvLines = csv.split('\r\n')
  assert.equal(csvLines.length, 3)
  assert.match(csvLines[1], /MP-0001/)
  saveSupplierReview(storage, ev, { fileName: 'sample.csv' })
  assert.throws(() => applySupplierApproved(storage, ev, { role: 'sales_agent' }), err => err.code === 'forbidden')
  const applied = applySupplierApproved(storage, ev, { role: 'office_agent', actor: 'کارمند اداری' })
  assert.equal(applied.applied, 2)
  assert.equal(applied.skipped, 5)
  assert.equal(resolveBasePrice(CATALOG[0], storage), 132000)
  assert.equal(resolveBasePrice(CATALOG[1], storage), 200000)
  assert.equal(CATALOG[0].price, 125909)
  assert.equal(loadSupplierHistory(storage).length, 1)
  assert.equal(loadSupplierHistory(storage)[0].skipped.length, 5)
  assert.equal(eventsOfType(storage, 'supplier.price_file_applied').length, 1)
})

test('supplierPrice: headerless input and CSV with header only price/name', () => {
  const noHeader = parseSupplierPriceFile('MP-0001,132000,تن,میلگرد 12 ذوب آهن اصفهان')
  assert.equal(noHeader.length, 1)
  assert.equal(noHeader[0].sku, 'MP-0001')
  assert.equal(noHeader[0].price, 132000)
  assert.equal(noHeader[0].unit, 'تن')
  const en = parseSupplierPriceFile('sku,name,price,unit,currency\nMP-0001,Milgrad 12,1320000,ton,IRR')
  assert.equal(en[0].price, 132000)
})

test('ahanpriceSync: parses Nuxt payload, converts rial to toman, classifies and applies only ok', () => {
  const payload = [
    { title: 'قیمت میلگرد 12 ذوب آهن اصفهان', factory: 'ذوب آهن اصفهان', size: '12', unit: 'تن', price: { amount: 1259000, fluctuation: -1000, date: '1405/09/21' } },
    { title: 'قیمت میلگرد 16 فولاد خوزستان', factory: 'فولاد خوزستان', size: '16', unit: 'کیلوگرم', price: { amount: 700000, fluctuation: 0, date: '1405/09/21' } },
    { title: 'قیمت تیرآهن 14 فولاد مبارکه', factory: 'فولاد مبارکه', size: '14', unit: 'تن', price: { amount: 0, fluctuation: 0, date: '1405/09/21' } },
    { title: 'قیمت کالای ناشناس', factory: 'کارخانه ناشناس', size: '1', unit: 'تن', price: { amount: 500000, fluctuation: 0, date: '1405/09/21' } }
  ]
  const html = `<html><body><script id="__NUXT_DATA__" type="application/json">${JSON.stringify(payload)}</script></body></html>`
  const parsed = parseAhanHtml(html)
  assert.equal(parsed.ok, true)
  assert.equal(parsed.via, 'nuxt')
  assert.equal(parsed.products.length, 4)
  assert.equal(parsed.products[0].price, 125900)
  assert.equal(parsed.products[0].priceRial, 1259000)
  const ev = evaluateAhanProducts(parsed.products, CATALOG, { storage: memoryStorage() })
  assert.equal(ev.summary.total, 4)
  assert.equal(ev.rows[0].status, 'ok')
  assert.equal(ev.rows[1].status, 'review')
  assert.match(ev.rows[1].reason, /واحد ناهمخوان/)
  assert.equal(ev.rows[2].status, 'error')
  assert.equal(ev.rows[3].status, 'error')
  assert.match(ev.rows[3].reason, /ناشناس/)
  const report = createAhanReport({
    pages: ['https://ahanprice.com/Price/x'],
    parsedPages: [parsed],
    catalog: CATALOG,
    fetchedAt: '2026-12-15T10:00:00.000Z'
  })
  assert.equal(report.rows.length, 4)
  assert.equal(report.summary.ok, 1)
  const storage = memoryStorage()
  saveAhanPending(storage, report)
  assert.ok(loadAhanPending(storage))
  assert.equal(eventsOfType(storage, 'ahanprice.sync_parsed').length, 1)
  assert.throws(() => applyAhanApproved(storage, report, { role: 'sales_agent' }), err => err.code === 'forbidden')
  const applied = applyAhanApproved(storage, loadAhanPending(storage), { role: 'office_agent', actor: 'کارمند' })
  assert.equal(applied.applied, 1)
  assert.equal(resolveBasePrice(CATALOG[0], storage), 125900)
  assert.equal(loadAhanHistory(storage).length, 1)
  assert.equal(eventsOfType(storage, 'ahanprice.sync_applied').length, 1)
  const broken = parseAhanHtml('<html><body>ساختار جدید بدون داده</body></html>')
  assert.equal(broken.ok, false)
  assert.match(broken.error, /عوض|تغییر/)
  const brokenReport = createAhanReport({ pages: ['p1'], parsedPages: [broken], catalog: CATALOG })
  assert.equal(brokenReport.pageErrors.length, 1)
  assert.equal(extractProductsFromNuxt('not-array').length, 0)
})

test('buyerGuide: catalog-only answers, honest not-found, no guessed engineering numbers', () => {
  const found = answerBuyerQuestion('میلگرد ۱۲ ذوب آهن دارید؟', CATALOG)
  assert.equal(found.found, true)
  assert.equal(found.needsEstimation, false)
  assert.equal(found.sourceLabel, BUYER_GUIDE_SOURCE_LABEL)
  assert.equal(found.sourceLabel, 'فقط بر اساس فهرست کالای متالینو')
  assert.ok(found.evidence.length >= 1)
  assert.ok(found.evidence[0].priceLabel.includes('تومان'))
  assert.ok(found.answer.includes('فقط بر اساس فهرست') || found.answer.includes('فهرست کالای متالینو'))
  const missing = answerBuyerQuestion('دوربین مداربسته دارید؟', CATALOG)
  assert.equal(missing.found, false)
  assert.ok(missing.answer.includes(BUYER_GUIDE_NOT_FOUND))
  assert.equal(missing.evidence.length, 0)
  const eng = answerBuyerQuestion('برای سقف ساختمان چه سایز میلگردی لازم دارم؟', CATALOG)
  assert.equal(eng.found, false)
  assert.equal(eng.needsEstimation, true)
  assert.match(eng.answer, /متره و نقشه/)
  assert.equal(/\d/.test(eng.answer), false)
  const empty = answerBuyerQuestion('', CATALOG)
  assert.equal(empty.found, false)
  const nullPrice = answerBuyerQuestion('تیرآهن ۱۴ فولاد مبارکه', CATALOG)
  assert.equal(nullPrice.found, true)
  assert.ok(nullPrice.evidence.some(e => e.priceLabel === 'نیازمند استعلام قیمت'))
})

test('preinvoiceAssistant: priced total only, unpriced separated, stock warning, approve/reject', () => {
  const catalog = [{ ...CATALOG[0], stock: 1 }, CATALOG[1]]
  const request = {
    id: 'gpf-1', name: 'علی رضایی', phone: '09121234567', number: 'PF-1405-0001', seq: 0,
    items: [
      { sku: 'MP-0001', name: 'میلگرد 12', qty: 2, unit: 'تن' },
      { sku: 'MP-0002', name: 'تیرآهن 14', qty: 1, unit: 'تن' }
    ]
  }
  const draft = buildProformaDraft(request, catalog, { storage: memoryStorage(), now: new Date('2026-12-15T09:00:00Z') })
  assert.equal(draft.status, 'draft')
  assert.equal(draft.pricedItems.length, 1)
  assert.equal(draft.pricedItems[0].lineTotal, 251818)
  assert.equal(draft.pricedTotal, 251818)
  assert.equal(draft.total, 251818)
  assert.equal(draft.unpricedItems.length, 1)
  assert.equal(draft.unpricedItems[0].label, UNPRICED_LABEL)
  assert.equal(draft.warnings.length, 1)
  assert.match(draft.warnings[0].message, /بیشتر از موجودی/)
  assert.ok(draft.customerMessage.includes(UNPRICED_LABEL))
  assert.ok(draft.customerMessage.includes('نیازمند استعلام قیمت'))
  assert.ok(draft.customerMessage.includes('شمارهٔ پیش‌فاکتور'))
  assert.equal(canUseProformaAssistant('office_agent'), true)
  assert.equal(canUseProformaAssistant('sales_agent'), false)
  const storage = memoryStorage()
  assert.throws(() => submitProformaDecision(storage, draft, 'approve', { role: 'sales_agent' }), err => err.code === 'forbidden')
  const issued = submitProformaDecision(storage, draft, 'approve', { role: 'office_agent', actor: 'کارمند اداری' })
  assert.equal(issued.status, 'issued')
  assert.ok(issued.number)
  assert.ok(issued.customerMessage.includes(issued.number))
  assert.equal(loadProformaDrafts(storage).length, 1)
  assert.equal(eventsOfType(storage, 'proforma.assistant_approved').length, 1)
  const rejected = submitProformaDecision(storage, draft, 'reject', { role: 'office_agent' })
  assert.equal(rejected.status, 'rejected')
  assert.equal(loadProformaDrafts(storage).length, 1)
  const rejectedEvent = eventsOfType(storage, 'proforma.assistant_rejected')
  assert.equal(rejectedEvent.length, 1)
})

test('dataCleaner: finds text/unit/price/duplicate issues, never auto-fixes prices', () => {
  const list = [
    { sku: 'X1', name: 'ميلگرد  دوازده', factory: 'ذوب آهن', size: '12', category: 'میلگرد', unit: 'کیلو', price: 125909 },
    { sku: 'X2', name: 'کالای دوم', factory: '', size: '', category: '', unit: 'تن', price: 0 },
    { sku: 'X3', name: 'کالای سوم', factory: 'کارخانه', size: '10', category: 'میلگرد', unit: 'تن', price: null },
    { sku: 'X4', name: 'میلگرد دوازده', factory: 'ذوب آهن', size: '12', category: 'میلگرد', unit: 'تن', price: 125909 }
  ]
  const audit = auditCatalog(list)
  assert.equal(audit.summary.total, 4)
  assert.ok(audit.summary.byCode.text >= 1)
  assert.ok(audit.summary.byCode.unit_invalid >= 1)
  assert.ok(audit.summary.byCode.price_invalid >= 1)
  assert.ok(audit.summary.byCode.price_missing >= 1)
  assert.ok(audit.summary.byCode.missing >= 1)
  assert.ok(audit.summary.fixable >= 2)
  const textIssue = audit.issues.find(i => i.code === 'text')
  assert.ok(textIssue.suggestion.includes('ی'))
  assert.equal(textIssue.severity, 'fixable')
  const storage = memoryStorage()
  assert.throws(() => applyCleanSuggestions(storage, audit, { role: 'marketer' }), err => err.code === 'forbidden')
  const result = applyCleanSuggestions(storage, audit, { role: 'office_agent', actor: 'کارمند' })
  assert.ok(result.applied >= 2)
  assert.ok(result.skipped.some(s => s.code === 'price_invalid'))
  assert.ok(result.skipped.some(s => s.code === 'price_missing'))
  const overrides = loadCleanOverrides(storage)
  assert.ok(overrides.X1)
  assert.equal(overrides.X1.name, 'میلگرد دوازده')
  assert.equal(overrides.X1.price, undefined)
  const cleaned = applyCleanOverrides(list, storage)
  assert.equal(cleaned[0].name, 'میلگرد دوازده')
  assert.equal(cleaned[0].price, 125909)
  assert.equal(list[0].name, 'ميلگرد  دوازده')
  assert.equal(eventsOfType(storage, 'catalog.clean_applied').length, 1)
})

test('accountAssistant: every role has an assistant limited to its own permissions', () => {
  const profiles = listAssistantRoles()
  assert.ok(profiles.length >= 15)
  for (const p of profiles) assert.ok(p.actions.length >= 1, p.role)
  const admin = assistantForRole('admin')
  assert.ok(admin.actions.some(a => a.code === 'price.markup'))
  assert.ok(admin.actions.some(a => a.code === 'proforma.decide'))
  assert.ok(admin.actions.some(a => a.code === 'ahan.apply'))
  const office = assistantForRole('office_agent')
  assert.equal(canAssistantDo('office_agent', 'price.markup'), false)
  assert.equal(canAssistantDo('office_agent', 'supplier.apply'), true)
  assert.equal(canAssistantDo('office_agent', 'proforma.decide'), true)
  assert.equal(canAssistantDo('sales_agent', 'supplier.apply'), false)
  assert.equal(canAssistantDo('sales_agent', 'proforma.decide'), false)
  assert.equal(canAssistantDo('finance_agent', 'proforma.decide'), false)
  assert.equal(canAssistantDo('customer', 'price.markup'), false)
  assert.equal(canAssistantDo('customer', 'buyer.guide'), true)
  assert.ok(ALL_ACTIONS.length >= 20)
  let noEnglish = true
  for (const p of profiles) for (const a of p.actions) if (/[a-zA-Z]/.test(a.label)) noEnglish = false
  assert.equal(noEnglish, true)
  const storage = memoryStorage()
  const denied = authorizeAssistantAction({ role: 'customer', action: 'price.markup', storage, actor: 'مشتری' })
  assert.equal(denied.allowed, false)
  assert.ok(denied.message.includes('انجام نشد'))
  assert.equal(eventsOfType(storage, 'assistant.action_denied').length, 1)
  const allowed = authorizeAssistantAction({ role: 'admin', action: 'price.markup', storage })
  assert.equal(allowed.allowed, true)
})

test('guestSync: offline queue, mirror, flush success and failure', async () => {
  const storage = memoryStorage()
  const sid = guestSessionId(storage)
  assert.ok(sid.startsWith('gs-'))
  assert.equal(guestSessionId(storage), sid)
  const offline = await syncGuestCart(storage, null, [{ sku: 'MP-0001', qty: 2 }])
  assert.equal(offline.pending, 1)
  assert.equal(offline.online, false)
  assert.ok(Array.isArray(loadGuestMirror(storage).cart))
  addToCart(storage, { sku: 'MP-0001', name: 'میلگرد 12', price: 125909, qty: 2 })
  const queuedCart = await syncGuestCart(storage, null)
  assert.equal(queuedCart.pending, 2)
  assert.equal(loadGuestMirror(storage).cart.length, 1)
  await flushGuestSync(storage, null)
  assert.equal(loadGuestSyncQueue(storage).length, 2)
  const calls = []
  const okClient = { rpc: async (name, args) => { calls.push({ name, args }); return { error: null } } }
  const flushed = await flushGuestSync(storage, okClient)
  assert.equal(flushed.synced, 2)
  assert.equal(flushed.pending, 0)
  assert.equal(calls[0].name, 'ls_guest_sync_phase1_092')
  assert.equal(calls[0].args.p_kind, 'cart')
  const failing = await syncGuestRequest(storage, { rpc: async () => ({ error: { message: 'offline' } }) }, { id: 'gpf-9', name: 'مشتری' })
  assert.equal(failing.pending, 1)
  assert.equal(failing.online, false)
  queueGuestSync(storage, 'inquiry', { inquiry: { id: 'inq-1' } })
  assert.equal(loadGuestSyncQueue(storage).length, 2)
  const ok2 = await flushGuestSync(storage, okClient)
  assert.equal(ok2.synced, 2)
  assert.equal(ok2.pending, 0)
  const stats = guestSyncStats(storage)
  assert.equal(stats.pending, 0)
  assert.equal(stats.sessionId, sid)
  await syncGuestInquiry(storage, null, { id: 'inq-2' })
  assert.equal(guestSyncStats(storage).pending, 1)
})

test('AI secrets: parsed from local file outside repo, never exposed in public status', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'metalino-ai-test-'))
  const envPath = path.join(dir, 'ai.env')
  fs.writeFileSync(envPath, 'AI_BASE_URL=https://api.example.test/v1\nAI_API_KEY="very-secret-key-123"\nAI_MODEL=test-model\nAI_EMBEDDING_MODEL=test-embed\n', 'utf8')
  assert.deepEqual(parseEnvFile('# comment\nAI_MODEL=x\nOTHER=y\n'), { AI_MODEL: 'x' })
  const secrets = loadLocalSecrets({ env: {}, envPath })
  assert.equal(secrets.exists, true)
  assert.equal(secrets.configured, true)
  assert.equal(secrets.hasApiKey, true)
  assert.equal(secrets.values.AI_MODEL, 'test-model')
  assert.equal(secrets.model, 'test-model')
  const pub = publicSecretStatus(secrets)
  assert.equal(JSON.stringify(pub).includes('very-secret-key-123'), false)
  assert.equal(pub.hasApiKey, true)
  assert.equal(pub.baseUrlHost, 'api.example.test')
  const missing = loadLocalSecrets({ env: {}, envPath: path.join(dir, 'nope.env') })
  assert.equal(missing.exists, false)
  assert.equal(missing.configured, false)
  assert.ok(defaultAiEnvPath({}).endsWith(path.join('.metalino', 'ai.env')))
  fs.rmSync(dir, { recursive: true, force: true })
})

test('AI core: rules by default, LLM rewrite when keyed, fallback on provider error', async () => {
  const none = createAssistantCore({ secrets: { configured: false, values: {} } })
  assert.equal(none.status().mode, 'rules')
  assert.equal(none.status().llmReady, false)
  const ruleRes = await none.buyerGuide({ question: 'میلگرد ۱۲ دارید؟', catalog: CATALOG })
  assert.equal(ruleRes.mode, 'rules')
  assert.equal(ruleRes.found, true)
  assert.equal(ruleRes.fallbackReason, 'not_configured')
  assert.ok(ruleRes.answer.length > 0)

  const secretKey = 'sk-test-secret-should-not-leak'
  const secrets = {
    configured: true, exists: true, envPath: 'C:/tmp/ai.env', hasApiKey: true, baseUrlHost: 'api.example.test', model: 'test-model',
    values: { AI_BASE_URL: 'https://api.example.test/v1', AI_API_KEY: secretKey, AI_MODEL: 'test-model' }
  }
  let captured = null
  const okFetch = async (url, opts) => {
    captured = { url, opts }
    return { ok: true, json: async () => ({ model: 'test-model', choices: [{ message: { content: 'فقط بر اساس فهرست کالای متالینو: میلگرد ۱۲ ذوب آهن موجود است.' } }] }) }
  }
  const core = createAssistantCore({ secrets, fetchImpl: okFetch })
  const status = core.status()
  assert.equal(status.mode, 'llm')
  assert.equal(JSON.stringify(status).includes(secretKey), false)
  const llmRes = await core.buyerGuide({ question: 'میلگرد ۱۲ دارید؟', catalog: CATALOG })
  assert.equal(llmRes.mode, 'llm')
  assert.equal(llmRes.model, 'test-model')
  assert.ok(llmRes.answer.includes('فقط بر اساس فهرست کالای متالینو'))
  assert.ok(llmRes.rulesAnswer.includes('میلگرد'))
  assert.equal(captured.url, 'https://api.example.test/v1/chat/completions')
  assert.ok(captured.opts.headers.authorization.includes(secretKey))
  assert.ok(captured.opts.body.includes('فقط و فقط از روی فهرست'))
  const missingRes = await core.buyerGuide({ question: 'دوربین مداربسته دارید؟', catalog: CATALOG })
  assert.equal(missingRes.mode, 'rules')
  assert.equal(missingRes.found, false)

  const down = createAssistantCore({ secrets, fetchImpl: async () => { throw new Error('network down') } })
  const fallback1 = await down.buyerGuide({ question: 'میلگرد ۱۲ دارید؟', catalog: CATALOG })
  assert.equal(fallback1.mode, 'rules')
  assert.equal(fallback1.fallbackReason, 'provider_unreachable')
  assert.ok(fallback1.answer.includes('میلگرد'))
  const bad = createAssistantCore({ secrets, fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) }) })
  const fallback2 = await bad.buyerGuide({ question: 'میلگرد ۱۲ دارید؟', catalog: CATALOG })
  assert.equal(fallback2.mode, 'rules')
  assert.equal(fallback2.fallbackReason, 'provider_error')
  const empty = createAssistantCore({ secrets, fetchImpl: async () => ({ ok: true, json: async () => ({ choices: [] }) }) })
  const fallback3 = await empty.buyerGuide({ question: 'میلگرد ۱۲ دارید؟', catalog: CATALOG })
  assert.equal(fallback3.mode, 'rules')
  assert.equal(fallback3.fallbackReason, 'provider_empty')

  const draftRes = await none.proformaDraft({ request: { id: 'r1', name: 'مشتری', items: [{ sku: 'MP-0001', qty: 1, unit: 'تن' }] }, catalog: CATALOG })
  assert.equal(draftRes.mode, 'rules')
  assert.equal(draftRes.draft.pricedTotal, 125909)
  assert.equal(draftRes.fallbackReason, 'not_configured')
  const draftLlm = await core.proformaDraft({ request: { id: 'r1', name: 'مشتری', items: [{ sku: 'MP-0001', qty: 1, unit: 'تن' }] }, catalog: CATALOG })
  assert.equal(draftLlm.mode, 'llm')
  assert.ok(draftLlm.rulesMessage.includes('۱۲۵٬۹۰۹'))
  const profile = await core.accountProfile({ role: 'office_agent' })
  assert.equal(profile.profile.role, 'office_agent')
  await assert.rejects(() => core.handle('unknown'), err => err.code === 'unknown_kind')
  assert.ok(JSON.stringify(fallback1).includes(secretKey) === false)
})

test('AI local server: health and buyer-guide over HTTP on loopback with rules fallback', async () => {
  const server = createLocalAssistantServer({ env: {}, secrets: { configured: false, values: {}, envPath: 'x', exists: false, hasApiKey: false, baseUrlHost: '', model: '' } })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  try {
    const health = await fetch(`http://127.0.0.1:${port}/health`)
    assert.equal(health.status, 200)
    const h = await health.json()
    assert.equal(h.mode, 'rules')
    assert.equal(h.llmReady, false)
    const answer = await fetch(`http://127.0.0.1:${port}/assistant/buyer-guide`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: 'میلگرد ۱۲ دارید؟', catalog: CATALOG })
    })
    assert.equal(answer.status, 200)
    const a = await answer.json()
    assert.equal(a.mode, 'rules')
    assert.equal(a.found, true)
    assert.equal(a.sourceLabel, BUYER_GUIDE_SOURCE_LABEL)
    const notFound = await fetch(`http://127.0.0.1:${port}/nope`)
    assert.equal(notFound.status, 404)
    const badJson = await fetch(`http://127.0.0.1:${port}/assistant/buyer-guide`, { method: 'POST', body: '{bad' })
    assert.equal(badJson.status, 400)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})

test('n8n phase-one workflows: ready files, inactive, courier-only, no secrets or decisions', () => {
  const dir = path.join(ROOT, 'n8n', 'phase1-workflows')
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()
  assert.deepEqual(files, [
    '01-ahanprice-hourly-courier.json',
    '02-retry-notice.json',
    '03-customer-followup-daily.json',
    '04-morning-report-daily.json',
    '05-sms-outbox-courier.json'
  ])
  const allowedTypes = new Set([
    'n8n-nodes-base.scheduleTrigger', 'n8n-nodes-base.errorTrigger',
    'n8n-nodes-base.set', 'n8n-nodes-base.httpRequest'
  ])
  for (const file of files) {
    const json = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
    assert.equal(json.active, false, file)
    assert.ok(Array.isArray(json.nodes) && json.nodes.length >= 2, file)
    assert.ok(json.connections && typeof json.connections === 'object', file)
    const triggers = json.nodes.filter(n => /Trigger$/.test(n.type))
    assert.ok(triggers.length >= 1, file)
    for (const node of json.nodes) {
      assert.ok(allowedTypes.has(node.type), `${file}: ${node.type}`)
      assert.equal(Boolean(node.credentials), false, file)
      assert.equal(Boolean(node.parameters?.jsCode), false, file)
      assert.equal(node.type.includes('code'), false, file)
    }
    const posts = json.nodes.filter(n => n.type === 'n8n-nodes-base.httpRequest' && n.parameters?.method === 'POST')
    for (const post of posts) {
      assert.match(post.parameters.url, /^https:\/\/YOUR-METALINO-APP\.example\/api\/assistants\//, file)
      assert.equal(post.retryOnFail, true, file)
      assert.ok(post.maxTries >= 3, file)
    }
    const text = JSON.stringify(json)
    assert.equal(/service_role|supabase_key|api[_-]?key\s*[:=]/i.test(text), false, file)
    const raw = fs.readFileSync(path.join(dir, file), 'utf8')
    assert.equal(/OPENAI|AI_API_KEY|Bearer\s+[A-Za-z0-9]/.test(raw), false, file)
  }
  const courier = JSON.parse(fs.readFileSync(path.join(dir, '01-ahanprice-hourly-courier.json'), 'utf8'))
  assert.ok(JSON.stringify(courier).includes('https://ahanprice.com/'))
  assert.match(JSON.stringify(courier), /categoryUrl/)
  const getNode = courier.nodes.find(n => n.type === 'n8n-nodes-base.httpRequest' && n.parameters?.method !== 'POST')
  assert.ok(getNode)
  assert.equal(getNode.retryOnFail, true)
  assert.ok(getNode.maxTries >= 3)
  const readme = fs.readFileSync(path.join(dir, 'README.fa.md'), 'utf8')
  assert.ok(readme.includes('YOUR-METALINO-APP.example'))
  assert.ok(readme.includes('Import from File'))
  assert.match(readme, /هیچ‌کدام از این فایل‌ها بارگذاری نشده‌اند/)
  assert.ok(readme.includes('robots') || readme.includes('محدودیت'))
})

test('wiring: buttons and sync hooks exist on existing pages only', () => {
  const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8')
  const market = read('src/productsMarket.js')
  assert.ok(market.includes('data-mk-buyer-guide'))
  assert.ok(market.includes('openBuyerGuideModal'))
  assert.ok(market.includes('resolveBasePrice'))
  assert.ok(market.includes('applyMarkup'))
  assert.equal(market.includes('آهن‌پرایس'), false)
  const price = read('src/pricePage.js')
  for (const hook of ['data-open-supplier', 'data-open-cleaner', 'data-open-ahan', 'data-open-markup', 'openSupplierAssistantModal', 'openDataCleanerModal', 'openAhanSyncModal', 'openMarkupModal']) {
    assert.ok(price.includes(hook), hook)
  }
  const pre = read('src/preinvoicePage.js')
  assert.ok(pre.includes('data-open-proforma-assistant'))
  assert.ok(pre.includes('openProformaAssistantModal'))
  const roleUi = read('src/roleOpsUi.js')
  assert.ok(roleUi.includes('data-roleops-assistant'))
  assert.ok(roleUi.includes('openAccountAssistantModal'))
  const guest = read('src/guestFlowUi.js')
  assert.ok(guest.includes('syncGuestCart'))
  assert.ok(guest.includes('syncGuestRequest'))
  assert.ok(guest.includes('syncGuestInquiry'))
  assert.ok(guest.includes("pushGuest(storage, 'request', createdReq)"))
  const main = read('src/main.js')
  assert.ok(main.includes('window.__metalinoDb=supabase'))
  const migration = read('supabase/migrations/092_guest_sync_phase1.sql')
  assert.ok(migration.includes('ls_guest_sync_phase1_092'))
  assert.ok(migration.includes('security definer'))
  assert.ok(migration.includes('enable row level security'))
  assert.ok(read('supabase/rollback/092_guest_sync_phase1_ROLLBACK.sql').includes('drop table if exists public.ls_guest_requests_092'))
  const pkg = JSON.parse(read('package.json'))
  assert.ok(pkg.scripts['ai:local'])
  assert.ok(pkg.scripts['ahan:sync'])
  const gitignore = read('.gitignore')
  assert.ok(gitignore.includes('.metalino/'))
  assert.ok(gitignore.includes('.metalino-local/'))
  const cli = read('scripts/ahanprice-sync.mjs')
  assert.ok(cli.includes('robots.txt'))
  assert.ok(cli.includes('isAllowed'))
  assert.ok(cli.includes('parseAhanHtml'))
  assert.ok(cli.includes('createAhanReport'))
})
