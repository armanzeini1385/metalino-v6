import {changeValue} from './productCommerce.js';
import {unitLabel} from './uiKit.js';
// Scope private rows to the currently mounted queue; never put them in the catalog cache.
export async function openReview({db,admin,ids,esc,toast,refresh},page=0){
 const box=document.querySelector('#productReview');if(!box||!db)return;
 const root=document.createElement('div');box.replaceChildren(root);root.textContent='در حال دریافت…';
 let query=db.from('ls_products').select('id,vendor_id,name,specification,unit,sku,rejection_reason,review_revision,ls_vendors(name,city),ls_inventory(available_qty,reserved_qty),ls_product_prices(price,valid_from,valid_to)').eq('status','draft');
 if(!admin)query=query.in('vendor_id',ids);
 const {data,error}=await query.order('created_at').order('id').range(page*20,page*20+20);
 if(!root.isConnected)return;if(error){root.textContent='دریافت صف ناموفق بود';return}
 root.replaceChildren();if(!data.length)root.textContent='پیش‌نویسی برای بررسی نیست.';
 for(const p of data.slice(0,20)){
 const card=document.createElement('details');root.append(card);
 const inv=[p.ls_inventory].flat()[0];const prices=(p.ls_product_prices||[]).filter(r=>Date.parse(r.valid_from)<=Date.now()&&(!r.valid_to||Date.parse(r.valid_to)>Date.now()));
 card.innerHTML=`<summary>${esc(p.name)} — ${esc(p.ls_vendors?.name)} — ${p.rejection_reason?'ردشده':'در انتظار بررسی'}</summary><p>فروشگاه: ${esc(p.ls_vendors?.name)}، ${esc(p.ls_vendors?.city)} | کد کالا: ${esc(p.sku)} | واحد: ${esc(unitLabel(p.unit))}</p><p>قیمت جاری (ریال): ${esc(prices.map(x=>x.price).join('، ')||'ثبت نشده')} | موجودی: ${esc(inv?.available_qty??'ثبت نشده')} | رزرو: ${esc(inv?.reserved_qty??'—')}</p><label>نام<input name="title" value="${esc(p.name)}"></label><label>مشخصات<textarea name="spec">${esc(p.specification)}</textarea></label><p>دلیل رد: ${esc(p.rejection_reason||'—')}</p>${admin?'<label>دلیل رد جدید<textarea name="reason" maxlength="2000"></textarea></label>':''}`;
 for(const [action,label] of [['price','قیمت جدید'],['stock','اصلاح موجودی آزاد'],['history','گردش موجودی']]){const btn=document.createElement('button');btn.textContent=label;card.append(btn);btn.onclick=async()=>{if(await changeValue(db,p.id,action,btn,toast))await openReview({db,admin,ids,esc,toast,refresh},page)}}
 for(const [action,label] of (admin?[['save','ذخیره اصلاحات'],['publish','تأیید و انتشار'],['reject','رد با دلیل']]:[['submit','اصلاح و ارسال برای بررسی']])){
 const btn=document.createElement('button');btn.textContent=label;card.append(btn);btn.onclick=async()=>{
 const val=n=>card.querySelector(`[name=${n}]`).value.trim();const name=val('title'),specification=val('spec');if(!name||!specification)return toast('نام و مشخصات الزامی است');
 if(action==='publish'&&(!inv||!prices.some(x=>Number(x.price)>0)))return toast('ابتدا قیمت معتبر و اطلاعات موجودی را بررسی کنید');
 const rejection_reason=action==='reject'?val('reason'):action==='save'?p.rejection_reason:null;if(action==='reject'&&!rejection_reason)return toast('دلیل رد را بنویسید');
 btn.disabled=true;let result;try{result=await db.from('ls_products').update({name,specification,rejection_reason,status:action==='publish'?'active':'draft'}).eq('id',p.id).eq('status','draft').eq('review_revision',p.review_revision).select('id').maybeSingle()}catch{return toast('پاسخی دریافت نشد؛ پیش از تلاش دوباره وضعیت کالا را بررسی کنید.')}finally{btn.disabled=false}const {error,data}=result;
 if(error||!data)return toast('ذخیره نشد؛ مجوز یا نسخهٔ کالا تغییر کرده است. صف را تازه کنید.');toast('تغییر ثبت شد');if(action==='publish')await refresh();await openReview({db,admin,ids,esc,toast,refresh},page);
 };}}
 for(const [show,n,label] of [[page>0,page-1,'قبلی'],[data.length>20,page+1,'بعدی']])if(show){const b=document.createElement('button');b.textContent=label;b.onclick=()=>openReview({db,admin,ids,esc,toast,refresh},n);root.append(b)}
}
