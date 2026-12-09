import test from 'node:test'
import assert from 'node:assert/strict'
import { OpenAICompatibleProvider } from '../ai/providers.mjs'

const reply = {
  choices: [{ message: { content: JSON.stringify({ type: 'final', output: {} }) } }],
  usage: { prompt_tokens: 10, completion_tokens: 5 }
}

function captureFetch() {
  const calls = []
  const fetchImpl = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) })
    return new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return { calls, fetchImpl }
}

test('AI_MODEL overrides the stored agent model for openai-compatible providers', async () => {
  const { calls, fetchImpl } = captureFetch()
  const provider = new OpenAICompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234567890abcdef', modelOverride: 'gpt-4o-mini', fetchImpl })
  const result = await provider.generate({ agent: 'buyer', locale: 'fa', model: 'local-contract-v1', retrieval: [], toolResults: [], history: [] })
  assert.equal(calls[0].body.model, 'gpt-4o-mini')
  assert.equal(result.usage.model, 'gpt-4o-mini')
})

test('provider falls back to the run model when no override is configured', async () => {
  const { calls, fetchImpl } = captureFetch()
  const provider = new OpenAICompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234567890abcdef', fetchImpl })
  const result = await provider.generate({ agent: 'buyer', locale: 'fa', model: 'gpt-4.1-mini', retrieval: [], toolResults: [], history: [] })
  assert.equal(calls[0].body.model, 'gpt-4.1-mini')
  assert.equal(result.usage.model, 'gpt-4.1-mini')
})

test('system prompt answers greetings instead of reporting missing information', async () => {
  const { calls, fetchImpl } = captureFetch()
  const provider = new OpenAICompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234567890abcdef', fetchImpl })
  await provider.generate({ agent: 'buyer', locale: 'fa', model: 'gpt-4.1-mini', retrieval: [], toolResults: [], history: [] })
  const system = calls[0].body.messages[0].content
  assert.match(system, /Metalino steel marketplace/)
  assert.match(system, /Answer greetings, thanks, small talk/)
  assert.match(system, /Never answer a greeting with a statement that information is missing/)
  assert.match(system, /insufficient_context" only when the request needs the user/)
  assert.match(system, /realistic value between 0\.2 and 0\.9/)
})

test('system prompt requires a read tool call before reporting data as unavailable', async () => {
  const { calls, fetchImpl } = captureFetch()
  const provider = new OpenAICompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234567890abcdef', fetchImpl })
  await provider.generate({ agent: 'orchestrator', locale: 'fa', model: 'gpt-4.1-mini', retrieval: [], toolResults: [], history: [] })
  const system = calls[0].body.messages[0].content
  assert.match(system, /you MUST first return \{"type":"tool_calls"/)
  assert.match(system, /catalog\.search for products, prices and stock/)
  assert.match(system, /An empty retrieval set never justifies/)
  assert.match(system, /every payload must carry the fields/)
  assert.match(system, /never product, order or vendor ids/)
  assert.match(system, /an answer built from tool results is then grounding "supported" with empty citations/)
  assert.match(system, /citations from retrieved chunks or successful read-tool results/)
  assert.match(system, /a relevant read tool was already called and returned nothing usable/)
})

test('system prompt names the approval tools each agent may propose', async () => {
  const { calls, fetchImpl } = captureFetch()
  const provider = new OpenAICompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234567890abcdef', fetchImpl })
  await provider.generate({ agent: 'orchestrator', locale: 'fa', model: 'gpt-4.1-mini', retrieval: [], toolResults: [], history: [] })
  const orchestrator = calls[0].body.messages[0].content
  assert.match(orchestrator, /Approval tools this agent may propose: none/)
  assert.match(orchestrator, /your actions array must always be empty \[\]/)
  assert.match(orchestrator, /Write confidence as a JSON number such as 0\.7, never as a string/)
  await provider.generate({ agent: 'buyer', locale: 'fa', model: 'gpt-4.1-mini', retrieval: [], toolResults: [], history: [] })
  assert.match(calls[1].body.messages[0].content, /Approval tools this agent may propose: rfq\.create/)
})

test('repair message repeats the approval tools and field typing that were rejected', async () => {
  const { calls, fetchImpl } = captureFetch()
  const provider = new OpenAICompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234567890abcdef', fetchImpl })
  await provider.generate({
    agent: 'orchestrator', locale: 'fa', model: 'gpt-4.1-mini', retrieval: [], toolResults: [], history: [],
    repair: { error: 'action tool is not allowed for this agent', previous: { type: 'final', output: {} } }
  })
  const repair = calls[0].body.messages.at(-1).content
  assert.match(repair, /actions may only list the approval tools allowed for agent "orchestrator"/)
  assert.match(repair, /none, so actions must be \[\]/)
  assert.match(repair, /confidence must be a JSON number between 0 and 1, never a string/)
})

test('provider sends the previous envelope and the contract failure when repairing', async () => {
  const { calls, fetchImpl } = captureFetch()
  const provider = new OpenAICompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234567890abcdef', fetchImpl })
  assert.equal(provider.repairsContract, true)
  await provider.generate({
    agent: 'buyer', locale: 'fa', model: 'gpt-4.1-mini', retrieval: [], toolResults: [], history: [],
    repair: { error: 'handoff must be an object', previous: { type: 'final', output: { answer: 'x' } } }
  })
  const messages = calls[0].body.messages
  assert.equal(messages.at(-2).role, 'assistant')
  assert.match(messages.at(-2).content, /"type":"final"/)
  assert.equal(messages.at(-1).role, 'user')
  assert.match(messages.at(-1).content, /handoff must be an object/)
  assert.match(messages.at(-1).content, /handoff to null/)
  assert.match(messages.at(-1).content, /"type":"final"/)
})

test('system prompt states that a refusal raised before any read tool is rejected', async () => {
  const { calls, fetchImpl } = captureFetch()
  const provider = new OpenAICompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234567890abcdef', fetchImpl })
  await provider.generate({ agent: 'buyer', locale: 'fa', model: 'gpt-4.1-mini', retrieval: [], toolResults: [], history: [] })
  assert.match(calls[0].body.messages[0].content, /Grounding "insufficient_context" is rejected by the gateway unless a read tool already ran/)
})

test('a rejected refusal is sent back carrying the read-tool shapes of this agent only', async () => {
  const { calls, fetchImpl } = captureFetch()
  const provider = new OpenAICompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234567890abcdef', fetchImpl })
  await provider.generate({
    agent: 'buyer', locale: 'fa', model: 'gpt-4.1-mini', retrieval: [], toolResults: [], history: [],
    toolPrompt: { answer: 'اطلاعات ثبت‌شده‌ای پیدا نشد.' }
  })
  const messages = calls[0].body.messages
  assert.equal(messages.at(-2).role, 'assistant')
  assert.match(messages.at(-2).content, /اطلاعات ثبت‌شده‌ای پیدا نشد/)
  assert.equal(messages.at(-1).role, 'user')
  assert.match(messages.at(-1).content, /without calling a single read tool/)
  assert.match(messages.at(-1).content, /"tool":"catalog\.search","payload":\{"query":"<one or two product words>","limit":5\}/)
  assert.match(messages.at(-1).content, /"tool":"price\.history","payload":/)
  assert.match(messages.at(-1).content, /"type":"tool_calls"/)
  assert.match(messages.at(-1).content, /grounding is "general" rather than "insufficient_context"/)
  assert.doesNotMatch(messages.at(-1).content, /vendor\.summary/)
  assert.doesNotMatch(messages.at(-1).content, /workspace\.dashboard/)
})

test('the forced tool round lists every read tool an agent with more access may call', async () => {
  const { calls, fetchImpl } = captureFetch()
  const provider = new OpenAICompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234567890abcdef', fetchImpl })
  await provider.generate({
    agent: 'orchestrator', locale: 'fa', model: 'gpt-4.1-mini', retrieval: [], toolResults: [], history: [],
    toolPrompt: { answer: '' }
  })
  const prompt = calls[0].body.messages.at(-1).content
  for (const tool of ['catalog.search', 'price.history', 'workspace.dashboard', 'order.summary', 'vendor.summary']) assert.ok(prompt.includes(`"tool":"${tool}"`), tool)
  assert.match(prompt, /"workspace":"business \| accounting \| credit \| procurement \| catalog \| logistics \| support \| content_seo"/)
})
