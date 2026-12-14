import { esc, faNumber, faDate, setMessage, toast, loading, emptyState, confirmDialog } from './uiKit.js'

const TYPES = { quality_cert: 'گواهی کیفیت', waybill: 'بارنامه', payment_receipt: 'رسید پرداخت', legal: 'مدرک حقوقی', proforma: 'پیش‌فاکتور', other: 'سایر' }
const TYPE_ICON = { quality_cert: 'shield', waybill: 'truck', payment_receipt: 'wallet', legal: 'scale', proforma: 'sheet', other: 'file' }
const STATUS = {
  submitted: { label: 'ارسال‌شده', tone: 'warning' },
  in_review: { label: 'در حال بررسی', tone: 'info' },
  approved: { label: 'تأییدشده', tone: 'primary' },
  rejected: { label: 'ردشده', tone: 'danger' }
}
const OK_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const MIME_EXT = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const EXT_MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }
const MIME_LABELS = { 'application/pdf': 'فایل PDF', 'image/jpeg': 'تصویر JPEG', 'image/png': 'تصویر PNG', 'image/webp': 'تصویر WebP' }
const MAX = 10 * 1024 * 1024
const BUCKET = 'sazeyar-docs'
const ORDER_PAGE_SIZE = 25
const PENDING = new Set(['submitted', 'in_review'])
const STYLE_ID = 'metalino-documents-style'
let mountSequence = 0

const ICONS = {
  upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>',
  files: '<path d="M15 2H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7Z"/><path d="M15 2v5h5"/><path d="M4 8v12a2 2 0 0 0 2 2h9"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  xcircle: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  refresh: '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M6.1 8a7 7 0 0 1 11.6-2L20 8M4 16l2.3 2A7 7 0 0 0 18 16"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  truck: '<path d="M3 6h11v10H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><path d="M16 15h2"/>',
  scale: '<path d="M12 3v18M7 21h10"/><path d="m6 7 6-4 6 4"/><path d="M6 7 3 13a3 3 0 0 0 6 0Z"/><path d="M18 7l-3 6a3 3 0 0 0 6 0Z"/>',
  sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>'
}

const PAGE_CSS = `
.doc-page{display:grid;gap:1rem}
.doc-page [hidden]{display:none!important}
.doc-kpis{display:grid;gap:.7rem;grid-template-columns:1fr}
@media(min-width:560px){.doc-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1100px){.doc-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}}
.doc-filter{display:grid;gap:.75rem}
.doc-filter-row{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}
.doc-filter-row .mt-searchbox{flex:1 1 15rem;min-width:0}
.doc-filter .mt-select{width:auto;min-width:9rem;flex:0 0 auto}
.doc-count{margin-inline-start:auto;font-size:.74rem;font-weight:700;color:rgb(var(--mt-fg-2));white-space:nowrap}
.doc-chips{display:flex;gap:.4rem;flex-wrap:wrap}
.doc-chip{display:inline-flex;align-items:center;gap:.35rem;padding:.34rem .68rem;border:1px solid rgb(var(--mt-line)/.9);border-radius:999px;background:rgb(var(--mt-surface));color:rgb(var(--mt-fg-2));font:inherit;font-size:.72rem;font-weight:700;cursor:pointer;transition:border-color .18s,background .18s,color .18s}
.doc-chip .icon{width:.95rem;height:.95rem}
.doc-chip b{font-size:.7rem;font-weight:900;color:rgb(var(--mt-fg-2))}
.doc-chip:hover{border-color:rgb(var(--mt-primary)/.4);color:rgb(var(--mt-primary))}
.doc-chip.is-active{border-color:rgb(var(--mt-primary)/.55);background:rgb(var(--mt-primary)/.1);color:rgb(var(--mt-primary))}
.doc-chip.is-active b{color:rgb(var(--mt-primary))}
.doc-msg:empty{display:none}
.doc-mine{border:1px solid rgb(var(--mt-line)/.8);border-radius:1rem;padding:.85rem;background:rgb(var(--mt-fg)/.02);display:grid;gap:.6rem}
.doc-mine-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.6rem}
.doc-mine-file{display:flex;align-items:center;gap:.55rem;min-width:0}
.doc-mine-ico{display:grid;place-items:center;width:2.2rem;height:2.2rem;flex:none;border-radius:.7rem;background:rgb(var(--mt-primary)/.1);color:rgb(var(--mt-primary))}
.doc-mine-ico .icon{width:1.1rem;height:1.1rem}
.doc-mine-file b{display:block;font-size:.82rem;font-weight:800;overflow-wrap:anywhere;unicode-bidi:plaintext}
.doc-mine-file small{display:block;margin-top:.15rem;font-size:.68rem;color:rgb(var(--mt-fg-2))}
.doc-meta{display:grid;grid-template-columns:1fr 1fr;gap:.45rem .8rem;margin:0;padding:.6rem .7rem;border-radius:.7rem;background:rgb(var(--mt-surface)/.7)}
.doc-meta dt{font-size:.66rem;color:rgb(var(--mt-fg-2))}
.doc-meta dd{margin:.1rem 0 0;font-size:.75rem;font-weight:700;overflow-wrap:anywhere}
.doc-note{margin:0;padding:.5rem .62rem;border-radius:.55rem;background:rgb(var(--mt-bad)/.08);color:rgb(var(--mt-bad));font-size:.72rem;font-weight:600;line-height:1.9;white-space:pre-line;overflow-wrap:anywhere}
.doc-note--ok{background:rgb(var(--mt-primary)/.08);color:rgb(var(--mt-primary))}
.doc-actions{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap}
.doc-actions .mt-btn{padding:.38rem .62rem;font-size:.7rem;min-height:2rem}
.doc-actions .icon{width:.95rem;height:.95rem}
.doc-approve{color:rgb(var(--mt-primary));border-color:rgb(var(--mt-primary)/.4)}
.doc-approve:hover{background:rgb(var(--mt-primary)/.08)}
.doc-reject{color:rgb(var(--mt-bad));border-color:rgb(var(--mt-bad)/.35)}
.doc-reject:hover{background:rgb(var(--mt-bad)/.07)}
.doc-desktop-table{display:none}
.doc-cards{display:grid;gap:.65rem}
@media(min-width:1024px){.doc-desktop-table{display:block}.doc-cards{display:none}}
.doc-date{white-space:nowrap;color:rgb(var(--mt-fg-2));font-size:.74rem}
.doc-card-actions{padding-top:.6rem;border-top:1px dashed rgb(var(--mt-line))}
.doc-foot{display:flex;gap:.55rem;align-items:flex-start;padding:.8rem .9rem;border:1px dashed rgb(var(--mt-line));border-radius:.85rem;background:rgb(var(--mt-fg)/.02);color:rgb(var(--mt-fg-2));font-size:.73rem;line-height:1.95}
.doc-foot .icon{width:1rem;height:1rem;flex:none;margin-top:.25rem;color:rgb(var(--mt-info))}
.doc-upload-grid{display:grid;gap:.9rem;align-items:start}
@media(min-width:960px){.doc-upload-grid{grid-template-columns:minmax(0,1.5fr) minmax(15rem,.5fr)}}
.doc-form-grid{display:grid;gap:.7rem;grid-template-columns:1fr}
@media(min-width:560px){.doc-form-grid{grid-template-columns:1fr 1fr}}
.doc-drop{position:relative;display:flex;align-items:center;gap:.8rem;min-height:8rem;padding:1rem;border:1.5px dashed rgb(var(--mt-primary)/.35);border-radius:.95rem;background:rgb(var(--mt-primary)/.05);cursor:pointer;transition:border-color .2s,background .2s}
.doc-drop:hover,.doc-drop:focus-within,.doc-drop.is-dragging{border-color:rgb(var(--mt-primary)/.65);background:rgb(var(--mt-primary)/.09)}
.doc-drop.is-invalid{border-color:rgb(var(--mt-bad)/.6);background:rgb(var(--mt-bad)/.06)}
.doc-drop.is-busy{opacity:.65;cursor:wait}
.doc-drop-mark{display:grid;place-items:center;width:2.9rem;height:2.9rem;flex:none;border-radius:.85rem;background:rgb(var(--mt-primary));color:#fff}
.doc-drop-mark .icon{width:1.35rem;height:1.35rem}
.doc-drop b{display:block;font-size:.85rem;font-weight:800;color:rgb(var(--mt-fg))}
.doc-drop span{display:block;margin-top:.3rem;font-size:.72rem;line-height:1.8;color:rgb(var(--mt-fg-2))}
.doc-file-input{position:absolute!important;inline-size:1px!important;block-size:1px!important;padding:0!important;margin:0!important;opacity:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}
.doc-preview{display:flex;align-items:center;gap:.6rem;padding:.62rem .72rem;border:1px solid rgb(var(--mt-line));border-radius:.8rem;background:rgb(var(--mt-surface))}
.doc-preview-ico{display:grid;place-items:center;width:2.3rem;height:2.3rem;flex:none;border-radius:.65rem;background:rgb(var(--mt-fg)/.04);color:rgb(var(--mt-primary))}
.doc-preview-ico .icon{width:1.1rem;height:1.1rem}
.doc-preview b{display:block;font-size:.8rem;font-weight:800;overflow-wrap:anywhere;unicode-bidi:plaintext}
.doc-preview small{display:block;margin-top:.15rem;font-size:.68rem;color:rgb(var(--mt-fg-2))}
.doc-preview button{margin-inline-start:auto}
.doc-error{margin:.35rem 0 0;color:rgb(var(--mt-bad));font-size:.73rem;font-weight:700;line-height:1.8}
.doc-error:empty{display:none}
.doc-orders{display:flex;gap:.5rem;align-items:end;flex-wrap:wrap;padding:.65rem;border:1px solid rgb(var(--mt-line));border-radius:.8rem;background:rgb(var(--mt-fg)/.02)}
.doc-orders .mt-label{flex:1 1 13rem;margin:0}
.doc-orders-status{margin:0;font-size:.7rem;color:rgb(var(--mt-fg-2));line-height:1.8}
.doc-hint{margin:0;font-size:.7rem;color:rgb(var(--mt-fg-2));line-height:1.8}
.doc-guide{border-color:rgb(var(--mt-primary)/.22)!important;background:rgb(var(--mt-primary)/.05)!important}
.doc-guide-list{display:grid;gap:.65rem;margin:.7rem 0 0;padding:0;list-style:none}
.doc-guide-list li{display:flex;gap:.5rem;align-items:flex-start;font-size:.73rem;line-height:1.9;color:rgb(var(--mt-fg-2))}
.doc-guide-list .icon{width:1rem;height:1rem;flex:none;margin-top:.25rem;color:rgb(var(--mt-primary))}
.doc-guide-list strong{color:rgb(var(--mt-fg))}
.doc-modal-backdrop{position:fixed;inset:0;z-index:160;display:grid;place-items:center;padding:1rem;background:rgb(7 40 30/.45);backdrop-filter:blur(5px)}
.doc-modal{width:min(30rem,100%);max-height:90vh;overflow:auto;padding:1.2rem;border:1px solid rgb(var(--mt-line)/.8);border-radius:1.2rem;background:rgb(var(--mt-surface));box-shadow:var(--mt-card-shadow);display:grid;gap:.7rem;direction:rtl}
.doc-modal-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.6rem}
.doc-modal-head h2{margin:.15rem 0 0;font-size:1.05rem;font-weight:900;color:rgb(var(--mt-fg))}
.doc-modal-head p{margin:.25rem 0 0;font-size:.75rem;color:rgb(var(--mt-fg-2));line-height:1.9}
.doc-modal-head .mt-eyebrow{color:rgb(var(--mt-primary)/.85)}
.doc-summary{display:grid;gap:.3rem;padding:.7rem .8rem;border:1px solid rgb(var(--mt-line));border-radius:.75rem;background:rgb(var(--mt-fg)/.02);font-size:.76rem;line-height:1.9;color:rgb(var(--mt-fg-2))}
.doc-summary b{color:rgb(var(--mt-fg))}
.doc-review-form{display:grid;gap:.7rem;margin:0}
.doc-modal .mt-textarea{min-height:6.5rem}
.doc-modal-actions{display:flex;justify-content:flex-end;gap:.5rem;flex-wrap:wrap;margin-top:.15rem}
.doc-page :focus-visible{outline:2px solid rgb(var(--mt-primary)/.55);outline-offset:2px}
@keyframes doc-spin{to{transform:rotate(360deg)}}
.doc-spin{animation:doc-spin .9s linear infinite}
@media(max-width:420px){.doc-modal-actions{flex-direction:column-reverse}.doc-modal-actions .mt-btn{width:100%}}
@media(prefers-reduced-motion:reduce){.doc-page *{animation-duration:.01ms!important;transition-duration:.01ms!important}.doc-spin{animation:none}}
`

function ensureStyles() {
  if (document.getElementById(STYLE_ID) || !document.head) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = PAGE_CSS
  document.head.appendChild(style)
}

function icon(name, extra = '') {
  return `<svg class="icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.file}</svg>`
}

function typeLabel(value) {
  return Object.prototype.hasOwnProperty.call(TYPES, value) ? TYPES[value] : 'سایر مدارک'
}

function statusInfo(value) {
  return STATUS[value] || { label: 'وضعیت نامشخص', tone: 'neutral' }
}

function safeFileName(value) {
  const name = String(value ?? '').split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return name || 'مدرک بدون نام'
}

function safeDate(value) {
  if (!value) return 'ثبت نشده'
  try {
    if (Number.isNaN(new Date(value).getTime())) return 'تاریخ نامشخص'
    return faDate(value)
  } catch {
    return 'تاریخ نامشخص'
  }
}

function fileSize(value) {
  const size = Number(value || 0)
  return size < 1024 * 1024 ? `${faNumber(size / 1024)} کیلوبایت` : `${faNumber(size / (1024 * 1024))} مگابایت`
}

function friendlyError(error, fallback) {
  const raw = String(error?.message || error || '')
  if (/already exists|duplicate|23505|conflict/i.test(raw)) return 'این فایل با مدرک دیگری ثبت شده است. فایل حذف نشده است؛ برای بررسی با پشتیبانی سامانه تماس بگیرید.'
  if (/bucket.*not found|not found.*bucket/i.test(raw)) return 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'
  if (/payload too large|entity too large|exceeded.*(size|limit)|status.*413/i.test(raw)) return 'حجم فایل از محدودیت مجاز بیشتر است. فایلی کوچک‌تر از ۱۰ مگابایت انتخاب کنید.'
  if (/invalid mime|unsupported media|mime type/i.test(raw)) return 'فرمت فایل پشتیبانی نمی‌شود. فقط PDF یا تصویر JPEG، PNG و WebP ارسال کنید.'
  // Never expose an unexpected error object in the interface.
  return fallback || 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'
}

function statusBadge(value) {
  const info = statusInfo(value)
  return `<span class="mt-badge mt-badge--${info.tone}">${esc(info.label)}</span>`
}

function reviewNote(doc) {
  if (!doc.review_note) return ''
  const label = doc.status === 'rejected' ? 'دلیل رد' : 'یادداشت بررسی'
  return `<p class="doc-note${doc.status === 'approved' ? ' doc-note--ok' : ''}"><b>${label}:</b> ${esc(doc.review_note)}</p>`
}

export async function mountDocuments(db, user, el, isAdmin) {
  if (!el || typeof document === 'undefined') return
  ensureStyles()
  const mountId = ++mountSequence
  const admin = Boolean(isAdmin)
  const current = () => mountId === mountSequence && el.isConnected !== false
  const state = {
    docs: [], orders: [], loading: true, loadError: '', ordersError: '', loadPromise: null,
    ordersLoading: false, ordersHasMore: false, orderSearch: '', orderRequest: 0,
    selectedOrderId: '', selectedOrderNumber: '',
    q: '', statusFilter: 'all', typeFilter: 'all', selectedFile: null, fileError: '', uploading: false,
    showUpload: !admin, pendingRegistration: null, reviewTarget: null,
    viewing: new Set(), reviewing: new Set(), available: Boolean(user?.id && typeof db?.from === 'function')
  }

  const message = (selector, text, tone = 'info') => { if (current()) setMessage(el, selector, text, tone) }
  const clearMessage = selector => { if (current()) el.querySelector(selector)?.replaceChildren() }
  const notify = (text, tone = 'success') => { if (current()) toast(text, tone) }
  const findDocument = id => state.docs.find(doc => String(doc.id) === String(id))
  const orderMap = () => new Map(state.orders.map(order => [String(order.id), order]))
  const allDocuments = () => state.docs
  const orderLabel = id => {
    if (!id) return 'بدون سفارش'
    const number = orderMap().get(String(id))?.order_number
    return number ? `سفارش ${esc(number)}` : 'سفارش مرتبط'
  }
  const matchesFilters = doc => {
    if (state.statusFilter !== 'all' && doc.status !== state.statusFilter) return false
    if (state.typeFilter !== 'all' && doc.doc_type !== state.typeFilter) return false
    const needle = state.q.trim().toLowerCase()
    if (!needle) return true
    const number = orderMap().get(String(doc.order_id))?.order_number || ''
    const haystack = `${safeFileName(doc.file_name)} ${typeLabel(doc.doc_type)} ${number} ${doc.id} ${statusInfo(doc.status).label}`.toLowerCase()
    return haystack.includes(needle)
  }
  const visibleDocuments = () => {
    const pendingRank = doc => PENDING.has(doc.status) ? 0 : 1
    return allDocuments()
      .filter(matchesFilters)
      .sort((a, b) => pendingRank(a) - pendingRank(b) || new Date(b.created_at || 0) - new Date(a.created_at || 0))
  }
  const anyFilterActive = () => Boolean(state.q.trim()) || state.statusFilter !== 'all' || state.typeFilter !== 'all'

  function actionButtons(doc) {
    const id = esc(doc.id)
    const viewing = state.viewing.has(String(doc.id))
    const canView = Boolean(doc.storage_path && doc.id)
    const view = `<button type="button" class="mt-btn mt-btn--outline mt-btn--sm" data-action="view" data-doc-id="${id}" ${viewing || !canView ? 'disabled' : ''} aria-label="${viewing ? 'در حال آماده‌سازی فایل' : `مشاهده ${esc(safeFileName(doc.file_name))}`}">${icon(viewing ? 'refresh' : 'eye', viewing ? 'doc-spin' : '')}<span>${viewing ? 'در حال آماده‌سازی…' : canView ? 'مشاهده' : 'فایل موجود نیست'}</span></button>`
    if (!admin || !PENDING.has(doc.status)) return view
    const disabled = state.uploading || state.reviewing.size > 0 ? 'disabled' : ''
    const review = status => `<button type="button" class="mt-btn mt-btn--outline mt-btn--sm ${status === 'approved' ? 'doc-approve' : status === 'rejected' ? 'doc-reject' : ''}" data-action="review" data-doc-id="${id}" data-next-status="${status}" ${disabled}>${status === 'in_review' ? 'در حال بررسی' : status === 'approved' ? 'تأیید' : 'رد'}</button>`
    return `${view}${doc.status === 'submitted' ? review('in_review') : ''}${review('approved')}${review('rejected')}`
  }

  function documentCard(doc) {
    return `<article class="doc-mine">
      <div class="doc-mine-head"><div class="doc-mine-file"><span class="doc-mine-ico">${icon(TYPE_ICON[doc.doc_type] || 'file')}</span><div><b>${esc(safeFileName(doc.file_name))}</b><small>${esc(typeLabel(doc.doc_type))}</small></div></div>${statusBadge(doc.status)}</div>
      <dl class="doc-meta"><div><dt>سفارش مرتبط</dt><dd>${orderLabel(doc.order_id)}</dd></div><div><dt>تاریخ ارسال</dt><dd>${esc(safeDate(doc.created_at))}</dd></div></dl>
      ${reviewNote(doc)}
      <div class="doc-actions doc-card-actions">${actionButtons(doc)}</div>
    </article>`
  }

  function documentRow(doc) {
    return `<tr>
      <td><div class="doc-mine-file"><span class="doc-mine-ico">${icon(TYPE_ICON[doc.doc_type] || 'file')}</span><div><b>${esc(safeFileName(doc.file_name))}</b><small>شناسه ${esc(String(doc.id).slice(0, 8))}</small></div></div></td>
      <td>${esc(typeLabel(doc.doc_type))}</td>
      <td>${orderLabel(doc.order_id)}</td>
      <td><span class="doc-date">${esc(safeDate(doc.created_at))}</span></td>
      <td>${statusBadge(doc.status)}${reviewNote(doc)}</td>
      <td><div class="doc-actions">${actionButtons(doc)}</div></td>
    </tr>`
  }

  function documentsMarkup(list) {
    return `<div class="mt-table-wrap doc-desktop-table"><table class="mt-table docs-table" style="min-width:56rem">
      <thead><tr><th>مدرک</th><th>نوع</th><th>سفارش مرتبط</th><th>تاریخ ارسال</th><th>وضعیت</th><th>اقدامات</th></tr></thead>
      <tbody>${list.map(documentRow).join('')}</tbody>
    </table></div><div class="doc-cards">${list.map(documentCard).join('')}</div>`
  }

  function errorMarkup(title, description) {
    return `<div role="alert">${emptyState(title, description, '<button type="button" class="mt-btn mt-btn--outline mt-btn--sm" data-action="refresh">تلاش دوباره</button>')}</div>`
  }

  function renderMetrics() {
    const docs = allDocuments()
    const values = {
      total: docs.length,
      pending: docs.filter(doc => PENDING.has(doc.status)).length,
      approved: docs.filter(doc => doc.status === 'approved').length,
      rejected: docs.filter(doc => doc.status === 'rejected').length
    }
    el.querySelectorAll('[data-metric]').forEach(node => {
      node.textContent = state.loading || state.loadError ? '—' : faNumber(values[node.dataset.metric] || 0)
    })
  }

  function renderFilters() {
    const docs = allDocuments()
    const types = [...new Set([...Object.keys(TYPES), ...docs.map(doc => doc.doc_type).filter(value => value && value !== 'all')])]
    if (state.typeFilter !== 'all' && !types.includes(state.typeFilter)) state.typeFilter = 'all'
    const typeSelect = el.querySelector('#docTypeFilter')
    if (typeSelect) {
      typeSelect.innerHTML = `<option value="all">همهٔ انواع</option>${types.map(value => `<option value="${esc(value)}">${esc(typeLabel(value))}</option>`).join('')}`
      typeSelect.value = state.typeFilter
      typeSelect.disabled = state.loading || Boolean(state.loadError)
    }
    const statusSelect = el.querySelector('#docStatusFilter')
    if (statusSelect) {
      statusSelect.value = state.statusFilter
      statusSelect.disabled = state.loading || Boolean(state.loadError)
    }
    const search = el.querySelector('#docSearch')
    if (search && document.activeElement !== search) search.value = state.q
    if (search) search.disabled = state.loading || Boolean(state.loadError)
    const chips = el.querySelector('#docKindChips')
    if (chips) {
      chips.innerHTML = types.map(value => {
        const count = docs.filter(doc => doc.doc_type === value).length
        return `<button type="button" class="doc-chip${state.typeFilter === value ? ' is-active' : ''}" data-kind="${esc(value)}" aria-pressed="${state.typeFilter === value}">${icon(TYPE_ICON[value] || 'file')}<span>${esc(typeLabel(value))}</span><b class="mt-num">${faNumber(count)}</b></button>`
      }).join('')
    }
    const summary = el.querySelector('#docFilterSummary')
    if (summary) {
      summary.textContent = state.loading
        ? 'در حال دریافت فهرست مدارک…'
        : state.loadError
          ? 'فهرست مدارک دریافت نشد.'
          : `${faNumber(visibleDocuments().length)} از ${faNumber(docs.length)} مدرک`
    }
    const reset = el.querySelector('#docResetFilters')
    if (reset) reset.disabled = state.loading || !anyFilterActive()
  }

  function renderLists() {
    const main = el.querySelector('#docMainList')
    if (!main) return
    main.setAttribute('aria-busy', String(state.loading))
    const count = el.querySelector('#docListCount')
    if (state.loading) {
      main.innerHTML = loading('در حال دریافت مدارک…')
      if (count) count.textContent = 'در حال دریافت'
    } else if (state.loadError) {
      main.innerHTML = errorMarkup('دریافت مدارک ممکن نشد', state.loadError)
      if (count) count.textContent = 'دریافت نشد'
    } else {
      const docs = visibleDocuments()
      if (count) count.textContent = `${faNumber(docs.length)} مدرک`
      if (!docs.length) {
        const filtered = anyFilterActive()
        main.innerHTML = filtered
          ? emptyState('مدرکی با این فیلترها پیدا نشد', 'عبارت جست‌وجو یا فیلترها را تغییر دهید تا مدارک دیگر دیده شوند.', '<button type="button" class="mt-btn mt-btn--outline mt-btn--sm" data-action="reset-filters">پاک‌کردن فیلترها</button>')
          : emptyState(admin ? 'هنوز مدرکی ثبت نشده است' : 'مدرکی برای نمایش وجود ندارد', admin ? 'مدارک ارسال‌شدهٔ کاربران اینجا نمایش داده می‌شوند.' : 'مدارک خود را از بخش بارگذاری ارسال کنید.', admin ? '' : '<button type="button" class="mt-btn mt-btn--primary mt-btn--sm" data-action="focus-upload">ارسال اولین مدرک</button>')
      } else main.innerHTML = documentsMarkup(docs)
    }
  }

  function syncRefresh() {
    const button = el.querySelector('#docRefresh')
    if (!button) return
    const busy = state.loading || state.uploading || state.reviewing.size > 0
    button.disabled = busy
    button.setAttribute('aria-busy', String(state.loading))
    button.innerHTML = `${icon('refresh', state.loading ? 'doc-spin' : '')}<span>${state.loading ? 'در حال تازه‌سازی…' : 'تازه‌سازی'}</span>`
  }

  function syncUploadForm() {
    const busy = state.uploading || state.loading || state.reviewing.size > 0 || !state.available
    const locked = busy || Boolean(state.pendingRegistration)
    const form = el.querySelector('#docForm')
    const dropzone = el.querySelector('#docDropzone')
    const fileInput = el.querySelector('#docFile')
    const submit = el.querySelector('#docSubmit')
    const search = el.querySelector('#docOrderSearch')
    const searchButton = el.querySelector('[data-action="search-orders"]')
    const more = el.querySelector('[data-action="more-orders"]')
    if (form) form.setAttribute('aria-busy', String(state.uploading))
    if (dropzone) {
      dropzone.classList.toggle('is-busy', busy)
      dropzone.setAttribute('aria-disabled', String(locked))
    }
    if (fileInput) fileInput.disabled = locked
    el.querySelectorAll('#docForm select').forEach(select => { select.disabled = locked })
    if (search) search.disabled = locked
    if (searchButton) searchButton.disabled = locked
    if (more) more.disabled = locked || state.ordersLoading || !state.ordersHasMore
    if (submit) {
      submit.disabled = busy
      submit.innerHTML = state.uploading
        ? '<span class="sy-spinner" aria-hidden="true"></span><span>در حال ثبت مدرک…</span>'
        : state.pendingRegistration
          ? `${icon('refresh')}<span>ثبت دوباره بدون بارگذاری</span>`
          : `${icon('upload')}<span>ارسال مدرک</span>`
    }
    const remove = el.querySelector('[data-action="clear-file"]')
    if (remove) remove.disabled = locked
  }

  function renderFile() {
    const preview = el.querySelector('#docFilePreview')
    const title = el.querySelector('#docDropTitle')
    const hint = el.querySelector('#docDropText')
    const error = el.querySelector('#docFileError')
    const input = el.querySelector('#docFile')
    if (title) title.textContent = state.selectedFile ? 'برای تغییر مدرک، فایل دیگری انتخاب کنید' : 'مدرک را اینجا رها کنید یا انتخاب کنید'
    if (hint) hint.textContent = state.pendingRegistration
      ? 'فایل بارگذاری شده؛ برای تکمیل ثبت، دوباره بارگذاری لازم نیست.'
      : state.selectedFile ? 'فایل انتخاب‌شده پیش از ارسال، دوباره بررسی می‌شود.' : 'PDF یا تصویر JPEG، PNG و WebP؛ حداکثر ۱۰ مگابایت'
    if (error) error.textContent = state.fileError
    if (input) {
      input.setAttribute('aria-invalid', String(Boolean(state.fileError)))
      input.setAttribute('aria-describedby', 'docFileHint docFileError')
    }
    el.querySelector('#docDropzone')?.classList.toggle('is-invalid', Boolean(state.fileError))
    if (preview) {
      preview.hidden = !state.selectedFile
      preview.innerHTML = state.selectedFile ? `<span class="doc-preview-ico">${icon('file')}</span><span><b>${esc(safeFileName(state.selectedFile.name))}</b><small>${esc(fileSize(state.selectedFile.size))} · ${esc(MIME_LABELS[state.selectedFile.type] || 'فرمت فایل')}</small></span><button type="button" class="mt-btn mt-btn--ghost mt-btn--sm" data-action="clear-file" aria-label="حذف فایل انتخاب‌شده" ${state.uploading || state.pendingRegistration || !state.available ? 'disabled' : ''}>حذف</button>` : ''
    }
    const pendingNote = el.querySelector('#docPendingRegistration')
    if (pendingNote) {
      pendingNote.hidden = !state.pendingRegistration
      pendingNote.textContent = state.pendingRegistration ? 'فایل دریافت شده اما ثبت نهایی آن قطعی نیست. فایل حذف نشده است؛ دکمهٔ «ثبت دوباره بدون بارگذاری» را بزنید.' : ''
    }
    syncUploadForm()
  }

  function renderAll() {
    renderMetrics()
    renderFilters()
    renderLists()
    syncRefresh()
    syncUploadForm()
    const warning = el.querySelector('#docOrdersWarning')
    if (warning) {
      warning.hidden = !state.ordersError
      warning.textContent = state.ordersError
    }
    const orderSelect = el.querySelector('#docForm select[name="order"]')
    if (orderSelect) {
      const options = [...state.orders]
      if (state.selectedOrderId && !options.some(order => String(order.id) === state.selectedOrderId)) {
        options.push({ id: state.selectedOrderId, order_number: state.selectedOrderNumber || 'انتخاب‌شده' })
      }
      orderSelect.innerHTML = `<option value="">بدون سفارش</option>${options.map(order => `<option value="${esc(order.id)}">سفارش ${esc(order.order_number || 'ثبت‌شده')}</option>`).join('')}`
      orderSelect.value = state.selectedOrderId
    }
    const search = el.querySelector('#docOrderSearch')
    if (search && document.activeElement !== search) search.value = state.orderSearch
    const more = el.querySelector('[data-action="more-orders"]')
    if (more) more.hidden = !state.ordersHasMore
    const orderStatus = el.querySelector('#docOrdersStatus')
    if (orderStatus) orderStatus.textContent = state.ordersLoading ? 'در حال دریافت سفارش‌ها…' : state.ordersError || 'برای پیدا کردن سفارش‌های قدیمی‌تر، شماره را جستجو کنید.'
  }

  function validatedFile(file) {
    if (!file || !file.size) return { error: 'فایل انتخاب نشده است. یک مدرک برای ارسال انتخاب کنید.' }
    if (file.size > MAX) return { error: `حجم فایل ${fileSize(file.size)} است؛ حداکثر ۱۰ مگابایت مجاز است.` }
    const extension = String(file.name || '').split('.').pop()?.toLowerCase()
    const mime = (file.type || '').split(';')[0].trim().toLowerCase() || EXT_MIME[extension] || ''
    if (!OK_MIME.includes(mime)) return { error: 'نوع فایل پشتیبانی نمی‌شود. فقط PDF یا تصویر JPEG، PNG و WebP انتخاب کنید.' }
    return { mime }
  }

  function selectFile(file, multiple = false) {
    if (state.uploading || state.loading || state.reviewing.size > 0 || state.pendingRegistration || !state.available) return
    state.selectedFile = file || null
    state.fileError = ''
    clearMessage('#docMsg')
    if (multiple) state.fileError = 'هر بار فقط یک مدرک می‌توانید ارسال کنید؛ نخستین فایل انتخاب شده است.'
    else if (file) {
      const result = validatedFile(file)
      if (result.error) state.fileError = result.error
    }
    renderFile()
  }

  function clearFile() {
    if (state.uploading || state.loading || state.reviewing.size > 0 || state.pendingRegistration) return
    state.selectedFile = null
    state.fileError = ''
    const input = el.querySelector('#docFile')
    if (input) input.value = ''
    clearMessage('#docMsg')
    renderFile()
    input?.focus()
  }

  async function loadOrders(append = false) {
    if (!current() || !state.available || state.ordersLoading) return
    const request = ++state.orderRequest
    const search = state.orderSearch.trim()
    const offset = append ? state.orders.length : 0
    state.ordersLoading = true
    state.ordersError = ''
    renderAll()
    try {
      let query = db.from('ls_orders').select('id,order_number').order('created_at', { ascending: false })
      if (search) query = query.ilike('order_number', `%${search}%`)
      const result = await query.range(offset, offset + ORDER_PAGE_SIZE - 1)
      if (!current() || request !== state.orderRequest) return
      if (result?.error) throw result.error
      const page = Array.isArray(result?.data) ? result.data : []
      state.orders = append
        ? [...new Map([...state.orders, ...page].map(order => [String(order.id), order])).values()]
        : page
      state.ordersHasMore = page.length === ORDER_PAGE_SIZE
    } catch (error) {
      if (current() && request === state.orderRequest) {
        state.ordersError = 'فهرست سفارش‌ها دریافت نشد؛ همچنان می‌توانید مدرک را بدون سفارش ارسال کنید.'
      }
    } finally {
      if (current() && request === state.orderRequest) {
        state.ordersLoading = false
        renderAll()
      }
    }
  }

  async function loadDocuments() {
    if (!current()) return
    if (!state.available) {
      state.loading = false
      state.loadError = user?.id ? 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.' : 'برای دریافت و ارسال مدارک، ابتدا وارد حساب خود شوید.'
      renderAll()
      message('#docMsg', state.loadError, 'error')
      return
    }
    if (state.loading && state.loadPromise) return state.loadPromise
    state.loading = true
    state.loadError = ''
    renderAll()

    const task = (async () => {
      try {
        const docsQuery = db.from('ls_documents')
          .select('id,owner_id,order_id,doc_type,file_name,storage_path,mime_type,size_bytes,status,review_note,created_at')
          .order('created_at', { ascending: false })
        const [docsResult] = await Promise.all([docsQuery, loadOrders()])
        if (!current()) return
        if (docsResult?.error) throw docsResult.error
        state.docs = Array.isArray(docsResult?.data) ? docsResult.data : []
      } catch (error) {
        if (current()) state.loadError = friendlyError(error, 'فهرست مدارک دریافت نشد. لطفاً دوباره تلاش کنید.')
      } finally {
        if (current()) {
          state.loading = false
          state.loadPromise = null
          renderAll()
        }
      }
    })()
    state.loadPromise = task
    return task
  }

  function storagePath(orderId, mime) {
    const token = globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`
    const base = orderId ? `order/${orderId}` : String(user.id)
    return `${base}/${token}.${MIME_EXT[mime] || 'bin'}`
  }

  function registrationMatches(doc, pending) {
    const payload = pending?.payload || {}
    return Boolean(doc)
      && String(doc.owner_id) === String(user.id)
      && (doc.order_id || null) === (payload.p_order_id || null)
      && doc.doc_type === payload.p_doc_type
      && doc.file_name === payload.p_file_name
      && doc.storage_path === pending.path
      && doc.mime_type === payload.p_mime_type
      && Number(doc.size_bytes) === Number(payload.p_size_bytes)
  }

  async function reconcileRegistration(pending) {
    try {
      const result = await db.from('ls_documents')
        .select('id,owner_id,order_id,doc_type,file_name,storage_path,mime_type,size_bytes')
        .eq('storage_path', pending.path)
        .limit(1)
      if (result?.error) return { status: 'unknown' }
      const doc = Array.isArray(result?.data) ? result.data[0] : null
      if (!doc) return { status: 'missing' }
      return registrationMatches(doc, pending) ? { status: 'found', doc } : { status: 'conflict' }
    } catch {
      return { status: 'unknown' }
    }
  }

  function completeRegistration(form) {
    form.reset()
    state.selectedFile = null
    state.selectedOrderId = ''
    state.selectedOrderNumber = ''
    state.pendingRegistration = null
    state.fileError = ''
    clearMessage('#docMsg')
    renderFile()
    message('#docMsg', 'مدرک با موفقیت ارسال شد و در فهرست مدارک در دسترس شما ثبت می‌شود.', 'success')
    notify('مدرک با موفقیت ارسال شد.')
    return loadDocuments()
  }

  async function finalizeRegistration(pending) {
    const result = await db.rpc('ls_document_finalize', pending.payload)
    if (result?.error) throw result.error
    if (result?.data == null) throw new Error('finalize unavailable')
  }

  async function retryRegistration(form) {
    const pending = state.pendingRegistration
    if (!pending || state.uploading || state.loading || state.reviewing.size > 0) return
    state.uploading = true
    clearMessage('#docMsg')
    renderFile()
    updateReviewButtons()
    try {
      await finalizeRegistration(pending)
      if (!current()) return
      await completeRegistration(form)
    } catch {
      if (!current()) return
      const reconciled = await reconcileRegistration(pending)
      if (!current()) return
      if (reconciled.status === 'found') {
        await completeRegistration(form)
        return
      }
      if (reconciled.status === 'conflict') {
        form.reset()
        state.selectedFile = null
        state.pendingRegistration = null
        state.fileError = ''
        renderFile()
        const text = 'این فایل با مدرک دیگری ثبت شده است. فایل حذف نشده است؛ برای بررسی با پشتیبانی سامانه تماس بگیرید.'
        message('#docMsg', text, 'error')
        notify(text, 'error')
        return
      }
      const text = 'فایل بارگذاری شده اما ثبت نهایی آن قطعی نیست. فایل حذف نشده است؛ برای تکمیل ثبت، دوباره بارگذاری نکنید و همین دکمه را بزنید.'
      message('#docMsg', text, 'error')
      notify(text, 'error')
    } finally {
      if (current()) {
        state.uploading = false
        renderFile()
        updateReviewButtons()
      }
    }
  }

  async function uploadDocument(form) {
    if (state.uploading || state.loading || state.reviewing.size > 0 || !state.available) return
    if (state.pendingRegistration) return retryRegistration(form)
    const file = state.selectedFile || form.querySelector('[name="file"]')?.files?.[0]
    const result = validatedFile(file)
    if (result.error) {
      state.selectedFile = file || null
      state.fileError = result.error
      renderFile()
      message('#docMsg', result.error, 'error')
      el.querySelector('#docFile')?.focus()
      return
    }
    const values = new FormData(form)
    const docType = String(values.get('type') || '')
    const orderId = String(values.get('order') || '')
    if (!Object.prototype.hasOwnProperty.call(TYPES, docType)) {
      message('#docMsg', 'نوع مدرک را انتخاب کنید.', 'error')
      return
    }
    if (orderId && !state.orders.some(order => String(order.id) === orderId) && orderId !== state.selectedOrderId) {
      message('#docMsg', 'سفارش انتخاب‌شده معتبر نیست. دوباره انتخاب کنید یا مدرک را بدون سفارش بفرستید.', 'error')
      return
    }
    state.uploading = true
    state.fileError = ''
    clearMessage('#docMsg')
    renderFile()
    updateReviewButtons()
    try {
      const storage = db.storage?.from?.(BUCKET)
      if (!storage) throw new Error('storage unavailable')
      const path = storagePath(orderId, result.mime)
      const uploaded = await storage.upload(path, await file.arrayBuffer(), { contentType: result.mime, cacheControl: '3600', upsert: false })
      if (uploaded?.error) {
        const text = friendlyError(uploaded.error, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.')
        message('#docMsg', text, 'error')
        notify(text, 'error')
        return
      }
      state.pendingRegistration = {
        path,
        payload: {
          p_order_id: orderId || null,
          p_doc_type: docType,
          p_file_name: file.name,
          p_storage_path: path,
          p_mime_type: result.mime,
          p_size_bytes: file.size
        }
      }
      renderFile()
      try {
        await finalizeRegistration(state.pendingRegistration)
        if (!current()) return
        await completeRegistration(form)
      } catch {
        if (!current()) return
        const reconciled = await reconcileRegistration(state.pendingRegistration)
        if (!current()) return
        if (reconciled.status === 'found') {
          await completeRegistration(form)
          return
        }
        if (reconciled.status === 'conflict') {
          state.pendingRegistration = null
          const text = 'این فایل با مدرک دیگری ثبت شده است. فایل حذف نشده است؛ برای بررسی با پشتیبانی سامانه تماس بگیرید.'
          message('#docMsg', text, 'error')
          notify(text, 'error')
          return
        }
        const text = 'فایل بارگذاری شده اما ثبت نهایی آن قطعی نیست. فایل حذف نشده است؛ برای تکمیل ثبت، دوباره بارگذاری نکنید و دکمهٔ ثبت دوباره را بزنید.'
        message('#docMsg', text, 'error')
        notify(text, 'error')
      }
    } catch (error) {
      const text = friendlyError(error, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.')
      message('#docMsg', text, 'error')
      notify(text, 'error')
    } finally {
      if (current()) {
        state.uploading = false
        renderFile()
        updateReviewButtons()
      }
    }
  }

  async function viewDocument(doc) {
    if (!doc?.storage_path || state.viewing.has(String(doc.id))) return
    const id = String(doc.id)
    let popup = null
    try { popup = window.open('', '_blank') } catch { popup = null }
    if (!popup) {
      const text = 'پنجرهٔ نمایش فایل باز نشد. لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'
      message('#docListMsg', text, 'error')
      notify(text, 'error')
      return
    }
    state.viewing.add(id)
    renderLists()
    try {
      const result = await db.storage.from(BUCKET).createSignedUrl(doc.storage_path, 120)
      if (!current()) { popup.close(); return }
      const signedUrl = result?.data?.signedUrl
      if (result?.error || !signedUrl) throw result?.error || new Error('signed url unavailable')
      try { popup.opener = null } catch { /* The blank viewing window remains usable. */ }
      popup.location.replace(signedUrl)
    } catch (error) {
      popup.close()
      const text = friendlyError(error, 'امکان مشاهدهٔ فایل فراهم نشد. لطفاً دوباره تلاش کنید.')
      message('#docListMsg', text, 'error')
      notify(text, 'error')
    } finally {
      state.viewing.delete(id)
      if (current()) renderLists()
    }
  }

  function updateReviewButtons() {
    const busy = state.uploading || state.reviewing.size > 0
    el.querySelectorAll('[data-action="review"]').forEach(button => { button.disabled = busy })
    syncRefresh()
    syncUploadForm()
  }

  function closeReviewModal() {
    const modal = el.querySelector('#docReviewModal')
    if (!modal || modal.hidden) return
    modal.hidden = true
    document.body.style.overflow = ''
    state.reviewTarget = null
    el.querySelector('#docReviewError').hidden = true
    el.querySelector('#docReviewNote').value = ''
  }

  function openReviewModal(doc, nextStatus) {
    const modal = el.querySelector('#docReviewModal')
    if (!modal) return
    state.reviewTarget = { doc, nextStatus }
    const rejecting = nextStatus === 'rejected'
    el.querySelector('#docReviewTitle').textContent = rejecting ? 'رد مدرک' : 'تأیید مدرک'
    el.querySelector('#docReviewHint').textContent = rejecting
      ? 'دلیل رد برای ارسال‌کننده نمایش داده می‌شود؛ لحن آن باید روشن و قابل پیگیری باشد.'
      : 'تأیید مدرک فقط وضعیت بررسی را ثبت می‌کند و سفارش یا مبلغی را تغییر نمی‌دهد.'
    el.querySelector('#docReviewSummary').innerHTML = `<span>مدرک: <b>${esc(safeFileName(doc.file_name))}</b></span><span>نوع: <b>${esc(typeLabel(doc.doc_type))}</b></span><span>سفارش مرتبط: <b>${orderLabel(doc.order_id)}</b></span>`
    el.querySelector('#docReviewReq').textContent = rejecting ? '(الزامی)' : '(اختیاری)'
    const note = el.querySelector('#docReviewNote')
    note.value = ''
    note.placeholder = rejecting ? 'دلیل رد را واضح و قابل پیگیری بنویسید…' : 'در صورت نیاز، توضیح کوتاهی برای تأیید بنویسید…'
    note.setAttribute('aria-invalid', 'false')
    const error = el.querySelector('#docReviewError')
    error.hidden = true
    error.textContent = ''
    const submit = el.querySelector('#docReviewSubmit')
    submit.className = `mt-btn ${rejecting ? 'mt-btn--danger' : 'mt-btn--primary'}`
    submit.textContent = rejecting ? 'رد و ثبت دلیل' : 'تأیید مدرک'
    modal.hidden = false
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => note.focus())
  }

  function reviewError(text) {
    const error = el.querySelector('#docReviewError')
    const note = el.querySelector('#docReviewNote')
    error.textContent = text
    error.hidden = false
    note.setAttribute('aria-invalid', 'true')
    note.focus()
  }

  async function submitReview() {
    const target = state.reviewTarget
    if (!target || state.reviewing.size > 0) return
    const noteEl = el.querySelector('#docReviewNote')
    const note = String(noteEl?.value || '').trim()
    if (target.nextStatus === 'rejected' && note.length < 3) {
      reviewError('دلیل رد را در حداقل ۳ نویسه بنویسید؛ این بخش نمی‌تواند خالی باشد.')
      return
    }
    closeReviewModal()
    await performReview(target.doc, target.nextStatus, note || null)
  }

  async function performReview(doc, nextStatus, note) {
    const id = String(doc.id)
    if (!admin || state.uploading || state.reviewing.size > 0 || !PENDING.has(doc.status)) return
    state.reviewing.add(id)
    updateReviewButtons()
    try {
      if (!current()) return
      if (typeof db.rpc !== 'function') {
        const text = 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.'
        message('#docListMsg', text, 'error')
        notify(text, 'error')
        return
      }
      message('#docListMsg', 'در حال ثبت وضعیت مدرک…', 'info')
      const result = await db.rpc('ls_doc_review', { p_doc: id, p_status: nextStatus, p_note: note })
      if (!current()) return
      if (result?.error || result?.data === false) {
        const text = friendlyError(result?.error, 'لطفاً دوباره تلاش کنید و در صورت ادامهٔ مشکل با پشتیبانی تماس بگیرید.')
        message('#docListMsg', text, 'error')
        notify(text, 'error')
        return
      }
      const success = nextStatus === 'approved' ? 'مدرک تأیید شد.' : nextStatus === 'rejected' ? 'مدرک رد شد و دلیل آن ثبت شد.' : 'مدرک به حالت «در حال بررسی» منتقل شد.'
      message('#docListMsg', success, 'success')
      notify(success)
      await loadDocuments()
    } catch (error) {
      const text = friendlyError(error, 'ثبت وضعیت مدرک انجام نشد. لطفاً دوباره تلاش کنید.')
      message('#docListMsg', text, 'error')
      notify(text, 'error')
    } finally {
      state.reviewing.delete(id)
      if (current()) updateReviewButtons()
    }
  }

  async function reviewDocument(doc, nextStatus) {
    if (!admin || !doc || state.uploading || state.reviewing.size > 0 || !PENDING.has(doc.status)) return
    if (!['in_review', 'approved', 'rejected'].includes(nextStatus)) return
    if (doc.status === 'in_review' && nextStatus === 'in_review') return
    if (nextStatus === 'in_review') {
      const confirmed = await confirmDialog('انتقال به بررسی', `مدرک «${safeFileName(doc.file_name)}» به صف «در حال بررسی» منتقل شود؟`, { danger: false, confirmText: 'انتقال به بررسی', cancelText: 'انصراف' })
      if (!confirmed || !current()) return
      await performReview(doc, 'in_review', null)
      return
    }
    openReviewModal(doc, nextStatus)
  }

  function setUploadVisible(show) {
    state.showUpload = Boolean(show)
    const wrap = el.querySelector('#docUploadWrap')
    if (wrap) wrap.hidden = !state.showUpload
    const toggle = el.querySelector('[data-action="toggle-upload"]')
    if (toggle) toggle.setAttribute('aria-expanded', String(state.showUpload))
    if (state.showUpload) el.querySelector('#docUploadWrap')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  el.innerHTML = `<div class="mt-page doc-page" dir="rtl">
    <header class="mt-pagehead">
      <div>
        <span class="mt-eyebrow">${admin ? 'مدیریت مدارک' : 'میز اسناد و مدارک'}</span>
        <h1>${admin ? 'بررسی مدارک سفارش‌ها' : 'مدارک و پیوست‌ها'}</h1>
        <p>${admin ? 'مدارک ارسال‌شده را بررسی، تأیید یا رد کنید؛ وضعیت هر مدرک بلافاصله برای ارسال‌کننده ثبت می‌شود.' : 'مدارک سفارش‌های خود را ارسال کنید و وضعیت بررسی آن‌ها را یک‌جا پیگیری کنید.'}</p>
      </div>
      <div class="mt-pagehead-actions">
        ${admin ? `<button class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-action="toggle-upload" aria-expanded="${state.showUpload}">${icon('upload')} ارسال مدرک</button>` : ''}
        <button id="docRefresh" class="mt-btn mt-btn--outline mt-btn--sm" type="button" data-action="refresh">${icon('refresh')}<span>تازه‌سازی</span></button>
      </div>
    </header>

    <div class="doc-kpis" aria-label="خلاصهٔ مدارک">
      <article class="mt-surface mt-stat mt-lift"><div class="mt-stat-top"><span class="mt-stat-label">کل مدارک</span><span class="mt-stat-icon">${icon('files')}</span></div><b class="mt-stat-value mt-num" data-metric="total">—</b><span class="mt-stat-hint">همهٔ مدارک در دسترس</span></article>
      <article class="mt-surface mt-stat mt-lift"><div class="mt-stat-top"><span class="mt-stat-label">در انتظار بررسی</span><span class="mt-stat-icon mt-stat-icon--warning">${icon('clock')}</span></div><b class="mt-stat-value mt-num" data-metric="pending">—</b><span class="mt-stat-hint">ارسال‌شده یا در حال بررسی</span></article>
      <article class="mt-surface mt-stat mt-lift"><div class="mt-stat-top"><span class="mt-stat-label">تأییدشده</span><span class="mt-stat-icon mt-stat-icon--deep">${icon('check')}</span></div><b class="mt-stat-value mt-num" data-metric="approved">—</b><span class="mt-stat-hint">بررسی نهایی‌شده</span></article>
      <article class="mt-surface mt-stat mt-lift"><div class="mt-stat-top"><span class="mt-stat-label">ردشده</span><span class="mt-stat-icon mt-stat-icon--danger">${icon('xcircle')}</span></div><b class="mt-stat-value mt-num" data-metric="rejected">—</b><span class="mt-stat-hint">نیازمند اصلاح و ارسال دوباره</span></article>
    </div>

    <div id="docUploadWrap" ${admin && !state.showUpload ? 'hidden' : ''}>
      <div class="doc-upload-grid">
        <section class="mt-surface mt-panel" aria-labelledby="docsUploadTitle">
          <div class="mt-panel-head"><div><h2 id="docsUploadTitle">ارسال مدرک جدید</h2><p>اطلاعات مدرک را انتخاب کنید و فایل معتبر را بارگذاری کنید.</p></div></div>
          <form id="docForm" novalidate>
            <div class="doc-form-grid">
              <label class="mt-label">نوع مدرک<select class="mt-select" name="type" required aria-required="true">${Object.entries(TYPES).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select></label>
              <label class="mt-label">سفارش مرتبط<select class="mt-select" name="order"><option value="">بدون سفارش</option>${state.orders.map(order => `<option value="${esc(order.id)}">سفارش ${esc(order.order_number || 'ثبت‌شده')}</option>`).join('')}</select></label>
            </div>
            <div class="doc-orders" style="margin-top:.7rem">
              <label class="mt-label">جستجوی شماره سفارش<input id="docOrderSearch" class="mt-input" type="search" inputmode="search" autocomplete="off" placeholder="مثلاً شمارهٔ سفارش"></label>
              <button type="button" class="mt-btn mt-btn--outline mt-btn--sm" data-action="search-orders">${icon('search')} جستجو</button>
              <button type="button" class="mt-btn mt-btn--ghost mt-btn--sm" data-action="more-orders" hidden>سفارش‌های بیشتر</button>
            </div>
            <p id="docOrdersStatus" class="doc-orders-status" aria-live="polite"></p>
            <p id="docOrdersWarning" class="doc-error" role="status" hidden></p>
            <p id="docPendingRegistration" class="doc-note doc-note--ok" role="status" hidden></p>
            <div style="margin-top:.7rem">
              <label id="docDropzone" class="doc-drop" for="docFile" aria-describedby="docFileHint docFileError">
                <span class="doc-drop-mark">${icon('upload')}</span>
                <span><b id="docDropTitle">مدرک را اینجا رها کنید یا انتخاب کنید</b><span id="docDropText">PDF یا تصویر JPEG، PNG و WebP؛ حداکثر ۱۰ مگابایت</span><span id="docFileHint" class="doc-hint">هر مدرک به‌صورت جداگانه ارسال می‌شود.</span></span>
                <input id="docFile" class="doc-file-input" type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required aria-required="true">
              </label>
              <div id="docFilePreview" class="doc-preview" style="margin-top:.55rem" hidden></div>
              <p id="docFileError" class="doc-error" role="alert"></p>
            </div>
            <div id="docMsg" class="doc-msg" aria-live="polite" style="margin-top:.6rem"></div>
            <button id="docSubmit" class="mt-btn mt-btn--primary" type="submit" style="width:100%;margin-top:.7rem">${icon('upload')}<span>ارسال مدرک</span></button>
          </form>
        </section>
        <aside class="mt-surface mt-panel doc-guide" aria-labelledby="docsGuideTitle">
          <div class="mt-panel-head"><div><h2 id="docsGuideTitle">راهنمای ارسال و بررسی</h2><p>فایل خوانا و کامل بفرستید تا بررسی سریع‌تر انجام شود.</p></div>${icon('shield')}</div>
          <ul class="doc-guide-list">
            <li>${icon('check')}<span><strong>فرمت مجاز:</strong> PDF و تصاویر JPEG، PNG و WebP با حداکثر حجم ۱۰ مگابایت.</span></li>
            <li>${icon('clock')}<span><strong>پیگیری وضعیت:</strong> پس از ارسال، مدرک در حالت «ارسال‌شده» قرار می‌گیرد و تا پایان بررسی قابل پیگیری است.</span></li>
            <li>${icon('info')}<span><strong>دلیل رد:</strong> اگر مدرکی تأیید نشود، یادداشت بررسی در کنار همان مدرک نمایش داده می‌شود.</span></li>
          </ul>
        </aside>
      </div>
    </div>

    <section class="mt-surface mt-panel doc-filter" aria-label="پالایش مدارک">
      <div class="doc-filter-row">
        <label class="mt-searchbox">${icon('search')}<input id="docSearch" type="search" maxlength="80" autocomplete="off" placeholder="نام فایل، نوع مدرک، شمارهٔ سفارش…" aria-label="جست‌وجوی مدرک"></label>
        <select id="docStatusFilter" class="mt-select" aria-label="وضعیت مدرک"><option value="all">همهٔ وضعیت‌ها</option>${Object.entries(STATUS).map(([key, value]) => `<option value="${key}">${value.label}</option>`).join('')}</select>
        <select id="docTypeFilter" class="mt-select" aria-label="نوع مدرک"><option value="all">همهٔ انواع</option></select>
        <button id="docResetFilters" class="mt-btn mt-btn--ghost mt-btn--sm" type="button" data-action="reset-filters">${icon('refresh')} پاک‌کردن</button>
        <span id="docFilterSummary" class="doc-count" aria-live="polite"></span>
      </div>
      <div id="docKindChips" class="doc-chips" aria-label="پالایش بر اساس نوع مدرک"></div>
    </section>

    <div id="docListMsg" class="doc-msg" aria-live="polite"></div>
    <section class="mt-surface mt-panel" aria-labelledby="docsListTitle">
      <div class="mt-panel-head"><div><h2 id="docsListTitle">${admin ? 'همهٔ مدارک' : 'مدارک من'}</h2><p>مدارک در انتظار بررسی بالای فهرست می‌آیند؛ با جست‌وجو و نوع مدرک فهرست را محدود کنید.</p></div><span id="docListCount" class="mt-badge mt-badge--neutral">—</span></div>
      <div id="docMainList"></div>
    </section>

    <div class="doc-foot">${icon('info')}<span>تأیید یا رد مدرک فقط وضعیت بررسی را ثبت می‌کند و هیچ مبلغ یا سفارشی را جابه‌جا نمی‌کند. یادداشت بررسی برای ارسال‌کننده نمایش داده می‌شود.</span></div>

    <div id="docReviewModal" class="sy-dialog-backdrop doc-modal-backdrop" hidden>
      <section class="sy-dialog doc-modal" role="dialog" aria-modal="true" aria-labelledby="docReviewTitle" aria-describedby="docReviewHint">
        <div class="doc-modal-head">
          <div><span class="mt-eyebrow">بررسی مدرک</span><h2 id="docReviewTitle">تأیید مدرک</h2><p id="docReviewHint"></p></div>
          <button class="mt-icon-btn" type="button" data-action="close-review" aria-label="بستن">${icon('close')}</button>
        </div>
        <form id="docReviewForm" class="doc-review-form" novalidate>
          <div id="docReviewSummary" class="doc-summary"></div>
          <label class="mt-label" for="docReviewNote">یادداشت بررسی <span id="docReviewReq">(اختیاری)</span>
            <textarea id="docReviewNote" name="reason" class="mt-textarea" maxlength="1000" aria-describedby="docReviewError"></textarea>
          </label>
          <p id="docReviewError" class="docs-dialog-error doc-error" role="alert" hidden></p>
          <div class="doc-modal-actions">
            <button id="docReviewSubmit" class="mt-btn mt-btn--primary" type="submit">تأیید مدرک</button>
            <button class="mt-btn mt-btn--outline" type="button" data-action="close-review">انصراف</button>
          </div>
        </form>
      </section>
    </div>
  </div>`

  const form = el.querySelector('#docForm')
  const fileInput = el.querySelector('#docFile')
  const dropzone = el.querySelector('#docDropzone')
  let dragDepth = 0
  form.onsubmit = event => { event.preventDefault(); uploadDocument(form) }
  fileInput.onchange = () => selectFile(fileInput.files?.[0] || null)
  form.querySelector('[name="order"]').onchange = event => {
    state.selectedOrderId = event.target.value
    state.selectedOrderNumber = state.orders.find(order => String(order.id) === state.selectedOrderId)?.order_number || ''
  }
  const orderSearch = el.querySelector('#docOrderSearch')
  orderSearch.oninput = event => { state.orderSearch = event.target.value }
  orderSearch.onkeydown = event => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    if (!orderSearch.disabled) loadOrders()
  }
  dropzone.ondragenter = event => {
    event.preventDefault()
    if (state.uploading || state.loading || state.reviewing.size > 0 || state.pendingRegistration || !Array.from(event.dataTransfer?.types || []).includes('Files')) return
    dragDepth += 1
    dropzone.classList.add('is-dragging')
  }
  dropzone.ondragover = event => {
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = state.uploading || state.loading || state.reviewing.size > 0 || state.pendingRegistration ? 'none' : 'copy'
  }
  dropzone.ondragleave = () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dropzone.classList.remove('is-dragging') }
  dropzone.ondrop = event => {
    event.preventDefault()
    dragDepth = 0
    dropzone.classList.remove('is-dragging')
    const files = [...(event.dataTransfer?.files || [])]
    if (files.length) selectFile(files[0], files.length > 1)
  }
  const search = el.querySelector('#docSearch')
  search.oninput = event => {
    state.q = event.target.value
    renderFilters()
    renderLists()
    const reset = el.querySelector('#docResetFilters')
    if (reset) reset.disabled = !anyFilterActive()
  }
  el.querySelector('#docStatusFilter').onchange = event => { state.statusFilter = event.target.value; renderFilters(); renderLists() }
  el.querySelector('#docTypeFilter').onchange = event => { state.typeFilter = event.target.value; renderFilters(); renderLists() }
  el.querySelector('#docKindChips').onclick = event => {
    const chip = event.target?.closest?.('[data-kind]')
    if (!chip) return
    const value = chip.dataset.kind
    state.typeFilter = state.typeFilter === value ? 'all' : value
    renderFilters()
    renderLists()
  }
  const modal = el.querySelector('#docReviewModal')
  modal.addEventListener('click', event => { if (event.target === modal) closeReviewModal() })
  el.querySelector('#docReviewForm').addEventListener('submit', event => { event.preventDefault(); submitReview() })
  el.querySelector('#docReviewNote').addEventListener('input', () => {
    const note = el.querySelector('#docReviewNote')
    note.setAttribute('aria-invalid', 'false')
    el.querySelector('#docReviewError').hidden = true
  })
  const onKey = event => {
    if (!current()) { document.removeEventListener('keydown', onKey); return }
    if (event.key === 'Escape' && !modal.hidden) closeReviewModal()
  }
  document.addEventListener('keydown', onKey)
  el.onclick = event => {
    const button = event.target?.closest?.('[data-action]')
    if (!button || button.disabled || !el.contains(button)) return
    const action = button.dataset.action
    if (action === 'refresh') { if (!state.uploading && state.reviewing.size === 0) loadDocuments() }
    else if (action === 'search-orders') { if (!button.disabled) loadOrders() }
    else if (action === 'more-orders') { if (!button.disabled) loadOrders(true) }
    else if (action === 'reset-filters') {
      state.q = ''
      state.statusFilter = 'all'
      state.typeFilter = 'all'
      const searchInput = el.querySelector('#docSearch')
      if (searchInput) searchInput.value = ''
      renderFilters()
      renderLists()
    }
    else if (action === 'toggle-upload') setUploadVisible(!state.showUpload)
    else if (action === 'focus-upload') { setUploadVisible(true); requestAnimationFrame(() => el.querySelector('#docFile')?.focus({ preventScroll: true })) }
    else if (action === 'clear-file') clearFile()
    else if (action === 'view') { const doc = findDocument(button.dataset.docId); if (doc) viewDocument(doc) }
    else if (action === 'review') { const doc = findDocument(button.dataset.docId); if (doc) reviewDocument(doc, button.dataset.nextStatus) }
    else if (action === 'close-review') closeReviewModal()
  }

  renderAll()
  await loadDocuments()
}
