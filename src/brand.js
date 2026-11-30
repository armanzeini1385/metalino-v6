const files = import.meta.glob('./assets/metalino/brand/*.{svg,png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' })

const pick = prefix => {
  const hit = Object.entries(files)
    .filter(([path]) => path.split('/').pop().toLowerCase().startsWith(prefix))
    .sort(([a], [b]) => a.localeCompare(b))[0]
  return hit ? hit[1] : ''
}

export const brandFull = pick('logo-full')
export const brandMark = pick('logo-mark') || pick('logo')
export const brandInverseFull = pick('logo-inverse-full')
export const brandInverseMark = pick('logo-inverse-mark')
