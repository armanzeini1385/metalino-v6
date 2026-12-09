import test from 'node:test'
import assert from 'node:assert/strict'
import { executeReadTool } from '../ai/tools.mjs'

function fakeStore() {
  const calls = []
  return {
    calls,
    catalogSearch: async input => { calls.push(input); return [{ id: 'x', name: 'میلگرد', price: 42500 }] }
  }
}

test('an invalid read tool payload is returned as a tool error instead of failing the run', async () => {
  const store = fakeStore()
  const result = await executeReadTool({ store, token: 't', userId: 'u', tool: 'catalog.search', payload: {} })
  assert.equal(result.ok, false)
  assert.equal(result.error_code, 'invalid_tool_payload')
  assert.equal(store.calls.length, 0)
})

test('a valid read tool payload reaches the store with normalized limits', async () => {
  const store = fakeStore()
  const result = await executeReadTool({ store, token: 't', userId: 'u', tool: 'catalog.search', payload: { query: 'میلگرد' } })
  assert.equal(result.ok, true)
  assert.deepEqual(store.calls[0], { userId: 'u', query: 'میلگرد', limit: 10 })
  assert.equal(result.result[0].name, 'میلگرد')
})
