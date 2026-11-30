// پرسش کوتاه خوش‌آمد: نقش موردنظر، هدف و نیاز اصلی را می‌پرسد و فقط در همین مرورگر ذخیره می‌کند.
export const QUIZ_KEY = 'metalino.welcomeQuiz.v1'

export const QUIZ_GROUPS = {
  persona: [
    { value: 'buyer_personal', label: 'خریدار شخصی' },
    { value: 'buyer_project', label: 'خریدار پروژه یا شرکت' },
    { value: 'seller', label: 'فروشنده یا تأمین‌کننده' },
    { value: 'ops', label: 'همکار عملیات و پشتیبانی' }
  ],
  goal: [
    { value: 'quick_buy', label: 'خرید سریع یک کالا' },
    { value: 'quote', label: 'استعلام قیمت برای پروژه' },
    { value: 'sell', label: 'فروش محصولات خودم' },
    { value: 'track', label: 'پیگیری سفارش‌ها' }
  ],
  category: [
    { value: 'میلگرد و آرماتور', label: 'میلگرد و آرماتور' },
    { value: 'تیرآهن و مقاطع', label: 'تیرآهن و مقاطع' },
    { value: 'ورق', label: 'ورق' },
    { value: 'لوله و پروفیل', label: 'لوله و پروفیل' },
    { value: 'سقف و تیرچه', label: 'سقف و تیرچه' },
    { value: 'سایر', label: 'سایر' }
  ],
  price: [
    { value: 'show', label: 'قیمت‌های ثبت‌شده را ببینم' },
    { value: 'quote', label: 'برایم استعلام بگیرید' },
    { value: 'unsure', label: 'فعلاً نمی‌دانم' }
  ],
  time: [
    { value: 'فوری', label: 'فوری' },
    { value: '۱ تا ۳ روز', label: '۱ تا ۳ روز' },
    { value: 'این هفته', label: 'این هفته' }
  ]
}

export function loadQuiz(storage = localStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem(QUIZ_KEY) || 'null')
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function saveQuiz(data, storage = localStorage) {
  try {
    storage?.setItem(QUIZ_KEY, JSON.stringify({ ...data, savedAt: new Date().toISOString() }))
    return true
  } catch {
    return false
  }
}

export function shouldAutoShowQuiz(storage = localStorage) {
  return !loadQuiz(storage)?.done
}

export function quizPrefill(answers = {}) {
  const category = answers.category || ''
  const label = value => QUIZ_GROUPS.persona.find(item => item.value === value)?.label || ''
  const goal = value => QUIZ_GROUPS.goal.find(item => item.value === value)?.label || ''
  return {
    product: category ? `نیاز به ${category}` : '',
    qty: answers.qty || '',
    city: answers.city || '',
    time: answers.time || 'فوری',
    note: ['از پرسش‌های خوش‌آمد', label(answers.persona) && `نقش موردنظر: ${label(answers.persona)}`, goal(answers.goal) && `هدف: ${goal(answers.goal)}`, category && `دسته: ${category}`].filter(Boolean).join(' · ')
  }
}

const STEPS = [
  { id: 'persona', key: 'persona', title: 'شما بیشتر با چه نقشی از متالینو استفاده می‌کنید؟', hint: 'این پاسخ فقط مسیر پیشنهادی را انتخاب می‌کند؛ سطح دسترسی از نقش تأییدشدهٔ حساب شما می‌آید.' },
  { id: 'goal', key: 'goal', title: 'مهم‌ترین کاری که امروز می‌خواهید انجام دهید چیست؟', hint: 'با همین پاسخ، اولین قدم شما مشخص می‌شود.' },
  { id: 'category', key: 'category', title: 'دستهٔ اصلی نیاز یا فعالیت شما کدام است؟', hint: 'اگر خریدار هستید، دسته‌ای را انتخاب کنید که بیشتر خرید می‌کنید.' },
  { id: 'need', key: null, title: 'مقدار تقریبی و شهر تحویل', hint: 'این دو مورد اختیاری است و برای پیش‌پر کردن استعلام به کار می‌رود.' },
  { id: 'price', key: 'price', title: 'قیمت را چطور می‌خواهید ببینید؟', hint: 'قیمت‌های ثبت‌شده در بازار نمایش داده می‌شوند؛ استعلام برای شرایط پروژه است.' },
  { id: 'time', key: 'time', title: 'چه زمانی به کالا نیاز دارید؟', hint: 'این زمان در استعلام شما ثبت می‌شود تا فروشنده دقیق‌تر پاسخ دهد.' }
]

export function mountWelcomeQuiz({ root = document.querySelector('#app'), onOpen, onClose, onChoose } = {}) {
  const previous = loadQuiz() || {}
  const answers = {
    persona: previous.persona || '', goal: previous.goal || '', category: previous.category || '',
    qty: previous.qty || '', city: previous.city || '', price: previous.price || '', time: previous.time || ''
  }
  let step = 0
  let finished = false

  const overlay = document.createElement('div')
  overlay.className = 'welcome-quiz'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-labelledby', 'wqTitle')
  overlay.innerHTML = '<div class="wq-card" role="document"></div>'
  const card = overlay.querySelector('.wq-card')

  const labelOf = (group, value) => QUIZ_GROUPS[group]?.find(item => item.value === value)?.label || ''

  function close({ skipped = false } = {}) {
    if (skipped) saveQuiz({ ...answers, done: true, skipped: true })
    overlay.removeEventListener('keydown', onKey)
    overlay.remove()
    document.body.classList.remove('wq-open')
    document.documentElement.classList.remove('wq-open')
    onClose?.()
  }

  function choose(view) {
    const prefs = quizPrefill(answers)
    const detail = { ...answers, prefs }
    overlay.removeEventListener('keydown', onKey)
    overlay.remove()
    document.body.classList.remove('wq-open')
    document.documentElement.classList.remove('wq-open')
    onClose?.()
    onChoose?.({ view, answers: detail, prefs })
  }

  function finish() {
    finished = true
    saveQuiz({ ...answers, done: true })
    render()
    card.querySelector('[data-act="primary"]')?.focus({ preventScroll: true })
  }

  function render() {
    const current = STEPS[step]
    const position = step + 1
    const width = Math.round((position / STEPS.length) * 100)
    const head = `<div class="wq-top"><span class="wq-kicker">${finished ? 'آمادهٔ شروع' : 'خوش آمدید به متالینو'}</span>${finished ? '' : `<span class="wq-step">پرسش ${position} از ${STEPS.length}</span>`}</div>${finished ? '' : `<div class="wq-progress" role="progressbar" aria-valuemin="1" aria-valuemax="${STEPS.length}" aria-valuenow="${position}"><i style="width:${width}%"></i></div>`}`

    if (finished) {
      const personas = { buyer_personal: 'buyer', buyer_project: 'buyer', seller: 'seller', ops: 'ops' }
      const kind = personas[answers.persona] || 'buyer'
      const primary = kind === 'seller'
        ? { label: 'ورود به پنل فروشنده', view: 'vendor' }
        : kind === 'ops'
          ? { label: 'رفتن به مرکز عملیات', view: 'operations' }
          : { label: answers.category ? `دیدن محصولات ${answers.category}` : 'دیدن بازار محصولات', view: 'products' }
      const secondary = kind === 'seller'
        ? { label: 'دیدن بازار محصولات', view: 'products' }
        : kind === 'ops'
          ? { label: 'دیدن بازار محصولات', view: 'products' }
          : { label: 'ثبت استعلام با همین اطلاعات', view: 'rfq' }
      const summary = [
        ['نقش موردنظر', labelOf('persona', answers.persona)],
        ['هدف', labelOf('goal', answers.goal)],
        ['دسته', answers.category],
        ['مقدار', answers.qty],
        ['شهر تحویل', answers.city],
        ['زمان نیاز', answers.time]
      ].filter(([, value]) => value)
      card.innerHTML = `<header class="wq-head">${head}<h2 class="wq-title" id="wqTitle">از کجا شروع کنیم؟</h2><p class="wq-hint">پاسخ‌های شما آماده است. یکی از مسیرهای زیر را انتخاب کنید.</p></header><div class="wq-body"><dl class="wq-summary">${summary.map(([term, value]) => `<div><dt>${term}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl><p class="wq-note">پاسخ‌ها فقط در همین مرورگر ذخیره می‌شود؛ نقش حساب شما تغییر نمی‌کند و دسترسی جدیدی ایجاد نمی‌شود.</p></div><footer class="wq-actions"><button type="button" class="wq-btn wq-btn--primary" data-act="primary">${escapeHtml(primary.label)}</button><button type="button" class="wq-btn" data-act="secondary">${escapeHtml(secondary.label)}</button>${kind === 'buyer' ? '<button type="button" class="wq-btn wq-btn--ghost" data-act="assistant">گفت‌وگو با دستیار</button>' : ''}<button type="button" class="wq-btn wq-btn--ghost" data-act="close">بستن</button></footer>`
      card.querySelector('[data-act="primary"]').addEventListener('click', () => choose(primary.view))
      card.querySelector('[data-act="secondary"]').addEventListener('click', () => choose(secondary.view))
      card.querySelector('[data-act="close"]').addEventListener('click', () => close())
      card.querySelector('[data-act="assistant"]')?.addEventListener('click', () => choose('ai'))
      bindKeys()
      return
    }

    let body = ''
    if (current.id === 'need') {
      body = `<div class="wq-fields"><label>مقدار تقریبی<input id="wqQty" inputmode="decimal" maxlength="40" placeholder="مثلاً ۲۰ تن" value="${escapeHtml(answers.qty)}"></label><label>شهر تحویل<input id="wqCity" maxlength="60" placeholder="مثلاً تهران" value="${escapeHtml(answers.city)}"></label></div>`
    } else {
      const options = QUIZ_GROUPS[current.key] || []
      body = `<div class="wq-options" role="group" aria-labelledby="wqTitle">${options.map(option => `<button type="button" class="wq-option${answers[current.key] === option.value ? ' is-picked' : ''}" data-choice="${option.value}">${escapeHtml(option.label)}</button>`).join('')}</div>`
    }

    card.innerHTML = `<header class="wq-head">${head}<h2 class="wq-title" id="wqTitle">${escapeHtml(current.title)}</h2><p class="wq-hint">${escapeHtml(current.hint)}</p></header><div class="wq-body">${body}</div><footer class="wq-actions">${step > 0 ? '<button type="button" class="wq-btn wq-btn--ghost" data-act="back">قبلی</button>' : ''}${current.id === 'need' ? '<button type="button" class="wq-btn wq-btn--primary" data-act="next">ادامه</button>' : ''}<span class="wq-gap"></span><button type="button" class="wq-btn wq-btn--ghost" data-act="skip">بعداً</button></footer>`

    card.querySelectorAll('[data-choice]').forEach(button => button.addEventListener('click', () => {
      answers[current.key] = button.dataset.choice
      if (step === STEPS.length - 1) finish()
      else { step += 1; render() }
    }))
    card.querySelector('[data-act="next"]')?.addEventListener('click', readNeed)
    card.querySelector('[data-act="back"]')?.addEventListener('click', () => { step = Math.max(0, step - 1); render() })
    card.querySelector('[data-act="skip"]').addEventListener('click', () => close({ skipped: true }))
    if (current.id === 'need') {
      for (const input of card.querySelectorAll('#wqQty, #wqCity')) input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); readNeed() } })
    }
    bindKeys()
    const first = card.querySelector('.wq-option, #wqQty, [data-act="primary"]')
    if (first) requestAnimationFrame(() => first.focus({ preventScroll: true }))
  }

  function readNeed() {
    answers.qty = (card.querySelector('#wqQty')?.value || '').trim().slice(0, 40)
    answers.city = (card.querySelector('#wqCity')?.value || '').trim().slice(0, 60)
    step += 1
    render()
  }

  function onKey(event) {
    if (event.key === 'Escape') { event.preventDefault(); close({ skipped: !finished }) }
    if (event.key !== 'Tab') return
    const focusables = [...card.querySelectorAll('button, input')].filter(element => !element.disabled && element.offsetParent !== null)
    if (!focusables.length) return
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  function bindKeys() { overlay.removeEventListener('keydown', onKey); overlay.addEventListener('keydown', onKey) }

  render()
  ;(root || document.body).appendChild(overlay)
  document.body.classList.add('wq-open')
  document.documentElement.classList.add('wq-open')
  onOpen?.()
  requestAnimationFrame(() => card.querySelector('.wq-option, #wqQty, [data-act="primary"]')?.focus({ preventScroll: true }))
  return { close, get answers() { return { ...answers } } }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]))
}
