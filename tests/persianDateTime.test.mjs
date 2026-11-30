import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePersianDateTime, persianDateTimeValue } from '../src/uiKit.js'

test('formats a local date as a Persian Jalali date-time', () => {
  assert.equal(persianDateTimeValue(new Date(2026, 10, 20, 13, 30)), '۱۴۰۵/۰۸/۲۹ ۱۳:۳۰')
})

test('parses Persian digits and Latin digits to the same local date-time', () => {
  const persian = parsePersianDateTime('۱۴۰۵/۰۸/۲۹ ۱۳:۳۰')
  const latin = parsePersianDateTime('1405-8-29 13:30')
  assert.equal(persian?.getTime(), latin?.getTime())
  assert.equal(persian?.getFullYear(), 2026)
  assert.equal(persian?.getMonth(), 10)
  assert.equal(persian?.getDate(), 20)
  assert.equal(persian?.getHours(), 13)
  assert.equal(persian?.getMinutes(), 30)
})

test('accepts a valid Persian leap day', () => {
  const date = parsePersianDateTime('۱۴۰۳/۱۲/۳۰ ۰۸:۰۰')
  assert.equal(date?.getFullYear(), 2025)
  assert.equal(date?.getMonth(), 2)
  assert.equal(date?.getDate(), 20)
})

test('rejects invalid calendar dates and malformed input', () => {
  assert.equal(parsePersianDateTime('۱۴۰۵/۰۸/۳۱ ۱۳:۳۰'), null)
  assert.equal(parsePersianDateTime('۱۴۰۵/۱۳/۰۱ ۱۳:۳۰'), null)
  assert.equal(parsePersianDateTime('۱۴۰۵/۰۸/۲۹ ۲۴:۰۰'), null)
  assert.equal(parsePersianDateTime('not-a-date'), null)
  assert.equal(parsePersianDateTime(''), null)
})
