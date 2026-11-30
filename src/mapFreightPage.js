import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const BAZAR = { lat: 35.6923315, lng: 51.4331659, label: 'بازار آهن بهارستان، تهران' }
const TEHRAN = { lat: 35.6892, lng: 51.389, label: 'مقصد را روی نقشه انتخاب کنید' }

const fa = n => Number(n).toLocaleString('fa-IR', { maximumFractionDigits: 1 })
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function ensureStyles () {
  if (document.getElementById('mapFreightStyles')) return
  const style = document.createElement('style')
  style.id = 'mapFreightStyles'
  style.textContent = `
  .mf-wrap{display:grid;gap:18px}
  .mf-head{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-end;justify-content:space-between}
  .mf-fields{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end}
  .mf-fields label{display:grid;gap:6px;font-weight:700;font-size:.86rem}
  .mf-fields input,.mf-fields select{min-width:130px;padding:10px 12px;border:1px solid #cfd8d2;border-radius:12px;font:inherit;background:#fff}
  .mf-map{height:min(62vh,520px);border-radius:20px;border:1px solid #dbe3dd;overflow:hidden;position:relative;z-index:0}
  .mf-pin{display:grid;place-items:center;width:34px;height:34px;border-radius:50% 50% 50% 4px;transform:rotate(-45deg);color:#fff;font-weight:900;font-size:.85rem;box-shadow:0 8px 18px rgba(20,50,38,.35);border:2px solid #fff}
  .mf-pin b{transform:rotate(45deg)}
  .mf-pin--from{background:#2F6951}
  .mf-pin--to{background:#D99548}
  .mf-hint{display:flex;flex-wrap:wrap;gap:10px;align-items:center;color:#4c5a52;font-size:.85rem}
  .mf-chips{display:flex;flex-wrap:wrap;gap:8px}
  .mf-chip{border:1px solid #cfd8d2;background:#fff;border-radius:999px;padding:7px 12px;font:inherit;font-size:.8rem;cursor:pointer}
  .mf-chip[aria-pressed="true"]{background:#20513C;color:#fff;border-color:#20513C}
  .mf-result{display:grid;gap:12px}
  .mf-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
  .mf-kpi{background:#F4F7F0;border:1px solid #dde6df;border-radius:14px;padding:12px 14px}
  .mf-kpi span{display:block;font-size:.76rem;color:#5d6b63}
  .mf-kpi b{font-size:1.05rem}
  .mf-offers{display:grid;gap:8px}
  .mf-offer{display:flex;justify-content:space-between;gap:10px;border:1px solid #e3e9e4;border-radius:12px;padding:10px 14px;background:#fff}
  .mf-note{margin:0;padding:12px 14px;border-radius:12px;background:#fff8ec;border:1px solid #f0dcc0;color:#5c4a2c;font-size:.86rem}
  .mf-err{background:#fdf0ee;border-color:#f0c9c2;color:#7a2f24}
  @media(max-width:640px){.mf-map{height:56vh}.mf-fields{width:100%}.mf-fields label{flex:1 1 44%}}
  `
  document.head.appendChild(style)
}

export function mountMapFreight (db, el, { toast } = {}) {
  if (!el) return () => {}
  ensureStyles()
  el.innerHTML = `<div class="mf-wrap">
    <div class="mf-head">
      <div>
        <span class="eyebrow">حمل و باربری</span>
        <h1 style="margin:.2rem 0 .4rem">مبدأ و مقصد را روی نقشه انتخاب کنید</h1>
        <p class="mf-hint" style="margin:0">مبدأ به‌صورت پیش‌فرض بازار آهن بهارستان است؛ نشانگرها را بکشید یا روی نقشه بزنید تا مقصد تغییر کند. کرایه فقط از تعرفهٔ ثبت‌شدهٔ باربری‌های تأییدشده خوانده می‌شود.</p>
      </div>
      <div class="mf-fields">
        <label>وزن بار (تن)<input id="mfTons" inputmode="decimal" placeholder="مثلاً ۲" maxlength="8"></label>
        <label>خودرو<select id="mfVehicle">
          <option value="truck">کامیون</option><option value="trailer">ترلی</option><option value="van">ون</option><option value="pickup">وانت</option>
        </select></label>
        <button class="primary-button" id="mfGo" type="button">مسیریابی و برآورد کرایه</button>
      </div>
    </div>
    <div class="mf-hint"><span>انتخاب سریع مقصد:</span><span class="mf-chips" id="mfQuick"></span></div>
    <div class="mf-map" id="mfMap" role="application" aria-label="نقشهٔ انتخاب مبدأ و مقصد"></div>
    <div class="mf-result" id="mfResult"></div>
  </div>`

  const mapEl = el.querySelector('#mfMap')
  const resultEl = el.querySelector('#mfResult')
  const quickEl = el.querySelector('#mfQuick')
  const goBtn = el.querySelector('#mfGo')

  const map = L.map(mapEl, { zoomControl: true, scrollWheelZoom: false }).setView([(BAZAR.lat + TEHRAN.lat) / 2, (BAZAR.lng + TEHRAN.lng) / 2], 11)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map)

  const pin = (kind, letter) => L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 34], html: `<span class="mf-pin mf-pin--${kind}"><b>${letter}</b></span>` })

  const state = { from: { ...BAZAR }, to: { ...TEHRAN }, fromCity: 'تهران', toCity: null, busy: false }
  const fromMarker = L.marker([state.from.lat, state.from.lng], { draggable: true, icon: pin('from', 'م'), title: 'مبدأ' }).addTo(map)
  const toMarker = L.marker([state.to.lat, state.to.lng], { draggable: true, icon: pin('to', 'ق'), title: 'مقصد' }).addTo(map)

  const rememberTowns = () => {
    fromMarker.on('dragend', () => {
      const p = fromMarker.getLatLng()
      state.from = { lat: p.lat, lng: p.lng }
      state.fromCity = null
    })
    toMarker.on('dragend', () => {
      const p = toMarker.getLatLng()
      state.to = { lat: p.lat, lng: p.lng }
      state.toCity = null
    })
    map.on('click', e => {
      state.to = { lat: e.latlng.lat, lng: e.latlng.lng }
      state.toCity = null
      toMarker.setLatLng(e.latlng)
    })
  }
  rememberTowns()

  const quick = [
    { city: 'اصفهان', lat: 32.6546, lng: 51.6680 },
    { city: 'مشهد', lat: 36.2605, lng: 59.6168 },
    { city: 'شیراز', lat: 29.5918, lng: 52.5837 },
    { city: 'تبریز', lat: 38.0962, lng: 46.2738 },
    { city: 'کرج', lat: 35.8400, lng: 50.9391 },
    { city: 'اهواز', lat: 31.3183, lng: 48.6706 }
  ]
  quickEl.innerHTML = quick.map((q, i) => `<button class="mf-chip" type="button" data-i="${i}" aria-pressed="false">${esc(q.city)}</button>`).join('')
  quickEl.addEventListener('click', e => {
    const b = e.target.closest('button[data-i]')
    if (!b) return
    const q = quick[Number(b.dataset.i)]
    state.to = { lat: q.lat, lng: q.lng }
    state.toCity = q.city
    toMarker.setLatLng([q.lat, q.lng])
    quickEl.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)))
    map.flyTo([q.lat, q.lng], 10, { duration: 0.8 })
  })

  const reverseCity = async ({ lat, lng }) => {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=fa&lat=${lat}&lon=${lng}`, { headers: { Accept: 'application/json' } })
    if (!res.ok) throw new Error('reverse-failed')
    const data = await res.json()
    const a = data.address || {}
    return a.city || a.town || a.village || a.municipality || a.county || a.state || null
  }

  const route = async (a, b) => {
    const url = `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false&steps=false`
    const res = await fetch(url)
    if (!res.ok) throw new Error('route-failed')
    const data = await res.json()
    if (data.code !== 'Ok' || !data.routes?.length) throw new Error('route-empty')
    return data.routes[0]
  }

  const setBusy = v => {
    state.busy = v
    goBtn.disabled = v
    goBtn.textContent = v ? 'در حال محاسبه…' : 'مسیریابی و برآورد کرایه'
  }

  const renderError = text => {
    resultEl.innerHTML = `<p class="mf-note mf-err">${esc(text)}</p>`
  }

  const run = async () => {
    if (state.busy) return
    const tons = Number(String(el.querySelector('#mfTons').value).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[^\d.]/g, ''))
    if (!Number.isFinite(tons) || tons <= 0) { toast?.('وزن بار را به تن وارد کنید.', 'error'); return }
    const vehicle = el.querySelector('#mfVehicle').value
    setBusy(true)
    resultEl.innerHTML = `<p class="mf-note">در حال خواندن مسیر واقعی و نام شهرها…</p>`
    try {
      const [fromCity, toCity] = await Promise.all([
        state.fromCity || reverseCity(state.from),
        state.toCity || reverseCity(state.to)
      ])
      state.fromCity = fromCity
      state.toCity = toCity
      const r = await route(state.from, state.to)
      const km = r.distance / 1000
      const mins = Math.round(r.duration / 60)
      const kpis = `<div class="mf-kpis">
        <div class="mf-kpi"><span>مبدأ</span><b>${esc(fromCity || 'نام شهر پیدا نشد')}</b></div>
        <div class="mf-kpi"><span>مقصد</span><b>${esc(toCity || 'نام شهر پیدا نشد')}</b></div>
        <div class="mf-kpi"><span>مسافت جاده‌ای</span><b>${fa(km)} کیلومتر</b></div>
        <div class="mf-kpi"><span>زمان تقریبی رانندگی</span><b>${fa(mins)} دقیقه</b></div>
      </div>`
      if (!fromCity || !toCity) {
        resultEl.innerHTML = kpis + `<p class="mf-note">نام شهر مبدأ یا مقصد از نقشه خوانده نشد؛ برای محاسبهٔ کرایه، نشانگر را به محدودهٔ یک شهر منتقل کنید.</p>`
        setBusy(false)
        return
      }
      const { data, error } = await db.rpc('ls_freight_estimate_059', { p_origin: fromCity, p_dest: toCity, p_tons: tons, p_vehicle: vehicle })
      if (error) throw new Error(error.message || 'rpc-failed')
      const list = Array.isArray(data?.quotes) ? data.quotes : []
      if (!list.length) {
        resultEl.innerHTML = kpis + `<p class="mf-note">برای مسیر ${esc(fromCity)} به ${esc(toCity)} با خودروی انتخابی، تعرفهٔ ثبت‌شدهٔ باربری تأییدشده‌ای پیدا نشد؛ عددی حدس زده نمی‌شود.</p>`
      } else {
        resultEl.innerHTML = kpis + `<div class="mf-offers">${list.map(o => `<div class="mf-offer"><b>${esc(o.name || 'باربری')}${o.score ? ` · امتیاز ${fa(o.score)}` : ''}</b><span>${fa(o.price)} ${esc(o.currency || 'ریال')}${o.eta_hours ? ` · ${fa(o.eta_hours)} ساعت` : ''}${o.distance_km ? ` · ${fa(o.distance_km)} کیلومتر` : ''}</span></div>`).join('')}</div><p class="mf-hint" style="margin:0">کرایه‌ها از تعرفهٔ ثبت‌شدهٔ باربری‌های تأییدشده خوانده شده‌اند؛ تأیید نهایی با باربری است.</p>`
      }
    } catch (e) {
      renderError('مسیریابی یا خواندن تعرفه انجام نشد. اتصال اینترنت و دسترسی به سرویس نقشه را بررسی کنید؛ هیچ عددی به‌جای نتیجهٔ واقعی نمایش داده نمی‌شود.')
    } finally {
      setBusy(false)
    }
  }
  goBtn.addEventListener('click', run)

  setTimeout(() => map.invalidateSize(), 80)
  return () => { map.remove(); document.getElementById('mapFreightStyles')?.remove() }
}
