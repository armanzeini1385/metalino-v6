const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]))
const num = Intl.NumberFormat('fa-IR')
const when = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' })
const KIND_FA = { order: 'سفارش', payment: 'پرداخت', document: 'مدرک', rfq: 'استعلام', finance: 'مالی', account: 'حساب', system: 'سیستم' }
const BELL = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 13 6 9Z"/><path d="M10 18a2 2 0 0 0 4 0"/></svg>'

export function inboxBell(state) {
  const box = state.notifications
  const unread = Number(box.unread || 0)
  return `<button class="notif-toggle" type="button" onclick="app.toggleInbox()" aria-expanded="${box.open ? 'true' : 'false'}" aria-controls="notifPanel" aria-label="اعلان‌ها${unread ? `، ${num.format(unread)} خوانده‌نشده` : ''}" data-notif-toggle>${BELL}${unread > 0 ? `<span class="notif-badge" data-notif-badge>${num.format(Math.min(unread, 99))}${unread > 99 ? '+' : ''}</span>` : ''}</button>`
}

export function inboxPanel(state) {
  const box = state.notifications
  let body
  if (box.missing) {
    body = `<div class="notif-notice"><b>صندوق اعلان هنوز روی این دیتابیس فعال نشده است.</b><p>پس از تأیید شما، فایل <code>supabase/migrations/054_notification_center.sql</code> باید در SQL Editor اجرا شود.</p></div>`
  } else if (box.loading && !box.items.length) {
    body = '<div class="notif-notice">در حال خواندن اعلان‌ها…</div>'
  } else if (box.error && !box.missing) {
    body = `<div class="notif-notice"><b>خواندن اعلان‌ها انجام نشد.</b><p>لطفاً دوباره تلاش کنید.</p><button type="button" class="notif-retry" onclick="app.refreshNotifications()">تلاش دوباره</button></div>`
  } else if (!box.items.length) {
    body = '<div class="notif-notice">اعلان تازه‌ای ندارید. رویدادهای سفارش، پرداخت و مدارک در این صندوق نمایش داده می‌شوند.</div>'
  } else {
    body = `<ul class="notif-list">${box.items.map(item => {
      const date = item.created_at ? when.format(new Date(item.created_at)) : ''
      const unread = !item.read_at
      return `<li class="notif-item ${unread ? 'is-unread' : ''}" data-notif-item="${esc(item.id)}">
        <span class="notif-dot" aria-hidden="true"></span>
        <div class="notif-body">
          <b>${esc(item.title)}</b>
          ${item.body ? `<p>${esc(item.body)}</p>` : ''}
          <small>${esc(KIND_FA[item.kind] || item.kind)}${date ? ` · ${esc(date)}` : ''}</small>
          <div class="notif-actions">
            ${item.link ? `<a href="${esc(item.link)}" onclick="app.closeInbox()">مشاهده</a>` : ''}
            ${unread ? `<button type="button" onclick="app.markNotification('${esc(item.id)}')">خوانده شد</button>` : ''}
          </div>
        </div>
      </li>`
    }).join('')}</ul>`
  }
  return `<aside class="notif-panel" id="notifPanel" role="dialog" aria-label="صندوق اعلان‌ها" dir="rtl">
    <header class="notif-head"><h2>اعلان‌ها</h2><button type="button" class="notif-close" onclick="app.closeInbox()" aria-label="بستن اعلان‌ها">×</button></header>
    <div class="notif-scroll">${body}</div>
    <footer class="notif-foot"><button type="button" onclick="app.markAllNotifications()" ${Number(box.unread || 0) ? '' : 'disabled'}>علامت‌گذاری همه به‌عنوان خوانده‌شده</button></footer>
  </aside>`
}