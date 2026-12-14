import { navigationGroups, NAV_GROUPS, ROUTES, routeAvailable } from './routes.js'
import { brandFull, brandMark, brandInverseFull, brandInverseMark } from './brand.js'

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
const faNumber = value => Number(value).toLocaleString('fa-IR')

const ROUTE_ICONS = {
  customer: 'user', vendor: 'factory', admin: 'shield', operations: 'factory', orders: 'truck', rfq: 'scale', tickets: 'users', ai: 'spark',
  inventory: 'box', ads: 'chart', vendorOnboarding: 'factory', finance: 'chart', vendorFinance: 'chart', credit: 'shield', crm: 'users',
  crmform: 'user', users: 'users', contactRequests: 'clock', companies: 'factory', carriers: 'truck', calc3d: 'box', documents: 'box',
  favorites: 'spark', settings: 'gear', guide: 'lightbulb', staff: 'users', reports: 'chart', intl: 'pin', content: 'chart', control: 'gear',
  mapfreight: 'pin', logistics: 'truck'
}

function brandHtml() {
  const full = brandFull || brandInverseFull
  const inverse = brandInverseFull || brandFull
  if (full) {
    return `<img src="${full}" alt="متالینو" class="dsk-brand-img mt-logo-light"><img src="${inverse}" alt="متالینو" class="dsk-brand-img mt-logo-dark">`
  }
  const mark = brandMark || brandInverseMark
  const markHtml = mark ? `<img src="${mark}" alt="" class="dsk-brand-mark">` : '<span class="dsk-brand-fallback">م</span>'
  return `<span class="dsk-brand">${markHtml}<span class="dsk-brand-text"><strong>متالینو</strong><small>بازار آهن</small></span></span>`
}

function sectionLabel(context) {
  const role = String(context.role || '')
  if (role === 'customer') return 'فضای خریدار'
  if (role.startsWith('vendor')) return 'فضای تأمین‌کننده'
  return 'کنسول عملیات'
}

function navLinksHtml(routes, view, counts, icon) {
  return routes.map(route => {
    const active = route.key === view
    const count = Number(counts[route.key] || 0)
    return `<a class="dsk-link${active ? ' is-active' : ''}" href="#/${route.key}" data-go="${route.key}" data-dsk-link ${active ? 'aria-current="page"' : ''}>
      <span class="dsk-link-icon">${icon(ROUTE_ICONS[route.key] || 'box')}</span>
      <span class="dsk-link-label">${esc(route.label)}</span>
      ${count ? `<span class="dsk-link-count">${faNumber(count)}</span>` : ''}
    </a>`
  }).join('')
}

function navGroupsHtml(groups, view, counts, icon) {
  return groups.map(group => `<section class="dsk-group" data-dsk-group>
    <p class="dsk-group-label">${esc(group.label)}</p>
    <div class="dsk-group-links">${navLinksHtml(group.routes, view, counts, icon)}</div>
  </section>`).join('')
}

function userInitial(name) {
  const clean = String(name || '').trim()
  return clean ? clean.slice(0, 1) : 'م'
}

export function deskSidebarHtml({ view, counts = {}, icon, name, roleText, ...context }) {
  const groups = navigationGroups(context)
  const back = routeAvailable('products', context)
    ? `<a class="dsk-back" href="#/products" data-go="products" aria-label="بازار محصولات">${icon('box')}<span>بازار</span></a>`
    : `<a class="dsk-back" href="#/home" data-go="home" aria-label="صفحهٔ اصلی">${icon('home')}<span>خانه</span></a>`
  return `<aside class="dsk-side" aria-label="ناوبری پنل">
    <div class="dsk-side-head">
      <a class="dsk-brand" href="#/home" data-go="home" aria-label="متالینو — صفحهٔ اصلی">${brandHtml()}</a>
      ${back}
    </div>
    <div class="dsk-side-section"><span class="mt-eyebrow">${esc(sectionLabel(context))}</span></div>
    <div class="dsk-side-scroll">
      ${navGroupsHtml(groups, view, counts, icon)}
      <p class="dsk-noresult" data-dsk-noresult hidden>امکانی با این عبارت پیدا نشد.</p>
    </div>
    <div class="dsk-side-foot">
      <div class="dsk-me">
        <span class="dsk-avatar" aria-hidden="true">${esc(userInitial(name))}</span>
        <span class="dsk-me-text"><b>${esc(name || 'حساب من')}</b><small>${esc(roleText || '')}</small></span>
      </div>
      <div class="dsk-foot-actions">
        <span class="dsk-foot-state"><i aria-hidden="true"></i>وضعیت زنده</span>
        <span class="dsk-foot-btns">
          <a class="dsk-foot-btn" href="#/settings" data-go="settings" aria-label="تنظیمات حساب">${icon('gear')}</a>
          <button class="dsk-foot-btn" type="button" onclick="app.toggleTheme()" aria-label="تغییر پوسته">${icon('moon')}</button>
          <button class="dsk-foot-btn dsk-logout" type="button" onclick="app.signOut()" aria-label="خروج از حساب">${icon('logout')}</button>
        </span>
      </div>
    </div>
  </aside>`
}

export function deskTopbarHtml({ view, groupLabel, inbox, icon, dark, support = false }) {
  return `<header class="dsk-top">
    <button class="dsk-menu-btn" type="button" data-dsk-menu-open onclick="app.deskMenu(true)" aria-label="باز کردن منوی پنل" aria-controls="deskDrawer">${icon('menu')}</button>
    <div class="dsk-crumb"><span>${esc(groupLabel)}</span><strong>${esc(ROUTES[view]?.label || '')}</strong></div>
    <form class="dsk-search" role="search" onsubmit="return false"><span class="dsk-search-icon">${icon('search')}</span><input type="search" data-dsk-search placeholder="جست‌وجوی امکانات پنل…" aria-label="جست‌وجوی امکانات پنل" maxlength="100"></form>
    <div class="dsk-top-actions">
      <button class="dsk-icon-btn header-theme" type="button" onclick="app.toggleTheme()" aria-label="تغییر پوسته" title="${dark ? 'فعال‌کردن پوستهٔ روشن' : 'فعال‌کردن پوستهٔ تیره'}">${icon(dark ? 'sun' : 'moon')}</button>
      <button class="dsk-icon-btn dsk-install-btn" type="button" data-pwa-install aria-label="نصب متالینو روی گوشی" title="نصب متالینو روی گوشی"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg></button>
      ${support ? `<a class="dsk-icon-btn" href="#/tickets" data-go="tickets" aria-label="پیام‌ها و پشتیبانی" title="پیام‌ها و پشتیبانی">${icon('chat')}</a>` : ''}
      ${inbox}
    </div>
  </header>`
}

export function deskDrawerHtml({ view, counts = {}, icon, name, roleText, accountNav = '', panelDest = 'settings', panelLabel = 'حساب من', ...context }) {
  const groups = navigationGroups(context)
  return `<div class="dsk-drawer" id="deskDrawer" aria-hidden="true" inert>
    <div class="dsk-drawer-backdrop" onclick="app.deskMenu(false)"></div>
    <div class="dsk-drawer-panel" role="dialog" aria-modal="true" aria-label="منوی پنل">
      <div class="dsk-drawer-head">
        <a class="dsk-brand" href="#/home" data-go="home" aria-label="متالینو">${brandHtml()}</a>
        <button class="dsk-icon-btn" type="button" onclick="app.deskMenu(false)" aria-label="بستن منو">${icon('close')}</button>
      </div>
      <div class="dsk-drawer-account">
        <span class="dsk-avatar" aria-hidden="true">${esc(userInitial(name))}</span>
        <span class="dsk-me-text"><b>${esc(name || 'حساب من')}</b><small>${esc(roleText || '')}</small></span>
        <a class="dsk-drawer-panel-link" href="#/${panelDest}" data-go="${panelDest}" aria-label="${esc(panelLabel)}">${esc(panelLabel)}</a>
      </div>
      <div class="dsk-side-section"><span class="mt-eyebrow">${esc(sectionLabel(context))}</span></div>
      <div class="dsk-drawer-scroll" data-dsk-drawer-scroll>${accountNav || navGroupsHtml(groups, view, counts, icon)}</div>
      <div class="dsk-drawer-foot">
        <button class="dsk-drawer-install" type="button" data-pwa-install aria-label="نصب متالینو روی گوشی">${icon('download')}<span>نصب</span></button>
        <a class="dsk-drawer-action" href="#/settings" data-go="settings" aria-label="تنظیمات حساب">${icon('gear')}<span>تنظیمات</span></a>
        <button class="dsk-drawer-logout" type="button" onclick="app.signOut()" aria-label="خروج از حساب">${icon('logout')}<span>خروج</span></button>
      </div>
    </div>
  </div>`
}

export function bindDeskShell() {
  const root = document.querySelector('.dsk')
  if (!root) return () => {}
  const controller = new AbortController()
  const options = { signal: controller.signal }
  const normalize = value => String(value).replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim().toLocaleLowerCase('fa')
  const search = root.querySelector('[data-dsk-search]')
  const groups = [...root.querySelectorAll('[data-dsk-group]')]
  const noResult = root.querySelector('[data-dsk-noresult]')
  const filter = () => {
    const query = normalize(search?.value || '')
    let visible = 0
    groups.forEach(group => {
      let groupHits = 0
      group.querySelectorAll('[data-dsk-link]').forEach(link => {
        const hit = !query || normalize(link.textContent).includes(query)
        link.hidden = !hit
        if (hit) groupHits++
      })
      group.hidden = groupHits === 0
      visible += groupHits
    })
    if (noResult) noResult.hidden = visible > 0
  }
  search?.addEventListener('input', filter, options)
  const drawer = document.querySelector('#deskDrawer')
  const onKeydown = event => {
    if (event.key !== 'Escape') return
    if (drawer?.classList.contains('is-open')) {
      event.preventDefault()
      window.app?.deskMenu(false)
    }
  }
  document.addEventListener('keydown', onKeydown, options)
  return () => {
    controller.abort()
    document.body.classList.remove('dsk-drawer-open')
  }
}
