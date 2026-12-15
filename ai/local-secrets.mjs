import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const AI_ENV_KEYS = Object.freeze(['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL', 'AI_EMBEDDING_MODEL'])

export function defaultAiEnvPath(env = process.env) {
  if (env.METALINO_AI_ENV) return env.METALINO_AI_ENV
  return path.join(os.homedir(), '.metalino', 'ai.env')
}

export function parseEnvFile(text) {
  const out = {}
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 1) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (AI_ENV_KEYS.includes(key)) out[key] = value
  }
  return out
}

/** خواندن کلید از فایل محلی بیرون مخزن؛ مقدار کلید هرگز برگردانده/چاپ نمی‌شود. */
export function loadLocalSecrets({ env = process.env, envPath = defaultAiEnvPath(env), fsImpl = fs } = {}) {
  let fileValues = {}
  let exists = false
  try {
    exists = fsImpl.existsSync(envPath)
    if (exists) fileValues = parseEnvFile(fsImpl.readFileSync(envPath, 'utf8'))
  } catch {
    fileValues = {}
  }
  const pick = key => (env[key] != null && env[key] !== '' ? String(env[key]) : (fileValues[key] || ''))
  const values = {}
  for (const key of AI_ENV_KEYS) values[key] = pick(key)
  const configured = Boolean(values.AI_API_KEY && values.AI_BASE_URL)
  return {
    envPath,
    exists,
    configured,
    hasApiKey: Boolean(values.AI_API_KEY),
    baseUrlHost: (() => { try { return values.AI_BASE_URL ? new URL(values.AI_BASE_URL).host : '' } catch { return '' } })(),
    model: values.AI_MODEL || '',
    values
  }
}

export function publicSecretStatus(secrets) {
  const s = secrets || {}
  return {
    envPath: s.envPath || '',
    fileExists: Boolean(s.exists),
    configured: Boolean(s.configured),
    hasApiKey: Boolean(s.hasApiKey),
    baseUrlHost: s.baseUrlHost || '',
    model: s.model || ''
  }
}
