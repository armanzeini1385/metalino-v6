export const EVENTS_KEY = 'metalino.events'

function read(storage) {
  if (!storage) return []
  try { const raw = storage.getItem(EVENTS_KEY); const list = raw ? JSON.parse(raw) : []; return Array.isArray(list) ? list : [] } catch { return [] }
}

export function loadEvents(storage, limit = 100) {
  return read(storage).slice(0, Math.max(1, Number(limit) || 100))
}

export function logEvent(storage, type, detail = {}, actor = '') {
  if (!storage) return null
  const event = {
    id: 'evt-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    type: String(type || 'event'),
    actor: String(actor || ''),
    detail,
    at: new Date().toISOString()
  }
  const list = read(storage)
  list.unshift(event)
  try { storage.setItem(EVENTS_KEY, JSON.stringify(list.slice(0, 500))) } catch { /* ignore */ }
  return event
}

export function eventsOfType(storage, type, limit = 50) {
  return read(storage).filter(e => e && e.type === type).slice(0, limit)
}
