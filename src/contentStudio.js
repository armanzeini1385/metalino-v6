import { errorText, confirmDialog } from './uiKit.js'
import { sectionLoaderHtml } from './loaders.js'

const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]))
const STATUS = {
  draft: { label: 'پیش‌نویس', hint: 'ذخیره شده و منتشر نشده است.' },
  queued: { label: 'در صف', hint: 'در انتظار تأیید رسمی کانال یا اجرای تابع انتشار سمت سرور.' },
  published: { label: 'منتشرشده', hint: 'انتشار با تأیید سمت سرور ثبت شده است.' },
  failed: { label: 'ناموفق', hint: 'تلاش انتشار نتیجه نداشت؛ علت در همان ردیف ثبت شده است.' },
}
const CHANNELS = [
  { key: 'blog', label: 'وبلاگ سایت' },
  { key: 'linkedin', label: 'لینکدین' },
  { key: 'youtube', label: 'یوتیوب' },
  { key: 'aparat', label: 'آپارات' },
]
const dateFmt = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })
const functionMissing = error => {
  const text = errorText(error)
  return /404|not found|failed to send|FunctionsHttpError|Failed to fetch/i.test(text)
}

export function mountContentStudio(el, { db, toast, role } = {}) {
  if (!el) return { destroy() {} }
  el.innerHTML = `<div class="cs-loading">${sectionLoaderHtml('در حال دریافت وضعیت استودیوی محتوا…')}</div>`
  const state = { channels: [], jobs: [], loading: true, error: '', busy: '', forms: {} }
  const canManageChannels = ['admin', 'super_admin'].includes(role)

  const notify = (message, tone = 'success') => {
    if (toast) toast(message, tone)
    else console[tone === 'error' ? 'error' : 'log'](message)
  }

  function paint() {
    if (state.loading) { el.innerHTML = `<div class="cs-loading">${sectionLoaderHtml('در حال دریافت وضعیت استودیوی محتوا…')}</div>`; return }
    if (state.error) {
      el.innerHTML = `<div class="cs-notice cs-notice--error" role="alert"><b>استودیوی محتوا در دسترس نیست</b><p>${esc(state.error)}</p><p class="cs-muted">اگر مهاجرت ۰۷۱ هنوز اعمال نشده است، ابتدا گزارش اثر و روش بازگشت را تأیید کنید.</p></div>`
      return
    }
    const channelByKey = Object.fromEntries(state.channels.map(channel => [channel.channel, channel]))
    el.innerHTML = `
<div class="cs-wrap">
  <div class="cs-intro">
    <div>
      <span class="cs-eyebrow">تولید و انتشار محتوا</span>
      <h2>یک موضوع، چهار کانال</h2>
      <p>موضوع را وارد کنید و خروجی هر کانال را بررسی کنید؛ هر کانال وضعیت پیش‌نویس، صف، انتشار یا خطای مستقل دارد. انتشار فقط از سمت سرور و با تأیید رسمی کانال انجام می‌شود.</p>
    </div>
    <div class="cs-topic">
      <label>موضوع محتوا
        <input id="csTopic" type="text" maxlength="300" placeholder="مثلاً: راهنمای انتخاب میلگرد برای پروژهٔ مسکونی" value="${esc(state.forms.topic || '')}">
      </label>
    </div>
  </div>
  <div class="cs-note" role="note"><b>دربارهٔ تولید خودکار متن</b><span>تولید هوشمند متن نیازمند Worker رسمی گیت‌وی هوش مصنوعی (مهاجرت ۰۴۷) است و در این نسخه متصل نیست؛ متن هر کانال را دستی می‌نویسید. برای هر کانال ویدیویی، فایل ویدیو باید بارگذاری شود؛ سناریو و توضیحات جای فایل ویدیو را نمی‌گیرد.</span></div>
  <div class="cs-grid">
    ${CHANNELS.map(channel => channelCard(channel, channelByKey[channel.key])).join('')}
  </div>
  <section class="cs-jobs">
    <div class="cs-jobs-head"><h3>آخرین کارها</h3><button type="button" class="secondary-button" data-cs="refresh">به‌روزرسانی</button></div>
    ${state.jobs.length ? `<div class="cs-table">${state.jobs.map(jobRow).join('')}</div>` : '<p class="cs-muted">هنوز کاری ثبت نشده است. با ذخیرهٔ پیش‌نویس یا انتشار، ردیف‌ها اینجا نمایش داده می‌شوند.</p>'}
  </section>
</div>`
  }

  function channelCard({ key, label }, channel) {
    const enabled = Boolean(channel?.enabled)
    const form = state.forms[key] || {}
    const fields = key === 'blog'
      ? `<label>عنوان مقاله<input data-cs-field="title" maxlength="200" value="${esc(form.title || '')}" placeholder="عنوان روشن و دقیق"></label>
         <label>متن مقاله<textarea data-cs-field="body" rows="6" maxlength="20000" placeholder="متن کامل مقاله…">${esc(form.body || '')}</textarea></label>
         <label>خلاصه<input data-cs-field="summary" maxlength="320" value="${esc(form.summary || '')}" placeholder="خلاصهٔ کوتاه برای فهرست و سئو (حداکثر ۳۲۰ نویسه)"></label>`
      : key === 'linkedin'
        ? `<label>متن پست لینکدین<textarea data-cs-field="body" rows="6" maxlength="3000" placeholder="حداکثر ۳۰۰۰ نویسه">${esc(form.body || '')}</textarea></label>`
        : `<label>عنوان ویدیو<input data-cs-field="title" maxlength="100" value="${esc(form.title || '')}" placeholder="عنوان ویدیو"></label>
           <label>توضیحات انتشار<textarea data-cs-field="description" rows="4" maxlength="5000" placeholder="توضیح ویدیو برای انتشار">${esc(form.description || '')}</textarea></label>
           <label class="cs-file">فایل ویدیو<input type="file" data-cs-file accept="video/mp4,video/webm,video/quicktime">${form.media_path ? `<small>بارگذاری شد: ${esc(form.media_path.split('/').pop())}</small>` : '<small>بارگذاری نشده — نشر این کانال بدون فایل ممکن نیست.</small>'}</label>`
    return `<article class="cs-card${enabled ? '' : ' is-off'}" data-channel="${key}">
      <header class="cs-card-head">
        <b>${label}</b>
        <span class="cs-chip ${enabled ? 'is-on' : 'is-off'}">${enabled ? 'کانال متصل' : 'تنظیم نشده'}</span>
      </header>
      ${enabled ? '' : `<p class="cs-setup">${esc(channel?.setup_note || 'اتصال رسمی این کانال هنوز تنظیم نشده است.')}</p>`}
      ${fields}
      <div class="cs-actions">
        ${canManageChannels && key !== 'blog' ? `<button type="button" class="secondary-button" data-cs="${enabled ? 'disable' : 'enable'}" data-channel="${key}" ${state.busy ? 'disabled' : ''}>${enabled ? 'غیرفعال‌سازی کانال' : 'فعال‌سازی کانال'}</button>` : ''}
        <button type="button" class="secondary-button" data-cs="save" data-channel="${key}" ${state.busy ? 'disabled' : ''}>ذخیرهٔ پیش‌نویس</button>
        <button type="button" class="primary-button" data-cs="publish" data-channel="${key}" ${state.busy ? 'disabled' : ''}>انتشار</button>
      </div>
    </article>`
  }

  function jobRow(job) {
    const channel = CHANNELS.find(item => item.key === job.channel)
    const status = STATUS[job.status] || STATUS.draft
    const when = job.updated_at ? dateFmt.format(new Date(job.updated_at)) : ''
    return `<div class="cs-row">
      <div class="cs-row-main">
        <b>${esc(channel?.label || job.channel)} · ${esc(job.title || job.topic)}</b>
        <small>${esc(job.topic)} · ${esc(when)}</small>
        ${job.error ? `<small class="cs-error">${esc(job.error)}</small>` : ''}
        ${job.external_url ? `<a href="${esc(job.external_url)}" target="_blank" rel="noopener">مشاهدهٔ خروجی منتشرشده</a>` : ''}
        ${job.status === 'published' && !job.external_url && job.content_id ? '<small>در مخزن محتوای سایت ثبت شد.</small>' : ''}
      </div>
      <div class="cs-row-side">
        <span class="cs-status cs-status--${job.status}" title="${esc(status.hint)}">${status.label}</span>
        ${job.status === 'failed' ? `<button type="button" class="secondary-button" data-cs="retry" data-id="${esc(job.id)}" ${state.busy ? 'disabled' : ''}>تلاش دوباره</button>` : ''}
      </div>
    </div>`
  }

  async function load() {
    if (!db?.rpc) { state.loading = false; state.error = 'اتصال دیتابیس برای استودیوی محتوا در دسترس نیست.'; paint(); return }
    try {
      const { data, error } = await db.rpc('ls_content_studio_071')
      if (error) throw error
      state.channels = data?.channels || []
      state.jobs = data?.jobs || []
      state.error = ''
    } catch (error) {
      const text = errorText(error)
      state.error = /could not find|does not exist|schema cache/i.test(text)
        ? 'مهاجرت ۰۷۱ (استودیوی محتوا) هنوز روی دیتابیس اعمال نشده است.'
        : text
    } finally {
      state.loading = false
      paint()
    }
  }

  function collect(channel) {
    const card = el.querySelector(`.cs-card[data-channel="${channel}"]`)
    const value = name => card?.querySelector(`[data-cs-field="${name}"]`)?.value.trim() || ''
    const topic = el.querySelector('#csTopic')?.value.trim() || ''
    state.forms.topic = topic
    state.forms[channel] = { ...(state.forms[channel] || {}), title: value('title'), body: value('body'), summary: value('summary'), description: value('description') }
    return {
      id: state.forms[channel]?.id || null,
      channel,
      topic,
      mode: 'draft',
      title: value('title'),
      body: value('body'),
      summary: value('summary'),
      description: value('description'),
      media_path: state.forms[channel]?.media_path || '',
      idempotency_key: state.forms[channel]?.key || null,
    }
  }

  async function save(channel) {
    if (!db?.rpc) return null
    const payload = collect(channel)
    if (payload.topic.length < 3) { notify('موضوع محتوا باید حداقل ۳ نویسه باشد.', 'error'); return null }
    if (!payload.id && !payload.idempotency_key) payload.idempotency_key = `cs-${channel}-${crypto.randomUUID()}`
    const { data, error } = await db.rpc('ls_content_job_save_071', { p_payload: payload })
    if (error) { notify(`ذخیره انجام نشد: ${errorText(error)}`, 'error'); return null }
    state.forms[channel] = { ...state.forms[channel], id: data?.id, key: payload.idempotency_key }
    notify('پیش‌نویس ذخیره شد.')
    await load()
    return data
  }

  function invokePublish(jobId) {
    if (!db?.functions?.invoke) return Promise.resolve({ missing: true })
    return db.functions.invoke('content-publish', { body: { job_id: jobId } })
      .then(({ data, error }) => {
        if (error) return { missing: functionMissing(error), message: errorText(error) }
        return data || {}
      })
      .catch(error => ({ missing: functionMissing(error), message: errorText(error) }))
  }

  async function publish(channel) {
    if (state.busy) return
    state.busy = channel
    try {
      const saved = await save(channel)
      if (!saved?.id) return
      const { data, error } = await db.rpc('ls_content_job_queue_071', { p_id: saved.id })
      if (error) {
        const text = errorText(error)
        notify(text.includes('CHANNEL_SETUP_REQUIRED') ? text.replace('CHANNEL_SETUP_REQUIRED:', '').trim() : `انتشار انجام نشد: ${text}`, 'warning')
        await load()
        return
      }
      if (data?.status === 'published') {
        notify(channel === 'blog' ? 'مقاله در مخزن محتوای سایت منتشر شد.' : 'محتوا منتشر شد.')
        await load()
        return
      }
      const result = await invokePublish(saved.id)
      if (result.missing) {
        notify('کار در صف ثبت شد؛ اما تابع سروری content-publish منتشر نشده است. تا استقرار آن، «منتشرشده» ثبت نمی‌شود.', 'warning')
      } else if (result.ok) {
        notify('انتشار سمت سرور انجام شد.')
      } else {
        notify(result.message || 'انتشار سمت سرور ناموفق بود؛ علت در ردیف کارها ثبت شد.', 'error')
      }
      await load()
    } finally {
      state.busy = ''
      paint()
    }
  }

  async function retry(jobId) {
    if (state.busy) return
    state.busy = jobId
    try {
      const { data, error } = await db.rpc('ls_content_job_queue_071', { p_id: jobId })
      if (error) { notify(errorText(error), 'error'); await load(); return }
      if (data?.status === 'published') { notify('این کار پیش‌تر منتشر شده است.'); await load(); return }
      const result = await invokePublish(jobId)
      if (result.missing) notify('کار دوباره در صف ثبت شد؛ تابع سروری انتشار هنوز مستقر نشده است.', 'warning')
      else if (result.ok) notify('انتشار سمت سرور انجام شد.')
      else notify(result.message || 'تلاش دوباره ناموفق بود.', 'error')
      await load()
    } finally {
      state.busy = ''
      paint()
    }
  }

  async function toggleChannel(channel, enabled) {
    if (state.busy) return
    state.busy = channel
    try {
      const { error } = await db.rpc('ls_content_channel_set_071', { p_channel: channel, p_enabled: enabled })
      if (error) { notify(`تغییر وضعیت کانال انجام نشد: ${errorText(error)}`, 'error'); return }
      notify(enabled ? 'کانال فعال شد؛ انتشار این کانال از این پس از تابع سروری انجام می‌شود.' : 'کانال غیرفعال شد؛ انتشار این کانال متوقف می‌شود.', enabled ? 'success' : 'warning')
    } finally {
      state.busy = ''
      await load()
    }
  }

  async function upload(channel, file) {
    if (!file || !db?.storage) return
    if (file.size > 200 * 1024 * 1024) { notify('حجم فایل ویدیو بیش از ۲۰۰ مگابایت است.', 'error'); return }
    const clean = file.name.replace(/[^\w.-]+/g, '-').slice(-80)
    const path = `content/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${clean}`
    notify('در حال بارگذاری ویدیو در فضای خصوصی…')
    const { error } = await db.storage.from('content-media').upload(path, file, { contentType: file.type || 'video/mp4' })
    if (error) { notify(`بارگذاری ویدیو انجام نشد: ${errorText(error)}`, 'error'); return }
    state.forms[channel] = { ...state.forms[channel], media_path: path }
    notify('ویدیو بارگذاری شد؛ برای ثبت، پیش‌نویس را ذخیره کنید.')
    paint()
  }

  const onClick = async event => {
    const button = event.target.closest('[data-cs]')
    if (!button) return
    const action = button.dataset.cs
    if (action === 'refresh') { await load(); return }
    if (action === 'save') { await save(button.dataset.channel); return }
    if (action === 'publish') {
      const label = CHANNELS.find(item => item.key === button.dataset.channel)?.label || ''
      if (!(await confirmDialog('انتشار محتوا', `محتوای کانال «${label}» پس از ذخیره به صف انتشار سمت سرور می‌رود. تا تأیید رسمی کانال، وضعیت «منتشرشده» ثبت نمی‌شود.`, { confirmText: 'ادامه' }))) return
      await publish(button.dataset.channel)
      return
    }
    if (action === 'retry') { await retry(button.dataset.id); return }
    if (action === 'enable' || action === 'disable') {
      const key = button.dataset.channel
      const on = action === 'enable'
      const label = CHANNELS.find(item => item.key === key)?.label || ''
      const ok = await confirmDialog(
        on ? 'فعال‌سازی کانال' : 'غیرفعال‌سازی کانال',
        on
          ? `کانال «${label}» فعال شود؟ انتشار فقط با تابع سروری و رازهای ثبت‌شده انجام می‌شود؛ اگر رازهای کانال در متغیرهای محیطی تابع کامل نباشد، انتشار با پیام روشن متوقف و «ناموفق» ثبت می‌شود.`
          : `کانال «${label}» غیرفعال شود؟ تا فعال‌سازی دوباره، انتشار این کانال انجام نمی‌شود و پیش‌نویس‌ها فقط ذخیره می‌شوند.`,
        { confirmText: on ? 'فعال کن' : 'غیرفعال کن' }
      )
      if (!ok) return
      await toggleChannel(key, on)
    }
  }
  const onChange = event => {
    if (event.target.matches('input[type="file"][data-cs-file]')) {
      const card = event.target.closest('.cs-card')
      if (card) void upload(card.dataset.channel, event.target.files?.[0])
    }
  }
  const onInput = event => {
    if (event.target.id === 'csTopic') state.forms.topic = event.target.value
  }

  el.addEventListener('click', onClick)
  el.addEventListener('change', onChange)
  el.addEventListener('input', onInput)
  void load()
  return {
    destroy() {
      el.removeEventListener('click', onClick)
      el.removeEventListener('change', onChange)
      el.removeEventListener('input', onInput)
    },
  }
}
