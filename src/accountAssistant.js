import { ROLE_LABELS } from './roles.js'
import { logEvent } from './localEvents.js'
import { canApplyPriceChange } from './basePrices.js'
import { canManageMarkup } from './priceMarkup.js'
import { canUseProformaAssistant } from './preinvoiceAssistant.js'
import { canApplyClean } from './dataCleaner.js'

export const ASSISTANT_ACTIONS = Object.freeze({
  'buyer.guide': 'راهنمای خریدار سایت',
  'supplier.read': 'خواندن فایل قیمت تأمین‌کننده',
  'supplier.apply': 'ثبت قیمت‌های سالم فایل تأمین‌کننده',
  'catalog.clean.audit': 'بازرسی و تمیزکاری فهرست کالا',
  'catalog.clean.apply': 'اعمال اصلاحات فهرست کالا',
  'ahan.review': 'بازبینی همگام‌سازی قیمت آهن‌پرایس',
  'ahan.apply': 'ثبت قیمت‌های سالم آهن‌پرایس',
  'proforma.draft': 'ساخت پیش‌نویس پیش‌فاکتور',
  'proforma.decide': 'تأیید یا رد پیش‌فاکتور',
  'proforma.create': 'ایجاد پیش‌فاکتور فروش',
  'price.markup': 'تنظیم ضریب درصدی قیمت',
  'daily.report': 'گزارش صبحگاهی مدیر',
  'warehouse.check': 'بررسی موجودی و انبار',
  'finance.review': 'بررسی مالی و تسویه',
  'sales.followup': 'پیگیری فروش و ارجاع',
  'support.answer': 'پاسخ پشتیبانی',
  'marketing.content': 'تولید محتوای بازاریابی',
  'qc.check': 'بازرسی کنترل کیفیت',
  'tech.ticket': 'بررسی فنی و پشتیبانی فنی',
  'customer.self': 'مشاهدهٔ کالا و درخواست خود',
  'vendor.catalog': 'ثبت کالا و قیمت پیشنهادی فروشنده'
})

const ALL_ACTIONS = Object.keys(ASSISTANT_ACTIONS)

function actionsForRole(role) {
  const acts = new Set(['buyer.guide'])
  if (canManageMarkup(role)) {
    acts.add('price.markup'); acts.add('daily.report'); acts.add('proforma.create'); acts.add('proforma.decide'); acts.add('proforma.draft')
  }
  if (canApplyPriceChange(role)) {
    acts.add('supplier.read'); acts.add('supplier.apply'); acts.add('ahan.review'); acts.add('ahan.apply'); acts.add('proforma.draft'); acts.add('proforma.decide')
  }
  if (canApplyClean(role)) { acts.add('catalog.clean.audit'); acts.add('catalog.clean.apply') }
  if (!canApplyPriceChange(role) && !canApplyClean(role)) acts.add('catalog.clean.audit')
  if (role === 'office_agent') acts.add('ahan.review')
  if (['sales_agent', 'sales_manager'].includes(role)) {
    acts.add('proforma.create'); acts.add('sales.followup'); acts.add('supplier.read')
  }
  if (role === 'finance_agent') acts.add('finance.review')
  if (role === 'warehouse_agent') acts.add('warehouse.check')
  if (role === 'marketer') acts.add('marketing.content')
  if (role === 'support') acts.add('support.answer')
  if (role === 'qc') acts.add('qc.check')
  if (role === 'operations') acts.add('warehouse.check')
  if (role === 'tech_manager' || role === 'tech_support') acts.add('tech.ticket')
  if (role === 'customer') acts.add('customer.self')
  if (role === 'vendor_owner' || role === 'vendor_staff') acts.add('vendor.catalog')
  return acts
}

const ROLE_TASKS = {
  admin: ['نظارت بر همهٔ بخش‌ها', 'تنظیم ضریب درصدی قیمت با پیش‌نمایش', 'تأیید قیمت‌های پیشنهادی', 'گزارش صبحگاهی', 'تأیید پیش‌فاکتور'],
  super_admin: ['نظارت کامل بر همهٔ بخش‌ها', 'تنظیم ضریب درصدی قیمت با پیش‌نمایش', 'تأیید قیمت‌های پیشنهادی', 'گزارش صبحگاهی', 'تأیید پیش‌فاکتور'],
  office_agent: ['خواندن فایل قیمت تأمین‌کننده', 'بازبینی همگام‌سازی آهن‌پرایس', 'دستیار پیش‌فاکتور', 'تمیزکاری فهرست کالا', 'راهنمای خریدار'],
  sales_agent: ['ساخت پیش‌نویس پیش‌فاکتور', 'پیگیری مشتری', 'راهنمای خریدار'],
  sales_manager: ['مدیریت فروش و پیگیری', 'تأیید پیش‌فاکتور', 'ساخت پیش‌نویس پیش‌فاکتور'],
  finance_agent: ['بررسی مالی و تسویه', 'تأیید مالی پیش‌فاکتور', 'گزارش‌های مالی'],
  warehouse_agent: ['بررسی موجودی و انبار', 'راهنمای خریدار'],
  support: ['پاسخ به پرسش‌های رایج', 'راهنمای خریدار'],
  marketer: ['تولید محتوای بازاریابی', 'معرفی و ارجاع مشتری'],
  qc: ['بازرسی کنترل کیفیت', 'ثبت نتیجهٔ بازرسی'],
  operations: ['هماهنگی عملیات', 'بررسی موجودی', 'راهنمای خریدار'],
  tech_manager: ['بررسی فنی و راهبری پشتیبانی فنی'],
  tech_support: ['پاسخ فنی به مشتری', 'ثبت درخواست فنی'],
  customer: ['جست‌وجوی کالا در فهرست', 'راهنمای ثبت درخواست و استعلام'],
  vendor_owner: ['ثبت کالا و قیمت پیشنهادی', 'راهنمای خریدار'],
  vendor_staff: ['ثبت کالا و قیمت پیشنهادی', 'راهنمای خریدار']
}

/** دستیار حساب: همان اختیارهای نقش در کد، بدون گسترش دسترسی. */
export function assistantForRole(role) {
  const code = String(role || '')
  const label = ROLE_LABELS[code] || code || 'مهمان'
  const acts = actionsForRole(code)
  const actions = [...acts].map(a => ({ code: a, label: ASSISTANT_ACTIONS[a] || a }))
  return {
    role: code,
    label,
    title: `دستیار ${label}`,
    tasks: ROLE_TASKS[code] || ['راهنمای خریدار'],
    actions,
    restrictions: [
      'هر کار فقط با همان اختیارهای همین حساب انجام می‌شود و کار غیرمجاز رد می‌شود.',
      'هیچ تصمیم مالی یا انتشار عمومی بدون تأیید انسان انجام نمی‌شود.',
      'قیمت حدس زده نمی‌شود؛ فقط دادهٔ ثبت‌شده یا فایل/سایت با تأیید کارمند.'
    ]
  }
}

export function canAssistantDo(role, action) {
  return actionsForRole(String(role || '')).has(action)
}

export function authorizeAssistantAction({ role, action, storage = null, actor = '' }) {
  const allowed = canAssistantDo(role, action)
  if (!allowed) {
    logEvent(storage, 'assistant.action_denied', { role: String(role || ''), action: String(action || '') }, actor || String(role || ''))
    return {
      allowed: false,
      message: `این کار («${ASSISTANT_ACTIONS[action] || action}») در اختیار حساب «${ROLE_LABELS[role] || role || 'ناشناس'}» نیست و انجام نشد.`
    }
  }
  return { allowed: true, message: '' }
}

export function listAssistantRoles() {
  return Object.keys(ROLE_LABELS).map(code => assistantForRole(code))
}

export { ALL_ACTIONS }
