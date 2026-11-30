// Order journey: 3D "steel factory line" tracking scene for the orders page.
// The three.js viewer is loaded lazily; this module stays DOM-light and testable.

const NUM_FA = '۰۱۲۳۴۵۶۷۸۹'
const faNum = value => String(value).replace(/\d/g, d => NUM_FA[+d])
const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]))

export const JOURNEY_STATIONS = [
  { key: 'pending', title: 'ثبت سفارش', sub: 'ثبت درخواست و بررسی اولیه' },
  { key: 'confirmed', title: 'تأیید سفارش', sub: 'تأیید فروشنده و شرایط خرید' },
  { key: 'quality_check', title: 'کنترل کیفیت', sub: 'بازرسی و تأیید کیفی محموله' },
  { key: 'loading', title: 'بارگیری', sub: 'آماده‌سازی و بارگیری بار' },
  { key: 'shipped', title: 'حمل و انتقال', sub: 'مسیر جاده‌ای تا مقصد' },
  { key: 'delivered', title: 'تحویل', sub: 'تحویل محموله و تأیید دریافت' }
]

export const JOURNEY_RANK = { pending: 1, confirmed: 2, quality_check: 3, loading: 4, shipped: 5, delivered: 6, cancelled: 0 }

const STATUS_FA_FALLBACK = {
  pending: 'در انتظار تأیید', confirmed: 'تأییدشده', quality_check: 'کنترل کیفی',
  loading: 'در حال بارگیری', shipped: 'ارسال‌شده', delivered: 'تحویل‌شده', cancelled: 'لغوشده'
}

// توضیح متنی صحنه برای هر وضعیت؛ صحنهٔ سه‌بعدی هم بر اساس همین وضعیت تنظیم می‌شود.
const MODE_TEXT = {
  pending: 'نوار نقاله در انتظار تأیید فروشنده ایستاده؛ محموله در ایستگاه ثبت مانده است.',
  confirmed: 'سفارش تأیید شده؛ خط تولید راه افتاده و چرخ‌دنده‌ها به حرکت درآمده‌اند.',
  quality_check: 'بازرسی کیفیت فعال است؛ پهپاد کنترل روی محموله در چرخش است و خط آهسته کار می‌کند.',
  loading: 'بارگیری در جریان است؛ نوار نقاله تندتر حرکت می‌کند و پالت به سمت خروجی می‌رود.',
  shipped: 'محموله در جاده است؛ خط با سرعت کامل کار می‌کند و پهپاد اسکورت بار را تعقیب می‌کند.',
  delivered: 'محموله تحویل شده؛ خط آرام گرفته و پهپاد در جایگاه فرود آمده است.',
  cancelled: 'سفارش لغو شده؛ نوار نقاله متوقف است و ایستگاه با چراغ قرمز علامت خورده.'
}

const modeKeyOf = model => model?.cancelled ? 'cancelled' : (MODE_TEXT[model?.status] ? model.status : 'pending')

function hudHtml (model) {
  const key = modeKeyOf(model)
  return `<span class="journey-hud-dot" aria-hidden="true"></span>
    <span class="journey-hud-copy"><b>${esc(model.statusText)}</b><small>${esc(MODE_TEXT[key])}</small></span>`
}

function dateText (value, withTime) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return (withTime ? date.toLocaleString('fa-IR') : date.toLocaleDateString('fa-IR')).replace(',', ' ·')
  } catch {
    return ''
  }
}

export function journeyStages (status, history = []) {
  const events = history
    .filter(event => event && event.created_at)
    .slice()
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  const cancelled = status === 'cancelled'
  const ranks = events.map(event => JOURNEY_RANK[event.status] || 0).filter(rank => rank > 0)
  const rank = cancelled ? Math.max(1, ...ranks) : (JOURNEY_RANK[status] || 1)
  const currentIndex = Math.min(JOURNEY_STATIONS.length - 1, Math.max(0, rank - 1))
  const complete = !cancelled && currentIndex === JOURNEY_STATIONS.length - 1
  const stations = JOURNEY_STATIONS.map((station, index) => {
    let state = index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'pending'
    if (complete) state = 'done'
    if (cancelled && index === currentIndex) state = 'cancelled'
    const event = events.filter(e => e.status !== 'cancelled' && (JOURNEY_RANK[e.status] || 0) === index + 1).pop()
    return {
      ...station,
      index,
      state,
      at: event ? dateText(event.created_at, true) : '',
      note: event?.note || ''
    }
  })
  const percent = cancelled ? Math.round((currentIndex / JOURNEY_STATIONS.length) * 100) : Math.round(((currentIndex + 1) / JOURNEY_STATIONS.length) * 100)
  return { cancelled, complete, currentIndex, percent, stations, events }
}

function itemsText (order) {
  const items = Array.isArray(order?.ls_order_items) ? order.ls_order_items : []
  const names = items.slice(0, 3).map(item => {
    const product = Array.isArray(item?.ls_products) ? item.ls_products[0] : item?.ls_products
    return product?.name || 'محصول'
  })
  if (!names.length) {
    const quote = Array.isArray(order?.ls_quotes) ? order.ls_quotes[0] : order?.ls_quotes
    const note = String(quote?.notes || '').split('\n')[0].trim()
    return note || 'اقلام سفارش ثبت نشده'
  }
  return names.join('، ') + (items.length > 3 ? ` و ${faNum(items.length - 3)} قلم دیگر` : '')
}

export function journeyModel (rows = [], helpers = {}) {
  const statusFa = helpers.statusFa || (value => STATUS_FA_FALLBACK[value] || 'در حال بررسی')
  const orderLabel = helpers.orderLabel || (order => order?.order_number || 'سفارش ثبت‌شده')
  const orderAmount = helpers.orderAmount || (() => 'مبلغ نامشخص')
  const list = Array.isArray(rows) ? rows : []
  return list.map(order => {
    const status = JOURNEY_RANK[order?.status] !== undefined ? order.status : 'pending'
    const history = Array.isArray(order?.ls_order_status_history) ? order.ls_order_status_history : []
    const stages = journeyStages(status, history)
    const current = stages.stations[stages.currentIndex]
    const next = stages.stations[stages.currentIndex + 1]
    const vendor = Array.isArray(order?.ls_vendors) ? order.ls_vendors[0] : order?.ls_vendors
    const lastEvent = stages.events[stages.events.length - 1]
    return {
      id: order?.id || '',
      label: orderLabel(order),
      status,
      statusText: statusFa(status),
      cancelled: stages.cancelled,
      complete: stages.complete,
      currentIndex: stages.currentIndex,
      percent: stages.percent,
      stations: stages.stations,
      current,
      nextTitle: next ? next.title : '',
      itemsText: itemsText(order),
      vendorText: vendor?.name || 'در حال تخصیص',
      cityText: order?.delivery_city || 'ثبت نشده',
      amountText: orderAmount(order),
      etaText: dateText(order?.eta, false) || 'ثبت نشده',
      createdText: dateText(order?.created_at, false) || 'ثبت نشده',
      lastEventText: lastEvent ? `${statusFa(lastEvent.status)}${lastEvent.note ? ` · ${lastEvent.note}` : ''}` : 'هنوز رویدادی ثبت نشده',
      lastEventAt: lastEvent ? dateText(lastEvent.created_at, true) : ''
    }
  })
}

function focusHtml (model, index) {
  const station = model.stations[index] || model.current
  const label = station.index === model.currentIndex ? 'مرحلهٔ جاری' : station.state === 'done' ? 'تکمیل‌شده' : station.state === 'cancelled' ? 'متوقف‌شده' : 'در انتظار'
  return `<span class="journey-focus-tag is-${station.state}">${label}</span>
    <b>${esc(station.title)}</b>
    <p>${esc(station.note || station.sub)}</p>
    <small>${station.at ? esc(station.at) : 'زمان ثبت این مرحله هنوز در سامانه ثبت نشده است.'}</small>`
}

function stepsHtml (model) {
  return model.stations.map(station => `
    <li>
      <button type="button" class="journey-step is-${station.state}" data-station="${station.index}">
        <span class="journey-dot" aria-hidden="true">${station.state === 'done' ? '✓' : station.state === 'cancelled' ? '×' : faNum(station.index + 1)}</span>
        <span class="journey-step-main">
          <b>${esc(station.title)}</b>
          <small>${station.at ? esc(station.at) : esc(station.sub)}</small>
        </span>
      </button>
    </li>`).join('')
}

function sideHtml (model) {
  const nowTitle = model.cancelled ? 'سفارش لغو شده است' : model.current.title
  const nowSub = model.cancelled
    ? 'آخرین مرحلهٔ ثبت‌شده پیش از لغو، در مسیر مشخص شده است.'
    : model.current.sub
  const nextLine = model.cancelled
    ? 'برای ادامه، با پشتیبانی هماهنگ کنید.'
    : model.complete
      ? 'محموله تحویل شده و مسیر کامل طی شده است.'
      : `مرحلهٔ بعد: ${model.nextTitle}`
  return `<div class="journey-now${model.cancelled ? ' is-cancelled' : ''}">
      <span class="journey-kicker">${model.cancelled ? 'وضعیت سفارش' : 'مرحلهٔ جاری'}</span>
      <h3><span class="journey-num">${faNum(model.currentIndex + 1)}</span>${esc(nowTitle)}</h3>
      <p class="journey-sub">${esc(nowSub)}</p>
      <div class="journey-progress" role="img" aria-label="پیشرفت مسیر: ${faNum(model.percent)} درصد"><i style="width:${model.percent}%"></i></div>
      <small>${faNum(model.currentIndex + 1)} از ${faNum(JOURNEY_STATIONS.length)} مرحله · ${faNum(model.percent)}٪</small>
      <p class="journey-next">${esc(nextLine)}</p>
    </div>
    <dl class="journey-meta">
      <div><dt>شمارهٔ سفارش</dt><dd>${esc(model.label)}</dd></div>
      <div><dt>وضعیت ثبت‌شده</dt><dd>${esc(model.statusText)}</dd></div>
      <div><dt>زمان تحویل</dt><dd>${esc(model.etaText)}</dd></div>
      <div><dt>فروشنده</dt><dd>${esc(model.vendorText)}</dd></div>
      <div><dt>شهر مقصد</dt><dd>${esc(model.cityText)}</dd></div>
      <div><dt>مبلغ سفارش</dt><dd>${esc(model.amountText)}</dd></div>
      <div class="journey-meta-wide"><dt>آخرین رویداد</dt><dd>${esc(model.lastEventText)}${model.lastEventAt ? ` · ${esc(model.lastEventAt)}` : ''}</dd></div>
    </dl>
    <div class="journey-focus" id="journeyFocus" aria-live="polite">${focusHtml(model, model.currentIndex)}</div>
    <ol class="journey-steps">${stepsHtml(model)}</ol>
    <p class="journey-note">این صحنه فقط سفارش‌هایی را نمایش می‌دهد که حساب شما اجازهٔ دیدن آن‌ها را دارد؛ کنترل دسترسی در سمت سرور انجام می‌شود.</p>`
}

function fallbackStripHtml (model) {
  return `<div class="journey-fallback-strip">${model.stations.map(station => `
    <span class="journey-fallback-step is-${station.state}">
      <i aria-hidden="true">${station.state === 'done' ? '✓' : station.state === 'cancelled' ? '×' : faNum(station.index + 1)}</i>
      <b>${esc(station.title)}</b>
    </span>`).join('<span class="journey-fallback-line" aria-hidden="true"></span>')}</div>`
}

function emptyHtml (loggedIn) {
  const action = loggedIn
    ? `<button class="primary-button" onclick="app.go('rfq')">ثبت درخواست قیمت</button><button class="secondary-button" onclick="app.go('market')">مشاهدهٔ بازار</button>`
    : `<button class="primary-button" onclick="app.go('login')">ورود به حساب</button><button class="secondary-button" onclick="app.go('market')">مشاهدهٔ بازار</button>`
  return `<section class="journey-tracker journey-tracker--empty" id="orderJourneyRoot" dir="rtl">
    <div class="journey-empty">
      <div class="journey-empty-art" aria-hidden="true">
        <span class="je-belt"></span>
        <span class="je-gear je-gear--large"></span>
        <span class="je-gear je-gear--small"></span>
        <span class="je-smoke je-smoke--a"></span>
        <span class="je-smoke je-smoke--b"></span>
        <span class="je-stack"></span>
      </div>
      <div class="journey-empty-copy">
        <span class="eyebrow">اتاق فرمان تحویل</span>
        <h2>مسیر سفارش، از ثبت تا تحویل</h2>
        <p>پس از ثبت اولین سفارش، این صحنهٔ سه‌بعدی چرخ‌دنده‌ها، نوار نقاله و ایستگاه‌های مسیر را جان می‌دهد و محموله را تا مرحلهٔ جاری به شما نشان می‌دهد.</p>
        <div class="journey-empty-actions">${action}</div>
      </div>
    </div>
  </section>`
}

export function orderJourneyBlock (rows = [], options = {}) {
  const model = journeyModel(rows, options)
  if (!model.length) return emptyHtml(Boolean(options.loggedIn))
  const selects = model.length > 1
    ? `<label class="journey-pick"><span>انتخاب سفارش</span><select id="journeyOrderSelect">${model.map((item, index) => `<option value="${esc(index)}">${esc(item.label)} · ${esc(item.statusText)}</option>`).join('')}</select></label>`
    : ''
  return `<section class="journey-tracker" id="orderJourneyRoot" dir="rtl" data-stage="loading" data-mode="${modeKeyOf(model[0])}" aria-label="مسیر سه‌بعدی سفارش">
    <div class="journey-head">
      <div>
        <span class="eyebrow">اتاق فرمان تحویل</span>
        <h2>مسیر زندهٔ سفارش شما</h2>
        <p>کارخانهٔ کوچک سه‌بعدی، محموله را از ثبت سفارش تا تحویل همراهی می‌کند؛ هر ایستگاه از وضعیت واقعی همان سفارش تغذیه می‌شود.</p>
      </div>
      <div class="journey-tools">
        ${selects}
        <button type="button" class="journey-btn" id="journeyMotion">توقف انیمیشن</button>
        <button type="button" class="journey-btn journey-btn--primary" id="journeyDetail">جزئیات سفارش</button>
      </div>
    </div>
    <div class="journey-grid">
      <div class="journey-stage" id="journeyStage" data-mode="${modeKeyOf(model[0])}">
        <div class="journey-canvas" id="journeyCanvas"></div>
        <div class="journey-labels" id="journeyLabels" aria-hidden="true"></div>
        <div class="journey-hud" id="journeyHud" data-mode="${modeKeyOf(model[0])}" role="status">${hudHtml(model[0])}</div>
        <div class="journey-loading" id="journeyLoading"><span class="journey-spinner" aria-hidden="true"></span><span>در حال آماده‌سازی صحنهٔ سه‌بعدی…</span></div>
      </div>
      <aside class="journey-side" id="journeySide" aria-live="polite">${sideHtml(model[0])}</aside>
    </div>
  </section>`
}

const MOTION_KEY = 'metalino.journey.motion'

function motionPreferred () {
  try { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return true }
}

export function mountOrderJourney (host, rows = [], options = {}) {
  if (!host) return () => {}
  const model = journeyModel(rows, options)
  if (!model.length || !host.querySelector('#journeyCanvas')) return () => {}
  const canvasHost = host.querySelector('#journeyCanvas')
  const labelsEl = host.querySelector('#journeyLabels')
  const loadingEl = host.querySelector('#journeyLoading')
  const sideEl = host.querySelector('#journeySide')
  const stageEl = host.querySelector('#journeyStage')
  const hudEl = host.querySelector('#journeyHud')
  const select = host.querySelector('#journeyOrderSelect')
  const motionBtn = host.querySelector('#journeyMotion')
  const detailBtn = host.querySelector('#journeyDetail')

  let index = 0
  let viewer = null
  let disposed = false
  let paused = !motionPreferred() || localStorage.getItem(MOTION_KEY) === '0'
  let importFailed = false

  const setMotionLabel = () => {
    if (!motionBtn) return
    motionBtn.textContent = paused ? 'پخش انیمیشن' : 'توقف انیمیشن'
    motionBtn.setAttribute('aria-pressed', paused ? 'true' : 'false')
  }
  setMotionLabel()

  const bindSteps = () => {
    sideEl?.querySelectorAll('[data-station]').forEach(button => {
      button.addEventListener('click', () => {
        const target = Number(button.dataset.station)
        const focus = sideEl.querySelector('#journeyFocus')
        if (focus) focus.innerHTML = focusHtml(model[index], target)
        viewer?.focus(target)
      })
    })
  }
  const syncMode = () => {
    const key = modeKeyOf(model[index])
    host.dataset.mode = key
    if (stageEl) stageEl.dataset.mode = key
    if (hudEl) { hudEl.dataset.mode = key; hudEl.innerHTML = hudHtml(model[index]) }
  }
  const renderSide = () => {
    if (!sideEl) return
    syncMode()
    sideEl.innerHTML = sideHtml(model[index])
    bindSteps()
  }
  bindSteps()
  syncMode()

  if (select) {
    select.addEventListener('change', () => {
      const next = Number(select.value)
      if (!Number.isInteger(next) || !model[next]) return
      index = next
      renderSide()
      if (viewer) viewer.setOrder(model[index])
    })
  }
  if (detailBtn) {
    detailBtn.addEventListener('click', () => { if (model[index]?.id) options.onDetail?.(model[index].id) })
  }
  if (motionBtn) {
    motionBtn.addEventListener('click', () => {
      paused = !paused
      localStorage.setItem(MOTION_KEY, paused ? '0' : '1')
      setMotionLabel()
      viewer?.setPaused(paused)
    })
  }

  const onSelect = station => {
    const focus = sideEl?.querySelector('#journeyFocus')
    if (focus) focus.innerHTML = focusHtml(model[index], station)
  }

  import('./modules/orderJourneyViewer.js')
    .then(({ createJourneyStage }) => {
      if (disposed) return
      viewer = createJourneyStage(canvasHost, {
        labelsEl,
        theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
        reduced: false,
        onSelect
      })
      viewer.setOrder(model[index], { instant: true })
      viewer.setPaused(paused)
      host.dataset.stage = 'ready'
      loadingEl?.remove()
    })
    .catch(error => {
      importFailed = true
      host.dataset.stage = 'failed'
      console.warn('Order journey 3D unavailable:', error?.message || error)
      if (loadingEl) {
        loadingEl.className = 'journey-fallback'
        loadingEl.innerHTML = `<p>نمایش سه‌بعدی روی این دستگاه بارگذاری نشد؛ مسیر همان سفارش به‌صورت خطی نمایش داده می‌شود.</p>${fallbackStripHtml(model[index])}`
      }
    })

  return () => {
    disposed = true
    viewer?.dispose()
    viewer = null
    if (importFailed) { /* fallback text lives with the replaced DOM */ }
  }
}
