const COMMON = new Set([
  'password', 'password1', 'password123', '123456', '12345678', '123456789', '1234567890',
  'qwerty', 'qwerty123', 'abc123', '111111', '000000', 'iloveyou', 'admin', 'admin123',
  'welcome', 'letmein', 'monkey', 'dragon', 'football', 'master', 'sunshine', 'princess',
  'metalino', 'metalino123', 'sazeyar', 'iran1234', '1234abcd', 'abcd1234', 'a1234567'
])

export const STRENGTH_LEVELS = Object.freeze([
  { id: 'weak', label: 'خیلی ضعیف', color: '#c0392b', min: 0 },
  { id: 'fair', label: 'ضعیف', color: '#e07b39', min: 2 },
  { id: 'good', label: 'خوب', color: '#d9a441', min: 3 },
  { id: 'strong', label: 'قوی', color: '#2F6951', min: 4 }
])

export function passwordChecks(value) {
  const pwd = String(value || '')
  return {
    length: pwd.length >= 8,
    lower: /[a-z]/.test(pwd),
    upper: /[A-Z]/.test(pwd),
    digit: /[0-9]/.test(pwd),
    symbol: /[^A-Za-z0-9\s]/.test(pwd),
    noSpace: pwd.length > 0 && !/\s/.test(pwd),
    notCommon: pwd.length > 0 && !COMMON.has(pwd.toLowerCase())
  }
}

export function passwordScore(value) {
  const pwd = String(value || '')
  if (!pwd) return 0
  const c = passwordChecks(pwd)
  if (!c.notCommon || pwd.length < 6) return 0
  let score = 0
  if (pwd.length >= 8) score++
  if (c.lower && c.upper) score++
  if (c.digit) score++
  if (c.symbol) score++
  if (pwd.length >= 12 && score >= 2) score++
  return Math.max(0, Math.min(4, score))
}

export function passwordStrength(value) {
  const score = passwordScore(value)
  const index = score <= 1 ? 0 : Math.min(3, score - 1)
  const level = STRENGTH_LEVELS[index]
  return {
    score,
    level: level.id,
    label: level.label,
    color: level.color,
    percent: Math.min(100, score * 25),
    checks: passwordChecks(value)
  }
}

export function passwordIssues(value) {
  const pwd = String(value || '')
  const c = passwordChecks(pwd)
  const issues = []
  if (!pwd) return ['رمز عبور را وارد کنید.']
  if (!c.notCommon) issues.push('رمزهای رایج و ساده مثل password یا 123456 قبول نیستند.')
  if (!c.length) issues.push('رمز عبور حداقل باید ۸ کاراکتر باشد.')
  if (!c.noSpace) issues.push('رمز عبور نباید فاصله داشته باشد.')
  if (!c.lower) issues.push('حداقل یک حرف کوچک انگلیسی لازم است.')
  if (!c.upper) issues.push('حداقل یک حرف بزرگ انگلیسی لازم است.')
  if (!c.digit) issues.push('حداقل یک عدد لازم است.')
  if (!c.symbol) issues.push('حداقل یک نشانه مثل ! یا @ لازم است.')
  return issues
}

export function isStrongPassword(value) {
  return passwordIssues(value).length === 0
}
