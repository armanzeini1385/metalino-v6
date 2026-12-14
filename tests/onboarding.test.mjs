import test from 'node:test'
import assert from 'node:assert/strict'
import { dockItems, mobileDockHtml, DOCK_STYLES, DEFAULT_DOCK_STYLE, normalizeDockStyle, dockStyleLabel, dockStylePickerHtml } from '../src/mobileDock.js'
import { QUIZ_KEY, loadQuiz, saveQuiz, shouldAutoShowQuiz, quizPrefill } from '../src/welcomeQuiz.js'

const memoryStorage = () => {
  const map = new Map()
  return { getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)) }
}

test('guest dock offers home, market, assistant, quote and signup shortcuts', () => {
  const items = dockItems({ role: 'guest', user: null })
  assert.deepEqual(items.map(item => item.key), ['home', 'products', 'ai', 'rfq', 'signup'])
  assert.deepEqual(items.map(item => item.glyph), ['home', 'store', 'bot', 'searchPlus', 'userPlus'])
})

test('customer dock includes orders, quote and assistant with counts', () => {
  const items = dockItems({ role: 'customer', user: { id: 'u1' }, counts: { orders: 2, rfq: 1 } })
  assert.ok(items.some(item => item.key === 'ai'))
  assert.equal(items.find(item => item.key === 'orders').badge, 2)
  assert.equal(items.find(item => item.key === 'rfq').badge, 1)
  assert.ok(items.length <= 5)
})

test('staff docks respect permissions', () => {
  assert.ok(dockItems({ role: 'qc', user: { id: 'u1' } }).every(item => item.key !== 'tickets'))
  assert.ok(dockItems({ role: 'support', user: { id: 'u1' } }).some(item => item.key === 'tickets'))
  assert.equal(dockItems({ role: 'super_admin', user: { id: 'u1' } })[0].key, 'control')
})

test('dock html marks the active view and escapes fixed labels only', () => {
  const html = mobileDockHtml({ role: 'customer', user: { id: 'u1' }, counts: {}, view: 'orders', icon: () => '<svg></svg>' })
  assert.match(html, /aria-current="page"/)
  assert.match(html, /app\.go\('orders'\)/)
  assert.match(html, /class="mobile-dock"/)
})

test('به‌صورت پیش‌فرض نوار پایین روی «گوی مایع» است و هفت ظاهر قابل انتخاب دارد', () => {
  assert.equal(DEFAULT_DOCK_STYLE, 'n6')
  assert.deepEqual(DOCK_STYLES.map(s => s.id), ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'])
  assert.equal(normalizeDockStyle('n7'), 'n7')
  assert.equal(normalizeDockStyle('bogus'), 'n6')
  assert.equal(normalizeDockStyle(undefined), 'n6')
  assert.equal(dockStyleLabel('n6'), 'گوی مایع')
  assert.ok(DOCK_STYLES.every(s => s.name && s.hint))

  const picker = dockStylePickerHtml('n3')
  assert.ok(picker.includes('role="radiogroup"'))
  assert.equal((picker.match(/data-dock-style-opt="/g) || []).length, 7)
  assert.match(picker, /aria-checked="true"[^>]*data-dock-style-opt="n3"/)
  assert.ok(picker.includes(`onclick="app.setDockStyle('n6')"`))
  assert.equal((picker.match(/aria-checked="true"/g) || []).length, 1)

  const ctx = { role: 'customer', user: { id: 'u1' }, counts: {}, view: 'products', icon: () => '<svg></svg>' }
  const dflt = mobileDockHtml(ctx)
  assert.ok(dflt.includes('data-dock-style="n6"'))
  assert.ok(dflt.includes('class="pill"') && dflt.includes('class="pill-trail"'))
  assert.ok(dflt.includes('class="orb6"') && dflt.includes('class="liq a"') && dflt.includes('class="liq c"'))
  assert.ok(dflt.includes('orb-slot'))
  assert.ok(mobileDockHtml({ ...ctx, style: 'n6' }) === dflt)
  assert.ok(mobileDockHtml({ ...ctx, style: 'invalid' }).includes('data-dock-style="n6"'))

  const n7 = mobileDockHtml({ ...ctx, style: 'n7' })
  assert.ok(n7.includes('data-dock-style="n7"'))
  assert.ok(n7.includes('<div class="pod">') && n7.includes('class="ni-icon orb7"') && n7.includes('orb7-orbit'))
  assert.ok(n7.includes('</div><button type="button" class="md-item nav-item center md-item--assistant'))
  assert.ok(!n7.includes('class="pill"'))

  const n4 = mobileDockHtml({ ...ctx, style: 'n4' })
  assert.ok(n4.includes('data-dock-style="n4"') && n4.includes('class="blob"'))
  const n1 = mobileDockHtml({ ...ctx, style: 'n1' })
  assert.ok(n1.includes('data-dock-style="n1"') && !n1.includes('class="pill"') && !n1.includes('orb6'))
})

test('quiz stays hidden only after it is completed', () => {
  const storage = memoryStorage()
  assert.equal(shouldAutoShowQuiz(storage), true)
  saveQuiz({ done: true, persona: 'buyer_project' }, storage)
  assert.equal(shouldAutoShowQuiz(storage), false)
  assert.equal(loadQuiz(storage).persona, 'buyer_project')
  assert.match(loadQuiz(storage).savedAt, /^\d{4}-\d{2}-\d{2}T/)
  assert.equal(loadQuiz(storage)?.[QUIZ_KEY], undefined)
})

test('broken quiz storage never throws', () => {
  const storage = { getItem: () => '{not json', setItem: () => { throw new Error('quota') } }
  assert.equal(loadQuiz(storage), null)
  assert.equal(saveQuiz({ done: true }, storage), false)
})

test('quiz prefill builds an honest RFQ draft without inventing products', () => {
  const prefs = quizPrefill({ persona: 'buyer_project', goal: 'quote', category: 'میلگرد و آرماتور', qty: '۲۰ تن', city: 'تهران', time: 'این هفته' })
  assert.equal(prefs.product, 'نیاز به میلگرد و آرماتور')
  assert.equal(prefs.qty, '۲۰ تن')
  assert.equal(prefs.city, 'تهران')
  assert.equal(prefs.time, 'این هفته')
  assert.match(prefs.note, /نقش موردنظر/)
  assert.equal(quizPrefill({}).time, 'فوری')
})
