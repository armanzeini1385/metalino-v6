import { ADMIN_ROLES, SALES_ROLES, VALID_ROLES } from './roles.js'

const buyers = ['customer', 'vendor_owner', 'vendor_staff', ...ADMIN_ROLES]
const vendors = ['vendor_owner', 'vendor_staff', ...ADMIN_ROLES]
const operators = ['operations', 'support', 'qc', ...ADMIN_ROLES]
const sales = [...SALES_ROLES, ...ADMIN_ROLES]
const all = [...VALID_ROLES]

export const NAV_GROUPS = Object.freeze({
  daily: 'کار روزانه',
  goods: 'کالا و فروش',
  finance: 'امور مالی',
  people: 'مشتریان و کاربران',
  tools: 'ابزار و حمل',
  account: 'مدارک و حساب',
  workspace: 'کار تیمی و محتوا',
  control: 'مدیریت ارشد'
})

const definitions = {
  home: { title: 'بازار آنلاین آهن' },
  products: { title: 'بازار محصولات', module: 'core.market' },
  market: { title: 'تابلو بازار', module: 'core.market' },
  vendors: { title: 'فروشندگان تأییدشده', module: 'core.market' },
  services: { title: 'مرکز خدمات' },
  estimate: { title: 'برآورد پروژه' },
  logistics: { title: 'حمل و باربری', module: 'logistics.carriers' },
  mapfreight: { title: 'انتخاب حمل روی نقشه', label: 'حمل روی نقشه', module: 'logistics.carriers', group: 'tools', account: false },
  about: { title: 'درباره متالینو' },
  contact: { title: 'ارتباط با ما' },
  cooperation: { title: 'همکاری تجاری با متالینو' },
  careers: { title: 'فرصت‌های شغلی' },
  help: { title: 'راهنمای متالینو' },
  blog: { title: 'وبلاگ متالینو' },
  login: { title: 'ورود به متالینو' },
  signup: { title: 'ساخت حساب جدید' },
  resetPassword: { title: 'تعیین رمز جدید' },
  landing: { title: 'صفحه فرود متالینو', module: 'control.landing' },
  customer: { title: 'پنل خریدار', roles: ['customer'], group: 'daily' },
  vendor: { title: 'مرکز عملیات فروشنده', label: 'پنل فروشنده', roles: vendors, group: 'daily' },
  admin: { title: 'مرکز مدیریت', label: 'مدیریت', roles: ADMIN_ROLES, group: 'daily' },
  operations: { title: 'مرکز عملیات سفارش', label: 'عملیات', roles: operators, module: 'core.operations', group: 'daily' },
  orders: { title: 'پیگیری سفارش', label: 'سفارش‌ها', roles: all, module: 'core.orders', group: 'daily' },
  rfq: { title: 'درخواست پیش‌فاکتور', label: 'درخواست‌های پیش‌فاکتور', module: 'core.rfq', group: 'daily' },
  preinvoice: { title: 'پیش‌فاکتورها', label: 'پیش‌فاکتور', roles: [...sales, 'finance_agent', 'office_agent'], module: 'sales.preinvoice', group: 'daily' },
  warehouse: { title: 'سفارش‌ها و انبار', label: 'انبار', roles: ['warehouse_agent', 'office_agent', 'sales_manager', ...ADMIN_ROLES], module: 'sales.orders', group: 'daily' },
  tickets: { title: 'تیکت پشتیبانی', label: 'پشتیبانی', roles: ['customer', 'vendor_owner', 'vendor_staff', 'operations', 'support', ...ADMIN_ROLES], module: 'support.ticketing', group: 'daily' },
  ai: { title: 'دستیار خرید و عملیات', label: 'دستیار', roles: all, module: 'core.ai_gateway', group: 'daily' },
  prices: { title: 'قیمت روز', label: 'قیمت روز', roles: ['vendor_owner', 'vendor_staff', 'office_agent', ...ADMIN_ROLES], module: 'sales.prices', group: 'goods' },
  inventory: { title: 'محصولات و موجودی', label: 'کالاها', roles: vendors, group: 'goods' },
  ads: { title: 'رشد و تبلیغات', label: 'کمپین‌ها', roles: vendors, group: 'goods' },
  vendorOnboarding: { title: 'درخواست فروشندگی', roles: ['customer', 'vendor_owner'], group: 'goods' },
  finance: { title: 'مدیریت مالی', label: 'مالی', roles: ADMIN_ROLES, module: 'core.finance', group: 'finance' },
  vendorFinance: { title: 'مالی فروشگاه', roles: ['vendor_owner', 'vendor_staff'], group: 'finance' },
  credit: { title: 'امتیاز اعتباری', label: 'اعتبار', roles: buyers, module: 'core.credit', group: 'finance' },
  crm: { title: 'مدیریت مشتریان', roles: ['operations', 'support', ...SALES_ROLES, ...ADMIN_ROLES], module: 'sales.crm', group: 'people' },
  crmform: { title: 'پروفایل خرید و همکاری', label: 'پروفایل خرید', roles: all, module: 'sales.crm', group: 'people' },
  users: { title: 'کاربران و فروشندگان', label: 'کاربران', roles: ADMIN_ROLES, group: 'people' },
  contactRequests: { title: 'درخواست‌های تماس', label: 'تماس‌ها', roles: ADMIN_ROLES, group: 'people' },
  companies: { title: 'شرکت‌ها و شعب', label: 'شرکت‌ها', roles: buyers, module: 'core.companies', group: 'people' },
  carriers: { title: 'مدیریت باربری‌ها', label: 'باربری‌ها', roles: operators, module: 'logistics.carriers', group: 'tools' },
  calc3d: { title: 'برآورد پروژه', module: 'tools.calculator3d', group: 'tools' },
  documents: { title: 'مدارک', roles: buyers, module: 'core.documents', group: 'account' },
  favorites: { title: 'علاقه‌مندی‌ها', roles: buyers, group: 'account' },
  settings: { title: 'تنظیمات', roles: all, group: 'account' },
  guide: { title: 'راهنمای شروع', roles: all, module: 'core.guide', group: 'account' },
  staff: { title: 'فضاهای کاری تخصصی', label: 'فضاهای کاری', workspace: true, module: 'core.staff', group: 'workspace' },
  reports: { title: 'گزارش روزانه و تلفنی', label: 'گزارش‌ها', roles: operators, module: 'operations.reports', group: 'workspace' },
  intl: { title: 'داشبورد بین‌المللی', label: 'بین‌المللی', roles: ['operations', ...ADMIN_ROLES], module: 'bi.global', group: 'workspace' },
  content: { title: 'تولید و انتشار محتوا', roles: ['admin', 'super_admin', 'operations'], group: 'workspace' },
  control: { title: 'مرکز کنترل سازمانی', roles: ['super_admin'], module: 'control.center', group: 'control' },
  theme: { title: 'استودیوی هویت', label: 'استودیوی هویت', roles: ADMIN_ROLES, group: 'control' },
  notFound: { title: 'صفحه پیدا نشد' }
}

export const ROUTES = Object.freeze(Object.fromEntries(Object.entries(definitions).map(([key, route]) => [key, Object.freeze({ key, label: route.title, account: Boolean(route.group), ...route, ...(route.roles ? { roles: Object.freeze([...route.roles]) } : {}) })])))
export const ACCOUNT_VIEWS = new Set(Object.values(ROUTES).filter(route => route.account).map(route => route.key))
export const VIEW_MODULE_MAP = Object.freeze(Object.fromEntries(Object.values(ROUTES).filter(route => route.module).map(route => [route.key, route.module])))

export function routeBlock(view, { user = null, role = 'guest', workspaces = [], flags = {}, permissions = null } = {}) {
  const route = ROUTES[view]
  if (!route) return null
  if (route.roles && !user) return 'login'
  if (route.workspace && !workspaces.length) return 'workspace'
  if (route.roles && !route.roles.includes(role)) return 'role'
  if (route.module && flags[route.module] === false) return 'module'
  if (route.module && permissions?.has?.(route.module)) return 'permission'
  return null
}

export function routeAvailable(view, context) {
  return Boolean(ROUTES[view]) && !routeBlock(view, context)
}

export function navigationGroups(context) {
  if (!context.user) return []
  return Object.entries(NAV_GROUPS).map(([key, label]) => ({ key, label, routes: Object.values(ROUTES).filter(route => route.group === key && routeAvailable(route.key, context)) })).filter(group => group.routes.length)
}
