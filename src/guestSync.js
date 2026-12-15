import { loadCart, loadGuestRequests } from './guestRequests.js'
import { loadEvents, logEvent } from './localEvents.js'

export const GUEST_SESSION_KEY = 'metalino.guest.session'
export const GUEST_SYNC_QUEUE_KEY = 'metalino.guest.syncQueue'
export const GUEST_SERVER_MIRROR_KEY = 'metalino.guest.serverMirror'
export const GUEST_SYNC_RPC = 'ls_guest_sync_phase1_092'

function readJson(storage, key, fallback) {
  if (!storage) return fallback
  try { const raw = storage.getItem(key); return raw ? JSON.parse(raw) : fallback } catch { return fallback }
}

function writeJson(storage, key, value) {
  if (!storage) return
  try { storage.setItem(key, JSON.stringify(value)) } catch { /* ignore */ }
}

export function guestSessionId(storage) {
  if (!storage) return ''
  try {
    let id = storage.getItem(GUEST_SESSION_KEY)
    if (!id) {
      id = 'gs-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
      storage.setItem(GUEST_SESSION_KEY, id)
    }
    return id
  } catch { return '' }
}

export function loadGuestSyncQueue(storage) {
  const list = readJson(storage, GUEST_SYNC_QUEUE_KEY, [])
  return Array.isArray(list) ? list : []
}

export function saveGuestSyncQueue(storage, list) {
  writeJson(storage, GUEST_SYNC_QUEUE_KEY, Array.isArray(list) ? list.slice(-200) : [])
}

export function queueGuestSync(storage, kind, payload) {
  if (!storage) return null
  const entry = {
    id: 'gsq-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    kind: String(kind || ''),
    sessionId: guestSessionId(storage),
    payload,
    at: new Date().toISOString()
  }
  const list = loadGuestSyncQueue(storage)
  list.push(entry)
  saveGuestSyncQueue(storage, list)
  return entry
}

export function mirrorGuestState(storage) {
  if (!storage) return { cart: [], requests: [] }
  const cart = loadCart(storage)
  const requests = loadGuestRequests(storage)
  writeJson(storage, GUEST_SERVER_MIRROR_KEY, { at: new Date().toISOString(), cart, requests })
  return { cart, requests }
}

/**
 * همگام‌سازی سبد/درخواست/استعلام مهمان با سرور (RPC امن).
 * در نبود سرور یا خطا، صف محلی نگه داشته می‌شود تا بعداً ارسال شود.
 */
export async function flushGuestSync(storage, client) {
  const queue = loadGuestSyncQueue(storage)
  if (!queue.length || !client || typeof client.rpc !== 'function') {
    return { synced: 0, pending: queue.length, online: false }
  }
  const remaining = []
  let synced = 0
  for (const entry of queue) {
    try {
      const { error } = await client.rpc(GUEST_SYNC_RPC, {
        p_session: entry.sessionId || guestSessionId(storage),
        p_kind: entry.kind,
        p_payload: entry.payload,
        p_at: entry.at
      })
      if (error) { remaining.push(entry); continue }
      synced++
    } catch { remaining.push(entry) }
  }
  saveGuestSyncQueue(storage, remaining)
  if (synced > 0) logEvent(storage, 'guest.sync_flushed', { synced, pending: remaining.length }, 'مهمان')
  return { synced, pending: remaining.length, online: synced > 0 }
}

export function syncGuestCart(storage, client, cart = loadCart(storage)) {
  mirrorGuestState(storage)
  queueGuestSync(storage, 'cart', { cart })
  return flushGuestSync(storage, client)
}

export function syncGuestRequest(storage, client, request) {
  mirrorGuestState(storage)
  queueGuestSync(storage, 'request', { request })
  return flushGuestSync(storage, client)
}

export function syncGuestInquiry(storage, client, inquiry) {
  mirrorGuestState(storage)
  queueGuestSync(storage, 'inquiry', { inquiry })
  return flushGuestSync(storage, client)
}

export function loadGuestMirror(storage) {
  return readJson(storage, GUEST_SERVER_MIRROR_KEY, { at: null, cart: [], requests: [] })
}

export function guestSyncStats(storage) {
  const mirror = loadGuestMirror(storage)
  return {
    sessionId: guestSessionId(storage),
    pending: loadGuestSyncQueue(storage).length,
    events: loadEvents(storage, 5).length,
    lastSyncAt: mirror.at || null
  }
}
