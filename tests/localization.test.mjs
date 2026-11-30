import test from 'node:test'
import assert from 'node:assert/strict'
import { LOCALES, canPublishLocale, formatNumber, localeDirection, normalizeLocale, translate } from '../src/locales/index.js'

test('locale foundation normalizes supported languages and text direction', () => {
  assert.deepEqual(Object.keys(LOCALES), ['fa', 'ar', 'tr'])
  assert.equal(normalizeLocale('FA_IR'), 'fa')
  assert.equal(normalizeLocale('ar-SA'), 'ar')
  assert.equal(normalizeLocale('tr-TR'), 'tr')
  assert.equal(normalizeLocale('unknown', 'tr'), 'tr')
  assert.equal(localeDirection('fa'), 'rtl')
  assert.equal(localeDirection('ar'), 'rtl')
  assert.equal(localeDirection('tr'), 'ltr')
})

test('locale messages interpolate safely and unknown keys remain explicit', () => {
  assert.equal(translate('fa', 'common.retry'), 'تلاش دوباره')
  assert.equal(translate('tr', 'common.retry'), 'Yeniden dene')
  assert.equal(translate('ar', 'missing.key'), 'missing.key')
  assert.equal(translate('fa', 'common.retry', { unused: '<script>' }), 'تلاش دوباره')
})

test('locale number formatting rejects invalid values and uses locale separators', () => {
  assert.equal(formatNumber('fa', 'not-a-number'), '—')
  assert.match(formatNumber('fa', 1234.5), /[۰-۹]/)
  assert.match(formatNumber('tr', 1234.5), /\./)
})

test('unreviewed Arabic and Turkish translations cannot be published automatically', () => {
  assert.equal(canPublishLocale('fa'), true)
  assert.equal(canPublishLocale('ar'), false)
  assert.equal(canPublishLocale('tr', true), false)
  assert.equal(LOCALES.ar.translationReviewed, false)
  assert.equal(LOCALES.tr.translationReviewed, false)
})
