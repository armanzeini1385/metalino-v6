import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  VAT_RATE, vatPrice, dailyChangePct, rangeCutoff, nextCtaIndex,
  CTA_MESSAGES, MINI_QUESTIONS, MINI_ANSWERS,
  PRICE_RANGES, NEWS_FREQUENCIES,
  addPriceReminder, removePriceReminder, loadList, saveNewsSubscription
} from '../src/homePhase2.js'
import { STEPS } from '../src/homeJourney.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(ROOT, path), 'utf8')

const mainJs = read('src/main.js')
const homeCss = read('src/homePhase2.css')
const chartsJs = read('src/charts.js')
const journeyJs = read('src/homeJourney.js')
const journeyCss = read('src/homeJourney.css')

function memoryStorage () {
  const map = new Map()
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)) },
    removeItem: key => { map.delete(key) }
  }
}

test('phase 2: VAT defaults to a configurable 10 percent and rounds display prices', () => {
  assert.equal(VAT_RATE, 0.10)
  assert.equal(vatPrice(1000, true), 1100)
  assert.equal(vatPrice(1000, false), 1000)
  assert.equal(vatPrice(99.4, true), 109)
  assert.equal(vatPrice(0, true), 0)
  assert.match(mainJs, /localStorage\.getItem\('ml:vat-rate'\)/)
  assert.match(mainJs, /ml:vat-on/)
})

test('phase 2: daily change compares the two latest recorded prices and yields null without a baseline', () => {
  assert.equal(dailyChangePct([{ price: 100, from: '2026-12-11' }, { price: 110, from: '2026-12-12' }]), 10)
  assert.equal(dailyChangePct([{ price: 180, from: '2026-12-12' }, { price: 200, from: '2026-12-11' }]), -10)
  assert.equal(dailyChangePct([{ price: 100, from: '2026-12-12' }]), null)
  assert.equal(dailyChangePct([]), null)
  assert.equal(dailyChangePct(null), null)
})

test('phase 2: chart range cutoffs cover one month to one year and "all" has no cutoff', () => {
  const now = Date.UTC(2026, 11, 13)
  assert.equal(rangeCutoff('all', now), null)
  assert.equal(rangeCutoff('1m', now), now - 31 * 86400000)
  assert.equal(rangeCutoff('3m', now), now - 92 * 86400000)
  assert.equal(rangeCutoff('6m', now), now - 183 * 86400000)
  assert.equal(rangeCutoff('12m', now), now - 366 * 86400000)
  assert.deepEqual(PRICE_RANGES.map(([key]) => key), ['1m', '3m', '6m', '12m', 'all'])
})

test('phase 2: CTA rotation never repeats the previous message back to back', () => {
  const count = CTA_MESSAGES.length
  assert.equal(count, 10)
  assert.equal(new Set(CTA_MESSAGES).size, count)
  for (let prev = 0; prev < count; prev++) {
    for (const r of [0, 0.33, 0.5, 0.74, 0.999]) {
      const next = nextCtaIndex(count, prev, () => r)
      assert.notEqual(next, prev)
      assert.ok(next >= 0 && next < count)
    }
  }
  assert.equal(nextCtaIndex(1, 0, () => 0.9), 0)
  assert.equal(nextCtaIndex(0, 3), 0)
})

test('phase 2: journey descriptions match the nine order steps', () => {
  assert.equal(STEPS.length, 9)
  assert.deepEqual(STEPS.map(step => step.title), ['جستجوی نیاز', 'مشاهدهٔ کالاها', 'بررسی فروشندگان', 'مقایسهٔ قیمت', 'انتخاب', 'ثبت سفارش', 'پرداخت یا هماهنگی', 'ارسال و تحویل', 'ثبت نظر'])
  assert.ok(STEPS.every(step => step.text.length > 10))
})

test('phase 2: mini chatbot has paired questions and answers plus a fallback', () => {
  assert.equal(MINI_QUESTIONS.length, 3)
  assert.equal(MINI_ANSWERS.length, MINI_QUESTIONS.length)
  assert.ok(mainJs.includes("data-p2-bot-toggle"))
  assert.match(mainJs, /data-p2-q="\$\{i\}"/)
  assert.ok(mainJs.includes('href="#/rfq" data-go="rfq"'))
  assert.ok(mainJs.includes('href="#/contact" data-go="contact"'))
  assert.ok(mainJs.includes('href="#/preinvoice" data-go="preinvoice"'))
})

test('phase 2: price reminders store one entry per product, keep the chosen hour and can be cancelled', () => {
  const storage = memoryStorage()
  addPriceReminder(storage, { product: 'p1', hour: 9 }, () => 0.5)
  addPriceReminder(storage, { product: 'p2', hour: 14 }, () => 0.5)
  addPriceReminder(storage, { product: 'p1', hour: 11 }, () => 0.5)
  const list = loadList(storage, 'ml:price-reminders')
  assert.equal(list.length, 2)
  const first = list.find(item => item.id === 'p1')
  assert.equal(first.hour, 11)
  assert.ok(first.token)
  removePriceReminder(storage, 'p1')
  assert.deepEqual(loadList(storage, 'ml:price-reminders').map(item => item.id), ['p2'])
})

test('phase 2: newsletter subscriptions keep the latest entry per contact with frequency', () => {
  const storage = memoryStorage()
  saveNewsSubscription(storage, { contact: 'a@b.c', frequency: 'daily', consent: true })
  saveNewsSubscription(storage, { contact: 'a@b.c', frequency: 'weekly', consent: true })
  const list = loadList(storage, 'ml:price-news')
  assert.equal(list.length, 1)
  assert.equal(list[0].frequency, 'weekly')
  assert.deepEqual(NEWS_FREQUENCIES.map(([key]) => key), ['daily', 'weekly'])
})

test('phase 2: ticker pause control exists for pointer and touch users', () => {
  assert.ok(mainJs.includes('data-p2-ticker-toggle'))
  assert.match(homeCss, /\.animate-ticker\.is-paused\{animation-play-state:paused\}/)
  assert.match(homeCss, /\.p2-ticker-toggle\{position:absolute/)
})

test('phase 2: price table gains a today-change column with dash fallback for missing baselines', () => {
  assert.ok(mainJs.includes("trendHeader.textContent='تغییر امروز'"))
  assert.match(mainJs, /const changeBadge=/)
  assert.match(mainJs, /مبنای قیمت دیروز ثبت نشده/)
})

test('phase 2: vendors section leads with Metalino and hides every other identity behind opaque cards', () => {
  assert.match(mainJs, /p2-vendor-first/)
  assert.match(mainJs, /<p class="mt-4 font-bold">متالینو<\/p>/)
  assert.match(mainJs, /p2-vendor-opaque/)
  assert.ok(!mainJs.includes('liveVendors.slice(0,4).map'))
  assert.match(mainJs, /p2-vendor-logo[^`]*brandMark/)
  assert.ok(!mainJs.includes('هویت و مشخصات پس از ورود نمایش داده می‌شود'))
  assert.match(mainJs, /p2-opaque-note">\$\{soonHtml\(/)
  assert.match(homeCss, /\.p2-skel\{[^}]*filter:blur/)
  const soonJs = read('src/soon.js')
  const soonCss = read('src/soon.css')
  assert.match(soonJs, /export const VENDORS_ENABLED = false/)
  assert.match(soonCss, /@keyframes soon-type/)
  assert.match(soonCss, /prefers-reduced-motion:reduce/)
})

test('phase 2: vendor strip is a snap-scroll carousel on mobile and a grid on tablet and desktop', () => {
  assert.ok(homeCss.includes('.p2-vendors{display:flex;flex-direction:row;flex-wrap:nowrap;'))
  assert.ok(homeCss.includes('overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory'))
  assert.ok(homeCss.includes('.p2-vendors::-webkit-scrollbar{display:none}'))
  assert.ok(homeCss.includes('.p2-vendors > *{flex:0 0 min(84vw,17.5rem);width:min(84vw,17.5rem);min-width:0;scroll-snap-align:start}'))
  assert.ok(homeCss.includes('@media (min-width:768px){'))
  assert.ok(homeCss.includes('.p2-vendors{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;overflow:visible;scroll-snap-type:none;'))
  assert.ok(homeCss.includes('@media (min-width:1024px){'))
  assert.ok(homeCss.includes('.p2-vendors{grid-template-columns:repeat(4,minmax(0,1fr))}'))
})

test('phase 2: vendor platform stays disabled behind soon labels across every vendor surface', () => {
  const soonJs = read('src/soon.js')
  assert.match(soonJs, /export function soonHtml/)
  assert.match(mainJs, /VENDORS_ENABLED/)
  assert.match(mainJs, /ml-soon-page/)
  assert.match(mainJs, /فهرست فروشندگان دیگر عمداً پوشیده است/)
  assert.match(mainJs, /ثبت‌نام فروشنده <em class="foot-soon-badge">\$\{soonHtml\('soon-on-dark'\)/)
  assert.match(mainJs, /فروشنده <em class="soon-badge">\$\{soonHtml\(\)/)
  assert.match(mainJs, /این پیش‌نمایش غیرفعال است/)
})

test('phase 2: freight card ships an explicit sample map placeholder with a request button', () => {
  assert.match(mainJs, /data-p2-freight/)
  assert.match(mainJs, /سرویس نقشه و مدل محاسبهٔ کرایه هنوز انتخاب نشده است/)
  assert.match(mainJs, /href="#\/logistics" data-go="logistics">ثبت درخواست حمل/)
  assert.ok(mainJs.includes('محاسبهٔ مسیر و کرایه'))
})

test('phase 2: newsletter section sits before the closing CTA and is labelled as sample content', () => {
  assert.match(mainJs, /data-p2-news-form/)
  assert.match(mainJs, /ctaSection\.insertAdjacentHTML\('beforebegin',newsHtml\)/)
  assert.ok(mainJs.includes('محتوای نمونه'))
  assert.match(mainJs, /ml:price-news|saveNewsSubscription/)
})

test('phase 2: closing CTA rotates the advantage message and alternates button order', () => {
  assert.match(mainJs, /lead\.textContent=CTA_MESSAGES\[ctaIndex\]/)
  assert.match(mainJs, /ctaIndex%2===1/)
  assert.match(mainJs, /ml:cta-last/)
})

test('phase 2: chart dots expose hoverable value hints', () => {
  assert.match(chartsJs, /<circle class="ch-dot"[^>]*tabindex="0"><title>/)
  assert.match(chartsJs, /format \? format\(p\.y\) : p\.y/)
})

test('phase 2: journey steps are keyboard focusable and reveal details in place', () => {
  assert.match(journeyJs, /setAttribute\('aria-expanded'/)
  assert.match(journeyJs, /btn\.addEventListener\('focus', onFocus\)/)
  assert.match(journeyJs, /btn\.addEventListener\('click', onClick\)/)
  assert.match(journeyJs, /event\.pointerType === 'mouse'/)
  assert.match(journeyCss, /\.ml-journey-panel\.is-open\{width:var\(--open-w,460px\);opacity:1/)
  assert.match(journeyCss, /@media \(prefers-reduced-motion:reduce\)/)
  assert.ok(!homeCss.includes('.p2-step'), 'legacy journey card styles must be gone')
})

test('phase 2: VAT toggle recomputes instantly and survives for the session', () => {
  assert.match(mainJs, /toggleVat:on=>\{state\.vatOn=!!on;try\{sessionStorage\.setItem\('ml:vat-on'/)
  assert.match(mainJs, /const vatFmt=v=>money\(vatPrice\(v,state\.vatOn,vatRate\(\)\)\)/)
  assert.match(mainJs, /ثبت شد؛ ارسال واقعی پس از تعیین سرویس خبرنامه فعال می‌شود/)
  assert.match(mainJs, /یادآور ثبت شد؛ اعلام قیمت پس از تعیین سرویس فعال می‌شود/)
  assert.match(mainJs, /closeReminderDialog/)
})

test('phase 2: home reference card contains the product photo and rotates products with a touch control', () => {
  const refHtml = read('src/ref/home.html')
  const redesign = read('src/redesign.css')
  assert.match(refHtml, /data-ref-toggle/)
  assert.match(refHtml, /<span class="rd-ref-unit">ریال<\/span>/)
  assert.match(redesign, /\.rd-ref-art \.rd-ref-img\[data-real-photo\]\{[^}]*width:calc\(100% - 2rem\);height:calc\(100% - 1\.4rem\)/)
  assert.match(redesign, /@layer components\{\.rd-ref-art \.rd-ref-img\[data-real-photo\]\{object-fit:contain!important/)
  assert.match(redesign, /\.rd-ref\.is-swapping \.rd-ref-art/)
  assert.match(redesign, /\.rd-ref-toggle\[aria-pressed="true"\]/)
  assert.match(mainJs, /function paintRefCard\(/)
  assert.match(mainJs, /refRotateProducts = priceProducts\.length>1 \? priceProducts : \[\]/)
  assert.match(mainJs, /function startRefRotation\(\)/)
  assert.match(mainJs, /paintRefCard\(card, refRotateProducts\[refRotateIndex\]\)/)
  assert.match(mainJs, /toggle\.setAttribute\('aria-pressed',String\(manualPaused\)\)/)
  assert.match(mainJs, /if\(state\.view==='home'\)\{startHomeRotation\(\);startRefRotation\(\)\}/)
})
