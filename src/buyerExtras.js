// مرحله ۱ خریدار: علاقه‌مندی‌ها و خرید مجدد (فقط افزودنی؛ منطق قبلی تغییر نمی‌کند)
import { errorText, unitLabel } from './uiKit.js'

export const fav = { ids: new Set(), loaded: false }
const jsValue = value => String(value ?? '')
  .replace(/\\/g, '\\\\')
  .replace(/'/g, '\\u0027')
  .replace(/[\r\n]/g, ' ')
  .replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])

export async function loadFavorites(db, userId) {
  if (!db || !userId) { fav.ids = new Set(); fav.loaded = false; return }
  const { data, error } = await db.from('ls_favorites').select('product_id').eq('user_id', userId)
  if (error) { console.warn('Favorites load:', error.message); return }
  fav.ids = new Set((data || []).map(r => r.product_id)); fav.loaded = true
}

export function clearFavorites() { fav.ids = new Set(); fav.loaded = false }

export function heart(id, filled) {
  return `<button class="fav-heart ${filled ? 'on' : ''}" title="${filled ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}" aria-label="علاقه‌مندی" onclick="event.stopPropagation();app.toggleFav('${jsValue(id)}')" style="position:absolute;top:6px;left:6px;z-index:3;width:44px;height:44px;border-radius:50%;border:0;cursor:pointer;background:var(--t-surface);color:${filled ? '#e11d48' : '#64748b'};font-size:19px;line-height:44px;padding:0;box-shadow:0 1px 4px rgba(0,0,0,.2)">${filled ? '♥' : '♡'}</button>`
}

export async function toggleFav(db, user, id) {
  if (!db || !user) return { ok: false, msg: 'برای علاقه‌مندی ابتدا وارد حساب شوید' }
  const has = fav.ids.has(id)
  const q = has
    ? db.from('ls_favorites').delete().eq('user_id', user.id).eq('product_id', id)
    : db.from('ls_favorites').insert({ user_id: user.id, product_id: id })
  const { error } = await q
  if (error) return { ok: false, msg: 'ثبت انجام نشد: ' + errorText(error) }
  has ? fav.ids.delete(id) : fav.ids.add(id)
  return { ok: true, msg: has ? 'از علاقه‌مندی‌ها حذف شد' : 'به علاقه‌مندی‌ها اضافه شد' }
}

export function reorderDraft(order, products) {
  const active = new Map(products.map(product => [product.id, product]))
  const lines = (order?.ls_order_items || []).map(item => {
    const product = Array.isArray(item.ls_products) ? item.ls_products[0] : item.ls_products
    const current = active.get(item.product_id)
    const name = current?.name || product?.name || 'کالای ثبت‌شده'
    const specification = current?.spec || product?.specification || ''
    const unit = current?.unitCode || item.unit || ''
    const quantity = `${item.quantity ?? '—'}${unit ? ` ${unitLabel(unit)}` : ''}`.trim()
    return { name, specification, quantity, unit, productId:item.product_id, amount:String(item.quantity??''), active: Boolean(current), unitMatches:Boolean(current?.unitCode&&current.unitCode===item.unit) }
  })
  const structured=lines.length>0 && lines.every(line=>line.active&&line.unitMatches&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(line.productId||'') && /^\d{1,11}(\.\d{1,3})?$/.test(line.amount) && /[1-9]/.test(line.amount) && line.unit)
  return {
    structured,
    lines:structured?lines.map(({productId,amount,unit})=>({product_id:productId,quantity:amount,notes:'',unit})):[],
    draft: {
      product: lines.map(line => `${line.name}${line.specification ? ` — ${line.specification}` : ''}`).join('\n'),
      qty: lines.map(line => `${line.name}: ${line.quantity}`).join('\n'),
      city: order?.delivery_city || '',
      time: 'فوری',
      note: `خرید مجدد ${order?.order_number ? `سفارش ${order.order_number}` : 'سفارش قبلی'}؛ قیمت، موجودی و شرایط ارسال باید پیش از ثبت دوباره تأیید شود.`,
      vendorIds: order?.vendor_id ? [order.vendor_id] : []
    },
    missing: lines.filter(line => !line.active).length,
    total: lines.length
  }
}

export function favoritesPageHtml(products, helpers) {
  const { productCard } = helpers
  const list = products.filter(p => fav.ids.has(p.id))
  const body = list.length
    ? `<section>
        <div class="ml-section-head"><div><h2>محصولات نشان‌شده</h2><p>این فهرست از کاتالوگ فعلی خوانده می‌شود؛ قیمت و موجودی هر کارت تازه است.</p></div><button class="secondary-button" onclick="app.go('products')">بازار محصولات</button></div>
        <div class="product-grid product-grid--combo">${list.map(productCard).join('')}</div>
      </section>`
    : `<div class="ml-empty"><h3>هنوز محصولی در علاقه‌مندی‌ها ندارید</h3><p>در بازار محصولات روی قلب کنار هر کالا بزنید تا اینجا بماند؛ این فهرست به حساب شما گره خورده و در هر دستگاه دیگری هم دیده می‌شود.</p><button class="primary-button" onclick="app.go('products')">دیدن محصولات</button></div>`
  return `<div class="ml-page ml-page-in">
    <section class="ml-head">
      <div class="ml-head-copy"><span class="ml-eyebrow">علاقه‌مندی‌ها</span><h1>علاقه‌مندی‌های من</h1><p>محصولاتی که نشان کرده‌اید برای دسترسی سریع.</p></div>
      <div class="ml-head-actions"><button class="secondary-button" onclick="app.go('customer')">بازگشت به پنل خریدار</button></div>
    </section>
    ${body}
  </div>`
}
