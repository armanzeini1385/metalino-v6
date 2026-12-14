import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  QUOTE_FILTER_COLUMNS, activeQuoteFilterChips, applyQuoteFilters, emptyQuoteFilters,
  parseQuoteFilters, quoteFilterColumn, quoteFilterOptions, removeQuoteFilter,
  serializeQuoteFilters, setQuoteRange, toggleQuoteFilterValue
} from '../src/quoteFilters.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(ROOT, path), 'utf8')
const mainJs = read('src/main.js')
const css = read('src/phase4.css')

function slice (code, start, end) {
  const i = code.indexOf(start)
  const j = code.indexOf(end, i + start.length)
  assert.ok(i >= 0 && j > i, `slice markers not found: ${start}`)
  return code.slice(i, j)
}

const sample = [
  { id: 'p1', name: 'میلگرد آجدار A3', spec: 'قطر ۱۴', brand: 'ذوب‌آهن', cat: 'میلگرد', city: 'تهران', sizeText: '14', price: 100 },
  { id: 'p2', name: 'تیرآهن IPE', spec: 'سایز ۱۸', brand: 'فولاد اصفهان', cat: 'تیرآهن', city: 'اصفهان', sizeText: '18', price: 0 },
  { id: 'p3', name: 'ورق گرم', spec: 'ضخامت ۸', brand: 'بندر', cat: 'ورق', city: 'تهران', sizeText: '۸', price: 50 }
]

test('phase 4: Excel column mapping layer stays declarative', () => {
  assert.deepEqual(QUOTE_FILTER_COLUMNS.map(column => column.column), ['نام و مشخصات', 'دسته', 'برند', 'شهر', 'سایز'])
  assert.deepEqual(QUOTE_FILTER_COLUMNS.map(column => column.type), ['text', 'multi', 'multi', 'multi', 'range'])
  assert.equal(quoteFilterColumn('category'), 'دسته')
  assert.equal(quoteFilterColumn('size'), 'سایز')
  assert.equal(quoteFilterColumn('unknown'), '')
})

test('phase 4: filter state round-trips through the address with Persian values', () => {
  const filters = { query: 'میلگرد', category: ['میلگرد', 'ورق'], brand: [], city: ['تهران'], sizeMin: '۱۲', sizeMax: '۲۰' }
  const url = serializeQuoteFilters(filters)
  const parsed = parseQuoteFilters(`?t=123&qf=${encodeURIComponent(url)}`)
  assert.equal(parsed.query, 'میلگرد')
  assert.deepEqual(parsed.category, ['میلگرد', 'ورق'])
  assert.deepEqual(parsed.city, ['تهران'])
  assert.equal(parsed.sizeMin, '12')
  assert.equal(parsed.sizeMax, '20')
  assert.equal(serializeQuoteFilters(emptyQuoteFilters()), '')
  assert.deepEqual(parseQuoteFilters('?qf=%7Bbroken'), emptyQuoteFilters())
  const unknown = parseQuoteFilters(`?qf=${encodeURIComponent(JSON.stringify({ category: ['ورق'], hacked: 'x' }))}`)
  assert.deepEqual(Object.keys(unknown).sort(), ['brand', 'category', 'city', 'query', 'sizeMax', 'sizeMin'])
})

test('phase 4: multi-select toggles, chips and removal stay consistent', () => {
  let filters = emptyQuoteFilters()
  filters = toggleQuoteFilterValue(filters, 'category', 'میلگرد')
  filters = toggleQuoteFilterValue(filters, 'category', 'ورق')
  assert.deepEqual(filters.category, ['میلگرد', 'ورق'])
  filters = toggleQuoteFilterValue(filters, 'category', 'میلگرد')
  assert.deepEqual(filters.category, ['ورق'])
  filters = setQuoteRange(filters, 'sizeMin', ' ۱۲٫۵ ')
  assert.equal(filters.sizeMin, '12.5')
  assert.equal(setQuoteRange(filters, 'sizeMin', '-۴').sizeMin, '12.5')
  const chips = activeQuoteFilterChips(filters)
  assert.deepEqual(chips.map(chip => chip.label), ['دسته: ورق', 'سایز از 12.5 تا …'])
  filters = removeQuoteFilter(filters, 'category', 'ورق')
  filters = removeQuoteFilter(filters, 'size', 'range')
  assert.deepEqual(filters.category, [])
  assert.equal(filters.sizeMin, '')
  assert.equal(filters.sizeMax, '')
})

test('phase 4: filters apply multi-select, numeric range and text search honestly', () => {
  let filters = { ...emptyQuoteFilters(), category: ['میلگرد', 'ورق'], city: ['تهران'] }
  assert.deepEqual(applyQuoteFilters(sample, filters).map(p => p.id), ['p1', 'p3'])
  filters = { ...emptyQuoteFilters(), sizeMin: '10', sizeMax: '۱۵' }
  assert.deepEqual(applyQuoteFilters(sample, filters).map(p => p.id), ['p1'])
  filters = { ...emptyQuoteFilters(), query: 'تیرآهن' }
  assert.deepEqual(applyQuoteFilters(sample, filters).map(p => p.id), ['p2'])
  filters = { ...emptyQuoteFilters(), brand: ['بندر'] }
  assert.deepEqual(applyQuoteFilters(sample, filters).map(p => p.id), ['p3'])
  assert.equal(applyQuoteFilters(sample, { ...emptyQuoteFilters(), sizeMin: '100' }).length, 0)
})

test('phase 4: filter options are distinct and ordered by frequency', () => {
  const options = quoteFilterOptions(sample)
  assert.deepEqual(options.category, ['تیرآهن', 'میلگرد', 'ورق'])
  assert.deepEqual(options.city, ['تهران', 'اصفهان'])
  assert.deepEqual(options.brand, ['بندر', 'ذوب‌آهن', 'فولاد اصفهان'])
})

test('phase 4: only the METALINO recipient is selectable in both RFQ modes', () => {
  const vendorPicker = slice(mainJs, 'function rfqVendorPicker(structured){', 'function quoteCatalogProducts()')
  assert.match(mainJs, /const isMetalinoVendor=v=>Boolean\(v\?\.id\)&&\/متالینو\/\.test/)
  assert.match(mainJs, /const metalinoVendor=\(\)=>vendors\.find/)
  assert.match(vendorPicker, /name="rfqVendor" value="\$\{jsValue\(metalino\.id\)\}"/)
  assert.match(vendorPicker, /locked\?'checked disabled':''\}/)
  assert.match(vendorPicker, /فروشندهٔ همکار ••••/)
  assert.match(vendorPicker, /کدر؛ قابل انتخاب نیست/)
  assert.doesNotMatch(vendorPicker, /\$\{esc\(v\.name\)\}/)
  assert.match(vendorPicker, /سایر فروشندگان کدر و غیرقابل انتخاب‌اند/)
})

test('phase 4: text RFQ rejects any recipient other than METALINO', () => {
  const submit = slice(mainJs, 'async function submitRfq(){', 'function submitQuote(){')
  assert.match(submit, /draft\.vendorIds\[0\]!==metalino\.id/)
  assert.match(submit, /دریافت‌کنندهٔ درخواست فقط متالینو است/)
  assert.match(submit, /from\('ls_submit_quote'\)|rpc\('ls_submit_quote'/)
  assert.match(submit, /p_vendor_ids:\[metalino\.id\]/)
})

test('phase 4: precise RFQ is a two-column drag-and-drop panel with quantities', () => {
  const panel = slice(mainJs, 'function structuredQuotePanel(){', 'function rfqAssistModal()')
  const catalog = slice(mainJs, 'function quoteCatalogListHtml(){', 'function quoteCatalogFiltersHtml(){')
  const cartRows = slice(mainJs, 'function quoteCartRowsHtml(){', 'function quoteSummaryHtml(){')
  assert.match(panel, /class="rfq2"/)
  assert.match(panel, /rfq2-catalog/)
  assert.match(panel, /rfq2-cart/)
  assert.match(catalog, /draggable="true"/)
  assert.match(catalog, /ondragstart="app\.dragQuoteProduct\(event\)"/)
  assert.match(panel, /ondrop="app\.dropQuoteProduct\(event\)"/)
  assert.match(catalog, /app\.addToQuoteCart/)
  assert.match(cartRows, /app\.updateCartQuantity/)
  assert.match(css, /\.rfq2\{display:grid;grid-template-columns:minmax\(0,1\.12fr\) minmax\(0,\.88fr\)/)
  assert.match(css, /max-width:959\.98px\)\{\s*\.rfq2\{grid-template-columns:minmax\(0,1fr\)\}/)
})

test('phase 4: filters are wired to the address and expose active chips', () => {
  const helpers = slice(mainJs, 'function quoteCatalogFiltersHtml(){', 'function quoteCartRowsHtml()')
  assert.match(helpers, /app\.setQuoteQuery\(this\.value\)/)
  assert.match(helpers, /app\.setQuoteSizeRange\('sizeMin',this\.value\)/)
  assert.match(mainJs, /history\.replaceState\(history\.state\|\|\{\},'',url\.pathname\+url\.search\+url\.hash\)/)
  assert.match(mainJs, /url\.searchParams\.set\('qf',raw\)/)
  assert.match(mainJs, /app\.removeQuoteFilter/)
  assert.match(mainJs, /app\.clearQuoteFilters/)
  assert.match(mainJs, /qf-active-chip/)
})

test('phase 4: the buyer must choose AI quick price or a human expert explicitly', () => {
  const panel = slice(mainJs, 'function structuredQuotePanel(){', 'function rfqAssistModal()')
  assert.match(panel, /قیمت سریع با هوش مصنوعی/)
  assert.match(panel, /اتصال به کارشناس انسانی/)
  assert.match(panel, /name="rfqContact" value="ai"/)
  assert.match(panel, /name="rfqContact" value="expert"/)
  const submit = slice(mainJs, 'async function submitQuoteCart(){', 'function rfqPage(){')
  assert.match(submit, /if\(!state\.rfqContactMode\)return toast\('روش دریافت قیمت را انتخاب کنید/)
  assert.match(submit, /روش دریافت قیمت: \$\{method\}/)
  assert.match(submit, /rpc\('ls_submit_structured_quote'/)
  assert.match(submit, /p_vendor_ids:\[metalino\.id\]/)
})

test('phase 4: after submission the assistant popup uses the approved sentence', () => {
  assert.match(mainJs.replace(/\u200c/g, ''), /تا چند دقیقهٔ دیگر دستیار هوشمند مجموعه با شما تماس میگیرد/)
  assert.match(mainJs, /function rfqAssistModal\(\)/)
  assert.match(mainJs, /state\.rfqAssist=true/)
  assert.match(mainJs, /\$\{state\.rfqAssist\?rfqAssistModal\(\):''\}/)
  assert.match(css, /\.rfq-assist-modal\{/)
})

test('phase 4: precise reorder fills the quote cart for METALINO only', () => {
  const reorder = slice(mainJs, 'function reorderStructured(id){', 'async function toggleFavorite')
  assert.match(reorder, /addCartItem\(cart,line\.product_id,line\.quantity\)/)
  assert.match(reorder, /order\.vendor_id!==metalino\.id/)
  assert.match(reorder, /state\.rfqMode='structured'/)
})

test('phase 4: app exposes the new quote cart actions', () => {
  const exports = slice(mainJs, 'window.app={', '\n')
  for (const action of ['toggleQuoteFilter', 'clearQuoteFilters', 'setQuoteQuery', 'setQuoteSizeRange', 'dragQuoteProduct', 'dropQuoteProduct', 'addToQuoteCart', 'setQuoteContact', 'submitQuoteCart', 'closeRfqAssist']) {
    assert.ok(exports.includes(action), `missing app action: ${action}`)
  }
  assert.doesNotMatch(exports, /updateRfqLine|addRfqLine|removeRfqLine/)
})
