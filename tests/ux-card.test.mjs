import test from 'node:test'
import assert from 'node:assert/strict'
import { initUx, productCardUx } from '../src/ux.js'

const deps = {
  state: { specMap: new Map(), compare: [], query: '', category: 'همه', fBrand: '', fCity: '', fMin: '', fMax: '', sort: 'default' },
  esc: value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])),
  money: value => Number(value).toLocaleString('fa-IR'),
  icon: () => '<i class="icon"></i>',
  img: () => '<img alt="">',
  jsValue: value => JSON.stringify(value),
  heart: () => '<button class="fav-heart"></button>',
  fav: { ids: new Set() },
  applyFilters: list => list,
  getProducts: () => [],
  demoProduct: () => false,
  toast: () => {},
  go: () => {},
  render: () => {},
  addToCart: () => {},
  openProduct: () => {},
}
initUx(deps)

const base = {
  id: 'p1', name: 'میلگرد آجدار A3', cat: 'میلگرد', spec: 'قطر ۱۴ — استاندارد', seller: 'فولاد تهران', brand: 'ذوب‌آهن',
  price: 60000000, unit: 'ریال / تن', unitCode: 'ton', stockQty: 24, stockKnown: true, stock: '۲۴ تن موجود',
  priceRows: [{ price: 60000000 }, { price: 58000000 }, { price: 55000000 }],
}

test('combined card places the media column first and keeps real product facts', () => {
  deps.state.specMap.set('p1', { size_label: '۱۴', size_value: 14, size_unit: 'mm', technical_number: 'A3-14', warehouse_city: 'تهران' })
  const html = productCardUx(base)
  assert.ok(html.includes('ux-card--combo'))
  assert.ok(html.indexOf('ux-card-media') < html.indexOf('ux-card-body'), 'media column must precede the info column (right side in RTL)')
  assert.ok(html.includes('۶۰٬۰۰۰٬۰۰۰'), 'current price must come from the product record')
  assert.ok(html.includes('A3-14') && html.includes('۱۴') && html.includes('تهران'), 'spec strip must use recorded spec fields')
  assert.ok(html.includes('افزودن به استعلام') && html.includes('ux-compare'), 'actions must survive the layout change')
})

test('combined card renders a real price-trend chart only when two valid prices exist', () => {
  deps.state.specMap.set('p1', { size_label: '۱۴' })
  const html = productCardUx(base)
  assert.ok(html.includes('روند قیمت ثبت‌شده') && html.includes('ch-spark'), 'trend sparkline missing for multiple valid prices')
  assert.ok(html.includes('↑ ۹٫۱٪'), 'trend percent must follow the recorded prices oldest to newest')
  const single = productCardUx({ ...base, priceRows: [{ price: 60000000 }] })
  assert.ok(!single.includes('ch-spark') && !single.includes('روند قیمت ثبت‌شده'), 'single price must not invent a trend')
})

test('missing specifications are labeled as not recorded and text stays escaped', () => {
  deps.state.specMap.delete('p1')
  const html = productCardUx({ ...base, priceRows: [], name: '<b>خطر</b>' })
  assert.equal((html.match(/ثبت نشده/g) || []).length, 3, 'each missing spec cell must say not recorded')
  assert.ok(html.includes('&lt;b&gt;خطر&lt;/b&gt;') && !html.includes('<b>خطر</b>'), 'product text must stay escaped')
})
