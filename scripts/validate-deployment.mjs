import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const errors = []

const migrationDir = path.join(root, 'supabase', 'migrations')
const rollbackDir = path.join(root, 'supabase', 'rollback')
const migrationFiles = (await readdir(migrationDir)).filter(name => name.endsWith('.sql'))
const rollbackFiles = new Set((await readdir(rollbackDir)).filter(name => name.endsWith('.sql')))
const deployment = await readFile(path.join(root, 'DEPLOYMENT.md'), 'utf8')
const documented = [...deployment.matchAll(/supabase\/migrations\/((?:[0-9]{3}[a-z]?|[0-9]{14})_[^`\s]+\.sql)/g)].map(match => match[1])
const deduplicated = [...new Set(documented)]

function migrationOrder(name) {
  const match = name.match(/^([0-9]{3}|[0-9]{14})([a-z]?)_/)
  if (!match) throw new Error(`Unsupported migration filename: ${name}`)
  return `${match[1]}${match[2] || ''}`
}

const actual = migrationFiles.sort((a, b) => migrationOrder(a).localeCompare(migrationOrder(b), 'en'))
if (JSON.stringify(actual) !== JSON.stringify(deduplicated)) {
  errors.push('DEPLOYMENT.md migration list differs from supabase/migrations files or order')
}

for (const name of actual) {
  if (documented.filter(item => item === name).length !== 1) errors.push(`Migration must be documented exactly once: ${name}`)
  const prefix = name.match(/^([0-9]{3}[a-z]?)_/)?.[1]
  if (prefix && Number(prefix.slice(0, 3)) >= 44 && ![...rollbackFiles].some(item => item.startsWith(`${prefix}_`) && item.includes('ROLLBACK'))) {
    errors.push(`Missing fail-closed rollback for migration ${name}`)
  }
}

for (const legacy of ['LUCKYSTEEL_SUPABASE_SCHEMA.sql', 'LUCKYSTEEL_PRODUCTION_UPGRADE.sql', 'supabase/catalog/marketplace.json']) {
  if (deployment.includes(legacy) && !deployment.slice(0, deployment.indexOf('## مرحله ۱')).includes(legacy)) {
    errors.push(`Legacy artifact appears in deployment procedure: ${legacy}`)
  }
}

for (const file of ['.env.example', '.env.local.example']) {
  const content = await readFile(path.join(root, file), 'utf8')
  const assignments = content.split(/\r?\n/).filter(line => line.trim() && !line.trimStart().startsWith('#')).join('\n')
  const keys = [...assignments.matchAll(/^(VITE_[A-Z0-9_]+)=/gm)].map(match => match[1])
  if (keys.join(',') !== 'VITE_SUPABASE_URL,VITE_SUPABASE_ANON_KEY,VITE_AI_GATEWAY_URL') errors.push(`${file} must expose only the public Supabase and AI gateway variables`)
  if (/service_role|private[_ -]?key|-----BEGIN/i.test(assignments)) errors.push(`${file} contains a forbidden secret marker`)
}

if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else {
  console.log(`Deployment readiness passed: ${actual.length} ordered migrations, public-only environment examples.`)
}
