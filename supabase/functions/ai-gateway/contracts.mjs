export const AGENT_CODES = Object.freeze([
  'orchestrator', 'buyer', 'procurement', 'market_intelligence', 'seller',
  'finance', 'logistics', 'support', 'seo_content', 'business_intelligence', 'quality_compliance'
])

export const READ_TOOLS = Object.freeze(['catalog.search', 'price.history', 'workspace.dashboard', 'order.summary', 'vendor.summary'])
export const APPROVAL_TOOLS = Object.freeze(['rfq.create', 'task.create', 'content.publish'])

export const AGENTS = Object.freeze({
  orchestrator: {
    code: 'orchestrator', title: 'هماهنگ\u200cکننده', access: 'authenticated', workspace: null,
    tools: ['catalog.search', 'price.history', 'workspace.dashboard', 'order.summary', 'vendor.summary'],
    purpose: 'مسیر درخواست را تشخیص می\u200cدهد و در صورت نیاز به کارشناس مناسب ارجاع می\u200cدهد.'
  },
  buyer: {
    code: 'buyer', title: 'مشاور خرید', access: 'authenticated', workspace: null,
    tools: ['catalog.search', 'price.history', 'rfq.create'],
    purpose: 'کاتالوگ و قیمت واقعی را برای تصمیم خرید بررسی و پیش\u200cنویس استعلام را پیشنهاد می\u200cکند.'
  },
  procurement: {
    code: 'procurement', title: 'تدارکات', access: 'authenticated', workspace: 'procurement',
    tools: ['catalog.search', 'workspace.dashboard', 'task.create'],
    purpose: 'استعلام\u200cها و صف تدارکات را تحلیل و کار پیگیری را با تأیید انسانی ثبت می\u200cکند.'
  },
  market_intelligence: {
    code: 'market_intelligence', title: 'هوش بازار', access: 'authenticated', workspace: null,
    tools: ['catalog.search', 'price.history'],
    purpose: 'تنها بر پایهٔ محصول، فروشنده و تاریخچهٔ قیمت ثبت\u200cشده تحلیل بازار ارائه می\u200cکند.'
  },
  seller: {
    code: 'seller', title: 'مشاور فروشنده', access: 'vendor', workspace: null,
    tools: ['catalog.search', 'price.history', 'vendor.summary'],
    purpose: 'نمای فروشندهٔ مجاز و کاتالوگ واقعی را برای تصمیم\u200cهای فروش خلاصه می\u200cکند.'
  },
  finance: {
    code: 'finance', title: 'تحلیل مالی', access: 'workspace', workspace: 'accounting',
    tools: ['workspace.dashboard'],
    purpose: 'رکوردهای محدود حسابداری را تحلیل می\u200cکند و هیچ پرداخت، بازگشت وجه یا تسویه\u200cای را تأیید نمی\u200cکند.'
  },
  logistics: {
    code: 'logistics', title: 'لجستیک', access: 'workspace', workspace: 'logistics',
    tools: ['workspace.dashboard', 'order.summary'],
    purpose: 'محموله\u200cهای مجاز را بررسی می\u200cکند و وضعیت سفارش یا ارسال را تغییر نمی\u200cدهد.'
  },
  support: {
    code: 'support', title: 'پشتیبانی', access: 'workspace', workspace: 'support',
    tools: ['workspace.dashboard', 'order.summary'],
    purpose: 'یادداشت\u200cهای داخلی مجاز را خلاصه و مسیر پیگیری را پیشنهاد می\u200cکند.'
  },
  seo_content: {
    code: 'seo_content', title: 'محتوا و سئو', access: 'workspace', workspace: 'content_seo',
    tools: ['workspace.dashboard', 'content.publish'],
    purpose: 'محتوا و سئو را با منابع مجاز پیش\u200cنویس می\u200cکند؛ انتشار نیازمند تأیید انسانی و بازبینی ترجمه است.'
  },
  business_intelligence: {
    code: 'business_intelligence', title: 'هوش کسب\u200cوکار', access: 'workspace', workspace: 'business',
    tools: ['workspace.dashboard'],
    purpose: 'شاخص\u200cهای محدود کسب\u200cوکار را گزارش می\u200cکند و داده\u200cای خارج از دسترسی کاربر نمی\u200cخواند.'
  },
  quality_compliance: {
    code: 'quality_compliance', title: 'کیفیت و انطباق', access: 'qc', workspace: null,
    tools: ['catalog.search', 'order.summary'],
    purpose: 'نقاط بررسی کیفیت و انطباق را از سفارش و کاتالوگ مجاز استخراج می\u200cکند.'
  }
})

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const LOCALES = new Set(['fa', 'ar', 'tr'])
const OUTPUT_KEYS = new Set(['schema_version', 'agent', 'locale', 'grounding', 'summary', 'answer', 'confidence', 'citations', 'actions', 'handoff'])

function fail(message) {
  const error = new Error(message)
  error.code = 'invalid_contract'
  throw error
}

function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} must be an object`)
  return value
}

function boundedText(value, label, min, max) {
  if (typeof value !== 'string') fail(`${label} must be a string`)
  const text = value.trim()
  if (text.length < min || text.length > max) fail(`${label} length is outside the contract`)
  return text
}

function exactKeys(value, allowed, label) {
  for (const key of Object.keys(value)) if (!allowed.has(key)) fail(`${label} contains an unsupported field`)
}

function validateCitations(value) {
  if (!Array.isArray(value) || value.length > 20) fail('citations must be a bounded array')
  const ids = new Set()
  return value.map(item => {
    object(item, 'citation')
    exactKeys(item, new Set(['chunk_id']), 'citation')
    if (!UUID.test(item.chunk_id)) fail('citation chunk_id must be a UUID')
    if (ids.has(item.chunk_id)) fail('citations must be unique')
    ids.add(item.chunk_id)
    return { chunk_id: item.chunk_id }
  })
}

export function validateAction(action, agentCode) {
  object(action, 'action')
  exactKeys(action, new Set(['tool', 'summary', 'payload']), 'action')
  const tool = boundedText(action.tool, 'action.tool', 3, 80)
  if (!AGENTS[agentCode]?.tools.includes(tool) || !APPROVAL_TOOLS.includes(tool)) fail('action tool is not allowed for this agent')
  const summary = boundedText(action.summary, 'action.summary', 3, 500)
  const payload = object(action.payload, 'action.payload')
  if (JSON.stringify(payload).length > 16384) fail('action payload is too large')
  return { tool, summary, payload }
}

export function validateAgentOutput(value, options = {}) {
  const output = object(value, 'agent output')
  const agent = options.agent || output.agent
  const locale = options.locale || output.locale
  exactKeys(output, OUTPUT_KEYS, 'agent output')
  if (output.schema_version !== '1.0') fail('unsupported schema_version')
  if (!AGENT_CODES.includes(output.agent) || output.agent !== agent) fail('agent identity mismatch')
  if (!LOCALES.has(output.locale) || output.locale !== locale) fail('locale mismatch')
  if (!['supported', 'insufficient_context', 'general'].includes(output.grounding)) fail('invalid grounding state')
  const summary = boundedText(output.summary, 'summary', 3, 500)
  const answer = boundedText(output.answer, 'answer', 1, 12000)
  if (typeof output.confidence !== 'number' || !Number.isFinite(output.confidence) || output.confidence < 0 || output.confidence > 1) fail('confidence must be between zero and one')
  if (!Array.isArray(output.actions) || output.actions.length > 5) fail('actions must be a bounded array')
  let handoff = null
  if (output.handoff !== null) {
    object(output.handoff, 'handoff')
    exactKeys(output.handoff, new Set(['agent', 'reason']), 'handoff')
    if (!AGENT_CODES.includes(output.handoff.agent) || output.handoff.agent === agent) fail('invalid handoff agent')
    handoff = { agent: output.handoff.agent, reason: boundedText(output.handoff.reason, 'handoff.reason', 3, 500) }
  }
  return {
    schema_version: '1.0', agent, locale, grounding: output.grounding, summary, answer,
    confidence: output.confidence, citations: validateCitations(output.citations),
    actions: output.actions.map(action => validateAction(action, agent)), handoff
  }
}

export function validateToolCalls(value, agentCode) {
  if (!Array.isArray(value) || value.length > 4) fail('tool_calls must be a bounded array')
  return value.map((call, index) => {
    object(call, 'tool call')
    exactKeys(call, new Set(['tool', 'payload']), 'tool call')
    if (!AGENTS[agentCode]?.tools.includes(call.tool) || !READ_TOOLS.includes(call.tool)) fail('read tool is not allowed for this agent')
    const payload = object(call.payload, 'tool payload')
    if (JSON.stringify(payload).length > 4096) fail('tool payload is too large')
    return { id: `tc-${index + 1}`, tool: call.tool, payload }
  })
}

export function validateProviderEnvelope(value, { agent, locale, retrieval, toolResults = [] } = {}) {
  const envelope = object(value, 'provider envelope')
  if (envelope.type === 'tool_calls') {
    exactKeys(envelope, new Set(['type', 'tool_calls']), 'provider envelope')
    return { type: 'tool_calls', toolCalls: validateToolCalls(envelope.tool_calls, agent) }
  }
  if (envelope.type !== 'final') fail('provider envelope type is invalid')
  let output = validateAgentOutput(envelope.output, { agent, locale })
  const retrieved = new Set(retrieval.map(item => item.chunk_id))
  if (output.citations.some(citation => !retrieved.has(citation.chunk_id))) {
    // With nothing retrieved there is no document to cite, so a cited id is the model echoing an
    // identifier out of a successful read-tool payload. Keep the tool-backed answer and drop the citation.
    const payloadNoise = !retrieval.length && toolResults.some(item => item.ok)
    if (!payloadNoise) fail('citation is not present in retrieved context')
    output = { ...output, citations: [] }
  }
  if (output.grounding === 'supported' && !output.citations.length && !toolResults.length) fail('supported output requires retrieved evidence')
  return { type: 'final', output }
}

export function validateMessage(value) {
  return boundedText(value, 'message', 2, 12000)
}

export function validateLocale(value = 'fa') {
  if (!LOCALES.has(value)) fail('locale must be fa, ar or tr')
  return value
}

export function chunkDocument(content, maxChunkLength = 1800) {
  if (typeof content !== 'string') fail('document content must be text')
  const paragraphs = content.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(item => item.trim()).filter(Boolean)
  const chunks = []
  let current = ''
  for (const paragraph of paragraphs) {
    if (paragraph.length > 4000) fail('document paragraph exceeds 4000 characters')
    if (current && current.length + paragraph.length + 2 > maxChunkLength) {
      chunks.push(current)
      current = ''
    }
    current = current ? `${current}\n\n${paragraph}` : paragraph
  }
  if (current) chunks.push(current)
  if (!chunks.length || chunks.length > 40) fail('document must contain between 1 and 40 chunks')
  return chunks
}
