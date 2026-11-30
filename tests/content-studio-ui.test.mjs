import test from 'node:test'
import assert from 'node:assert/strict'
import { mountContentStudio } from '../src/contentStudio.js'

function stubEl() {
  const listeners = new Set()
  return {
    innerHTML: '',
    addEventListener(type) { listeners.add(type) },
    removeEventListener(type) { listeners.delete(type) },
    querySelector() { return null },
    querySelectorAll() { return [] },
    listeners,
  }
}

const channels = [
  { channel: 'blog', label: 'وبلاگ سایت', enabled: true, credential_ref: null, setup_note: null },
  { channel: 'linkedin', label: 'لینکدین', enabled: false, credential_ref: 'LINKEDIN_ACCESS_TOKEN', setup_note: 'توکن رسمی لازم است.' },
  { channel: 'youtube', label: 'یوتیوب', enabled: false, credential_ref: 'YOUTUBE_OAUTH_REFRESH_TOKEN', setup_note: 'اتصال رسمی لازم است.' },
  { channel: 'aparat', label: 'آپارات', enabled: false, credential_ref: 'APARAT_TOKEN', setup_note: 'مجوز شریک لازم است.' },
]

const jobs = [
  { id: 'j1', channel: 'blog', topic: 'راهنمای میلگرد', status: 'published', content_id: 'c1', updated_at: '2026-11-30T10:00:00Z' },
  { id: 'j2', channel: 'linkedin', topic: 'معرفی محصول', status: 'queued', updated_at: '2026-11-30T11:00:00Z' },
  { id: 'j3', channel: 'youtube', topic: 'ویدیو کارخانه', status: 'failed', error: 'فایل ویدیو نامعتبر است', updated_at: '2026-11-30T12:00:00Z' },
]

test('studio renders channels, setup notes and job statuses', async () => {
  const el = stubEl()
  const db = { rpc: async name => { assert.equal(name, 'ls_content_studio_071'); return { data: { channels, jobs }, error: null } } }
  mountContentStudio(el, { db })
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.match(el.innerHTML, /موضوع محتوا/)
  assert.match(el.innerHTML, /وبلاگ سایت/)
  assert.match(el.innerHTML, /کانال متصل/)
  assert.match(el.innerHTML, /تنظیم نشده/)
  assert.match(el.innerHTML, /توکن رسمی لازم است/)
  assert.match(el.innerHTML, /پیش‌نویس/)
  assert.match(el.innerHTML, /در صف/)
  assert.match(el.innerHTML, /منتشرشده/)
  assert.match(el.innerHTML, /ناموفق/)
  assert.match(el.innerHTML, /فایل ویدیو نامعتبر است/)
  assert.match(el.innerHTML, /تلاش دوباره/)
  assert.doesNotMatch(el.innerHTML, /LINKEDIN_ACCESS_TOKEN/)
})

test('studio explains a missing migration instead of failing silently', async () => {
  const el = stubEl()
  const db = { rpc: async () => ({ data: null, error: { message: 'function public.ls_content_studio_071() does not exist' } }) }
  mountContentStudio(el, { db })
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.match(el.innerHTML, /مهاجرت ۰۷۱/)
  assert.match(el.innerHTML, /در دسترس نیست/)
})

test('studio shows a clear notice without a database connection and cleans up listeners', async () => {
  const el = stubEl()
  const mount = mountContentStudio(el, {})
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.match(el.innerHTML, /اتصال دیتابیس/)
  assert.equal(el.listeners.size, 3)
  mount.destroy()
  assert.equal(el.listeners.size, 0)
})
