export const IOS_STEPS = Object.freeze([
  'صفحهٔ متالینو را در مرورگر سافاری باز کنید.',
  'دکمهٔ اشتراک‌گذاری (مربع با فلش رو به بالا) را در نوار پایین بزنید.',
  'در منو، «افزودن به صفحهٔ اصلی» را انتخاب کنید.',
  'روی «افزودن» بزنید تا آیکون متالینو روی صفحهٔ اصلی ساخته شود.'
])

export const ANDROID_STEPS = Object.freeze([
  'صفحهٔ متالینو را در مرورگر کروم باز کنید.',
  'منوی سه‌نقطهٔ بالای مرورگر را بزنید.',
  'گزینهٔ «نصب برنامه» یا «افزودن به صفحهٔ اصلی» را انتخاب کنید.',
  'در پنجرهٔ بازشده روی «نصب» یا «افزودن» بزنید.'
])

const SHARE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m8 8 4-4 4 4"/><path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>'
const MENU_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/></svg>'

let deferredPrompt = null
let installedEvent = false
let initialized = false
let modalOpener = null

export function detectPlatform(ua = '', touchPoints = 0) {
  const text = String(ua || '')
  if (/iphone|ipad|ipod/i.test(text)) return 'ios'
  if (/macintosh/i.test(text) && Number(touchPoints) > 1) return 'ios'
  if (/android/i.test(text)) return 'android'
  return 'other'
}

export function isStandalone(matchMediaFn = null) {
  try {
    const standalone = typeof matchMediaFn === 'function'
      ? matchMediaFn('(display-mode: standalone)').matches
      : typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches
    return Boolean(standalone || (typeof navigator !== 'undefined' && navigator.standalone === true))
  } catch {
    return false
  }
}

export function getPwaState() {
  const platform = detectPlatform(
    typeof navigator !== 'undefined' ? navigator.userAgent : '',
    typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0
  )
  const installed = installedEvent || isStandalone()
  return { installed, platform, canPrompt: !installed && Boolean(deferredPrompt) }
}

export function pwaStepsHtml(steps) {
  return `<ol class="pwa-steps">${steps.map(step => `<li>${step}</li>`).join('')}</ol>`
}

export function pwaPlatformCardsHtml(platform = 'other') {
  return `<div class="pwa-platforms">
    <section class="pwa-platform-card${platform === 'ios' ? ' is-current' : ''}" data-pwa-platform="ios">
      <div class="pwa-platform-head"><span class="pwa-platform-icon">${SHARE_ICON}</span><div><b>آیفون و آیپد</b><small>مرورگر سافاری${platform === 'ios' ? ' · دستگاه شما' : ''}</small></div></div>
      ${pwaStepsHtml(IOS_STEPS)}
    </section>
    <section class="pwa-platform-card${platform === 'android' ? ' is-current' : ''}" data-pwa-platform="android">
      <div class="pwa-platform-head"><span class="pwa-platform-icon">${MENU_ICON}</span><div><b>اندروید</b><small>مرورگر کروم${platform === 'android' ? ' · دستگاه شما' : ''}</small></div></div>
      ${pwaStepsHtml(ANDROID_STEPS)}
    </section>
  </div>`
}

export function pwaInstallSectionHtml() {
  return `<section class="mt-surface mt-panel pwa-install-section" data-pwa-section>
    <div class="mt-panel-head"><div><h2>نصب متالینو روی گوشی</h2><p>متالینو را مثل یک اپلیکیشن روی صفحهٔ اصلی آیفون یا اندروید نصب کنید و سریع‌تر بازش کنید.</p></div><span class="mt-badge mt-badge--primary">وب‌اپ</span></div>
    <div class="pwa-install-cta"><button class="mt-btn mt-btn--primary" type="button" data-pwa-install>نصب متالینو روی گوشی</button><small>راهنمای گام‌به‌گام نصب برای آیفون و اندروید نمایش داده می‌شود.</small></div>
    ${pwaPlatformCardsHtml('other')}
  </section>`
}

export function pwaModalBodyHtml(state = getPwaState()) {
  const platform = state.platform
  const intro = state.installed
    ? `<div class="pwa-installed" role="status"><b>متالینو روی این دستگاه نصب است.</b><span>می‌توانید برنامه را از روی صفحهٔ اصلی یا فهرست برنامه‌ها باز کنید.</span></div>`
    : state.canPrompt
      ? `<div class="pwa-direct"><button class="pwa-primary-btn" type="button" data-pwa-install-cta>نصب مستقیم متالینو</button><small>اگر پنجرهٔ نصب باز نشد، از راهنمای زیر استفاده کنید.</small></div>`
      : `<p class="pwa-modal-lead">برای نصب روی گوشی، مرورگر مناسب دستگاه خود را باز کنید و مراحل زیر را انجام دهید.</p>`
  return `${intro}${pwaPlatformCardsHtml(platform)}`
}

function currentModal() {
  return typeof document !== 'undefined' ? document.getElementById('pwaInstallModal') : null
}

export function closePwaModal() {
  const modal = currentModal()
  if (!modal) return
  modal.classList.remove('is-open')
  modal.setAttribute('aria-hidden', 'true')
  modal.inert = true
  document.body.classList.remove('pwa-modal-open')
  const visible = element => Boolean(element && document.contains(element) && element.getClientRects().length && !element.closest('[inert]') && getComputedStyle(element).visibility !== 'hidden')
  const opener = visible(modalOpener) ? modalOpener : [...document.querySelectorAll('[data-pwa-install]')].find(visible) || null
  modalOpener = null
  if (opener && typeof opener.focus === 'function') opener.focus({ preventScroll: true })
}

export function openPwaModal() {
  if (typeof document === 'undefined') return
  ensureModal()
  const modal = currentModal()
  if (!modal) return
  if (!modal.classList.contains('is-open')) {
    const active = document.activeElement
    modalOpener = active?.closest?.('[data-pwa-install]') || modalOpener || active || null
  }
  try { window.app?.closeMenus?.() } catch {}
  const body = modal.querySelector('[data-pwa-modal-body]')
  if (body) body.innerHTML = pwaModalBodyHtml(getPwaState())
  modal.inert = false
  modal.removeAttribute('inert')
  modal.classList.add('is-open')
  modal.setAttribute('aria-hidden', 'false')
  document.body.classList.add('pwa-modal-open')
  requestAnimationFrame(() => modal.querySelector('.pwa-modal-close, [data-pwa-install-cta]')?.focus({ preventScroll: true }))
}

async function runPrompt() {
  if (!deferredPrompt) return
  const promptEvent = deferredPrompt
  deferredPrompt = null
  try {
    promptEvent.prompt()
    const choice = await promptEvent.userChoice.catch(() => null)
    if (choice?.outcome === 'accepted') installedEvent = true
  } catch {}
  const modal = currentModal()
  const body = modal?.querySelector('[data-pwa-modal-body]')
  if (body) body.innerHTML = pwaModalBodyHtml(getPwaState())
}

function ensureModal() {
  if (typeof document === 'undefined' || document.getElementById('pwaInstallModal')) return
  const wrapper = document.createElement('div')
  wrapper.innerHTML = `<div class="pwa-modal" id="pwaInstallModal" role="dialog" aria-modal="true" aria-labelledby="pwaModalTitle" aria-hidden="true" inert>
    <div class="pwa-modal-backdrop" data-pwa-close></div>
    <div class="pwa-modal-panel">
      <div class="pwa-modal-head">
        <div><span class="pwa-modal-eyebrow">متالینو روی گوشی</span><h2 id="pwaModalTitle">نصب وب‌اپ متالینو</h2></div>
        <button class="pwa-modal-close" type="button" data-pwa-close aria-label="بستن راهنمای نصب"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="pwa-modal-body" data-pwa-modal-body>${pwaModalBodyHtml(getPwaState())}</div>
    </div>
  </div>`
  document.body.appendChild(wrapper.firstElementChild)
}

export function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  if (typeof window !== 'undefined' && !window.isSecureContext) return
  const base = import.meta.env.BASE_URL || './'
  const swUrl = new URL(`${base}sw.js`, window.location.href).href
  navigator.serviceWorker.register(swUrl).catch(() => {})
}

export function initPwa({ enableServiceWorker = false, onInstalled = null } = {}) {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  ensureModal()
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    deferredPrompt = event
    const body = currentModal()?.querySelector('[data-pwa-modal-body]')
    if (body && currentModal()?.classList.contains('is-open')) body.innerHTML = pwaModalBodyHtml(getPwaState())
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    installedEvent = true
    const modal = currentModal()
    const body = modal?.querySelector('[data-pwa-modal-body]')
    if (body && modal?.classList.contains('is-open')) body.innerHTML = pwaModalBodyHtml(getPwaState())
    try { onInstalled?.() } catch {}
  })
  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null
    if (!target) return
    if (target.closest('[data-pwa-install]')) {
      event.preventDefault()
      modalOpener = target.closest('[data-pwa-install]')
      openPwaModal()
      return
    }
    if (target.closest('[data-pwa-install-cta]')) {
      event.preventDefault()
      void runPrompt()
      return
    }
    if (target.closest('[data-pwa-close]')) {
      event.preventDefault()
      closePwaModal()
    }
  })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && currentModal()?.classList.contains('is-open')) {
      event.preventDefault()
      closePwaModal()
    }
  })
  if (enableServiceWorker) registerServiceWorker()
}
