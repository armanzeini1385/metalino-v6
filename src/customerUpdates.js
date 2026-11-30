const labels={pending:'در انتظار تأیید',confirmed:'تأیید شده',quality_control:'کنترل کیفیت',loading:'بارگیری',shipped:'ارسال شده',delivered:'تحویل شده',cancelled:'لغو شده'};
export function mountUpdates(root,db){
 const button=root.querySelector('button'),list=root.querySelector('ol'),msg=root.querySelector('[role=status]');let cursor=null;
 button.onclick=async()=>{if(button.disabled)return;button.disabled=true;msg.textContent='در حال دریافت…';try{
 const {data,error}=await db.rpc('ls_customer_updates_020',{before_time:cursor?.occurred_at??null,before_id:cursor?.id??null});if(error)throw error;if(!root.isConnected)return;
 const page=data.slice(0,20);for(const row of page){const li=document.createElement('li');li.textContent=`سفارش ${row.order_number} — ${labels[row.status]||'وضعیت ثبت‌شده'} — ${new Date(row.occurred_at).toLocaleString('fa-IR')}`;list.append(li)}
 cursor=page.at(-1)??cursor;msg.textContent=list.children.length?'':'هنوز تغییر وضعیتی ثبت نشده است.';button.hidden=data.length<=20;button.textContent='نمایش موارد قدیمی‌تر';
 }catch{msg.textContent='دریافت تاریخچه ممکن نشد. لطفاً دوباره تلاش کنید.';button.textContent='تلاش دوباره'}finally{button.disabled=false}};
}
