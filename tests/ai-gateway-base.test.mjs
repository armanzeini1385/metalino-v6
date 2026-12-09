import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveGatewayBase } from '../src/aiGatewayBase.js'

const codeOf = (fn) => {
  try { fn() } catch (error) { return error.code }
  return 'no_error'
}

test('آدرس کامل تابع لبه با مسیر پذیرفته می‌شود و مسیر حفظ می‌ماند', () => {
  // ایراد واقعی: آدرس پروژهٔ زنده مسیر /functions/v1/ai-gateway دارد و پیش‌تر کل آدرس رد می‌شد.
  assert.equal(
    resolveGatewayBase('https://rdbutldpcxrdjhderowv.supabase.co/functions/v1/ai-gateway'),
    'https://rdbutldpcxrdjhderowv.supabase.co/functions/v1/ai-gateway'
  )
  assert.equal(
    resolveGatewayBase('https://example.supabase.co/functions/v1/ai-gateway/'),
    'https://example.supabase.co/functions/v1/ai-gateway'
  )
  assert.equal(resolveGatewayBase('https://gateway.example'), 'https://gateway.example')
})

test('مسیر هم‌مبدأ برای پروکسی توسعه پذیرفته می‌شود', () => {
  assert.equal(resolveGatewayBase('/functions/v1/ai-gateway'), '/functions/v1/ai-gateway')
  assert.equal(resolveGatewayBase('  /functions/v1/ai-gateway/  '), '/functions/v1/ai-gateway')
  assert.equal(resolveGatewayBase('http://localhost:5179/functions/v1/ai-gateway'), 'http://localhost:5179/functions/v1/ai-gateway')
  assert.equal(resolveGatewayBase('http://127.0.0.1:5180'), 'http://127.0.0.1:5180')
})

test('ورودی خالی، ناامن یا دارای query و hash رد می‌شود', () => {
  assert.equal(codeOf(() => resolveGatewayBase('')), 'gateway_not_configured')
  assert.equal(codeOf(() => resolveGatewayBase('   ')), 'gateway_not_configured')
  assert.equal(codeOf(() => resolveGatewayBase('//evil.example/ai')), 'invalid_gateway_url')
  assert.equal(codeOf(() => resolveGatewayBase('/functions/v1/ai-gateway?x=1')), 'invalid_gateway_url')
  assert.equal(codeOf(() => resolveGatewayBase('/functions/v1/ai-gateway#frag')), 'invalid_gateway_url')
  assert.equal(codeOf(() => resolveGatewayBase('http://gateway.example')), 'invalid_gateway_url')
  assert.equal(codeOf(() => resolveGatewayBase('ftp://gateway.example')), 'invalid_gateway_url')
  assert.equal(codeOf(() => resolveGatewayBase('https://gateway.example/ai?token=1')), 'invalid_gateway_url')
  assert.equal(codeOf(() => resolveGatewayBase('not a url')), 'invalid_gateway_url')
})
