import test from 'node:test'
import assert from 'node:assert/strict'
import { dockItems, mobileDockHtml } from '../src/mobileDock.js'
import { QUIZ_KEY, loadQuiz, saveQuiz, shouldAutoShowQuiz, quizPrefill } from '../src/welcomeQuiz.js'

const memoryStorage = () => {
  const map = new Map()
  return { getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)) }
}

test('guest dock keeps the assistant and login shortcuts', () => {
  const items = dockItems({ role: 'guest', user: null })
  assert.deepEqual(items.map(item => item.key), ['products', 'search', 'ai', 'login'])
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
