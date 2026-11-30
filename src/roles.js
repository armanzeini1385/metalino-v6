export const ADMIN_ROLES = Object.freeze(['admin', 'super_admin'])
export const VALID_ROLES = new Set([
  'customer', 'vendor_owner', 'vendor_staff', ...ADMIN_ROLES, 'operations', 'support', 'qc'
])
export const isAdminRole = role => ADMIN_ROLES.includes(role)
