import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = rel => readFileSync(join(ROOT, rel), 'utf8')

function decodePng(file) {
  const buf = readFileSync(file)
  let pos = 8, width = 0, height = 0, bitDepth = 0, colorType = 0
  const idat = []
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8)
    const data = buf.subarray(pos + 8, pos + 8 + len)
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; if (data[12]) throw new Error('interlaced unsupported') }
    else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    pos += 12 + len
  }
  assert.equal(bitDepth, 8)
  assert.equal(colorType, 6, `${file} باید کانال شفافیت داشته باشد`)
  const bpp = 4
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const stride = width * bpp
  const px = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const ft = raw[y * (stride + 1)]
    const src = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride)
    const dst = px.subarray(y * stride, (y + 1) * stride)
    const prev = y > 0 ? px.subarray((y - 1) * stride, y * stride) : null
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? dst[x - bpp] : 0
      const b = prev ? prev[x] : 0
      const c = prev && x >= bpp ? prev[x - bpp] : 0
      let v = src[x]
      if (ft === 1) v = (v + a) & 255
      else if (ft === 2) v = (v + b) & 255
      else if (ft === 3) v = (v + ((a + b) >> 1)) & 255
      else if (ft === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255
      }
      dst[x] = v
    }
  }
  const alpha = (x, y) => px[(y * width + x) * 4 + 3]
  let transparent = 0
  for (let i = 0; i < width * height; i++) if (px[i * 4 + 3] === 0) transparent++
  return { width, height, transparentPct: transparent / (width * height) * 100, cornerAlpha: [alpha(0, 0), alpha(width - 1, 0), alpha(0, height - 1), alpha(width - 1, height - 1)] }
}

test('همهٔ عکس‌های محصول پس‌زمینهٔ شفاف دارند و گوشه‌ها کاملاً بی‌رنگ‌اند', () => {
  const dirs = ['public/images/products', 'src/assets/metalino/photos']
  let checked = 0
  for (const dir of dirs) {
    for (const name of readdirSync(join(ROOT, dir)).filter(f => f.endsWith('.png'))) {
      const rel = `${dir}/${name}`
      const png = decodePng(join(ROOT, rel))
      assert.ok(png.transparentPct >= 20, `${rel} فقط ${png.transparentPct.toFixed(1)}٪ شفاف است`)
      assert.deepEqual(png.cornerAlpha, [0, 0, 0, 0], `${rel} گوشه‌هایش شفاف نیست`)
      checked++
    }
  }
  assert.ok(checked >= 20)
  const mirror = ['category-billets.png', 'category-stainless.png', 'category-wire.png']
  for (const name of mirror) {
    assert.deepEqual(readFileSync(join(ROOT, 'public/images/products', name)), readFileSync(join(ROOT, 'src/assets/metalino/photos', name)), `${name} باید در هر دو مسیر یکسان باشد`)
  }
})

test('کارت محصول دیگر از blend multiply برای پنهان‌کردن زمینه استفاده نمی‌کند', () => {
  const css = read('src/productsMarket.css')
  assert.ok(!css.includes('mix-blend-mode: multiply'))
  assert.ok(css.includes('object-fit: contain'))
})

test('اتصال ظاهر نوار پایین در main.js کامل است', () => {
  const main = read('src/main.js')
  assert.ok(main.includes("import { mobileDockHtml, normalizeDockStyle, dockStyleLabel, dockStylePickerHtml, syncDockVisual, DEFAULT_DOCK_STYLE } from './mobileDock.js'"))
  assert.ok(main.includes('dockStyle:DEFAULT_DOCK_STYLE'))
  assert.ok(main.includes('dockStyle:normalizeDockStyle(s.dockStyle)'))
  assert.equal((main.match(/style:state\.settings\.dockStyle/g) || []).length, 2)
  assert.ok(main.includes('syncDockVisual()'))
  assert.ok(main.includes('function setDockStyle(value)'))
  assert.ok(main.includes("localStorage.setItem('sazeyar.settings',JSON.stringify(state.settings))"))
  assert.ok(main.includes('dockStylePickerHtml(state.settings.dockStyle)'))
  assert.ok(main.includes('setDockStyle,go'))
  assert.ok(!/function saveSettings[^}]*dockStyle/.test(main.match(/function saveSettings[\s\S]*?\n\}/)?.[0] || ''), 'ذخیرهٔ تنظیمات نباید ظاهر نوار را بازنویسی کند')
})
