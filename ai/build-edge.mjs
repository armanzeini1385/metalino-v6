import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const target = join(here, '..', 'supabase', 'functions', 'ai-gateway')
mkdirSync(target, { recursive: true })
for (const file of ['contracts.mjs', 'store.mjs', 'providers.mjs', 'tools.mjs', 'gateway.mjs']) {
  copyFileSync(join(here, file), join(target, file))
}
console.log('ai-gateway edge bundle synced')
