import test from 'node:test'
import assert from 'node:assert/strict'
import { filterProducts, normalizeFa } from '../src/productSearch.js'

const products = [
  { id: 'p1', name: 'میلگرد آجدار A3', spec: 'قطر ۱۴', seller: 'فروشگاه یک', brand: 'ذوب‌آهن', city: 'تهران' },
  { id: 'p2', name: 'تیرآهن دوفلزی', spec: 'گرید ST37', seller: 'فروشگاه دو', brand: 'اصفهان', city: 'اصفهان' },
  { id: 'p3', name: 'ورق گرم', spec: 'ضخامت ۸', seller: 'فروشگاه سه', brand: null, city: 'تهران' },
]

test('brand filter keeps only matching database products', () => {
  const result = filterProducts(products, new Map(), { brand: 'ذوب‌آهن' })
  assert.deepEqual(result.map(product => product.id), ['p1'])
})

test('brand filter normalizes Persian text and surrounding whitespace', () => {
  assert.equal(normalizeFa('  كوشان  '), 'کوشان')
  const result = filterProducts(
    [{ ...products[0], brand: 'كوشان' }],
    new Map(),
    { brand: '  کوشان  ' },
  )
  assert.equal(result.length, 1)
})

test('missing brand is excluded only while a brand filter is active', () => {
  assert.equal(filterProducts(products, new Map(), { brand: 'ذوب‌آهن' }).some(product => product.id === 'p3'), false)
  assert.equal(filterProducts(products, new Map(), {}).length, products.length)
})

test('query and brand filters can be combined', () => {
  const result = filterProducts(products, new Map(), { query: 'آجدار', brand: 'ذوب‌آهن' })
  assert.deepEqual(result.map(product => product.id), ['p1'])
})
