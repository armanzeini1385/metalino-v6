// صفحهٔ امتیاز اعتباری. مستقل از main.js؛ mountCredit(db, user, el, isAdmin)
import { esc, faNumber, faDate, errorText, setMessage, toast, loading, emptyState, confirmDialog } from './uiKit.js'

const PARTS = [
  { key: 'payments', label: 'سابقهٔ پرداخت', weight: 30 },
  { key: 'completed', label: 'سفارش‌های تکمیل‌شده', weight: 30 },
  { key: 'cancel_refund', label: 'کمبود لغو و مرجوعی', weight: 20 },
  { key: 'documents', label: 'مدارک تأییدشده', weight: 10 },
  { key: 'tenure', label: 'مدت عضویت', weight: 10 }
]
const LEVELS = {
  excellent: 'عالی', very_good: 'بسیار خوب', good: 'خوب', moderate: 'متوسط',
  fair: 'متوسط', weak: 'ضعیف', poor: 'نیازمند بهبود', gold: 'طلایی',
  silver: 'نقره‌ای', bronze: 'برنزی'
}
const ADVISORY = 'این امتیاز صرفاً یک شاخص راهنماست. خرید اعتباری آینده و سقف اعتبار عمومی فعال نیست. روش «اعتبار تأییدشده برای این خرید» فقط تأیید مدیر برای همان خرید است و به این امتیاز یا تعهد مالی مشتری وابسته نیست.'

function numeric(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  if (typeof value === 'string' && !value.trim()) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function validScore(value) {
  const score = numeric(value)
  return score !== null && score >= 0 && score <= 100 ? score : null
}

function componentValue(row, key, weight) {
  const value = numeric(row?.details?.parts?.[key])
  return value !== null && value >= 0 && value <= weight ? value : null
}

function levelText(value) {
  if (typeof value !== 'string' || !value.trim()) return 'سطح ثبت نشده'
  const level = value.trim()
  if (/[\u0600-\u06FF]/.test(level)) return level
  return LEVELS[level.toLowerCase().replace(/[\s-]+/g, '_')] || 'سطح ثبت‌شده در سامانه'
}

function safeDate(value) {
  if (!value) return 'ثبت نشده'
  try { return faDate(value) } catch { return 'ثبت نشده' }
}

function errorKind(error) {
  const message = String(error?.message || error || '')
  const code = String(error?.code || '')
  if (code === 'PGRST205' || code === '42P01' || (/ls_credit_scores/i.test(message) && /does not exist|schema cache|could not find|not find|PGRST205|404/i.test(message))) return 'table'
  if (code === 'PGRST202' || code === '42883' || (/ls_credit_compute/i.test(message) && (/does not exist|schema cache|could not find|not find|PGRST202|404/i.test(message)))) return 'rpc'
  return ''
}

function persianError(error, fallback = 'عملیات انجام نشد. لطفاً دوباره تلاش کنید؛ اگر مشکل ادامه داشت، با پشتیبانی تماس بگیرید.') {
  const kind = errorKind(error)
  if (kind === 'table') return 'بخش امتیاز اعتباری موقتاً در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.'
  if (kind === 'rpc') return 'محاسبهٔ امتیاز موقتاً در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.'
  const raw = String(error?.message || error || '')
  const localized = errorText(error)
  // خطای ناشناختهٔ انگلیسی یا متن SQL خام هرگز به کاربر نشان داده نمی‌شود.
  return localized !== raw && /[\u0600-\u06FF]/.test(localized) ? localized : fallback
}

function page(content) {
  return `<section class="content-section" dir="rtl" aria-labelledby="creditTitle">
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><span class="eyebrow">متالینو · اعتبار راهنما</span><h2 id="creditTitle" class="mt-2 text-2xl font-black text-forest-950">امتیاز اعتباری</h2></div>
    </div>
    <div id="creditMsg" aria-live="polite"></div>
    ${content}
  </section>`
}

function gauge(score) {
  const offset = Number((100 - score).toFixed(2))
  return `<div class="relative mx-auto h-44 w-44" role="img" aria-label="امتیاز ${esc(faNumber(score))} از ${esc(faNumber(100))}">
    <svg viewBox="0 0 160 160" class="h-full w-full -rotate-90" aria-hidden="true">
      <circle cx="80" cy="80" r="64" fill="none" stroke="var(--color-paper-2)" stroke-width="10" />
      <circle cx="80" cy="80" r="64" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${offset}" class="text-forest-700" />
    </svg>
    <div class="absolute inset-0 grid place-content-center text-center">
      <strong class="num text-5xl font-black leading-none text-forest-950">${esc(faNumber(score))}</strong>
      <span class="mt-2 text-xs text-mute">از ${esc(faNumber(100))}</span>
    </div>
  </div>`
}

function componentsCard(row) {
  return `<section class="panel" aria-labelledby="creditPartsTitle">
    <div class="panel-head"><div><span class="eyebrow">ترکیب امتیاز</span><h3 id="creditPartsTitle" class="mt-1">پنج جزء وزنی</h3></div><span class="text-xs text-mute">مجموع وزن‌ها: ${esc(faNumber(100))}</span></div>
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      ${PARTS.map(part => {
        const value = componentValue(row, part.key, part.weight)
        return `<article class="rounded-xl border border-line bg-paper/50 p-4">
          <div class="flex items-start justify-between gap-3"><h4 class="text-sm font-extrabold leading-7">${esc(part.label)}</h4><span class="status-pill">وزن ${esc(faNumber(part.weight))}</span></div>
          ${value === null
            ? '<p class="mt-3 text-xs leading-6 text-mute">امتیاز این جزء ثبت نشده است.</p>'
            : `<p class="num mt-3 text-sm font-extrabold text-forest-800">${esc(faNumber(value))} از ${esc(faNumber(part.weight))}</p>
               <progress class="mt-3 h-2 w-full accent-forest-700" max="${part.weight}" value="${value}" aria-label="${esc(part.label)}: ${esc(faNumber(value))} از ${esc(faNumber(part.weight))}">${esc(faNumber(value))}</progress>`}
        </article>`
      }).join('')}
    </div>
    <p class="text-xs leading-6 text-mute">مقادیر اجزا فقط وقتی نمایش داده می‌شوند که سامانه آن‌ها را ثبت کرده باشد؛ امتیاز کلی بدون دادهٔ ثبت‌شده ساخته نمی‌شود.</p>
  </section>`
}

function customerCard(row) {
  const score = validScore(row?.score)
  const scoreCard = score === null
    ? `<article class="panel justify-items-center text-center">${emptyState('امتیازی برای شما ثبت نشده', 'برای محاسبه بر اساس اطلاعات ثبت‌شدهٔ حساب، از دکمهٔ «محاسبه مجدد امتیاز من» استفاده کنید.')}</article>`
    : `<article class="panel justify-items-center text-center">
        <div><span class="eyebrow">امتیاز من</span><h3 class="mt-1 text-lg font-black">نمای کلی اعتبار راهنما</h3></div>
        ${gauge(score)}
        <span class="status-pill">${esc(levelText(row.level))}</span>
        <p class="max-w-sm text-sm leading-7 text-mute">این مقدار از آخرین محاسبهٔ ثبت‌شدهٔ سامانه خوانده شده است.</p>
      </article>`
  const calculatedAt = row?.computed_at
    ? `<time datetime="${esc(row.computed_at)}">${esc(safeDate(row.computed_at))}</time>`
    : esc(safeDate(row?.computed_at))
  return `<div class="estimate-layout">
    ${scoreCard}
    <article class="panel">
      <span class="eyebrow">وضعیت و محاسبه</span>
      <h3 class="text-xl font-black">تصمیم آگاهانه‌تر، بدون تعهد مالی</h3>
      <div class="detail-grid">
        <span>سطح ثبت‌شده<strong>${esc(levelText(row?.level))}</strong></span>
        <span>آخرین محاسبه<strong>${calculatedAt}</strong></span>
      </div>
      <div class="rounded-xl border border-rust/40 bg-paper p-4 text-sm leading-7 text-ink-2"><strong class="block text-ink">صرفاً راهنمایی، نه اعتبار خرید</strong>${esc(ADVISORY)}</div>
      <div class="flex flex-wrap gap-3">
        <button type="button" class="primary-button" data-credit-action="recalculate" data-credit-label="محاسبه مجدد امتیاز من">محاسبه مجدد امتیاز من</button>
        <button type="button" class="secondary-button" data-credit-action="refresh">تازه‌سازی اطلاعات</button>
      </div>
      <p class="text-xs leading-6 text-mute">محاسبه بر اساس آخرین داده‌های ثبت‌شده انجام می‌شود و ممکن است چند لحظه طول بکشد.</p>
    </article>
  </div>
  ${componentsCard(row)}`
}

function buyerName(row, currentUser) {
  const ownName = String(row?.user_id) === String(currentUser?.id)
    ? currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name
    : ''
  return String(row?.profile?.full_name || row?.full_name || ownName || '').trim()
}

function buyerCell(row, currentUser) {
  const name = buyerName(row, currentUser)
  return name
    ? `<div><strong class="block">${esc(name)}</strong></div>`
    : '<div><strong class="block">خریدار</strong><small class="block text-mute">نام ثبت نشده</small></div>'
}

function adminContent(rows, currentUser) {
  const scores = rows.map(row => validScore(row.score)).filter(score => score !== null)
  const total = rows.length
  const unscored = total - scores.length
  const average = scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null
  const highest = scores.length ? Math.max(...scores) : null
  const kpis = [
    ['خریداران نمایش‌داده‌شده', faNumber(total), `${faNumber(scores.length)} امتیاز معتبر`],
    ['میانگین امتیازهای ثبت‌شده', average === null ? '—' : faNumber(Number(average.toFixed(1))), 'فقط از امتیازهای معتبر'],
    ['بالاترین امتیاز ثبت‌شده', highest === null ? '—' : faNumber(highest), `از ${faNumber(100)}`],
    ['بدون امتیاز معتبر', faNumber(unscored), 'نیازمند محاسبهٔ مجدد']
  ]
  return `<div class="kpi-grid">${kpis.map(([label, value, note]) => `<article class="kpi-card"><span>${esc(label)}</span><b class="num">${esc(value)}</b><em>${esc(note)}</em></article>`).join('')}</div>
    <div class="mb-5 flex flex-wrap items-center justify-between gap-4">
      <div><h3 class="text-lg font-black">امتیاز خریداران</h3><p class="mt-1 text-sm leading-7 text-mute">${esc(ADVISORY)}</p></div>
      <button type="button" class="secondary-button" data-credit-action="refresh">تازه‌سازی اطلاعات</button>
    </div>
    ${total ? `<div class="table-card">
      <table class="w-full min-w-[46rem] border-collapse text-right text-sm">
        <caption class="sr-only">فهرست خریداران، امتیاز راهنمای ثبت‌شده و عملیات محاسبهٔ مجدد</caption>
        <thead><tr class="bg-paper-2 text-xs text-ink-2">
          <th scope="col" class="px-5 py-3">خریدار</th><th scope="col" class="px-5 py-3">امتیاز از ${esc(faNumber(100))}</th><th scope="col" class="px-5 py-3">سطح</th><th scope="col" class="px-5 py-3">آخرین محاسبه</th><th scope="col" class="px-5 py-3">عملیات</th>
        </tr></thead>
        <tbody>${rows.map(row => {
          const score = validScore(row.score)
          const calculatedAt = row.computed_at ? `<time datetime="${esc(row.computed_at)}">${esc(safeDate(row.computed_at))}</time>` : esc(safeDate(row.computed_at))
          return `<tr class="border-t border-line align-middle hover:bg-forest-50">
            <td class="px-5 py-4">${buyerCell(row, currentUser)}</td>
            <td class="num px-5 py-4 font-black text-forest-900">${score === null ? 'ثبت نشده' : `${esc(faNumber(score))} / ${esc(faNumber(100))}`}</td>
            <td class="px-5 py-4"><span class="status-pill">${esc(levelText(row.level))}</span></td>
            <td class="px-5 py-4 text-mute">${calculatedAt}</td>
            <td class="px-5 py-4"><button type="button" class="secondary-button" data-credit-action="recalculate" data-credit-user="${esc(row.user_id)}" data-credit-label="محاسبهٔ مجدد">محاسبهٔ مجدد</button></td>
          </tr>`
        }).join('')}</tbody>
      </table>
    </div>` : `<div class="panel">${emptyState('خریداری برای نمایش نیست', 'هنوز اطلاعات خریدار یا امتیازی ثبت نشده است.')}</div>`}`
}

export async function mountCredit(db, user, el, isAdmin) {
  if (!el) return
  el.setAttribute('dir', 'rtl')
  let rows = []
  let loadBusy = false
  let requestBusy = false
  let activeRequestId = null
  let profileWarning = false

  function syncControls() {
    const disabled = loadBusy || requestBusy
    el.setAttribute('aria-busy', String(disabled))
    el.querySelectorAll('[data-credit-action]').forEach(button => {
      button.disabled = disabled
      if (button.dataset.creditAction === 'recalculate') {
        const id = String(button.dataset.creditUser || user?.id || '')
        const active = requestBusy && id === activeRequestId
        button.textContent = active ? 'در حال محاسبه…' : (button.dataset.creditLabel || 'محاسبهٔ مجدد')
        button.setAttribute('aria-busy', String(active))
      }
    })
  }

  function renderSetup(title, description) {
    el.innerHTML = page(`<div class="panel">${emptyState(title, description, '<button type="button" class="secondary-button" data-credit-action="refresh">تلاش دوباره</button>')}</div>`)
    const retry = el.querySelector('[data-credit-action="refresh"]')
    if (retry) retry.onclick = () => load()
    syncControls()
  }

  function renderError(error) {
    const kind = errorKind(error)
    const title = kind === 'table' ? 'بخش امتیاز اعتباری موقتاً در دسترس نیست' : 'اطلاعات امتیاز دریافت نشد'
    const description = kind === 'table' ? persianError(error) : persianError(error, 'دریافت اطلاعات امتیاز ممکن نشد. لطفاً دوباره تلاش کنید.')
    renderSetup(title, description)
  }

  async function fetchProfiles() {
    if (!isAdmin) return { data: [], error: null }
    try {
      return await db.from('ls_profiles').select('id,full_name,phone,role') || { data: [], error: null }
    } catch (error) { return { data: [], error } }
  }

  function mergeRows(scoreData, profileData) {
    const profiles = Array.isArray(profileData) ? profileData : []
    const profileMap = new Map(profiles.map(profile => [String(profile.id), profile]))
    const scores = Array.isArray(scoreData) ? scoreData.filter(row => row?.user_id) : []
    const seen = new Set(scores.map(row => String(row.user_id)))
    const merged = scores.map(row => ({ ...row, profile: profileMap.get(String(row.user_id)) || null }))
    if (isAdmin) {
      profiles.filter(profile => profile.role === 'customer' && !seen.has(String(profile.id))).forEach(profile => {
        merged.push({ user_id: profile.id, score: null, level: null, details: null, computed_at: null, profile })
      })
    }
    return merged.sort((a, b) => {
      const aScore = validScore(a.score), bScore = validScore(b.score)
      if (aScore !== null && bScore !== null && aScore !== bScore) return bScore - aScore
      if (aScore !== null && bScore === null) return -1
      if (aScore === null && bScore !== null) return 1
      return buyerName(a, user).localeCompare(buyerName(b, user), 'fa')
    })
  }

  function bindControls() {
    el.querySelectorAll('[data-credit-action="refresh"]').forEach(button => { button.onclick = () => load() })
    el.querySelectorAll('[data-credit-action="recalculate"]').forEach(button => {
      button.onclick = () => recalculate(button)
    })
  }

  async function load(successMessage = '') {
    if (loadBusy || requestBusy) return false
    if (!db || typeof db.from !== 'function') {
      renderSetup('بخش امتیاز اعتباری موقتاً در دسترس نیست', 'لطفاً بعداً دوباره تلاش کنید؛ اگر مشکل ادامه داشت، با پشتیبانی تماس بگیرید.')
      return false
    }
    if (!user?.id) {
      renderSetup('حساب کاربری شناسایی نشد', 'برای مشاهده و محاسبهٔ امتیاز، دوباره وارد حساب کاربری شوید.')
      return false
    }
    loadBusy = true
    el.innerHTML = page(`<div class="panel">${loading(isAdmin ? 'در حال دریافت امتیاز خریداران…' : 'در حال دریافت امتیاز شما…')}</div>`)
    syncControls()
    try {
      const scoreQuery = isAdmin
        ? db.from('ls_credit_scores').select('user_id,score,level,details,computed_at').order('score', { ascending: false })
        : db.from('ls_credit_scores').select('user_id,score,level,details,computed_at').eq('user_id', user.id).maybeSingle()
      const [scoreResult, profileResult] = await Promise.all([scoreQuery, fetchProfiles()])
      if (scoreResult?.error) { renderError(scoreResult.error); return false }
      const scoreData = isAdmin ? scoreResult?.data : scoreResult?.data ? [scoreResult.data] : []
      profileWarning = isAdmin && Boolean(profileResult?.error)
      rows = mergeRows(scoreData, profileResult?.data)
      el.innerHTML = page(isAdmin ? adminContent(rows, user) : customerCard(rows[0] || null))
      bindControls()
      if (profileWarning) setMessage(el, '#creditMsg', 'نام برخی خریدان در دسترس نبود؛ برچسب «نام ثبت نشده» نمایش داده می‌شود.', 'warning')
      if (successMessage) {
        setMessage(el, '#creditMsg', successMessage, 'success')
        toast(successMessage, 'success')
      }
      syncControls()
      return true
    } catch (error) {
      renderError(error)
      return false
    } finally {
      loadBusy = false
      syncControls()
    }
  }

  async function recalculate(button) {
    if (!db || loadBusy || requestBusy || typeof db.rpc !== 'function') {
      if (db && typeof db.rpc !== 'function') setMessage(el, '#creditMsg', 'محاسبهٔ امتیاز موقتاً در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.', 'error')
      return
    }
    const targetId = isAdmin ? String(button?.dataset.creditUser || '') : user.id
    if (!targetId) return
    requestBusy = true
    activeRequestId = String(targetId)
    syncControls()
    if (isAdmin) {
      const row = rows.find(item => String(item.user_id) === String(targetId))
      const name = buyerName(row, user) || 'خریدار (نام ثبت نشده)'
      const confirmed = await confirmDialog('محاسبهٔ مجدد امتیاز خریدار', `امتیاز «${name}» بر اساس آخرین داده‌های ثبت‌شده دوباره محاسبه شود؟ این عملیات خرید اعتباری ایجاد نمی‌کند.`, { confirmText: 'محاسبهٔ مجدد', cancelText: 'انصراف', danger: false })
      if (!confirmed) {
        requestBusy = false
        activeRequestId = null
        syncControls()
        return
      }
    }
    setMessage(el, '#creditMsg', isAdmin ? 'در حال محاسبهٔ مجدد امتیاز خریدار…' : 'در حال محاسبهٔ مجدد امتیاز شما…', 'info')
    let successMessage = ''
    try {
      const { error } = await db.rpc('ls_credit_compute', { p_user: isAdmin ? targetId : user.id }) || {}
      if (error) {
        const message = persianError(error, 'محاسبهٔ امتیاز انجام نشد. لطفاً دوباره تلاش کنید؛ اگر مشکل ادامه داشت، با پشتیبانی تماس بگیرید.')
        setMessage(el, '#creditMsg', message, 'error')
        toast(message, 'error')
        return
      }
      successMessage = isAdmin ? 'امتیاز خریدار دوباره محاسبه و ذخیره شد.' : 'امتیاز شما دوباره محاسبه و ذخیره شد.'
      requestBusy = false
      activeRequestId = null
      await load(successMessage)
    } catch (error) {
      const message = persianError(error, 'محاسبهٔ امتیاز انجام نشد. لطفاً دوباره تلاش کنید؛ اگر مشکل ادامه داشت، با پشتیبانی تماس بگیرید.')
      setMessage(el, '#creditMsg', message, 'error')
      toast(message, 'error')
    } finally {
      requestBusy = false
      activeRequestId = null
      syncControls()
    }
  }

  await load()
}
