import { journeyModel, orderJourneyBlock } from './orderJourney.js'

const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]))
const demoUrl = () => new URL('demos/order/index.html?embed=1', document.baseURI).href

const STAGE_BY_STATUS = { pending: 0, confirmed: 1, quality_check: 3, loading: 4, shipped: 5, delivered: 5, cancelled: 0 }
const TONE_BY_STATUS = { pending: 'st-review', confirmed: 'st-review', quality_check: 'st-prod', loading: 'st-load', shipped: 'st-load', delivered: 'st-done', cancelled: 'st-cancel' }

function faDate (value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  try { return date.toLocaleString('fa-IR') } catch { return '' }
}

function payloadFor (row, model, options) {
  const money = options.money || (value => String(value))
  const unitName = options.unitName || (unit => unit || '')
  const items = Array.isArray(row?.ls_order_items) ? row.ls_order_items : []
  const history = Array.isArray(row?.ls_order_status_history) ? row.ls_order_status_history : []
  const eventAt = status => {
    const events = history
      .filter(event => event && event.status === status && event.created_at)
      .slice()
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    return events.length ? faDate(events[events.length - 1].created_at) : ''
  }
  const lines = items.map(item => {
    const product = Array.isArray(item.ls_products) ? item.ls_products[0] : item.ls_products
    const qty = Number(item.quantity)
    const rate = Number(item.unit_price)
    return {
      name: product?.name || 'قلم کالا',
      sub: product?.specification || '',
      qty: Number.isFinite(qty) ? qty : '',
      unit: unitName(item.unit),
      rateText: Number.isFinite(rate) && rate > 0 ? money(rate) : '—',
      amountText: Number.isFinite(qty) && Number.isFinite(rate) && rate > 0 ? money(qty * rate) : '—'
    }
  })
  const names = items
    .map(item => (Array.isArray(item.ls_products) ? item.ls_products[0] : item.ls_products)?.name)
    .filter(Boolean)
  const summary = items.length
    ? items.slice(0, 4).map(item => {
      const product = Array.isArray(item.ls_products) ? item.ls_products[0] : item.ls_products
      return `${product?.name || 'قلم کالا'} ${item.quantity ?? ''} ${unitName(item.unit)}`.trim()
    }).join(' · ')
    : '—'
  const stationTimes = [
    eventAt('pending'),
    eventAt('confirmed'),
    '',
    eventAt('quality_check'),
    eventAt('loading'),
    eventAt('shipped') || eventAt('delivered')
  ]
  return {
    code: model.label,
    statusLabel: model.statusText,
    tone: TONE_BY_STATUS[model.status] || 'st-review',
    stage: STAGE_BY_STATUS[model.status] ?? 0,
    percent: model.percent,
    sub: `${model.vendorText} · ${model.cityText}`,
    createdText: model.createdText,
    vendorText: model.vendorText,
    cityText: model.cityText,
    etaText: model.etaText,
    totalText: model.amountText,
    summary,
    chips: names.slice(0, 4),
    stationTimes,
    lines
  }
}

export function orderRailBlock (rows = [], options = {}) {
  const models = journeyModel(rows, options)
  if (!models.length) return orderJourneyBlock(rows, options)
  const selects = models.length > 1
    ? `<label class="rail-pick"><span>انتخاب سفارش</span><select id="railOrderSelect">${models.map((model, index) => `<option value="${index}" ${index === 0 ? 'selected' : ''}>${esc(model.label)} · ${esc(model.statusText)}</option>`).join('')}</select></label>`
    : ''
  return `<section class="rail-panel" id="orderRailRoot" dir="rtl" aria-label="مسیر سفارش روی ریل کارخانه">
    <div class="rail-head">
      <div>
        <span class="ml-eyebrow">اتاق فرمان تحویل</span>
        <h2>مسیر سفارش روی ریل کارخانه</h2>
        <p>هر ایستگاه این ریل از وضعیت ثبت‌شدهٔ همان سفارش تغذیه می‌شود؛ برای مرور مسیر، روی ایستگاه‌ها بزنید.</p>
      </div>
      <div class="rail-tools">
        ${selects}
        <button type="button" class="journey-btn journey-btn--primary" id="railDetail">جزئیات سفارش</button>
      </div>
    </div>
    <div class="rail-frame demo-frame demo-frame--order">
      <div class="rail-loading" id="railLoading">در حال آماده‌سازی صحنهٔ سه‌بعدی…</div>
      <iframe src="${demoUrl()}" title="مسیر سه‌بعدی سفارش و ایستگاه‌های تحویل" loading="lazy" scrolling="no"></iframe>
    </div>
  </section>`
}

export function mountOrderRail (host, rows = [], options = {}, hooks = {}) {
  if (!host) return () => {}
  const models = journeyModel(rows, options)
  if (!models.length) return () => {}
  const frame = host.querySelector('iframe')
  const select = host.querySelector('#railOrderSelect')
  const detail = host.querySelector('#railDetail')
  const loading = host.querySelector('#railLoading')
  let index = 0
  let ready = false

  const send = () => {
    if (!ready || !frame || !frame.contentWindow) return
    const payload = payloadFor(rows[index], models[index], options)
    frame.contentWindow.postMessage({ type: 'metalino-order', order: payload }, '*')
  }

  const onMessage = event => {
    if (!frame || event.source !== frame.contentWindow) return
    const data = event.data || {}
    if (data.type === 'metalino-order-ready') {
      ready = true
      if (loading) loading.hidden = true
      send()
    }
    if (data.type === 'metalino-order-height') {
      const height = Math.max(760, Math.min(3400, Number(data.height) || 0))
      frame.style.height = `${height}px`
    }
  }

  const onSelect = () => {
    index = Math.max(0, Math.min(models.length - 1, Number(select.value) || 0))
    send()
  }

  const onDetail = () => {
    if (typeof hooks.onDetail === 'function' && models[index]?.id) hooks.onDetail(models[index].id)
  }

  window.addEventListener('message', onMessage)
  if (select) select.addEventListener('change', onSelect)
  if (detail) detail.addEventListener('click', onDetail)
  return () => {
    window.removeEventListener('message', onMessage)
    if (select) select.removeEventListener('change', onSelect)
    if (detail) detail.removeEventListener('click', onDetail)
    host.innerHTML = ''
  }
}
