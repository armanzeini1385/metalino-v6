import { ROLE_LABELS } from './roles.js'
import { queueWelcomeSms } from './guestRequests.js'

export const REFERRAL_CHAIN = Object.freeze(['marketer', 'sales_agent', 'office_agent', 'finance_agent'])

export const HIERARCHY = Object.freeze({
  marketer: 'sales_agent',
  sales_agent: 'sales_manager',
  sales_manager: 'admin',
  office_agent: 'admin',
  finance_agent: 'admin',
  warehouse_agent: 'operations',
  qc: 'operations',
  operations: 'admin',
  support: 'admin',
  tech_support: 'tech_manager',
  tech_manager: 'admin',
  admin: 'super_admin'
})

export function managerOf(role) {
  return HIERARCHY[role] || null
}

export function managerChain(role) {
  const chain = []
  let cur = managerOf(role)
  while (cur && !chain.includes(cur)) { chain.push(cur); cur = managerOf(cur) }
  return chain
}

export function subordinatesOf(role, roles = Object.keys(HIERARCHY)) {
  return roles.filter(r => managerOf(r) === role)
}

export function canSupervise(managerRole, targetRole) {
  if (!managerRole || !targetRole || managerRole === targetRole) return false
  const direct = managerOf(targetRole) === managerRole
  const lower = subordinatesOf(managerRole).flatMap(r => [r, ...subordinatesOf(r)])
  return direct || lower.includes(targetRole)
}

// دسترسی‌ها فقط از نقش خود فرد می‌آید؛ سرپرستی هیچ دسترسی اضافه‌ای نمی‌دهد.
export function effectiveRoles(ownRole, assignedRoles = []) {
  const own = ownRole ? [ownRole] : []
  return [...new Set([...own, ...(assignedRoles || [])])]
}

export function nextReferralRole(role) {
  const i = REFERRAL_CHAIN.indexOf(role)
  return i >= 0 && i < REFERRAL_CHAIN.length - 1 ? REFERRAL_CHAIN[i + 1] : null
}

export function createReferral({ id, leadId = '', title = '', fromRole = 'marketer', note = '', customer = '' } = {}) {
  const toRole = nextReferralRole(fromRole)
  if (!toRole) throw new Error('این نقش مرحلهٔ بعدی در زنجیرهٔ ارجاع ندارد.')
  return {
    id: id || `ref-${Date.now().toString(36)}`,
    leadId, title, customer, note,
    fromRole, toRole, status: 'pending',
    history: [{ from: fromRole, to: toRole, note, at: new Date().toISOString() }]
  }
}

export function advanceReferral(ref, byRole, note = '') {
  if (!ref || ref.status !== 'pending') return ref
  if (ref.toRole !== byRole) return ref
  const next = nextReferralRole(byRole)
  const history = [...(ref.history || []), { from: ref.fromRole, to: ref.toRole, note, at: new Date().toISOString() }]
  if (!next) {
    return { ...ref, fromRole: byRole, status: 'completed', history }
  }
  return { ...ref, fromRole: byRole, toRole: next, status: 'pending', history: [...history, { from: byRole, to: next, note: 'ارجاع به مرحلهٔ بعد', at: new Date().toISOString() }] }
}

export const REFERRAL_STORAGE_KEY = 'metalino.roleOps.referrals'
export const INQUIRY_STORAGE_KEY = 'metalino.roleOps.inquiries'
export const HANDLER_STORAGE_KEY = 'metalino.roleOps.inquiryHandler'
export const DISTRIBUTION_KEY = day => `metalino.roleOps.distribution.${day}`

function readList(storage, key) {
  if (!storage) return []
  try { const raw = storage.getItem(key); const list = raw ? JSON.parse(raw) : []; return Array.isArray(list) ? list : [] } catch { return [] }
}
function writeList(storage, key, list) {
  if (!storage) return
  try { storage.setItem(key, JSON.stringify(list)) } catch { /* ignore */ }
}

export function loadReferrals(storage) { return readList(storage, REFERRAL_STORAGE_KEY) }
export function saveReferrals(storage, list) { writeList(storage, REFERRAL_STORAGE_KEY, list) }
export function referralsFor(storage, role) {
  return loadReferrals(storage).filter(r => r.toRole === role && r.status === 'pending')
}
export function submitReferral(storage, data) {
  const list = loadReferrals(storage)
  const ref = createReferral(data)
  list.push(ref); saveReferrals(storage, list); return ref
}
export function advanceStoredReferral(storage, id, role, note = '') {
  const list = loadReferrals(storage)
  const i = list.findIndex(r => r.id === id)
  if (i < 0) return null
  const updated = advanceReferral(list[i], role, note)
  list[i] = updated; saveReferrals(storage, list); return updated
}

export const INQUIRY_HANDLER_ROLE = 'office_agent'

export function getInquiryHandler() {
  return INQUIRY_HANDLER_ROLE
}
export function setInquiryHandler(storage, role) {
  return role === INQUIRY_HANDLER_ROLE
}
export function loadInquiries(storage) { return readList(storage, INQUIRY_STORAGE_KEY) }
export function routeInquiry(storage, { id, sku = '', name = '', category = '', factory = '', size = '', message = '', customer = '', phone = '', qty = 0, unit = 'تن' } = {}) {
  const handlerRole = INQUIRY_HANDLER_ROLE
  const list = loadInquiries(storage)
  const item = {
    id: id || `inq-${Date.now().toString(36)}`,
    sku, name, category, factory, size, message, customer, phone, qty: Number(qty) || 0, unit: unit || 'تن',
    assignedRole: handlerRole, status: 'open',
    createdAt: new Date().toISOString()
  }
  list.unshift(item); writeList(storage, INQUIRY_STORAGE_KEY, list)
  if (customer && phone) queueWelcomeSms(storage, { name: customer, phone })
  return item
}
export function inquiriesFor(storage, role) {
  return loadInquiries(storage).filter(i => i.assignedRole === role && i.status === 'open')
}

export const DAILY_DUTIES = Object.freeze({
  marketer: { title: 'کار روزانهٔ بازاریاب', tasks: [
    ['سرنخ‌های هدف امروز', 'فهرست مشتریان هدف که سامانه از سرنخ‌های ثبت‌شده جدا کرده را پیگیری کنید.'],
    ['تماس و ثبت نتیجه', 'تماس یا پیام را در پروندهٔ مشتری ثبت کنید تا سرنخ به کارشناس فروش ارجاع شود.'],
    ['ارجاع پرونده', 'پروندهٔ آمادهٔ فروش را با دکمهٔ ارجاع به کارشناس فروش بفرستید.']
  ] },
  sales_agent: { title: 'کار روزانهٔ کارشناس فروش', tasks: [
    ['استعلام‌های ارجاع‌شده', 'درخواست‌های بدون قیمت که به شما ارجاع شده‌اند را پاسخ دهید.'],
    ['پرونده‌های بازاریاب', 'سرنخ‌های ارجاع‌شده را بررسی کنید و پس از تأیید به اداری بفرستید.'],
    ['پیگیری پیش‌فاکتور', 'وضعیت درخواست‌های پیش‌فاکتور مشتریان را بررسی کنید.']
  ] },
  sales_manager: { title: 'کار روزانهٔ مدیر فروش', tasks: [
    ['نظارت بر تیم فروش', 'کارشناسان فروش و بازاریابان زیرمجموعه را ببینید؛ دسترسی آن‌ها تغییر نمی‌کند.'],
    ['بازبینی ارجاع‌ها', 'روند ارجاع پرونده‌ها بین نقش‌ها را بررسی کنید.']
  ] },
  office_agent: { title: 'کار روزانهٔ کارمند اداری', tasks: [
    ['پرونده‌های ارجاع‌شده', 'پرونده‌های تأییدشدهٔ فروش را برای صدور پیش‌فاکتور و هماهنگی آماده کنید.'],
    ['ارجاع به حسابداری', 'پس از تکمیل مدارک، پرونده را به کارشناس مالی ارجاع دهید.']
  ] },
  finance_agent: { title: 'کار روزانهٔ کارشناس مالی', tasks: [
    ['پرونده‌های مالی ارجاع‌شده', 'پیش‌فاکتورهای نهایی‌شده را بررسی و ثبت کنید.'],
    ['کنترل مبالغ', 'مبالغ پیش‌فاکتور را با قیمت روز کاتالوگ تطبیق دهید.']
  ] },
  warehouse_agent: { title: 'کار روزانهٔ انباردار', tasks: [['آماده‌سازی ارسال', 'سفارش‌های آمادهٔ خروج را بررسی کنید.']] },
  operations: { title: 'کار روزانهٔ عملیات', tasks: [['پیگیری عملیات روز', 'وضعیت سفارش‌ها و حمل را بررسی کنید.']] },
  support: { title: 'کار روزانهٔ پشتیبانی', tasks: [['پیام‌ها و تیکت‌ها', 'درخواست‌های باز مشتریان را پاسخ دهید.']] },
  qc: { title: 'کار روزانهٔ کنترل کیفیت', tasks: [['کنترل اقلام', 'موارد کیفیت ثبت‌شده را بررسی کنید.']] },
  tech_manager: { title: 'کار روزانهٔ مدیر فنی', tasks: [['نظارت بر پشتیبانان فنی', 'کارهای تیم فنی زیرمجموعه را پیگیری کنید.']] },
  tech_support: { title: 'کار روزانهٔ پشتیبان فنی', tasks: [['درخواست‌های فنی', 'مشکلات فنی ثبت‌شده را بررسی کنید.']] },
  admin: { title: 'کار روزانهٔ مدیر', tasks: [['نظارت بر پنل‌ها', 'وضعیت بخش‌های سامانه و حساب‌ها را بررسی کنید.'], ['درخواست‌های مهمان', 'استعلام‌ها و پیش‌فاکتورهای مهمان در پنل کارمند اداری بررسی می‌شوند.']] },
  super_admin: { title: 'کار روزانهٔ مدیر ارشد', tasks: [['کنترل کامل سامانه', 'دسترسی‌ها و تنظیمات سطح بالا را بررسی کنید.']] },
  customer: { title: 'کار روزانهٔ مشتری', tasks: [['درخواست‌های پیش‌فاکتور', 'وضعیت درخواست‌های خود را پیگیری کنید.']] },
  vendor_owner: { title: 'کار روزانهٔ مدیر فروشگاه', tasks: [['کالاها و قیمت‌ها', 'محصولات و قیمت‌های فروشگاه را بررسی کنید.']] },
  vendor_staff: { title: 'کار روزانهٔ کاربر فروشگاه', tasks: [['سفارش‌های فروشگاه', 'سفارش‌های در انتظار را بررسی کنید.']] }
})

export function dailyMenuFor(role, extras = {}) {
  const base = DAILY_DUTIES[role] || { title: `کار روزانهٔ ${ROLE_LABELS[role] || 'کاربر'}`, tasks: [['بررسی وضعیت روز', 'کارهای باز امروز را مرور کنید.']] }
  return {
    title: base.title,
    role,
    tasks: base.tasks.map(([title, description]) => ({ title, description })),
    inboxCount: Number(extras.inboxCount || 0),
    referralCount: Number(extras.referralCount || 0),
    manager: managerOf(role),
    managerLabel: managerOf(role) ? ROLE_LABELS[managerOf(role)] || managerOf(role) : '',
    subordinates: subordinatesOf(role).map(r => ({ role: r, label: ROLE_LABELS[r] || r }))
  }
}

export function scoreTargetLead(lead = {}) {
  let score = 0
  const volume = Number(lead.volume || lead.estimated_tonnage || lead.tonnage || 0)
  if (volume >= 50) score += 4; else if (volume >= 10) score += 2; else if (volume > 0) score += 1
  if (['calculator3d', 'referral', 'website', 'signup_form'].includes(lead.source)) score += 2
  if (lead.city || lead.company) score += 1
  if (['qualified', 'contacted', 'proposal', 'negotiation'].includes(lead.stage)) score += 2
  if (lead.phone || lead.mobile) score += 1
  return score
}

export function extractTargetCustomers(leads = [], { limit = 20 } = {}) {
  return (Array.isArray(leads) ? leads : [])
    .filter(l => l && l.id != null)
    .map(l => ({ ...l, targetScore: scoreTargetLead(l) }))
    .filter(l => l.targetScore >= 3)
    .sort((a, b) => b.targetScore - a.targetScore)
    .slice(0, limit)
}

function dayIndex(day) {
  const s = String(day || '')
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

export function distributeTargets(targets, marketers = [], day = new Date().toISOString().slice(0, 10)) {
  const ids = marketers.map(m => typeof m === 'string' ? m : m?.id).filter(Boolean)
  const result = {}
  if (!ids.length) return result
  ids.forEach(id => { result[id] = [] })
  const offset = ids.length ? dayIndex(day) % ids.length : 0
  ;(targets || []).forEach((t, i) => {
    const owner = ids[(i + offset) % ids.length]
    result[owner].push(t)
  })
  return result
}

export function loadDailyDistribution(storage, day) {
  return readList(storage, DISTRIBUTION_KEY(day))
}
export function saveDailyDistribution(storage, day, entry) {
  const list = readList(storage, DISTRIBUTION_KEY(day))
  list.push(entry); writeList(storage, DISTRIBUTION_KEY(day), list)
}
