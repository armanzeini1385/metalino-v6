// نمودارهای SVG بومی متالینو — الگو: کیوان (محور، شبکه، گرادیان، راهنما، جدول عددی)
// هیچ داده‌ای اینجا ساخته نمی‌شود؛ همهٔ مقادیر از فراخواننده (دادهٔ واقعی سامانه) می‌آید.

const faDigit = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])

const shortNumber = (v, format) => {
  if (typeof format === 'function') return format(v)
  const n = Number(v) || 0
  const abs = Math.abs(n)
  if (abs >= 1e9) return `${faDigit((n / 1e9).toFixed(abs >= 1e10 ? 0 : 1))} میلیارد`
  if (abs >= 1e6) return `${faDigit((n / 1e6).toFixed(abs >= 1e7 ? 0 : 1))} میلیون`
  if (abs >= 1e3) return `${faDigit(Math.round(n / 1e3))} هزار`
  return faDigit(Math.round(n))
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// نزدیک‌ترین عدد «زیبا» برای برچسب محور
function niceScale(max, ticks = 4) {
  const top = Math.max(Number(max) || 0, 1)
  const raw = top / ticks
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s * ticks >= top) || mag * 10
  return { step, top: step * ticks }
}

const PALETTE = {
  primary: 'var(--brand-primary)',
  accent: 'var(--brand-accent)',
  teal: '#1f8a70',
  amber: '#c97a13',
  coral: '#c0453c',
  slate: '#5b6b74'
}

let uid = 0
const nextId = prefix => `${prefix}-${(++uid).toString(36)}`

// پهنای بوم نمودار به تعداد داده‌ها بسته می‌شود؛ کشیدن یک میله روی بومِ عریض، نمودار را خالی و بلند می‌کند.
const plotWidth = (count, perItem, max, min) => Math.round(Math.max(min, Math.min(max, count * perItem)))

/** قاب مشترک همهٔ نمودارها: سرصفحه، نشان، بدنه، راهنما */
export function chartCard({ title, hint = '', badge = '', body = '', legend = '', footer = '', tone = 'neutral' }) {
  const legendHtml = legend ? `<div class="ch-legend">${legend.map(item => `<span class="ch-legend-item"><i style="background:${item.color}"></i>${esc(item.label)}${item.value != null ? `<b>${esc(item.value)}</b>` : ''}</span>`).join('')}</div>` : ''
  const badgeHtml = badge ? `<span class="ch-badge" data-tone="${esc(tone)}">${esc(badge)}</span>` : ''
  return `<figure class="ch-card"><figcaption class="ch-head"><span class="ch-title">${esc(title)}</span>${badgeHtml}</figcaption>${hint ? `<p class="ch-hint">${esc(hint)}</p>` : ''}<div class="ch-body">${body}</div>${legendHtml}${footer ? `<div class="ch-foot">${footer}</div>` : ''}</figure>`
}

/**
 * نمودار سطحی/خطی با محورهای واقعی
 * series: [{ label, color, points: [{ x: 'فروردین', y: 123 }] }]
 */
export function areaChart({ series = [], height = 220, width = 900, format, area = true, dots = true, yTicks = 4, emptyText = 'داده‌ای برای نمایش این نمودار ثبت نشده است.' }) {
  const sets = (Array.isArray(series) ? series : []).filter(s => Array.isArray(s.points) && s.points.length)
  if (!sets.length) return `<p class="ch-empty">${esc(emptyText)}</p>`
  const id = nextId('ch-area')
  const labels = sets[0].points.map(p => p.x)
  const w = plotWidth(labels.length, 74, width, 460), h = height, padL = 54, padR = 12, padT = 14, padB = 30
  const max = Math.max(...sets.flatMap(s => s.points.map(p => Number(p.y) || 0)), 0)
  const { step, top } = niceScale(max, yTicks)
  const innerW = w - padL - padR, innerH = h - padT - padB
  const xAt = i => padL + (labels.length === 1 ? innerW / 2 : (i * innerW) / (labels.length - 1))
  const yAt = v => padT + innerH - ((Number(v) || 0) / top) * innerH
  const grid = Array.from({ length: yTicks + 1 }, (_, i) => {
    const value = step * i, y = yAt(value)
    return `<line class="ch-grid" x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}"/><text class="ch-tick" x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${esc(shortNumber(value, format))}</text>`
  }).join('')
  const every = Math.max(1, Math.ceil(labels.length / 7))
  const xLabels = labels.map((label, i) => (i % every === 0 || i === labels.length - 1) ? `<text class="ch-tick" x="${xAt(i).toFixed(1)}" y="${h - 10}" text-anchor="middle">${esc(label)}</text>` : '').join('')
  const paths = sets.map((s, si) => {
    const line = s.points.map((p, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)} ${yAt(p.y).toFixed(1)}`).join(' ')
    const fill = area ? `<path class="ch-fill" d="${line} L${xAt(s.points.length - 1).toFixed(1)} ${padT + innerH} L${xAt(0).toFixed(1)} ${padT + innerH} Z" fill="url(#${id}-g${si})"/>` : ''
    const dotsHtml = dots && s.points.length <= 14 ? s.points.map((p, i) => `<circle class="ch-dot" cx="${xAt(i).toFixed(1)}" cy="${yAt(p.y).toFixed(1)}" r="3" tabindex="0"><title>${esc(`${p.x}: ${format ? format(p.y) : p.y}`)}</title></circle>`).join('') : ''
    const color = s.color || (si ? PALETTE.accent : PALETTE.primary)
    return `<g class="ch-series" style="--ch-stroke:${color}">${fill}<path class="ch-line" d="${line}" fill="none"/>${dotsHtml}</g>`
  }).join('')
  const grads = sets.map((s, si) => `<linearGradient id="${id}-g${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${s.color || (si ? PALETTE.accent : PALETTE.primary)}" stop-opacity=".32"/><stop offset="100%" stop-color="${s.color || (si ? PALETTE.accent : PALETTE.primary)}" stop-opacity="0"/></linearGradient>`).join('')
  return `<div class="ch-plot" dir="ltr"><svg class="ch-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(sets.map(s => s.label).join(' و '))}"><defs>${grads}</defs>${grid}<line class="ch-axis" x1="${padL}" y1="${padT + innerH}" x2="${w - padR}" y2="${padT + innerH}"/><line class="ch-axis" x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + innerH}"/>${paths}${xLabels}</svg></div>`
}

// برچسب محور میله‌ای را بر اساس پهنای واقعی هر خانه می‌شکند تا برچسب‌ها روی هم نیفتند
function wrapLabel(label, maxChars, maxLines = 3) {
  const text = String(label ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return ['']
  const limit = Math.max(4, Math.floor(maxChars))
  const words = []
  for (const word of text.split(' ')) {
    if (word.length <= limit) { words.push(word); continue }
    for (let i = 0; i < word.length; i += limit) words.push(word.slice(i, i + limit))
  }
  const lines = []
  let current = ''
  let clipped = false
  for (let wi = 0; wi < words.length; wi++) {
    const word = words[wi]
    const candidate = current ? current + ' ' + word : word
    if (candidate.length <= limit) { current = candidate; continue }
    if (current) lines.push(current)
    current = word
    if (lines.length >= maxLines) { clipped = true; break }
  }
  if (!clipped && current) {
    if (lines.length < maxLines) lines.push(current)
    else clipped = true
  }
  const out = lines.slice(0, maxLines)
  if (!out.length) out.push(text.slice(0, limit))
  if (clipped || out.join(' ').length < text.length) {
    const last = out[out.length - 1]
    out[out.length - 1] = (last.length >= limit ? last.slice(0, Math.max(1, limit - 1)) : last) + '…'
  }
  return out
}

/** نمودار میله‌ای گروهی با محور و شبکه */
export function barChart({ groups = [], series = [], height = 220, width = 760, format, yTicks = 4, emptyText = 'داده‌ای برای این نمودار ثبت نشده است.' }) {
  const rows = (Array.isArray(groups) ? groups : []).filter(g => Array.isArray(g.values) && g.values.length)
  if (!rows.length || !series.length) return `<p class="ch-empty">${esc(emptyText)}</p>`
  const w = plotWidth(rows.length * series.length, 116, width, 520), h = height, padL = 54, padR = 12, padT = 14
  const innerW = w - padL - padR
  const slot = innerW / rows.length
  const charW = 6.4
  const maxChars = Math.max(4, Math.floor((slot - 10) / charW))
  const wrapped = rows.map(g => wrapLabel(g.label, Math.min(maxChars, 22), 3))
  const maxLines = Math.max(1, ...wrapped.map(lines => lines.length))
  const padB = Math.max(30, 16 + maxLines * 13)
  const innerH = h - padT - padB
  const max = Math.max(...rows.flatMap(g => g.values.map(v => Number(v.y) || 0)), 0)
  const { step, top } = niceScale(max, yTicks)
  const barW = Math.max(6, Math.min(26, (slot * 0.7) / series.length))
  const yAt = v => padT + innerH - ((Number(v) || 0) / top) * innerH
  const grid = Array.from({ length: yTicks + 1 }, (_, i) => {
    const value = step * i, y = yAt(value)
    return `<line class="ch-grid" x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}"/><text class="ch-tick" x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${esc(shortNumber(value, format))}</text>`
  }).join('')
  const bars = rows.map((g, gi) => {
    const cx = padL + slot * gi + slot / 2
    const groupX = cx - (series.length * barW + (series.length - 1) * 4) / 2
    const rects = series.map((s, si) => {
      const point = g.values.find(v => v.key === s.key) || { y: 0 }
      const y = yAt(point.y), barH = Math.max(1, padT + innerH - y)
      const tip = `${s.label ? s.label + ': ' : ''}${g.label} — ${format ? format(point.y) : point.y}`
      return `<rect class="ch-bar" x="${(groupX + si * (barW + 4)).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="${s.color}" tabindex="0"><title>${esc(tip)}</title></rect>`
    }).join('')
    const topY = h - padB + 16
    const tspans = wrapped[gi].map((line, li) => `<tspan x="${cx.toFixed(1)}" dy="${li === 0 ? 0 : 13}">${esc(line)}</tspan>`).join('')
    const label = `<text class="ch-tick ch-xlabel" x="${cx.toFixed(1)}" y="${topY}" text-anchor="middle">${tspans}</text>`
    return rects + label
  }).join('')
  return `<div class="ch-plot" dir="ltr"><svg class="ch-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"><line class="ch-axis" x1="${padL}" y1="${padT + innerH}" x2="${w - padR}" y2="${padT + innerH}"/><line class="ch-axis" x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + innerH}"/>${grid}${bars}</svg></div>`
}

/** دونات توزیع با راهنمای متنی */
export function donutChart({ slices = [], size = 150, thickness = 22, centerValue = '', centerLabel = '' }) {
  const items = (slices || []).filter(s => Number(s.value) > 0)
  const total = items.reduce((sum, s) => sum + Number(s.value), 0)
  if (!total) return `<p class="ch-empty">موردی برای نمایش توزیع وجود ندارد.</p>`
  const r = size / 2 - thickness / 2, c = 2 * Math.PI * r
  let offset = 0
  const arcs = items.map(s => {
    const share = Number(s.value) / total, len = share * c
    const seg = `<circle class="ch-slice" cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(1)}" fill="none" stroke="${s.color}" stroke-width="${thickness}" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="butt"/>`
    offset += len
    return seg
  }).join('')
  return `<div class="ch-donut" dir="ltr"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img"><g transform="rotate(-90 ${size / 2} ${size / 2})">${arcs}</g><text class="ch-donut-value" x="50%" y="48%" text-anchor="middle">${esc(centerValue || faDigit(total))}</text><text class="ch-donut-label" x="50%" y="63%" text-anchor="middle">${esc(centerLabel || 'مجموع')}</text></svg></div>`
}

/** حلقهٔ درصدی (پیشرفت/سهم) */
export function progressRing({ pct = 0, label = '', sub = '', color = PALETTE.primary, size = 92 }) {
  const value = Math.max(0, Math.min(100, Number(pct) || 0))
  const r = size / 2 - 8, c = 2 * Math.PI * r
  return `<div class="ch-ring" dir="ltr"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--ch-track)" stroke-width="9"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c - (value / 100) * c).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/><text class="ch-ring-value" x="50%" y="52%" text-anchor="middle">${faDigit(Math.round(value))}٪</text></svg>${label ? `<div class="ch-ring-copy"><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>` : ''}</div>`
}

/** میله‌های مقایسهٔ افقی (سهم هر ردیف از کل) */
export function compareBars({ rows = [], format, emptyText = 'موردی برای مقایسه وجود ندارد.' }) {
  const items = (rows || []).filter(r => Number(r.value) > 0)
  if (!items.length) return `<p class="ch-empty">${esc(emptyText)}</p>`
  const max = Math.max(...items.map(r => Number(r.value)), 1)
  return `<ul class="ch-compare">${items.map(r => `<li class="ch-compare-row"><span class="ch-compare-label">${esc(r.label)}</span><span class="ch-compare-track"><i style="width:${((Number(r.value) / max) * 100).toFixed(1)}%;background:${r.color || 'var(--brand-primary)'}"></i></span><span class="ch-compare-value">${esc(shortNumber(r.value, format))}</span></li>`).join('')}</ul>`
}

/** نمودار ریز کنار عدد (KPI) */
export function sparkline({ values = [], color = PALETTE.primary, width = 110, height = 30 }) {
  const nums = (values || []).map(v => Number(v) || 0)
  if (nums.length < 2) return ''
  const max = Math.max(...nums), min = Math.min(...nums), span = max - min || 1
  const pts = nums.map((v, i) => [ (i * width) / (nums.length - 1), height - ((v - min) / span) * (height - 4) - 2 ])
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
  return `<span class="ch-spark" dir="ltr"><svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true"><path d="${line} L${width} ${height} L0 ${height} Z" fill="${color}" fill-opacity=".14" stroke="none"/><path d="${line}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg></span>`
}

/** جدول عددی خلاصه با جمع‌های ستونی */
export function numberTable({ columns = [], rows = [], totals = null, caption = '' }) {
  if (!rows.length) return `<p class="ch-empty">ردیفی برای این جدول وجود ندارد.</p>`
  const head = columns.map(c => `<th${c.numeric ? ' class="ch-num"' : ''}>${esc(c.label)}</th>`).join('')
  const body = rows.map(r => `<tr>${columns.map(c => `<td${c.numeric ? ' class="ch-num"' : ''}>${c.render ? c.render(r) : esc(r[c.key])}</td>`).join('')}</tr>`).join('')
  const foot = totals ? `<tfoot><tr>${columns.map(c => `<td${c.numeric ? ' class="ch-num"' : ''}>${c.key === columns[0].key ? `<b>${esc(totals.label || 'جمع')}</b>` : (totals[c.key] ?? '')}</td>`).join('')}</tr></tfoot>` : ''
  return `<div class="ch-table-wrap"><table class="ch-table">${caption ? `<caption>${esc(caption)}</caption>` : ''}<thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div>`
}

export const chartPalette = PALETTE
export const chartDigits = faDigit
