import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  AUTH_CATEGORIES, AUTH_ROTATE_MS, REVIEW_ROTATE_MS, REVIEW_SLIDES,
  CAREERS_LIST, COOP_SCOPES, AUTH_SLOGANS, SLOGAN_ROTATE_MS, nextIndex
} from '../src/phase3.js'
import { ROUTES } from '../src/routes.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(ROOT, path), 'utf8')
const mainJs = read('src/main.js')
const css = read('src/phase3.css')

function slice (code, start, end) {
  const i = code.indexOf(start)
  const j = code.indexOf(end, i + start.length)
  return code.slice(i, j)
}

test('phase 3: auth market categories rotate every four seconds and reviews every six', () => {
  assert.deepEqual([...AUTH_CATEGORIES], ['میلگرد', 'تیرآهن', 'ورق', 'پروفیل و قوطی', 'لوله', 'نبشی و ناوادانی'])
  assert.equal(AUTH_ROTATE_MS, 4000)
  assert.equal(REVIEW_ROTATE_MS, 6000)
})

test('phase 3: twelve approved login slogans rotate every ten seconds', () => {
  assert.equal(SLOGAN_ROTATE_MS, 10000)
  assert.equal(AUTH_SLOGANS.length, 12)
  assert.deepEqual([...AUTH_SLOGANS], [
    'متالینو؛ بازار تخصصی آهن و فولاد ایران',
    'قیمت شفاف، انتخاب مطمئن',
    'از استعلام تا تحویل، در یک مسیر روشن',
    'کاتالوگ کامل مقاطع فولادی، در یک نگاه',
    'مشخصات فنی دقیق، تصمیم خرید درست',
    'پیش‌فاکتور رسمی، همان‌جا که انتخاب می‌کنید',
    'با کارشناسان فروش متالینو، خرید آگاهانه‌تر',
    'خرید هوشمند مقاطع فولادی، بدون رفت‌وآمد',
    'هر روز، قیمت‌های به‌روز بازار آهن',
    'اعتماد، از شفافیت قیمت شروع می‌شود',
    'همکاری تجاری مطمئن با متالینو',
    'متالینو؛ همراه کسب‌وکار شما در بازار فولاد'
  ])
  assert.equal(new Set(AUTH_SLOGANS).size, 12)
  for (const line of AUTH_SLOGANS) assert.ok(line.trim().length > 5 && line.length < 60)
})

test('phase 3: login slogan block stacks lines and marks the first one active', () => {
  const block = slice(mainJs, 'function authSloganBlock(){', 'function vendorPreviewHtml(){')
  assert.match(block, /data-auth-slogan/)
  assert.match(block, /AUTH_SLOGANS\.map/)
  assert.match(block, /auth-slogan-line\$\{i===0\?' is-on':''\}/)
  const auth = slice(mainJs, 'function authPage(mode){', 'function resetPasswordPage(){')
  assert.match(auth, /\$\{authSloganBlock\(\)\}\$\{authMarketBlock\(\)\}/)
  assert.match(css, /\.auth-slogan-track\{position:relative/)
  assert.match(css, /\.auth-slogan-line\{[^}]*position:absolute/)
  assert.match(css, /\.auth-slogan-line\.is-on\{/)
  assert.match(css, /prefers-reduced-motion: reduce\)\{[\s\S]*\.auth-slogan-line\{transition:none\}/)
})

test('phase 3: review slides are labeled placeholders, not real testimonials', () => {
  assert.equal(REVIEW_SLIDES.length, 3)
  for (const slide of REVIEW_SLIDES) {
    assert.ok(slide.quote.length > 20)
    assert.match(slide.tag, /متن نمونه/)
  }
  const reviews = slice(mainJs, 'const reviewsHtml=', 'ctaSection.insertAdjacentHTML')
  assert.match(reviews, /data-p3-reviews/)
  assert.match(reviews, /data-p3-slide/)
  assert.match(reviews, /data-p3-dot/)
  assert.match(reviews, /REVIEW_SLIDES\.map/)
  assert.match(reviews, /p2-demo-badge">محتوای نمونه/)
})

test('phase 3: careers list and cooperation scopes are ready for the footer pages', () => {
  assert.equal(CAREERS_LIST.length, 4)
  assert.ok(CAREERS_LIST.every(job => job.title && job.kind && job.note))
  assert.equal(COOP_SCOPES.length, 5)
})

test('phase 3: nextIndex wraps around and tolerates bad input', () => {
  assert.equal(nextIndex(0, 3), 1)
  assert.equal(nextIndex(2, 3), 0)
  assert.equal(nextIndex(undefined, 3), 1)
  assert.equal(nextIndex(1, 0), 0)
})

test('phase 3: cooperation and careers are registered routes', () => {
  assert.equal(ROUTES.cooperation.title, 'همکاری تجاری با متالینو')
  assert.equal(ROUTES.careers.title, 'فرصت‌های شغلی')
  assert.equal(ROUTES.cooperation.account, false)
  assert.equal(ROUTES.careers.account, false)
})

test('phase 3: footer replaces vendor signup with a disabled badge and links the new pages', () => {
  const footerFn = slice(mainJs, 'function footer(){', '\nfunction ')
  assert.match(footerFn, /foot-soon/)
  assert.match(footerFn, /foot-soon-badge/)
  assert.match(footerFn, /data-go="cooperation"/)
  assert.match(footerFn, /data-go="careers"/)
  assert.match(footerFn, /data-vendor-preview/)
})

test('phase 3: vendor role is disabled with a soon badge and signup is guarded', () => {
  assert.match(mainJs, /class="role-soon" disabled aria-disabled="true"/)
  assert.match(mainJs, /class="soon-badge">/)
  assert.match(mainJs, /state\.authRole==='vendor_owner'/)
  const guard = slice(mainJs, "if(state.authRole==='vendor_owner')", "const requestedRole='customer'")
  assert.match(guard, /render\(\);return/)
})

test('phase 3: vendor preview is a static non-interactive dialog with no entry path', () => {
  const preview = slice(mainJs, 'function vendorPreviewHtml(){', '\nfunction authPage')
  assert.match(preview, /data-vendor-preview-dialog hidden/)
  assert.match(preview, /این پیش‌نمایش غیرفعال است/)
  assert.doesNotMatch(preview, /<a\s/)
  assert.doesNotMatch(preview, /href=/)
  assert.match(css, /\.vprev-mock\{[^}]*pointer-events:none/)
})

test('phase 3: preview opens, closes on button, backdrop and Escape', () => {
  assert.match(mainJs, /function openVendorPreview\(\)/)
  assert.match(mainJs, /function closeVendorPreview\(\)/)
  assert.match(mainJs, /closest\('\[data-vendor-preview\]'\)/)
  assert.match(mainJs, /closest\('\[data-vendor-preview-close\]'\)/)
  assert.match(mainJs, /t\.matches\?\.\('\[data-vendor-preview-dialog\]'\)/)
  assert.match(mainJs, /const vdlg=document\.querySelector\('\[data-vendor-preview-dialog\]'\)/)
})

test('phase 3: cooperation form validates and stores with the cooperation topic', () => {
  const fn = slice(mainJs, 'async function submitCooperation()', 'async function submitCareers()')
  assert.match(fn, /data-p3-coop-form/)
  assert.match(fn, /PHONE_RE\.test/)
  assert.match(fn, /topic:'همکاری تجاری'/)
  assert.match(fn, /from\('ls_contact_requests'\)\.insert/)
  assert.match(fn, /form\.reset\(\)/)
})

test('phase 3: careers form validates position and stores with the job topic', () => {
  const fn = slice(mainJs, 'async function submitCareers()', 'function openVendorPreview()')
  assert.match(fn, /data-p3-careers-form/)
  assert.match(fn, /PHONE_RE\.test/)
  assert.match(fn, /موقعیت موردنظر را انتخاب کنید/)
  assert.match(fn, /topic:'فرصت شغلی'/)
  assert.match(fn, /from\('ls_contact_requests'\)\.insert/)
})

test('phase 3: career cards fill the form select', () => {
  assert.match(mainJs, /data-p3-career-pick/)
  assert.match(mainJs, /sel\.value=job\.title/)
})

test('phase 3: pages keep required markers, sample badge and live-region messages', () => {
  const coop = slice(mainJs, 'function cooperationPage(){', 'function careersPage()')
  const careers = slice(mainJs, 'function careersPage(){', 'function helpPage()')
  assert.match(coop, /class="req"/)
  assert.match(coop, /data-p3-coop-msg role="status" aria-live="polite"/)
  assert.match(careers, /p2-demo-badge">محتوای نمونه/)
  assert.match(careers, /data-p3-job-list|p3-job-list/)
  assert.match(careers, /data-p3-careers-msg role="status" aria-live="polite"/)
})

test('phase 3: rotation timers start per view, stop on render, and respect pause rules', () => {
  assert.match(mainJs, /function stopRotateTimers\(\)/)
  assert.match(mainJs, /stopRotateTimers\(\)\n/) // called at render start
  assert.match(mainJs, /if\(state\.view==='home'\)startHomeRotation\(\)/)
  assert.match(mainJs, /if\(state\.view==='login'\|\|state\.view==='signup'\|\|state\.view==='resetPassword'\)startAuthRotation\(\)/)
  const home = slice(mainJs, 'function startHomeRotation()', 'function startAuthRotation()')
  assert.match(home, /REVIEW_ROTATE_MS/)
  assert.match(home, /document\.hidden/)
  assert.match(home, /pointerenter/)
  assert.match(home, /pointerleave/)
  assert.match(home, /focusin/)
  assert.match(home, /prefers-reduced-motion: reduce/)
  const auth = slice(mainJs, 'function startAuthRotation()', 'async function createCampaign()')
  assert.match(auth, /AUTH_ROTATE_MS/)
  assert.match(auth, /document\.hidden/)
  assert.match(auth, /nextIndex\(idx,cats\.length\)/)
  assert.match(auth, /prefers-reduced-motion: reduce/)
  assert.match(auth, /SLOGAN_ROTATE_MS/)
  assert.match(auth, /nextIndex\(sidx,lines\.length\)/)
  assert.match(auth, /data-auth-slogan/)
  assert.match(mainJs, /let homeRotateTimer=null,authRotateTimer=null,sloganRotateTimer=null/)
  assert.match(mainJs, /if\(sloganRotateTimer\)\{clearInterval\(sloganRotateTimer\);sloganRotateTimer=null\}/)
})

test('phase 3: carousel stacks slides without layout jump and honors reduced motion', () => {
  assert.match(css, /\.p3-slide\{grid-area:1\/1/)
  assert.match(css, /\.p3-slide\.is-on\{/)
  assert.match(css, /\.p3-dot\.is-on span\{/)
  assert.match(css, /\.auth-cat\.is-on\{/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\{[\s\S]*\.p3-slide/)
})

test('phase 3: app exposes the new actions', () => {
  const exports = slice(mainJs, 'window.app={', '\n')
  assert.match(mainJs, /submitCooperation,submitCareers,openVendorPreview,closeVendorPreview/)
  assert.ok(exports.length > 0)
})

test('phase 3: login card slideshow advances one product at a time every 2.5 seconds', async () => {
  const { AUTH_SLIDES, AUTH_SLIDE_MS } = await import('../src/authSlides.js')
  assert.equal(AUTH_SLIDE_MS, 2500)
  assert.ok(AUTH_SLIDES.length >= 5)
  assert.equal(new Set(AUTH_SLIDES.map(s => s.file)).size, AUTH_SLIDES.length)
  const inner = read('src/inner.css')
  assert.match(inner, /\.auth-visual\.auth-slides img\{[^}]*aspect-ratio:1\/1[^}]*object-fit:contain/)
  assert.ok(mainJs.includes('data-auth-slides'))
  assert.ok(mainJs.includes('authSlidesHtml(false)'))
  assert.ok(mainJs.includes('authSlidesHtml(true)'))
  const auth = slice(mainJs, 'function startAuthRotation()', 'async function createCampaign()')
  assert.match(auth, /AUTH_SLIDE_MS/)
  assert.match(auth, /showSlide\(g,g\.idx\+1\)/)
  assert.match(auth, /data-auth-slide-dot/)
  const stop = slice(mainJs, 'function stopRotateTimers()', 'function startHomeRotation()')
  assert.match(stop, /authSlideTimer/)
})
