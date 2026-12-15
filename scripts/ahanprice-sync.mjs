import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { catalogFromMlData, shortProductName } from '../src/catalogMatch.js'
import { parseAhanHtml, createAhanReport } from '../src/ahanpriceSync.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/)
  return m ? [m[1], m[2] == null ? 'true' : m[2]] : [a, 'true']
}))
const UA = 'MetalinoPriceSync/1.0 (local; hourly; respectful crawler)'
const ORIGIN = 'https://ahanprice.com'
const limit = Math.max(1, Math.min(10, Number(args.limit || 2)))
const delayMs = Math.max(500, Number(args.delay || 1500))
const outFile = path.resolve(root, args.out || '.metalino-local/ahanprice/latest.json')

function loadCatalog() {
  const file = path.join(root, 'public', 'data', 'metalino-products.js')
  const text = fs.readFileSync(file, 'utf8')
  const sandbox = { window: {} }
  vm.runInNewContext(text, sandbox, { timeout: 5000 })
  if (!sandbox.window.ML_DATA) throw new Error('دادهٔ کاتالوگ پیدا نشد.')
  return catalogFromMlData(sandbox.window.ML_DATA)
}

function parseRobots(text) {
  const groups = []
  let current = null
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    if (!line) continue
    const idx = line.indexOf(':')
    if (idx < 0) continue
    const key = line.slice(0, idx).trim().toLowerCase()
    const val = line.slice(idx + 1).trim()
    if (key === 'user-agent') {
      if (!current || current.rules.length) { current = { agents: [], rules: [] }; groups.push(current) }
      current.agents.push(val.toLowerCase())
    } else if ((key === 'allow' || key === 'disallow') && current) {
      if (val) current.rules.push({ type: key, path: val })
    }
  }
  return groups
}

function isAllowed(groups, ua, pathname) {
  const uaLower = ua.toLowerCase()
  const matching = groups.filter(g => g.agents.some(a => a === '*' || uaLower.includes(a)))
  if (!matching.length) return true
  const rules = matching.flatMap(g => g.rules).filter(r => pathname.startsWith(r.path.replace(/\*$/, '')))
  if (!rules.length) return true
  rules.sort((a, b) => b.path.length - a.path.length)
  return rules[0].type === 'allow'
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,text/plain' }, signal: AbortSignal.timeout(30000) })
  if (!res.ok) throw new Error(`پاسخ ${res.status} از ${url}`)
  return res.text()
}

function decodePathHref(href) {
  try { return new URL(href, ORIGIN) } catch { return null }
}

async function main() {
  const catalog = loadCatalog()
  const errors = []
  let robots = ''
  try { robots = await fetchText(ORIGIN + '/robots.txt') } catch (e) { errors.push({ url: ORIGIN + '/robots.txt', error: String(e.message || e) }) }
  const groups = parseRobots(robots)
  let homeHtml = ''
  try { homeHtml = await fetchText(ORIGIN + '/') } catch (e) { errors.push({ url: ORIGIN + '/', error: String(e.message || e) }) }
  const links = []
  const re = /href=["']([^"']*\/Price\/[^"']+)["']/gi
  let m
  while ((m = re.exec(homeHtml))) {
    const url = decodePathHref(m[1].replace(/&amp;/g, '&'))
    if (!url) continue
    const key = url.pathname
    if (!links.some(l => l.pathname === key)) links.push(url)
  }
  if (!links.length) links.push(new URL('/Price/' + encodeURIComponent('میلگرد-آجدار'), ORIGIN))
  const allowed = links.filter(u => isAllowed(groups, UA, decodeURIComponent(u.pathname))).slice(0, limit)
  if (!allowed.length) errors.push({ url: ORIGIN, error: 'هیچ صفحهٔ دستهٔ مجازی طبق robots.txt پیدا نشد.' })
  const pages = []
  const parsedPages = []
  for (let i = 0; i < allowed.length; i++) {
    if (i > 0) await sleep(delayMs)
    const pageUrl = allowed[i].href
    pages.push(pageUrl)
    try {
      const html = await fetchText(pageUrl)
      parsedPages.push(parseAhanHtml(html))
    } catch (e) {
      parsedPages.push({ ok: false, products: [], via: '', error: `دریافت صفحه ناموفق بود: ${String(e.message || e)}` })
    }
  }
  const report = createAhanReport({ pages, parsedPages, catalog, storage: null, fetchedAt: new Date().toISOString(), errors })
  report.mode = 'local-cli'
  report.userAgent = UA
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2), 'utf8')
  console.log(JSON.stringify({
    ok: report.summary.error === 0 || report.summary.total > 0,
    source: report.source,
    output: path.relative(root, outFile),
    pages: report.pages,
    via: parsedPages.map(p => p.via),
    summary: report.summary,
    pageErrors: report.pageErrors,
    sample: report.rows.slice(0, 3).map(r => ({ sku: r.sku, productName: r.productName, price: r.price, status: r.statusLabel, reason: r.reason })),
    note: 'فقط گزارش ساخته شد؛ هیچ قیمتی ثبت/اعمال نشد. اعمال فقط در صفحهٔ قیمت و با تأیید کارمند انجام می‌شود.'
  }, null, 2))
}

main().catch(err => { console.error(JSON.stringify({ ok: false, error: String(err.message || err) })); process.exitCode = 1 })
