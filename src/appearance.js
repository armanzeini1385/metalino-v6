export const DEFAULT_APPEARANCE = Object.freeze({
  primary: '#0B6B4F',
  accent: '#F28C28',
  background: '#FFFFFF'
})

export const DEFAULT_TOKENS = Object.freeze({
  font: 'peyda',
  radius: 'soft',
  shadow: 'soft',
  density: 'comfortable',
  card_style: 'elevated'
})

export const TOKEN_OPTIONS = Object.freeze({
  font: Object.freeze([['peyda', 'پیدا (پیش‌فرض)'], ['system', 'سیستمی']]),
  radius: Object.freeze([['sharp', 'گوشه‌تیز'], ['soft', 'متعادل'], ['round', 'گرد']]),
  shadow: Object.freeze([['flat', 'بدون سایه'], ['soft', 'ملایم'], ['strong', 'عمیق']]),
  density: Object.freeze([['compact', 'جمع‌وجور'], ['comfortable', 'استاندارد'], ['spacious', 'راحت']]),
  card_style: Object.freeze([['elevated', 'برجسته'], ['outline', 'قاب‌دار'], ['flat', 'تخت']])
})

const TOKEN_KEYS = Object.keys(DEFAULT_TOKENS)

export const APPEARANCE_PRESETS = Object.freeze([
  { name: 'متالینو', ...DEFAULT_APPEARANCE },
  { name: 'دریا', primary: '#0F5E78', accent: '#F59E0B', background: '#F8FAFC' },
  { name: 'بادمجانی', primary: '#5B3A70', accent: '#E8793E', background: '#FAF7FF' },
  { name: 'زغالی', primary: '#2F3E46', accent: '#F97316', background: '#FFFFFF' }
])

const HEX = /^#[0-9a-f]{6}$/i
const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]))

export function normalizeHex(value) {
  const text = String(value ?? '').trim()
  return HEX.test(text) ? text.toUpperCase() : null
}

function tokenValues(key) {
  return TOKEN_OPTIONS[key].map(([value]) => value)
}

export function normalizeTokens(value) {
  const source = value && typeof value === 'object' ? value : {}
  const tokens = {}
  for (const key of TOKEN_KEYS) {
    tokens[key] = tokenValues(key).includes(source[key]) ? source[key] : DEFAULT_TOKENS[key]
  }
  return tokens
}

export function validateTokens(value) {
  const source = value && typeof value === 'object' ? value : {}
  const tokens = {}
  for (const key of TOKEN_KEYS) {
    if (source[key] != null && !tokenValues(key).includes(source[key])) return null
    tokens[key] = source[key] ?? DEFAULT_TOKENS[key]
  }
  return tokens
}

export function validateAppearance(palette) {
  const normalized = {
    primary: normalizeHex(palette?.primary),
    accent: normalizeHex(palette?.accent),
    background: normalizeHex(palette?.background)
  }
  const tokens = validateTokens(palette?.tokens)
  return Object.values(normalized).every(Boolean) && tokens ? { ...normalized, tokens } : null
}

export function normalizeAppearance(value) {
  const candidate = value && typeof value === 'object'
    ? {
        primary: value.primary ?? value.primary_color,
        accent: value.accent ?? value.accent_color,
        background: value.background ?? value.background_color,
        tokens: value.tokens ?? value.ui_tokens
      }
    : {}
  return validateAppearance(candidate) || { ...DEFAULT_APPEARANCE, tokens: { ...DEFAULT_TOKENS } }
}

export function applyAppearance(palette) {
  const normalized = normalizeAppearance(palette)
  const root = document.documentElement
  root.style.setProperty('--brand-primary', normalized.primary)
  root.style.setProperty('--brand-accent', normalized.accent)
  root.style.setProperty('--brand-background', normalized.background)
  root.dataset.uiFont = normalized.tokens.font
  root.dataset.uiRadius = normalized.tokens.radius
  root.dataset.uiShadow = normalized.tokens.shadow
  root.dataset.uiDensity = normalized.tokens.density
  root.dataset.uiCard = normalized.tokens.card_style
  const themeColor = document.querySelector('meta[name="theme-color"]')
  if (themeColor) themeColor.content = normalized.primary
  return normalized
}

export async function loadAppearance(db) {
  if (!db) return { ...DEFAULT_APPEARANCE, tokens: { ...DEFAULT_TOKENS }, updatedAt: null }
  const { data, error } = await db
    .from('ls_appearance_settings_049')
    .select('*')
    .eq('id', 1)
    .limit(1)
  if (error || !data?.length) return { ...DEFAULT_APPEARANCE, tokens: { ...DEFAULT_TOKENS }, updatedAt: null }
  return { ...normalizeAppearance(data[0]), updatedAt: data[0].updated_at || null }
}

export async function saveAppearance(db, palette, expectedUpdatedAt = null) {
  const normalized = validateAppearance(palette)
  if (!db || !normalized) throw new Error('invalid-appearance')
  const { data, error } = await db.rpc('ls_save_appearance_068', {
    p_primary_color: normalized.primary,
    p_accent_color: normalized.accent,
    p_background_color: normalized.background,
    p_tokens: normalized.tokens,
    p_expected_updated_at: expectedUpdatedAt
  })
  if (!error) {
    const result = Array.isArray(data) ? data[0] : data
    return { ...normalizeAppearance(result), updatedAt: result?.updated_at || null, tokensPersisted: true }
  }
  const missingFunction = /function|schema cache|does not exist|not found|could not find/i.test(String(error.message || ''))
  if (!missingFunction) throw error
  const legacy = await db.rpc('ls_save_appearance_049', {
    p_primary_color: normalized.primary,
    p_accent_color: normalized.accent,
    p_background_color: normalized.background,
    p_expected_updated_at: expectedUpdatedAt
  })
  if (legacy.error) throw legacy.error
  const result = Array.isArray(legacy.data) ? legacy.data[0] : legacy.data
  return { ...normalizeAppearance(result), tokens: normalized.tokens, updatedAt: result?.updated_at || null, tokensPersisted: false }
}

const colorField = (key, label, value) => `
  <label class="theme-color-field" for="appearance-${key}">
    <span>${label}</span>
    <div class="theme-color-inputs">
      <input id="appearance-${key}" data-appearance-color="${key}" type="color" value="${value}" aria-label="${label}">
      <input data-appearance-hex="${key}" type="text" value="${value}" maxlength="7" spellcheck="false" aria-label="کد هگز ${label}">
    </div>
  </label>`

const tokenField = (key, label, current) => `
  <label class="theme-token-field">
    <span>${label}</span>
    <select data-appearance-token="${key}" aria-label="${label}">
      ${TOKEN_OPTIONS[key].map(([value, text]) => `<option value="${value}" ${current[key] === value ? 'selected' : ''}>${text}</option>`).join('')}
    </select>
  </label>`

export function appearancePanelHtml(palette = DEFAULT_APPEARANCE) {
  const current = normalizeAppearance(palette)
  return `
    <section class="theme-studio" id="appearanceStudio" aria-labelledby="appearanceTitle">
      <div class="theme-studio-head">
        <div>
          <h2 id="appearanceTitle">شخصی‌سازی ظاهر پلتفرم</h2>
          <p>رنگ‌ها و توکن‌های ظاهری (قلم، گردی، سایه، تراکم و سبک کارت) را انتخاب کنید. تغییرات ابتدا پیش‌نمایش و پس از ذخیره برای همه کاربران اعمال می‌شود.</p>
        </div>
        <span class="status-pill">ویژه مدیر سیستم</span>
      </div>
      <div class="theme-studio-layout">
        <div>
          <div class="theme-color-grid">
            ${colorField('primary', 'رنگ اصلی', current.primary)}
            ${colorField('accent', 'رنگ مکمل', current.accent)}
            ${colorField('background', 'پس‌زمینه', current.background)}
          </div>
          <div class="theme-presets" aria-label="پیش‌تنظیم‌های رنگی">
            ${APPEARANCE_PRESETS.map((preset, index) => `
              <button class="theme-preset" type="button" data-appearance-preset="${index}">
                <span class="theme-preset-dots" aria-hidden="true">
                  <i style="background:${preset.primary}"></i><i style="background:${preset.background}"></i><i style="background:${preset.accent}"></i>
                </span>
                ${esc(preset.name)}
              </button>`).join('')}
          </div>
          <div class="theme-token-grid" aria-label="توکن‌های ظاهری">
            ${tokenField('font', 'قلم متن', current.tokens)}
            ${tokenField('radius', 'گردی گوشه‌ها', current.tokens)}
            ${tokenField('shadow', 'شدت سایه', current.tokens)}
            ${tokenField('density', 'تراکم چیدمان', current.tokens)}
            ${tokenField('card_style', 'سبک کارت‌ها', current.tokens)}
          </div>
          <div class="theme-actions">
            <button class="primary-button" id="saveAppearance" type="button">ذخیره ظاهر پلتفرم</button>
            <button class="secondary-button" id="resetAppearance" type="button">بازگشت به ظاهر پیش‌فرض متالینو</button>
          </div>
          <p class="theme-status" id="appearanceStatus" role="status" aria-live="polite">ظاهر فعلی برای پیش‌نمایش بارگذاری شده است.</p>
        </div>
        <div class="theme-preview" aria-label="پیش‌نمایش ظاهر پلتفرم">
          <div class="theme-preview-bar">
            <span class="theme-preview-brand"><span class="theme-preview-mark">م</span>متالینو</span>
            <span class="theme-preview-links"><span>بازار</span><span>استعلام</span><span>سفارش‌ها</span></span>
          </div>
          <div class="theme-preview-body">
            <div class="theme-preview-hero"><b>بازار آنلاین فولاد و مصالح</b><span>جست‌وجو، مقایسه و خرید از فروشندگان تأییدشده</span></div>
            <div class="theme-preview-card"><span><b>میلگرد آجدار A3</b><small>قیمت و موجودی به‌روز</small></span><button class="theme-preview-button" type="button">مشاهده محصول</button></div>
          </div>
        </div>
      </div>
    </section>`
}

export function bindAppearancePanel({ db, toast = () => {}, onSaved = () => {}, getPalette = () => DEFAULT_APPEARANCE, getExpectedUpdatedAt = () => null } = {}) {
  const root = document.getElementById('appearanceStudio')
  if (!root) return () => {}
  const controller = new AbortController()
  const { signal } = controller
  const status = root.querySelector('#appearanceStatus')
  const saveButton = root.querySelector('#saveAppearance')
  let saved = normalizeAppearance(getPalette())

  const setStatus = (message, tone = '') => {
    status.textContent = message
    status.dataset.tone = tone
  }
  const setInputs = palette => {
    const current = normalizeAppearance(palette)
    for (const key of ['primary', 'accent', 'background']) {
      root.querySelector(`[data-appearance-color="${key}"]`).value = current[key]
      root.querySelector(`[data-appearance-hex="${key}"]`).value = current[key]
    }
    for (const key of TOKEN_KEYS) {
      root.querySelector(`[data-appearance-token="${key}"]`).value = current.tokens[key]
    }
  }
  const readColors = () => {
    const colors = {
      primary: root.querySelector('[data-appearance-hex="primary"]').value,
      accent: root.querySelector('[data-appearance-hex="accent"]').value,
      background: root.querySelector('[data-appearance-hex="background"]').value
    }
    const normalized = {
      primary: normalizeHex(colors.primary),
      accent: normalizeHex(colors.accent),
      background: normalizeHex(colors.background)
    }
    return Object.values(normalized).every(Boolean) ? normalized : null
  }
  const readTokens = () => {
    const tokens = {}
    for (const key of TOKEN_KEYS) tokens[key] = root.querySelector(`[data-appearance-token="${key}"]`).value
    return validateTokens(tokens)
  }
  const readInputs = () => {
    const colors = readColors()
    const tokens = readTokens()
    return colors && tokens ? { ...colors, tokens } : null
  }
  const preview = message => {
    const palette = readInputs()
    if (!palette) {
      setStatus('کد رنگ باید شامل علامت # و شش رقم هگز باشد؛ مثلاً #0B6B4F.', 'error')
      return null
    }
    applyAppearance(palette)
    setStatus(message || 'پیش‌نمایش ظاهر جدید فعال است. برای اعمال عمومی، ذخیره کنید.')
    return palette
  }

  for (const key of ['primary', 'accent', 'background']) {
    const colorInput = root.querySelector(`[data-appearance-color="${key}"]`)
    const hexInput = root.querySelector(`[data-appearance-hex="${key}"]`)
    colorInput.addEventListener('input', () => {
      hexInput.value = colorInput.value.toUpperCase()
      preview()
    }, { signal })
    hexInput.addEventListener('input', () => {
      const normalized = normalizeHex(hexInput.value)
      if (normalized) colorInput.value = normalized
      preview()
    }, { signal })
  }

  for (const select of root.querySelectorAll('[data-appearance-token]')) {
    select.addEventListener('change', () => preview(), { signal })
  }

  root.querySelectorAll('[data-appearance-preset]').forEach(button => {
    button.addEventListener('click', () => {
      const preset = APPEARANCE_PRESETS[Number(button.dataset.appearancePreset)]
      const current = normalizeAppearance(getPalette())
      setInputs({ ...preset, tokens: current.tokens })
      applyAppearance({ ...preset, tokens: current.tokens })
      setStatus(`پیش‌تنظیم «${preset.name}» فعال شد؛ برای اعمال عمومی، ذخیره کنید.`)
    }, { signal })
  })

  root.querySelector('#resetAppearance').addEventListener('click', () => {
    const defaults = { ...DEFAULT_APPEARANCE, tokens: { ...DEFAULT_TOKENS } }
    setInputs(defaults)
    applyAppearance(defaults)
    setStatus('ظاهر پیش‌فرض متالینو در پیش‌نمایش فعال شد؛ برای اعمال عمومی، ذخیره کنید.')
  }, { signal })

  saveButton.addEventListener('click', async () => {
    const palette = readInputs()
    if (!palette) {
      setStatus('کد رنگ باید شامل علامت # و شش رقم هگز باشد؛ مثلاً #0B6B4F.', 'error')
      return
    }
    saveButton.disabled = true
    saveButton.textContent = 'در حال ذخیره…'
    setStatus('در حال ذخیره ظاهر پلتفرم…')
    try {
      const persisted = await saveAppearance(db, palette, getExpectedUpdatedAt())
      saved = persisted
      setInputs(persisted)
      applyAppearance(persisted)
      if (persisted.tokensPersisted === false) {
        setStatus('رنگ‌ها ذخیره شد؛ ذخیرهٔ توکن‌های ظاهر پس از اعمال مهاجرت ۰۶۸ فعال می‌شود.', 'error')
        toast('رنگ‌ها ذخیره شد؛ توکن‌های ظاهر فعلاً فقط در این نشست اعمال شده‌اند.', 'warning')
      } else {
        setStatus('ظاهر پلتفرم ذخیره شد و برای همه کاربران اعمال می‌شود.', 'success')
        toast('ظاهر پلتفرم با موفقیت ذخیره شد.')
      }
      onSaved(persisted)
    } catch (error) {
      applyAppearance(saved)
      setInputs(saved)
      const conflict = String(error?.message || '').includes('Appearance changed concurrently')
      setStatus(conflict ? 'ظاهر هم‌زمان توسط مدیر دیگری تغییر کرده‌اند؛ صفحه را تازه کنید.' : 'ذخیره ظاهر انجام نشد. لطفاً دوباره تلاش کنید.', 'error')
      toast(conflict ? 'ظاهر جدید توسط مدیر دیگری تغییر کرده است.' : 'ذخیره ظاهر پلتفرم انجام نشد.', 'error')
    } finally {
      saveButton.disabled = false
      saveButton.textContent = 'ذخیره ظاهر پلتفرم'
    }
  }, { signal })

  return () => controller.abort()
}
