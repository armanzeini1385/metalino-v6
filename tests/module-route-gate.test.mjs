import { test } from 'node:test'
import assert from 'node:assert/strict'
import { VIEW_MODULE_MAP } from '../src/routes.js'
import { loadViewFlags, viewBlockedByFlag, moduleState } from '../src/modules/flags.js'

const fakeDb = disabled => ({
  rpc: async (name, args) => {
    assert.equal(name, 'ls_module_enabled_050')
    assert.ok(args && typeof args.p_key === 'string')
    return { data: disabled.includes(args.p_key) ? false : true, error: null }
  }
})

const failingDb = () => ({
  rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } })
})

test('every gated route maps to a registry module key', () => {
  assert.equal(VIEW_MODULE_MAP.products, 'core.market')
  assert.equal(VIEW_MODULE_MAP.rfq, 'core.rfq')
  assert.equal(VIEW_MODULE_MAP.orders, 'core.orders')
  assert.equal(VIEW_MODULE_MAP.finance, 'core.finance')
  assert.equal(VIEW_MODULE_MAP.operations, 'core.operations')
  assert.equal(VIEW_MODULE_MAP.assignments, undefined)
  assert.equal(VIEW_MODULE_MAP.control, 'control.center')
})

test('a disabled module blocks exactly its routes', async () => {
  await loadViewFlags(fakeDb(['core.finance']))
  assert.equal(viewBlockedByFlag('finance'), 'core.finance')
  assert.equal(viewBlockedByFlag('orders'), null)
  assert.equal(viewBlockedByFlag('products'), null)
  assert.equal(viewBlockedByFlag('home'), null)
  assert.equal(viewBlockedByFlag('login'), null)
})

test('all mapped keys are requested once and enabled by default', async () => {
  const seen = []
  const db = { rpc: async (name, args) => { seen.push(args.p_key); return { data: true, error: null } } }
  await loadViewFlags(db)
  assert.equal(seen.length, new Set(Object.values(VIEW_MODULE_MAP)).size)
  assert.equal(new Set(seen).size, seen.length)
  assert.ok(Object.values(moduleState.flags).every(value => value === true))
  assert.equal(viewBlockedByFlag('finance'), null)
})

test('a missing function or transient error keeps routes enabled', async () => {
  await loadViewFlags(failingDb())
  assert.equal(viewBlockedByFlag('finance'), null)
  assert.equal(viewBlockedByFlag('control'), null)
  assert.equal(moduleState.flagsLoaded, true)
})

test('a throwing rpc never breaks navigation', async () => {
  const db = { rpc: () => { throw new Error('network down') } }
  await loadViewFlags(db)
  assert.equal(viewBlockedByFlag('orders'), null)
})

test('signing out clears cached flags', async () => {
  await loadViewFlags(fakeDb(['core.finance']))
  assert.equal(viewBlockedByFlag('finance'), 'core.finance')
  await loadViewFlags(null)
  assert.equal(viewBlockedByFlag('finance'), null)
  assert.deepEqual(moduleState.flags, {})
})
