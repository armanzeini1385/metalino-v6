const FA_DIGITS = { '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9', '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' }

export const toLatinDigits = value => String(value ?? '').replace(/[۰-۹٠-٩]/g, ch => FA_DIGITS[ch] || ch)

export function normalizePrice(value) {
  const text = toLatinDigits(value).replace(/[,\s٬]/g, '').replace(/[^0-9.]/g, '')
  return text === '' ? '' : text
}

export function parsePriceRows(text) {
  const rows = []
  let firstSeen = false
  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/)
  lines.forEach((raw, index) => {
    const line = raw.trim()
    if (!line) return
    if (!firstSeen) {
      firstSeen = true
      if (/^(sku|کد\s*کالا)/i.test(line)) return
    }
    const tabbed = line.includes('\t')
    const parts = (tabbed ? line.split('\t') : line.split(/[,;،]/)).map(part => part.trim())
    const sku = (parts[0] || '').toUpperCase()
    let priceRaw = parts[1] || ''
    let currency
    if (!tabbed && parts.length > 2) {
      const rest = parts.slice(1)
      const currencyIndex = rest.findIndex(part => /^[A-Za-z]{3}$/.test(part))
      if (currencyIndex >= 0) {
        currency = rest[currencyIndex].toUpperCase()
        priceRaw = rest.slice(0, currencyIndex).join('')
      } else priceRaw = rest.join('')
    } else if (tabbed && /^[A-Za-z]{3}$/.test(parts[2] || '')) {
      currency = parts[2].toUpperCase()
    }
    rows.push({ line: index + 1, sku, price: normalizePrice(priceRaw), ...(currency ? { currency } : {}) })
  })
  return rows
}

export function parseCatalogCsv(text) {
  const clean = String(text ?? '').replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  const pushRow = () => {
    row.push(cell)
    cell = ''
    if (row.some(value => String(value).trim() !== '')) rows.push(row)
    row = []
  }
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { cell += '"'; i += 1 } else quoted = false
      } else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n') pushRow()
    else if (ch !== '\r') cell += ch
  }
  if (cell !== '' || row.length) pushRow()
  if (!rows.length) return []
  const header = rows[0].map(value => String(value).trim().toLowerCase())
  const hasHeader = header.includes('sku') || header[0] === 'sku'
  const data = hasHeader ? rows.slice(1) : rows
  return data.map((cells, index) => ({
    line: index + 1,
    sku: toLatinDigits(cells[0]).trim().toUpperCase(),
    main_cat: String(cells[1] ?? '').trim(),
    sub_cat: String(cells[2] ?? '').trim(),
    name: String(cells[3] ?? '').trim(),
    size: String(cells[4] ?? '').trim(),
    brand: String(cells[5] ?? '').trim(),
    specs: String(cells[6] ?? '').trim(),
    city: String(cells[7] ?? '').trim()
  })).filter(entry => entry.sku || entry.name)
}
