export const ACCOUNT_AUTO_LIMIT = 2
export const MOBILE_DEVICE_LIMIT = 1

export function isMobileViewport(width) {
  return Number(width) < 1024
}

export function ensureDeviceId(storage, random = () => Math.random().toString(36).slice(2) + Date.now().toString(36)) {
  if (!storage) return ''
  try {
    let id = storage.getItem('metalino.tour.device')
    if (!id) {
      id = 'dev-' + random()
      storage.setItem('metalino.tour.device', id)
    }
    return id
  } catch {
    return ''
  }
}

const DEVICE_SEEN_KEY = id => `metalino.tour.deviceSeen.${id}`

export function deviceSeen(storage, deviceId) {
  if (!storage || !deviceId) return false
  try { return Number(storage.getItem(DEVICE_SEEN_KEY(deviceId))) >= MOBILE_DEVICE_LIMIT } catch { return false }
}

export function markDeviceSeen(storage, deviceId) {
  if (!storage || !deviceId) return
  try {
    const current = Number(storage.getItem(DEVICE_SEEN_KEY(deviceId))) || 0
    storage.setItem(DEVICE_SEEN_KEY(deviceId), String(Math.min(MOBILE_DEVICE_LIMIT, current + 1)))
  } catch { /* ignore */ }
}

export function canAutoTour({ loginCount = 0, mobile = false, seenOnDevice = false, accountLimit = ACCOUNT_AUTO_LIMIT } = {}) {
  if (!(loginCount <= accountLimit && loginCount > 0)) return false
  if (mobile && seenOnDevice) return false
  return true
}
