export const ADMIN_ROLES = Object.freeze(['admin', 'super_admin'])
export const SALES_ROLES = Object.freeze(['marketer', 'sales_agent', 'sales_manager'])
export const OPERATIONS_ROLES = Object.freeze(['operations', 'support', 'qc'])
export const FINANCE_ROLES = Object.freeze(['finance_agent'])
export const WAREHOUSE_ROLES = Object.freeze(['warehouse_agent'])
export const OFFICE_ROLES = Object.freeze(['office_agent'])
export const TECH_ROLES = Object.freeze(['tech_manager', 'tech_support'])
export const TEAM_ROLES = Object.freeze([...SALES_ROLES, ...FINANCE_ROLES, ...WAREHOUSE_ROLES, ...OFFICE_ROLES, ...TECH_ROLES])
export const VALID_ROLES = new Set([
  'customer', 'vendor_owner', 'vendor_staff', ...ADMIN_ROLES,
  ...OPERATIONS_ROLES, ...TEAM_ROLES
])
export const ROLE_LABELS = Object.freeze({
  customer: 'مشتری',
  vendor_owner: 'مدیر فروشگاه',
  vendor_staff: 'کاربر فروشگاه',
  admin: 'مدیر',
  super_admin: 'مدیر ارشد',
  operations: 'عملیات',
  support: 'پشتیبانی',
  qc: 'کنترل کیفیت',
  marketer: 'بازاریاب',
  sales_agent: 'کارشناس فروش',
  sales_manager: 'مدیر فروش',
  finance_agent: 'کارشناس مالی',
  warehouse_agent: 'انباردار',
  office_agent: 'کارمند اداری',
  tech_manager: 'مدیر فنی',
  tech_support: 'پشتیبان فنی'
})
export const isAdminRole = role => ADMIN_ROLES.includes(role)
export const isSalesRole = role => SALES_ROLES.includes(role)
export const isTeamRole = role => TEAM_ROLES.includes(role)
