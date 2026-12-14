// src/productSearch.js
// جست‌وجوی ترکیبی محصول: نام، برند، سایز، شهر انبار.
// این فایل به main.js وصل نمی‌شود تا تأیید صریح داده شود.
// داده سایز و انبار از جدول ls_product_specs (migration 035) خوانده می‌شود.

export async function loadProductSpecs(db, productIds) {
  if (!db || !productIds?.length) return new Map();
  const out = new Map();
  // کاتالوگ واقعی چند هزار کالا دارد؛ شناسه‌ها در بسته‌های کوچک و چند بستهٔ هم‌زمان
  // خوانده می‌شوند تا طول آدرس از حد مجاز عبور نکند و انتظار پشت‌سرهم طولانی نشود.
  const chunks = [];
  for (let i = 0; i < productIds.length; i += 200) chunks.push(productIds.slice(i, i + 200));
  const WAVE = 6;
  for (let i = 0; i < chunks.length; i += WAVE) {
    const wave = chunks.slice(i, i + WAVE);
    const results = await Promise.all(wave.map(chunk => db
      .from('ls_product_specs')
      .select('product_id,size_value,size_unit,size_label,technical_number,warehouse_city')
      .in('product_id', chunk)));
    for (const { data, error } of results) {
      if (error) throw error;
      for (const r of data || []) out.set(r.product_id, r);
    }
  }
  return out;
}

// نرمال‌سازی فارسی/عربی و اعداد
export function normalizeFa(s) {
  return String(s || '')
    .replace(/[يى]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// فیلترها: { query, brand, city, sizeMin, sizeMax, unit }
export function filterProducts(products, specMap, f = {}) {
  const q = normalizeFa(f.query);
  const brand = normalizeFa(f.brand);
  const city = normalizeFa(f.city);
  const unit = normalizeFa(f.unit);
  const min = f.sizeMin === '' || f.sizeMin == null ? null : Number(f.sizeMin);
  const max = f.sizeMax === '' || f.sizeMax == null ? null : Number(f.sizeMax);

  return products.filter(p => {
    const spec = specMap.get(p.id) || {};
    const text = normalizeFa(`${p.name} ${p.spec} ${p.seller} ${p.brand || ''} ${spec.size_label || ''} ${spec.technical_number || ''}`);
    if (q && !text.includes(q)) return false;
    if (brand && !normalizeFa(p.brand).includes(brand)) return false;
    const pCity = normalizeFa(spec.warehouse_city || p.city || '');
    if (city && !pCity.includes(city)) return false;
    if (unit && normalizeFa(spec.size_unit) !== unit) return false;
    if (min != null || max != null) {
      const v = Number(spec.size_value);
      if (!Number.isFinite(v)) return false;
      if (min != null && v < min) return false;
      if (max != null && v > max) return false;
    }
    return true;
  });
}
