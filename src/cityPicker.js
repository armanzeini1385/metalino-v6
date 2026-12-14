export const CITIES = [
  ['تهران', 'تهران'],
  ['کرج', 'البرز'],
  ['اصفهان', 'اصفهان'],
  ['مشهد', 'خراسان رضوی'],
  ['تبریز', 'آذربایجان شرقی'],
  ['شیراز', 'فارس'],
  ['اهواز', 'خوزستان'],
  ['قم', 'قم'],
  ['بندرعباس', 'هرمزگان'],
  ['کرمان', 'کرمان'],
  ['رشت', 'گیلان'],
  ['ساری', 'مازندران'],
  ['ارومیه', 'آذربایجان غربی'],
  ['کرمانشاه', 'کرمانشاه'],
  ['یزد', 'یزد'],
  ['اراک', 'مرکزی'],
  ['همدان', 'همدان'],
  ['زنجان', 'زنجان'],
  ['قزوین', 'قزوین'],
  ['اردبیل', 'اردبیل'],
  ['گرگان', 'گلستان'],
  ['سمنان', 'سمنان'],
  ['سنندج', 'کردستان'],
  ['خرم‌آباد', 'لرستان'],
  ['ایلام', 'ایلام'],
  ['بوشهر', 'بوشهر'],
  ['زاهدان', 'سیستان و بلوچستان'],
  ['بیرجند', 'خراسان جنوبی'],
  ['بجنورد', 'خراسان شمالی'],
  ['شهرکرد', 'چهارمحال و بختیاری'],
  ['یاسوج', 'کهگیلویه و بویراحمد']
]

const ROLE_LABELS = { origin: 'مبدأ', destination: 'مقصد' }
const CITY_MAP = new Map(CITIES)
const norm = v => String(v || '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim()

function esc (v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function cityLabel (name) {
  const province = CITY_MAP.get(name)
  return province && province !== name ? `${name} — ${province}` : name
}

export function cityPickerHtml (id, { origin = 'اصفهان', destination = 'تهران' } = {}) {
  const or = CITY_MAP.has(origin) ? origin : CITIES[0][0]
  const de = CITY_MAP.has(destination) ? destination : CITIES[1][0]
  const chevron = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
  const swapIcon = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 4v14M7 18l-3-3M7 18l3-3M17 20V6M17 6l-3 3M17 6l3 3"/></svg>'
  return `<div class="cp" data-city-picker="${esc(id)}">
    <div class="cp-stack">
      <span class="cp-rail" aria-hidden="true"><i class="cp-dot cp-dot-origin"></i><i class="cp-line"></i><i class="cp-dot cp-dot-dest"></i></span>
      <div class="cp-fields">
        <div class="cp-field">
          <span class="cp-label">مبدأ</span>
          <button type="button" class="cp-trigger" data-cp-open="origin" aria-haspopup="dialog" aria-expanded="false" aria-label="انتخاب شهر مبدأ">
            <span class="cp-city" data-cp-city="origin">${esc(cityLabel(or))}</span>
            <span class="cp-chev">${chevron}</span>
          </button>
          <input type="hidden" data-city-role="origin" name="origin" value="${esc(or)}">
        </div>
        <div class="cp-sep" aria-hidden="true"></div>
        <div class="cp-field">
          <span class="cp-label">مقصد</span>
          <button type="button" class="cp-trigger" data-cp-open="destination" aria-haspopup="dialog" aria-expanded="false" aria-label="انتخاب شهر مقصد">
            <span class="cp-city" data-cp-city="destination">${esc(cityLabel(de))}</span>
            <span class="cp-chev">${chevron}</span>
          </button>
          <input type="hidden" data-city-role="destination" name="destination" value="${esc(de)}">
        </div>
      </div>
      <button type="button" class="cp-swap" data-cp-swap aria-label="جابه‌جایی مبدأ و مقصد" title="جابه‌جایی مبدأ و مقصد">${swapIcon}</button>
    </div>
  </div>`
}

export function hydrateCityPickers (root = document) {
  root.querySelectorAll('[data-city-picker-slot]').forEach(slot => {
    const id = slot.dataset.cityPickerSlot || 'freight'
    const origin = slot.dataset.origin || 'اصفهان'
    const destination = slot.dataset.destination || 'تهران'
    slot.outerHTML = cityPickerHtml(id, { origin, destination })
  })
}

let installed = false
let sheet = null
let bodyOverflow = ''

function pickerOf (el) {
  return el?.closest?.('[data-city-picker]') || null
}

function getValue (picker, role) {
  return picker.querySelector(`[data-city-role="${role}"]`)?.value || ''
}

function setValue (picker, role, value) {
  if (!CITY_MAP.has(value)) return
  const input = picker.querySelector(`[data-city-role="${role}"]`)
  if (input) input.value = value
  const label = picker.querySelector(`[data-cp-city="${role}"]`)
  if (label) label.textContent = cityLabel(value)
}

function optionHtml (name, province, selected) {
  return `<button type="button" class="cp-option${selected ? ' is-selected' : ''}" role="option" aria-selected="${selected}" data-cp-pick="${esc(name)}" data-cp-search-text="${esc(norm(name + ' ' + province))}">
    <span class="cp-option-pin" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Z"/><circle cx="12" cy="10" r="2.4"/></svg></span>
    <span class="cp-option-text"><b>${esc(name)}</b><small>${esc(province)}</small></span>
    <span class="cp-option-check" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m5 12 5 5 9-10"/></svg></span>
  </button>`
}

function openSheet (picker, role, trigger) {
  closeSheet(false)
  const current = getValue(picker, role)
  const titleId = `cpSheetTitle-${Math.random().toString(36).slice(2, 8)}`
  const wrap = document.createElement('div')
  wrap.className = 'cp-sheet-backdrop'
  wrap.dataset.cpSheet = role
  wrap.innerHTML = `<div class="cp-sheet" role="dialog" aria-modal="true" aria-labelledby="${titleId}" tabindex="-1">
    <span class="cp-sheet-grip" aria-hidden="true"></span>
    <div class="cp-sheet-head">
      <div>
        <span class="cp-sheet-kicker">انتخاب شهر ${ROLE_LABELS[role]}</span>
        <h3 id="${titleId}" class="cp-sheet-title">${role === 'origin' ? 'بار از کدام شهر حرکت می‌کند؟' : 'بار به کدام شهر می‌رود؟'}</h3>
      </div>
      <button type="button" class="cp-sheet-close" data-cp-close aria-label="بستن انتخاب شهر">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div>
    <label class="cp-search">
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input type="search" data-cp-search placeholder="جستجوی شهر یا استان…" aria-label="جستجوی شهر یا استان" autocomplete="off" enterkeyhint="search">
    </label>
    <div class="cp-list" role="listbox" aria-label="فهرست شهرها" data-cp-list>
      ${CITIES.map(([name, province]) => optionHtml(name, province, name === current)).join('')}
    </div>
    <p class="cp-empty" data-cp-empty hidden>شهری با این نام پیدا نشد.</p>
    <p class="cp-hint">شهرهای مرکز استان‌ها فهرست شده‌اند؛ برای شهرهای دیگر با پشتیبانی تماس بگیرید.</p>
  </div>`
  bodyOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  document.body.appendChild(wrap)
  trigger.setAttribute('aria-expanded', 'true')
  sheet = { wrap, picker, role, trigger, active: -1 }
  const search = wrap.querySelector('[data-cp-search]')
  requestAnimationFrame(() => search?.focus({ preventScroll: true }))
}

function closeSheet (restoreFocus = true) {
  if (!sheet) return
  const { wrap, trigger } = sheet
  sheet = null
  wrap.remove()
  document.body.style.overflow = bodyOverflow
  if (trigger && trigger.isConnected) trigger.setAttribute('aria-expanded', 'false')
  if (restoreFocus && trigger && trigger.isConnected) trigger.focus({ preventScroll: true })
}

function visibleOptions () {
  if (!sheet) return []
  return [...sheet.wrap.querySelectorAll('.cp-option')].filter(el => !el.hidden)
}

function setActive (index) {
  const opts = visibleOptions()
  if (!opts.length) { sheet.active = -1; return }
  const next = (index + opts.length) % opts.length
  sheet.active = next
  opts.forEach((el, i) => el.classList.toggle('is-active', i === next))
  opts[next].scrollIntoView({ block: 'nearest' })
}

function applyFilter (query) {
  if (!sheet) return
  const q = norm(query)
  let shown = 0
  sheet.wrap.querySelectorAll('.cp-option').forEach(el => {
    const match = !q || (el.dataset.cpSearchText || '').includes(q)
    el.hidden = !match
    el.classList.remove('is-active')
    if (match) shown++
  })
  sheet.active = -1
  const empty = sheet.wrap.querySelector('[data-cp-empty]')
  if (empty) empty.hidden = shown > 0
}

function pick (value) {
  if (!sheet || !CITY_MAP.has(value)) return
  const { picker, role, trigger } = sheet
  setValue(picker, role, value)
  closeSheet(true)
  picker.dispatchEvent(new CustomEvent('citychange', { bubbles: true, detail: { role, value } }))
}

function swapValues (picker) {
  const a = getValue(picker, 'origin')
  const b = getValue(picker, 'destination')
  setValue(picker, 'origin', b)
  setValue(picker, 'destination', a)
  picker.dispatchEvent(new CustomEvent('citychange', { bubbles: true, detail: { role: 'swap' } }))
}

export function installCityPicker () {
  if (installed) return
  installed = true
  document.addEventListener('click', e => {
    const t = e.target
    if (!(t instanceof Element)) return
    const open = t.closest('[data-cp-open]')
    if (open) {
      const picker = pickerOf(open)
      if (picker) { e.preventDefault(); openSheet(picker, open.dataset.cpOpen, open) }
      return
    }
    const swap = t.closest('[data-cp-swap]')
    if (swap) {
      const picker = pickerOf(swap)
      if (picker) { e.preventDefault(); swapValues(picker) }
      return
    }
    if (!sheet) return
    if (t.closest('[data-cp-close]') || t.matches('[data-cp-sheet]')) { e.preventDefault(); closeSheet(true); return }
    const opt = t.closest('[data-cp-pick]')
    if (opt) { e.preventDefault(); pick(opt.dataset.cpPick) }
  })
  document.addEventListener('input', e => {
    if (e.target instanceof Element && e.target.matches('[data-cp-search]')) applyFilter(e.target.value)
  })
  document.addEventListener('keydown', e => {
    if (!sheet) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSheet(true); return }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const opts = visibleOptions()
      if (!opts.length) return
      setActive(sheet.active < 0 ? (e.key === 'ArrowDown' ? 0 : opts.length - 1) : sheet.active + (e.key === 'ArrowDown' ? 1 : -1))
      return
    }
    if (e.key === 'Enter') {
      const opts = visibleOptions()
      if (!opts.length) return
      const target = sheet.active >= 0 ? opts[sheet.active] : (document.activeElement?.matches?.('[data-cp-search]') ? opts[0] : null)
      if (target) { e.preventDefault(); pick(target.dataset.cpPick) }
      return
    }
    if (e.key === 'Tab') {
      const focusables = [...sheet.wrap.querySelectorAll('button, input')].filter(el => !el.hidden && !el.disabled && el.offsetParent !== null)
      if (!focusables.length) return
      const first = focusables[0], last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
  })
}
