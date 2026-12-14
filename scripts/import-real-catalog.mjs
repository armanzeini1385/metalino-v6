// ورود کاتالوگ واقعی از فایل تمیز به Supabase از طریق RPC رسمی ls_catalog_import_083.
// استفاده: SUPABASE_EMAIL=... SUPABASE_PASSWORD=... node scripts/import-real-catalog.mjs
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')

const configText = fs.readFileSync(path.join(root, 'public/config.js'), 'utf8')
const sandbox = { window: {} }
vm.runInNewContext(configText, sandbox)
const cfg = sandbox.window.__LUCKYSTEEL_CONFIG__ || {}
const base = cfg.VITE_SUPABASE_URL
const anon = cfg.VITE_SUPABASE_PUBLISHABLE_KEY || cfg.VITE_SUPABASE_ANON_KEY
const email = process.env.SUPABASE_EMAIL || 'office@metalinow.com'
const password = process.env.SUPABASE_PASSWORD
if (!base || !anon) throw new Error('پیکربندی Supabase در public/config.js پیدا نشد.')
if (!password) throw new Error('متغیر SUPABASE_PASSWORD تنظیم نشده است.')

function parseCsv(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '')
  const rows = []
  let row = [], cell = '', quoted = false
  const push = () => { row.push(cell); cell = ''; if (row.some(v => v.trim() !== '')) rows.push(row); row = [] }
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (quoted) { if (ch === '"') { if (clean[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else cell += ch }
    else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n') push()
    else if (ch !== '\r') cell += ch
  }
  if (cell !== '' || row.length) push()
  const header = rows[0].map(v => v.trim().toLowerCase())
  const data = header.includes('sku') ? rows.slice(1) : rows
  return data.map(cells => ({
    sku: String(cells[0] ?? '').trim().toUpperCase(),
    main_cat: String(cells[1] ?? '').trim(),
    sub_cat: String(cells[2] ?? '').trim(),
    name: String(cells[3] ?? '').trim(),
    size: String(cells[4] ?? '').trim(),
    brand: String(cells[5] ?? '').trim(),
    specs: String(cells[6] ?? '').trim(),
    city: String(cells[7] ?? '').trim()
  })).filter(r => r.sku || r.name)
}

const login = await fetch(`${base}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { apikey: anon, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password })
})
if (!login.ok) throw new Error(`ورود ناموفق: ${login.status} ${await login.text()}`)
const session = await login.json()
const token = session.access_token
console.log('login ok:', session.user?.email)

const rows = parseCsv(fs.readFileSync(path.join(root, 'public/data/ahan-catalog-clean.csv'), 'utf8'))
console.log('rows:', rows.length)

const chunkSize = 400
let written = 0
for (let start = 0; start < rows.length; start += chunkSize) {
  const chunk = rows.slice(start, start + chunkSize)
  const res = await fetch(`${base}/rest/v1/rpc/ls_catalog_import_083`, {
    method: 'POST',
    headers: { apikey: anon, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_rows: chunk })
  })
  if (!res.ok) throw new Error(`بستهٔ ${start + 1}: ${res.status} ${await res.text()}`)
  const out = await res.json()
  written += Number(out?.products || 0)
  console.log(`chunk ${start + 1}-${Math.min(start + chunkSize, rows.length)}: products=${out?.products} categories_created=${out?.categories_created}`)
}
console.log('total written:', written)
