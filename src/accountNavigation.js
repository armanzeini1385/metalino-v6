import { ACCOUNT_VIEWS, ROUTES, NAV_GROUPS, navigationGroups, routeAvailable } from './routes.js'

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const normalize = value => String(value).replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim().toLocaleLowerCase('fa')
const number = value => Number(value).toLocaleString('fa-IR')

function linksHtml(routes, view, counts) {
  return routes.map(route => `<a href="#/${route.key}" data-go="${route.key}" ${route.key === view ? 'aria-current="page"' : ''}>${esc(route.label)}${counts[route.key] ? `<span class="ux-count" aria-label="${number(counts[route.key])} مورد منتظر اقدام">${number(counts[route.key])}</span>` : ''}</a>`).join('')
}

export function accountNavigationHtml(view, context, counts = {}) {
  if (!ACCOUNT_VIEWS.has(view)) return ''
  const groups = navigationGroups(context)
  if (!groups.length) return ''
  const selected = groups.find(group => group.routes.some(route => route.key === view)) || groups[0]
  return `<nav class="role-nav" aria-label="ناوبری حساب"><div class="account-nav-shell">
    <div class="account-nav-head">${routeAvailable('products', context) ? '<a href="#/products" data-go="products">بازار محصولات</a>' : '<a href="#/home" data-go="home">صفحهٔ اصلی</a>'}<p class="account-nav-path" aria-label="مسیر فعلی">${esc(NAV_GROUPS[ROUTES[view]?.group] || 'حساب')}<span aria-hidden="true"> / </span><strong>${esc(ROUTES[view]?.label)}</strong></p><input type="search" class="account-nav-search" aria-label="جست‌وجوی امکانات حساب" placeholder="جست‌وجوی امکانات…" maxlength="100"></div>
    <label class="account-nav-picker">بخش حساب<select aria-label="بخش حساب">${groups.map(group => `<option value="${group.key}" ${group === selected ? 'selected' : ''}>${esc(group.label)}</option>`).join('')}</select></label>
    <div class="account-nav-tabs" role="tablist" aria-label="بخش‌های حساب">${groups.map(group => `<button type="button" role="tab" id="account-tab-${group.key}" data-account-group="${group.key}" aria-controls="accountNavPanel" aria-selected="${group === selected}" tabindex="${group === selected ? 0 : -1}">${esc(group.label)}</button>`).join('')}</div>
    <div id="accountNavPanel" class="account-nav-links" role="tabpanel" aria-labelledby="account-tab-${selected.key}">${linksHtml(selected.routes, view, counts)}</div>
    </div></nav>`
}

export function bindAccountNavigation(view, context, counts = {}) {
  const root = document.querySelector('.role-nav')
  if (!root) return () => {}
  const groups = navigationGroups(context)
  const controller = new AbortController()
  const options = { signal: controller.signal }
  const panel = root.querySelector('#accountNavPanel')
  const search = root.querySelector('.account-nav-search')
  const picker = root.querySelector('select')
  const tabs = [...root.querySelectorAll('[data-account-group]')]
  let selected = picker.value
  const paint = () => {
    const query = normalize(search.value)
    const routes = query ? groups.flatMap(group => group.routes).filter(route => normalize(`${route.title} ${route.label} ${NAV_GROUPS[route.group]}`).includes(query)) : groups.find(group => group.key === selected).routes
    tabs.forEach(tab => { tab.setAttribute('aria-selected', String(tab.dataset.accountGroup === selected)); tab.tabIndex = tab.dataset.accountGroup === selected ? 0 : -1 })
    picker.value = selected
    if (query) {
      panel.removeAttribute('aria-labelledby')
      panel.setAttribute('aria-label', 'نتایج جست‌وجوی امکانات')
    } else {
      panel.removeAttribute('aria-label')
      panel.setAttribute('aria-labelledby', `account-tab-${selected}`)
    }
    panel.innerHTML = routes.length ? linksHtml(routes, view, counts) : '<p role="status">امکانی با این عبارت پیدا نشد.</p>'
  }
  const select = key => { if (selected === key && !search.value) return; selected = key; search.value = ''; paint() }
  picker.addEventListener('change', () => select(picker.value), options)
  search.addEventListener('input', paint, options)
  tabs.forEach(tab => {
    tab.addEventListener('click', () => select(tab.dataset.accountGroup), options)
    tab.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse' && matchMedia('(hover: hover)').matches && !search.value && !panel.contains(document.activeElement)) select(tab.dataset.accountGroup) }, options)
    tab.addEventListener('keydown', event => {
      const index = tabs.indexOf(tab)
      const next = event.key === 'ArrowLeft' ? (index + 1) % tabs.length : event.key === 'ArrowRight' ? (index - 1 + tabs.length) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null
      if (next === null) return
      event.preventDefault()
      select(tabs[next].dataset.accountGroup)
      tabs[next].focus()
    }, options)
  })
  return () => controller.abort()
}
