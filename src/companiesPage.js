// ماژول ۹: شرکت‌ها و شعب؛ مستقل از main.js و سازگار با mountCompanies(db, user, el).
import {
  esc, faNumber, faDate, notice, setMessage, toast,
  loading, emptyState, promptDialog, confirmDialog
} from './uiKit.js'

const STYLE_ID = 'cmp-companies-styles'
const buttonLabels = new WeakMap()
const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 9a7 7 0 0 1 11.6-2.6L20 9M4 15l2.3 2.6A7 7 0 0 0 18 15"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
  building: '<path d="M4 21V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v16M17 9h3v12M2 21h20M8 7h1M13 7h1M8 11h1M13 11h1M8 15h1M13 15h1"/>',
  branch: '<path d="M6 3v12a3 3 0 0 0 3 3h9M3 6h6a3 3 0 0 1 3 3v9M15 15l3 3-3 3"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  orders: '<path d="M6 2h9l4 4v16H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM14 2v5h5M8 12h8M8 16h8"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v5M14 11v5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>',
  power: '<path d="M12 2v10M6.3 5.6a8 8 0 1 0 11.4 0"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>'
}
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.building}</svg>`
const faDigits = value => String(value ?? '').replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[digit])
const clean = value => String(value ?? '').trim()
const nullable = value => clean(value) || null
const safeDate = value => {
  if (!value) return 'ثبت نشده'
  try { return faDate(value) } catch { return 'ثبت نشده' }
}
const badge = (text, tone = 'neutral', iconName = '') => `<span class="mt-badge mt-badge--${tone} mt-compact-badge">${iconName ? icon(iconName) : ''}${esc(text)}</span>`
const actionButton = (action, label, iconName = 'plus', attributes = '', className = 'mt-btn mt-btn--outline mt-btn--sm') => `<button type="button" class="${className}" data-cmp-action="${action}" ${attributes}>${icon(iconName)}<span>${esc(label)}</span></button>`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
.cmp-page{display:grid;gap:1rem}
.cmp-page [hidden]{display:none!important}
.mt-compact-badge{padding:.2rem .55rem;font-size:.68rem;gap:.3rem}
.mt-compact-badge .icon{width:.8rem;height:.8rem}
.cmp-kpis{display:grid;gap:.7rem;grid-template-columns:1fr}
@media(min-width:560px){.cmp-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1100px){.cmp-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}}
.cmp-feature{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}
.cmp-feature-copy{display:grid;gap:.25rem;min-width:min(100%,20rem)}
.cmp-feature-copy h2{margin:0;font-size:.92rem;font-weight:900;color:rgb(var(--mt-fg))}
.cmp-feature-copy p{margin:0;font-size:.74rem;line-height:1.9;color:rgb(var(--mt-fg-2))}
.cmp-switch{display:inline-flex;align-items:center;gap:.6rem;padding:.45rem .8rem;border:1px solid rgb(var(--mt-line));border-radius:999px;background:rgb(var(--mt-surface));color:rgb(var(--mt-fg));font:inherit;font-size:.76rem;font-weight:800;cursor:pointer;transition:border-color .18s,background .18s}
.cmp-switch:hover{border-color:rgb(var(--mt-primary)/.4)}
.cmp-switch:focus-visible{outline:2px solid rgb(var(--mt-primary));outline-offset:2px}
.cmp-switch-track{position:relative;width:2.4rem;height:1.35rem;border-radius:999px;background:rgb(var(--mt-line));transition:background .2s;flex:none}
.cmp-switch-track::after{content:"";position:absolute;top:.18rem;inset-inline-start:.18rem;width:.98rem;height:.98rem;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgb(0 0 0/.25);transition:transform .2s}
.cmp-switch[aria-checked="true"] .cmp-switch-track{background:rgb(var(--mt-primary))}
.cmp-switch[aria-checked="true"] .cmp-switch-track::after{transform:translateX(-1.05rem)}
.cmp-filter{display:grid;gap:.7rem}
.cmp-filter-row{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}
.cmp-filter-row .mt-searchbox{flex:1 1 16rem;min-width:0}
.cmp-chips{display:flex;gap:.4rem;flex-wrap:wrap}
.cmp-chip{display:inline-flex;align-items:center;gap:.35rem;padding:.34rem .68rem;border:1px solid rgb(var(--mt-line)/.9);border-radius:999px;background:rgb(var(--mt-surface));color:rgb(var(--mt-fg-2));font:inherit;font-size:.72rem;font-weight:700;cursor:pointer;transition:border-color .18s,background .18s,color .18s}
.cmp-chip b{font-size:.7rem;font-weight:900;color:rgb(var(--mt-fg-2))}
.cmp-chip:hover{border-color:rgb(var(--mt-primary)/.4);color:rgb(var(--mt-primary))}
.cmp-chip.is-active{border-color:rgb(var(--mt-primary)/.55);background:rgb(var(--mt-primary)/.1);color:rgb(var(--mt-primary))}
.cmp-chip.is-active b{color:rgb(var(--mt-primary))}
.cmp-count{margin:.1rem 0 0;font-size:.72rem;font-weight:700;color:rgb(var(--mt-fg-2))}
.cmp-count b{color:rgb(var(--mt-fg));font-weight:900}
.cmp-list{display:grid;gap:.9rem}
.cmp-company{display:grid;gap:0;padding:0;overflow:hidden}
.cmp-company-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.8rem;flex-wrap:wrap;padding:1rem 1.1rem;border-bottom:1px solid rgb(var(--mt-line)/.7);background:rgb(var(--mt-primary)/.04)}
.cmp-company-heading{display:flex;gap:.75rem;min-width:0}
.cmp-mark{display:grid;place-items:center;width:2.75rem;height:2.75rem;flex:none;border-radius:.8rem;background:rgb(var(--mt-primary));color:#fff;font-size:1.1rem;font-weight:900}
.cmp-title-line{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}
.cmp-title-line h2{margin:0;font-size:1.02rem;font-weight:900;color:rgb(var(--mt-fg));overflow-wrap:anywhere}
.cmp-company-heading p{margin:.25rem 0 0;font-size:.73rem;color:rgb(var(--mt-fg-2));overflow-wrap:anywhere}
.cmp-company-body{display:grid;gap:1rem;padding:1rem 1.1rem}
.cmp-company-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid rgb(var(--mt-line)/.8);border-radius:.85rem;overflow:hidden;background:rgb(var(--mt-surface))}
.cmp-stat{display:grid;gap:.2rem;padding:.7rem .6rem;text-align:center}
.cmp-stat+.cmp-stat{border-inline-start:1px solid rgb(var(--mt-line)/.8)}
.cmp-stat span{font-size:.66rem;color:rgb(var(--mt-fg-2))}
.cmp-stat b{font-size:1.05rem;font-weight:900;color:rgb(var(--mt-fg))}
.cmp-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5rem,1fr));gap:.55rem .9rem;margin:0;padding:.7rem .8rem;border-radius:.75rem;background:rgb(var(--mt-fg)/.02)}
.cmp-meta dt{font-size:.66rem;color:rgb(var(--mt-fg-2))}
.cmp-meta dd{margin:.1rem 0 0;font-size:.76rem;font-weight:700;color:rgb(var(--mt-fg));overflow-wrap:anywhere}
.cmp-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.6rem;flex-wrap:wrap}
.cmp-section-head h3{margin:0;font-size:.88rem;font-weight:900;color:rgb(var(--mt-fg))}
.cmp-section-head small{display:block;margin-top:.2rem;font-size:.7rem;color:rgb(var(--mt-fg-2))}
.cmp-table-wrap{overflow-x:auto;border:1px solid rgb(var(--mt-line)/.8);border-radius:.85rem;background:rgb(var(--mt-surface))}
.cmp-table{width:100%;min-width:40rem;border-collapse:collapse;font-size:.78rem;text-align:start}
.cmp-table th{padding:.6rem .75rem;background:rgb(var(--mt-fg)/.03);font-size:.68rem;font-weight:800;color:rgb(var(--mt-fg-2));white-space:nowrap;text-align:start}
.cmp-table td{padding:.65rem .75rem;border-top:1px solid rgb(var(--mt-line)/.7);color:rgb(var(--mt-fg-2));vertical-align:middle}
.cmp-table tbody tr:hover{background:rgb(var(--mt-primary)/.04)}
.cmp-primary{display:flex;align-items:center;gap:.55rem;min-width:0}
.cmp-avatar{display:grid;place-items:center;width:2.1rem;height:2.1rem;flex:none;border-radius:.65rem;background:rgb(var(--mt-primary)/.1);color:rgb(var(--mt-primary))}
.cmp-avatar .icon{width:1.05rem;height:1.05rem}
.cmp-primary b{display:block;font-size:.8rem;font-weight:800;color:rgb(var(--mt-fg));overflow-wrap:anywhere}
.cmp-primary small{display:block;margin-top:.1rem;font-size:.68rem;color:rgb(var(--mt-fg-2));overflow-wrap:anywhere}
.cmp-row-actions{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap}
.cmp-row-actions .mt-btn{padding:.35rem .55rem;font-size:.68rem;min-height:1.95rem}
.cmp-row-actions .icon{width:.9rem;height:.9rem}
.cmp-view-only{font-size:.7rem;color:rgb(var(--mt-fg-2))}
.cmp-members-accordions{display:grid;gap:.6rem;margin-top:.65rem}
.cmp-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.cmp-button-spinner{display:inline-block;width:.9rem;height:.9rem;border:2px solid rgb(var(--mt-line));border-top-color:rgb(var(--mt-primary));border-radius:50%;animation:cmp-spin .75s linear infinite}
@keyframes cmp-spin{to{transform:rotate(360deg)}}
.cmp-members{border:1px solid rgb(var(--mt-line)/.8);border-radius:.85rem;background:rgb(var(--mt-surface));overflow:hidden}
.cmp-members summary{display:flex;align-items:center;justify-content:space-between;gap:.6rem;padding:.7rem .85rem;cursor:pointer;list-style:none;font-size:.78rem;font-weight:800;color:rgb(var(--mt-fg))}
.cmp-members summary::-webkit-details-marker{display:none}
.cmp-members summary::after{content:"＋";color:rgb(var(--mt-primary));font-size:.95rem}
.cmp-members[open] summary::after{content:"−"}
.cmp-members summary span{display:inline-flex;align-items:center;gap:.4rem;color:rgb(var(--mt-fg-2));font-size:.68rem;font-weight:600}
.cmp-members-body{display:grid;gap:.7rem;padding:.85rem;border-top:1px solid rgb(var(--mt-line)/.7)}
.cmp-members-body .cmp-table{min-width:34rem}
.cmp-foot{display:flex;gap:.55rem;align-items:flex-start;padding:.8rem .9rem;border:1px dashed rgb(var(--mt-line));border-radius:.85rem;background:rgb(var(--mt-fg)/.02);color:rgb(var(--mt-fg-2));font-size:.73rem;line-height:1.95}
.cmp-foot .icon{width:1rem;height:1rem;flex:none;margin-top:.25rem;color:rgb(var(--mt-info))}
.cmp-dialog{padding:1rem;background:rgb(7 40 30/.45)!important;backdrop-filter:blur(5px)}
.cmp-dialog .sy-dialog{width:min(34rem,100%);max-height:90vh;overflow:auto;padding:1.2rem;border:1px solid rgb(var(--mt-line)/.8);border-radius:1.1rem;background:rgb(var(--mt-surface));box-shadow:var(--mt-card-shadow)}
.cmp-dialog .sy-dialog-head h2{font-size:1.1rem;font-weight:900;color:rgb(var(--mt-fg))}
.cmp-dialog .sy-dialog-form{display:grid;gap:.8rem;margin-top:.9rem}
.cmp-dialog .sy-dialog-form label{display:grid;gap:.35rem;font-size:.76rem;font-weight:700;color:rgb(var(--mt-fg))}
.cmp-dialog .sy-dialog-form small{font-size:.68rem;font-weight:500;color:rgb(var(--mt-fg-2));line-height:1.8}
.cmp-dialog .sy-dialog-form input:not([type="hidden"]),.cmp-dialog .sy-dialog-form textarea,.cmp-dialog .sy-dialog-form select{width:100%;min-height:2.5rem;padding:.55rem .7rem;border:1px solid rgb(var(--mt-line));border-radius:.65rem;background:rgb(var(--mt-surface));color:rgb(var(--mt-fg));font:inherit;font-size:.8rem}
.cmp-dialog .sy-dialog-form textarea{min-height:5rem;resize:vertical}
.cmp-dialog .sy-dialog-form input:focus,.cmp-dialog .sy-dialog-form textarea:focus,.cmp-dialog .sy-dialog-form select:focus{outline:none;border-color:rgb(var(--mt-primary)/.55);box-shadow:0 0 0 3px rgb(var(--mt-primary)/.12)}
.cmp-dialog .sy-dialog-actions{display:flex;justify-content:flex-end;gap:.6rem;flex-wrap:wrap;padding-top:.3rem}
.cmp-dialog .primary-button{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;min-height:2.5rem;padding:.5rem 1rem;border:1px solid rgb(var(--mt-primary));border-radius:.65rem;background:rgb(var(--mt-primary));color:#fff;font:inherit;font-size:.8rem;font-weight:800;cursor:pointer}
.cmp-dialog .secondary-button{display:inline-flex;align-items:center;justify-content:center;min-height:2.5rem;padding:.5rem 1rem;border:1px solid rgb(var(--mt-line));border-radius:.65rem;background:rgb(var(--mt-surface));color:rgb(var(--mt-fg-2));font:inherit;font-size:.8rem;font-weight:700;cursor:pointer}
.cmp-dialog .sy-danger-button{background:rgb(var(--mt-bad));border-color:rgb(var(--mt-bad))}
@media(max-width:760px){.cmp-company-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.cmp-stat:nth-child(3){border-inline-start:0}.cmp-stat:nth-child(n+3){border-top:1px solid rgb(var(--mt-line)/.8)}.cmp-company-head,.cmp-company-body{padding:.85rem}.cmp-switch{width:100%;justify-content:space-between}.cmp-dialog .sy-dialog-actions>*{flex:1}.cmp-members summary{align-items:flex-start}.cmp-members summary span{display:none}}
@media(prefers-reduced-motion:reduce){.cmp-page *,.cmp-dialog *{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`
  const styleRoot = document.head || document.documentElement
  styleRoot.appendChild(style)
}

function tagDialog(promise) {
  if (typeof document !== 'undefined') {
    const dialogs = document.querySelectorAll('.sy-dialog-backdrop')
    dialogs.item(dialogs.length - 1)?.classList.add('cmp-dialog')
  }
  return promise
}
const ask = (...args) => tagDialog(promptDialog(...args))
const askConfirm = (...args) => tagDialog(confirmDialog(...args))
const operationError = error => {
  if (error?.code === '23505') return 'این کاربر قبلاً عضو این شعبه است.'
  const message = String(error?.message || '')
  if (['نام باید حداقل ۲ نویسه باشد.', 'نام بیش از حد طولانی است.', 'ایمیل معتبر وارد کنید.'].includes(message)) return message
  return 'انجام این عملیات ممکن نشد؛ لطفاً دوباره تلاش کنید.'
}

export async function mountCompanies(db, user, el, isAdmin = false) {
  if (!el) return
  ensureStyles()
  el.classList.add('cmp-page')
  el.setAttribute('dir', 'rtl')
  el.setAttribute('lang', 'fa')

  const admin = Boolean(isAdmin)
  const localProfiles = new Map()
  let loadSequence = 0
  let operationPending = false
  const state = {
    enabled: false, flagUpdatedAt: null, loading: false,
    companies: [], branches: [], members: [], orders: [], profiles: new Map(),
    feedback: null, identityWarning: '', expandedBranches: new Set(),
    q: '', statusFilter: 'all'
  }

  const canManageCompany = company => Boolean(user?.id) && (admin || company.owner_id === user.id)
  const findCompany = id => state.companies.find(company => company.id === id)
  const findBranch = id => state.branches.find(branch => branch.id === id)
  const identity = id => {
    const local = localProfiles.get(id)
    const stored = state.profiles.get(id)
    const profile = { full_name: stored?.full_name || local?.full_name, email: local?.email || stored?.email }
    const self = id === user?.id
    return {
      name: profile.full_name || (self ? clean(user?.user_metadata?.full_name) : ''),
      email: profile.email || (self ? clean(user?.email) : '')
    }
  }
  const memberIdentity = member => {
    const profile = identity(member.user_id)
    const name = clean(member.full_name || member.profile?.full_name || profile.name)
    const email = clean(member.email || member.profile?.email || profile.email)
    return { name, email, primary: name || 'نام ثبت نشده' }
  }
  const rememberIdentity = (payload, email) => {
    const seen = new Set()
    let mapped = false
    const visit = value => {
      if (!value || typeof value !== 'object' || seen.has(value)) return
      seen.add(value)
      const id = value.user_id || value.profile?.id || value.profile?.user_id || (!value.branch_id && value.id && (value.email || value.full_name) ? value.id : null)
      if (id) {
        mapped = true
        const previous = localProfiles.get(id) || {}
        localProfiles.set(id, {
          full_name: value.full_name || value.profile?.full_name || previous.full_name || '',
          email: value.email || value.profile?.email || email || previous.email || ''
        })
      }
      if (Array.isArray(value)) value.forEach(visit)
      else Object.values(value).forEach(visit)
    }
    visit(payload)
    return mapped
  }
  const report = (message, tone = 'info') => {
    state.feedback = { message: String(message), tone }
    setMessage(el, '#cmpMessage', message, tone)
    toast(message, tone)
  }
  const ensureWritable = () => {
    if (!db) { report('دریافت اطلاعات ممکن نشد؛ لطفاً دوباره تلاش کنید.', 'error'); return false }
    if (!user?.id) { report('برای انجام این کار باید وارد حساب شوید.', 'error'); return false }
    if (!state.enabled) { report('قابلیت چندشرکتی غیرفعال است؛ هیچ تغییری ثبت نشد.', 'warning'); return false }
    return true
  }
  const requireManager = company => {
    if (!findCompany(company.id) || !canManageCompany(company)) throw new Error('اجازهٔ مدیریت این شرکت را ندارید.')
  }
  const setBusy = (button, busy) => {
    if (!button) return
    if (busy) {
      buttonLabels.set(button, button.innerHTML)
      button.disabled = true
      button.setAttribute('aria-busy', 'true')
      button.innerHTML = '<span class="cmp-button-spinner" aria-hidden="true"></span><span>در حال انجام…</span>'
    } else {
      button.disabled = false
      button.removeAttribute('aria-busy')
      if (buttonLabels.has(button)) button.innerHTML = buttonLabels.get(button)
    }
  }
  const runOperation = async (button, task, allowDisabled = false) => {
    if (operationPending || button?.disabled) return
    if (!allowDisabled && !ensureWritable()) return
    operationPending = true
    setBusy(button, true)
    try { await task() }
    catch (error) { report(operationError(error), 'error') }
    finally {
      operationPending = false
      if (button?.isConnected) setBusy(button, false)
    }
  }

  const views = () => {
    const branchMap = new Map(state.companies.map(company => [company.id, []]))
    const memberMap = new Map()
    const orderMap = new Map()
    state.branches.forEach(branch => branchMap.get(branch.company_id)?.push(branch))
    state.members.forEach(member => {
      if (!memberMap.has(member.branch_id)) memberMap.set(member.branch_id, [])
      memberMap.get(member.branch_id).push(member)
    })
    state.orders.forEach(order => orderMap.set(order.branch_id, (orderMap.get(order.branch_id) || 0) + 1))
    return state.companies.map(company => {
      const branches = branchMap.get(company.id) || []
      const withMembers = branches.map(branch => ({ ...branch, members: memberMap.get(branch.id) || [], orderCount: orderMap.get(branch.id) || 0 }))
      return {
        company, branches: withMembers,
        activeBranches: branches.filter(branch => branch.active).length,
        uniqueMembers: new Set(withMembers.flatMap(branch => branch.members.map(member => member.user_id))).size,
        orderCount: withMembers.reduce((sum, branch) => sum + branch.orderCount, 0)
      }
    })
  }

  const anyFilter = () => Boolean(state.q.trim()) || state.statusFilter !== 'all'
  const matchesFilters = view => {
    if (state.statusFilter === 'active' && !view.company.active) return false
    if (state.statusFilter === 'inactive' && view.company.active) return false
    const needle = state.q.trim().toLowerCase()
    if (!needle) return true
    const owner = identity(view.company.owner_id)
    const haystack = [
      view.company.name, view.company.legal_name, view.company.national_id,
      owner.name, owner.email,
      ...view.branches.map(branch => [branch.name, branch.city, branch.address].filter(Boolean).join(' ')),
      ...view.branches.flatMap(branch => branch.members.map(member => { const person = memberIdentity(member); return `${person.name} ${person.email}` }))
    ].join(' ').toLowerCase()
    return haystack.includes(needle)
  }

  const featurePanel = () => {
    if (!admin) {
      return state.enabled ? '' : `<section class="mt-surface mt-panel">${notice('قابلیت چندشرکتی غیرفعال است. اطلاعات ثبت‌شده فقط برای مشاهده‌اند و ثبت یا تغییر شرکت، شعبه و عضو ممکن نیست.', 'warning')}</section>`
    }
    return `<section class="mt-surface mt-panel cmp-feature">
      <div class="cmp-feature-copy"><h2>قابلیت چندشرکتی</h2><p>${state.enabled ? 'ثبت و ویرایش شرکت‌ها، شعب و اعضا برای مالکان شرکت و مدیر سامانه باز است.' : 'با فعال‌سازی، عملیات مدیریتی برای مالکان شرکت و مدیر سامانه باز می‌شود.'}${state.flagUpdatedAt ? ` آخرین تغییر: ${esc(safeDate(state.flagUpdatedAt))}.` : ''}</p></div>
      <button type="button" class="cmp-switch" role="switch" aria-checked="${state.enabled}" data-cmp-action="toggle-feature" aria-label="${state.enabled ? 'غیرفعال کردن قابلیت چندشرکتی' : 'فعال کردن قابلیت چندشرکتی'}"><span class="cmp-switch-track" aria-hidden="true"></span><span>${state.enabled ? 'فعال' : 'غیرفعال'}</span></button>
    </section>`
  }

  const stats = () => {
    const uniqueMembers = new Set(state.members.map(member => member.user_id)).size
    const items = [
      ['شرکت‌ها', state.companies.length, 'حساب‌های شرکتی قابل مشاهده', 'building', ''],
      ['شعب', state.branches.length, 'ثبت‌شده در همهٔ شرکت‌ها', 'branch', 'mt-stat-icon--steel'],
      ['شعب فعال', state.branches.filter(branch => branch.active).length, 'آمادهٔ ثبت سفارش', 'check', 'mt-stat-icon--deep'],
      ['اعضای یکتا', uniqueMembers, 'در همهٔ شعبه‌ها', 'users', '']
    ]
    return `<div class="cmp-kpis" aria-label="خلاصهٔ شرکت‌ها">${items.map(([label, value, hint, iconName, tone]) => `<article class="mt-surface mt-stat mt-lift"><div class="mt-stat-top"><span class="mt-stat-label">${label}</span><span class="mt-stat-icon ${tone}">${icon(iconName)}</span></div><b class="mt-stat-value mt-num">${faNumber(value)}</b><span class="mt-stat-hint">${hint}</span></article>`).join('')}</div>`
  }

  const filtersPanel = () => {
    const counts = {
      all: state.companies.length,
      active: state.companies.filter(company => company.active).length,
      inactive: state.companies.filter(company => !company.active).length
    }
    const chip = (key, label) => `<button type="button" class="cmp-chip ${state.statusFilter === key ? 'is-active' : ''}" data-cmp-action="filter" data-cmp-filter="${key}" aria-pressed="${state.statusFilter === key}">${label}<b>${faNumber(counts[key])}</b></button>`
    return `<section class="mt-surface mt-panel cmp-filter" aria-label="جستجو و فیلتر شرکت‌ها">
      <div class="cmp-filter-row">
        <div class="mt-searchbox">${icon('search')}<input id="cmpSearch" type="search" inputmode="search" autocomplete="off" value="${esc(state.q)}" placeholder="جستجوی نام شرکت، شناسه ملی، شعبه یا عضو…" aria-label="جستجوی شرکت‌ها"></div>
        <button type="button" class="mt-btn mt-btn--ghost mt-btn--sm" data-cmp-action="reset-filters" ${anyFilter() ? '' : 'hidden'}>${icon('close')}<span>پاک کردن فیلترها</span></button>
      </div>
      <div class="cmp-chips" role="group" aria-label="وضعیت شرکت">${chip('all', 'همهٔ شرکت‌ها')}${chip('active', 'فعال')}${chip('inactive', 'غیرفعال')}</div>
    </section>`
  }

  const shell = content => {
    const feedback = state.feedback ? notice(state.feedback.message, state.feedback.tone) : ''
    el.innerHTML = `<div class="mt-page cmp-page" dir="rtl" lang="fa">
      <header class="mt-pagehead">
        <div>
          <span class="mt-eyebrow">متالینو · مدیریت سازمان</span>
          <h1>شرکت‌ها و شعب</h1>
          <p>شرکت‌ها، شعب و اعضای تیم را یک‌جا مدیریت کنید؛ آمار و سفارش‌ها بر اساس اطلاعات قابل مشاهدهٔ حساب شما نمایش داده می‌شود.</p>
        </div>
        <div class="mt-pagehead-actions">
          <button type="button" class="mt-btn mt-btn--outline mt-btn--sm" data-cmp-action="refresh" ${state.loading ? 'disabled' : ''}>${icon('refresh')}<span>به‌روزرسانی</span></button>
          ${state.enabled && !state.loading && user?.id ? `<button type="button" class="mt-btn mt-btn--primary mt-btn--sm" data-cmp-action="create-company">${icon('plus')}<span>شرکت جدید</span></button>` : ''}
        </div>
      </header>
      <div id="cmpMessage" aria-live="polite">${feedback}</div>
      ${stats()}
      ${featurePanel()}
      ${filtersPanel()}
      <div id="cmpBody">${content}</div>
    </div>`
    el.setAttribute('aria-busy', String(state.loading))
    bind(el)
  }

  const memberTable = (branch, canManage) => `<div class="cmp-table-wrap"><table class="cmp-table"><caption class="cmp-sr-only">اعضای شعبهٔ ${esc(branch.name)}</caption><thead><tr><th scope="col">عضو</th><th scope="col">نقش</th><th scope="col">تاریخ عضویت</th><th scope="col">عملیات</th></tr></thead><tbody>
    ${branch.members.map(member => {
      const person = memberIdentity(member)
      const secondary = person.email
      return `<tr><td><div class="cmp-primary"><span class="cmp-avatar" aria-hidden="true">${esc(person.primary.slice(0, 1))}</span><div><b>${esc(person.primary)}</b>${secondary ? `<small dir="ltr">${esc(secondary)}</small>` : ''}</div></div></td><td>${member.is_manager ? badge('مدیر شعبه', 'info', 'star') : badge('عضو', 'neutral')}</td><td class="mt-num">${esc(safeDate(member.created_at))}</td><td>${canManage && state.enabled ? actionButton('remove-member', 'حذف عضو', 'trash', `data-cmp-branch="${esc(branch.id)}" data-cmp-user="${esc(member.user_id)}"`, 'mt-btn mt-btn--outline mt-btn--sm') : '<span class="cmp-view-only">فقط مشاهده</span>'}</td></tr>`
    }).join('')}
  </tbody></table></div>`

  const membersPanel = (branch, canManage) => {
    const managers = branch.members.filter(member => member.is_manager).length
    const open = state.expandedBranches.has(branch.id) || branch.members.length === 0
    return `<details class="cmp-members" data-cmp-members="${esc(branch.id)}" ${open ? 'open' : ''}>
      <summary><strong>اعضای شعبهٔ ${esc(branch.name)}</strong><span>${faNumber(branch.members.length)} عضو · ${faNumber(managers)} مدیر</span></summary>
      <div class="cmp-members-body">
        <div class="cmp-section-head"><div><h3>تیم شعبه</h3><small>عضو جدید فقط با ایمیل حساب متالینو اضافه می‌شود.</small></div>${canManage && state.enabled ? actionButton('add-member', 'افزودن با ایمیل', 'mail', `data-cmp-branch="${esc(branch.id)}"`) : ''}</div>
        ${branch.members.length ? memberTable(branch, canManage) : emptyState('هنوز عضوی ثبت نشده است', state.enabled && canManage ? 'با ایمیل کاربر، او را به این شعبه دعوت کنید.' : 'پس از افزودن عضو، نام یا ایمیل او در این بخش نمایش داده می‌شود.')}
      </div>
    </details>`
  }

  const branchTable = view => {
    const canManage = canManageCompany(view.company)
    if (!view.branches.length) return emptyState('هنوز شعبه‌ای ثبت نشده است', state.enabled && canManage ? 'برای این شرکت، اولین شعبه را ایجاد کنید.' : 'شعبه‌ای برای این شرکت ثبت نشده است.', state.enabled && canManage ? actionButton('create-branch', 'ایجاد شعبه', 'plus', `data-cmp-company="${esc(view.company.id)}"`) : '')
    return `<div class="cmp-table-wrap"><table class="cmp-table"><caption class="cmp-sr-only">شعب شرکت ${esc(view.company.name || 'نام ثبت نشده')}</caption><thead><tr><th scope="col">شعبه</th><th scope="col">وضعیت</th><th scope="col">اعضا</th><th scope="col">سفارش‌های مرتبط</th><th scope="col">عملیات</th></tr></thead><tbody>
      ${view.branches.map(branch => `<tr>
        <td><div class="cmp-primary"><span class="cmp-avatar" aria-hidden="true">${icon('branch')}</span><div><b>${esc(branch.name)}</b><small>${esc([branch.city, branch.address].filter(Boolean).join(' · ') || 'موقعیت ثبت نشده')}</small>${branch.phone ? `<small dir="ltr">${esc(faDigits(branch.phone))}</small>` : ''}</div></div></td>
        <td>${branch.active ? badge('فعال', 'primary', 'check') : badge('غیرفعال', 'warning')}</td>
        <td><span class="mt-num">${faNumber(branch.members.length)}</span> عضو<small>${faNumber(branch.members.filter(member => member.is_manager).length)} مدیر</small></td>
        <td class="mt-num">${faNumber(branch.orderCount)}</td>
        <td>${canManage && state.enabled ? `<div class="cmp-row-actions">${actionButton('edit-branch', 'ویرایش', 'edit', `data-cmp-branch="${esc(branch.id)}"`)}${actionButton('toggle-branch', branch.active ? 'غیرفعال کردن' : 'فعال کردن', 'power', `data-cmp-branch="${esc(branch.id)}"`)}</div>` : '<span class="cmp-view-only">فقط مشاهده</span>'}</td>
      </tr>`).join('')}
    </tbody></table></div>
    <div class="cmp-members-accordions">${view.branches.map(branch => membersPanel(branch, canManage)).join('')}</div>`
  }

  const companyCard = view => {
    const company = view.company
    const canManage = canManageCompany(company)
    const owner = identity(company.owner_id)
    const ownerLabel = company.owner_id === user?.id ? `${owner.name || owner.email || 'شما'} (شما)` : owner.name || owner.email || 'نام ثبت نشده'
    const mark = clean(company.name).slice(0, 1) || 'ش'
    return `<article class="mt-surface mt-panel cmp-company" aria-labelledby="cmp-company-${esc(company.id)}">
      <header class="cmp-company-head">
        <div class="cmp-company-heading"><span class="cmp-mark" aria-hidden="true">${esc(mark)}</span><div><div class="cmp-title-line"><h2 id="cmp-company-${esc(company.id)}">${esc(company.name || 'نام ثبت نشده')}</h2>${company.active ? badge('فعال', 'primary', 'check') : badge('غیرفعال', 'warning')}</div><p>${esc(company.legal_name || 'نام حقوقی ثبت نشده')}</p></div></div>
        ${canManage && state.enabled ? actionButton('edit-company', 'ویرایش شرکت', 'edit', `data-cmp-company="${esc(company.id)}"`) : badge('فقط مشاهده', 'neutral', 'eye')}
      </header>
      <div class="cmp-company-body">
        <div class="cmp-company-stats">${[['شعب', view.branches.length], ['شعب فعال', view.activeBranches], ['اعضای یکتا', view.uniqueMembers], ['سفارش‌های مرتبط', view.orderCount]].map(([label, value]) => `<div class="cmp-stat"><span>${label}</span><b class="mt-num">${faNumber(value)}</b></div>`).join('')}</div>
        <dl class="cmp-meta"><div><dt>مالک شرکت</dt><dd>${esc(ownerLabel)}</dd></div><div><dt>شناسه ملی</dt><dd class="mt-num" dir="auto">${esc(company.national_id ? faDigits(company.national_id) : 'ثبت نشده')}</dd></div><div><dt>تاریخ ثبت</dt><dd class="mt-num">${esc(safeDate(company.created_at))}</dd></div><div><dt>آخرین به‌روزرسانی</dt><dd class="mt-num">${esc(safeDate(company.updated_at))}</dd></div></dl>
        <section aria-labelledby="cmp-branches-${esc(company.id)}"><div class="cmp-section-head"><div><h3 id="cmp-branches-${esc(company.id)}">شعب شرکت</h3><small>موقعیت، اعضا و سفارش‌های مرتبط با هر شعبه</small></div>${canManage && state.enabled ? actionButton('create-branch', 'شعبهٔ جدید', 'plus', `data-cmp-company="${esc(company.id)}"`) : ''}</div>${branchTable(view)}</section>
      </div>
    </article>`
  }

  const footNote = `<div class="cmp-foot">${icon('info')}<span>تغییر وضعیت شرکت یا شعبه فقط دسترسی و نمایش را تغییر می‌دهد؛ سفارش‌ها، اعضا و مدارک ثبت‌شده حذف نمی‌شوند.</span></div>`

  const renderData = () => {
    state.loading = false
    const data = views()
    const shown = data.filter(matchesFilters)
    const body = shown.length
      ? `<div class="cmp-list" aria-label="فهرست شرکت‌ها">${shown.map(companyCard).join('')}</div><p class="cmp-count">نمایش <b>${faNumber(shown.length)}</b> از <b>${faNumber(data.length)}</b> شرکت</p>${footNote}`
      : data.length
        ? emptyState('شرکتی با این فیلتر پیدا نشد', 'عبارت جستجو یا فیلتر وضعیت را تغییر دهید.', actionButton('reset-filters', 'پاک کردن فیلترها', 'close'))
        : emptyState('هنوز شرکتی ثبت نشده است', state.enabled ? 'برای شروع، شرکت خود را ایجاد کنید و سپس شعب و اعضا را اضافه کنید.' : 'پس از فعال‌سازی قابلیت چندشرکتی توسط مدیر سامانه، می‌توانید شرکت جدید ثبت کنید.', state.enabled && user?.id ? actionButton('create-company', 'ایجاد اولین شرکت', 'plus', '', 'mt-btn mt-btn--primary mt-btn--sm') : '')
    shell(`${state.identityWarning ? notice(state.identityWarning, 'warning') : ''}${body}`)
  }
  const renderLoading = () => { state.loading = true; shell(`<section class="mt-surface mt-panel">${loading('در حال دریافت شرکت‌ها، شعب و اعضا…')}</section>`) }
  const renderError = message => {
    state.loading = false
    state.feedback = null
    shell(`<section class="mt-surface mt-panel cmp-error">${notice(message, 'error')}${emptyState('دریافت اطلاعات ممکن نشد', 'لطفاً بعداً دوباره تلاش کنید.', '<button type="button" class="mt-btn mt-btn--primary mt-btn--sm" data-cmp-action="retry">' + icon('refresh') + '<span>تلاش دوباره</span></button>')}</section>`)
  }

  async function load() {
    const sequence = ++loadSequence
    if (!db) { renderError('دریافت اطلاعات ممکن نشد؛ لطفاً دوباره تلاش کنید.'); return }
    if (!user?.id) { renderError('برای مشاهدهٔ شرکت‌ها و شعب باید وارد حساب شوید.'); return }
    renderLoading()
    try {
      const flag = await db.from('ls_feature_flags').select('enabled,updated_at').eq('key', 'multi_company').maybeSingle()
      if (flag.error) throw flag.error
      if (sequence !== loadSequence) return
      state.enabled = Boolean(flag.data?.enabled)
      state.flagUpdatedAt = flag.data?.updated_at || null

      const [companies, branches, members, orders] = await Promise.all([
        db.from('ls_companies').select('id,name,legal_name,national_id,active,owner_id,created_at,updated_at').order('created_at', { ascending: true }),
        db.from('ls_branches').select('id,company_id,name,city,address,phone,active,created_at,updated_at').order('created_at', { ascending: true }),
        db.from('ls_branch_members').select('branch_id,user_id,is_manager,created_at').order('created_at', { ascending: true }),
        db.from('ls_orders').select('id,branch_id,status').order('created_at', { ascending: false })
      ])
      const error = companies.error || branches.error || members.error || orders.error
      if (error) throw error
      if (sequence !== loadSequence) return

      const profileIds = [...new Set([...(companies.data || []).map(company => company.owner_id), ...(members.data || []).map(member => member.user_id), user.id])]
      const profiles = profileIds.length ? await db.from('ls_profiles').select('id,full_name').in('id', profileIds) : { data: [], error: null }
      if (sequence !== loadSequence) return
      state.companies = companies.data || []
      state.branches = branches.data || []
      state.members = members.data || []
      state.orders = orders.data || []
      state.profiles = new Map((profiles.data || []).map(profile => [profile.id, profile]))
      localProfiles.forEach((profile, id) => state.profiles.set(id, {
        full_name: state.profiles.get(id)?.full_name || profile.full_name || '',
        email: profile.email || ''
      }))
      state.identityWarning = profiles.error ? 'نام برخی کاربران دریافت نشد؛ برچسب «نام ثبت نشده» نمایش داده می‌شود.' : ''
      state.loading = false
      renderData()
    } catch {
      if (sequence === loadSequence) renderError('دریافت اطلاعات ممکن نشد؛ لطفاً دوباره تلاش کنید.')
    }
  }

  const companyFields = company => [
    { name: 'name', label: 'نام شرکت', value: company?.name, required: true, maxlength: 160, placeholder: 'مثلاً شرکت صنایع ساختمانی', autocomplete: 'organization' },
    { name: 'legal_name', label: 'نام حقوقی', value: company?.legal_name, maxlength: 200, placeholder: 'اختیاری' },
    { name: 'national_id', label: 'شناسه ملی', value: company?.national_id, maxlength: 32, placeholder: 'اختیاری', hint: 'شناسه ثبت شرکت؛ در صورت نبود، خالی بماند.' },
    ...(company ? [{ name: 'active', label: 'وضعیت شرکت', type: 'select', value: company.active ? 'true' : 'false', required: true, options: [{ value: 'true', label: 'فعال' }, { value: 'false', label: 'غیرفعال' }] }] : [])
  ]
  const validateName = name => {
    if (name.length < 2) throw new Error('نام باید حداقل ۲ نویسه باشد.')
    if (name.length > 160) throw new Error('نام بیش از حد طولانی است.')
  }
  const branchFields = (branch, company) => [
    { name: 'name', label: 'نام شعبه', value: branch?.name, required: true, maxlength: 160, placeholder: 'مثلاً شعبهٔ مرکزی' },
    { name: 'city', label: 'شهر', value: branch?.city, maxlength: 100, placeholder: 'اختیاری' },
    { name: 'address', label: 'نشانی', type: 'textarea', value: branch?.address, maxlength: 1000, placeholder: 'نشانی کامل شعبه (اختیاری)' },
    { name: 'phone', label: 'تلفن', type: 'tel', value: branch?.phone, maxlength: 32, placeholder: 'اختیاری', autocomplete: 'tel' },
    ...(branch ? [{ name: 'active', label: 'وضعیت شعبه', type: 'select', value: branch.active ? 'true' : 'false', required: true, options: [{ value: 'true', label: 'فعال' }, { value: 'false', label: 'غیرفعال' }] }] : [])
  ]

  const handlers = {
    refresh: button => { if (!button.disabled) { state.feedback = null; return load() } },
    retry: () => { state.feedback = null; return load() },
    filter: button => { state.statusFilter = button.dataset.cmpFilter || 'all'; renderData() },
    'reset-filters': () => { state.q = ''; state.statusFilter = 'all'; renderData() },
    'create-company': button => runOperation(button, async () => {
      const values = await ask('ایجاد شرکت جدید', companyFields(null), { description: 'شرکت به نام حساب واردشدهٔ شما ثبت می‌شود.', confirmText: 'ثبت شرکت', submitLabel: 'ثبت شرکت' })
      if (!values) return
      const name = clean(values.name)
      validateName(name)
      const { error } = await db.from('ls_companies').insert({ owner_id: user.id, name, legal_name: nullable(values.legal_name), national_id: nullable(values.national_id), active: true }).select('id').single()
      if (error) throw error
      report('شرکت جدید با موفقیت ثبت شد.', 'success')
      await load()
    }),
    'edit-company': button => runOperation(button, async () => {
      const company = findCompany(button.dataset.cmpCompany)
      if (!company) throw new Error('شرکت پیدا نشد؛ فهرست را به‌روزرسانی کنید.')
      requireManager(company)
      const values = await ask('ویرایش شرکت', companyFields(company), { description: 'اطلاعات حقوقی و وضعیت شرکت را تغییر دهید.', submitLabel: 'ذخیرهٔ تغییرات' })
      if (!values) return
      const name = clean(values.name)
      validateName(name)
      const active = values.active !== 'false'
      if (active !== company.active && !await askConfirm(active ? 'فعال‌سازی شرکت' : 'غیرفعال‌سازی شرکت', `وضعیت شرکت «${company.name}» تغییر کند؟ اطلاعات و شعب موجود حذف نمی‌شوند.`, { danger: !active, confirmText: active ? 'فعال‌سازی' : 'غیرفعال‌سازی', submitLabel: active ? 'فعال‌سازی' : 'غیرفعال‌سازی' })) return
      const { error } = await db.from('ls_companies').update({ name, legal_name: nullable(values.legal_name), national_id: nullable(values.national_id), active, updated_at: new Date().toISOString() }).eq('id', company.id).select('id').single()
      if (error) throw error
      report('اطلاعات شرکت به‌روزرسانی شد.', 'success')
      await load()
    }),
    'create-branch': button => runOperation(button, async () => {
      const company = findCompany(button.dataset.cmpCompany)
      if (!company) throw new Error('شرکت پیدا نشد؛ فهرست را به‌روزرسانی کنید.')
      requireManager(company)
      const values = await ask('ایجاد شعبهٔ جدید', branchFields(null, company), { description: `شعبهٔ جدید در شرکت «${company.name}» ثبت می‌شود.`, submitLabel: 'ثبت شعبه' })
      if (!values) return
      const name = clean(values.name)
      validateName(name)
      const { error } = await db.from('ls_branches').insert({ company_id: company.id, name, city: nullable(values.city), address: nullable(values.address), phone: nullable(values.phone), active: true }).select('id').single()
      if (error) throw error
      report('شعبهٔ جدید با موفقیت ثبت شد.', 'success')
      await load()
    }),
    'edit-branch': button => runOperation(button, async () => {
      const branch = findBranch(button.dataset.cmpBranch)
      const company = branch && findCompany(branch.company_id)
      if (!branch || !company) throw new Error('شعبه پیدا نشد؛ فهرست را به‌روزرسانی کنید.')
      requireManager(company)
      const values = await ask('ویرایش شعبه', branchFields(branch, company), { description: `اطلاعات شعبه در شرکت «${company.name}» را تغییر دهید.`, submitLabel: 'ذخیرهٔ تغییرات' })
      if (!values) return
      const name = clean(values.name)
      validateName(name)
      const active = values.active !== 'false'
      if (active !== branch.active && !await askConfirm(active ? 'فعال‌سازی شعبه' : 'غیرفعال‌سازی شعبه', `وضعیت شعبهٔ «${branch.name}» تغییر کند؟ سفارش‌ها و اعضای موجود حذف نمی‌شوند.`, { danger: !active, confirmText: active ? 'فعال‌سازی' : 'غیرفعال‌سازی', submitLabel: active ? 'فعال‌سازی' : 'غیرفعال‌سازی' })) return
      const { error } = await db.from('ls_branches').update({ name, city: nullable(values.city), address: nullable(values.address), phone: nullable(values.phone), active, updated_at: new Date().toISOString() }).eq('id', branch.id).select('id').single()
      if (error) throw error
      report('اطلاعات شعبه به‌روزرسانی شد.', 'success')
      await load()
    }),
    'toggle-branch': button => runOperation(button, async () => {
      const branch = findBranch(button.dataset.cmpBranch)
      const company = branch && findCompany(branch.company_id)
      if (!branch || !company) throw new Error('شعبه پیدا نشد؛ فهرست را به‌روزرسانی کنید.')
      requireManager(company)
      const next = !branch.active
      if (!await askConfirm(next ? 'فعال‌سازی شعبه' : 'غیرفعال‌سازی شعبه', next ? `شعبهٔ «${branch.name}» دوباره فعال شود؟` : `شعبهٔ «${branch.name}» غیرفعال شود؟ اعضا و سفارش‌های آن حفظ می‌شوند.`, { danger: !next, confirmText: next ? 'فعال‌سازی' : 'غیرفعال‌سازی', submitLabel: next ? 'فعال‌سازی' : 'غیرفعال‌سازی' })) return
      const { error } = await db.from('ls_branches').update({ active: next, updated_at: new Date().toISOString() }).eq('id', branch.id).select('id').single()
      if (error) throw error
      report(next ? 'شعبه فعال شد.' : 'شعبه غیرفعال شد.', 'success')
      await load()
    }),
    'add-member': button => runOperation(button, async () => {
      const branch = findBranch(button.dataset.cmpBranch)
      const company = branch && findCompany(branch.company_id)
      if (!branch || !company) throw new Error('شعبه پیدا نشد؛ فهرست را به‌روزرسانی کنید.')
      requireManager(company)
      const values = await ask('افزودن عضو با ایمیل', [
        { name: 'email', label: 'ایمیل حساب متالینو', type: 'email', required: true, maxlength: 254, placeholder: 'name@example.com', autocomplete: 'email' },
        { name: 'is_manager', label: 'نقش در شعبه', type: 'select', required: true, value: 'false', options: [{ value: 'false', label: 'عضو شعبه' }, { value: 'true', label: 'مدیر شعبه' }] }
      ], { description: 'عضو جدید با ایمیل حساب او به این شعبه اضافه می‌شود.', submitLabel: 'افزودن عضو' })
      if (!values) return
      const email = clean(values.email).toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('ایمیل معتبر وارد کنید.')
      const previousMemberIds = new Set(state.members.filter(row => row.branch_id === branch.id).map(row => row.user_id))
      const { data, error } = await db.rpc('ls_add_branch_member', { p_branch: branch.id, p_email: email, p_is_manager: values.is_manager === 'true' })
      if (error) throw error
      const mapped = rememberIdentity(data, email)
      if (!mapped) {
        const membership = await db.from('ls_branch_members').select('user_id').eq('branch_id', branch.id)
        if (!membership.error) {
          const added = (membership.data || []).find(row => !previousMemberIds.has(row.user_id))
          if (added) localProfiles.set(added.user_id, { full_name: '', email })
        }
      }
      report('عضو جدید به شعبه اضافه شد.', 'success')
      await load()
    }),
    'remove-member': button => runOperation(button, async () => {
      const branch = findBranch(button.dataset.cmpBranch)
      const company = branch && findCompany(branch.company_id)
      const member = state.members.find(row => row.branch_id === button.dataset.cmpBranch && row.user_id === button.dataset.cmpUser)
      if (!branch || !company || !member) throw new Error('عضو پیدا نشد؛ فهرست را به‌روزرسانی کنید.')
      requireManager(company)
      const person = memberIdentity(member)
      if (!await askConfirm('حذف عضو از شعبه', `دسترسی «${person.primary}» به شعبهٔ «${branch.name}» حذف شود؟`, { danger: true, confirmText: 'حذف دسترسی', submitLabel: 'حذف عضو' })) return
      const { data, error } = await db.from('ls_branch_members').delete().eq('branch_id', branch.id).eq('user_id', member.user_id).select('user_id').maybeSingle()
      if (error) throw error
      if (!data) throw new Error('عضوی حذف نشد؛ مجوز یا وضعیت عضویت را بررسی کنید.')
      localProfiles.delete(member.user_id)
      report('عضو از شعبه حذف شد.', 'success')
      await load()
    }),
    'toggle-feature': button => runOperation(button, async () => {
      if (!admin) throw new Error('تنظیم قابلیت چندشرکتی فقط برای مدیر سامانه است.')
      if (!user?.id) throw new Error('برای تغییر تنظیمات باید وارد حساب شوید.')
      const next = !state.enabled
      if (!await askConfirm(next ? 'فعال‌سازی قابلیت چندشرکتی' : 'غیرفعال‌سازی قابلیت چندشرکتی', next ? 'پس از فعال‌سازی، مالکان شرکت و مدیر سامانه می‌توانند شرکت، شعبه و عضو مدیریت کنند.' : 'پس از غیرفعال‌سازی، تمام عملیات ثبت و تغییر شرکت‌ها، شعب و اعضا مسدود می‌شود؛ اطلاعات قبلی حذف نمی‌شود.', { danger: !next, confirmText: next ? 'فعال‌سازی' : 'غیرفعال‌سازی', submitLabel: next ? 'فعال‌سازی' : 'غیرفعال‌سازی' })) return
      const { data, error } = await db.from('ls_feature_flags').update({ enabled: next, updated_at: new Date().toISOString() }).eq('key', 'multi_company').select('enabled').maybeSingle()
      if (error) throw error
      if (!data) throw new Error('تنظیم قابلیت چندشرکتی در دسترس نیست؛ لطفاً دوباره تلاش کنید.')
      report(next ? 'قابلیت چندشرکتی فعال شد.' : 'قابلیت چندشرکتی غیرفعال شد.', 'success')
      await load()
    }, true)
  }

  function bind(scope) {
    scope.querySelectorAll('[data-cmp-action]').forEach(button => {
      button.addEventListener('click', event => {
        event.preventDefault()
        handlers[button.dataset.cmpAction]?.(button)
      })
    })
    scope.querySelectorAll('[data-cmp-members]').forEach(details => {
      details.addEventListener('toggle', () => {
        if (details.open) state.expandedBranches.add(details.dataset.cmpMembers)
        else state.expandedBranches.delete(details.dataset.cmpMembers)
      })
    })
    const search = scope.querySelector('#cmpSearch')
    if (search) {
      search.addEventListener('input', () => {
        state.q = search.value
        const caret = search.selectionStart
        renderData()
        const next = el.querySelector('#cmpSearch')
        if (next) {
          next.focus({ preventScroll: true })
          try { next.setSelectionRange(caret, caret) } catch { /* چند‌خطی نیست */ }
        }
      })
    }
  }

  await load()
}
