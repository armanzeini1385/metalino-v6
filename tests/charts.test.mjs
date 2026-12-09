import test from 'node:test'
import assert from 'node:assert/strict'
import { areaChart, barChart, donutChart, compareBars, progressRing, sparkline, numberTable, chartCard } from '../src/charts.js'

const svgBox = html => {
  const viewBox = html.match(/viewBox="0 0 (\d+) (\d+)"/)
  const width = html.match(/<svg[^>]*\swidth="(\d+)"/)
  const height = html.match(/<svg[^>]*\sheight="(\d+)"/)
  return { w: Number(viewBox[1]), h: Number(viewBox[2]), attrW: Number(width[1]), attrH: Number(height[1]) }
}

test('سطحی و میله‌ای بومی، بوم را به پهنای ظرف نمی‌کشند؛ بوم از داده اندازه می‌گیرد', () => {
  const points = Array.from({ length: 12 }, (_, i) => ({ x: `ماه ${i + 1}`, y: 100 + i * 7 }))
  const wide = areaChart({ series: [{ label: 'قیمت', points }] })
  const box = svgBox(wide)
  assert.equal(box.attrW, box.w, 'پهنای داخلی SVG باید با viewBox یکی باشد تا کشیده نشود')
  assert.equal(box.attrH, box.h)
  assert(box.w <= 900, 'بوم نباید از سقف طراحی عریض‌تر شود')
  assert(box.h <= 220, 'بلندی نمودار باید ثابت و محدود بماند')

  const single = areaChart({ series: [{ label: 'قیمت', points: points.slice(0, 2) }] })
  assert(svgBox(single).w < box.w, 'دادهٔ کمتر باید بوم کوتاه‌تری بسازد، نه همان بومِ عریض با جای خالی')
  assert(svgBox(single).w >= 460, 'بوم نباید آن‌قدر باریک شود که خوانا نماند')

  const bars = barChart({ groups: Array.from({ length: 7 }, (_, i) => ({ label: `کالا ${i}`, values: [{ key: 'p', y: 10 + i }] })), series: [{ key: 'p', label: 'قیمت', color: '#1f8a70' }] })
  assert(svgBox(bars).w <= 760)
  assert(svgBox(bars).h === 220)
  const lone = barChart({ groups: [{ label: 'میلگرد', values: [{ key: 'p', y: 25 }] }], series: [{ key: 'p', label: 'قیمت', color: '#1f8a70' }] })
  assert(svgBox(lone).w < svgBox(bars).w, 'یک میله نباید روی بومِ عریض شناور بماند')
  assert.equal((lone.match(/class="ch-bar"/g) || []).length, 1)
})

test('نمودارها بدون دادهٔ واقعی، جای خالی می‌سازند نه صفرهای ساختگی', () => {
  assert.match(areaChart({ series: [] }), /ch-empty/)
  assert.match(areaChart({ series: [{ label: 'x', points: [] }] }), /ch-empty/)
  assert.match(barChart({ groups: [], series: [{ key: 'p' }] }), /ch-empty/)
  assert.match(barChart({ groups: [{ label: 'x', values: [] }], series: [{ key: 'p' }] }), /ch-empty/)
  assert.match(donutChart({ slices: [{ label: 'a', value: 0, color: '#000' }] }), /موردی برای نمایش توزیع وجود ندارد/)
  assert.match(compareBars({ rows: [{ label: 'a', value: 0 }] }), /موردی برای مقایسه وجود ندارد/)
  assert.equal(sparkline({ values: [5] }), '')
})

test('برچسب‌ها پیش از رسم escape می‌شوند و قاب مشترک عنوان و راهنما را می‌سازد', () => {
  const hostile = '<img src=x onerror=alert(1)>'
  const html = barChart({ groups: [{ label: hostile, values: [{ key: 'p', y: 5 }] }], series: [{ key: 'p', label: hostile, color: '#000' }] })
  assert(!html.includes('<img'), 'برچسب محور نباید به‌صورت تگ خام دربیاید')
  assert(html.includes('&lt;img'), 'برچسب باید کدگذاری شود')
  const card = chartCard({ title: 'روند', hint: 'توضیح', badge: '۳٪', legend: [{ label: 'قیمت', color: '#1f8a70', value: '۱۰' }], body: '<p>x</p>' })
  assert.match(card, /<figure class="ch-card">/)
  assert.match(card, /ch-legend-item/)
  assert.match(card, /توضیح/)
  assert.match(progressRing({ pct: 42, label: 'پوشش' }), /42٪|۴۲٪/)
  const table = numberTable({ columns: [{ key: 'a', label: 'ستون' }], rows: [{ a: '<b>' }], totals: { label: 'جمع', a: '۵' } })
  assert.match(table, /<tfoot>/)
  assert(!table.includes('<b><'), 'مقدار جدول هم باید escape شود')
})
