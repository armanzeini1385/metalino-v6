import { esc, faNumber, faDate, unitLabel, errorText } from './uiKit.js'

const STRUCTURES = [
  ['steel', 'اسکلت فلزی'],
  ['concrete', 'اسکلت بتنی'],
  ['mixed', 'مختلط']
]
const PROJECTS = [
  ['residential', 'مسکونی'],
  ['commercial', 'تجاری'],
  ['industrial', 'صنعتی'],
  ['infrastructure', 'زیرساختی']
]
const STRUCT_FA = Object.fromEntries(STRUCTURES)
const PROJECT_FA = Object.fromEntries(PROJECTS)

const PROJECT_TYPES = [
  ['villa', 'ویلای شخصی و لوکس', 'استخر، تراس و محوطهٔ سبز'],
  ['tower', 'برج مسکونی', 'ساختمان بلند مسکونی'],
  ['complex', 'مجتمع مسکونی', 'چند ساختمان مسکونی'],
  ['lowrise', 'مسکونی چندطبقه', 'ساختمان میان‌مرتبه'],
  ['commercial', 'تجاری و اداری', 'ساختمان اداری با تابلوی ورودی'],
  ['factory', 'کارخانه و سوله', 'سالن فولادی و حیاط بارگیری'],
  ['warehouse', 'انبار و مجموعهٔ صنعتی', 'دهانهٔ بزرگ و درِ بارگیری'],
  ['civil', 'عمرانی و چندساختمانی', 'مجموعهٔ چندساختمانی']
]
const TYPE_FA = Object.fromEntries(PROJECT_TYPES.map(([k, t]) => [k, t]))
const PROJECT_OF = { villa: 'residential', tower: 'residential', complex: 'residential', lowrise: 'residential', commercial: 'commercial', factory: 'industrial', warehouse: 'industrial', civil: 'infrastructure' }
const TYPE_DEF = {
  villa: { floors: 2, buildings: 1, length: 18, width: 12, area: 216 },
  tower: { floors: 18, buildings: 1, length: 24, width: 18, area: 432 },
  complex: { floors: 5, buildings: 4, length: 22, width: 16, area: 352 },
  lowrise: { floors: 4, buildings: 1, length: 20, width: 14, area: 280 },
  commercial: { floors: 6, buildings: 1, length: 26, width: 20, area: 520 },
  factory: { floors: 2, buildings: 1, length: 36, width: 24, area: 864 },
  warehouse: { floors: 1, buildings: 1, length: 45, width: 28, area: 1260 },
  civil: { floors: 5, buildings: 3, length: 24, width: 16, area: 384 }
}
const TYPE_FLOORS_MAX = { villa: 4, factory: 3, warehouse: 2, commercial: 12 }

const FACADES = [
  ['concrete', 'بتنی نمایان', '#cdc8bc', '#31414b'],
  ['glass_concrete', 'بتن و شیشه', '#b9c0c2', '#3f6478'],
  ['stone', 'سنگی لوکس', '#d8cdb8', '#3a4a52'],
  ['brick', 'آجری مدرن', '#a9614a', '#2f3b42'],
  ['composite', 'کامپوزیت', '#8d949a', '#33424c'],
  ['wood', 'چوبی', '#9a6f4d', '#2f3b42'],
  ['glass', 'تمام شیشه', '#6f97ab', '#dbe9ef'],
  ['classic', 'کلاسیک', '#e3dccb', '#40525c'],
  ['minimal', 'مینیمال', '#efece6', '#3a4750'],
  ['industrial', 'صنعتی و فلزی', '#9aa1a6', '#37404a'],
  ['custom', 'ترکیب سفارشی', '#c9b9a4', '#3a4a52']
]
const FACADE_FA = Object.fromEntries(FACADES.map(([k, t]) => [k, t]))
const MIX_KEYS = FACADES.filter(([k]) => k !== 'custom').map(([k]) => k)

const ENVS = [
  ['downtown', 'مرکز شهر مدرن'],
  ['urban', 'بافت شهری'],
  ['forest', 'جنگل'],
  ['coast', 'ساحل'],
  ['mountain', 'کوهستان'],
  ['desert', 'بیابان'],
  ['industrial_zone', 'منطقهٔ صنعتی'],
  ['open', 'زمین باز']
]
const ENV_FA = Object.fromEntries(ENVS)
const ENV_LOOK = {
  downtown: ['#8fb3cf', '#e6eef3', '#5a6068'],
  urban: ['#a9c4d8', '#eef2ec', '#6d7468'],
  forest: ['#87b3a1', '#e8f0d8', '#4f6b45'],
  coast: ['#79b7d8', '#f2ecdc', '#d9c9a3'],
  mountain: ['#9db4cf', '#eef1f6', '#7c8489'],
  desert: ['#c9b98f', '#f4e9cf', '#d6c39a'],
  industrial_zone: ['#9fb0bb', '#e8eaeb', '#5d666e'],
  open: ['#93bcd4', '#eef4e6', '#7d9a63']
}

const STEPS = [
  ['type', 'نوع پروژه'],
  ['personalize', 'ابعاد و طبقات'],
  ['facade', 'نما و متریال'],
  ['env', 'محیط'],
  ['inspect', 'بررسی زوایا'],
  ['output', 'خروجی و استعلام']
]

const STATUS_FA = { draft: 'پیش‌نویس', processing: 'در حال پردازش', ready: 'آماده', reviewed: 'بازبینی‌شده', converted: 'استعلام ثبت‌شده' }

const ADMIN_FIELDS = [
  ['structural_steel_kg_m2', 'مقاطع فولادی (کیلوگرم/مترمربع)'],
  ['rebar_kg_m2', 'میلگرد (کیلوگرم/مترمربع)'],
  ['concrete_m3_m2', 'بتن (مترمکعب/مترمربع)'],
  ['wall_m2_m2', 'دیوار (مترمربع/مترمربع)'],
  ['deck_kg_m2', 'ورق سقف (کیلوگرم/مترمربع)'],
  ['connectors_percent', 'اتصالات (درصد وزنی)']
]

const CSS = `
.c3d-page{direction:rtl;text-align:right}
.c3d-hero{display:flex;flex-wrap:wrap;gap:.8rem;align-items:flex-start;justify-content:space-between;margin-bottom:.6rem}
.c3d-hero h2{margin:.15rem 0 .4rem;font-size:1.25rem;color:var(--color-forest-950)}
.c3d-eyebrow{font-size:.66rem;font-weight:900;letter-spacing:.08em;color:var(--color-forest-700)}
.c3d-intro{margin:0;color:var(--color-mute);font-size:.8rem;line-height:2;max-width:48rem}
.c3d-badges{display:flex;flex-wrap:wrap;gap:.4rem}
.c3d-badge{padding:.25rem .65rem;border-radius:999px;background:var(--color-forest-100);color:var(--color-forest-800);font-size:.66rem;font-weight:900;white-space:nowrap}
.c3d-badge--mute{background:var(--color-paper-2);color:var(--color-mute)}
.c3d-topnote{margin:0 0 .7rem;padding:.55rem .8rem;border-radius:.7rem;background:var(--color-paper-2);color:var(--color-ink-2);font-size:.7rem;line-height:1.9}
.c3d-steps{display:flex;gap:.35rem;overflow-x:auto;padding:.15rem 0 .7rem;margin:0 0 .7rem;list-style:none}
.c3d-steps li{flex:none}
.c3d-steps button{display:flex;align-items:center;gap:.35rem;border:1px solid var(--color-line);background:var(--t-surface);color:var(--color-mute);border-radius:999px;padding:.3rem .6rem;font-size:.64rem;font-weight:800;cursor:pointer;white-space:nowrap}
.c3d-steps button b{display:grid;place-items:center;width:1.25rem;height:1.25rem;border-radius:50%;background:var(--color-paper-2);font-size:.6rem;color:var(--color-ink-2)}
.c3d-steps button.is-done{border-color:var(--color-forest-300,#b9cbb8);color:var(--color-forest-800)}
.c3d-steps button.is-on{background:var(--color-forest-800);border-color:var(--color-forest-800);color:#fff}
.c3d-steps button.is-on b{background:rgba(255,255,255,.22);color:#fff}
.c3d-layout{display:grid;gap:.9rem;margin-bottom:.9rem;align-items:start}
.c3d-layout>*,.c3d-grid2>*{min-width:0}
@media(min-width:980px){.c3d-layout{grid-template-columns:minmax(0,1.15fr) minmax(20rem,.85fr)}}
.c3d-stage{position:relative;border:1px solid var(--color-line);border-radius:1rem;background:linear-gradient(180deg,#fbf8ef,#efe9da);min-height:21rem;overflow:hidden}
.c3d-stage:fullscreen{width:100vw;height:100vh;max-width:none;border:0;border-radius:0}
@media(min-width:980px){.c3d-stage{min-height:34rem;position:sticky;top:.7rem}}
.c3d-canvas-host{position:absolute;inset:0}
.c3d-canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
.c3d-canvas:active{cursor:grabbing}
.c3d-stage-tools{position:absolute;top:.55rem;inset-inline-start:.55rem;inset-inline-end:.55rem;display:flex;flex-wrap:wrap;gap:.35rem;justify-content:flex-start}
.c3d-stage-tools button{border:1px solid rgba(255,255,255,.6);background:rgba(20,38,31,.55);color:#fff;border-radius:.6rem;padding:.28rem .55rem;font-size:.62rem;font-weight:800;cursor:pointer;backdrop-filter:blur(4px)}
.c3d-stage-tools button[aria-pressed="true"]{background:var(--color-forest-700);border-color:var(--color-forest-700)}
.c3d-stage-tools .c3d-group{display:flex;gap:.25rem;padding:.15rem;border-radius:.7rem}
.c3d-pick{position:absolute;bottom:.6rem;inset-inline-start:.6rem;padding:.45rem .7rem;border-radius:.7rem;background:rgba(23,45,36,.92);color:#fff;font-size:.68rem;line-height:1.9;max-width:17rem}
.c3d-pick b{display:block;font-size:.75rem}
.c3d-stage-hint{position:absolute;bottom:.5rem;inset-inline-end:.6rem;font-size:.6rem;color:#3b4a44;background:rgba(255,255,255,.78);padding:.2rem .5rem;border-radius:.5rem}
.c3d-fallback{position:absolute;inset:0;display:grid;place-content:center;text-align:center;padding:1.2rem;color:var(--color-mute);font-size:.75rem;line-height:2}
.c3d-form{display:grid;gap:.7rem;padding:1rem;border:1px solid var(--color-line);border-radius:1rem;background:var(--t-surface);align-content:start}
@media(min-width:980px){.c3d-form{max-height:36rem;overflow:auto}}
.c3d-field label,.c3d-dims label{display:block;font-size:.7rem;font-weight:800;color:var(--color-ink-2);margin-bottom:.3rem}
.c3d-stepper{display:flex;align-items:center;gap:.45rem}
.c3d-stepper button{width:2.4rem;height:2.4rem;border-radius:.7rem;border:1px solid var(--color-line);background:var(--color-paper-2);font-size:1.1rem;font-weight:900;cursor:pointer;color:var(--color-forest-900)}
.c3d-stepper input{width:4.6rem;text-align:center;font-weight:900;font-size:1rem}
.c3d-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.6rem}
.c3d-chips{display:flex;flex-wrap:wrap;gap:.4rem}
.c3d-chips label{display:inline-flex;align-items:center;gap:.35rem;margin:0;padding:.4rem .65rem;border:1px solid var(--color-line);border-radius:.7rem;font-size:.7rem;font-weight:800;cursor:pointer;background:var(--t-surface)}
.c3d-chips input{accent-color:var(--color-forest-700)}
.c3d-chips label:has(input:checked){border-color:var(--color-forest-700);background:var(--color-forest-100);color:var(--color-forest-900)}
.c3d-typegrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.45rem}
@media(min-width:640px){.c3d-typegrid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.c3d-typegrid button{display:grid;gap:.2rem;justify-items:center;padding:.5rem .35rem;border:1px solid var(--color-line);border-radius:.8rem;background:var(--t-surface);cursor:pointer;font-size:.64rem;font-weight:900;color:var(--color-ink-2);line-height:1.6}
.c3d-typegrid button svg{width:100%;height:2.3rem}
.c3d-typegrid button small{font-size:.56rem;font-weight:600;color:var(--color-mute);line-height:1.5}
.c3d-typegrid button.is-on{border-color:var(--color-forest-700);background:var(--color-forest-100);color:var(--color-forest-900);box-shadow:0 0 0 1px var(--color-forest-700) inset}
.c3d-facadegrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.4rem}
.c3d-facadegrid button{display:grid;gap:.15rem;padding:.3rem;border:1px solid var(--color-line);border-radius:.7rem;background:var(--t-surface);cursor:pointer;font-size:.6rem;font-weight:800;color:var(--color-ink-2)}
.c3d-facadegrid svg{width:100%;height:2rem;border-radius:.45rem}
.c3d-facadegrid button.is-on{border-color:var(--color-forest-700);box-shadow:0 0 0 1px var(--color-forest-700) inset;color:var(--color-forest-900)}
.c3d-envgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.4rem}
.c3d-envgrid button{display:grid;gap:.15rem;padding:.25rem;border:1px solid var(--color-line);border-radius:.7rem;background:var(--t-surface);cursor:pointer;font-size:.58rem;font-weight:800;color:var(--color-ink-2)}
.c3d-envgrid svg{width:100%;height:1.8rem;border-radius:.45rem}
.c3d-envgrid button.is-on{border-color:var(--color-forest-700);box-shadow:0 0 0 1px var(--color-forest-700) inset;color:var(--color-forest-900)}
.c3d-mix{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.4rem;margin-top:.5rem}
.c3d-mix label{font-size:.6rem;font-weight:800;color:var(--color-mute)}
.c3d-mix select{width:100%;margin-top:.15rem;font-size:.68rem}
.c3d-dims{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.6rem}
.c3d-dims[hidden],.c3d-mix[hidden],.c3d-field[hidden]{display:none}
.c3d-status{margin:0;font-size:.68rem;color:var(--color-mute);line-height:1.8;min-height:1.2rem}
.c3d-card{min-width:0;padding:1rem;border:1px solid var(--color-line);border-radius:1rem;background:var(--t-surface);margin-bottom:.9rem}
.c3d-card h3{margin:0 0 .7rem;font-size:.86rem;font-weight:900;color:var(--color-forest-950);display:flex;flex-wrap:wrap;gap:.4rem;align-items:center}
.c3d-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(7.5rem,1fr));gap:.55rem;margin-bottom:.9rem}
.c3d-stat{padding:.7rem .75rem;border:1px solid var(--color-line);border-radius:.9rem;background:var(--t-surface)}
.c3d-stat b{display:block;font-size:1rem;color:var(--color-forest-900)}
.c3d-stat span{font-size:.63rem;color:var(--color-mute)}
.c3d-table{width:100%;border-collapse:collapse;font-size:.72rem}
.c3d-table th,.c3d-table td{padding:.45rem .4rem;border-bottom:1px solid var(--color-line);text-align:right}
.c3d-table th{color:var(--color-mute);font-weight:800;white-space:nowrap}
.c3d-total{display:flex;flex-wrap:wrap;gap:.4rem;align-items:baseline;justify-content:space-between;margin-top:.6rem;padding:.6rem .7rem;border-radius:.8rem;background:var(--color-forest-100)}
.c3d-total b{font-size:1rem;color:var(--color-forest-900)}
.c3d-hint{margin:.6rem 0 0;padding:.5rem .7rem;border-radius:.7rem;background:var(--color-paper-2);color:var(--color-ink-2);font-size:.68rem;line-height:1.9}
.c3d-products{display:grid;gap:.55rem}
.c3d-product{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;justify-content:space-between;padding:.6rem .7rem;border:1px solid var(--color-line);border-radius:.8rem}
.c3d-product b{font-size:.76rem}
.c3d-product small{display:block;color:var(--color-mute);font-size:.63rem}
.c3d-product .c3d-price{font-size:.78rem;font-weight:900;color:var(--color-forest-800);white-space:nowrap}
.c3d-review{margin:0;padding:0 .9rem 0 0;font-size:.7rem;line-height:2.1;color:var(--color-ink-2)}
.c3d-empty{padding:.8rem .4rem;text-align:center;color:var(--color-mute);font-size:.75rem;line-height:2}
.c3d-grid2{display:grid;gap:.9rem}
@media(min-width:980px){.c3d-grid2{grid-template-columns:repeat(2,minmax(0,1fr))}}
.c3d-saveform{display:grid;gap:.6rem;margin-top:.4rem}
.c3d-saveform label{font-size:.7rem;font-weight:800;color:var(--color-ink-2)}
.c3d-saveform input[type=file]{font-size:.68rem;border:1px dashed var(--color-line);border-radius:.7rem;padding:.55rem;width:100%}
.c3d-ok{padding:.6rem .8rem;border-radius:.8rem;background:var(--color-forest-100);color:var(--color-forest-900);font-size:.72rem;line-height:1.9}
.c3d-mine{display:grid;gap:.5rem}
.c3d-mine-row{display:flex;flex-wrap:wrap;gap:.35rem;align-items:center;justify-content:space-between;padding:.55rem .7rem;border:1px solid var(--color-line);border-radius:.8rem;font-size:.7rem}
.c3d-mine-row small{display:block;color:var(--color-mute);font-size:.62rem}
.c3d-tag{padding:.15rem .5rem;border-radius:999px;background:var(--color-paper-2);font-size:.6rem;font-weight:900;color:var(--color-ink-2);white-space:nowrap}
.c3d-tag--ok{background:var(--color-forest-100);color:var(--color-forest-800)}
.c3d-admin summary{cursor:pointer;font-size:.78rem;font-weight:900;color:var(--color-forest-900)}
.c3d-coeff-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(11rem,1fr));gap:.55rem;margin-top:.7rem}
.c3d-coeff-grid label{display:block;font-size:.64rem;font-weight:700;color:var(--color-ink-2)}
.c3d-coeff-grid input{width:100%;margin-top:.2rem}
.c3d-coeff-actions{display:flex;flex-wrap:wrap;gap:.5rem;align-items:end;margin-top:.7rem}
.c3d-subhead{display:flex;align-items:center;gap:.45rem;margin:.2rem 0 0;font-size:.72rem;font-weight:900;color:var(--color-forest-900)}
.c3d-subhead::before{content:"";width:.25rem;height:.9rem;border-radius:99px;background:var(--color-forest-600,#3f6b57)}
@media(max-width:640px){
.c3d-stage{min-height:17rem}
.c3d-stage-tools{top:.35rem;inset-inline-start:.35rem;inset-inline-end:.35rem;gap:.25rem}
.c3d-stage-tools button{padding:.28rem .5rem;font-size:.7rem}
.c3d-stage-tools .c3d-group{gap:.2rem}
.c3d-stage-hint{bottom:.35rem;inset-inline-end:.4rem;font-size:.7rem;max-width:78%}
.c3d-pick{bottom:.35rem;inset-inline-start:.35rem;max-width:72%;font-size:.7rem}
.c3d-eyebrow,.c3d-badge,.c3d-steps button,.c3d-typegrid button,.c3d-facadegrid button,.c3d-mix label,.c3d-status,.c3d-stat span,.c3d-hint,.c3d-product small,.c3d-mine-row small,.c3d-tag,.c3d-coeff-grid label{font-size:.7rem}
.c3d-steps button b{font-size:.66rem}
}
`

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('calc3d-styles')) return
  const style = document.createElement('style')
  style.id = 'calc3d-styles'
  style.textContent = CSS
  ;(document.head || document.documentElement).appendChild(style)
}

const rpc = async (db, fn, args) => {
  const { data, error } = await db.rpc(fn, args)
  if (error) throw new Error(error.message || 'خطا در ارتباط با سرور')
  return data
}
const errText = e => /دسترسی|ورود|نامعتبر|طبقات|مساحت|سازه|پروژه|فعال|برآورد|پلان|استعلام|عدد|ضرایب|متر|ساختمان|واحد|نما|محیط|نسخهٔ سرور/.test(String(e?.message || '')) ? String(e.message) : errorText(e)
const num = (v, dp = 2) => faNumber(Number(v || 0).toFixed(dp))
const rand = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`)
const EXT = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

function typeThumb(key) {
  const s = 'fill="#c9d5c6"'
  const g = 'fill="#7f9b8c"'
  const glass = 'fill="#9ec2cf"'
  const art = {
    villa: `<rect x="10" y="24" width="30" height="10" ${s}/><rect x="8" y="20" width="34" height="4" fill="#8a6f52"/><rect x="14" y="26" width="7" height="6" ${glass}/><rect x="25" y="26" width="7" height="6" ${glass}/><rect x="46" y="30" width="12" height="4" ${glass}/><circle cx="52" cy="20" r="4" ${g}/>`,
    tower: `<rect x="14" y="8" width="14" height="26" ${s}/><rect x="17" y="12" width="3" height="3" ${glass}/><rect x="22" y="12" width="3" height="3" ${glass}/><rect x="17" y="18" width="3" height="3" ${glass}/><rect x="22" y="18" width="3" height="3" ${glass}/><rect x="8" y="30" width="26" height="4" ${s}/><rect x="34" y="18" width="10" height="16" fill="#b3c2b4"/>`,
    complex: `<rect x="6" y="16" width="12" height="18" ${s}/><rect x="22" y="10" width="12" height="24" fill="#b7c6b8"/><rect x="38" y="20" width="12" height="14" ${s}/><rect x="4" y="34" width="48" height="3" ${g}/><rect x="26" y="14" width="2" height="2" ${glass}/><rect x="30" y="14" width="2" height="2" ${glass}/><rect x="26" y="20" width="2" height="2" ${glass}/>`,
    lowrise: `<rect x="12" y="14" width="30" height="20" ${s}/><rect x="16" y="18" width="6" height="4" ${glass}/><rect x="26" y="18" width="6" height="4" ${glass}/><rect x="16" y="26" width="6" height="4" ${glass}/><rect x="26" y="26" width="6" height="4" ${glass}/><rect x="36" y="18" width="3" height="12" fill="#8a6f52"/>`,
    commercial: `<rect x="8" y="14" width="40" height="20" ${s}/><rect x="12" y="18" width="32" height="6" ${glass}/><rect x="12" y="27" width="8" height="5" ${glass}/><rect x="22" y="27" width="8" height="5" ${glass}/><rect x="32" y="27" width="8" height="5" ${glass}/><rect x="16" y="10" width="24" height="3" fill="#5c6b5f"/>`,
    factory: `<path d="M6 20h8v14H6zm8-4 8 4v14h-8z" fill="#a9b6ad"/><path d="M22 20h8v14h-8zm8-4 8 4v14h-8z" fill="#a9b6ad"/><path d="M38 20h8v14h-8zm8-4 8 4v14h-8z" fill="#a9b6ad"/><rect x="12" y="28" width="4" height="6" ${glass}/>`,
    warehouse: `<rect x="6" y="18" width="44" height="16" fill="#b0bcb3"/><path d="M6 18 28 10l22 8z" fill="#8f9d93"/><rect x="12" y="26" width="8" height="8" fill="#7d8b83"/><rect x="24" y="26" width="8" height="8" fill="#7d8b83"/><rect x="36" y="26" width="8" height="8" fill="#7d8b83"/>`,
    civil: `<rect x="6" y="14" width="12" height="20" ${s}/><rect x="24" y="8" width="12" height="26" fill="#b7c6b8"/><rect x="42" y="18" width="10" height="16" ${s}/><path d="M48 8v10m0 0h8m-8 0h-8" stroke="#8a6f52" stroke-width="1.6" fill="none"/><rect x="27" y="12" width="2" height="2" ${glass}/><rect x="31" y="12" width="2" height="2" ${glass}/><rect x="27" y="18" width="2" height="2" ${glass}/>`
  }
  return `<svg viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#eef2ea"/>${art[key] || art.lowrise}<rect x="0" y="36" width="60" height="4" fill="#cfd8cc"/></svg>`
}

function facadeThumb(key) {
  const row = FACADES.find(f => f[0] === key) || FACADES[0]
  const wall = row[2]
  const glass = row[3]
  const win = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${glass}" opacity=".92"/>`
  const extra = {
    concrete: '<path d="M0 13h64M0 26h64" stroke="#8d887c" stroke-width=".7" opacity=".55"/>',
    glass_concrete: '<path d="M0 19h64" stroke="#5d7884" stroke-width="1.4" opacity=".7"/><rect x="0" y="20" width="64" height="7" fill="#7ba2b1" opacity=".65"/>',
    stone: '<path d="M0 8h64M0 14h64M0 20h64M0 26h64M0 32h64" stroke="#b3a68d" stroke-width=".6"/><path d="M16 0v40M32 0v40M48 0v40" stroke="#b3a68d" stroke-width=".6" opacity=".6"/>',
    brick: '<path d="M0 8h64M0 16h64M0 24h64M0 32h64" stroke="#7d4335" stroke-width=".8"/><path d="M8 0v8M24 0v8M40 0v8M56 0v8M0 16v8M16 16v8M32 16v8M48 16v8" stroke="#7d4335" stroke-width=".6" opacity=".8"/>',
    composite: '<path d="M0 0v40M16 0v40M32 0v40M48 0v40" stroke="#5f686e" stroke-width=".8"/><path d="M0 20h64" stroke="#5f686e" stroke-width="1.2"/>',
    wood: '<path d="M4 0v40M10 0v40M16 0v40M22 0v40M28 0v40M34 0v40M40 0v40M46 0v40M52 0v40M58 0v40" stroke="#6d4b31" stroke-width="1"/>',
    glass: '<path d="M0 0v40M8 0v40M16 0v40M24 0v40M32 0v40M40 0v40M48 0v40M56 0v40" stroke="#4f7284" stroke-width=".7"/><rect x="0" y="0" width="64" height="12" fill="#bcd3dd" opacity=".5"/>',
    classic: '<path d="M8 12V4a6 6 0 0 1 12 0v8z M28 12V4a6 6 0 0 1 12 0v8z" fill="#b9c9cf" opacity=".85"/><path d="M0 24h64M0 32h64" stroke="#bcb39c" stroke-width="1"/>',
    minimal: '<rect x="0" y="8" width="64" height="4" fill="#cfd4d2"/><rect x="0" y="22" width="64" height="4" fill="#cfd4d2"/><rect x="0" y="34" width="64" height="3" fill="#d6d9d6"/>',
    industrial: '<path d="M0 0v40M6 0v40M12 0v40M18 0v40M24 0v40M30 0v40M36 0v40M42 0v40M48 0v40M54 0v40M60 0v40" stroke="#6a747c" stroke-width="1.4"/>',
    custom: '<rect x="0" y="0" width="64" height="12" fill="#d8cdb8"/><rect x="0" y="12" width="64" height="14" fill="#9a6f4d"/><rect x="0" y="26" width="64" height="14" fill="#6f97ab"/>'
  }
  const windows = key === 'glass'
    ? `<rect x="2" y="4" width="12" height="32" fill="#dbe9ef" opacity=".55"/><rect x="18" y="4" width="12" height="32" fill="#dbe9ef" opacity=".4"/><rect x="34" y="4" width="12" height="32" fill="#dbe9ef" opacity=".55"/><rect x="50" y="4" width="12" height="32" fill="#dbe9ef" opacity=".4"/>`
    : key === 'glass_concrete' || key === 'minimal'
      ? `${win(2, 26, 60, 6)}${win(2, 34, 60, 4)}`
      : `${win(6, 6, 10, 8)}${win(27, 6, 10, 8)}${win(48, 6, 10, 8)}${win(6, 22, 10, 8)}${win(27, 22, 10, 8)}${win(48, 22, 10, 8)}`
  return `<svg viewBox="0 0 64 40" aria-hidden="true"><rect width="64" height="40" fill="${wall}"/>${windows}${extra[key] || ''}</svg>`
}

function envThumb(key) {
  const [skyTop, skyBottom, ground] = ENV_LOOK[key] || ENV_LOOK.open
  const id = `c3dSky-${key}`
  const groundY = 30
  const props = {
    downtown: '<rect x="6" y="12" width="7" height="18" fill="#7c8794" opacity=".85"/><rect x="17" y="7" width="8" height="23" fill="#8d98a3" opacity=".85"/><rect x="29" y="15" width="6" height="15" fill="#707b86" opacity=".8"/><rect x="39" y="10" width="9" height="20" fill="#949fa9" opacity=".85"/><rect x="52" y="17" width="6" height="13" fill="#7c8794" opacity=".8"/>',
    urban: '<rect x="8" y="17" width="9" height="13" fill="#8e958a" opacity=".8"/><rect x="21" y="13" width="10" height="17" fill="#9aa192" opacity=".8"/><rect x="35" y="19" width="8" height="11" fill="#8e958a" opacity=".8"/><rect x="47" y="15" width="9" height="15" fill="#a3aa9b" opacity=".8"/><circle cx="12" cy="12" r="4" fill="#6d8a5e"/><circle cx="46" cy="10" r="3.4" fill="#6d8a5e"/>',
    forest: '<circle cx="10" cy="14" r="6" fill="#4f6b45"/><circle cx="24" cy="10" r="7" fill="#5d7a4f"/><circle cx="40" cy="13" r="6" fill="#4f6b45"/><circle cx="54" cy="16" r="5" fill="#5d7a4f"/><rect x="9" y="19" width="2" height="11" fill="#6d4b31"/><rect x="23" y="16" width="2" height="14" fill="#6d4b31"/><rect x="39" y="18" width="2" height="12" fill="#6d4b31"/><rect x="53" y="20" width="2" height="10" fill="#6d4b31"/>',
    coast: '<rect x="0" y="26" width="64" height="5" fill="#79b7d8" opacity=".8"/><rect x="0" y="31" width="64" height="9" fill="#d9c9a3"/><rect x="12" y="12" width="2" height="18" fill="#7d6544"/><path d="M13 12c4-3 8-3 10 0c-4-1-7 0-10 0z" fill="#5d7a4f"/><path d="M13 12c-4-3-8-3-10 0c4-1 7 0 10 0z" fill="#5d7a4f"/>',
    mountain: '<path d="M0 30 16 10l12 20z" fill="#7c8489"/><path d="M18 30 34 6l16 24z" fill="#8d9499"/><path d="M30 30 46 12l14 18z" fill="#6f777c"/><path d="M30 6h8l-4 6z" fill="#eef1f6"/>',
    desert: '<path d="M0 30c10-6 22-6 32 0s22 6 32 0v10H0z" fill="#d6c39a"/><circle cx="48" cy="10" r="5" fill="#f1dca4"/><path d="M10 30c2-4 4-6 8-6s6 3 7 6z" fill="#6d8a5e"/><rect x="17" y="28" width="2" height="4" fill="#6d8a5e"/>',
    industrial_zone: '<rect x="6" y="16" width="18" height="14" fill="#8a949c"/><path d="M6 16 15 9l9 7z" fill="#747e86"/><rect x="30" y="20" width="12" height="10" fill="#95a0a7"/><rect x="46" y="10" width="3" height="20" fill="#6d767d"/><circle cx="47.5" cy="10" r="2.4" fill="#c9b98f"/>',
    open: '<path d="M0 30c8-4 16-4 24 0s16 4 24 0 10-3 16 0v10H0z" fill="#7d9a63"/><rect x="12" y="20" width="2" height="12" fill="#6d4b31"/><circle cx="13" cy="17" r="5" fill="#5d7a4f"/><path d="M0 30h64" stroke="#8aa771" stroke-width="1"/>'
  }
  return `<svg viewBox="0 0 64 40" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="${skyBottom}"/></linearGradient></defs><rect width="64" height="${groundY}" fill="url(#${id})"/>${props[key] || props.open}<rect x="0" y="${groundY}" width="64" height="${40 - groundY}" fill="${ground}"/></svg>`
}

function stepBarHtml() {
  return `<ol class="c3d-steps" data-steps>${STEPS.map(([k, t], i) => `<li><button type="button" data-step="${k}"><b>${faNumber(i + 1)}</b>${esc(t)}</button></li>`).join('')}</ol>`
}

function shellHtml(user, role) {
  const isAdmin = role === 'admin' || role === 'super_admin'
  return `<div class="c3d-hero">
      <div>
        <span class="c3d-eyebrow">برآورد پروژه · تجربهٔ تعاملی سه‌بعدی</span>
        <h2>برآورد پروژهٔ ساختمانی روی مدل سه‌بعدی</h2>
        <p class="c3d-intro">نوع پروژه را انتخاب کنید، ابعاد و طبقات را بسازید، نما و متریال را عوض کنید و ساختمان را در محیط دلخواه از همهٔ زوایا ببینید؛ برآورد مصالح و تناژ هم بر اساس قیمت واقعی بازار محاسبه می‌شود.</p>
      </div>
      <div class="c3d-badges">
        <span class="c3d-badge">۸ نوع پروژه</span>
        <span class="c3d-badge">۱۰ سبک نما</span>
        <span class="c3d-badge">۸ محیط</span>
        <span class="c3d-badge c3d-badge--mute">برآورد، نه محاسبهٔ مهندسی قطعی</span>
      </div>
    </div>
    <p class="c3d-topnote">مدل سه‌بعدی نمایشی و تقریبی است و نقشهٔ معماری یا سازه نیست. نما و محیط روی برآورد مصالح اثر ندارند. خروجی ابزار تخمین اولیهٔ خرید است، نه تعهد فروش؛ اقلام نهایی پس از بررسی کارشناس و استعلام قیمت قطعی می‌شوند.</p>
    ${stepBarHtml()}
    <div class="c3d-layout">
      <div class="c3d-stage" id="c3dStep-inspect">
        <div class="c3d-canvas-host" id="c3dCanvasHost"></div>
        <div class="c3d-stage-tools">
          <div class="c3d-group" data-views>
            <button type="button" data-view="corner" aria-pressed="true">گوشه</button>
            <button type="button" data-view="front" aria-pressed="false">روبرو</button>
            <button type="button" data-view="side" aria-pressed="false">کنار</button>
            <button type="button" data-view="back" aria-pressed="false">پشت</button>
            <button type="button" data-view="aerial" aria-pressed="false">هوایی</button>
            <button type="button" data-view="close" aria-pressed="false">نمای نزدیک</button>
          </div>
          <div class="c3d-group">
            <button type="button" data-act="night" aria-pressed="false">شب</button>
            <button type="button" data-act="rotate" aria-pressed="false">چرخش خودکار</button>
            <button type="button" data-act="sound" aria-pressed="false">صدا: خاموش</button>
          </div>
          <div class="c3d-group">
            <button type="button" data-act="shot">ذخیرهٔ تصویر</button>
            <button type="button" data-act="fullscreen" aria-pressed="false">تمام‌صفحه</button>
            <button type="button" data-act="reset-view">بازنشانی نما</button>
          </div>
        </div>
        <div class="c3d-pick" id="c3dPick" hidden></div>
        <div class="c3d-stage-hint">کشیدن = چرخش · چرخ ماوس/دوانگشتی = زوم · کلیک روی ساختمان = جزئیات</div>
      </div>
      <div class="c3d-form">
        <div id="c3dStep-type" data-panel="type">
          <p class="c3d-subhead">نوع پروژه</p>
          <div class="c3d-typegrid">${PROJECT_TYPES.map(([k, t, d]) => `<button type="button" data-type="${k}">${typeThumb(k)}${esc(t)}<small>${esc(d)}</small></button>`).join('')}</div>
        </div>
        <div id="c3dStep-personalize" data-panel="personalize" hidden>
          <p class="c3d-subhead">ابعاد، طبقات و سازه</p>
          <div class="c3d-row">
            <div class="c3d-field">
              <label for="c3dFloors">تعداد طبقات</label>
              <div class="c3d-stepper">
                <button type="button" data-act="floors-dec" aria-label="کاهش طبقه">−</button>
                <input id="c3dFloors" type="number" min="1" max="40" step="1" value="2" inputmode="numeric">
                <button type="button" data-act="floors-inc" aria-label="افزایش طبقه">+</button>
              </div>
            </div>
            <div class="c3d-field">
              <label for="c3dBuildings">تعداد ساختمان</label>
              <div class="c3d-stepper">
                <button type="button" data-act="buildings-dec" aria-label="کاهش ساختمان">−</button>
                <input id="c3dBuildings" type="number" min="1" max="20" step="1" value="1" inputmode="numeric">
                <button type="button" data-act="buildings-inc" aria-label="افزایش ساختمان">+</button>
              </div>
            </div>
          </div>
          <div class="c3d-row" style="margin-top:.6rem">
            <div class="c3d-field">
              <label for="c3dFloorHeight">ارتفاع هر طبقه (متر)</label>
              <input id="c3dFloorHeight" type="number" min="2.4" max="8" step="0.1" value="3.2" inputmode="decimal">
            </div>
          </div>
          <div class="c3d-field" id="c3dUnitsWrap" hidden style="margin-top:.6rem">
            <label for="c3dUnits">تعداد واحد (اختیاری)</label>
            <input id="c3dUnits" type="number" min="0" max="5000" step="1" placeholder="مثلاً ۱۲" inputmode="numeric">
            <p class="c3d-hint">تعداد واحد برای مشخصات پروژه ثبت می‌شود؛ فضای داخلی واحدها در مدل ترسیم نمی‌شود.</p>
          </div>
          <p class="c3d-hint">ارتفاع طبقه در مدل سه‌بعدی اعمال می‌شود؛ برآورد مصالح بر پایهٔ مساحت زیربنا است و با ارتفاع تغییر نمی‌کند.</p>
          <div class="c3d-field" style="margin-top:.6rem">
            <label>نوع سازه</label>
            <div class="c3d-chips">${STRUCTURES.map(([v, t]) => `<label><input type="radio" name="c3dStructure" value="${v}" ${v === 'steel' ? 'checked' : ''}>${esc(t)}</label>`).join('')}</div>
          </div>
          <div class="c3d-field" style="margin-top:.6rem">
            <label>روش ورود ابعاد</label>
            <div class="c3d-chips">
              <label><input type="radio" name="c3dMode" value="dims" checked>طول و عرض</label>
              <label><input type="radio" name="c3dMode" value="area">مساحت هر طبقه</label>
            </div>
          </div>
          <div class="c3d-dims" data-mode="dims" style="margin-top:.6rem">
            <label>طول (متر)<input id="c3dLength" type="number" min="3" max="300" step="0.5" value="18" inputmode="decimal"></label>
            <label>عرض (متر)<input id="c3dWidth" type="number" min="3" max="300" step="0.5" value="12" inputmode="decimal"></label>
          </div>
          <div class="c3d-dims" data-mode="area" hidden>
            <label>مساحت هر طبقه (مترمربع)<input id="c3dArea" type="number" min="20" max="50000" step="1" value="220" inputmode="decimal"></label>
          </div>
        </div>
        <div id="c3dStep-facade" data-panel="facade" hidden>
          <p class="c3d-subhead">نما و متریال</p>
          <div class="c3d-facadegrid">${FACADES.map(([k, t]) => `<button type="button" data-facade="${k}">${facadeThumb(k)}${esc(t)}</button>`).join('')}</div>
          <div class="c3d-mix" data-mix hidden>
            ${[0, 1, 2].map(i => `<label>متریال بخش ${faNumber(i + 1)}<select data-mix-slot="${i}">${MIX_KEYS.map(k => `<option value="${k}">${esc(FACADE_FA[k])}</option>`).join('')}</select></label>`).join('')}
          </div>
        </div>
        <div id="c3dStep-env" data-panel="env" hidden>
          <p class="c3d-subhead">محیط پروژه</p>
          <div class="c3d-envgrid">${ENVS.map(([k, t]) => `<button type="button" data-env="${k}">${envThumb(k)}${esc(t)}</button>`).join('')}</div>
        </div>
        <div data-panel="inspect" hidden>
          <p class="c3d-subhead">بررسی ساختمان</p>
          <p class="c3d-hint">با کشیدن روی تصویر بچرخانید و با ابزارهای روی تصویر، زاویه، روز و شب یا چرخش خودکار را تغییر دهید. برای جابه‌جایی از دکمهٔ راست ماوس یا حرکت دو انگشت استفاده کنید.</p>
        </div>
        <div data-panel="output" hidden>
          <p class="c3d-subhead">خروجی و استعلام</p>
          <p class="c3d-hint">برآورد اولیه در پایین صفحه نمایش داده می‌شود. پس از بررسی می‌توانید با ورود به حساب، طرح را ذخیره و استعلام ارسال کنید.</p>
          <button type="button" class="secondary-button" data-act="finish">رفتن به خروجی</button>
        </div>
        <p class="c3d-status" id="c3dStatus">در حال محاسبه…</p>
        <div style="display:flex;flex-wrap:wrap;gap:.5rem">
          <button type="button" class="secondary-button" data-act="prev-step">مرحلهٔ قبل</button>
          <button type="button" class="primary-button" data-act="next-step">مرحلهٔ بعد</button>
          <button type="button" class="secondary-button" data-act="recalc">محاسبهٔ دوباره</button>
        </div>
      </div>
    </div>
    <div id="c3dStep-output"></div>
    <div id="c3dResult"></div>
    <div id="c3dSave"></div>
    <div id="c3dMine"></div>
    ${isAdmin ? '<div id="c3dAdmin"></div>' : ''}
    ${user ? '' : '<div class="c3d-card" data-guest-note><p class="c3d-hint" style="margin:0">برای ذخیرهٔ برآورد، بارگذاری پلان و ارسال استعلام به کارشناس، ابتدا وارد حساب شوید.</p></div>'}`
}

export function mountCalc3d(db, user, profile, el, role, { toast } = {}) {
  ensureStyles()
  const state = {
    projectType: 'villa',
    floors: 2,
    buildings: 1,
    units: '',
    structure: 'steel',
    facade: 'stone',
    facadeMix: ['stone', 'wood', 'glass_concrete'],
    environment: 'forest',
    mode: 'dims',
    length: 18,
    width: 12,
    area: 220,
    estimate: null,
    error: null,
    busy: false,
    saved: null,
    planFile: null,
    mine: [],
    coeffs: null,
    sound: false,
    night: false,
    step: 0,
    timer: 0,
    revision: 0,
    requestSerial: 0,
    disposed: false
  }

  el.innerHTML = `<section class="c3d-page" dir="rtl">${shellHtml(user, role)}</section>`
  const q = sel => el.querySelector(sel)
  const resultBox = q('#c3dResult')
  const saveBox = q('#c3dSave')
  const mineBox = q('#c3dMine')
  const adminBox = q('#c3dAdmin')
  const statusEl = q('#c3dStatus')
  const pickEl = q('#c3dPick')
  const host = q('#c3dCanvasHost')
  const mixBox = q('[data-mix]')
  const viewerButtons = el.querySelectorAll('.c3d-stage-tools button')
  viewerButtons.forEach(button => { button.disabled = true })
  const fullscreenButton = q('[data-act="fullscreen"]')
  fullscreenButton.hidden = !document.fullscreenEnabled || !q('#c3dStep-inspect').requestFullscreen
  const onFullscreenChange = () => {
    const isFull = document.fullscreenElement === q('#c3dStep-inspect')
    fullscreenButton.setAttribute('aria-pressed', String(isFull))
    fullscreenButton.textContent = isFull ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'
  }
  document.addEventListener('fullscreenchange', onFullscreenChange)

  let viewer = null

  const typeMaxFloors = () => TYPE_FLOORS_MAX[state.projectType] || 40

  const readInputs = () => {
    const unitsWrap = q('#c3dUnitsWrap')
    const unitsRaw = q('#c3dUnits')?.value
    const inputs = {
      floors: Number(q('#c3dFloors')?.value || 0),
      structure: q('input[name="c3dStructure"]:checked')?.value || 'steel',
      project: PROJECT_OF[state.projectType] || 'residential',
      project_type: state.projectType,
      buildings: clamp(Math.round(Number(q('#c3dBuildings')?.value || 1)), 1, 20),
      floor_height: Number(q('#c3dFloorHeight')?.value || 0),
      facade: state.facade,
      environment: state.environment,
      mode: q('input[name="c3dMode"]:checked')?.value || 'dims',
      length: Number(q('#c3dLength')?.value || 0),
      width: Number(q('#c3dWidth')?.value || 0),
      area: Number(q('#c3dArea')?.value || 0)
    }
    if (state.facade === 'custom') inputs.facade_mix = state.facadeMix.slice()
    if (unitsWrap && !unitsWrap.hidden && unitsRaw !== '') inputs.units = Number(unitsRaw)
    return inputs
  }

  const viewerConfig = () => {
    const i = readInputs()
    const floors = clamp(Math.round(i.floors || TYPE_DEF[state.projectType].floors), 1, typeMaxFloors())
    const length = clamp(i.mode === 'area' ? Math.sqrt(Math.max(20, i.area || 220) * 1.5) : i.length || 18, 3, 300)
    const width = clamp(i.mode === 'area' ? Math.max(20, i.area || 220) / length : i.width || 12, 3, 300)
    return {
      floors,
      structure: i.structure,
      projectType: state.projectType,
      buildings: i.buildings,
      floorHeight: clamp(i.floor_height || 3.2, 2.4, 8),
      length: Number(length.toFixed(2)),
      width: Number(width.toFixed(2)),
      facade: state.facade,
      facadeMix: state.facade === 'custom' ? state.facadeMix.slice() : null,
      environment: state.environment
    }
  }

  const syncViewer = () => {
    viewer?.update(viewerConfig())
    pickEl.hidden = true
  }

  const setStep = n => {
    state.step = clamp(n, 0, STEPS.length - 1)
    el.querySelectorAll('[data-panel]').forEach(panel => { panel.hidden = panel.dataset.panel !== STEPS[state.step][0] })
    q('[data-act="prev-step"]').disabled = state.step === 0
    q('[data-act="next-step"]').disabled = state.step === STEPS.length - 1
    el.querySelectorAll('[data-step]').forEach((b, i) => {
      b.classList.toggle('is-on', i === state.step)
      b.classList.toggle('is-done', i < state.step)
      if (i === state.step) b.setAttribute('aria-current', 'step')
      else b.removeAttribute('aria-current')
    })
  }

  const mark = (selector, value) => {
    el.querySelectorAll(selector).forEach(b => {
      const key = b.dataset.type || b.dataset.facade || b.dataset.env
      b.classList.toggle('is-on', key === value)
      b.setAttribute('aria-pressed', String(key === value))
    })
  }

  const applyTypeDefaults = () => {
    const d = TYPE_DEF[state.projectType]
    state.floors = d.floors
    state.buildings = d.buildings
    state.length = d.length
    state.width = d.width
    state.area = d.area
    q('#c3dFloors').value = d.floors
    q('#c3dBuildings').value = d.buildings
    q('#c3dFloorHeight').value = 3.2
    q('#c3dLength').value = d.length
    q('#c3dWidth').value = d.width
    q('#c3dArea').value = d.area
    q('#c3dFloors').max = typeMaxFloors()
    q('#c3dUnitsWrap').hidden = !['villa', 'tower', 'complex', 'lowrise'].includes(state.projectType)
    if (q('#c3dUnitsWrap').hidden) q('#c3dUnits').value = ''
  }

  function showPick(info) {
    let detail = 'برای نمایش سهم مصالح، برآورد معتبر لازم است.'
    if (state.estimate) {
      const floors = Number(state.estimate.area?.floors || 1)
      const area = Number(state.estimate.area?.total || 0) / Math.max(1, Number(state.estimate.area?.buildings || 1)) / floors
      const tons = Number(state.estimate.tonnage || 0) / Math.max(1, Number(state.estimate.area?.buildings || 1)) / floors
      detail = `مساحت حدود ${num(area)} مترمربع · سهم تقریبی فولاد ${num(tons)} تن`
    }
    pickEl.innerHTML = `<b>${esc(TYPE_FA[state.projectType] || 'ساختمان')} · ساختمان ${faNumber(info.building)} · طبقهٔ ${faNumber(info.floor)}</b><span>${detail}</span>`
    pickEl.hidden = false
    clearTimeout(pickEl._timer)
    pickEl._timer = setTimeout(() => { pickEl.hidden = true }, 6000)
  }

  function paintResult() {
    if (state.error) {
      resultBox.innerHTML = `<div class="c3d-card"><p class="c3d-empty">${esc(state.error)}</p></div>`
      return
    }
    const d = state.estimate
    if (!d) {
      resultBox.innerHTML = `<div class="c3d-card"><p class="c3d-empty">برای برآورد، تعداد طبقات و ابعاد را وارد کنید.</p></div>`
      return
    }
    const cost = d.cost || {}
    const lines = cost.lines || []
    const costHtml = cost.available
      ? `<div style="overflow-x:auto"><table class="c3d-table">
          <thead><tr><th>قلم</th><th>تناژ</th><th>قیمت هر تن</th><th>مبلغ</th><th>مبنای قیمت</th></tr></thead>
          <tbody>${lines.map(line => `<tr>
            <td>${esc(line.name)}</td>
            <td>${num(line.qty_ton)} تن</td>
            <td>${num(line.price_per_ton, 0)} ریال</td>
            <td>${num(line.amount, 0)} ریال</td>
            <td><small>${faNumber(line.products)} محصول · ${esc(faDate(line.last_price_at))}</small></td>
          </tr>`).join('')}</tbody></table></div>
          <div class="c3d-total"><span>جمع اقلام دارای قیمت بازار${cost.complete ? '' : ' (ناقص)'}</span><b>${num(cost.total, 0)} ریال</b></div>
          ${cost.complete ? '' : '<p class="c3d-hint">برای بخشی از اقلام فولادی هنوز قیمت بازار ثبت نشده است؛ این جمع فقط اقلام دارای قیمت را شامل می‌شود و برای رقم نهایی باید استعلام ثبت شود.</p>'}
          <p class="c3d-hint">${esc(cost.basis || '')}</p>`
      : '<p class="c3d-empty">هنوز قیمت بازار برای اقلام فولادی ثبت نشده است؛ برای دریافت قیمت واقعی، استعلام ثبت کنید.</p>'

    const products = d.products || []
    const productsHtml = products.length
      ? `<div class="c3d-products">${products.map(p => `<div class="c3d-product">
          <span><b>${esc(p.name)}</b><small>${esc(unitLabel(p.unit))}${p.vendor ? ` · ${esc(p.vendor)}` : ''}${p.city ? ` · ${esc(p.city)}` : ''}</small></span>
          <span class="c3d-price">${p.price ? `${num(p.price, 0)} ${esc(p.currency === 'IRR' ? 'ریال' : p.currency || '')}` : 'بدون قیمت'}</span>
        </div>`).join('')}</div>
        <button type="button" class="secondary-button" data-act="market" style="margin-top:.6rem">دیدن محصولات بازار</button>`
      : '<p class="c3d-empty">محصول فعالی با قیمت ثبت‌شده در بازار پیدا نشد؛ پس از ثبت محصولات فروشندگان، پیشنهادها اینجا نمایش داده می‌شوند.</p>'

    const materials = (d.materials || []).map(m => `<tr><td>${esc(m.name)}</td><td>${num(m.qty, m.unit === 'm3' || m.unit === 'm2' ? 1 : 2)}</td><td>${esc(unitLabel(m.unit))}</td></tr>`).join('')
    const buildings = Number(d.buildings || 1)
    const facadeFa = d.facade === 'custom' ? `ترکیب ${state.facadeMix.map(k => FACADE_FA[k]).join(' + ')}` : (FACADE_FA[d.facade] || '—')

    resultBox.innerHTML = `
      <div class="c3d-stats">
        <div class="c3d-stat"><b>${esc(TYPE_FA[d.project_type] || TYPE_FA[state.projectType] || 'ساختمان')}</b><span>نوع پروژه</span></div>
        <div class="c3d-stat"><b>${num(d.area?.total, 1)}</b><span>مترمربع زیربنا</span></div>
        <div class="c3d-stat"><b>${faNumber(d.area?.floors)}${buildings > 1 ? ` × ${faNumber(buildings)}` : ''}</b><span>طبقه${buildings > 1 ? ' در هر ساختمان' : ''}</span></div>
        ${d.inputs?.floor_height ? `<div class="c3d-stat"><b>${num(d.inputs.floor_height, 1)}</b><span>متر ارتفاع طبقه</span></div>` : ''}
        <div class="c3d-stat"><b>${num(d.tonnage)}</b><span>تن فولاد (برآورد)</span></div>
        <div class="c3d-stat"><b>${esc(facadeFa)}</b><span>نما · ${esc(ENV_FA[d.environment] || '—')}</span></div>
        <div class="c3d-stat"><b>${esc(STRUCT_FA[d.structure] || d.structure)}</b><span>${d.units ? `${faNumber(d.units)} واحد` : 'نوع سازه'}</span></div>
      </div>
      <div class="c3d-grid2">
        <div class="c3d-card"><h3>تخمین مصالح <span class="c3d-badge c3d-badge--mute">نسخهٔ ضرایب ${faNumber(d.coefficients_version || 1)}</span></h3>
          <div style="overflow-x:auto"><table class="c3d-table"><thead><tr><th>مصالح</th><th>مقدار</th><th>واحد</th></tr></thead><tbody>${materials}</tbody></table></div>
          ${d.finish_note ? `<p class="c3d-hint">${esc(d.finish_note)}</p>` : ''}
        </div>
        <div class="c3d-card"><h3>تخمین هزینهٔ اقلام فولادی</h3>${costHtml}</div>
      </div>
      <div class="c3d-card"><h3>محصولات پیشنهادی متالینو</h3>${productsHtml}</div>
      <div class="c3d-card"><h3>نیازمند بررسی کارشناس</h3>
        <ol class="c3d-review">${(d.review_items || []).map(x => `<li>${esc(x)}</li>`).join('')}</ol>
        <p class="c3d-hint">${esc(d.plan_analysis?.reason || 'تحلیل خودکار پلان در این نسخه فعال نیست.')} ${state.planFile ? `فایل انتخاب‌شده: ${esc(state.planFile.name)}` : ''}</p>
      </div>
      <p class="c3d-hint" style="margin:0 0 .9rem">${esc(d.disclaimer || '')}</p>`
  }

  function paintSave() {
    if (!user) { saveBox.innerHTML = ''; return }
    const saved = state.saved
    const savedHtml = saved
      ? `<div class="c3d-ok">برآورد «${esc(saved.project_name)}» ذخیره شد · ${esc(faDate(saved.created_at))}${saved.has_plan ? ' · پلان پیوست شد' : ''}</div>
         <form data-form="inquiry" class="c3d-saveform" style="margin-top:.7rem">
           <label>نام و نام خانوادگی<input name="full_name" value="${esc(profile?.full_name || '')}" maxlength="120" required></label>
           <label>شماره تماس<input name="phone" value="${esc(profile?.phone || '')}" inputmode="tel" required placeholder="۰۹۱۲…"></label>
           <label>شهر<input name="city" maxlength="80" placeholder="اختیاری"></label>
           <label>یادداشت برای کارشناس<textarea name="note" maxlength="500" rows="2" placeholder="مثلاً زمان تحویل، محدودیت محل یا اولویت نما"></textarea></label>
           <button type="submit" class="primary-button">ارسال استعلام به تیم فروش</button>
           <p class="c3d-hint" style="margin:0">با ارسال، مشخصات پروژه برای کارشناس فروش ثبت می‌شود. برآورد در زمان ارسال با ضرایب و قیمت‌های همان زمان دوباره محاسبه می‌شود و ممکن است با برآورد ذخیره‌شده متفاوت باشد؛ این مبلغ قیمت قطعی نیست.</p>
         </form>`
      : ''
    saveBox.innerHTML = `<div class="c3d-card"><h3>ذخیره و ارسال استعلام <span class="c3d-badge c3d-badge--mute">${user ? 'حساب شما' : 'نیازمند ورود'}</span></h3>
      ${savedHtml}
      ${saved ? '' : `<div class="c3d-saveform">
        <label>نام پروژه<input id="c3dName" maxlength="120" placeholder="مثلاً ${esc(TYPE_FA[state.projectType] || 'پروژهٔ من')}"></label>
        <label>بارگذاری پلان (اختیاری · PDF یا تصویر تا ۱۰ مگابایت)<input id="c3dPlan" type="file" accept="application/pdf,image/jpeg,image/png,image/webp"></label>
        <button type="button" class="primary-button" data-act="save">ذخیرهٔ برآورد${state.planFile ? ' و پیوست پلان' : ''}</button>
        <p class="c3d-hint" style="margin:0">فایل پلان در فضای خصوصی ذخیره می‌شود و فقط شما و مدیران به آن دسترسی دارند.</p>
      </div>`}
    </div>`
  }

  function paintMine() {
    if (!user) { mineBox.innerHTML = ''; return }
    const rows = state.mine || []
    mineBox.innerHTML = `<div class="c3d-card"><h3>برآوردهای من <span class="c3d-badge c3d-badge--mute">${faNumber(rows.length)}</span></h3>
      ${rows.length ? `<div class="c3d-mine">${rows.map(r => `<div class="c3d-mine-row">
        <span><b>${esc(r.project_name || 'برآورد')}</b><small>${esc(faDate(r.created_at))} · ${esc(STRUCT_FA[r.structure] || '—')} · ${faNumber(r.floors)} طبقه${r.has_plan ? ' · دارای پلان' : ''}</small></span>
        <span style="display:flex;gap:.4rem;align-items:center"><span class="c3d-tag ${r.status === 'converted' ? 'c3d-tag--ok' : ''}">${esc(STATUS_FA[r.status] || r.status)}</span><b>${num(r.tonnage)} تن</b></span>
      </div>`).join('')}</div>` : '<p class="c3d-empty">هنوز برآوردی ذخیره نکرده‌اید.</p>'}
    </div>`
  }

  function paintAdmin() {
    if (!adminBox) return
    const c = state.coeffs
    if (!c) { adminBox.innerHTML = ''; return }
    const co = c.coefficients || {}
    const fields = []
    for (const s of ['steel', 'concrete', 'mixed']) {
      for (const [key, label] of ADMIN_FIELDS) {
        fields.push(`<label>${esc(STRUCT_FA[s])} · ${esc(label)}<input type="number" step="0.01" min="0" data-coeff="${s}.${key}" value="${esc(co[s]?.[key] ?? 0)}"></label>`)
      }
    }
    for (const p of ['residential', 'commercial', 'industrial', 'infrastructure']) {
      fields.push(`<label>ضریب ${esc(PROJECT_FA[p])}<input type="number" step="0.01" min="0.5" max="2" data-coeff="project_factors.${p}" value="${esc(co.project_factors?.[p] ?? 1)}"></label>`)
    }
    if (co.project_types) {
      for (const [k, t] of PROJECT_TYPES) {
        fields.push(`<label>ضریب ${esc(t)}<input type="number" step="0.01" min="0.5" max="2" data-coeff="project_types.${k}" value="${esc(co.project_types[k])}"></label>`)
      }
    }
    fields.push(`<label>درصد پرت<input type="number" step="0.5" min="0" max="20" data-coeff="waste_percent" value="${esc(co.waste_percent ?? 0)}"></label>`)
    adminBox.innerHTML = `<div class="c3d-card"><details class="c3d-admin">
      <summary>ضرایب محاسبه (مدیر) · نسخهٔ ${faNumber(c.version || 1)}${c.updated_by ? ` · ${esc(c.updated_by)}` : ''}</summary>
      <div class="c3d-coeff-grid">${fields.join('')}</div>
      <div class="c3d-coeff-actions">
        <label style="flex:1">یادداشت تغییر<input id="c3dCoeffNote" maxlength="300" placeholder="مثلاً به‌روزرسانی بر پایهٔ نقشهٔ جدید"></label>
        <button type="button" class="primary-button" data-act="coeffs-save">ذخیرهٔ نسخهٔ جدید</button>
      </div>
      <p class="c3d-hint" style="margin:.7rem 0 0">هر ذخیره یک نسخهٔ جدید می‌سازد و نسخهٔ قبلی غیرفعال می‌شود؛ رکورد تغییر در ممیزی ثبت است.</p>
    </details></div>`
  }

  async function loadMine() {
    if (!user) return
    try {
      state.mine = await rpc(db, 'ls_calc3d_mine_065') || []
      paintMine()
    } catch (e) {
      mineBox.innerHTML = `<div class="c3d-card"><p class="c3d-empty">${esc(errText(e))}</p></div>`
    }
  }

  async function loadCoeffs() {
    if (!adminBox) return
    try {
      state.coeffs = await rpc(db, 'ls_calc3d_coeffs_view_065')
      paintAdmin()
    } catch (e) {
      adminBox.innerHTML = `<div class="c3d-card"><p class="c3d-empty">${esc(errText(e))}</p></div>`
    }
  }

  async function runEstimate() {
    if (state.disposed) return
    clearTimeout(state.timer)
    const revision = state.revision
    const serial = ++state.requestSerial
    const inputs = readInputs()
    state.busy = true
    statusEl.textContent = 'در حال محاسبهٔ برآورد…'
    try {
      const estimate = await rpc(db, 'ls_calc3d_estimate_065', { p_input: inputs })
      if (state.disposed || revision !== state.revision || serial !== state.requestSerial) return
      if (estimate?.inputs?.project_type !== inputs.project_type ||
          estimate?.inputs?.buildings !== inputs.buildings ||
          estimate?.inputs?.facade !== inputs.facade ||
          estimate?.inputs?.environment !== inputs.environment ||
          estimate?.inputs?.floor_height !== inputs.floor_height ||
          (inputs.facade === 'custom' && JSON.stringify(estimate?.inputs?.facade_mix) !== JSON.stringify(inputs.facade_mix))) {
        throw new Error('نسخهٔ سرور هنوز از مشخصات طراحی جدید پشتیبانی نمی‌کند؛ برآورد و ذخیره تا به‌روزرسانی سرور در دسترس نیست.')
      }
      state.estimate = estimate
      state.error = null
      statusEl.textContent = `برآورد ${STRUCT_FA[estimate.structure] || ''} برای ${TYPE_FA[estimate.project_type] || ''} محاسبه شد · ضرایب نسخهٔ ${faNumber(estimate.coefficients_version || 1)}`
    } catch (e) {
      if (state.disposed || revision !== state.revision || serial !== state.requestSerial) return
      state.estimate = null
      state.error = errText(e)
      statusEl.textContent = state.error
    } finally {
      if (!state.disposed && revision === state.revision && serial === state.requestSerial) {
        state.busy = false
        paintResult()
      }
    }
  }

  const scheduleEstimate = () => {
    clearTimeout(state.timer)
    state.revision++
    state.estimate = null
    state.error = null
    state.busy = false
    if (state.saved) {
      state.saved = null
      paintSave()
      toast?.('مشخصات تغییر کرد؛ برای ارسال استعلام، طرح جدید را دوباره ذخیره کنید.', 'warning')
    }
    statusEl.textContent = 'در انتظار محاسبهٔ مشخصات جدید…'
    paintResult()
    state.timer = setTimeout(runEstimate, 450)
  }

  async function saveEstimate() {
    if (!user) return toast?.('برای ذخیرهٔ برآورد ابتدا وارد حساب شوید.', 'warning')
    if (!state.estimate || state.busy || state.error) return toast?.('ابتدا برآورد مشخصات فعلی را محاسبه کنید.', 'warning')
    const inputSnapshot = readInputs()
    const revision = state.revision
    const projectName = q('#c3dName')?.value || null
    const btn = saveBox.querySelector('[data-act="save"]')
    if (btn) { btn.disabled = true; btn.textContent = 'در حال ذخیره…' }
    try {
      let planPath = null
      const fileInput = q('#c3dPlan')
      const file = fileInput?.files?.[0] || null
      state.planFile = file
      if (file) {
        const ext = EXT[file.type]
        if (!ext) throw new Error('فقط فایل PDF یا تصویر JPG/PNG/WEBP قابل بارگذاری است.')
        if (file.size > 10 * 1024 * 1024) throw new Error('حجم فایل پلان باید کمتر از ۱۰ مگابایت باشد.')
        planPath = `${user.id}/calc-plan-${rand()}.${ext}`
        const { error } = await db.storage.from('sazeyar-docs').upload(planPath, file, { contentType: file.type, upsert: false })
        if (error) {
          planPath = null
          throw new Error(/row-level security|permission|policy/i.test(String(error.message)) ? 'اجازهٔ بارگذاری این فایل داده نشد.' : 'بارگذاری فایل پلان انجام نشد؛ دوباره تلاش کنید.')
        }
      }
      const saved = await rpc(db, 'ls_calc3d_save_065', {
        p_input: inputSnapshot,
        p_project_name: projectName,
        p_plan_path: planPath
      })
      if (state.disposed) return
      if (revision !== state.revision) {
        toast?.('طرح قبلی ذخیره شد؛ برای ارسال طرح تغییرکرده، آن را دوباره ذخیره کنید.', 'warning')
        if (btn) { btn.disabled = false; btn.textContent = 'ذخیرهٔ برآورد' }
      } else {
        state.saved = saved
        toast?.('برآورد ذخیره شد.')
        setStep(5)
        paintSave()
      }
      loadMine()
    } catch (e) {
      toast?.(errText(e), 'error')
      if (btn) { btn.disabled = false; btn.textContent = 'ذخیرهٔ برآورد' }
    }
  }

  async function sendInquiry(form) {
    if (!state.saved) return
    const savedId = state.saved.id
    const values = Object.fromEntries(new FormData(form))
    const btn = form.querySelector('button[type="submit"]')
    if (btn) { btn.disabled = true; btn.textContent = 'در حال ارسال…' }
    try {
      const out = await rpc(db, 'ls_calc3d_inquiry_065', {
        p_id: savedId,
        p_contact: { full_name: values.full_name, phone: values.phone, city: values.city, note: values.note }
      })
      if (state.disposed) return
      const leadBox = document.createElement('div')
      leadBox.className = 'c3d-ok'
      leadBox.style.marginBottom = '.7rem'
      leadBox.textContent = `استعلام ثبت شد و به کارشناس فروش ارجاع داده شد${out.updated ? ' (پروندهٔ باز شما به‌روزرسانی شد)' : ''}.`
      if (state.saved?.id === savedId) {
        state.saved = null
        paintSave()
      }
      saveBox.prepend(leadBox)
      toast?.('استعلام شما ثبت شد.')
      loadMine()
    } catch (e) {
      toast?.(errText(e), 'error')
      if (btn) { btn.disabled = false; btn.textContent = 'ارسال استعلام به تیم فروش' }
    }
  }

  async function saveCoeffs() {
    if (!adminBox) return
    const co = JSON.parse(JSON.stringify(state.coeffs?.coefficients || {}))
    adminBox.querySelectorAll('[data-coeff]').forEach(input => {
      const [a, b] = input.dataset.coeff.split('.')
      const v = Number(input.value)
      if (!Number.isFinite(v)) return
      if (b) { co[a] = co[a] || {}; co[a][b] = v }
      else co[a] = v
    })
    try {
      const out = await rpc(db, 'ls_calc3d_set_coeffs_065', { p_coeffs: co, p_note: adminBox.querySelector('#c3dCoeffNote')?.value || null })
      state.coeffs = { ...(state.coeffs || {}), version: out.version, coefficients: out.coefficients }
      toast?.(`نسخهٔ ${out.version} ضرایب ذخیره شد.`)
      paintAdmin()
      runEstimate()
    } catch (e) {
      toast?.(errText(e), 'error')
    }
  }

  function selectType(key) {
    if (!TYPE_FA[key]) return
    if (key === state.projectType) { setStep(1); return }
    state.projectType = key
    applyTypeDefaults()
    mark('[data-type]', key)
    if (key === 'villa' || key === 'lowrise') { state.facade = 'stone'; mark('[data-facade]', 'stone') }
    if (key === 'industrial' || key === 'factory' || key === 'warehouse') { state.facade = 'industrial'; mark('[data-facade]', 'industrial') }
    mixBox.hidden = state.facade !== 'custom'
    setStep(1)
    syncViewer()
    scheduleEstimate()
  }

  function selectFacade(key) {
    if (!FACADE_FA[key]) return
    state.facade = key
    mark('[data-facade]', key)
    mixBox.hidden = key !== 'custom'
    setStep(2)
    syncViewer()
    scheduleEstimate()
  }

  function selectEnv(key) {
    if (!ENV_FA[key]) return
    state.environment = key
    mark('[data-env]', key)
    setStep(3)
    syncViewer()
    scheduleEstimate()
  }

  const onInput = event => {
    const t = event.target
    if (t.matches('[data-coeff]')) return
    if (t.matches('#c3dFloors')) {
      const v = clamp(Math.round(Number(t.value) || 1), 1, typeMaxFloors())
      if (String(v) !== t.value) t.value = v
    }
    if (t.matches('#c3dBuildings')) {
      const v = clamp(Math.round(Number(t.value) || 1), 1, 20)
      if (String(v) !== t.value) t.value = v
    }
    if (t.matches('input[name="c3dMode"]')) {
      const mode = q('input[name="c3dMode"]:checked')?.value
      el.querySelectorAll('[data-mode]').forEach(box => { box.hidden = box.dataset.mode !== mode })
    }
    if (t.matches('[data-mix-slot]')) {
      state.facadeMix[Number(t.dataset.mixSlot)] = t.value
    }
    if (t.matches('input[name="c3dStructure"], #c3dFloors, #c3dBuildings, #c3dLength, #c3dWidth, #c3dArea, #c3dUnits, input[name="c3dMode"], [data-mix-slot]')) {
      setStep(t.matches('[data-mix-slot]') ? 2 : 1)
      syncViewer()
      scheduleEstimate()
    }
  }

  const onClick = event => {
    const typeBtn = event.target.closest('[data-type]')
    if (typeBtn) { selectType(typeBtn.dataset.type); return }
    const facadeBtn = event.target.closest('[data-facade]')
    if (facadeBtn) { selectFacade(facadeBtn.dataset.facade); return }
    const envBtn = event.target.closest('[data-env]')
    if (envBtn) { selectEnv(envBtn.dataset.env); return }
    const stepBtn = event.target.closest('[data-step]')
    if (stepBtn) {
      const idx = STEPS.findIndex(([k]) => k === stepBtn.dataset.step)
      setStep(idx)
      const target = el.querySelector(`#c3dStep-${stepBtn.dataset.step}`)
      target?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      return
    }
    const viewBtn = event.target.closest('[data-view]')
    if (viewBtn) {
      el.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b === viewBtn)))
      viewer?.setView(viewBtn.dataset.view)
      setStep(4)
      return
    }
    const btn = event.target.closest('[data-act]')
    if (!btn) return
    const act = btn.dataset.act
    if (act === 'floors-inc' || act === 'floors-dec') {
      const input = q('#c3dFloors')
      input.value = clamp((Number(input.value) || 1) + (act === 'floors-inc' ? 1 : -1), 1, typeMaxFloors())
      setStep(1)
      syncViewer()
      scheduleEstimate()
    } else if (act === 'buildings-inc' || act === 'buildings-dec') {
      const input = q('#c3dBuildings')
      input.value = clamp((Number(input.value) || 1) + (act === 'buildings-inc' ? 1 : -1), 1, 20)
      setStep(1)
      syncViewer()
      scheduleEstimate()
    } else if (act === 'prev-step') {
      setStep(state.step - 1)
    } else if (act === 'next-step') {
      setStep(state.step + 1)
    } else if (act === 'recalc') {
      runEstimate()
    } else if (act === 'finish') {
      setStep(5)
      q('#c3dStep-output')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else if (act === 'night') {
      state.night = !state.night
      viewer?.setNight(state.night)
      btn.setAttribute('aria-pressed', String(state.night))
      btn.textContent = state.night ? 'روز' : 'شب'
    } else if (act === 'rotate') {
      if (!viewer) return toast?.('نمایش سه‌بعدی در دسترس نیست.', 'warning')
      const on = viewer.setAutoRotate(btn.getAttribute('aria-pressed') !== 'true')
      btn.setAttribute('aria-pressed', String(on))
    } else if (act === 'shot') {
      const url = viewer?.capture()
      if (!url) return toast?.('گرفتن تصویر ممکن نشد؛ نمایش سه‌بعدی را دوباره امتحان کنید.', 'warning')
      const a = document.createElement('a')
      a.href = url
      a.download = `metalino-calc3d-${Date.now()}.png`
      a.click()
      toast?.('درخواست ذخیرهٔ تصویر ارسال شد.')
    } else if (act === 'fullscreen') {
      const stage = q('#c3dStep-inspect')
      const action = document.fullscreenElement === stage ? document.exitFullscreen() : stage.requestFullscreen()
      action.catch(() => toast?.('نمای تمام‌صفحه در این مرورگر در دسترس نیست.', 'warning'))
    } else if (act === 'reset-view') {
      viewer?.resetView()
      el.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === 'corner')))
    } else if (act === 'sound') {
      if (!viewer) return toast?.('نمایش سه‌بعدی در دسترس نیست.', 'warning')
      state.sound = viewer.setSound(!state.sound)
      btn.setAttribute('aria-pressed', String(state.sound))
      btn.textContent = `صدا: ${state.sound ? 'روشن' : 'خاموش'}`
    } else if (act === 'market') {
      window.app?.go?.('products')
    } else if (act === 'save') {
      saveEstimate()
    } else if (act === 'coeffs-save') {
      saveCoeffs()
    }
  }

  const onSubmit = event => {
    const form = event.target.closest('form[data-form="inquiry"]')
    if (!form) return
    event.preventDefault()
    sendInquiry(form)
  }

  el.addEventListener('input', onInput)
  el.addEventListener('change', onInput)
  el.addEventListener('click', onClick)
  el.addEventListener('submit', onSubmit)

  applyTypeDefaults()
  const hintEl = q('.c3d-stage-hint')
  if (hintEl && window.matchMedia('(pointer: coarse)').matches) {
    hintEl.textContent = 'کشیدن = چرخش · دو انگشت = زوم · لمس ساختمان = جزئیات'
  }
  el.querySelectorAll('[data-mix-slot]').forEach(select => { select.value = state.facadeMix[Number(select.dataset.mixSlot)] })
  mark('[data-type]', state.projectType)
  mark('[data-facade]', state.facade)
  mark('[data-env]', state.environment)
  setStep(0)

  ;(async () => {
    try {
      const { createBuildingViewer } = await import('./modules/calc3dViewer.js')
      if (state.disposed) return
      viewer = await createBuildingViewer(host, { onPick: showPick })
      if (state.disposed) { viewer.dispose(); viewer = null; return }
      viewer.update(viewerConfig())
      viewerButtons.forEach(button => { button.disabled = false })
    } catch {
      viewer?.dispose()
      viewer = null
      host.innerHTML = '<div class="c3d-fallback">نمایش سه‌بعدی روی این دستگاه بارگذاری نشد. برای مشاهدهٔ مدل، مرورگر به‌روز یا دستگاه دارای گرافیک را امتحان کنید.</div>'
    }
  })()

  paintSave()
  paintMine()
  runEstimate()
  if (user) loadMine()
  if (adminBox) loadCoeffs()

  return () => {
    state.disposed = true
    clearTimeout(state.timer)
    clearTimeout(pickEl._timer)
    document.removeEventListener('fullscreenchange', onFullscreenChange)
    el.removeEventListener('input', onInput)
    el.removeEventListener('change', onInput)
    el.removeEventListener('click', onClick)
    el.removeEventListener('submit', onSubmit)
    viewer?.dispose()
    viewer = null
  }
}
