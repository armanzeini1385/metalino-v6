import test from 'node:test'
import assert from 'node:assert/strict'
import { PAGE_SIZE, pageModel } from '../src/pagination.js'

test('pagination clamps pages and calculates scoped offsets', () => {
  assert.deepEqual(pageModel(41, 1), { page: 1, pageCount: 3, size: 20, count: 41, offset: 0, from: 1, to: 20, hasPrev: false, hasNext: true })
  assert.deepEqual(pageModel(41, 99), { page: 3, pageCount: 3, size: 20, count: 41, offset: 40, from: 41, to: 41, hasPrev: true, hasNext: false })
})

test('empty and invalid pagination inputs remain safe', () => {
  assert.equal(pageModel(0, -4).page, 1)
  assert.equal(pageModel(0, 0).from, 0)
  assert.equal(pageModel(10, 0).page, 1)
  assert.equal(pageModel(10, 1, 0).size, PAGE_SIZE)
})
