import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AGENTS, AGENT_CODES, APPROVAL_TOOLS, READ_TOOLS, chunkDocument,
  validateAgentOutput, validateProviderEnvelope, validateToolCalls
} from '../ai/contracts.mjs'

const chunkId = 'aaaaaaaa-1111-4111-8111-111111111111'

function output(agent = 'buyer', overrides = {}) {
  return {
    schema_version: '1.0', agent, locale: 'fa', grounding: 'supported',
    summary: 'خلاصهٔ مبتنی بر منبع مجاز', answer: 'پاسخ مستند به سند بازیابی‌شده.',
    confidence: 0.7, citations: [{ chunk_id: chunkId }], actions: [], handoff: null,
    ...overrides
  }
}

test('all eleven required agents have bounded explicit tool policies', () => {
  assert.equal(AGENT_CODES.length, 11)
  assert.equal(new Set(AGENT_CODES).size, 11)
  for (const code of AGENT_CODES) {
    const agent = AGENTS[code]
    assert.equal(agent.code, code)
    assert.ok(agent.title && agent.purpose)
    assert.ok(agent.tools.length > 0)
    assert.ok(agent.tools.every(tool => [...READ_TOOLS, ...APPROVAL_TOOLS].includes(tool)))
    assert.equal(validateAgentOutput(output(code)).agent, code)
  }
  assert.deepEqual(AGENTS.finance.tools, ['workspace.dashboard'])
  assert.deepEqual(AGENTS.logistics.tools, ['workspace.dashboard', 'order.summary'])
  assert.ok(!AGENTS.orchestrator.tools.some(tool => APPROVAL_TOOLS.includes(tool)))
})

test('structured output rejects identity, locale, unsupported fields and malformed confidence', () => {
  assert.throws(() => validateAgentOutput(output('seller'), { agent: 'buyer', locale: 'fa' }), /agent identity/)
  assert.throws(() => validateAgentOutput(output('buyer', { locale: 'en' })), /locale/)
  assert.throws(() => validateAgentOutput(output('buyer', { extra: true })), /unsupported/)
  assert.throws(() => validateAgentOutput(output('buyer', { confidence: 2 })), /confidence/)
  assert.throws(() => validateAgentOutput(output('buyer', { citations: [{ chunk_id: 'not-a-uuid' }] })), /UUID/)
})

test('actions are restricted to agent-approved human-approval tools', () => {
  const action = { tool: 'rfq.create', summary: 'ثبت استعلام پس از تأیید', payload: { vendor_id: 'bbbbbbbb-1111-4111-8111-111111111111', notes: 'درخواست معتبر برای خرید', lines: [] } }
  assert.equal(validateAgentOutput(output('buyer', { actions: [action] })).actions.length, 1)
  assert.throws(() => validateAgentOutput(output('finance', { actions: [action] })), /not allowed/)
  assert.throws(() => validateAgentOutput(output('buyer', { actions: [{ ...action, tool: 'payment.confirm' }] })), /not allowed/)
})

test('provider tool calls are read-only and bounded', () => {
  const calls = validateToolCalls([{ tool: 'catalog.search', payload: { query: 'میلگرد', limit: 5 } }], 'buyer')
  assert.equal(calls[0].id, 'tc-1')
  assert.throws(() => validateToolCalls([{ tool: 'rfq.create', payload: {} }], 'buyer'), /read tool/)
  assert.throws(() => validateToolCalls(Array.from({ length: 5 }, () => ({ tool: 'catalog.search', payload: { query: 'میلگرد' } })), 'buyer'), /bounded/)
})

test('grounding rejects invented citations and unsupported claims without evidence', () => {
  const retrieval = [{ chunk_id: chunkId, title: 'سند مجاز' }]
  assert.equal(validateProviderEnvelope({ type: 'final', output: output() }, { agent: 'buyer', locale: 'fa', retrieval }).type, 'final')
  assert.throws(() => validateProviderEnvelope({ type: 'final', output: output('buyer', { citations: [{ chunk_id: 'cccccccc-1111-4111-8111-111111111111' }] }) }, { agent: 'buyer', locale: 'fa', retrieval }), /not present/)
  assert.throws(() => validateProviderEnvelope({ type: 'final', output: output('buyer', { citations: [] }) }, { agent: 'buyer', locale: 'fa', retrieval }), /requires retrieved evidence/)
  assert.equal(validateProviderEnvelope({ type: 'final', output: output('buyer', { grounding: 'insufficient_context', citations: [] }) }, { agent: 'buyer', locale: 'fa', retrieval: [] }).output.grounding, 'insufficient_context')
  assert.throws(() => validateProviderEnvelope({ type: 'final', output: output('buyer', { citations: [] }) }, { agent: 'buyer', locale: 'fa', retrieval: [], toolResults: [] }), /requires retrieved evidence/)
  assert.equal(validateProviderEnvelope({ type: 'final', output: output('buyer', { citations: [] }) }, { agent: 'buyer', locale: 'fa', retrieval: [], toolResults: [{ id: 'tc-1', tool: 'catalog.search', ok: true, result: [{ price: 418000 }] }] }).output.grounding, 'supported')
  const productId = 'a9729932-a858-4710-96fc-6d27983cf9ec'
  const echoedId = { type: 'final', output: output('buyer', { citations: [{ chunk_id: productId }] }) }
  const toolBacked = { agent: 'buyer', locale: 'fa', retrieval: [], toolResults: [{ id: 'tc-1', tool: 'catalog.search', ok: true, result: [{ id: productId, price: 418000 }] }] }
  assert.deepEqual(validateProviderEnvelope(echoedId, toolBacked).output.citations, [])
  assert.equal(validateProviderEnvelope(echoedId, toolBacked).output.grounding, 'supported')
  assert.throws(() => validateProviderEnvelope(echoedId, { agent: 'buyer', locale: 'fa', retrieval, toolResults: [] }), /not present/)
  assert.throws(() => validateProviderEnvelope(echoedId, { ...toolBacked, toolResults: [{ id: 'tc-1', tool: 'catalog.search', ok: false, error_code: 'tool_unavailable' }] }), /not present/)
})

test('document chunking is deterministic, bounded and rejects oversized paragraphs', () => {
  const chunks = chunkDocument('بخش اول\n\nبخش دوم\n\nبخش سوم')
  assert.deepEqual(chunks, ['بخش اول\n\nبخش دوم\n\nبخش سوم'])
  assert.throws(() => chunkDocument('x'.repeat(4001)), /4000/)
  assert.throws(() => chunkDocument(Array.from({ length: 41 }, () => 'xx').join('\n\n'), 5), /40 chunks/)
})
