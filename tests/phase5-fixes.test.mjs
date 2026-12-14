import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CITIES, cityPickerHtml } from '../src/cityPicker.js'
import { barChart } from '../src/charts.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(ROOT, path), 'utf8')

const home = read('src/ref/home.html')
const header = read('src/ref/header.html')
const footer = read('src/ref/footer.html')
const mainJs = read('src/main.js')
const themeCss = read('src/theme.css')
const homeCss = read('src/homePhase2.css')
const marketJs = read('src/productsMarket.js')
const marketCss = read('src/productsMarket.css')
const cityJs = read('src/cityPicker.js')
const scenesJs = read('src/scenes.js')
const chartsJs = read('src/charts.js')
const soonJs = read('src/soon.js')

test('رفع اشکال ۱: تصویر کامیون با ابعاد درست و پوشش واکنش‌گرا جایگزین شده است', () => {
  assert.ok(existsSync(join(ROOT, 'src/assets/metalino/scenes/freight-highway-wide.jpg')))
  assert.ok(statSync(join(ROOT, 'src/assets/metalino/scenes/freight-highway-wide.jpg')).size > 20000)
  assert.ok(scenesJs.includes("import freightHighwayWide from './assets/metalino/scenes/freight-highway-wide.jpg'"))
  assert.match(scenesJs, /freightHighwayWide/)
  assert.ok(home.includes('src="{{IMG_truck}}"'))
  assert.match(home, /<img src="\{\{IMG_truck\}\}" alt="حمل میلگرد با تریلی"[^>]*class="absolute inset-0 h-full w-full object-cover object-\[32%_center\]"/)
  assert.match(home, /class="relative min-h-\[260px\] overflow-hidden rounded-\[28px\] sm:min-h-\[340px\] lg:col-span-7 lg:min-h-\[400px\]"/)
})

test('رفع اشکال ۲: برچسب‌های محور نمودار میله‌ای چندخطی می‌شوند و روی هم نمی‌افتند', () => {
  const labels = [
    'سردنده درزدار سایز 4',
    'سردنده درزدار سایز 3.4',
    'سردنده مانیسمان سایز 1.2',
    'سردنده درزدار سایز 1',
    'سردنده مانیسمان سایز 3.4',
    'سردنده درزدار سایز 1.4',
    'سردنده درزدار سایز 1.2'
  ]
  const svg = barChart({
    groups: labels.map(label => ({ label, values: [{ key: 'p', y: 100 }] })),
    series: [{ key: 'p', label: 'قیمت', color: '#1f8a70' }]
  })
  const texts = [...svg.matchAll(/<text class="ch-tick ch-xlabel"[^>]*>([\s\S]*?)<\/text>/g)].map(m => m[1])
  assert.equal(texts.length, 7)
  for (const inner of texts) {
    const lines = [...inner.matchAll(/<tspan[^>]*>([\s\S]*?)<\/tspan>/g)].map(m => m[1])
    assert.ok(lines.length >= 2, 'برچسب‌های بلند باید به چند خط شکسته شوند')
    assert.ok(lines.length <= 3, 'حداکثر سه خط برای هر برچسب')
    for (const line of lines) assert.ok(line.length <= 16, `خط برچسب بیش از حد بلند است: ${line}`)
  }
  assert.ok(chartsJs.includes('function wrapLabel'))
  assert.ok(chartsJs.includes('function barChart'))
})

test('رفع اشکال ۲: عنوان روند قیمت و برچسب همتاها پیشوند تکراری «قیمت» را حذف می‌کنند', () => {
  assert.ok(mainJs.includes("const productTitle=s=>String(s||'').replace(/^قیمت\\s+/,'').trim()||String(s||'')"))
  assert.ok(mainJs.includes('title:`روند قیمت ${productTitle(picked.name)}`'))
  assert.ok(mainJs.includes('label:productTitle(picked.name)'))
  assert.ok(mainJs.includes('label:productTitle(p.name)'))
  assert.ok(!mainJs.includes('روند قیمت ${esc(picked.name)}'))
})

test('رفع اشکال ۳: دسته‌بندی‌های صفحهٔ اصلی از ریشه‌های واقعی کاتالوگ ساخته می‌شوند', () => {
  assert.ok(mainJs.includes("const root=p.root||p.cat||'سایر'"))
  assert.ok(mainJs.includes('for(const g of roots) homeRootGroups[g.name]=[...g.leaves.entries()].sort((a,b)=>b[1]-a[1]).map(([name])=>name)'))
  assert.ok(mainJs.includes('catGrid.innerHTML=roots.slice(0,8).map((g,i)=>{'))
  assert.ok(mainJs.includes('setMarketPending({group:{label:root,names},q:\'\'}); go(\'products\')'))
  assert.ok(mainJs.includes("homeRootGroups[g.name]=[...g.leaves.entries()]"))
  assert.ok(!home.includes('مصالح ساختمانی'))
  assert.ok(mainJs.includes('دسته‌بندی‌ها از کالاهای ثبت‌شدهٔ همین کاتالوگ ساخته شده‌اند'))
  assert.ok(footer.includes('data-cat="تیرآهن"'))
  assert.ok(footer.includes('data-cat="ورق"'))
})

test('رفع اشکال ۳: بازار محصولات فیلتر گروه ریشه را با نگاشت دسته‌های واقعی اعمال می‌کند', () => {
  assert.ok(marketJs.includes('const CAT_ALIAS'))
  assert.ok(marketJs.includes("'تسمه': 'تسمه آهن'"))
  assert.ok(marketJs.includes("'لوله داربست': 'لوله داربستی'"))
  assert.ok(marketJs.includes('function localCatIdxs(names)'))
  assert.ok(marketJs.includes('if (ms.group) { if (!ms.group.idxs.has(p[0])) continue }'))
  assert.ok(marketJs.includes("else if (k === 'group') ms.group = null"))
  assert.ok(marketJs.includes('const idxs = localCatIdxs(p.group.names)'))
  assert.ok(marketJs.includes("ms.group = { label: p.group.label || '', names: p.group.names || [], idxs }"))
})

test('رفع اشکال ۴: انتخابگر مبدأ و مقصد سبک اسنپ با جستجو، تعویض و شیت لمسی پیاده شده است', () => {
  assert.equal(CITIES.length, 31)
  assert.ok(CITIES.some(([city, province]) => city === 'تهران' && province === 'تهران'))
  assert.ok(CITIES.some(([city, province]) => city === 'تبریز' && province === 'آذربایجان شرقی'))
  const html = cityPickerHtml('freight-panel', { origin: 'اصفهان', destination: 'تهران' })
  assert.ok(html.includes('class="cp"') && html.includes('data-city-picker="freight-panel"'))
  assert.ok(html.includes('data-cp-open="origin"') && html.includes('data-cp-open="destination"'))
  assert.ok(html.includes('aria-haspopup="dialog"'))
  assert.ok(html.includes('type="hidden" data-city-role="origin" name="origin" value="اصفهان"'))
  assert.ok(html.includes('type="hidden" data-city-role="destination" name="destination" value="تهران"'))
  assert.ok(html.includes('data-cp-swap'))
  assert.ok(html.includes('cp-dot-origin') && html.includes('cp-dot-dest') && html.includes('cp-line'))
  assert.ok(cityJs.includes('data-city-picker-slot'))
  assert.ok(cityJs.includes('data-cp-search'))
  assert.ok(cityJs.includes('data-cp-sheet'))
  assert.ok(cityJs.includes('data-cp-pick'))
  assert.ok(cityJs.includes('شهری با این نام پیدا نشد.'))
  assert.ok(cityJs.includes('province !== name'))
  assert.ok(home.includes('data-city-picker-slot="home" data-origin="اصفهان" data-destination="تهران"'))
  assert.ok(!home.includes('aria-label="شهر مبدأ"'))
  assert.ok(!home.includes('aria-label="شهر مقصد"'))
  assert.ok(mainJs.includes("import { cityPickerHtml, hydrateCityPickers, installCityPicker } from './cityPicker.js'"))
  assert.ok(mainJs.includes("hydrateCityPickers(doc)"))
  assert.ok(mainJs.includes("installCityPicker()"))
  assert.ok(mainJs.includes("cityPickerHtml('freight-panel',{origin:'تهران',destination:'اصفهان'})"))
  assert.ok(mainJs.includes("document.addEventListener('citychange'"))
  assert.ok(homeCss.includes('.cp-sheet-backdrop{position:fixed;inset:0;z-index:205'))
  assert.ok(homeCss.includes('.cp-sheet-backdrop{align-items:flex-end;padding:0}'))
  assert.ok(homeCss.includes('.cp-sheet{width:100%;max-height:88dvh;border-radius:1.4rem 1.4rem 0 0'))
  assert.ok(homeCss.includes('.cp-swap:focus-visible{outline:2px solid #f28c28'))
})

test('رفع اشکال ۵: بخش ۰۷ تار و کدر شده و بنر بزرگ «به‌زودی» با انیمیشن تایپ روی آن نشسته است', () => {
  assert.ok(mainJs.includes("sellerSection.classList.add('p2-seller-soon')"))
  assert.ok(mainJs.includes("sellerInner.classList.add('p2-seller-dim')"))
  assert.ok(mainJs.includes("soonHtml('soon-on-dark soon-xl')"))
  assert.ok(mainJs.includes('data-p2-seller-soon'))
  assert.ok(soonJs.includes('export const VENDORS_ENABLED = false'))
  assert.ok(homeCss.includes('.p2-seller-soon{position:relative;overflow:hidden;isolation:isolate}'))
  assert.ok(homeCss.includes('.p2-seller-dim{filter:blur(7px) saturate(.68);opacity:.34;pointer-events:none;user-select:none'))
  assert.ok(homeCss.includes('.p2-seller-soon-banner{position:absolute;inset:0;z-index:5'))
  assert.ok(homeCss.includes('.p2-seller-soon-typing .soon-typing{color:#8fe0c0}'))
  assert.ok(homeCss.includes('.p2-seller-soon-text{'))
})

test('رفع اشکال ۶: تیک و متن خبرنامهٔ قیمت در یک راستا و کنار هم قرار می‌گیرند', () => {
  assert.ok(homeCss.includes('.p2-consent{display:flex;align-items:center;gap:.5rem'))
  assert.ok(homeCss.includes('.p2-consent input{flex:none;width:1.05rem;height:1.05rem;min-height:0;margin:0;padding:0'))
  assert.ok(mainJs.includes('<label class="p2-consent"><input type="checkbox" name="consent" required> با دریافت خبرنامهٔ قیمت موافقم.</label>'))
})

test('رفع اشکال ۷: نوار جستجوی هدر با اسکرول پنهان نمی‌شود و فقط کوچک می‌شود', () => {
  assert.ok(!themeCss.includes('is-search-collapsed'))
  assert.ok(!themeCss.includes('.header-search-slot{overflow:hidden;max-height'))
  assert.ok(themeCss.includes('.site-header.is-condensed .header-search{min-height:2.5rem}'))
  assert.ok(themeCss.includes('.site-header.is-condensed .header-search input{min-height:2.25rem}'))
  assert.ok(themeCss.includes('.site-header.is-condensed .header-search button{min-height:2.25rem}'))
  assert.ok(themeCss.includes('.site-header.is-condensed .site-brand img{height:2rem}'))
  assert.ok(mainJs.includes("h.classList.toggle('is-condensed',y>56)"))
  assert.ok(header.includes('{{SEARCH}}'))
})

test('رفع اشکال ۸: صفحهٔ محصولات هیچ نام یا پیوندی به آهن‌پرایس ندارد و کارت محصول درون‌صفحه‌ای باز می‌کند', () => {
  assert.ok(!marketJs.includes('آهن‌پرایس') && !marketJs.includes('آهن پرایس') && !marketJs.includes('ahanprice'))
  assert.ok(!marketJs.includes('p[10]'))
  assert.ok(!marketCss.includes('آهن‌پرایس') && !marketCss.includes('ahanprice'))
  assert.ok(marketJs.includes('کاتالوگ محصولات متالینو'))
  assert.ok(!marketJs.includes('هر قیمت و تغییر آن از آهن'))
  assert.ok(marketJs.includes('data-mk-open'))
  assert.ok(!marketJs.includes('class="p-ext"'))
  assert.ok(!marketCss.includes('.p-ext'))
  assert.ok(marketJs.includes('const openProductModal'))
  assert.ok(marketJs.includes("wrap.className = 'mk-pmodal-backdrop'"))
  assert.ok(marketJs.includes('role="dialog" aria-modal="true" aria-labelledby="mkPmTitle"'))
  assert.ok(marketJs.includes('data-mk-modal-close'))
  assert.ok(marketJs.includes("if (e.key === 'Escape') { e.preventDefault(); closeProductModal(); return }"))
  assert.ok(marketJs.includes('document.body.style.overflow'))
  const bodyAt = marketJs.indexOf('<div class="mk-pmodal-body">')
  const mediaAt = marketJs.indexOf('<div class="mk-pmodal-media">')
  assert.ok(bodyAt > -1 && mediaAt > bodyAt, 'در چیدمان راست‌به‌چپ، بدنهٔ توضیحات اول (راست) و تصویر دوم (چپ) قرار می‌گیرد')
  assert.match(marketCss, /\.mk-pmodal\{[^}]*grid-template-columns:\s*minmax\(0,\s*1\.2fr\)\s+minmax\(0,\s*0\.85fr\)/)
  assert.match(marketCss, /\.mk-pmodal-media\{[^}]*border-inline-start:/)
  assert.match(marketCss, /\.mk-pmodal-media\{\s*order:\s*-1;/)
  assert.ok(!marketJs.includes('target="_blank"'))
  assert.ok(!marketJs.includes("closest('a')") || marketJs.includes("!e.target.closest('button,input,label,a,select')"))
})
