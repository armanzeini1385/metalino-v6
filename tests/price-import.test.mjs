import test from 'node:test'
import assert from 'node:assert/strict'
import { toLatinDigits, normalizePrice, parsePriceRows, parseCatalogCsv } from '../src/priceImport.js'

test('price paste keeps only SKU, price and optional currency', () => {
  const rows = parsePriceRows('SKU, قیمت\nAH-0001, ۴۵۰٬۰۰۰\nDEMO-0001\t1,200,000\tUSD\n\nAH-0003')
  assert.equal(rows.length, 3)
  assert.deepEqual(rows[0], { line: 2, sku: 'AH-0001', price: '450000' })
  assert.deepEqual(rows[1], { line: 3, sku: 'DEMO-0001', price: '1200000', currency: 'USD' })
  assert.equal(rows[2].sku, 'AH-0003')
  assert.equal(rows[2].price, '')
})

test('digits normalize without touching sku letters', () => {
  assert.equal(toLatinDigits('۱۲۳۴۵۶۷۸۹۰'), '1234567890')
  assert.equal(normalizePrice(' ۱٬۲۵۰٬۰۰۰ ریال '), '1250000')
  assert.equal(normalizePrice('abc'), '')
})

test('catalog CSV honors quotes, commas and a header row', () => {
  const csv = '\uFEFFsku,main_cat,sub_cat,name,size,brand,specs,city\n'
    + 'AH-0001,ورق,ورق سیاه,"ورق سیاه ۲ میل, رول",ST37,مبارکه,"کارخانه: مبارکه؛ حالت: فولادی",تهران\n'
    + 'AH-0002,کابل,کابل مسی,"کابل ""مسی"" ۲×۱٫۵",۲×۱٫۵,چین,,'
  const rows = parseCatalogCsv(csv)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].name, 'ورق سیاه ۲ میل, رول')
  assert.equal(rows[0].city, 'تهران')
  assert.equal(rows[1].name, 'کابل "مسی" ۲×۱٫۵')
  assert.equal(rows[1].main_cat, 'کابل')
})

test('catalog CSV without header keeps every row', () => {
  const rows = parseCatalogCsv('AH-0009,ریل,ریل صنعتی,ریل فولادی,۱۰,ایران,,')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].sku, 'AH-0009')
  assert.equal(rows[0].sub_cat, 'ریل صنعتی')
})
