import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(ROOT, path), 'utf8')

const home = read('src/ref/home.html')
const header = read('src/ref/header.html')
const mainJs = read('src/main.js')
const themeCss = read('src/theme.css')
const innerCss = read('src/inner.css')
const helpJs = read('src/helpPage.js')
const indexHtml = read('index.html')
const locales = read('src/locales/index.js')
const appearance = read('src/appearance.js')

test('phase 1: building-materials label is gone from home, shell and translations', () => {
  assert.ok(!home.includes('مصالح ساختمانی'))
  assert.ok(!indexHtml.includes('مصالح ساختمانی'))
  assert.ok(!locales.includes('مصالح ساختمانی'))
  assert.ok(indexHtml.includes('آهن و مقاطع فولادی'))
})

test('phase 1: quote card title uses the brand accent color', () => {
  assert.ok(home.includes('یک درخواست، چند قیمت، یک انتخاب.'))
  assert.match(home, /<h3 class="[^"]*text-rust[^"]*">یک درخواست، چند قیمت، یک انتخاب\.<\/h3>/)
})

test('phase 1: FAQ column carries a fixed 4:3 image next to the questions', () => {
  assert.ok(home.includes('src="{{IMG_site}}"'))
  assert.match(home, /<img src="\{\{IMG_site\}\}"[^>]*aspect-\[4\/3\][^>]*object-cover/)
  assert.ok(home.includes('alt="نمای انبار و بازار آهن"'))
})

test('phase 1: cream background is a single shared token', () => {
  assert.match(themeCss, /--brand-background:#f6f1e6;/)
  assert.match(themeCss, /--color-paper:var\(--brand-background\)/)
  assert.match(appearance, /background: '#F6F1E6'/)
})

test('phase 1: header search collapses on scroll with a restoring transition', () => {
  assert.match(themeCss, /\.header-search-slot\{[^}]*max-height:4\.5rem[^}]*transition:[^}]*max-height/)
  assert.match(themeCss, /\.site-header\.is-search-collapsed \.header-search-slot\{max-height:0;opacity:0;transform:translateY\(-6px\);pointer-events:none\}/)
  assert.ok(mainJs.includes("h.classList.toggle('is-search-collapsed',y>160&&y>lastHeaderScrollY&&!typing)"))
  assert.ok(mainJs.includes('if(y!==lastHeaderScrollY)'), 'repeat events at the same offset keep the collapsed state')
  assert.ok(mainJs.includes("document.activeElement?.id==='headerSearch'"))
  assert.match(mainJs, /window\.scrollY>160\?' is-search-collapsed':''/)
})

test('phase 1: menu button beside the search is not reintroduced', () => {
  assert.equal((header.match(/data-act="menu-open"/g) || []).length, 1)
  const searchSlotIndex = header.indexOf('{{SEARCH}}')
  assert.ok(searchSlotIndex > -1)
  assert.ok(!header.includes('data-act="menu"'), 'no extra desktop menu trigger next to search')
})

test('phase 1: login artwork sits above the form at full 7:4 ratio on both breakpoints', () => {
  assert.ok(mainJs.includes('auth-visual'))
  assert.ok(!mainJs.includes('auth-scene'))
  assert.match(innerCss, /\.auth-visual img\{[^}]*aspect-ratio:7\/4[^}]*object-fit:cover/)
  assert.match(innerCss, /\.auth-visual--mobile\{display:none\}/)
  assert.match(innerCss, /\.auth-visual--mobile\{display:block/)
  assert.ok(mainJs.includes('auth-visual--mobile'))
})

test('phase 1: help page ends with contact plus smart-support buttons wired end to end', () => {
  assert.ok(helpJs.includes('data-go="contact"'))
  assert.ok(helpJs.includes('data-act="smart-support"'))
  assert.ok(helpJs.includes('پشتیبانی هوشمند'))
  assert.ok(mainJs.includes(`t.closest('[data-act="smart-support"]')`))
  assert.ok(mainJs.includes("document.querySelector('.gd-launch')"))
  assert.ok(mainJs.includes("go('login')"))
})

test('phase 1: home rhythm is tightened without touching page structure', () => {
  const redesign = read('src/redesign.css')
  assert.match(redesign, /#mainContent\[data-view="home"\] section\.mt-24\{margin-top:clamp\(2\.75rem,5vw,4\.25rem\)\}/)
  assert.match(redesign, /#mainContent\[data-view="home"\] section\.py-24\{padding-block:clamp\(2\.75rem,5\.5vw,4\.5rem\)\}/)
})
