import test from 'node:test'
import assert from 'node:assert/strict'
import { CART_STORAGE_KEY, addCartItem, cartQuoteDraft, loadCart, normalizeCart, normalizeCartQuantity, removeCartItem, saveCart, updateCartItem } from '../src/cart.js'

const memoryStorage = (initial = {}) => {
  const values = new Map(Object.entries(initial))
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), values }
}

test('cart quantities normalize Persian and Arabic decimals', () => {
  assert.equal(normalizeCartQuantity(' ۲٫۵ '), '2.5')
  assert.equal(normalizeCartQuantity('٣.125'), '3.125')
  for (const value of ['0', '-1', '1.0001', '1e3', '', '۱۲۳456789012']) assert.equal(normalizeCartQuantity(value), null)
})

test('stored cart is bounded, deduplicated and rejects malformed identifiers', () => {
  const cart = normalizeCart([
    { productId: 'p1', quantity: '2' },
    { productId: 'p1', quantity: '99' },
    { productId: '<script>', quantity: '1' },
    { productId: 'p2', quantity: '0' },
    'p3'
  ])
  assert.deepEqual(cart, [{ productId: 'p1', quantity: '2' }, { productId: 'p3', quantity: '1' }])
  assert.equal(normalizeCart(Array.from({ length: 101 }, (_, index) => ({ productId: `p${index}`, quantity: '1' }))).length, 100)
})

test('cart persistence survives reload and fails closed on invalid JSON or storage errors', () => {
  const storage = memoryStorage()
  const cart = addCartItem([], 'p1', '۲٫۵')
  assert.equal(saveCart(cart, storage), true)
  assert.deepEqual(loadCart(storage), [{ productId: 'p1', quantity: '2.5' }])
  assert.ok(storage.values.has(CART_STORAGE_KEY))
  storage.values.set(CART_STORAGE_KEY, '{broken')
  assert.deepEqual(loadCart(storage), [])
  const blocked = { getItem: () => { throw Error('blocked') }, setItem: () => { throw Error('blocked') } }
  assert.deepEqual(loadCart(blocked), [])
  assert.equal(saveCart(cart, blocked), false)
})

test('cart add, update and remove preserve valid quantities', () => {
  let cart = addCartItem([], 'p1')
  cart = addCartItem(cart, 'p1', '9')
  assert.deepEqual(cart, [{ productId: 'p1', quantity: '1' }])
  cart = updateCartItem(cart, 'p1', '۴.۲۵۰')
  assert.equal(cart[0].quantity, '4.250')
  assert.deepEqual(updateCartItem(cart, 'p1', '0'), cart)
  assert.deepEqual(removeCartItem(cart, 'p1'), [])
})

test('quote draft carries quantities and units without hiding missing products', () => {
  const products = [{ id: 'p1', name: 'میلگرد', spec: 'A3', unitCode: 'kg' }]
  const draft = cartQuoteDraft([{ productId: 'p1', quantity: '2.5' }, { productId: 'missing', quantity: '1' }], products)
  assert.equal(draft.missing, 1)
  assert.equal(draft.selected.length, 1)
  assert.equal(draft.product, 'میلگرد — A3')
  assert.equal(draft.qty, 'میلگرد: 2.5 کیلوگرم')
})
