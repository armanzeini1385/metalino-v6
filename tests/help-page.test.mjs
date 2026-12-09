import test from 'node:test'
import assert from 'node:assert/strict'
import { HELP_CATEGORIES, HELP_QUESTIONS, filterHelpQuestions, helpPageHtml } from '../src/helpPage.js'

const categories = ['ثبت‌نام و حساب کاربری', 'قیمت‌گذاری آهن‌آلات', 'خرید مستقیم', 'درخواست قیمت', 'فروشندگان و تأیید اعتبار', 'سفارش‌ها', 'پرداخت و امور مالی', 'حمل‌ونقل', 'محاسبه هزینه حمل', 'پیگیری سفارش', 'ضمانت و اعتبار اطلاعات', 'مشکلات فنی و پشتیبانی']

test('public help covers all twelve required categories with at least thirty unique accurate entries', () => {
  assert.deepEqual(HELP_CATEGORIES.map(group => group.title), categories)
  assert.ok(HELP_QUESTIONS.length >= 30)
  assert.equal(new Set(HELP_QUESTIONS.map(item => item.id)).size, HELP_QUESTIONS.length)
  assert.equal(new Set(HELP_QUESTIONS.map(item => item.question)).size, HELP_QUESTIONS.length)
  for (const group of HELP_CATEGORIES) {
    const entries = HELP_QUESTIONS.filter(item => item.category === group.key)
    assert.ok(entries.length >= 2, group.title)
    assert.ok(entries.every(item => item.question && item.answer.length > 60))
  }
})

test('help search normalizes Arabic letters, diacritics, whitespace and Persian joining marks', () => {
  assert.deepEqual(filterHelpQuestions('تنظيمات'), filterHelpQuestions('تنظیمات'))
  assert.ok(filterHelpQuestions('تنظيمات').length > 0)
  assert.deepEqual(filterHelpQuestions('حَمْل و نقل'), filterHelpQuestions('حمل‌ونقل'))
  assert.deepEqual(filterHelpQuestions('  '), HELP_QUESTIONS)
  assert.equal(filterHelpQuestions('عبارت کاملاً ناموجود برای آزمون').length, 0)
  assert.equal(filterHelpQuestions('<img src=x onerror=alert(1)>').length, 0)
})

test('help search intersects the selected category rather than exposing unrelated answers', () => {
  for (const group of HELP_CATEGORIES) {
    assert.ok(filterHelpQuestions('', group.key).every(item => item.category === group.key))
  }
  const matches = filterHelpQuestions('تعرفه', 'freight')
  assert.ok(matches.length > 0)
  assert.ok(matches.every(item => item.category === 'freight'))
  assert.equal(filterHelpQuestions('', 'unknown').length, 0)
})

test('public help starts with accessible closed answers and preserves the public heading', () => {
  const html = helpPageHtml((eyebrow, title) => `<h1>${title}</h1>`)
  assert.match(html, /<h1>راهنمای متالینو<\/h1>/)
  assert.equal((html.match(/data-help-question=/g) || []).length, HELP_QUESTIONS.length)
  assert.equal((html.match(/aria-expanded="false"/g) || []).length, HELP_QUESTIONS.length)
  assert.equal((html.match(/aria-hidden="true"/g) || []).length, HELP_QUESTIONS.length * 2)
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 1)
  for (const item of HELP_QUESTIONS) {
    assert.ok(html.includes(`aria-controls="${item.id}-answer"`))
    assert.ok(html.includes(`aria-labelledby="${item.id}-toggle"`))
  }
  assert.match(html, /role="status" aria-live="polite"/)
  assert.match(html, /href="#\/contact"/)
  assert.doesNotMatch(html, /ls_content_studio|ls_workspace_content|supabase/)
})

test('help questions and answers are escaped rather than rendered as executable markup', () => {
  const item = HELP_QUESTIONS[0]
  const original = { question: item.question, answer: item.answer }
  try {
    item.question = '<img src=x onerror=alert(1)>'
    item.answer = '<script>alert(1)</script>'
    const html = helpPageHtml(() => '')
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'))
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
    assert.doesNotMatch(html, /<img|<script/)
  } finally {
    Object.assign(item, original)
  }
})
