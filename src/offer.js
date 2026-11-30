// A direct vendor_id is the original single-store assignment.
export function eligibleStores(q, members, assignments) {
 if(q.status!=='submitted') return [];
 const assigned=new Set(assignments.filter(a=>a.quote_id===q.id).map(a=>a.vendor_id));
 return [...new Set(members)].filter(v=>v && (v===q.vendor_id || assigned.has(v)));
}
export function offerLines(rows) {
 const lines=rows.filter(r=>r.quantity!=='' || r.unit_price!=='');
 if(!lines.length || lines.length>100) throw Error('بین یک تا صد قلم انتخاب کنید');
 const seen=new Set();
 for(const r of lines){
  if(!r.product_id || seen.has(r.product_id) || !/^\d{1,11}(\.\d{1,3})?$/.test(r.quantity) || !/[1-9]/.test(r.quantity) || !/^\d{1,16}(\.\d{1,2})?$/.test(r.unit_price) || !/[1-9]/.test(r.unit_price)) throw Error('کالا، مقدار و قیمت واحد هر ردیف را بررسی کنید');
  seen.add(r.product_id);
 }
 return lines;
}

const UUID_PATTERN=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function decimalText(value){
 return String(value??'').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g,'.').trim()
}

export function structuredRfqLines(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>100)throw Error('بین یک تا صد قلم درخواست انتخاب کنید')
 const seen=new Set()
 return rows.map(row=>{
  const product_id=String(row.product_id||'').trim(),quantity=decimalText(row.quantity)
  if(!UUID_PATTERN.test(product_id)||seen.has(product_id)||!/^\d{1,11}(\.\d{1,3})?$/.test(quantity)||!/[1-9]/.test(quantity))throw Error('کالا و مقدار مثبت هر قلم درخواست را بررسی کنید')
  seen.add(product_id)
  return {product_id,quantity,notes:String(row.notes||'').trim().slice(0,2000)}
 })
}

export function structuredOfferLines(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>100)throw Error('بین یک تا صد قلم پیشنهاد انتخاب کنید')
 const items=new Set(),products=new Set()
 return rows.map(row=>{
  const quote_item_id=String(row.quote_item_id||'').trim(),product_id=String(row.product_id||'').trim(),quantity=decimalText(row.quantity)
  if(!UUID_PATTERN.test(quote_item_id)||items.has(quote_item_id)||!UUID_PATTERN.test(product_id)||products.has(product_id)||!/^\d{1,11}(\.\d{1,3})?$/.test(quantity)||!/[1-9]/.test(quantity)||!/^\d{1,16}(\.\d{1,2})?$/.test(String(row.unit_price||''))||!/[1-9]/.test(String(row.unit_price||'')))throw Error('شناسه، مقدار و قیمت واحد اقلام درخواست را بررسی کنید')
  items.add(quote_item_id);products.add(product_id)
  return {quote_item_id,product_id,quantity,unit_price:String(row.unit_price)}
 })
}
