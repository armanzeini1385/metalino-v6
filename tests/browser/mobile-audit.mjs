// Mobile-first audit for Metalino: real Edge via CDP, deterministic local mock.
// Measures horizontal overflow, tap targets, clipped text, drawer behaviour,
// product cards, freight form and the 3D order journey at 320/390/768/1440.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { CDP } from './cdp.mjs'
import { createMockServer } from './mock-server.mjs'

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const ROOT = path.join(PROJECT_ROOT, 'tests', 'artifacts', 'mobile')
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'metalino-mobile-'))
const APP_PORT = Number(process.env.MOBILE_APP_PORT || 5175)
const MOCK_PORT = 55433
const MOCK = `http://127.0.0.1:${MOCK_PORT}`
const PORT = Number(process.env.MOBILE_CDP_PORT || 9334)
const EDGE = process.env.EDGE_PATH || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
].find(candidate => fs.existsSync(candidate))
const VIEWPORTS = [
  { name: '320', width: 320, height: 640, mobile: true },
  { name: '390', width: 390, height: 844, mobile: true },
  { name: '768', width: 768, height: 1024, mobile: true },
  { name: '1440', width: 1440, height: 900, mobile: false }
]
const password = 'local-only-password'
const QUIZ_KEY = 'metalino.welcomeQuiz.v1'
const pages = []
const problems = []
let cdp
let appServer
let mock
let browser
let ws
let edgeLog
let APP = `http://127.0.0.1:${APP_PORT}`

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

function note(viewport, area, kind, detail) {
  problems.push({ viewport, area, kind, detail })
}

async function go(hash, text) {
  await cdp.evaluate(`(() => { if (window.app?.go) window.app.go(${JSON.stringify(hash.replace(/^#\//, ''))}); else location.hash = ${JSON.stringify(hash)}; })()`)
  await cdp.waitFor(`location.hash === ${JSON.stringify(hash)} && document.body.innerText.includes(${JSON.stringify(text)})`, 20000, `${hash} ${text}`)
  await sleep(350)
}

async function signIn(email) {
  await go('#/login', 'ورود به حساب')
  await cdp.fill('#authEmail', email)
  await cdp.fill('#authPassword', password)
  await cdp.click('.auth-submit')
  await cdp.waitFor(`location.hash !== '#/login' && document.body.innerText.includes('خروج')`, 15000, 'signed in')
  await sleep(500)
}

async function signOut() {
  await cdp.evaluate(`window.app?.signOut()`)
  await sleep(600)
}

const measure = () => cdp.evaluate(`(() => {
  const vw = window.innerWidth, vh = window.innerHeight;
  const de = document.documentElement;
  const visible = el => el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
  const inScroller = el => { let p = el.parentElement; while (p && p !== document.body) { const cs = getComputedStyle(p); if (/(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) return true; p = p.parentElement; } return false; };
  const overflow = Math.max(de.scrollWidth, document.body.scrollWidth) - vw;
  const offenders = overflow > 1 ? [...document.querySelectorAll('body *')].filter(el => visible(el) && !el.closest('.chips,.ux-cats,.role-nav,.ux-nav,.table-card,.vf-table-wrap,.fin-table-wrap,.market-board,.ux-table-wrap,.journey-labels,.leaflet-container') && !inScroller(el)).map(el => { const r = el.getBoundingClientRect(); return { tag: el.tagName, cls: String(el.className || '').slice(0, 70), text: (el.innerText || '').replace(/\s+/g, ' ').slice(0, 60), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) }; }).filter(item => item.right > vw + 1 || item.left < -1).slice(0, 8) : [];
  const tap = vw >= 1024 ? [] : [...document.querySelectorAll('button,a[href],input,select,textarea,[role="button"]')].filter(visible).map(el => { const r = el.getBoundingClientRect(); const box = el.closest('label')?.getBoundingClientRect(); return { tag: el.tagName, cls: String(el.className || '').slice(0, 60), text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), skip: Boolean(el.closest('.ux-cats,.chips,.journey-label,.mf-chip,.ux-active,.ux-tray-info,footer')) || Boolean(box && box.height >= 38) }; }).filter(item => !item.skip && item.w > 0 && item.h > 0 && (item.h < 38 || item.w < 38) && !(item.tag === 'INPUT' && item.w >= 30)).slice(0, 10);
  const clipped = [...document.querySelectorAll('main h1,main h2,main h3,main p,main b,main span,main dd,.product-card h3,.product-card .ux-spec')].filter(visible).filter(el => { if (el.children.length > 1 || !el.textContent.trim()) return false; const cs = getComputedStyle(el); return /(hidden|clip)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2; }).map(el => ({ tag: el.tagName, cls: String(el.className || '').slice(0, 60), text: el.textContent.trim().slice(0, 60) })).slice(0, 6);
  const burger = document.querySelector('[data-act="menu-open"]');
  const br = burger ? burger.getBoundingClientRect() : null;
  const logo = document.querySelector('#siteHeader a[aria-label]');
  return { vw, vh, overflow, offenders, tap, clipped, burger: br ? { left: Math.round(br.left), right: Math.round(br.right), w: Math.round(br.width), h: Math.round(br.height), visible: visible(burger) } : null, logo: logo ? { left: Math.round(logo.getBoundingClientRect().left), right: Math.round(logo.getBoundingClientRect().right) } : null };
})()`)

async function shot(name) {
  const file = path.join(ROOT, `${name}.png`)
  await cdp.screenshot(file, fs, false)
  return file
}

async function auditPage(viewport, name, hash, heading, { fullPageShot = false } = {}) {
  try {
    await go(hash, heading)
  } catch (error) {
    note(viewport.name, name, 'route', error.message.split('\n')[0])
    return null
  }
  const m = await measure()
  if (m.overflow > 1) note(viewport.name, name, 'overflow', `${m.overflow}px ${JSON.stringify(m.offenders)}`)
  if (m.tap.length) note(viewport.name, name, 'tap', JSON.stringify(m.tap))
  if (m.clipped.length) note(viewport.name, name, 'clip', JSON.stringify(m.clipped))
  const file = await shot(`${viewport.name}-${name}`)
  if (fullPageShot) await cdp.screenshot(path.join(ROOT, `${viewport.name}-${name}-full.png`), fs, true)
  pages.push({ viewport: viewport.name, page: name, overflow: m.overflow, tap: m.tap.length, clipped: m.clipped.length, screenshot: file })
  return m
}

async function checkQuiz(viewport) {
  await cdp.evaluate(`localStorage.removeItem('${QUIZ_KEY}')`)
  await cdp.evaluate(`location.reload()`)
  await cdp.waitFor(`document.readyState === 'complete' && Boolean(document.querySelector('.welcome-quiz'))`, 25000, 'welcome quiz')
  await sleep(650)
  const data = await cdp.evaluate(`(() => {
    const overlay = document.querySelector('.welcome-quiz');
    const card = overlay?.querySelector('.wq-card');
    if (!card) return { missing: true };
    const vw = innerWidth, cw = document.documentElement.clientWidth, vh = innerHeight;
    const vv = window.visualViewport ? { width: Math.round(window.visualViewport.width), scale: +window.visualViewport.scale.toFixed(2) } : null;
    const or = overlay.getBoundingClientRect(), cr = card.getBoundingClientRect();
    const title = card.querySelector('.wq-title');
    const tr = title?.getBoundingClientRect();
    const skip = card.querySelector('[data-act="skip"]');
    const sr = skip?.getBoundingClientRect();
    const options = [...card.querySelectorAll('.wq-option')].map(el => { const r = el.getBoundingClientRect(); return { text: el.textContent.trim().slice(0, 24), h: Math.round(r.height), w: Math.round(r.width) }; });
    const actions = card.querySelector('.wq-actions');
    return { missing: false, vw, cw, vh, vv, meta: document.querySelector('meta[name="viewport"]')?.content || '',
      overlay: { left: Math.round(or.left), right: Math.round(or.right), width: Math.round(or.width), scrollW: overlay.scrollWidth, clientW: overlay.clientWidth },
      card: { left: Math.round(cr.left), right: Math.round(cr.right), width: Math.round(cr.width), height: Math.round(cr.height), scrollW: card.scrollWidth, clientW: card.clientWidth, scrollH: card.scrollHeight, clientH: card.clientHeight },
      title: tr ? { left: Math.round(tr.left), right: Math.round(tr.right), scrollW: title.scrollWidth, clientW: title.clientWidth, clipped: title.scrollWidth > title.clientWidth + 2 } : null,
      skip: sr ? { top: Math.round(sr.top), bottom: Math.round(sr.bottom), visible: sr.top >= 0 && sr.bottom <= vh + 1 } : null,
      actions: actions ? { bottom: Math.round(actions.getBoundingClientRect().bottom) } : null,
      options, bodyOverflow: getComputedStyle(document.body).overflow };
  })()`)
  await shot(`${viewport.name}-quiz`)
  if (data.missing) note(viewport.name, 'quiz', 'missing', 'quiz did not render')
  else {
    if (data.card.left < -1 || data.card.right > data.cw + 1) note(viewport.name, 'quiz', 'offset', JSON.stringify({ card: data.card, vw: data.vw, cw: data.cw, vv: data.vv }))
    if (data.card.scrollW > data.card.clientW + 1) note(viewport.name, 'quiz', 'hscroll', JSON.stringify(data.card))
    if (data.title?.clipped) note(viewport.name, 'quiz', 'title-clip', JSON.stringify(data.title))
    if (data.skip && !data.skip.visible) note(viewport.name, 'quiz', 'skip-below-fold', JSON.stringify(data.skip))
    const smallOptions = data.options.filter(option => option.h < 44)
    if (smallOptions.length) note(viewport.name, 'quiz', 'tap', JSON.stringify(smallOptions))
    if (data.bodyOverflow !== 'hidden') note(viewport.name, 'quiz', 'scroll-lock', data.bodyOverflow)
  }
  await cdp.evaluate(`document.querySelector('.welcome-quiz [data-act="skip"]')?.click()`)
  await cdp.waitFor(`!document.querySelector('.welcome-quiz')`, 3000, 'quiz skipped')
  await sleep(250)
  const after = await cdp.evaluate(`({ overflow: getComputedStyle(document.body).overflow, stored: Boolean(JSON.parse(localStorage.getItem('${QUIZ_KEY}') || 'null')?.done) })`)
  if (!after.stored) note(viewport.name, 'quiz', 'skip-persist', JSON.stringify(after))
  if (after.overflow === 'hidden') note(viewport.name, 'quiz', 'scroll-restore', after.overflow)
  pages.push({ viewport: viewport.name, page: 'quiz', overflow: 0, tap: 0, clipped: 0, evidence: data })
  return data
}

async function checkDrawer(viewport) {
  await go('#/home', 'آهن را یکجا')
  const before = await measure()
  if (!before.burger?.visible) { note(viewport.name, 'drawer', 'missing-burger', 'menu button hidden'); return null }
  if (before.burger.left < -1 || before.burger.right > before.vw + 1) note(viewport.name, 'drawer', 'clipped', JSON.stringify(before.burger))
  if (before.burger.left + before.burger.w / 2 < before.vw / 2) note(viewport.name, 'drawer', 'position', `menu button at left ${JSON.stringify(before.burger)}`)
  await cdp.evaluate(`document.querySelector('[data-act="menu-open"]').click()`)
  await cdp.waitFor(`!document.querySelector('#drawerPanel').classList.contains('translate-x-full')`, 3000, 'drawer open')
  await sleep(450)
  const open = await cdp.evaluate(`(() => {
    const panel = document.querySelector('#drawerPanel'), drawer = document.querySelector('#drawer');
    const r = panel.getBoundingClientRect();
    const cw = document.documentElement.clientWidth;
    const main = document.querySelector('main');
    return { right: Math.round(r.right), left: Math.round(r.left), width: Math.round(r.width), vw: innerWidth, cw,
      rightAnchored: Math.abs(r.right - cw) < 2, bodyOverflow: getComputedStyle(document.body).overflow,
      backdropVisible: !document.querySelector('.mobile-drawer-backdrop').classList.contains('opacity-0'),
      backdropCovers: (() => { const b = document.querySelector('.mobile-drawer-backdrop').getBoundingClientRect(); return b.left <= 0 && b.right >= cw; })(),
      inertMain: main?.inert === true, ariaHidden: panel.getAttribute('aria-hidden'),
      drawerPointer: drawer.className.includes('pointer-events-none'),
      focusInPanel: panel.contains(document.activeElement) };
  })()`)
  if (!open.rightAnchored) note(viewport.name, 'drawer', 'anchor', JSON.stringify(open))
  if (open.bodyOverflow !== 'hidden') note(viewport.name, 'drawer', 'scroll-lock', JSON.stringify(open))
  if (!open.backdropVisible || !open.backdropCovers) note(viewport.name, 'drawer', 'backdrop', JSON.stringify(open))
  if (!open.inertMain) note(viewport.name, 'drawer', 'inert', JSON.stringify(open))
  if (!open.focusInPanel) note(viewport.name, 'drawer', 'focus', JSON.stringify(open))
  await shot(`${viewport.name}-drawer-open`)
  await cdp.evaluate(`document.querySelector('.welcome-quiz')?.remove(); document.body.classList.remove('wq-open')`)
  await cdp.evaluate(`document.querySelector('.mobile-drawer-backdrop').click()`)
  await cdp.waitFor(`document.querySelector('#drawerPanel').classList.contains('translate-x-full')`, 3000, 'drawer closed by backdrop')
  await cdp.waitFor(`getComputedStyle(document.body).overflow !== 'hidden'`, 3000, 'scroll restored').catch(() => {})
  const closed = await cdp.evaluate(`({ overflow: getComputedStyle(document.body).overflow, ariaHidden: document.querySelector('#drawerPanel').getAttribute('aria-hidden'), mainInert: document.querySelector('main')?.inert === true })`)
  if (closed.overflow === 'hidden' || closed.mainInert) note(viewport.name, 'drawer', 'close-state', JSON.stringify(closed))
  pages.push({ viewport: viewport.name, page: 'drawer', overflow: 0, tap: 0, clipped: 0, evidence: open })
  return open
}

async function checkProductModal(viewport) {
  await go('#/products', 'بازار محصولات فولادی')
  const opened = await cdp.evaluate(`(() => { const name = document.querySelector('.ux-name'); if (!name) return false; name.click(); return true })()`)
  if (!opened) { note(viewport.name, 'product-modal', 'missing', 'no product name button'); return null }
  await cdp.waitFor(`Boolean(document.querySelector('.pm3d[data-modal="product"]'))`, 6000, 'product modal open')
  await sleep(600)
  const data = await cdp.evaluate(`(() => {
    const modal = document.querySelector('.pm3d[data-modal="product"]');
    const backdrop = document.querySelector('.pm3d-backdrop');
    const r = modal.getBoundingClientRect();
    const vw = innerWidth, vh = innerHeight;
    const clipped = [...modal.querySelectorAll('h2,h3,p,strong,small,button,figcaption')].filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden').map(el => { const x = el.getBoundingClientRect(); return { tag: el.tagName, text: (el.textContent || '').trim().slice(0, 36), left: Math.round(x.left), right: Math.round(x.right) }; }).filter(item => item.right > vw + 1 || item.left < -1).slice(0, 6);
    const small = [...modal.querySelectorAll('button')].filter(el => el.getClientRects().length).map(el => { const x = el.getBoundingClientRect(); return { text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30), w: Math.round(x.width), h: Math.round(x.height) }; }).filter(item => item.h < 38 || item.w < 38);
    const wide = [...modal.querySelectorAll('*')].filter(el => el.getClientRects().length).map(el => { const x = el.getBoundingClientRect(); return { tag: el.tagName, cls: String(el.className || '').slice(0, 44), left: Math.round(x.left), right: Math.round(x.right), w: Math.round(x.width) }; }).filter(item => item.right > r.right + 1 || item.left < r.left - 1).slice(0, 8);
    const card = modal.querySelector('.pm3d-card');
    const cr = card.getBoundingClientRect();
    const doc = document.scrollingElement;
    const kids = [...card.querySelectorAll(':scope > *')].map(el => { const x = el.getBoundingClientRect(); return { cls: String(el.className || el.tagName).slice(0, 40), w: Math.round(x.width), right: Math.round(x.right), sw: el.scrollWidth, cw: el.clientWidth }; });
    const cardBox = { left: Math.round(cr.left), right: Math.round(cr.right), clientW: card.clientWidth, scrollW: card.scrollWidth, overflowX: getComputedStyle(card).overflowX, dir: getComputedStyle(card).direction, kids };
    const page = { scrollW: doc.scrollWidth, clientW: doc.clientWidth };
    return { open: Boolean(backdrop), vw, vh, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom),
      width: Math.round(r.width), height: Math.round(r.height), scrollW: modal.scrollWidth, clientW: modal.clientWidth, scrollH: modal.scrollHeight, clientH: modal.clientHeight,
      bodyOverflow: getComputedStyle(document.body).overflow, clipped, small, wide, cardBox, page, closeInView: (() => { const c = modal.querySelector('.pm3d-close')?.getBoundingClientRect(); return Boolean(c && c.top >= 0 && c.bottom <= vh + 1 && c.right <= vw + 1); })() };
  })()`)
  await shot(`${viewport.name}-product-modal`)
  if (data.right > data.vw + 1 || data.left < -1) note(viewport.name, 'product-modal', 'offset', JSON.stringify(data))
  if (data.page.scrollW > data.page.clientW + 1) note(viewport.name, 'product-modal', 'hscroll', JSON.stringify(data.page))
  if (data.cardBox.scrollW > data.cardBox.clientW + 1 && /auto|scroll/.test(data.cardBox.overflowX)) note(viewport.name, 'product-modal', 'card-hscroll', JSON.stringify(data.cardBox))
  if (data.clipped.length) note(viewport.name, 'product-modal', 'clip', JSON.stringify(data.clipped))
  if (data.small.length) note(viewport.name, 'product-modal', 'tap', JSON.stringify(data.small))
  if (!data.closeInView) note(viewport.name, 'product-modal', 'close', 'close button outside viewport')
  await cdp.evaluate(`document.querySelector('.pm3d-close')?.click()`)
  await cdp.waitFor(`!document.querySelector('.pm3d[data-modal="product"]')`, 3000, 'product modal close').catch(() => {})
  pages.push({ viewport: viewport.name, page: 'product-modal', overflow: 0, tap: 0, clipped: 0, evidence: data })
  return data
}

async function checkProductCard(viewport) {
  await go('#/products', 'بازار محصولات فولادی')
  const data = await cdp.evaluate(`(() => {
    const card = document.querySelector('.ux-card');
    if (!card) return { missing: true };
    const r = card.getBoundingClientRect();
    const img = card.querySelector('.product-image');
    const price = card.querySelector('.ux-price b');
    const cta = card.querySelector('.ux-inquire');
    const cr = cta?.getBoundingClientRect();
    const ir = img?.getBoundingClientRect();
    const pr = price ? getComputedStyle(price) : null;
    const title = card.querySelector('h3');
    return { missing: false, card: { w: Math.round(r.width), h: Math.round(r.height) }, image: ir ? { w: Math.round(ir.width), h: Math.round(ir.height), ratio: +(ir.width / ir.height).toFixed(2) } : null,
      priceFont: pr ? parseFloat(pr.fontSize) : null, cta: cr ? { w: Math.round(cr.width), h: Math.round(cr.height) } : null,
      titleClipped: Boolean(title && title.scrollWidth > title.clientWidth + 2), cards: document.querySelectorAll('.ux-card').length };
  })()`)
  if (data.missing) note(viewport.name, 'product-card', 'missing', 'no card rendered')
  else {
    if (data.cta && data.cta.h < 40) note(viewport.name, 'product-card', 'tap', JSON.stringify(data.cta))
    if (data.priceFont && data.priceFont < 16) note(viewport.name, 'product-card', 'price-size', String(data.priceFont))
    if (data.titleClipped) note(viewport.name, 'product-card', 'title-clip', 'title clipped')
    if (data.card.w < 240) note(viewport.name, 'product-card', 'narrow', String(data.card.w))
  }
  pages.push({ viewport: viewport.name, page: 'product-card', overflow: 0, tap: 0, clipped: 0, evidence: data })
  return data
}

async function checkFreight(viewport) {
  await go('#/logistics', 'محاسبه کرایه حمل')
  const data = await cdp.evaluate(`(() => {
    const form = document.querySelector('#logiEstimateForm');
    if (!form) return { missing: true };
    const fields = [...form.querySelectorAll('input,select,button')].map(el => { const r = el.getBoundingClientRect(); return { tag: el.tagName, name: el.name || '', w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right) }; });
    const fr = form.getBoundingClientRect();
    return { missing: false, formWidth: Math.round(fr.width), vw: innerWidth, fields, columns: getComputedStyle(form).gridTemplateColumns };
  })()`)
  if (data.missing) note(viewport.name, 'freight', 'missing', 'form missing')
  else {
    if (data.formWidth > data.vw) note(viewport.name, 'freight', 'overflow', JSON.stringify(data))
    const cramped = data.fields.filter(f => f.w < 120 || f.h < 38)
    if (cramped.length) note(viewport.name, 'freight', 'cramped', JSON.stringify(cramped))
  }
  pages.push({ viewport: viewport.name, page: 'freight', overflow: 0, tap: 0, clipped: 0, evidence: data })
  return data
}

async function checkJourney(viewport) {
  await go('#/orders', 'سفارش')
  const has = await cdp.evaluate(`Boolean(document.querySelector('#orderJourneyRoot'))`)
  if (!has) { note(viewport.name, 'journey', 'missing', 'no journey block'); return null }
  await cdp.waitFor(`document.querySelector('#orderJourneyRoot')?.dataset.stage === 'ready' || document.querySelector('#orderJourneyRoot')?.dataset.stage === 'failed'`, 20000, '3d journey mount').catch(() => {})
  const select = await cdp.evaluate(`Boolean(document.querySelector('#journeyOrderSelect'))`)
  const modes = []
  const count = select ? await cdp.evaluate(`document.querySelectorAll('#journeyOrderSelect option').length`) : 1
  for (let i = 0; i < count; i++) {
    if (select) {
      await cdp.evaluate(`(() => { const s = document.querySelector('#journeyOrderSelect'); s.value = '${i}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`)
      await sleep(900)
    }
    const state = await cdp.evaluate(`(() => { const host = document.querySelector('#orderJourneyRoot'); const hud = document.querySelector('#journeyHud'); const stage = document.querySelector('#journeyStage'); return { mode: host?.dataset.mode || '', hud: hud?.innerText.replace(/\s+/g, ' ').trim() || '', stage: stage ? Math.round(stage.getBoundingClientRect().height) : 0, canvas: Boolean(document.querySelector('#journeyCanvas canvas')), fallback: Boolean(document.querySelector('.journey-fallback')), option: document.querySelector('#journeyOrderSelect')?.selectedOptions?.[0]?.textContent || '' }; })()`)
    modes.push(state)
    if (viewport.name === '320' && state.mode) {
      await cdp.screenshotElement(path.join(ROOT, `320-journey-${state.mode}.png`), fs, '#orderJourneyRoot').catch(() => {})
    }
  }
  await shot(`${viewport.name}-journey`)
  if (new Set(modes.map(m => m.mode)).size < Math.min(3, modes.length)) note(viewport.name, 'journey', 'modes', `only ${new Set(modes.map(m => m.mode)).size} distinct scene modes: ${JSON.stringify(modes.map(m => m.mode))}`)
  if (!modes.every(m => m.hud)) note(viewport.name, 'journey', 'hud', 'status text missing')
  if (!modes.some(m => m.canvas)) note(viewport.name, 'journey', 'canvas', 'no WebGL canvas and no fallback')
  pages.push({ viewport: viewport.name, page: 'journey', overflow: 0, tap: 0, clipped: 0, evidence: modes })
  return modes
}

async function main() {
  fs.mkdirSync(ROOT, { recursive: true })
  if (!EDGE) throw new Error('Edge/Chrome not found')
  appServer = await createServer({ root: PROJECT_ROOT, envDir: PROFILE, server: { host: '127.0.0.1', port: APP_PORT, strictPort: false, watch: { ignored: ['**/tests/artifacts/**', '**/dist/**'] } } })
  await appServer.listen()
  const address = appServer.httpServer?.address()
  if (address && typeof address === 'object') APP = `http://127.0.0.1:${address.port}`
  mock = createMockServer()
  await new Promise((resolve, reject) => { mock.once('error', reject); mock.listen(MOCK_PORT, '127.0.0.1', resolve) })

  edgeLog = fs.openSync(path.join(ROOT, 'edge.log'), 'w')
  browser = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=Translate,MediaRouter', `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost`, `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, 'about:blank'], { stdio: ['ignore', edgeLog, edgeLog] })
  let version
  for (let i = 0; i < 120; i++) { try { version = await fetch(`http://127.0.0.1:${PORT}/json/version`).then(r => r.json()); break } catch { await sleep(100) } }
  if (!version?.webSocketDebuggerUrl) throw new Error('Edge CDP did not start')
  ws = new WebSocket(version.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }) })
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', event => { const message = JSON.parse(event.data); if (!message.id || !pending.has(message.id)) return; const item = pending.get(message.id); pending.delete(message.id); message.error ? item.reject(new Error(message.error.message)) : item.resolve(message.result) })
  const browserSend = (method, params = {}) => new Promise((resolve, reject) => { const requestId = ++id; pending.set(requestId, { resolve, reject }); ws.send(JSON.stringify({ id: requestId, method, params })) })
  const { targetId } = await browserSend('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await browserSend('Target.attachToTarget', { targetId, flatten: true })
  cdp = new CDP(ws, sessionId)
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable')
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(globalThis, '__LUCKYSTEEL_CONFIG__', { value: { VITE_SUPABASE_URL: '${MOCK}', VITE_SUPABASE_ANON_KEY: 'local', VITE_AI_GATEWAY_URL: '${MOCK}' }, writable: false, configurable: false, enumerable: true });` })

  await cdp.send('Page.navigate', { url: APP })
  await cdp.waitFor(`document.readyState === 'complete' && typeof window.app?.go === 'function' && document.querySelector('h1,h2')`, 25000, 'app ready')
  await cdp.evaluate(`try { localStorage.setItem('metalino.tour.auto', '0') } catch {}; document.getElementById('sytRoot')?.remove()`)

  for (const viewport of VIEWPORTS) {
    await cdp.setViewport(viewport.width, viewport.height, viewport.mobile)
    await cdp.evaluate(`window.dispatchEvent(new Event('resize'))`)
    await sleep(500)
    await checkQuiz(viewport).catch(error => note(viewport.name, 'quiz', 'fatal', error.message.split('\n')[0]))
    await signOut()
    for (const [name, hash, heading] of [['home', '#/home', 'آهن را یکجا'], ['products', '#/products', 'بازار محصولات فولادی'], ['logistics', '#/logistics', 'محاسبه کرایه حمل'], ['market', '#/market', 'تابلو بازار فولاد'], ['help', '#/help', 'راهنمای متالینو']]) {
      await auditPage(viewport, name, hash, heading, { fullPageShot: name === 'products' })
    }
    if (viewport.width < 1024) await checkDrawer(viewport)
    await signIn('customer.local@example.test')
    await checkProductCard(viewport)
    await checkProductModal(viewport).catch(error => note(viewport.name, 'product-modal', 'fatal', error.message.split('\n')[0]))
    await checkFreight(viewport)
    await checkJourney(viewport).catch(error => note(viewport.name, 'journey', 'fatal', error.message.split('\n')[0]))
    await signOut()
  }

  const summary = { startedAt: new Date().toISOString(), browser: version.Browser, viewports: VIEWPORTS.map(v => v.name), pages, problems, counts: { pages: pages.length, problems: problems.length, overflow: problems.filter(p => p.kind === 'overflow').length, tap: problems.filter(p => p.kind === 'tap').length, clip: problems.filter(p => p.kind === 'clip').length, drawer: problems.filter(p => p.area === 'drawer').length, journey: problems.filter(p => p.area === 'journey').length } }
  fs.writeFileSync(path.join(ROOT, 'summary.json'), JSON.stringify(summary, null, 2))
  const lines = ['# Metalino mobile audit', '', `- Browser: ${version.Browser}`, `- Viewports: ${summary.viewports.join(' / ')}`, `- Pages measured: ${summary.counts.pages}`, `- Problems: ${summary.counts.problems} (overflow ${summary.counts.overflow}, tap ${summary.counts.tap}, clip ${summary.counts.clip}, drawer ${summary.counts.drawer}, journey ${summary.counts.journey})`, '', '## Problems', '']
  if (!problems.length) lines.push('None.')
  for (const problem of problems) lines.push(`- [${problem.viewport}] ${problem.area} · ${problem.kind} — ${problem.detail}`)
  lines.push('', '## Screenshots', '')
  for (const page of pages) if (page.screenshot) lines.push(`- ${page.screenshot}`)
  fs.writeFileSync(path.join(ROOT, 'report.md'), lines.join('\n'))
  console.log(lines.join('\n'))
}

try {
  await main()
} catch (error) {
  console.error(error.stack || error)
  process.exitCode = 1
} finally {
  try { ws?.close?.() } catch {}
  try { browser?.kill() } catch {}
  try { await appServer?.close() } catch {}
  try { fs.rmSync(PROFILE, { recursive: true, force: true }) } catch {}
  try { if (edgeLog != null) fs.closeSync(edgeLog) } catch {}
  if (mock?.listening) await new Promise(resolve => mock.close(resolve))
}
