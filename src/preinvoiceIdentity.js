export const PREINVOICE_VALIDITY_MS = 2 * 60 * 60 * 1000

const PERSIAN = '۰۱۲۳۴۵۶۷۸۹'
const ARABIC = '٠١٢٣٤٥٦٧٨٩'

export const normalizeDigits = value => String(value ?? '')
  .replace(/[۰-۹]/g, d => String(PERSIAN.indexOf(d)))
  .replace(/[٠-٩]/g, d => String(ARABIC.indexOf(d)))

const digitsOnly = value => normalizeDigits(value).replace(/[^0-9]/g, '')

export const PARTY_ERRORS = {
  nationalId: 'کد ملی باید ۱۰ رقم و با رقم کنترلی درست باشد.',
  legalId: 'شناسهٔ ملی حقوقی باید ۱۱ رقم و با رقم کنترلی درست باشد.',
  economicCode: 'کد اقتصادی باید ۱۴ رقم باشد.'
}

export function validateNationalCode(value) {
  const code = digitsOnly(value)
  if (!/^[0-9]{10}$/.test(code)) return false
  if (new Set(code).size === 1) return false
  let sum = 0
  for (let i = 0; i < 9; i++) sum += Number(code[i]) * (10 - i)
  const remainder = sum % 11
  const expected = remainder < 2 ? remainder : 11 - remainder
  return Number(code[9]) === expected
}

const LEGAL_WEIGHTS = [29, 27, 23, 19, 17, 29, 27, 23, 19, 17]

export function validateLegalId(value) {
  const id = digitsOnly(value)
  if (!/^[0-9]{11}$/.test(id)) return false
  const tens = Number(id[9])
  let sum = 0
  for (let i = 0; i < 10; i++) sum += (Number(id[i]) + tens + 2) * LEGAL_WEIGHTS[i]
  const remainder = sum % 11
  const expected = remainder === 10 ? 0 : remainder
  return Number(id[10]) === expected
}

export function validateEconomicCode(value) {
  return /^[0-9]{14}$/.test(digitsOnly(value))
}

export function validatePartyIdentity(party = {}) {
  const kind = party.kind === 'company' ? 'company' : 'person'
  const nationalId = digitsOnly(party.nationalId)
  const legalId = digitsOnly(party.legalId)
  const economicCode = digitsOnly(party.economicCode)
  const errors = {}
  if (kind === 'person') {
    if (nationalId && !validateNationalCode(nationalId)) errors.nationalId = PARTY_ERRORS.nationalId
  } else {
    if (legalId && !validateLegalId(legalId)) errors.legalId = PARTY_ERRORS.legalId
    if (economicCode && !validateEconomicCode(economicCode)) errors.economicCode = PARTY_ERRORS.economicCode
  }
  return { ok: Object.keys(errors).length === 0, errors, kind, nationalId, legalId, economicCode }
}

export const IDENTITY_ACTIVE_STATUSES = ['issued', 'sent']

export function preinvoiceDeadline(issuedAt) {
  const time = Date.parse(issuedAt)
  return Number.isFinite(time) ? time + PREINVOICE_VALIDITY_MS : null
}

export function preinvoiceExpired(invoice, now = Date.now()) {
  if (!invoice || !IDENTITY_ACTIVE_STATUSES.includes(invoice.status)) return false
  const deadline = preinvoiceDeadline(invoice.issued_at)
  return deadline !== null && now >= deadline
}

export function preinvoiceRemaining(invoice, now = Date.now()) {
  if (!invoice || !IDENTITY_ACTIVE_STATUSES.includes(invoice.status)) return null
  const deadline = preinvoiceDeadline(invoice.issued_at)
  return deadline === null ? null : Math.max(0, deadline - now)
}

export function formatRemaining(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return [hours, minutes, seconds].map(part => String(part).padStart(2, '0')).join(':')
}
