import { unitLabel } from './uiKit.js'

export const CART_STORAGE_KEY = 'sazeyar.cart.v1'
export const CART_MAX_ITEMS = 100
const PRODUCT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/

export function normalizeCartQuantity(value) {
  const quantity = String(value ?? '')
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/٫/g, '.')
    .trim()
  return /^\d{1,11}(\.\d{1,3})?$/.test(quantity) && /[1-9]/.test(quantity) ? quantity : null
}

export function normalizeCart(value) {
  if (!Array.isArray(value)) return []
  const items = []
  const seen = new Set()
  for (const entry of value) {
    if (items.length >= CART_MAX_ITEMS) break
    const productId = String(typeof entry === 'string' ? entry : entry?.productId ?? '').trim()
    const quantity = normalizeCartQuantity(typeof entry === 'string' ? '1' : entry?.quantity)
    if (!PRODUCT_ID.test(productId) || !quantity || seen.has(productId)) continue
    seen.add(productId)
    items.push({ productId, quantity })
  }
  return items
}

export function loadCart(storage) {
  try {
    return normalizeCart(JSON.parse(storage?.getItem(CART_STORAGE_KEY) || '[]'))
  } catch {
    return []
  }
}

export function saveCart(cart, storage) {
  try {
    storage?.setItem(CART_STORAGE_KEY, JSON.stringify(normalizeCart(cart)))
    return Boolean(storage)
  } catch {
    return false
  }
}

export function addCartItem(cart, productId, quantity = '1') {
  const normalized = normalizeCart([{ productId, quantity }])
  if (!normalized.length || cart.some(item => item.productId === normalized[0].productId) || cart.length >= CART_MAX_ITEMS) return cart
  return [...cart, normalized[0]]
}

export function updateCartItem(cart, productId, quantity) {
  const normalized = normalizeCartQuantity(quantity)
  if (!normalized) return cart
  return cart.map(item => item.productId === productId ? { ...item, quantity: normalized } : item)
}

export function removeCartItem(cart, productId) {
  return cart.filter(item => item.productId !== productId)
}

export function cartQuoteDraft(cart, products) {
  const catalog = new Map(products.map(product => [product.id, product]))
  const lines = cart.map(item => ({ ...item, product: catalog.get(item.productId) || null }))
  const selected = lines.filter(line => line.product)
  return {
    selected,
    missing: lines.length - selected.length,
    product: selected.map(line => `${line.product.name} — ${line.product.spec}`).join('\n'),
    qty: selected.map(line => {
      const unit = line.product.unitCode || line.product.unit || ''
      return `${line.product.name}: ${line.quantity}${unit ? ` ${unitLabel(unit)}` : ''}`
    }).join('\n')
  }
}
