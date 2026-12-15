// آموزش مرحله‌به‌مرحلهٔ صفحه‌ها: لایهٔ کم‌نور، برجسته‌سازی یک بخش و کارت توضیح فارسی.
import { TOURS, genericTour } from './tours.js'
import { ACCOUNT_AUTO_LIMIT, canAutoTour, ensureDeviceId, deviceSeen, markDeviceSeen, isMobileViewport } from './tourLimits.js'

const AUTO_KEY = 'metalino.tour.auto'
const LOGIN_KEY = id => `metalino.tour.logins.${id}`
const COUNTED_KEY = id => `metalino.tour.counted.${id}`
const STYLE_ID = 'sy-tour-styles'
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const autoEnabled = () => { try { return localStorage.getItem(AUTO_KEY) !== '0' } catch { return true } }
const setAuto = on => { try { localStorage.setItem(AUTO_KEY, on ? '1' : '0') } catch { /* ignore */ } }
const loginCount = id => {
  if (!id) return 0
  try { return Number(localStorage.getItem(LOGIN_KEY(id))) || 0 } catch { return 0 }
}
// One count per tab session (survives reloads), so the auto tutorial stops
// after the first three logged-in visits instead of every refresh.
const markVisit = id => {
  if (!id) return
  try {
    if (sessionStorage.getItem(COUNTED_KEY(id)) === '1') return
    sessionStorage.setItem(COUNTED_KEY(id), '1')
    localStorage.setItem(LOGIN_KEY(id), String(loginCount(id) + 1))
  } catch { /* ignore */ }
}
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

const CSS = `
.syt-launch{position:fixed;z-index:150;left:1.1rem;bottom:9.2rem;display:inline-flex;align-items:center;gap:.4rem;padding:.5rem .75rem;border-radius:999px;border:1px solid var(--color-forest-700,#1f6b4d);background:var(--t-surface,#fff);color:var(--color-forest-800,#154c37);font:inherit;font-size:.72rem;font-weight:800;box-shadow:0 6px 20px rgba(6,40,28,.18);cursor:pointer;direction:rtl}
body.dsk-active .syt-launch{bottom:4.6rem}
body.dsk-active:not(:has(.guide-dock)) .syt-launch{bottom:1.1rem}
body.dsk-active:has(.ux-tray) .syt-launch{bottom:8.6rem}
body:has(.guide-dock .gd-panel) .syt-launch{display:none}
body.has-mobile-dock .syt-launch{display:none}
.syt-launch b{display:grid;place-items:center;width:1.35rem;height:1.35rem;border-radius:999px;background:var(--color-forest-900,#0f3d2c);color:#fff;font-size:.8rem;font-weight:900}
.syt-launch:hover{border-color:var(--color-forest-500,#2b8060);transform:translateY(-1px)}
.syt-launch[hidden]{display:none}
body.ux-lock .syt-launch{visibility:hidden}
@media(max-width:640px){.syt-launch{display:none}}
#sytRoot{position:fixed;inset:0;z-index:400;direction:rtl;font-family:inherit;isolation:isolate}
#sytRoot .syt-ring{position:absolute;left:0;top:0;border-radius:14px;border:2px solid #7ee2b0;box-shadow:0 0 0 9999px rgba(5,25,18,.7),0 0 0 4px rgba(126,226,176,.18);transition:transform .2s ease,width .2s ease,height .2s ease;pointer-events:none}
#sytRoot .syt-card{position:absolute;z-index:2;box-sizing:border-box;background:var(--t-surface,#fff);color:var(--color-ink,#15241d);border:1px solid var(--color-line,#dbe4dd);border-radius:16px;box-shadow:0 24px 60px rgba(3,20,14,.38);padding:.95rem 1rem .75rem;max-height:calc(100vh - 24px);overflow:auto;text-align:right}
#sytRoot .syt-card:focus{outline:none}
#sytRoot .syt-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:.4rem}
#sytRoot .syt-kicker{font-size:.66rem;font-weight:900;color:var(--color-forest-700,#1f6b4d)}
#sytRoot .syt-count{font-size:.66rem;font-weight:800;color:var(--color-mute,#64736b);white-space:nowrap}
#sytRoot .syt-title{margin:0 0 .35rem;font-size:1rem;font-weight:900;line-height:1.7;color:var(--color-forest-950,#0a2e22)}
#sytRoot .syt-body{margin:0;font-size:.76rem;line-height:2;color:var(--color-ink-2,#3c4a42)}
#sytRoot .syt-dots{display:flex;gap:.25rem;margin:.7rem 0 .65rem;flex-wrap:wrap}
#sytRoot .syt-dot{width:.42rem;height:.42rem;border-radius:999px;background:var(--color-paper-2,#e9eee9);border:1px solid var(--color-line,#dbe4dd)}
#sytRoot .syt-dot.is-on{background:var(--color-forest-700,#1f6b4d);border-color:transparent;width:1rem}
#sytRoot .syt-actions{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}
#sytRoot .syt-actions .syt-gap{flex:1}
#sytRoot .syt-btn{min-height:2.2rem;padding:.35rem .75rem;border-radius:.65rem;border:1px solid var(--color-line,#dbe4dd);background:var(--t-surface,#fff);color:var(--color-ink,#15241d);font:inherit;font-size:.7rem;font-weight:800;cursor:pointer}
#sytRoot .syt-btn:hover{border-color:var(--color-forest-500,#2b8060)}
#sytRoot .syt-btn:disabled{opacity:.45;cursor:default}
#sytRoot .syt-btn--skip{border-color:transparent;background:transparent;color:var(--color-mute,#64736b);padding-inline:.2rem}
@media(max-width:1023px),(pointer:coarse){#sytRoot .syt-btn{min-height:2.75rem;min-width:2.75rem;font-size:.76rem}}
#sytRoot .syt-btn--next{border-color:transparent;background:var(--color-forest-800,#154c37);color:#fff}
#sytRoot .syt-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.35rem;margin-top:.7rem;padding-top:.55rem;border-top:1px solid var(--color-line,#dbe4dd)}
#sytRoot .syt-foot label{display:inline-flex;align-items:center;gap:.35rem;font-size:.64rem;font-weight:700;color:var(--color-mute,#64736b);cursor:pointer;min-height:2.6rem}
#sytRoot .syt-foot input{width:auto;margin:0}
#sytRoot .syt-hint{font-size:.6rem;color:var(--color-mute,#64736b)}
@media(max-width:640px){
 #sytRoot .syt-card{padding:.8rem .85rem .7rem;border-radius:14px}
 #sytRoot .syt-title{font-size:.92rem}
 #sytRoot .syt-body{font-size:.72rem;line-height:1.95}
 #sytRoot .syt-hint{display:none}
}
@media(prefers-reduced-motion:reduce){
 #sytRoot .syt-ring{transition:none}
 .syt-launch:hover{transform:none}
}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

function boxVisible(el) {
  if (!el || !el.isConnected) return false
  const r = el.getBoundingClientRect()
  if (r.width < 6 || r.height < 6) return false
  const s = getComputedStyle(el)
  return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity || 1) > 0.05
}

function pickElement(step) {
  if (!step) return null
  if (typeof step.target === 'function') {
    const out = step.target()
    const list = Array.isArray(out) ? out : [out]
    return list.find(boxVisible) || null
  }
  if (step.heading) {
    const heads = [...document.querySelectorAll('main h1, main h2, main h3, main h4, .pg-head h1, .c3d-subhead')]
    const head = heads.find(h => h.textContent.trim().includes(step.heading))
    if (head) {
      const frame = head.closest('section, article, form, .panel')
      if (boxVisible(frame)) return frame
      return boxVisible(head) ? head : null
    }
  }
  const list = Array.isArray(step.target) ? step.target : [step.target]
  for (const sel of list) {
    const el = document.querySelector(sel)
    if (boxVisible(el)) return el
  }
  return null
}

export function initTour() {
  if (typeof document === 'undefined') return { beforeRender() {}, afterRender() {}, start() {}, close() {} }
  ensureStyles()

  const launcher = document.createElement('button')
  launcher.type = 'button'
  launcher.className = 'syt-launch'
  launcher.hidden = true
  launcher.setAttribute('aria-label', 'آموزش مرحله‌به‌مرحلهٔ این صفحه')
  launcher.innerHTML = '<b aria-hidden="true">؟</b><span>آموزش این صفحه</span>'
  document.body.appendChild(launcher)

  const S = {
    view: '', title: '', loggedIn: false, userId: '',
    lastView: '', has: false,
    active: false, resolved: [], index: 0, target: null,
    root: null, ring: null, card: null, pending: false, reTries: 0,
    timer: 0, tries: 0, raf: 0, returnFocus: null
  }

  const buildSteps = () => {
    const curated = TOURS[S.view]
    if (curated) return curated.map(step => ({ ...step, loggedIn: S.loggedIn }))
    return genericTour(S.view, { loggedIn: S.loggedIn, title: S.title })
  }

  const resolve = steps => {
    if (!steps) return []
    return steps.map(step => {
      if (step.when === 'user' && !S.loggedIn) return null
      if (step.when === 'guest' && S.loggedIn) return null
      const el = pickElement(step)
      return el ? { step, el } : null
    }).filter(Boolean)
  }

  const refreshLauncher = () => {
    launcher.hidden = !S.has || S.active
  }

  const position = () => {
    if (!S.active || !S.root || !S.target || !S.target.isConnected) return
    const el = S.target
    const vw = document.documentElement.clientWidth || window.innerWidth
    const vh = document.documentElement.clientHeight || window.innerHeight
    const r = el.getBoundingClientRect()
    const left = clamp(r.left - 6, 4, vw - 12)
    const top = clamp(r.top - 6, 4, vh - 12)
    const right = clamp(r.right + 6, left + 12, vw - 4)
    const bottom = clamp(r.bottom + 6, top + 12, vh - 4)
    const ring = S.ring
    ring.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
    ring.style.width = `${Math.round(right - left)}px`
    ring.style.height = `${Math.round(bottom - top)}px`
    ring.style.borderRadius = r.height > vh * 0.5 ? '18px' : '14px'

    const card = S.card
    const gap = 14
    card.style.visibility = 'hidden'
    card.style.left = '0px'
    card.style.top = '0px'
    card.style.right = 'auto'
    card.style.bottom = 'auto'
    card.style.width = `${Math.min(370, vw - 24)}px`
    card.style.maxHeight = `${Math.max(180, vh - 24)}px`
    const cardH = card.offsetHeight
    const cardW = card.offsetWidth

    let mode = 'below'
    if (r.height > vh * 0.6) mode = 'sheet'
    else if (bottom + gap + cardH <= vh - 10) mode = 'below'
    else if (top - gap - cardH >= 10) mode = 'above'
    else mode = 'sheet'

    if (mode === 'sheet') {
      card.style.width = 'auto'
      card.style.left = '12px'
      card.style.right = '12px'
      card.style.top = 'auto'
      card.style.bottom = '12px'
      card.style.maxHeight = `${Math.round(vh * 0.52)}px`
    } else {
      let x = Math.round(r.left + r.width / 2 - cardW / 2)
      x = clamp(x, 12, Math.max(12, vw - cardW - 12))
      let y = mode === 'below' ? Math.round(bottom + gap) : Math.round(top - gap - cardH)
      y = clamp(y, 10, Math.max(10, vh - cardH - 10))
      card.style.left = `${x}px`
      card.style.top = `${y}px`
    }
    card.style.visibility = 'visible'
  }

  const schedulePosition = () => {
    if (S.raf) return
    S.raf = requestAnimationFrame(() => { S.raf = 0; position() })
  }

  const paintStep = () => {
    const item = S.resolved[S.index]
    if (!item) return
    const total = S.resolved.length
    S.target = item.el
    S.card.querySelector('.syt-title').textContent = item.step.title
    S.card.querySelector('.syt-body').textContent = item.step.body
    S.card.querySelector('.syt-count').textContent = `گام ${fa(S.index + 1)} از ${fa(total)}`
    const dots = S.card.querySelector('.syt-dots')
    dots.innerHTML = S.resolved.map((_, i) => `<span class="syt-dot${i === S.index ? ' is-on' : ''}"></span>`).join('')
    const prev = S.card.querySelector('[data-syt="prev"]')
    const next = S.card.querySelector('[data-syt="next"]')
    prev.disabled = S.index === 0
    next.textContent = S.index === total - 1 ? 'پایان' : 'بعدی'
    const inView = (() => {
      const r = item.el.getBoundingClientRect()
      const vh = document.documentElement.clientHeight || window.innerHeight
      return r.top >= 8 && r.bottom <= vh - 8
    })()
    if (!inView) item.el.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' })
    requestAnimationFrame(position)
    setTimeout(position, reduceMotion() ? 40 : 280)
  }

  const onKey = event => {
    if (!S.active) return
    if (event.key === 'Escape') { event.preventDefault(); close('escape'); return }
    if (event.key !== 'Tab') return
    const focusables = [...S.card.querySelectorAll('button:not([disabled]), input, [href]')].filter(el => el.offsetParent !== null)
    if (!focusables.length) return
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === S.card)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  const close = (_reason = 'close', { restore = true } = {}) => {
    clearTimeout(S.timer)
    S.timer = 0
    if (!S.active) { refreshLauncher(); return }
    S.active = false
    S.reTries = 0
    S.target = null
    S.resolved = []
    S.index = 0
    document.removeEventListener('keydown', onKey, true)
    window.removeEventListener('scroll', schedulePosition, true)
    window.removeEventListener('resize', schedulePosition)
    S.root?.remove()
    S.root = null
    S.ring = null
    S.card = null
    if (restore && S.returnFocus && S.returnFocus.isConnected) {
      try { S.returnFocus.focus({ preventScroll: true }) } catch { /* ignore */ }
    }
    S.returnFocus = null
    refreshLauncher()
  }

  const startResolved = list => {
    if (S.active || !list.length) return
    if (S.pending && isMobileViewport(window.innerWidth)) markDeviceSeen(localStorage, ensureDeviceId(localStorage))
    S.pending = false
    S.active = true
    S.returnFocus = document.activeElement
    S.resolved = list
    S.index = 0

    const root = document.createElement('div')
    root.id = 'sytRoot'
    root.setAttribute('role', 'dialog')
    root.setAttribute('aria-modal', 'true')
    root.setAttribute('aria-labelledby', 'sytTitle')
    root.setAttribute('aria-describedby', 'sytBody')
    root.innerHTML = `<div class="syt-ring" aria-hidden="true"></div>
      <section class="syt-card" tabindex="-1">
        <div class="syt-head"><span class="syt-kicker">آموزش این صفحه</span><span class="syt-count"></span></div>
        <h2 class="syt-title" id="sytTitle"></h2>
        <p class="syt-body" id="sytBody"></p>
        <div class="syt-dots" aria-hidden="true"></div>
        <div class="syt-actions">
          <button type="button" class="syt-btn syt-btn--skip" data-syt="skip">رد کردن</button>
          <span class="syt-gap"></span>
          <button type="button" class="syt-btn" data-syt="prev">قبلی</button>
          <button type="button" class="syt-btn syt-btn--next" data-syt="next">بعدی</button>
        </div>
        <div class="syt-foot">
          <label><input type="checkbox" data-syt="auto"> نمایش خودکار در ورودهای بعدی</label>
          <span class="syt-hint">دکمهٔ آموزش همیشه در پایین صفحه است</span>
        </div>
      </section>`
    document.body.appendChild(root)
    S.root = root
    S.ring = root.querySelector('.syt-ring')
    S.card = root.querySelector('.syt-card')
    S.card.querySelector('[data-syt="auto"]').checked = autoEnabled()

    root.addEventListener('click', event => {
      const act = event.target.closest('[data-syt]')?.dataset.syt
      if (!act || act === 'auto') return
      if (act === 'next') {
        if (S.index >= S.resolved.length - 1) { close('finish'); return }
        S.index += 1
        paintStep()
      } else if (act === 'prev') {
        if (S.index === 0) return
        S.index -= 1
        paintStep()
      } else if (act === 'skip') {
        close('skip')
      }
    })
    root.addEventListener('change', event => {
      if (event.target.matches('[data-syt="auto"]')) setAuto(event.target.checked)
    })

    document.addEventListener('keydown', onKey, true)
    window.addEventListener('scroll', schedulePosition, true)
    window.addEventListener('resize', schedulePosition)
    paintStep()
    S.card.focus({ preventScroll: true })
    setTimeout(schedulePosition, 700)
    setTimeout(schedulePosition, 1400)
    refreshLauncher()
  }

  const start = () => {
    clearTimeout(S.timer)
    const steps = buildSteps()
    const list = resolve(steps)
    if (!list.length) return false
    startResolved(list)
    return true
  }

  launcher.addEventListener('click', () => { start() })

  const retry = () => {
    if (S.tries >= 8) return
    S.tries += 1
    clearTimeout(S.timer)
    S.timer = setTimeout(attempt, 450)
  }

  const attempt = () => {
    S.timer = 0
    if (S.active || !S.pending || !S.has) return
    if (!autoEnabled()) { S.pending = false; return }
    if (document.visibilityState !== 'visible') return
    const drawer = document.getElementById('drawer')
    if (document.querySelector('.modal-backdrop, .welcome-quiz') || document.body.classList.contains('ux-lock') || (drawer && !drawer.classList.contains('pointer-events-none'))) { retry(); return }
    const active = document.activeElement
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) { retry(); return }
    const steps = buildSteps()
    const list = resolve(steps)
    const need = Math.min(2, list.length || 1)
    if (list.length >= need) { startResolved(list); return }
    if (S.tries >= 8 && list.length >= 1) { startResolved(list); return }
    if (S.tries >= 8) { S.pending = false; return }
    retry()
  }

  const beforeRender = view => {
    clearTimeout(S.timer)
    S.timer = 0
    if (S.active && view && view !== S.view) close('render', { restore: false })
  }

  const reattach = () => {
    if (!S.active || !S.card) return false
    const list = resolve(buildSteps())
    if (!list.length) {
      if (S.reTries < 8) { S.reTries += 1; S.timer = setTimeout(reattach, 450); return true }
      close('render', { restore: false })
      return false
    }
    S.reTries = 0
    const currentTitle = S.resolved[S.index]?.step.title
    let idx = list.findIndex(item => item.step.title === currentTitle)
    if (idx < 0) idx = Math.min(S.index, list.length - 1)
    S.resolved = list
    S.index = idx
    paintStep()
    return true
  }

  const afterRender = (view, { title = '', loggedIn = false, userId = '' } = {}) => {
    const entry = view !== S.lastView
    S.view = view
    S.title = title
    S.loggedIn = Boolean(loggedIn)
    S.userId = userId || ''
    S.lastView = view
    const mobile = isMobileViewport(window.innerWidth)
    const deviceId = ensureDeviceId(localStorage)
    let seenOnDevice = false
    let autoAllowed = true
    if (S.loggedIn && S.userId) {
      markVisit(S.userId)
      seenOnDevice = deviceSeen(localStorage, deviceId)
      autoAllowed = canAutoTour({ loginCount: loginCount(S.userId), mobile, seenOnDevice, accountLimit: ACCOUNT_AUTO_LIMIT })
    } else if (mobile && seenOnDevice) autoAllowed = false
    S.has = Boolean(TOURS[view]) || Boolean(genericTour(view, { loggedIn: S.loggedIn, title }))
    if (entry) { S.tries = 0; S.reTries = 0; S.pending = S.has && autoEnabled() && autoAllowed }
    refreshLauncher()
    if (S.active) { reattach(); return }
    if (!S.pending) return
    clearTimeout(S.timer)
    S.timer = setTimeout(attempt, 650)
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    if (S.active) { schedulePosition(); return }
    if (S.pending && !S.timer) S.timer = setTimeout(attempt, 650)
  })

  return { beforeRender, afterRender, start, close, launcher }
}
