import { esc, faNumber, faDate, setMessage, toast, loading, emptyState, promptDialog, confirmDialog } from './uiKit.js'

const TYPES = { quality_cert: 'گواهی کیفیت', waybill: 'بارنامه', payment_receipt: 'رسید پرداخت', legal: 'مدرک حقوقی', proforma: 'پیش‌فاکتور', other: 'سایر' }
const STATUS = {
  submitted: ['ارسال‌شده', 'docs-status--submitted'],
  in_review: ['در حال بررسی', 'docs-status--review'],
  approved: ['تأییدشده', 'docs-status--approved'],
  rejected: ['ردشده', 'docs-status--rejected']
}
const OK_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const MIME_EXT = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const EXT_MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }
const MIME_LABELS = { 'application/pdf': 'فایل PDF', 'image/jpeg': 'تصویر JPEG', 'image/png': 'تصویر PNG', 'image/webp': 'تصویر WebP' }
const MAX = 10 * 1024 * 1024
const BUCKET = 'sazeyar-docs'
const ORDER_PAGE_SIZE = 25
const STYLE_ID = 'sazeyar-documents-style'
const PENDING = new Set(['submitted', 'in_review'])
let mountSequence = 0

const ICONS = {
  upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  refresh: '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M6.1 8a7 7 0 0 1 11.6-2L20 8M4 16l2.3 2A7 7 0 0 0 18 16"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  inbox: '<path d="M4 4h16l2 11v5H2v-5Z"/><path d="M2 15h6l2 3h4l2-3h6"/>'
}

const PAGE_CSS = `
.docs-page{--docs-submitted-bg:#edf2f7;--docs-submitted-fg:#475569;--docs-review-bg:#fff4dc;--docs-review-fg:#92540b;--docs-approved-bg:#e5f5ec;--docs-approved-fg:#176442;--docs-rejected-bg:#fbecea;--docs-rejected-fg:#a23535;--docs-danger:#a43d35;display:grid;gap:1.5rem}.docs-page .kpi-grid{grid-template-columns:minmax(0,1fr)}
.docs-page *{box-sizing:border-box}.docs-page [hidden]{display:none!important}
.docs-hero{display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap}
.docs-hero h1{margin:.35rem 0 0;font-size:clamp(1.65rem,3vw,2.35rem);font-weight:900;line-height:1.6;color:var(--color-forest-950)}
.docs-hero p{margin:.55rem 0 0;color:var(--color-ink-2);line-height:1.9;max-width:44rem;font-size:.9rem}
.docs-admin-badge{display:inline-flex;align-items:center;gap:.4rem;border:1px solid var(--color-forest-200);background:var(--color-forest-50);color:var(--color-forest-800);border-radius:9999px;padding:.45rem .8rem;font-size:.75rem;font-weight:800}
.docs-upload-layout{display:grid;gap:1.25rem;align-items:start}.docs-page .panel{min-width:0;grid-template-columns:minmax(0,1fr)}.docs-page .panel>*{min-width:0}
.docs-form-head,.docs-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap}
.docs-form-head h2,.docs-section-head h2{margin:0;font-size:1.15rem;font-weight:900;color:var(--color-forest-950)}
.docs-form-head p,.docs-section-head p{margin:.3rem 0 0;font-size:.8rem;line-height:1.8;color:var(--color-mute)}
.docs-page .docs-form{gap:1rem}.docs-page .docs-form .form-grid{gap:.85rem}
.docs-dropzone{position:relative;display:flex;align-items:center;gap:1rem;min-height:9.5rem;padding:1.25rem;border:1.5px dashed var(--color-forest-300);border-radius:1rem;background:var(--color-forest-50);cursor:pointer;transition:border-color .2s,background .2s,transform .2s}
.docs-dropzone:hover,.docs-dropzone:focus-within,.docs-dropzone.is-dragging{border-color:var(--color-forest-700);background:var(--color-forest-100)}
.docs-dropzone.is-busy{opacity:.65;cursor:wait}.docs-dropzone.is-invalid{border-color:var(--docs-danger);background:var(--docs-rejected-bg)}
.docs-upload-mark{display:grid;place-items:center;width:3.4rem;height:3.4rem;flex:none;border-radius:1rem;background:var(--color-forest-800);color:var(--color-forest-50);box-shadow:var(--shadow-card)}
.docs-upload-mark .icon{width:1.6rem;height:1.6rem}.docs-drop-copy{min-width:0}.docs-drop-copy strong{display:block;font-size:.95rem;font-weight:800;color:var(--color-forest-900)}
.docs-drop-copy span{display:block;margin-top:.35rem;font-size:.78rem;line-height:1.8;color:var(--color-ink-2)}
.docs-file-input{position:absolute!important;inline-size:1px!important;block-size:1px!important;padding:0!important;margin:0!important;opacity:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}
.docs-file-preview{display:flex;align-items:center;gap:.75rem;padding:.85rem;border:1px solid var(--color-line);border-radius:.85rem;background:var(--t-surface)}
.docs-file-symbol{display:grid;place-items:center;width:2.6rem;height:2.6rem;flex:none;border-radius:.7rem;background:var(--color-paper-2);color:var(--color-forest-800)}
.docs-file-copy{min-width:0;flex:1}.docs-file-name{display:block;font-weight:800;font-size:.85rem;overflow-wrap:anywhere;unicode-bidi:plaintext;text-align:start}
.docs-file-copy small{display:block;margin-top:.25rem;color:var(--color-mute);font-size:.72rem}.docs-remove-file{flex:none;border:0;background:transparent;color:var(--docs-danger);font-size:.75rem;font-weight:800;padding:.45rem}
.docs-field-error{margin:.4rem 0 0;color:var(--docs-danger);font-size:.76rem;line-height:1.8}.docs-field-error:empty{display:none}
.docs-hint,.docs-orders-warning{margin:0;color:var(--color-mute);font-size:.73rem;line-height:1.8}.docs-orders-warning{color:var(--docs-review-fg)}
.docs-message-slot:empty{display:none}.docs-page .sy-notice,.sy-notice{padding:.8rem 1rem;border:1px solid var(--color-line);border-inline-start-width:4px;border-radius:.75rem;font-size:.82rem;line-height:1.9;background:var(--color-paper)}
.docs-page .sy-notice-info,.sy-notice-info{border-inline-start-color:var(--color-forest-600);background:var(--color-forest-50);color:var(--color-forest-900)}
.docs-page .sy-notice-success,.sy-notice-success{border-inline-start-color:var(--color-forest-600);background:var(--docs-approved-bg);color:var(--docs-approved-fg)}
.docs-page .sy-notice-warning,.sy-notice-warning{border-inline-start-color:var(--color-rust);background:var(--docs-review-bg);color:var(--docs-review-fg)}
.docs-page .sy-notice-error,.sy-notice-error{border-inline-start-color:var(--docs-danger);background:var(--docs-rejected-bg);color:var(--docs-rejected-fg)}
.docs-submit{width:100%;min-height:2.9rem}.docs-submit .icon{width:1.1rem;height:1.1rem}
.docs-guide{background:var(--color-forest-50);border-color:var(--color-forest-200)}.docs-guide h2{display:flex;align-items:center;gap:.5rem;margin:0;font-size:1rem;font-weight:900;color:var(--color-forest-900)}
.docs-guide>p{margin:0;color:var(--color-ink-2);font-size:.82rem;line-height:1.9}
.docs-guide-list{display:grid;gap:.85rem;margin:0;padding:0;list-style:none}.docs-guide-list li{display:flex;align-items:flex-start;gap:.65rem;font-size:.8rem;line-height:1.8;color:var(--color-ink-2)}
.docs-guide-list .icon{width:1.1rem;height:1.1rem;margin-top:.25rem;color:var(--color-forest-700);flex:none}.docs-guide-list strong{color:var(--color-forest-900)}
.docs-order-tools{display:flex;align-items:end;gap:.65rem;flex-wrap:wrap;padding:.75rem;border:1px solid var(--color-line);border-radius:.8rem;background:var(--color-paper-2)}.docs-order-tools label{flex:1;min-width:12rem;margin:0}.docs-order-tools button{min-height:2.65rem}.docs-order-status{margin:0;color:var(--color-mute);font-size:.72rem;line-height:1.8}.docs-pending-note{margin:0;padding:.75rem;border:1px solid var(--color-forest-200);border-radius:.75rem;background:var(--color-forest-50);color:var(--color-forest-900);font-size:.78rem;line-height:1.9}
.docs-filters{display:grid;grid-template-columns:1fr 1fr;gap:.85rem;padding-top:.25rem}.docs-filters label{margin:0}.docs-reset{width:100%;min-height:2.75rem}.docs-filter-summary{margin:0;font-size:.76rem;color:var(--color-mute)}
.docs-refresh{flex:none}.docs-refresh .icon{width:1rem;height:1rem}
.docs-table-wrap{display:none;overflow-x:auto;min-width:0;border:1px solid var(--color-line);border-radius:.9rem;background:var(--t-surface)}
.docs-table{width:100%;min-width:52rem;border-collapse:collapse;text-align:start;font-size:.82rem}.docs-table th{padding:.85rem 1rem;background:var(--color-paper-2);color:var(--color-ink-2);font-size:.73rem;font-weight:800;white-space:nowrap;text-align:start}
.docs-table td{padding:1rem;border-top:1px solid var(--color-line);vertical-align:middle}.docs-table tbody tr:hover{background:var(--color-forest-50)}
.docs-table-file{display:flex;align-items:center;gap:.65rem;min-width:12rem}.docs-table-file>.icon{color:var(--color-forest-700);flex:none}.docs-table-file strong{display:block;max-width:18rem;font-size:.82rem;overflow-wrap:anywhere;unicode-bidi:plaintext}.docs-table-file small{display:block;margin-top:.2rem;color:var(--color-mute);font-size:.7rem}
.docs-date{white-space:nowrap;color:var(--color-ink-2);font-size:.76rem}.docs-order{display:block;max-width:10rem;overflow-wrap:anywhere;font-size:.78rem}.docs-table td small.docs-table-sub{display:block;margin-top:.2rem;color:var(--color-mute);font-size:.7rem}
.docs-status{display:inline-flex;align-items:center;gap:.3rem;border-radius:9999px;padding:.28rem .65rem;font-size:.7rem;font-weight:800;white-space:nowrap;background:var(--docs-submitted-bg);color:var(--docs-submitted-fg)}
.docs-status::before{content:"";width:.4rem;height:.4rem;border-radius:50%;background:currentColor}.docs-status--review{background:var(--docs-review-bg);color:var(--docs-review-fg)}.docs-status--approved{background:var(--docs-approved-bg);color:var(--docs-approved-fg)}.docs-status--rejected{background:var(--docs-rejected-bg);color:var(--docs-rejected-fg)}
.docs-review-note{max-width:20rem;margin-top:.5rem;padding:.45rem .6rem;border-radius:.5rem;background:var(--docs-rejected-bg);color:var(--docs-rejected-fg);font-size:.72rem;line-height:1.8;overflow-wrap:anywhere;white-space:pre-line}
.docs-actions{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}.docs-actions .primary-button,.docs-actions .secondary-button{padding:.5rem .7rem;font-size:.72rem;border-radius:.6rem;gap:.3rem;min-height:2.2rem}.docs-actions .icon{width:.95rem;height:.95rem}
.docs-review-button.docs-approve{color:var(--docs-approved-fg);border-color:var(--docs-approved-fg)}.docs-review-button.docs-reject{color:var(--docs-rejected-fg);border-color:var(--docs-rejected-fg)}
.docs-cards{display:grid;gap:.85rem}.docs-card{display:grid;gap:.9rem;padding:1rem;border:1px solid var(--color-line);border-radius:.9rem;background:var(--t-surface);box-shadow:var(--shadow-card)}
.docs-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.75rem}.docs-card-file{display:flex;align-items:flex-start;gap:.65rem;min-width:0}.docs-card-file>.icon{width:1.25rem;height:1.25rem;color:var(--color-forest-700);flex:none;margin-top:.15rem}.docs-card-file h3{margin:0;font-size:.88rem;font-weight:800;line-height:1.7;overflow-wrap:anywhere;unicode-bidi:plaintext}.docs-card-file p{margin:.15rem 0 0;font-size:.7rem;color:var(--color-mute)}
.docs-meta{display:grid;grid-template-columns:1fr 1fr;gap:.65rem;margin:0;padding:.75rem;border-radius:.7rem;background:var(--color-paper)}.docs-meta dt{color:var(--color-mute);font-size:.68rem}.docs-meta dd{margin:.15rem 0 0;color:var(--color-ink-2);font-size:.77rem;font-weight:700;overflow-wrap:anywhere}.docs-card .docs-actions{padding-top:.75rem;border-top:1px dashed var(--color-line)}
.docs-page .sy-empty{display:grid;justify-items:center;gap:.55rem;padding:2rem 1rem;text-align:center;color:var(--color-mute)}.docs-page .sy-empty-mark{display:grid;place-items:center;width:3.2rem;height:3.2rem;border-radius:1rem;background:var(--color-forest-100);color:var(--color-forest-800);font-weight:900}.docs-page .sy-empty h3{color:var(--color-ink);font-size:.95rem;font-weight:800}.docs-page .sy-empty p{max-width:26rem;font-size:.78rem;line-height:1.9}.docs-page .sy-empty .primary-button,.docs-page .sy-empty .secondary-button{margin-top:.4rem}
.docs-page .sy-loading{display:flex;align-items:center;justify-content:center;gap:.65rem;min-height:11rem;border:1px dashed var(--color-line);border-radius:.9rem;color:var(--color-mute);font-size:.82rem;background:var(--color-paper)}
.sy-spinner{display:inline-block;width:1.1rem;height:1.1rem;flex:none;border:2px solid currentColor;border-inline-start-color:transparent;border-radius:50%;animation:docs-spin .8s linear infinite}
.docs-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}
.docs-spin{animation:docs-spin .9s linear infinite}@keyframes docs-spin{to{transform:rotate(360deg)}}
.docs-page button:focus-visible,.docs-dropzone:focus-within,.sy-dialog button:focus-visible{outline:3px solid var(--color-forest-300);outline-offset:3px}
.sy-dialog-backdrop{position:fixed;inset:0;z-index:150;display:grid;place-items:center;padding:1rem;background:color-mix(in srgb,var(--brand-primary) 58%,transparent);backdrop-filter:blur(5px);animation:docs-fade .18s ease-out}
.sy-dialog{position:relative;width:100%;max-width:31rem;max-height:90vh;overflow:auto;padding:1.5rem;border:1px solid var(--color-line);border-radius:1.25rem;background:var(--color-paper);box-shadow:var(--shadow-lift);animation:docs-rise .2s ease-out;direction:rtl}
.sy-dialog-close{position:absolute;inset-inline-end:.85rem;top:.85rem;display:grid;place-items:center;width:2.2rem;height:2.2rem;border:0;border-radius:50%;background:var(--color-paper-2);color:var(--color-ink-2);font-size:1.35rem;line-height:1}
.sy-dialog-head{display:grid;gap:.45rem;padding-inline-end:2rem}.sy-dialog-head h2{margin:0;font-size:1.2rem;font-weight:900;color:var(--color-forest-950)}.sy-dialog-head p{margin:0;color:var(--color-mute);font-size:.8rem;line-height:1.9}
.sy-dialog-form{display:grid;gap:1rem;margin-top:1.25rem}.sy-dialog-form label small{display:block;margin-top:.35rem;color:var(--color-mute);font-size:.7rem;font-weight:500;line-height:1.8}.sy-dialog-actions{display:flex;justify-content:flex-end;gap:.65rem;flex-wrap:wrap;margin-top:.25rem}.sy-dialog-actions button{min-width:7rem}
.sy-danger-button{background:var(--docs-danger,#a43d35)!important}.sy-danger-button:hover{background:#853029!important}.docs-dialog-error{margin:.4rem 0 0;color:var(--docs-danger,#a43d35);font-size:.75rem;font-weight:700;line-height:1.8}
@keyframes docs-fade{from{opacity:0}to{opacity:1}}@keyframes docs-rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
:root[data-theme="dark"] .docs-page{--docs-submitted-bg:#293744;--docs-submitted-fg:#c4d2df;--docs-review-bg:#3c3221;--docs-review-fg:#f1cb83;--docs-approved-bg:#1d3b2d;--docs-approved-fg:#a5dfbd;--docs-rejected-bg:#402725;--docs-rejected-fg:#f0b2ac;--docs-danger:#e38d85}
:root[data-theme="dark"] .docs-page .panel,:root[data-theme="dark"] .docs-card,:root[data-theme="dark"] .docs-table-wrap,:root[data-theme="dark"] .docs-file-preview{background:var(--t-surface)!important;border-color:var(--color-line)}:root[data-theme="dark"] .docs-dropzone,:root[data-theme="dark"] .docs-guide{background:var(--color-paper-2)!important;border-color:var(--color-line)}:root[data-theme="dark"] .docs-table tbody tr:hover{background:var(--color-paper-2)}:root[data-theme="dark"] .sy-dialog{background:var(--t-surface)!important;border-color:var(--color-line)}
@media(min-width:640px){.docs-page .kpi-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.docs-filters{grid-template-columns:1fr 1fr auto;align-items:end}.docs-reset{width:auto}.docs-submit{width:auto;min-width:12rem}.docs-meta{grid-template-columns:repeat(3,1fr)}}
@media(min-width:900px){.docs-upload-layout{grid-template-columns:minmax(0,1.35fr) minmax(17rem,.65fr)}.docs-page .sy-loading{min-height:13rem}}
@media(min-width:1100px){.docs-table-wrap{display:block}.docs-cards{display:none}}
@media(max-width:420px){.docs-page .panel{padding:1.1rem}.docs-dropzone{align-items:flex-start;padding:1rem}.docs-upload-mark{width:2.8rem;height:2.8rem}.docs-filters{grid-template-columns:1fr}.docs-card-head{align-items:stretch;flex-direction:column}.docs-meta{grid-template-columns:1fr 1fr}.sy-dialog{padding:1.2rem}.sy-dialog-actions{flex-direction:column-reverse}.sy-dialog-actions button{width:100%}}
@media(prefers-reduced-motion:reduce){.docs-page *,.sy-dialog *{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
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
  return Object.prototype.hasOwnProperty.call(STATUS, value) ? STATUS[value] : ['وضعیت نامشخص', 'docs-status--submitted']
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
  const [label, className] = statusInfo(value)
  return `<span class="docs-status ${className}">${esc(label)}</span>`
}

function reviewNote(doc) {
  if (!doc.review_note) return ''
  const label = doc.status === 'rejected' ? 'دلیل رد' : 'یادداشت بررسی'
  return `<div class="docs-review-note"><strong>${label}:</strong> ${esc(doc.review_note)}</div>`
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
    statusFilter: 'all', typeFilter: 'all', selectedFile: null, fileError: '', uploading: false,
    pendingRegistration: null,
    viewing: new Set(), reviewing: new Set(), available: Boolean(user?.id && typeof db?.from === 'function')
  }

  const message = (selector, text, tone = 'info') => { if (current()) setMessage(el, selector, text, tone) }
  const clearMessage = selector => { if (current()) el.querySelector(selector)?.replaceChildren() }
  const notify = (text, tone = 'success') => { if (current()) toast(text, tone) }
  const findDocument = id => state.docs.find(doc => String(doc.id) === String(id))
  const orderMap = () => new Map(state.orders.map(order => [String(order.id), order]))
  const allDocuments = () => state.docs
  const visibleDocuments = () => allDocuments()
    .filter(doc => (state.statusFilter === 'all' || doc.status === state.statusFilter) && (state.typeFilter === 'all' || doc.doc_type === state.typeFilter))
  const orderLabel = id => {
    if (!id) return 'بدون سفارش'
    const number = orderMap().get(String(id))?.order_number
    return number ? `سفارش ${esc(number)}` : 'سفارش مرتبط'
  }

  function actionButtons(doc) {
    const id = esc(doc.id)
    const viewing = state.viewing.has(String(doc.id))
    const canView = Boolean(doc.storage_path && doc.id)
    const view = `<button type="button" class="secondary-button" data-action="view" data-doc-id="${id}" ${viewing || !canView ? 'disabled' : ''} aria-label="${viewing ? 'در حال آماده‌سازی فایل' : `مشاهده ${esc(safeFileName(doc.file_name))}`}">${icon(viewing ? 'refresh' : 'eye', viewing ? 'docs-spin' : '')}<span>${viewing ? 'در حال آماده‌سازی…' : canView ? 'مشاهده' : 'مشاهدهٔ فایل ممکن نیست'}</span></button>`
    if (!admin || !PENDING.has(doc.status)) return `<div class="docs-actions">${view}</div>`
    const disabled = state.uploading || state.reviewing.size > 0 ? 'disabled' : ''
    const review = status => `<button type="button" class="secondary-button docs-review-button docs-${status === 'approved' ? 'approve' : status === 'rejected' ? 'reject' : 'review'}" data-action="review" data-doc-id="${id}" data-next-status="${status}" ${disabled}>${status === 'in_review' ? 'در حال بررسی' : status === 'approved' ? 'تأیید' : 'رد'}</button>`
    return `<div class="docs-actions">${view}${doc.status === 'submitted' ? review('in_review') : ''}${review('approved')}${review('rejected')}</div>`
  }

  function documentCard(doc) {
    return `<article class="docs-card">
      <div class="docs-card-head"><div class="docs-card-file">${icon('file')}<div><h3>${esc(safeFileName(doc.file_name))}</h3><p>${esc(typeLabel(doc.doc_type))}</p></div></div>${statusBadge(doc.status)}</div>
      <dl class="docs-meta"><div><dt>تاریخ ارسال</dt><dd>${esc(safeDate(doc.created_at))}</dd></div><div><dt>سفارش</dt><dd>${orderLabel(doc.order_id)}</dd></div><div><dt>وضعیت</dt><dd>${esc(statusInfo(doc.status)[0])}</dd></div></dl>
      ${reviewNote(doc)}${actionButtons(doc)}
    </article>`
  }

  function documentRow(doc) {
    return `<tr>
      <td><div class="docs-table-file">${icon('file')}<div><strong>${esc(safeFileName(doc.file_name))}</strong><small>${esc(typeLabel(doc.doc_type))}</small></div></div></td>
      <td><span class="docs-order">${orderLabel(doc.order_id)}</span></td>
      <td>${statusBadge(doc.status)}${reviewNote(doc)}</td>
      <td><span class="docs-date">${esc(safeDate(doc.created_at))}</span></td>
      <td>${actionButtons(doc)}</td>
    </tr>`
  }

  function documentsMarkup(list, queue = false) {
    const caption = queue ? 'صف بررسی مدارک' : admin ? 'فهرست تمام مدارک' : 'فهرست مدارک در دسترس'
    return `<div class="docs-table-wrap"><table class="docs-table"><caption class="docs-sr-only">${caption}</caption><thead><tr><th scope="col">مدرک</th><th scope="col">سفارش</th><th scope="col">وضعیت</th><th scope="col">تاریخ ارسال</th><th scope="col">عملیات</th></tr></thead><tbody>${list.map(documentRow).join('')}</tbody></table></div><div class="docs-cards">${list.map(documentCard).join('')}</div>`
  }

  function errorMarkup(title, description) {
    return `<div role="alert">${emptyState(title, description, '<button type="button" class="secondary-button" data-action="refresh">تلاش دوباره</button>')}</div>`
  }

  function renderMetrics() {
    const docs = allDocuments()
    const values = {
      total: docs.length,
      pending: docs.filter(doc => PENDING.has(doc.status)).length,
      approved: docs.filter(doc => doc.status === 'approved').length
    }
    el.querySelectorAll('[data-metric]').forEach(node => {
      node.textContent = state.loading || state.loadError ? '—' : faNumber(values[node.dataset.metric] || 0)
    })
  }

  function renderFilters() {
    const types = [...new Set([...Object.keys(TYPES), ...state.docs.map(doc => doc.doc_type).filter(value => value && value !== 'all')])]
    if (state.typeFilter !== 'all' && !types.includes(state.typeFilter)) state.typeFilter = 'all'
    const typeSelect = el.querySelector('#docTypeFilter')
    if (typeSelect) {
      typeSelect.innerHTML = `<option value="all">همه انواع</option>${types.map(value => `<option value="${esc(value)}">${esc(typeLabel(value))}</option>`).join('')}`
      typeSelect.value = state.typeFilter
      typeSelect.disabled = state.loading || Boolean(state.loadError)
    }
    const statusSelect = el.querySelector('#docStatusFilter')
    if (statusSelect) {
      statusSelect.value = state.statusFilter
      statusSelect.disabled = state.loading || Boolean(state.loadError)
    }
    const summary = el.querySelector('#docFilterSummary')
    if (summary) summary.textContent = state.loading ? 'در حال دریافت فهرست مدارک…' : state.loadError ? 'فهرست مدارک دریافت نشد.' : `${faNumber(visibleDocuments().length)} مدرک با این فیلترها نمایش داده می‌شود.`
    const reset = el.querySelector('#docResetFilters')
    if (reset) reset.disabled = state.loading || (state.statusFilter === 'all' && state.typeFilter === 'all')
  }

  function renderLists() {
    const main = el.querySelector('#docMainList')
    if (!main) return
    main.setAttribute('aria-busy', String(state.loading))
    if (state.loading) {
      main.innerHTML = loading('در حال دریافت مدارک…')
    } else if (state.loadError) {
      main.innerHTML = errorMarkup('دریافت مدارک ممکن نشد', state.loadError)
    } else {
      const docs = visibleDocuments()
      const filtered = state.statusFilter !== 'all' || state.typeFilter !== 'all'
      if (!docs.length) {
        const empty = filtered
          ? emptyState('مدرکی با این فیلترها پیدا نشد', 'نوع یا وضعیت را تغییر دهید تا مدارک دیگر دیده شوند.', '<button type="button" class="secondary-button" data-action="reset-filters">پاک‌کردن فیلترها</button>')
          : emptyState(admin ? 'هنوز مدرکی ثبت نشده است' : 'مدرکی برای نمایش وجود ندارد', admin ? 'مدارک ارسال‌شدهٔ کاربران اینجا نمایش داده می‌شوند.' : 'مدارک خود را از بخش بارگذاری ارسال کنید.', admin ? '' : '<button type="button" class="primary-button" data-action="focus-upload">ارسال اولین مدرک</button>')
        main.innerHTML = empty
      } else main.innerHTML = documentsMarkup(docs)
    }

    const queue = el.querySelector('#docPendingList')
    if (queue && admin) {
      queue.setAttribute('aria-busy', String(state.loading))
      if (state.loading) queue.innerHTML = loading('در حال دریافت صف بررسی…')
      else if (state.loadError) queue.innerHTML = errorMarkup('دریافت صف بررسی ممکن نشد', state.loadError)
      else {
        const pending = state.docs.filter(doc => PENDING.has(doc.status) && (state.typeFilter === 'all' || doc.doc_type === state.typeFilter))
        queue.innerHTML = pending.length
          ? documentsMarkup(pending, true)
          : emptyState('صف بررسی خالی است', state.typeFilter === 'all' ? 'در حال حاضر مدرک منتظر بررسی وجود ندارد.' : 'مدرکی با این نوع در صف بررسی نیست.')
      }
    }
  }

  function syncRefresh() {
    const button = el.querySelector('#docRefresh')
    if (!button) return
    const busy = state.loading || state.uploading || state.reviewing.size > 0
    button.disabled = busy
    button.setAttribute('aria-busy', String(state.loading))
    button.innerHTML = `${icon('refresh', state.loading ? 'docs-spin' : '')}<span>${state.loading ? 'در حال تازه‌سازی…' : 'تازه‌سازی'}</span>`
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
      preview.innerHTML = state.selectedFile ? `<span class="docs-file-symbol">${icon('file')}</span><span class="docs-file-copy"><span class="docs-file-name">${esc(safeFileName(state.selectedFile.name))}</span><small>${esc(fileSize(state.selectedFile.size))} · ${esc(MIME_LABELS[state.selectedFile.type] || 'فرمت فایل')}</small></span><button type="button" class="docs-remove-file" data-action="clear-file" aria-label="حذف فایل انتخاب‌شده" ${state.uploading || state.pendingRegistration || !state.available ? 'disabled' : ''}>حذف</button>` : ''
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

  async function askRejectionReason(doc) {
    const promise = promptDialog('ثبت دلیل رد مدرک', [{
      name: 'reason', label: 'دلیل رد', type: 'textarea', required: true, maxlength: 1000,
      placeholder: 'دلیل رد را واضح و قابل پیگیری بنویسید…', hint: 'این متن برای ارسال‌کنندهٔ مدرک نمایش داده می‌شود.'
    }], {
      description: `مدرک «${safeFileName(doc.file_name)}» رد می‌شود. نوشتن دلیل رد الزامی است.`,
      confirmText: 'رد و ثبت دلیل', cancelText: 'انصراف'
    })
    const backdrop = [...document.querySelectorAll('.sy-dialog-backdrop')].at(-1)
    const form = backdrop?.querySelector('form')
    const textarea = form?.querySelector('textarea[name="reason"]')
    if (form && textarea) {
      form.noValidate = true
      const inlineError = document.createElement('p')
      inlineError.className = 'docs-dialog-error'
      inlineError.setAttribute('role', 'alert')
      inlineError.hidden = true
      textarea.closest('label')?.appendChild(inlineError)
      textarea.addEventListener('input', () => {
        inlineError.hidden = true
        textarea.removeAttribute('aria-invalid')
      })
      form.addEventListener('submit', event => {
        if (textarea.value.trim().length >= 3) return
        event.preventDefault()
        event.stopImmediatePropagation()
        inlineError.textContent = 'دلیل رد را در حداقل ۳ نویسه بنویسید؛ این بخش نمی‌تواند خالی باشد.'
        inlineError.hidden = false
        textarea.setAttribute('aria-invalid', 'true')
        textarea.focus()
      }, { capture: true })
    }
    const values = await promise
    return values ? { reason: String(values.reason || '').trim() } : null
  }

  function updateReviewButtons() {
    const busy = state.uploading || state.reviewing.size > 0
    el.querySelectorAll('[data-action="review"]').forEach(button => { button.disabled = busy })
    syncRefresh()
    syncUploadForm()
  }

  async function reviewDocument(doc, nextStatus) {
    if (!admin || !doc || state.uploading || state.reviewing.size > 0 || !PENDING.has(doc.status)) return
    if (!['in_review', 'approved', 'rejected'].includes(nextStatus)) return
    if (doc.status === 'in_review' && nextStatus === 'in_review') return
    const id = String(doc.id)
    state.reviewing.add(id)
    updateReviewButtons()
    try {
      let note = null
      if (nextStatus === 'rejected') {
        const values = await askRejectionReason(doc)
        if (!values) return
        note = values.reason
      } else {
        const title = nextStatus === 'approved' ? 'تأیید مدرک' : 'انتقال به بررسی'
        const description = nextStatus === 'approved'
          ? `مدرک «${safeFileName(doc.file_name)}» تأیید شود؟ این وضعیت برای ارسال‌کننده ثبت می‌شود.`
          : `مدرک «${safeFileName(doc.file_name)}» به صف «در حال بررسی» منتقل شود؟`
        const confirmed = await confirmDialog(title, description, { danger: false, confirmText: nextStatus === 'approved' ? 'تأیید مدرک' : 'انتقال به بررسی', cancelText: 'انصراف' })
        if (!confirmed) return
      }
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

  el.innerHTML = `<section class="content-section docs-page" dir="rtl" aria-labelledby="docsPageTitle">
    <header class="docs-hero">
      <div><span class="eyebrow">متالینو · فضای مستندات</span><h1 id="docsPageTitle">${admin ? 'مدیریت مدارک' : 'مدارک و پیوست‌ها'}</h1><p>${admin ? 'همهٔ مدارک ثبت‌شده را پیگیری کنید، فایل‌ها را ببینید و مدارک منتظر بررسی را نهایی کنید.' : 'مدارک خود و سفارش‌های قابل دسترسی را یک‌جا ارسال و وضعیت بررسی آن‌ها را پیگیری کنید.'}</p></div>
      ${admin ? '<span class="docs-admin-badge">دسترسی مدیر سامانه</span>' : ''}
    </header>
    <div class="kpi-grid" aria-label="خلاصهٔ مدارک">
      <div class="kpi-card"><span>${admin ? 'کل مدارک' : 'مدارک در دسترس'}</span><b data-metric="total">—</b><em>مجموع فایل‌های ثبت‌شده</em></div>
      <div class="kpi-card"><span>در انتظار بررسی</span><b data-metric="pending">—</b><em>ارسال‌شده یا در حال بررسی</em></div>
      <div class="kpi-card"><span>تأییدشده</span><b data-metric="approved">—</b><em>بررسی نهایی‌شده</em></div>
    </div>
    <div class="docs-upload-layout">
      <section class="panel form-card" aria-labelledby="docsUploadTitle">
        <div class="docs-form-head"><div><h2 id="docsUploadTitle">ارسال مدرک جدید</h2><p>اطلاعات مدرک را انتخاب کنید و فایل معتبر را بارگذاری کنید.</p></div>${icon('upload')}</div>
        <form id="docForm" class="docs-form" novalidate>
          <div class="form-grid">
            <label>نوع مدرک<select name="type" required aria-required="true">${Object.entries(TYPES).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select></label>
            <label>سفارش مرتبط<select name="order"><option value="">بدون سفارش</option>${state.orders.map(order => `<option value="${esc(order.id)}">سفارش ${esc(order.order_number || 'ثبت‌شده')}</option>`).join('')}</select></label>
          </div>
          <div class="docs-order-tools">
            <label>جستجوی شماره سفارش<input id="docOrderSearch" type="search" inputmode="search" autocomplete="off" placeholder="مثلاً شمارهٔ سفارش"></label>
            <button type="button" class="secondary-button" data-action="search-orders">جستجو</button>
            <button type="button" class="secondary-button" data-action="more-orders" hidden>سفارش‌های بیشتر</button>
          </div>
          <p id="docOrdersStatus" class="docs-order-status" aria-live="polite"></p>
          <p id="docOrdersWarning" class="docs-orders-warning" role="status" hidden></p>
          <p id="docPendingRegistration" class="docs-pending-note" role="status" hidden></p>
          <div>
            <label id="docDropzone" class="docs-dropzone" for="docFile" aria-describedby="docFileHint docFileError">
              <span class="docs-upload-mark">${icon('upload')}</span>
              <span class="docs-drop-copy"><strong id="docDropTitle">مدرک را اینجا رها کنید یا انتخاب کنید</strong><span id="docDropText">PDF یا تصویر JPEG، PNG و WebP؛ حداکثر ۱۰ مگابایت</span><span id="docFileHint" class="docs-hint">هر مدرک به‌صورت جداگانه ارسال می‌شود.</span></span>
              <input id="docFile" class="docs-file-input" type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required aria-required="true">
            </label>
            <div id="docFilePreview" class="docs-file-preview" hidden></div>
            <p id="docFileError" class="docs-field-error" role="alert"></p>
          </div>
          <div id="docMsg" class="docs-message-slot" aria-live="polite"></div>
          <button id="docSubmit" class="primary-button docs-submit" type="submit">${icon('upload')}<span>ارسال مدرک</span></button>
        </form>
      </section>
      <aside class="panel docs-guide" aria-labelledby="docsGuideTitle">
        <h2 id="docsGuideTitle">${icon('shield')}راهنمای ارسال و بررسی</h2>
        <p>فایل‌های خوانا و کامل بفرستید تا بررسی مدرک سریع‌تر انجام شود.</p>
        <ul class="docs-guide-list">
          <li>${icon('check')}<span><strong>فرمت مجاز:</strong> PDF و تصاویر JPEG، PNG و WebP با حداکثر حجم ۱۰ مگابایت.</span></li>
          <li>${icon('clock')}<span><strong>پیگیری وضعیت:</strong> پس از ارسال، مدرک در حالت «ارسال‌شده» قرار می‌گیرد و تا پایان بررسی قابل پیگیری است.</span></li>
          <li>${icon('info')}<span><strong>دلیل رد:</strong> اگر مدرکی تأیید نشود، یادداشت بررسی در کنار همان مدرک نمایش داده می‌شود.</span></li>
        </ul>
      </aside>
    </div>
    <div id="docListMsg" class="docs-message-slot" aria-live="polite"></div>
    <section class="panel" aria-labelledby="docsListTitle">
      <div class="docs-section-head"><div><h2 id="docsListTitle">${admin ? 'همهٔ مدارک' : 'مدارک در دسترس'}</h2><p>مدارک خود و سفارش‌هایی که به آن‌ها دسترسی دارید؛ بر اساس نوع و وضعیت فهرست را محدود کنید.</p></div><button id="docRefresh" type="button" class="secondary-button docs-refresh" data-action="refresh">${icon('refresh')}<span>تازه‌سازی</span></button></div>
      <div class="docs-filters">
        <label>وضعیت مدرک<select id="docStatusFilter"><option value="all">همهٔ وضعیت‌ها</option>${Object.entries(STATUS).map(([key, value]) => `<option value="${key}">${value[0]}</option>`).join('')}</select></label>
        <label>نوع مدرک<select id="docTypeFilter"><option value="all">همه انواع</option></select></label>
        <button id="docResetFilters" class="secondary-button docs-reset" type="button" data-action="reset-filters">پاک‌کردن فیلترها</button>
      </div>
      <p id="docFilterSummary" class="docs-filter-summary" aria-live="polite"></p>
      <div id="docMainList"></div>
    </section>
    ${admin ? `<section class="panel" aria-labelledby="docsPendingTitle"><div class="docs-section-head"><div><h2 id="docsPendingTitle">صف بررسی مدارک</h2><p>مدارک ارسال‌شده و در حال بررسی؛ فیلتر نوع روی این صف نیز اعمال می‌شود.</p></div><span class="status-pill">ویژهٔ مدیر</span></div><div id="docPendingList"></div></section>` : ''}
  </section>`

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
  el.querySelector('#docStatusFilter').onchange = event => { state.statusFilter = event.target.value; renderFilters(); renderLists() }
  el.querySelector('#docTypeFilter').onchange = event => { state.typeFilter = event.target.value; renderFilters(); renderLists() }
  el.onclick = event => {
    const button = event.target?.closest?.('[data-action]')
    if (!button || button.disabled || !el.contains(button)) return
    const action = button.dataset.action
    if (action === 'refresh') { if (!state.uploading && state.reviewing.size === 0) loadDocuments() }
    else if (action === 'search-orders') { if (!button.disabled) loadOrders() }
    else if (action === 'more-orders') { if (!button.disabled) loadOrders(true) }
    else if (action === 'reset-filters') { state.statusFilter = 'all'; state.typeFilter = 'all'; renderFilters(); renderLists() }
    else if (action === 'focus-upload') { form.scrollIntoView({ block: 'center' }); fileInput.focus({ preventScroll: true }) }
    else if (action === 'clear-file') clearFile()
    else if (action === 'view') { const doc = findDocument(button.dataset.docId); if (doc) viewDocument(doc) }
    else if (action === 'review') { const doc = findDocument(button.dataset.docId); if (doc) reviewDocument(doc, button.dataset.nextStatus) }
  }

  renderAll()
  await loadDocuments()
}
