import test from 'node:test'
import assert from 'node:assert/strict'
import { journeyModel, journeyStages, JOURNEY_STATIONS } from '../src/orderJourney.js'

const order = (status, history = []) => ({
  id: 'o-1',
  order_number: 'ML-1001',
  status,
  delivery_city: 'تهران',
  eta: '2026-12-05T00:00:00Z',
  created_at: '2026-11-29T08:00:00Z',
  total_amount: '120000000',
  currency: 'IRR',
  ls_vendors: { name: 'فولاد آریا' },
  ls_order_items: [{ quantity: 5, unit: 'ton', ls_products: { name: 'میلگرد A3' } }],
  ls_order_status_history: history.map(([status, at]) => ({ status, created_at: at, note: '' }))
})

test('pending orders sit on the first station', () => {
  const stages = journeyStages('pending', [])
  assert.equal(stages.currentIndex, 0)
  assert.equal(stages.cancelled, false)
  assert.equal(stages.complete, false)
  assert.equal(stages.percent, 17)
  assert.deepEqual(stages.stations.map(station => station.state), ['current', 'pending', 'pending', 'pending', 'pending', 'pending'])
})

test('shipped orders mark earlier stations done', () => {
  const stages = journeyStages('shipped', [{ status: 'confirmed', created_at: '2026-11-29T09:00:00Z' }])
  assert.equal(stages.currentIndex, 4)
  assert.deepEqual(stages.stations.map(station => station.state), ['done', 'done', 'done', 'done', 'current', 'pending'])
  assert.ok(stages.stations[1].at)
})

test('delivered orders complete every station', () => {
  const stages = journeyStages('delivered', [])
  assert.equal(stages.currentIndex, 5)
  assert.equal(stages.complete, true)
  assert.equal(stages.percent, 100)
  assert.ok(stages.stations.every(station => station.state === 'done'))
})

test('cancelled orders keep the last reached stage', () => {
  const stages = journeyStages('cancelled', [
    { status: 'pending', created_at: '2026-11-29T08:10:00Z' },
    { status: 'confirmed', created_at: '2026-11-29T10:00:00Z' },
    { status: 'cancelled', created_at: '2026-11-29T12:00:00Z' }
  ])
  assert.equal(stages.cancelled, true)
  assert.equal(stages.currentIndex, 1)
  assert.equal(stages.stations[0].state, 'done')
  assert.equal(stages.stations[1].state, 'cancelled')
  assert.equal(stages.stations[2].state, 'pending')
})

test('model carries station labels, metadata and Persian formatting', () => {
  const [model] = journeyModel([order('quality_check')])
  assert.equal(model.label, 'ML-1001')
  assert.equal(model.current.title, JOURNEY_STATIONS[2].title)
  assert.equal(model.nextTitle, JOURNEY_STATIONS[3].title)
  assert.match(model.percent.toString(), /^\d+$/)
  assert.ok(model.stations.every(station => station.title && station.sub))
  assert.equal(model.vendorText, 'فولاد آریا')
  assert.equal(model.cityText, 'تهران')
  assert.notEqual(model.etaText, '')
})

test('empty or invalid row lists produce no model', () => {
  assert.deepEqual(journeyModel([]), [])
  assert.deepEqual(journeyModel(null), [])
})
