import manifest from './assets/metalino/photos/manifest.json'

// Optional real photos: the glob is empty until files are dropped into the folder.
const modules = import.meta.glob('./assets/metalino/photos/*.{webp,avif,jpg,jpeg,png}', {
  eager: true,
  query: '?url',
  import: 'default'
})
const bySlot = new Map()
for (const [path, url] of Object.entries(modules)) {
  bySlot.set(path.split('/').pop().replace(/\.[^.]+$/, ''), url)
}

export const photoUrls = new Set(bySlot.values())
export const photo = slot => bySlot.get(slot) || ''
export const hasPhoto = slot => bySlot.has(slot)
export const photoSlots = manifest.slots

export function applySharePhoto() {
  const src = photo('share')
  if (!src || typeof document === 'undefined') return false
  const url = new URL(src, location.href).href
  for (const key of ['og:image', 'twitter:image']) {
    const attr = key.startsWith('og:') ? 'property' : 'name'
    let meta = document.head.querySelector(`meta[${attr}="${key}"]`)
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute(attr, key)
      document.head.appendChild(meta)
    }
    meta.setAttribute('content', url)
  }
  return true
}
