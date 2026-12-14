// نوار میان‌بر شناور پایین صفحه در موبایل با هفت ظاهر قابل انتخاب؛ پیش‌فرض «گوی مایع».
import { routeAvailable } from './routes.js'

const ACTIVE_ALIASES = {
  products: ['products', 'market', 'favorites'],
  orders: ['orders'],
  customer: ['customer'],
  vendor: ['vendor', 'vendorOnboarding'],
  inventory: ['inventory', 'ads'],
  operations: ['operations', 'staff'],
  preinvoice: ['preinvoice'],
  crm: ['crm'],
  tickets: ['tickets'],
  admin: ['admin', 'users', 'finance', 'contactRequests'],
  control: ['control']
}

export const DOCK_STYLES = [
  { id: 'n1', name: 'شیشهٔ تاریک', hint: 'شیشهٔ مات تیره با دکمهٔ میانی طلایی' },
  { id: 'n2', name: 'کرم روشن', hint: 'نوار روشن با زبانهٔ سبز برای بخش فعال' },
  { id: 'n3', name: 'نئون', hint: 'نوار تمام‌عرض تیره با هالهٔ نئونی' },
  { id: 'n4', name: 'جایگاه‌دار', hint: 'نوار سبز تیره با جایگاه لغزان زیر دکمهٔ فعال' },
  { id: 'n5', name: 'کپسول', hint: 'نوار سبز با کپسول طلایی برای متال بات' },
  { id: 'n6', name: 'گوی مایع', hint: 'پیش‌فرض — حباب طلایی لغزان و گوی مایع برای متال بات' },
  { id: 'n7', name: 'داک دونیمه', hint: 'دو نیمهٔ جدا با گوی طلایی شناور در میانه' }
]
export const DEFAULT_DOCK_STYLE = 'n6'

export function normalizeDockStyle(value) {
  return DOCK_STYLES.some(s => s.id === value) ? value : DEFAULT_DOCK_STYLE
}

export function dockStyleLabel(value) {
  return DOCK_STYLES.find(s => s.id === normalizeDockStyle(value)).name
}

export function dockStylePickerHtml(active) {
  const current = normalizeDockStyle(active)
  return `<div class="dock-style-grid" role="radiogroup" aria-label="ظاهر نوار میان‌بر پایین صفحه">${DOCK_STYLES.map(s => {
    const on = s.id === current
    return `<button type="button" role="radio" aria-checked="${on}" class="dock-style-opt${on ? ' is-active' : ''}" data-dock-style-opt="${s.id}" onclick="app.setDockStyle('${s.id}')"><span class="dso-preview dso-${s.id}" aria-hidden="true"><i></i><i></i><i class="dso-mid"></i><i></i><i></i></span><span class="dso-text"><b>${s.name}</b><small>${s.hint}</small></span><span class="dso-check" aria-hidden="true">${on ? '✓' : ''}</span></button>`
  }).join('')}</div>`
}

const faNum = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])

function dockCandidates({ role = 'guest', user = null, counts = {} } = {}) {
  const market = { key: 'products', label: 'فروشگاه', glyph: 'store', action: "app.go('products')" }
  const orders = { key: 'orders', label: 'سفارش‌ها', glyph: 'truck', action: "app.go('orders')", badge: Number(counts.orders) || 0 }
  const assistant = { key: 'ai', label: 'متال بات', glyph: 'bot', action: 'app.dockAssistant()', assistant: true }
  if (!user) return [
    { key: 'home', label: 'خانه', glyph: 'home', action: "app.go('home')" },
    market,
    assistant,
    { key: 'rfq', label: 'استعلام', glyph: 'searchPlus', action: "app.go('rfq')" },
    { key: 'signup', label: 'ثبت‌نام', glyph: 'userPlus', action: "app.go('signup')" }
  ]
  if (role === 'super_admin') return [
    { key: 'control', label: 'کنترل', glyph: 'gear', action: "app.go('control')" },
    { key: 'admin', label: 'مدیریت', glyph: 'shield', action: "app.go('admin')" },
    assistant,
    { key: 'operations', label: 'عملیات', glyph: 'factory', action: "app.go('operations')" },
    market
  ]
  if (role === 'admin') return [
    { key: 'admin', label: 'مدیریت', glyph: 'shield', action: "app.go('admin')" },
    { key: 'operations', label: 'عملیات', glyph: 'factory', action: "app.go('operations')" },
    assistant,
    orders,
    market
  ]
  if (['operations', 'support', 'qc'].includes(role)) {
    const items = [{ key: 'operations', label: 'عملیات', glyph: 'factory', action: "app.go('operations')" }, orders]
    if (role !== 'qc') items.push({ key: 'tickets', label: 'پشتیبانی', glyph: 'users', action: "app.go('tickets')" })
    return role === 'qc' ? [...items, assistant, market] : [items[0], items[1], assistant, items[2], market]
  }
  if (['marketer', 'sales_agent', 'sales_manager'].includes(role)) {
    const preinvoice = { key: 'preinvoice', label: 'پیش‌فاکتور', glyph: 'scale', action: "app.go('preinvoice')" }
    const crm = { key: 'crm', label: 'مشتریان', glyph: 'users', action: "app.go('crm')" }
    return role === 'marketer' ? [crm, preinvoice, assistant, orders, market] : [preinvoice, crm, assistant, orders, market]
  }
  if (role === 'finance_agent') return [
    { key: 'preinvoice', label: 'پیش‌فاکتور', glyph: 'scale', action: "app.go('preinvoice')" },
    orders,
    assistant,
    market,
    { key: 'settings', label: 'تنظیمات', glyph: 'gear', action: "app.go('settings')" }
  ]
  if (role === 'warehouse_agent') return [
    { key: 'orders', label: 'سفارش‌ها', glyph: 'truck', action: "app.go('orders')", badge: Number(counts.orders) || 0 },
    assistant,
    market,
    { key: 'settings', label: 'تنظیمات', glyph: 'gear', action: "app.go('settings')" }
  ]
  if (role === 'office_agent') return [
    { key: 'preinvoice', label: 'پیش‌فاکتور', glyph: 'scale', action: "app.go('preinvoice')" },
    orders,
    assistant,
    market,
    { key: 'settings', label: 'تنظیمات', glyph: 'gear', action: "app.go('settings')" }
  ]
  if (['tech_manager', 'tech_support'].includes(role)) return [
    { key: 'settings', label: 'تنظیمات', glyph: 'gear', action: "app.go('settings')" },
    assistant,
    market
  ]
  if (String(role).startsWith('vendor')) return [
    { key: 'vendor', label: 'فروشگاه', glyph: 'factory', action: "app.go('vendor')" },
    { key: 'inventory', label: 'کالاها', glyph: 'box', action: "app.go('inventory')" },
    assistant,
    orders,
    market
  ]
  if (role === 'customer') return [
    market,
    orders,
    assistant,
    { key: 'rfq', label: 'استعلام', glyph: 'searchPlus', action: "app.go('rfq')", badge: Number(counts.rfq) || 0 },
    { key: 'customer', label: 'پنل من', glyph: 'user', action: "app.go('customer')" }
  ]
  return [market, assistant, { key: 'login', label: 'ورود', glyph: 'user', action: "app.go('login')" }]
}

function isActive(key, view) {
  const alias = ACTIVE_ALIASES[key]
  if (!alias) return view === key
  return alias.includes(view)
}

export function dockItems(context = {}) {
  return dockCandidates(context).filter(item => !context.user || routeAvailable(item.key, context))
}

function dockButton(item, view, icon, style) {
  const active = isActive(item.key, view)
  const center = !!item.assistant
  const badge = item.badge > 0 ? `<span class="md-badge" aria-label="${faNum(item.badge)} مورد منتظر اقدام">${faNum(item.badge)}</span>` : ''
  const glyph = icon(item.glyph)
  let iconHtml
  if (style === 'n6' && center) iconHtml = `<span class="ni-icon orb-slot"><span class="orb6"><i class="liq a"></i><i class="liq b"></i><i class="liq c"></i>${glyph}</span>${badge}</span>`
  else if (style === 'n7' && center) iconHtml = `<span class="ni-icon orb7"><span class="orb7-orbit"><i></i></span>${glyph}${badge}</span>`
  else iconHtml = `<span class="ni-icon">${glyph}${badge}</span>`
  const cls = ['md-item', 'nav-item', center ? 'center md-item--assistant' : '', active ? 'is-active active' : ''].filter(Boolean).join(' ')
  return `<button type="button" class="${cls}" onclick="${item.action}" aria-label="${item.label}" ${active ? 'aria-current="page"' : ''}>${iconHtml}<span class="ni-label">${item.label}</span></button>`
}

export function mobileDockHtml({ role = 'guest', user = null, counts = {}, workspaces = [], flags = {}, view = '', icon = () => '', style = DEFAULT_DOCK_STYLE } = {}) {
  const items = dockItems({ role, user, counts, workspaces, flags })
  if (!items.length) return ''
  const skin = normalizeDockStyle(style)
  let body
  if (skin === 'n7') {
    const mid = items.findIndex(item => item.assistant)
    if (mid < 1 || mid > items.length - 2) {
      body = items.map(item => dockButton(item, view, icon, skin)).join('')
    } else {
      const head = items.slice(0, mid).map(item => dockButton(item, view, icon, skin)).join('')
      const center = dockButton(items[mid], view, icon, skin)
      const tail = items.slice(mid + 1).map(item => dockButton(item, view, icon, skin)).join('')
      body = `<div class="pod">${head}</div>${center}<div class="pod">${tail}</div>`
    }
  } else {
    const lead = skin === 'n4' ? '<span class="blob" aria-hidden="true"></span>' : skin === 'n6' ? '<span class="pill-trail" aria-hidden="true"></span><span class="pill" aria-hidden="true"></span>' : ''
    body = lead + items.map(item => dockButton(item, view, icon, skin)).join('')
  }
  return `<nav class="mobile-dock" data-dock-style="${skin}" aria-label="میان‌برهای سریع">${body}</nav>`
}

let lastPillX = null

function moveBlob(nav) {
  const blob = nav.querySelector('.blob')
  if (!blob) return
  const act = nav.querySelector('.nav-item.is-active')
  if (!act || act.classList.contains('center')) { blob.style.opacity = '0'; return }
  blob.style.opacity = '1'
  blob.style.transform = `translateX(${act.offsetLeft + act.offsetWidth / 2 - 21}px)`
}

function movePill(nav, animate) {
  const pill = nav.querySelector('.pill')
  const trail = nav.querySelector('.pill-trail')
  if (!pill || !trail) return
  const act = nav.querySelector('.nav-item.is-active')
  if (!act) {
    pill.style.opacity = '0'
    trail.style.opacity = '0'
    return
  }
  const x = act.offsetLeft + act.offsetWidth / 2
  const hidden = act.classList.contains('center')
  const prev = lastPillX
  lastPillX = x
  pill.style.opacity = hidden ? '0' : '1'
  trail.style.opacity = hidden ? '0' : '1'
  const end = `translateX(${x}px) translateX(-50%)`
  trail.style.transform = end
  pill.style.transform = end
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  if (animate && !hidden && prev != null && prev !== x && !reduce && typeof pill.animate === 'function') {
    const from = `translateX(${prev}px) translateX(-50%)`
    const mid = `translateX(${(prev + x) / 2}px) translateX(-50%)`
    const near = `translateX(${x}px) translateX(-50%)`
    pill.animate([
      { transform: from },
      { transform: `${mid} scale(1.34,.82)`, offset: 0.45 },
      { transform: `${near} scale(.95,1.05)`, offset: 0.8 },
      { transform: end }
    ], { duration: 520, easing: 'cubic-bezier(.3,.95,.3,1)' })
  }
}

export function syncDockVisual(root = typeof document !== 'undefined' ? document : null) {
  if (!root) return
  root.querySelectorAll('.mobile-dock').forEach(nav => {
    if (!nav.offsetWidth) return
    const style = nav.getAttribute('data-dock-style')
    if (style === 'n4') moveBlob(nav)
    else if (style === 'n6') movePill(nav, true)
  })
}

if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => syncDockVisual())
}
