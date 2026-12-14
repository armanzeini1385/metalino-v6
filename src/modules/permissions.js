export const permissionState = {
  loaded: false,
  role: null,
  modules: {},
  denied: new Set(),
  error: null
}

export async function loadMyPermissions(db) {
  permissionState.modules = {}
  permissionState.denied = new Set()
  permissionState.role = null
  permissionState.error = null
  if (!db) {
    permissionState.loaded = true
    return permissionState
  }
  try {
    const { data, error } = await db.rpc('ls_my_permissions_079')
    if (error) throw error
    const payload = Array.isArray(data) ? data[0] : data
    if (payload && typeof payload === 'object') {
      permissionState.role = payload.role || null
      permissionState.modules = payload.modules && typeof payload.modules === 'object' ? payload.modules : {}
      permissionState.denied = new Set(Array.isArray(payload.denied) ? payload.denied : [])
    }
    permissionState.loaded = true
  } catch (error) {
    permissionState.error = error
    permissionState.loaded = false
  }
  return permissionState
}
