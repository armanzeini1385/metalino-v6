const demoUrl = () => new URL('demos/stage/index.html?embed=1', document.baseURI).href

function tonRate(product) {
  const price = Number(product?.price)
  const unit = String(product?.unitCode || '').trim().toLowerCase()
  const perTonFactor = product?.currency === 'IRR' ? 100 : 1000
  if (!(price > 0)) return null
  if (unit === 'kg' || unit === 'کیلوگرم') return price * perTonFactor
  if (unit === 'ton' || unit === 'تن') return product?.currency === 'IRR' ? price / 10 : price
  return null
}

function medianTonRate(products, needle) {
  const rates = (products || [])
    .filter(p => String(p?.name || '').includes(needle))
    .map(tonRate)
    .filter(Boolean)
    .sort((a, b) => a - b)
  if (!rates.length) return null
  return Math.round(rates[Math.floor(rates.length / 2)])
}

function steelRates(products) {
  const rebarTon = medianTonRate(products, 'میلگرد')
  const ipeTon = medianTonRate(products, 'تیرآهن')
  if (!(rebarTon > 0) || !(ipeTon > 0)) return null
  return { rebarTon, ipeTon }
}

export function mountStageDemo(host, products) {
  if (!host) return () => {}
  const rates = steelRates(products)
  host.innerHTML = `<div class="ml-page ml-page-in demo-embed-page" dir="rtl">
    <section class="ml-head">
      <div class="ml-head-copy">
        <span class="ml-eyebrow">برآورد هزینه</span>
        <h1>مراحل ساخت پروژه روی صحنهٔ ایزومتریک</h1>
        <p>نوع پروژه و مشخصات بنا را انتخاب کنید، مرحله‌به‌مرحله پیشرفت ساخت را روی مدل ببینید و تخمین مصالح و قیمت روز را پایین همان صحنه بررسی کنید.</p>
      </div>
      <div class="ml-head-actions">
        <button class="primary-button" type="button" onclick="app.go('rfq')">ثبت درخواست پیش‌فاکتور</button>
        <button class="secondary-button" type="button" onclick="app.go('estimate')">چک‌لیست درخواست پیش‌فاکتور</button>
      </div>
    </section>
    <div class="demo-frame demo-frame--stage">
      <iframe src="${demoUrl()}" title="برآورد هزینه و مراحل ساخت پروژه" loading="lazy" scrolling="no"></iframe>
    </div>
    <p class="demo-note">اعداد این ابزار تقریبی و قابل ویرایش‌اند و جای برآورد قطعی طراح یا باسکول را نمی‌گیرند؛ ${rates ? 'نرخ آهن‌آلات از تابلو قیمت متالینو خوانده می‌شود.' : 'نرخ آهن‌آلات پس از بارگذاری تابلو قیمت متالینو جایگزین می‌شود.'}</p>
  </div>`
  const frame = host.querySelector('iframe')
  const onMessage = event => {
    if (!frame || event.source !== frame.contentWindow) return
    const data = event.data || {}
    if (data.type === 'metalino-stage-height') {
      const min = window.innerWidth <= 700 ? 360 : 620
      const height = Math.max(min, Math.min(3200, Number(data.height) || 0))
      frame.style.height = `${height}px`
      frame.setAttribute('data-ready', 'true')
    }
    if (data.type === 'metalino-stage-ready' && rates) {
      frame.contentWindow.postMessage({ type: 'metalino-stage-prices', ...rates }, '*')
    }
  }
  window.addEventListener('message', onMessage)
  return () => {
    window.removeEventListener('message', onMessage)
    host.innerHTML = ''
  }
}
