export const moduleState = {
  loaded: false,
  loading: false,
  list: [],
  canManage: false,
  error: null,
  migrationReady: null,
  flags: {},
  flagsLoaded: false
}

export function isMissingFunction(error) {
  const code = String(error?.code || '')
  const message = String(error?.message || error || '')
  return code === 'PGRST202' || code === '42883' || /could not find the function|function .* does not exist/i.test(message)
}

export async function loadModules(db, { force = false } = {}) {
  if (!db) return moduleState
  if (moduleState.loaded && !force) return moduleState
  moduleState.loading = true
  moduleState.error = null
  try {
    const { data, error } = await db.rpc('ls_list_modules_050')
    if (error) throw error
    const payload = Array.isArray(data) ? data[0] : data
    moduleState.list = Array.isArray(payload?.modules) ? payload.modules : []
    moduleState.canManage = Boolean(payload?.can_manage)
    moduleState.loaded = true
    moduleState.migrationReady = true
  } catch (error) {
    moduleState.error = error
    moduleState.loaded = false
    moduleState.list = []
    moduleState.canManage = false
    moduleState.migrationReady = isMissingFunction(error) ? false : null
  } finally {
    moduleState.loading = false
  }
  return moduleState
}

export async function setModuleFlag(db, moduleKey, enabled, { note = null, roles = null, percent = null } = {}) {
  if (!db) return { data: null, error: new Error('اتصال دیتابیس در دسترس نیست') }
  const { data, error } = await db.rpc('ls_set_module_flag_050', {
    p_module_key: moduleKey,
    p_enabled: Boolean(enabled),
    p_note: note,
    p_roles: roles,
    p_percent: percent
  })
  if (!error) {
    const payload = Array.isArray(data) ? data[0] : data
    const target = moduleState.list.find(item => item.key === moduleKey)
    if (target && payload) target.enabled = payload.enabled
    return { data: payload, error: null }
  }
  return { data: null, error }
}

export function moduleEntry(key) {
  return moduleState.list.find(item => item.key === key) || null
}

export function isModuleEnabled(key) {
  const entry = moduleEntry(key)
  if (!entry || !entry.flag_key) return true
  return Boolean(entry.enabled)
}

import { VIEW_MODULE_MAP } from '../routes.js'

export async function loadViewFlags(db) {
  moduleState.flags = {}
  if (!db) {
    moduleState.flagsLoaded = true
    return moduleState.flags
  }
  const keys = [...new Set(Object.values(VIEW_MODULE_MAP))]
  const results = await Promise.all(keys.map(async key => {
    try {
      const { data, error } = await db.rpc('ls_module_enabled_050', { p_key: key })
      return { key, data, error }
    } catch {
      // A missing function or transient error keeps the route enabled.
      return null
    }
  }))
  for (const result of results) {
    if (result && !result.error) moduleState.flags[result.key] = result.data !== false
  }
  moduleState.flagsLoaded = true
  return moduleState.flags
}

export function viewBlockedByFlag(view) {
  const key = VIEW_MODULE_MAP[view]
  if (!key) return null
  return moduleState.flags[key] === false ? key : null
}