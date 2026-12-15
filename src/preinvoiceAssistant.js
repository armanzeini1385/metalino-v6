import { logEvent } from './localEvents.js'
import { matchCatalogItem, cleanUnit, normalizeFa } from './catalogMatch.js'
import { resolveBasePrice, canApplyPriceChange } from './basePrices.js'
import { applyMarkup, loadMarkup } from './priceMarkup.js'
import { proformaNumber } from './proforma.js'

export const PROFORMA_ASSISTANT_KEY = 'metalino.proforma.assistant'
export const PROFORMA_DECISION_ROLES = Object.freeze(['office_agent', 'admin', 'super_admin'])
export const UNPRICED_LABEL = 'نیازمند استعلام قیمت'

export function canUseProformaAssistant(role) {
  return PROFORMA_DECISION_ROLES.includes(role)
}

function faNum(n) {
  return Math.round(Number(n) || 0).toLocaleString('fa-IR')
}

function unitPriceFor(item, fallbackPrice, storage) {
  if (item) {
    const base = resolveBasePrice(item, storage)
    if (base != null && Number.isFinite(Number(base)) && Number(base) > 0) {
      return applyMarkup(Number(base), loadMarkup(storage))
    }
  }
  const fb = Number(fallbackPrice)
  return Number.isFinite(fb) && fb > 0 ? Math.round(fb) : null
}

/**
 * پیش‌نویس پیش‌فاکتور از روی درخواست مشتری/سبد.
 * جمع فقط از اقلام قیمت‌دار؛ کالای بی‌قیمت جدا با برچسب «نیازمند استعلام قیمت»؛
 * مقدار بیشتر از موجودی هشدار می‌گیرد.
 */
export function buildProformaDraft(request, catalog = [], { storage = null, now = new Date() } = {}) {
  const items = Array.isArray(request?.items) ? request.items : []
  const pricedItems = []
  const unpricedItems = []
  const warnings = []
  for (const raw of items) {
    const qty = Math.max(0, Number(raw?.qty) || 0)
    const matched = matchCatalogItem({
      sku: raw?.sku || '', name: raw?.name || '', factory: raw?.factory || '', size: raw?.size || ''
    }, catalog)
    const item = matched.item
    const unitPrice = unitPriceFor(item, raw?.unitPrice, storage)
    const name = String(item?.fullName || item?.name || raw?.name || '')
    const unit = cleanUnit(raw?.unit || item?.unit || 'تن') || 'تن'
    const row = {
      sku: String(item?.sku || item?.id || raw?.sku || ''),
      name,
      factory: String(item?.factory || raw?.factory || ''),
      size: String(item?.size || raw?.size || ''),
      category: String(item?.category || raw?.category || ''),
      unit,
      qty,
      unitPrice,
      lineTotal: unitPrice != null ? Math.round(unitPrice * qty) : null,
      matchType: matched.matchType
    }
    if (unitPrice == null || qty <= 0) {
      row.needsInquiry = true
      row.label = UNPRICED_LABEL
      row.reason = qty <= 0 ? 'مقدار نامعتبر' : UNPRICED_LABEL
      unpricedItems.push(row)
      continue
    }
    const stock = Number(item?.stock)
    if (item && Number.isFinite(stock) && qty > stock) {
      row.stockWarning = `مقدار درخواستی (${faNum(qty)}) بیشتر از موجودی ثبت‌شده (${faNum(stock)}) است`
      warnings.push({ sku: row.sku, name: row.name, message: row.stockWarning })
    }
    pricedItems.push(row)
  }
  const total = pricedItems.reduce((s, r) => s + (r.lineTotal || 0), 0)
  const seq = (Number(request?.seq) || 0) + 1
  const suggestedNumber = request?.number || proformaNumber(now, seq)
  const draft = {
    id: 'pfa-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    requestId: request?.id || '',
    customerName: String(request?.name || request?.customer || ''),
    customerPhone: String(request?.phone || ''),
    note: String(request?.note || ''),
    createdAt: now.toISOString(),
    status: 'draft',
    suggestedNumber,
    number: '',
    pricedItems,
    unpricedItems,
    warnings,
    pricedTotal: total,
    total,
    customerMessage: ''
  }
  draft.customerMessage = buildCustomerMessage(draft)
  return draft
}

export function buildCustomerMessage(draft, { issuedNumber = '' } = {}) {
  const d = draft || {}
  const number = issuedNumber || d.number || d.suggestedNumber || ''
  const name = d.customerName || 'مشتری گرامی'
  const lines = []
  lines.push(`${name} عزیز، پیش‌فاکتور شما در متالینو آماده شد.`)
  if (number) lines.push(`شمارهٔ پیش‌فاکتور: ${number}`)
  if (d.pricedItems?.length) {
    lines.push('اقلام قیمت‌دار:')
    d.pricedItems.forEach((it, i) => {
      lines.push(`${i + 1}) ${it.name}${it.size ? ' — سایز ' + it.size : ''} | مقدار ${faNum(it.qty)} ${it.unit} | فی ${faNum(it.unitPrice)} تومان | جمع ${faNum(it.lineTotal)} تومان`)
    })
    lines.push(`جمع کل اقلام قیمت‌دار: ${faNum(d.pricedTotal)} تومان`)
  } else {
    lines.push('در این درخواست کالای قیمت‌دار ثبت نشده است.')
  }
  if (d.unpricedItems?.length) {
    lines.push('اقلام نیازمند استعلام قیمت (در جمع کل نیامده‌اند):')
    d.unpricedItems.forEach((it, i) => {
      lines.push(`${i + 1}) ${it.name}${it.size ? ' — سایز ' + it.size : ''} | مقدار ${faNum(it.qty)} ${it.unit} | ${UNPRICED_LABEL}`)
    })
  }
  if (d.warnings?.length) {
    lines.push('هشدارها:')
    d.warnings.forEach(w => lines.push('- ' + w.message))
  }
  lines.push('این پیش‌فاکتور تا ۲۴ ساعت اعتبار دارد و پس از آن باید بازبینی شود.')
  return lines.join('\n')
}

export function loadProformaDrafts(storage) {
  if (!storage) return []
  try { const raw = storage.getItem(PROFORMA_ASSISTANT_KEY); const list = raw ? JSON.parse(raw) : []; return Array.isArray(list) ? list : [] } catch { return [] }
}

function saveDrafts(storage, list) {
  if (!storage) return
  try { storage.setItem(PROFORMA_ASSISTANT_KEY, JSON.stringify(list.slice(0, 100))) } catch { /* ignore */ }
}

export function submitProformaDecision(storage, draft, decision, { role, actor = '', note = '', now = new Date() } = {}) {
  if (!canUseProformaAssistant(role)) {
    const error = new Error('تأیید یا رد پیش‌نویس پیش‌فاکتور فقط برای کارمند اداری یا نقش‌های مدیریتی مجاز است.')
    error.code = 'forbidden'
    throw error
  }
  const current = draft || {}
  const entries = loadProformaDrafts(storage)
  const existingIdx = entries.findIndex(d => d.id === current.id)
  const base = existingIdx >= 0 ? entries[existingIdx] : current
  if (decision !== 'approve' && decision !== 'reject') {
    throw new Error('تصمیم نامعتبر است.')
  }
  const at = now.toISOString()
  const updated = {
    ...base,
    decidedAt: at,
    decidedBy: actor || role,
    decisionNote: String(note || '')
  }
  if (decision === 'approve') {
    updated.status = 'issued'
    updated.number = base.number || base.suggestedNumber || proformaNumber(now, entries.length + 1)
    updated.customerMessage = buildCustomerMessage(updated, { issuedNumber: updated.number })
    updated.issuedAt = at
    updated.issuedBy = actor || role
  } else {
    updated.status = 'rejected'
    updated.rejectedAt = at
    updated.rejectedBy = actor || role
  }
  if (existingIdx >= 0) entries.splice(existingIdx, 1, updated)
  else entries.unshift(updated)
  saveDrafts(storage, entries)
  logEvent(storage, decision === 'approve' ? 'proforma.assistant_approved' : 'proforma.assistant_rejected', {
    draftId: updated.id, requestId: updated.requestId, number: updated.number || '', total: updated.total, unpriced: updated.unpricedItems?.length || 0
  }, actor || role)
  return updated
}

export function buildInquiryRows(draft) {
  return (draft?.unpricedItems || []).map(it => ({
    sku: it.sku, name: it.name, factory: it.factory, size: it.size, qty: it.qty, unit: it.unit, reason: UNPRICED_LABEL
  }))
}
