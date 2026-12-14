const MARK_D = 'M22 186 L22 70 L110 12 L198 70 L198 186 L172 170 L172 84.9 L118 49.3 L118 130 L88 144 L88 58.5 L110 44 L50 83.5 L50 168 Z'
const ACC_POINTS = '150,39 182,60 182,26 150,5'
const esc = v => String(v ?? '').replace(/[&<>'"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[m]))
let uid = 0
const nextId = () => `ml${++uid}`

export function loader1Html({ caption = '', sub = '', className = '', compact = false } = {}) {
  const id = nextId()
  const g = `${id}g`, sh = `${id}sh`, clip = `${id}clip`
  const cls = ['ml-loader', 'ml-l1', compact ? 'is-compact' : '', className].filter(Boolean).join(' ')
  return `<div class="${cls}">
  <div class="ml-l1-stage" aria-hidden="true">
    <span class="ml-l1-orb"></span><span class="ml-l1-ripple"></span><span class="ml-l1-ripple r2"></span>
    <svg class="ml-l1-mark" viewBox="0 0 220 200" aria-hidden="true">
      <defs>
        <linearGradient id="${g}" x1="22" y1="12" x2="198" y2="186" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#36825F"/><stop offset=".5" stop-color="#2A6249"/><stop offset="1" stop-color="#1B4733"/></linearGradient>
        <linearGradient id="${sh}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <clipPath id="${clip}"><path d="${MARK_D}"/></clipPath>
      </defs>
      <path class="ml-l1-fill" fill="url(#${g})" d="${MARK_D}"/>
      <path class="ml-l1-stroke" pathLength="100" d="${MARK_D}"/>
      <g clip-path="url(#${clip})"><g transform="skewX(-16)"><rect class="ml-l1-sweep" x="-90" y="-40" width="58" height="280" fill="url(#${sh})"/></g></g>
      <polygon class="ml-l1-accent" points="${ACC_POINTS}"/>
    </svg>
  </div>
  <div class="ml-en ml-l1-en" aria-hidden="true">ME<span class="ml-mac">T</span>ALINO</div>
  <div class="ml-l1-tag" aria-hidden="true">BUILD <b>●</b> TRADE <b>●</b> GROW</div>
  <div class="ml-l1-bar" aria-hidden="true"><i></i></div>
  ${caption || sub ? `<p class="ml-l1-cap">${esc(caption)}${sub ? `<small>${esc(sub)}</small>` : ''}</p>` : ''}
</div>`
}

export function loader2Html({ label = 'در حال بارگذاری…', sub = '', className = '', compact = false, inline = false } = {}) {
  const cls = ['ml-loader', 'ml-l2', compact ? 'is-compact' : '', inline ? 'is-inline' : '', className].filter(Boolean).join(' ')
  return `<div class="${cls}">
  <div class="ml-l2-orb" aria-hidden="true">
    <span class="ml-l2-halo"></span><span class="ml-l2-ring"></span><span class="ml-l2-ring2"></span><span class="ml-l2-trail"></span>
    <span class="ml-l2-orbit"><i></i></span><span class="ml-l2-orbit b"><i></i></span>
    <div class="ml-l2-badge"><svg viewBox="0 0 220 200" aria-hidden="true"><path fill="#F6F2E9" d="${MARK_D}"/><polygon fill="#E0983F" points="${ACC_POINTS}"/></svg></div>
  </div>
  <div class="ml-l2-fa" aria-hidden="true">متالینو</div>
  <div class="ml-en ml-l2-en" aria-hidden="true">METALINO</div>
  <div class="ml-l2-dots" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="ml-l2-cap">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>
</div>`
}

export function loader3Html({ label = 'در حال آماده‌سازی…', sub = '', className = '', compact = false } = {}) {
  const id = nextId()
  const g = `${id}g`, sh = `${id}sh`, clip = `${id}clip`
  const paint = `fill="url(#${g})" stroke="url(#${g})"`
  const cls = ['ml-loader', 'ml-l3', compact ? 'is-compact' : '', className].filter(Boolean).join(' ')
  return `<div class="${cls}">
  <div class="ml-l3-stage" aria-hidden="true">
    <span class="ml-l3-glow"></span><span class="ml-l3-arc"></span>
    <svg class="ml-l3-mark" viewBox="0 0 220 200" aria-hidden="true">
      <defs>
        <linearGradient id="${g}" x1="22" y1="12" x2="198" y2="186" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#36825F"/><stop offset=".5" stop-color="#2A6249"/><stop offset="1" stop-color="#1B4733"/></linearGradient>
        <linearGradient id="${sh}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <clipPath id="${clip}"><path d="${MARK_D}"/></clipPath>
      </defs>
      <g class="ml-p ml-p-left"><path ${paint} d="M22 186 L22 70 L110 12 L110 44 L50 83.5 L50 168 Z"/></g>
      <g class="ml-p ml-p-right"><path ${paint} d="M198 70 L198 186 L172 170 L172 84.9 L110 44 L110 12 Z"/></g>
      <g class="ml-p ml-p-center"><path ${paint} d="M88 144 L88 58.5 L110 44 L118 49.3 L118 130 Z"/></g>
      <g clip-path="url(#${clip})"><g transform="skewX(-16)"><rect class="ml-l3-sweep" x="-90" y="-40" width="58" height="280" fill="url(#${sh})"/></g></g>
      <g class="ml-p ml-p-acc"><polygon fill="#E0983F" stroke="#E0983F" points="${ACC_POINTS}"/></g>
    </svg>
  </div>
  <div class="ml-en ml-l3-en" aria-hidden="true">ME<span class="ml-mac">T</span>ALINO</div>
  <div class="ml-l3-bar" aria-hidden="true"><i></i></div>
  <p class="ml-l3-cap">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</p>
</div>`
}

export function loader4Html({ caption = 'در حال ذوب و قالب‌گیری…', sub = '', className = '', compact = false, inline = false } = {}) {
  const id = nextId()
  const g = `${id}hot`, cool = `${id}cool`, sh = `${id}shine`, gl = `${id}glint`, clip = `${id}clip`
  const cls = ['ml-loader', 'ml-l4', compact ? 'is-compact' : '', inline ? 'is-inline' : '', className].filter(Boolean).join(' ')
  return `<div class="${cls}">
  <div class="ml-l4-stage" aria-hidden="true">
    <span class="ml-l4-heat"></span><span class="ml-l4-ping"></span>
    <svg class="ml-l4-mark" viewBox="0 0 220 200" aria-hidden="true">
      <defs>
        <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8CE8C"/><stop offset=".35" stop-color="#E7A14C"/><stop offset=".75" stop-color="#D08737"/><stop offset="1" stop-color="#A25F24"/></linearGradient>
        <linearGradient id="${cool}" x1="22" y1="12" x2="198" y2="186" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#36825F"/><stop offset=".5" stop-color="#2A6249"/><stop offset="1" stop-color="#1B4733"/></linearGradient>
        <linearGradient id="${sh}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <linearGradient id="${gl}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFE9C4" stop-opacity="0"/><stop offset=".5" stop-color="#FFE9C4" stop-opacity=".65"/><stop offset="1" stop-color="#FFE9C4" stop-opacity="0"/></linearGradient>
        <clipPath id="${clip}"><path d="${MARK_D}"/></clipPath>
      </defs>
      <path class="ml-l4-ghost" d="${MARK_D}"/>
      <g clip-path="url(#${clip})">
        <g class="ml-l4-liquid">
          <g class="ml-l4-wave back"><path fill="#C77E33" d="M0 14 Q27.5 6 55 14 T110 14 T165 14 T220 14 T275 14 T330 14 T385 14 T440 14 L440 260 L0 260 Z"/></g>
          <g class="ml-l4-wave front"><path fill="#E9A653" d="M0 18 Q27.5 10 55 18 T110 18 T165 18 T220 18 T275 18 T330 18 T385 18 T440 18 L440 260 L0 260 Z"/></g>
          <rect x="0" y="18" width="440" height="250" fill="url(#${g})"/>
          <g transform="skewX(-16)"><rect class="ml-l4-glint" x="-100" y="-30" width="56" height="290" fill="url(#${gl})"/></g>
        </g>
        <rect class="ml-l4-cool" x="0" y="0" width="220" height="200" fill="url(#${cool})"/>
      </g>
      <g clip-path="url(#${clip})"><g transform="skewX(-16)"><rect class="ml-l4-sweep" x="-90" y="-40" width="58" height="280" fill="url(#${sh})"/></g></g>
      <polygon class="ml-l4-accent" points="${ACC_POINTS}"/>
    </svg>
  </div>
  <div class="ml-en ml-l4-en" aria-hidden="true">ME<span class="ml-mac">T</span>ALINO</div>
  ${caption || sub ? `<p class="ml-l4-cap">${esc(caption)}${sub ? `<small>${esc(sub)}</small>` : ''}</p>` : ''}
</div>`
}

export function loader5Html({ caption = 'لطفاً کمی صبر کنید…', sub = '', className = '', compact = false, inline = false } = {}) {
  const cls = ['ml-loader', 'ml-l5', compact ? 'is-compact' : '', inline ? 'is-inline' : '', className].filter(Boolean).join(' ')
  const coin = (fill) => `<svg viewBox="0 0 220 200" aria-hidden="true"><path fill="${fill}" d="${MARK_D}"/><polygon fill="#E0983F" points="${ACC_POINTS}"/></svg>`
  return `<div class="${cls}">
  <div class="ml-l5-stage" aria-hidden="true">
    <span class="ml-l5-beam"></span><span class="ml-l5-ring"></span>
    <i class="ml-l5-star s1"></i><i class="ml-l5-star s2"></i><i class="ml-l5-star s3"></i><i class="ml-l5-star s4"></i>
    <div class="ml-l5-float"><div class="ml-l5-coin">
      <div class="ml-l5-face ml-l5-front">${coin('#23573F')}</div>
      <div class="ml-l5-face ml-l5-back">${coin('#F6F2E9')}</div>
    </div></div>
    <span class="ml-l5-shadow"></span>
  </div>
  <div class="ml-l5-fa" aria-hidden="true">متالینو</div>
  <div class="ml-en ml-l5-letters" aria-hidden="true"><span>M</span><span>E</span><span class="ml-mac">T</span><span>A</span><span>L</span><span>I</span><span>N</span><span>O</span></div>
  ${caption || sub ? `<p class="ml-l5-cap">${esc(caption)}${sub ? `<small>${esc(sub)}</small>` : ''}</p>` : ''}
</div>`
}

export function loader6Html({ caption = 'در حال اتصال…', sub = '', className = '', compact = false, inline = false } = {}) {
  const id = nextId()
  const g = `${id}g`, run = `${id}run`
  const cls = ['ml-loader', 'ml-l6', compact ? 'is-compact' : '', inline ? 'is-inline' : '', className].filter(Boolean).join(' ')
  return `<div class="${cls}">
  <div class="ml-l6-stage" aria-hidden="true">
    <span class="ml-l6-scan"></span><span class="ml-l6-ping"></span>
    <svg class="ml-l6-mark" viewBox="0 0 220 200" aria-hidden="true">
      <defs>
        <linearGradient id="${g}" x1="22" y1="12" x2="198" y2="186" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3B8C68"/><stop offset=".5" stop-color="#2A6249"/><stop offset="1" stop-color="#1B4733"/></linearGradient>
        <linearGradient id="${run}" x1="0" y1="0" x2="220" y2="200" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#F9D49B"/><stop offset=".5" stop-color="#EFA94F"/><stop offset="1" stop-color="#D98A36"/></linearGradient>
      </defs>
      <path class="ml-l6-ghost" d="${MARK_D}"/>
      <path class="ml-l6-fill" fill="url(#${g})" d="${MARK_D}"/>
      <path class="ml-l6-run" fill="none" stroke="url(#${run})" stroke-width="4.5" pathLength="100" d="${MARK_D}"/>
      <path class="ml-l6-run b" fill="none" stroke="#7CE0B4" stroke-width="2.5" pathLength="100" d="${MARK_D}"/>
      <polygon class="ml-l6-accent" points="${ACC_POINTS}"/>
    </svg>
  </div>
  <div class="ml-en ml-l6-en" aria-hidden="true">ME<span class="ml-mac">T</span>ALINO</div>
  ${caption || sub ? `<p class="ml-l6-cap">${esc(caption)}${sub ? `<small>${esc(sub)}</small>` : ''}</p>` : ''}
</div>`
}

export function loader7Html({ caption = 'در حال بارگذاری…', sub = '', className = '', compact = false, inline = false } = {}) {
  const id = nextId()
  const g = `${id}g`
  const cls = ['ml-loader', 'ml-l7', compact ? 'is-compact' : '', inline ? 'is-inline' : '', className].filter(Boolean).join(' ')
  return `<div class="${cls}">
  <div class="ml-l7-stage" aria-hidden="true">
    <span class="ml-l7-halo"></span>
    <div class="ml-l7-gyro">
      <div class="ml-l7-plane pa"><span class="ml-l7-ring ra"><i class="ml-l7-bead"></i></span></div>
      <div class="ml-l7-plane pb"><span class="ml-l7-ring rb"><i class="ml-l7-bead"></i></span></div>
      <div class="ml-l7-core">
        <svg viewBox="0 0 220 200" aria-hidden="true">
          <defs><linearGradient id="${g}" x1="22" y1="12" x2="198" y2="186" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3B8C68"/><stop offset=".5" stop-color="#2A6249"/><stop offset="1" stop-color="#1B4733"/></linearGradient></defs>
          <path fill="url(#${g})" d="${MARK_D}"/>
          <polygon fill="#E5A14E" points="${ACC_POINTS}"/>
        </svg>
      </div>
    </div>
  </div>
  <div class="ml-en ml-l7-letters" aria-hidden="true"><span>M</span><span>E</span><span class="ml-mac">T</span><span>A</span><span>L</span><span>I</span><span>N</span><span>O</span></div>
  ${caption || sub ? `<p class="ml-l7-cap">${esc(caption)}${sub ? `<small>${esc(sub)}</small>` : ''}</p>` : ''}
</div>`
}

const VARIANT_LOADERS = {
  l4: { dark: true, html: loader4Html },
  l5: { dark: false, html: loader5Html },
  l6: { dark: true, html: loader6Html },
  l7: { dark: true, html: loader7Html }
}

export function sectionLoaderHtml(text = 'در حال دریافت اطلاعات…', { className = '', inline = false, minHeight = '', variant = 'l2' } = {}) {
  const key = String(variant || 'l2')
  const cls = ['ml-section-loader', inline ? 'is-inline' : '', className].filter(Boolean).join(' ')
  const style = minHeight && !inline ? ` style="min-height:${esc(minHeight)}"` : ''
  let inner
  const v = !inline || VARIANT_LOADERS[key] ? VARIANT_LOADERS[key] : null
  if (key === 'l2' || !v) {
    inner = inline ? loader2Html({ label: text, inline: true }) : loader2Html({ label: text, compact: true })
  } else {
    const panelCls = ['ml-loader-panel', v.dark ? 'is-dark' : '', inline ? 'is-inline' : ''].filter(Boolean).join(' ')
    inner = `<div class="${panelCls}">${v.html({ caption: text, compact: true, inline })}</div>`
  }
  return `<div class="${cls}" role="status" aria-live="polite" aria-busy="true"${style}>${inner}</div>`
}

const AUTH_LOADER_RENDERERS = {
  l1: o => loader1Html({ caption: o.label, sub: o.sub, compact: true }),
  l2: o => loader2Html({ label: o.label, sub: o.sub, compact: true }),
  l3: o => loader3Html({ label: o.label, sub: o.sub, compact: true }),
  l4: o => loader4Html({ caption: o.label, sub: o.sub, compact: true }),
  l5: o => loader5Html({ caption: o.label, sub: o.sub, compact: true }),
  l6: o => loader6Html({ caption: o.label, sub: o.sub, compact: true }),
  l7: o => loader7Html({ caption: o.label, sub: o.sub, compact: true })
}
const AUTH_LOADER_DARK = { l1: true, l2: false, l3: true, l4: true, l5: false, l6: true, l7: true }
export const AUTH_LOADER_VARIANTS = Object.freeze(['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7'])
export const AUTH_LOADER_STORAGE_KEY = 'sazeyar.authLoaderIndex'

function authStorage(storage) {
  if (storage !== undefined) return storage
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function normalizeAuthLoaderVariant(value) {
  return AUTH_LOADER_VARIANTS.includes(value) ? value : 'l3'
}

export function currentAuthLoaderVariant(storage) {
  let index = 0
  try {
    const raw = authStorage(storage)?.getItem?.(AUTH_LOADER_STORAGE_KEY)
    const parsed = Number.parseInt(raw ?? '', 10)
    if (Number.isFinite(parsed) && parsed >= 0) index = parsed % AUTH_LOADER_VARIANTS.length
  } catch {}
  return AUTH_LOADER_VARIANTS[index]
}

export function rotateAuthLoaderVariant(storage) {
  const store = authStorage(storage)
  const variant = currentAuthLoaderVariant(store)
  const next = (AUTH_LOADER_VARIANTS.indexOf(variant) + 1) % AUTH_LOADER_VARIANTS.length
  try { store?.setItem?.(AUTH_LOADER_STORAGE_KEY, String(next)) } catch {}
  return variant
}

export function authGateLoaderHtml(text = 'در حال آماده‌سازی حساب شما…', { variant = '', minHeight = '60vh' } = {}) {
  const v = normalizeAuthLoaderVariant(variant || currentAuthLoaderVariant())
  const style = minHeight ? ` style="min-height:${esc(minHeight)}"` : ''
  const panelCls = ['ml-loader-panel', AUTH_LOADER_DARK[v] ? 'is-dark' : ''].filter(Boolean).join(' ')
  return `<div class="ml-section-loader ml-auth-gate" role="status" aria-live="polite" aria-busy="true" data-ml-auth-loader="${v}"${style}><div class="${panelCls}">${AUTH_LOADER_RENDERERS[v]({ label: text })}</div></div>`
}

export function authLoadingOverlayHtml({ label = 'در حال پردازش درخواست…', sub = '', variant = '' } = {}) {
  const v = normalizeAuthLoaderVariant(variant || currentAuthLoaderVariant())
  return `<div class="ml-auth-loading" role="status" aria-live="assertive" aria-busy="true" data-ml-auth-loading data-ml-auth-loader="${v}">${AUTH_LOADER_RENDERERS[v]({ label, sub })}</div>`
}

export function dismissSplash() {
  const el = document.getElementById('mlSplash')
  if (!el || el.dataset.mlDismissed) return
  el.dataset.mlDismissed = '1'
  el.classList.add('is-done')
  el.setAttribute('aria-hidden', 'true')
  setTimeout(() => el.remove(), 650)
}

const IMG_SKIP = '[data-ml-no-loader], .ml-no-loader, .ml-splash img'
let imageLoadersInstalled = false

function markImage(img) {
  if (!(img instanceof HTMLImageElement)) return
  if (img.closest(IMG_SKIP)) return
  const src = img.getAttribute('src')
  if (!src) { delete img.dataset.mlImg; return }
  if (img.naturalWidth > 0) img.dataset.mlImg = 'loaded'
  else if (img.complete && img.currentSrc) img.dataset.mlImg = 'error'
  else img.dataset.mlImg = 'loading'
}

export function installImageLoaders() {
  if (imageLoadersInstalled || typeof document === 'undefined') return
  imageLoadersInstalled = true

  document.addEventListener('load', event => {
    const img = event.target
    if (!(img instanceof HTMLImageElement) || img.closest(IMG_SKIP)) return
    img.dataset.mlImg = 'loaded'
  }, true)

  document.addEventListener('error', event => {
    const img = event.target
    if (!(img instanceof HTMLImageElement) || img.closest(IMG_SKIP)) return
    img.dataset.mlImg = 'error'
  }, true)

  const scan = node => {
    if (node.nodeType !== 1) return
    if (node.tagName === 'IMG') { markImage(node); return }
    if (typeof node.querySelectorAll === 'function') node.querySelectorAll('img').forEach(markImage)
  }
  document.querySelectorAll('img').forEach(markImage)

  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') {
        const img = record.target
        if (!(img instanceof HTMLImageElement) || img.closest(IMG_SKIP)) continue
        if (img.complete && img.naturalWidth > 0) img.dataset.mlImg = 'loaded'
        else img.dataset.mlImg = 'loading'
      } else {
        record.addedNodes.forEach(scan)
      }
    }
  })
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src', 'srcset']
  })
}
