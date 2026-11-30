import test from 'node:test'
import assert from 'node:assert/strict'
import { jalaliTextToIso, isoToJalaliText } from '../src/jalali.js'

test('jalali text converts to ISO date with Persian and Latin digits', () => {
  assert.equal(jalaliTextToIso('۱۴۰۵/۰۹/۰۹', 'date'), '2026-11-30')
  assert.equal(jalaliTextToIso('1405-09-09', 'date'), '2026-11-30')
  assert.equal(jalaliTextToIso('1403/12/30', 'date'), '2025-03-20')
})

test('jalali datetime keeps typed time and defaults to 09:00 when absent', () => {
  assert.equal(jalaliTextToIso('۱۴۰۵/۰۸/۲۹ ۱۳:۳۰', 'datetime'), '2026-11-20T13:30')
  assert.equal(jalaliTextToIso('1405/08/29', 'datetime'), '2026-11-20T09:00')
})

test('invalid jalali input is rejected instead of guessed', () => {
  assert.equal(jalaliTextToIso('1405/13/01', 'date'), '')
  assert.equal(jalaliTextToIso('۱۴۰۵/۰۹/۳۲', 'date'), '')
  assert.equal(jalaliTextToIso('1405/08/29 25:00', 'datetime'), '')
  assert.equal(jalaliTextToIso('not a date', 'date'), '')
})

test('ISO values render back as Persian jalali text', () => {
  assert.equal(isoToJalaliText('2026-11-30', 'date'), '۱۴۰۵/۰۹/۰۹')
  assert.equal(isoToJalaliText('2026-11-20T13:30', 'datetime'), '۱۴۰۵/۰۸/۲۹ ۱۳:۳۰')
  assert.equal(isoToJalaliText('', 'date'), '')
})
