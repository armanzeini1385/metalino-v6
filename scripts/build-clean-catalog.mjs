// ساخت کاتالوگ تمیز: main_cat → ریشهٔ استاندارد، sub_cat → نوع کالا.
// ورودی: public/data/ahan-catalog.csv  خروجی: public/data/ahan-catalog-clean.csv
// ستون‌ها: sku,main_cat,sub_cat,name,size,brand,specs,city
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const srcPath = path.join(root, 'public/data/ahan-catalog.csv')
const outPath = path.join(root, 'public/data/ahan-catalog-clean.csv')

function parseCsv(text) {
  const rows = []
  let row = [], cell = '', quoted = false
  const push = () => { row.push(cell); cell = ''; if (row.some(v => v.trim() !== '')) rows.push(row); row = [] }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n') push()
    else if (ch !== '\r') cell += ch
  }
  if (cell !== '' || row.length) push()
  return rows
}

const normalize = s => String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim()
const has = (text, ...words) => words.some(w => text.includes(w))

function classify(main, sub, name) {
  const m = normalize(main)
  const s = normalize(sub)
  const n = normalize(name)
  const text = `${s} ${n}`

  // پروفیل (در «سایر» هم دیده می‌شود)
  if (has(text, 'پروفیل')) {
    if (has(text, 'گالوانیزه')) return ['پروفیل', 'پروفیل گالوانیزه']
    if (has(text, 'استیل', 'استنلس', '304', '316')) return ['پروفیل', 'پروفیل استیل']
    if (has(text, 'آلومینیوم', 'آلومنیوم')) return ['پروفیل', 'پروفیل آلومینیوم']
    if (has(text, ' زد', 'زد ')) return ['پروفیل', 'پروفیل زد']
    if (has(text, 'کنگره')) return ['پروفیل', 'پروفیل کنگره']
    return ['پروفیل', 'پروفیل قوطی']
  }
  if (m === 'میلگرد' || m === 'میلگرد استیل') {
    if (has(text, 'کوپلر')) return ['اتصالات', 'کوپلر میلگرد']
    if (m === 'میلگرد استیل' || has(text, 'استیل', 'استنلس')) return ['میلگرد', 'میلگرد استیل']
    if (has(text, 'آجدار', 'عاج', 'A3', 'A2')) return ['میلگرد', 'میلگرد آجدار']
    if (has(text, 'ساده')) return ['میلگرد', 'میلگرد ساده']
    return ['میلگرد', 'میلگرد آجدار']
  }
  if (m === 'کوپلر میلگرد') return ['اتصالات', 'کوپلر میلگرد']
  if (m === 'تیرآهن') {
    if (has(text, 'لانه زنبوری', 'لانه‌زنبوری')) return ['تیرآهن', 'تیرآهن لانه‌زنبوری']
    return ['تیرآهن', 'تیرآهن']
  }
  if (m === 'نبشی و ناودانی') {
    if (has(text, 'سپری')) return ['نبشی و ناودانی', 'سپری']
    if (has(text, 'وال پست', 'وال‌پست')) return ['نبشی و ناودانی', 'وال پست']
    if (has(text, 'ناودانی')) return ['نبشی و ناودانی', 'ناودانی']
    if (has(text, 'نبشی')) return ['نبشی و ناودانی', 'نبشی']
    return ['نبشی و ناودانی', 'نبشی']
  }
  if (m === 'ورق') {
    if (has(text, 'استیل', 'استنلس', '304', '316', '430')) return ['ورق', 'ورق استیل']
    if (has(text, 'گالوانیزه')) return ['ورق', 'ورق گالوانیزه']
    if (has(text, 'آلومینیوم', 'آلومنیوم')) return ['ورق', 'ورق آلومینیوم']
    if (has(text, 'آجدار', 'برجسته', 'شمشیری')) return ['ورق', 'ورق آجدار']
    if (has(text, 'روغنی')) return ['ورق', 'ورق روغنی']
    if (has(text, 'پلی کربنات', 'پلی‌کربنات')) return ['ورق', 'ورق پلی‌کربنات']
    if (has(text, 'تسمه')) return ['ورق', 'تسمه']
    if (has(text, 'CK45', 'CK 45', 'A516', '17MN4', 'ST52', 'A283', 'HARDOX', '516')) return ['ورق', 'ورق آلیاژی']
    return ['ورق', 'ورق سیاه']
  }
  if (m === 'لوله') {
    if (has(text, 'مانیسمان')) return ['لوله', 'لوله مانیسمان']
    if (has(text, 'گالوانیزه')) return ['لوله', 'لوله گالوانیزه']
    if (has(text, 'استیل', 'استنلس')) return ['لوله', 'لوله استیل']
    if (has(text, 'اسپیرال')) return ['لوله', 'لوله اسپیرال']
    if (has(text, 'مسی')) return ['لوله', 'لوله مسی']
    if (has(text, 'داربست')) return ['لوله', 'لوله داربست']
    if (has(text, 'جدار چاه')) return ['لوله', 'لوله جدار چاه']
    if (has(text, 'درزدار', 'صنعتی', 'گاز', 'تست آب', 'API')) return ['لوله', 'لوله درزدار']
    return ['لوله', 'لوله']
  }
  if (m === 'محصولات مفتولی' || m === 'سیم خاردار' || m === 'سیم مفتول استیل') {
    if (m === 'سیم خاردار' || has(text, 'سیم خاردار')) return ['محصولات مفتولی', 'سیم خاردار']
    if (has(text, 'حصاری')) return ['محصولات مفتولی', 'توری حصاری']
    if (has(text, 'گابیون')) return ['محصولات مفتولی', 'توری گابیون']
    if (has(text, 'لوزی')) return ['محصولات مفتولی', 'توری لوزی']
    if (has(text, 'مرغی')) return ['محصولات مفتولی', 'توری مرغی']
    if (has(text, 'فرنگی')) return ['محصولات مفتولی', 'توری فرنگی']
    if (has(text, 'پرسی')) return ['محصولات مفتولی', 'توری پرسی']
    if (has(text, 'توری')) return ['محصولات مفتولی', 'توری']
    if (has(text, 'رابیتس')) return ['محصولات مفتولی', 'رابیتس']
    if (has(text, 'آرماتور')) return ['محصولات مفتولی', 'سیم آرماتوربندی']
    if (has(text, 'شفت')) return ['محصولات مفتولی', 'شفت']
    if (has(text, 'مش')) return ['محصولات مفتولی', 'مش']
    if (m === 'سیم مفتول استیل' || has(text, 'مفتول')) return ['محصولات مفتولی', 'سیم مفتول']
    return ['محصولات مفتولی', 'سایر مفتولی']
  }
  if (m === 'کابل' || m === 'سیم و کابل') {
    if (has(text, 'آلومینیوم', 'الومینیوم', 'آلوم کابل')) return ['سیم و کابل', 'کابل آلومینیوم']
    if (has(text, 'سیم افشان')) return ['سیم و کابل', 'سیم افشان']
    if (has(text, 'افشان')) return ['سیم و کابل', 'کابل افشان']
    if (has(text, 'زمینی')) return ['سیم و کابل', 'کابل زمینی']
    if (has(text, 'شیلد')) return ['سیم و کابل', 'کابل شیلددار']
    if (has(text, 'ضد حریق')) return ['سیم و کابل', 'کابل ضد حریق']
    if (has(text, 'شبکه')) return ['سیم و کابل', 'کابل شبکه']
    if (has(text, 'فیبر')) return ['سیم و کابل', 'کابل فیبر نوری']
    if (has(text, 'مخابراتی')) return ['سیم و کابل', 'کابل مخابراتی']
    return ['سیم و کابل', 'کابل']
  }
  if (m === 'الکترود') return ['جوشکاری', 'الکترود']
  if (m === 'سیم جوش') return ['جوشکاری', 'سیم جوش']
  if (m === 'اتصالات') {
    if (has(s, 'داربست')) return ['اتصالات', 'لوازم داربست']
    if (has(s, 'تخته روسی')) return ['اتصالات', 'تخته روسی']
    if (has(s, 'گل میخ')) return ['اتصالات', 'گل میخ عرشه فولادی']
    return ['اتصالات', 'اتصالات']
  }
  if (m === 'ریل') return ['سایر مقاطع', 'ریل آسانسور']
  if (m === 'زیگزاگ تیرچه') return ['سایر مقاطع', 'زیگزاگ تیرچه']
  if (has(text, 'کابل')) return ['سیم و کابل', 'کابل آلومینیوم']
  if (has(text, 'ورق')) return ['ورق', 'ورق سیاه']
  if (has(text, 'اسکلت')) return ['سایر', 'اسکلت فلزی']
  return ['سایر', 'سایر محصولات']
}

const raw = fs.readFileSync(srcPath, 'utf8').replace(/^\uFEFF/, '')
const rows = parseCsv(raw)
const header = rows[0]
const data = rows.slice(1)
const out = [header]
const rootCounts = new Map(), typeCounts = new Map()
let changed = 0, addedSub = 0

for (const cells of data) {
  const [sku, main, sub, name, size, brand, specs, city] = cells
  const [root, type] = classify(main, sub, name)
  if (root !== main || type !== sub) changed++
  if (!normalize(sub)) addedSub++
  rootCounts.set(root, (rootCounts.get(root) || 0) + 1)
  const key = `${root} > ${type}`
  typeCounts.set(key, (typeCounts.get(key) || 0) + 1)
  out.push([sku, root, type, name, size, brand, specs, city])
}

const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`
fs.writeFileSync(outPath, out.map(r => r.map(esc).join(',')).join('\n') + '\n', 'utf8')

console.log('rows:', data.length, '| root/type changed:', changed, '| empty sub fixed:', addedSub)
console.log('roots:')
for (const [k, v] of [...rootCounts.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${v}`)
console.log('types:')
for (const [k, v] of [...typeCounts.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${v}`)
