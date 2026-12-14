// نوار میانبر شناور پایین صفحه در موبایل، با الگوی داک iOS و دستیار ثابت.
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

const faNum = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])

function dockCandidates({ role = 'guest', user = null, counts = {} } = {}) {
  const market = { key: 'products', label: 'بازار', glyph: 'box', action: "app.go('products')" }
  const orders = { key: 'orders', label: 'سفارش‌ها', glyph: 'truck', action: "app.go('orders')", badge: Number(counts.orders) || 0 }
  const assistant = { key: 'ai', label: 'دستیار', glyph: 'spark', action: 'app.dockAssistant()', assistant: true }
  if (!user) return [market, { key: 'search', label: 'جست‌وجو', glyph: 'search', action: 'app.focusSearch()' }, assistant, { key: 'login', label: 'ورود', glyph: 'user', action: "app.go('login')" }]
  if (role === 'super_admin') return [
    { key: 'control', label: 'کنترل', glyph: 'gear', action: "app.go('control')" },
    { key: 'admin', label: 'مدیریت', glyph: 'shield', action: "app.go('admin')" },
    { key: 'operations', label: 'عملیات', glyph: 'factory', action: "app.go('operations')" },
    assistant,
    market
  ]
  if (role === 'admin') return [
    { key: 'admin', label: 'مدیریت', glyph: 'shield', action: "app.go('admin')" },
    { key: 'operations', label: 'عملیات', glyph: 'factory', action: "app.go('operations')" },
    orders,
    assistant,
    market
  ]
  if (['operations', 'support', 'qc'].includes(role)) {
    const items = [{ key: 'operations', label: 'عملیات', glyph: 'factory', action: "app.go('operations')" }, orders, assistant]
    if (role !== 'qc') items.push({ key: 'tickets', label: 'پشتیبانی', glyph: 'users', action: "app.go('tickets')" })
    items.push(market)
    return items.slice(0, 5)
  }
  if (['marketer', 'sales_agent', 'sales_manager'].includes(role)) {
    const preinvoice = { key: 'preinvoice', label: 'پیش‌فاکتور', glyph: 'scale', action: "app.go('preinvoice')" }
    const crm = { key: 'crm', label: 'مشتریان', glyph: 'users', action: "app.go('crm')" }
    return role === 'marketer' ? [crm, preinvoice, orders, assistant, market] : [preinvoice, crm, orders, assistant, market]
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
    orders,
    assistant,
    market
  ]
  if (role === 'customer') return [
    market,
    { key: 'rfq', label: 'استعلام', glyph: 'scale', action: "app.go('rfq')", badge: Number(counts.rfq) || 0 },
    orders,
    assistant,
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

export function mobileDockHtml({ role = 'guest', user = null, counts = {}, workspaces = [], flags = {}, view = '', icon = () => '' } = {}) {
  const items = dockItems({ role, user, counts, workspaces, flags })
  if (!items.length) return ''
  return `<nav class="mobile-dock" aria-label="میان‌برهای سریع">${items.map(item => {
    const active = isActive(item.key, view)
    const badge = item.badge > 0 ? `<span class="md-badge" aria-label="${faNum(item.badge)} مورد منتظر اقدام">${faNum(item.badge)}</span>` : ''
    return `<button type="button" class="md-item${item.assistant ? ' md-item--assistant' : ''}${active ? ' is-active' : ''}" onclick="${item.action}" aria-label="${item.label}" ${active ? 'aria-current="page"' : ''}><span class="md-glyph">${icon(item.glyph)}${badge}</span><small>${item.label}</small></button>`
  }).join('')}</nav>`
}
