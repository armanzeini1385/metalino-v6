const STORAGE_KEY = 'metalino.motion'
const VALID = ['off', 'minimal', 'premium']

export const MOTION_PRESETS = Object.freeze([
  { key: 'off', label: 'خاموش' },
  { key: 'minimal', label: 'کم' },
  { key: 'premium', label: 'پرمیوم' }
])

export function normalizeMotion(value) {
  const preset = String(value || '')
  return VALID.includes(preset) ? preset : 'minimal'
}

export function reducedMotionPreferred() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function currentMotion() {
  return normalizeMotion(document.documentElement.dataset.motion || localStorage.getItem(STORAGE_KEY))
}

export function applyMotion(preset, { persist = true } = {}) {
  const requested = normalizeMotion(preset)
  const applied = reducedMotionPreferred() ? 'off' : requested
  document.documentElement.dataset.motion = applied
  if (persist && applied === requested) localStorage.setItem(STORAGE_KEY, applied)
  window.dispatchEvent(new CustomEvent('metalino:motion', { detail: applied }))
  return applied
}

export function initMotionLayer() {
  const saved = localStorage.getItem(STORAGE_KEY) || 'minimal'
  applyMotion(saved, { persist: false })
  if (typeof matchMedia !== 'function') return
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  const sync = () => applyMotion(media.matches ? 'off' : localStorage.getItem(STORAGE_KEY) || 'minimal', { persist: false })
  if (media.addEventListener) media.addEventListener('change', sync)
  else if (media.addListener) media.addListener(sync)
}