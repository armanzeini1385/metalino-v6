// Interactive 3D project experience for the 3D calculator.
// Loaded lazily by calc3dPage so three.js stays out of the main bundle.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const FLOOR_H = 3.2
const FACADE_TILE_M = 12
const MAX_DIMENSION = 2000
const VIEWER_LIMITS = {
  low: { buildings: 32, floors: 120, floorInstances: 3840 },
  high: { buildings: 64, floors: 200, floorInstances: 8192 }
}
const STYLE_KEYS = ['concrete', 'glass_concrete', 'stone', 'brick', 'composite', 'wood', 'glass', 'classic', 'minimal', 'industrial']

const STYLE = {
  concrete: { wall: '#cdc8bc', win: '#31414b', frame: '#454440', rough: 0.92, metal: 0.04, mode: 'grid', glass: 0.3 },
  glass_concrete: { wall: '#b7b2a6', win: '#37505c', frame: '#343a3d', rough: 0.55, metal: 0.18, mode: 'band' },
  stone: { wall: '#a99a83', win: '#2c3a42', frame: '#5a4f3f', rough: 0.95, metal: 0.02, mode: 'stone' },
  brick: { wall: '#9b5f4b', win: '#2d3a40', frame: '#6c4a3a', rough: 0.95, metal: 0.02, mode: 'brick' },
  composite: { wall: '#8f9398', win: '#33434d', frame: '#2c3134', rough: 0.4, metal: 0.55, mode: 'panel' },
  wood: { wall: '#9c7a55', win: '#2c3e45', frame: '#5d4832', rough: 0.82, metal: 0.05, mode: 'slat' },
  glass: { wall: '#546b76', win: '#8fb0bf', frame: '#c9d3d6', rough: 0.08, metal: 0.6, mode: 'curtain', glass: 0.85 },
  classic: { wall: '#ded3bd', win: '#31414a', frame: '#8a7a5c', rough: 0.9, metal: 0.03, mode: 'arch' },
  minimal: { wall: '#d9d6cf', win: '#3a4a52', frame: '#6a6a66', rough: 0.86, metal: 0.05, mode: 'ribbon' },
  industrial: { wall: '#6e767c', win: '#2e3c42', frame: '#3d4448', rough: 0.7, metal: 0.4, mode: 'strip' }
}

const ENVS = {
  downtown: { sky: ['#a9c6dc', '#eef2ee'], night: ['#0a1526', '#1a2a44'], fog: '#ccd7dd', ground: 'asphalt', trees: 4, treeKind: 'round', kind: 'downtown' },
  urban: { sky: ['#b4d1de', '#f2eee0'], night: ['#0b1727', '#1d2d47'], fog: '#d5dcd6', ground: 'grass', trees: 22, treeKind: 'round', kind: 'urban' },
  forest: { sky: ['#a9c8d8', '#f2ebd7'], night: ['#08131c', '#17283a'], fog: '#c3d3cc', ground: 'grass', trees: 90, treeKind: 'mixed', kind: 'forest' },
  coast: { sky: ['#9fd1e6', '#f7edd9'], night: ['#081a2a', '#16334b'], fog: '#cfe3e6', ground: 'sand', trees: 10, treeKind: 'palm', kind: 'coast' },
  mountain: { sky: ['#a9c1d8', '#e9e5da'], night: ['#0a1520', '#1b2b3d'], fog: '#cdd5d6', ground: 'gravel', trees: 48, treeKind: 'conifer', kind: 'mountain' },
  desert: { sky: ['#f0c98d', '#f7e8cb'], night: ['#101326', '#2a2440'], fog: '#eed9ad', ground: 'sand', trees: 0, treeKind: 'none', kind: 'desert' },
  industrial_zone: { sky: ['#b7c3c9', '#e9e4d6'], night: ['#0c1420', '#1f2b3a'], fog: '#cfd4d2', ground: 'asphalt', trees: 4, treeKind: 'round', kind: 'industrial' },
  open: { sky: ['#b6d2df', '#eef0e5'], night: ['#0a1622', '#1c2c42'], fog: '#d6ddcf', ground: 'grass', trees: 9, treeKind: 'round', kind: 'open' }
}

// ------------------------------------------------------------------ deterministic helpers

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), 1 | t)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeTexture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function noise(ctx, w, h, n, alpha, size, rand) {
  for (let i = 0; i < n; i++) {
    const g = Math.floor(rand() * 80)
    ctx.fillStyle = `rgba(${g},${g},${g},${alpha})`
    ctx.fillRect(rand() * w, rand() * h, size, size)
  }
}

// one tile = one floor height, 12 m wide (4 window bays)
function drawFacadeTile(ctx, style, emissive, seed = 7) {
  const rand = rng(seed)
  const w = 512, h = 256
  const S = style
  ctx.clearRect(0, 0, w, h)
  if (emissive) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, w, h)
  } else {
    ctx.fillStyle = S.wall
    ctx.fillRect(0, 0, w, h)
    noise(ctx, w, h, 500, 0.035, 2, rand)
    if (S.mode === 'grid') {
      ctx.strokeStyle = 'rgba(0,0,0,.12)'
      ctx.lineWidth = 2
      for (let y = 40; y < h; y += 42) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
      ctx.strokeStyle = 'rgba(255,255,255,.14)'
      ctx.strokeRect(1, 1, w - 2, h - 2)
    } else if (S.mode === 'band') {
      ctx.fillStyle = shade(S.wall, -12)
      ctx.fillRect(0, h - 70, w, 70)
      ctx.fillStyle = 'rgba(0,0,0,.12)'
      ctx.fillRect(0, h - 72, w, 3)
    } else if (S.mode === 'stone') {
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 7; c++) {
          const bw = 512 / 7, bh = 64
          ctx.fillStyle = shade(S.wall, Math.floor(rand() * 22) - 11)
          ctx.fillRect(c * bw + 2, r * bh + 2, bw - 4, bh - 4)
        }
      }
      ctx.strokeStyle = 'rgba(250,246,236,.35)'
      ctx.lineWidth = 2
      for (let r = 0; r <= 4; r++) { ctx.beginPath(); ctx.moveTo(0, r * 64); ctx.lineTo(w, r * 64); ctx.stroke() }
    } else if (S.mode === 'brick') {
      const bh = 16
      for (let r = 0; r < h / bh; r++) {
        for (let c = -1; c < 12; c++) {
          ctx.fillStyle = shade(S.wall, Math.floor(rand() * 18) - 9)
          ctx.fillRect(c * 48 + (r % 2 ? 24 : 0) + 1, r * bh + 1, 46, bh - 2)
        }
      }
      ctx.strokeStyle = 'rgba(255,255,255,.16)'
      ctx.lineWidth = 1
      for (let r = 0; r < h / bh; r++) { ctx.beginPath(); ctx.moveTo(0, r * bh); ctx.lineTo(w, r * bh); ctx.stroke() }
    } else if (S.mode === 'panel') {
      ctx.fillStyle = shade(S.wall, 6)
      for (let c = 0; c < 4; c++) {
        ctx.fillRect(c * 128 + 3, 3, 122, h - 6)
        ctx.fillStyle = 'rgba(0,0,0,.18)'
        ctx.fillRect(c * 128, 0, 3, h)
        ctx.fillStyle = shade(S.wall, 6)
      }
    } else if (S.mode === 'slat') {
      for (let x = 0; x < w; x += 9) {
        ctx.fillStyle = shade(S.wall, x % 18 ? -6 : 5)
        ctx.fillRect(x, 0, 6, h)
      }
    } else if (S.mode === 'curtain') {
      ctx.fillStyle = S.frame
      ctx.fillRect(0, 0, w, h)
    } else if (S.mode === 'arch') {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = shade(S.wall, 5)
        ctx.fillRect(c * 128 + 2, 0, 16, h - 14)
        ctx.fillRect(c * 128 + 118, 0, 8, h - 14)
      }
      ctx.fillStyle = 'rgba(0,0,0,.16)'
      ctx.fillRect(0, 0, w, 10)
      ctx.fillStyle = shade(S.wall, 10)
      ctx.fillRect(0, 10, w, 8)
    } else if (S.mode === 'ribbon') {
      ctx.fillStyle = 'rgba(255,255,255,.06)'
      ctx.fillRect(0, 20, w, 6)
    } else if (S.mode === 'strip') {
      for (let x = 0; x < w; x += 12) {
        ctx.fillStyle = shade(S.wall, x % 24 ? -8 : 6)
        ctx.fillRect(x, 0, 7, h)
      }
    }
  }

  // windows
  const bays = 4
  const bw = w / bays
  for (let b = 0; b < bays; b++) {
    let x = b * bw + 26, y = 46, ww = bw - 52, hh = 148
    if (S.mode === 'band') { y = 30; hh = 120 }
    if (S.mode === 'curtain') { x = b * bw + 4; y = 4; ww = bw - 8; hh = h - 8 }
    if (S.mode === 'ribbon') { x = 18; ww = w - 36; y = 96; hh = 64 }
    if (S.mode === 'strip') { x = 24; ww = bw - 40; y = 40; hh = 46 }
    if (S.mode === 'arch') { x = b * bw + 30; ww = bw - 60; y = 58; hh = 138 }

    if (emissive) {
      const lit = rand() > 0.22
      ctx.fillStyle = lit ? '#ffd8a0' : '#1a1712'
      roundRect(ctx, x, y, ww, hh, S.mode === 'arch' ? ww / 2 : 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,.35)'
      ctx.fillRect(x + ww / 2 - 1, y, 2, hh)
      continue
    }
    const g = ctx.createLinearGradient(0, y, 0, y + hh)
    if (S.mode === 'curtain') {
      g.addColorStop(0, '#d6e7ef'); g.addColorStop(0.55, '#8fb0bf'); g.addColorStop(1, '#3d5560')
    } else {
      g.addColorStop(0, '#c2dbe6'); g.addColorStop(0.6, '#5f7d8a'); g.addColorStop(1, '#26363f')
    }
    ctx.fillStyle = g
    roundRect(ctx, x, y, ww, hh, S.mode === 'arch' ? ww / 2 : 2)
    ctx.fill()
    ctx.strokeStyle = S.frame
    ctx.lineWidth = S.mode === 'curtain' ? 3 : 5
    roundRect(ctx, x, y, ww, hh, S.mode === 'arch' ? ww / 2 : 2)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(255,255,255,.25)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x + ww * 0.18, y + hh * 0.92)
    ctx.lineTo(x + ww * 0.62, y + hh * 0.08)
    ctx.stroke()
    ctx.fillStyle = 'rgba(0,0,0,.22)'
    ctx.fillRect(x, y + hh, ww, 4)
    ctx.fillStyle = 'rgba(0,0,0,.3)'
    ctx.fillRect(x + ww / 2 - 1, y, 2, hh)
  }
  if (!emissive) {
    ctx.fillStyle = 'rgba(0,0,0,.18)'
    ctx.fillRect(0, h - 3, w, 3)
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.max(0, Math.min(255, (n >> 16) + amt))
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt))
  const b = Math.max(0, Math.min(255, (n & 255) + amt))
  return `rgb(${r},${g},${b})`
}

function drawGroundTexture(kind, seed = 11) {
  return makeTexture(256, 256, (ctx, w, h) => {
    const rand = rng(seed)
    const base = { grass: '#6d8f5a', sand: '#d8c49a', asphalt: '#4a4e50', gravel: '#9a958a' }[kind] || '#8d9a82'
    ctx.fillStyle = base
    ctx.fillRect(0, 0, w, h)
    const tones = { grass: [70, 40], sand: [22, 30], asphalt: [14, 10], gravel: [30, 16] }[kind] || [24, 16]
    for (let i = 0; i < 2400; i++) {
      const v = Math.floor(rand() * tones[0]) - tones[0] / 2
      ctx.fillStyle = shade(base, v)
      const s = 1 + rand() * (tones[1] / 14)
      ctx.fillRect(rand() * w, rand() * h, s, s)
    }
    if (kind === 'asphalt') {
      ctx.strokeStyle = 'rgba(255,255,255,.06)'
      for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(rand() * w, rand() * h); ctx.lineTo(rand() * w, rand() * h); ctx.stroke() }
    }
  })
}

// Limits apply only to the preview, never to the estimator's input.
function previewConfig(input, tier) {
  const limits = VIEWER_LIMITS[tier]
  const warnings = []
  const requested = { buildings: input.buildings, floors: input.floors, length: input.length, width: input.width }
  const number = (key, label, max, integer = false) => {
    const raw = requested[key]
    const value = raw === '' || raw == null ? NaN : Number(raw)
    if (!Number.isFinite(value) || value <= 0) {
      warnings.push(`${label} نامعتبر است؛ در نما ۱ در نظر گرفته شد.`)
      return 1
    }
    const shown = Math.min(max, integer ? Math.max(1, Math.floor(value)) : value)
    if (shown !== value) warnings.push(`${label} در نما از ${value} به ${shown} محدود شد.`)
    return shown
  }
  const cfg = {
    ...input,
    buildings: number('buildings', 'تعداد ساختمان', limits.buildings, true),
    floors: number('floors', 'تعداد طبقات', limits.floors, true),
    length: number('length', 'طول (متر)', MAX_DIMENSION),
    width: number('width', 'عرض (متر)', MAX_DIMENSION)
  }
  if (input.floorHeight != null && input.floorHeight !== '') {
    const floorHeight = Number(input.floorHeight)
    if (Number.isFinite(floorHeight) && floorHeight >= 2.4 && floorHeight <= 8) cfg.floorHeight = floorHeight
    else warnings.push('ارتفاع طبقه نامعتبر است؛ در نما ۳٫۲ متر در نظر گرفته شد.')
  }
  cfg.floorHeight = cfg.floorHeight || FLOOR_H
  const maxFloors = Math.floor(limits.floorInstances / cfg.buildings)
  if (cfg.floors > maxFloors) {
    warnings.push(`برای محدود کردن بار گرافیکی به ${limits.floorInstances} طبقهٔ ساختمانی، تعداد طبقات هر ساختمان در نما از ${cfg.floors} به ${maxFloors} کاهش یافت.`)
    cfg.floors = maxFloors
  }
  return {
    cfg,
    status: {
      requested,
      displayed: { buildings: cfg.buildings, floors: cfg.floors, length: cfg.length, width: cfg.width },
      limits: { ...limits, dimension: MAX_DIMENSION },
      warnings
    }
  }
}

function projectLayout(cfg) {
  const cols = Math.max(1, Math.min(cfg.buildings, Math.round(Math.sqrt(cfg.buildings * cfg.width / cfg.length))))
  const rows = Math.ceil(cfg.buildings / cols)
  const gapX = cfg.length + Math.max(4, Math.min(16, cfg.length * 0.2))
  const gapZ = cfg.width + Math.max(4, Math.min(16, cfg.width * 0.2))
  return { cols, rows, gapX, gapZ, width: cfg.length + (cols - 1) * gapX, depth: cfg.width + (rows - 1) * gapZ }
}

// ------------------------------------------------------------------ viewer factory

export async function createBuildingViewer(host, { onPick } = {}) {
  const coarse = window.matchMedia('(max-width: 720px)').matches ||
    (window.matchMedia('(pointer: coarse)').matches && window.matchMedia('(max-width: 1024px)').matches)
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 2
  const tier = coarse || weak ? 'low' : 'high'
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let dprCap = tier === 'high' ? 2 : 1.5

  const renderer = new THREE.WebGLRenderer({ antialias: tier === 'high', alpha: false, powerPreference: tier === 'high' ? 'high-performance' : 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap))
  renderer.shadowMap.enabled = tier === 'high'
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  host.appendChild(renderer.domElement)
  renderer.domElement.className = 'c3d-canvas'
  const previousPosition = host.style.position
  const positionedHost = window.getComputedStyle(host).position === 'static'
  if (positionedHost) host.style.position = 'relative'
  const notice = document.createElement('div')
  notice.setAttribute('role', 'status')
  notice.setAttribute('aria-live', 'polite')
  notice.dir = 'rtl'
  Object.assign(notice.style, {
    display: 'none', position: 'absolute', bottom: '8px', left: '8px', right: '8px',
    zIndex: '2', padding: '8px', borderRadius: '4px', background: 'rgba(70, 35, 0, 0.92)',
    color: '#fff', fontSize: '12px', lineHeight: '1.5', pointerEvents: 'none'
  })
  host.appendChild(notice)

  const onContextLost = event => {
    event.preventDefault()
    notice.textContent = 'بافت گرافیکی دستگاه آزاد شد؛ برای ادامه صفحه را تازه کنید.'
    notice.style.display = 'block'
  }
  const onContextRestored = () => {
    state.needsRender = true
    const warnings = state.status?.warnings || []
    notice.textContent = warnings.length ? `محدودیت پیش‌نمایش: ${warnings.join(' ')}` : ''
    notice.style.display = warnings.length ? 'block' : 'none'
  }
  renderer.domElement.addEventListener('webglcontextlost', onContextLost)
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(44, 1, 0.5, 4000)
  camera.position.set(70, 50, 90)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.minDistance = 8
  controls.maxDistance = 900
  controls.maxPolarAngle = Math.PI * 0.492
  // نمای ثابت: دوربین هرگز خودکار نمی‌چرخد؛ تغییر زاویه فقط با انتخاب
  // نمای آماده یا کشیدن کوتاه کاربر انجام می‌شود.
  controls.autoRotate = false
  controls.target.set(0, 10, 0)

  const hemi = new THREE.HemisphereLight('#eef4f7', '#5d6b58', 1.0)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight('#fff3d6', 2.2)
  sun.position.set(80, 130, 60)
  sun.castShadow = tier === 'high'
  sun.shadow.mapSize.set(tier === 'high' ? 2048 : 1024, tier === 'high' ? 2048 : 1024)
  sun.shadow.camera.near = 10
  sun.shadow.camera.far = 520
  sun.shadow.bias = -0.0004
  scene.add(sun)
  const rim = new THREE.DirectionalLight('#b9d3e2', 0.5)
  rim.position.set(-70, 50, -80)
  scene.add(rim)
  scene.add(new THREE.AmbientLight('#ffffff', 0.18))

  const state = {
    disposed: false,
    cfg: null,
    status: null,
    tier,
    nightMix: 0,
    nightTarget: 0,
    envNight: false,
    facadeMats: [],
    envEmissive: [],
    projectEmissive: [],
    waterMats: [],
    nightPoints: null,
    envGroup: null,
    projectGroup: null,
    pickables: [],
    focus: new THREE.Vector3(0, 10, 0),
    size: 40,
    radius: 30,
    camTween: null,
    buildTween: null,
    needsRender: true,
    visible: true,
    sound: false,
    audio: null
  }

  const texCache = new Map()
  const materialCache = new Map()
  const clonedTexs = []
  let pmrem = null
  let envRT = null
  let dayBg = null
  let nightBg = null

  const cached = (key, make) => {
    if (!texCache.has(key)) texCache.set(key, make())
    return texCache.get(key)
  }

  const facadeTex = (styleKey, emissive) => cached(`f|${styleKey}|${emissive ? 'e' : 'd'}`, () => makeTexture(512, 256, (ctx) => {
    drawFacadeTile(ctx, STYLE[styleKey] || STYLE.minimal, emissive)
  }))

  const groundTex = kind => cached(`g|${kind}`, () => {
    const tex = drawGroundTexture(kind)
    tex.repeat.set(60, 60)
    return tex
  })

  function wallMaterials(styleKey, len) {
    const key = `${styleKey}|${len}`
    if (materialCache.has(key)) return materialCache.get(key)
    const S = STYLE[styleKey] || STYLE.minimal
    const map = facadeTex(styleKey, false).clone()
    map.needsUpdate = true
    map.repeat.set(Math.max(1, len / FACADE_TILE_M), 1)
    const em = facadeTex(styleKey, true).clone()
    em.needsUpdate = true
    em.repeat.copy(map.repeat)
    clonedTexs.push(map, em)
    const mat = new THREE.MeshStandardMaterial({
      map, emissiveMap: em, emissive: new THREE.Color('#ffc784'), emissiveIntensity: 0,
      roughness: S.rough, metalness: S.metal, envMapIntensity: 0.75
    })
    materialCache.set(key, mat)
    state.facadeMats.push(mat)
    return mat
  }

  const slabMat = new THREE.MeshStandardMaterial({ color: '#d7d2c6', roughness: 0.9, metalness: 0.03 })
  const roofMat = new THREE.MeshStandardMaterial({ color: '#9b978d', roughness: 0.95, metalness: 0.05 })
  const steelMat = new THREE.MeshStandardMaterial({ color: '#3c4a4f', roughness: 0.45, metalness: 0.65 })
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#cfe6ee', transparent: true, opacity: 0.26, roughness: 0.06, metalness: 0.1, side: THREE.DoubleSide, envMapIntensity: 1.2 })
  const railMat = new THREE.MeshStandardMaterial({ color: '#2f3437', roughness: 0.5, metalness: 0.5 })
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5b4632', roughness: 1 })
  const leafMat = new THREE.MeshStandardMaterial({ color: '#476b3d', roughness: 0.95 })
  const coniferMat = new THREE.MeshStandardMaterial({ color: '#345239', roughness: 0.95 })
  const rockMat = new THREE.MeshStandardMaterial({ color: '#8d8779', roughness: 1 })
  const waterMat = new THREE.MeshStandardMaterial({ color: '#2f6d86', roughness: 0.1, metalness: 0.4, envMapIntensity: 1.4 })
  const asphaltMat = new THREE.MeshStandardMaterial({ color: '#43484b', roughness: 0.96 })
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#b9b4a8', roughness: 0.95 })

  state.waterMats.push(waterMat)

  const mesh = (geo, mat, x = 0, y = 0, z = 0, opts = {}) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = opts.cast ?? false
    m.receiveShadow = opts.receive ?? true
    return m
  }
  const box = (w, h, d, mat, x, y, z, opts) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, opts)

  // ---------------------------------------------------------------- environment

  function skyCanvas(top, bottom) {
    return makeTexture(64, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, top)
      g.addColorStop(0.62, bottom)
      g.addColorStop(1, shade(bottom, 8))
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    })
  }

  function updateEnvMap(top, bottom) {
    const envScene = new THREE.Scene()
    const sphereTex = skyCanvas(top, bottom)
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.MeshBasicMaterial({ map: sphereTex, side: THREE.BackSide }))
    envScene.add(sphere)
    if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer)
    const rt = pmrem.fromScene(envScene, 0.04)
    if (envRT) envRT.dispose()
    envRT = rt
    scene.environment = rt.texture
    sphere.geometry.dispose()
    sphere.material.dispose()
    sphereTex.dispose()
  }

  function buildEnvironment(kindKey, layout) {
    const E = ENVS[kindKey] || ENVS.open
    const g = new THREE.Group()
    const rand = rng(4242 + kindKey.length * 17)
    const simple = layout.width > 60 || layout.depth > 60
    state.envEmissive = []

    if (dayBg) dayBg.dispose()
    if (nightBg) nightBg.dispose()
    dayBg = skyCanvas(E.sky[0], E.sky[1])
    nightBg = skyCanvas(E.night[0], E.night[1])
    state.envNight = state.nightMix > 0.5
    scene.background = state.envNight ? nightBg : dayBg
    scene.fog = simple ? null : new THREE.Fog(new THREE.Color(E.fog), 140, 520)
    updateEnvMap(state.envNight ? E.night[0] : E.sky[0], state.envNight ? E.night[1] : E.sky[1])

    const groundRadius = Math.max(300, Math.hypot(layout.width, layout.depth) * 0.6 + 40)
    const groundGeo = new THREE.CircleGeometry(groundRadius, 64)
    const ground = mesh(groundGeo, new THREE.MeshStandardMaterial({ map: groundTex(E.ground), roughness: 0.97, metalness: 0.02 }), 0, -0.02, 0, { receive: true })
    ground.rotation.x = -Math.PI / 2
    g.add(ground)

    // Distant scenery has fixed metre-scale placement; omit it for large sites
    // rather than letting it intersect the project or stretching its geometry.
    if (!simple) {
      if (E.ground === 'asphalt') {
        const road1 = mesh(new THREE.PlaneGeometry(26, 320), asphaltMat, 0, 0.01, 0)
        road1.rotation.x = -Math.PI / 2
        g.add(road1)
        const road2 = mesh(new THREE.PlaneGeometry(320, 26), asphaltMat, 0, 0.012, 0)
        road2.rotation.x = -Math.PI / 2
        g.add(road2)
        for (const side of [-1, 1]) {
          const walk = mesh(new THREE.PlaneGeometry(5, 320), sidewalkMat, side * 15.5, 0.013, 0)
          walk.rotation.x = -Math.PI / 2
          g.add(walk)
        }
        const dashGeo = new THREE.BoxGeometry(0.5, 0.02, 4)
        const dash = new THREE.InstancedMesh(dashGeo, new THREE.MeshBasicMaterial({ color: '#e8e3d2' }), 30)
        const mtx = new THREE.Matrix4()
        for (let i = 0; i < 30; i++) { mtx.makeTranslation(0, 0.03, -140 + i * 9.5); dash.setMatrixAt(i, mtx) }
        g.add(dash)
      }

      const boxExclude = { x: 40, z: 40 }
      const trees = E.trees
      if (trees > 0) addTrees(g, Math.round(trees * (tier === 'high' ? 1 : 0.55)), E.treeKind, rand, boxExclude)

      if (E.kind === 'downtown') {
        addNeighbors(g, 18, 90, 210, rand, { tall: true })
        addStreetLights(g, rand)
      } else if (E.kind === 'urban') {
        addNeighbors(g, 9, 70, 170, rand, { tall: false })
        addStreetLights(g, rand)
      } else if (E.kind === 'forest') {
        addNeighbors(g, 0, 0, 0, rand, {})
        addRocks(g, 6, 60, 180, rand)
      } else if (E.kind === 'coast') {
        const water = mesh(new THREE.PlaneGeometry(700, 260), waterMat, 0, -0.15, 180, { receive: true })
        water.rotation.x = -Math.PI / 2
        g.add(water)
        const beach = mesh(new THREE.PlaneGeometry(700, 24), new THREE.MeshStandardMaterial({ color: '#e3d4ae', roughness: 1 }), 0, 0.005, 58)
        beach.rotation.x = -Math.PI / 2
        g.add(beach)
        addPalm(g, 6, rand, boxExclude)
      } else if (E.kind === 'mountain') {
        addHills(g, rand)
        addRocks(g, 10, 50, 160, rand)
      } else if (E.kind === 'desert') {
        addRocks(g, 9, 40, 150, rand)
        addCacti(g, 9, rand, boxExclude)
      } else if (E.kind === 'industrial') {
        addSheds(g, rand)
        addContainers(g, rand)
        addStreetLights(g, rand)
      } else {
        addFence(g)
      }
    }

    if (!state.nightPoints) {
      const starGeo = new THREE.BufferGeometry()
      const pos = new Float32Array(400 * 3)
      for (let i = 0; i < 400; i++) {
        const az = rand() * Math.PI * 2, el = rand() * Math.PI * 0.45 + 0.08
        pos[i * 3] = Math.cos(az) * Math.cos(el) * 700
        pos[i * 3 + 1] = Math.sin(el) * 700
        pos[i * 3 + 2] = Math.sin(az) * Math.cos(el) * 700
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      const starMat = new THREE.PointsMaterial({ color: '#eef4ff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0 })
      state.nightPoints = new THREE.Points(starGeo, starMat)
      scene.add(state.nightPoints)
    }
    return g
  }

  function addTrees(group, count, kind, rand, exclude) {
    const positions = []
    let guard = 0
    while (positions.length < count && guard < count * 30) {
      guard++
      const a = rand() * Math.PI * 2
      const r = 46 + rand() * 120
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (Math.abs(x) < exclude.x && Math.abs(z) < exclude.z) continue
      positions.push([x, z, 0.75 + rand() * 0.9])
    }
    if (!positions.length) return
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 2.4, 5)
    const trunk = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length)
    const conifer = kind === 'conifer' || kind === 'mixed'
    const leafGeo = conifer ? new THREE.ConeGeometry(1.7, 5.2, 7) : new THREE.IcosahedronGeometry(2.1, 1)
    const leaf = new THREE.InstancedMesh(leafGeo, conifer ? coniferMat : leafMat, positions.length)
    const mtx = new THREE.Matrix4()
    const col = new THREE.Color()
    positions.forEach((p, i) => {
      const s = p[2]
      mtx.compose(new THREE.Vector3(p[0], 1.2 * s, p[1]), new THREE.Quaternion(), new THREE.Vector3(s, s, s))
      trunk.setMatrixAt(i, mtx)
      const ly = conifer ? (2.4 + 2.4) * s : 1.2 * s + 2.4 * s
      mtx.compose(new THREE.Vector3(p[0], ly, p[1]), new THREE.Quaternion(), new THREE.Vector3(s, s + (conifer ? rand() * 0.6 : 0), s))
      leaf.setMatrixAt(i, mtx)
      col.setHSL(conifer ? 0.36 : 0.28 + rand() * 0.05, 0.32, 0.28 + rand() * 0.1)
      leaf.setColorAt(i, col)
    })
    leaf.instanceColor.needsUpdate = true
    group.add(trunk, leaf)
  }

  function addPalm(group, count, rand, exclude) {
    for (let i = 0; i < count; i++) {
      let x = 0, z = 0, guard = 0
      do {
        const a = rand() * Math.PI * 2
        const r = 40 + rand() * 60
        x = Math.cos(a) * r; z = Math.sin(a) * r
        guard++
      } while (Math.abs(x) < exclude.x && Math.abs(z) < exclude.z && guard < 40)
      const palm = new THREE.Group()
      const trunk = mesh(new THREE.CylinderGeometry(0.22, 0.42, 7, 6), trunkMat, 0, 3.4, 0)
      trunk.rotation.z = 0.06
      palm.add(trunk)
      for (let f = 0; f < 6; f++) {
        const frond = mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshStandardMaterial({ color: '#4d7a3f', roughness: 0.9, side: THREE.DoubleSide }), 0, 6.9, 0)
        frond.rotation.y = (f / 6) * Math.PI * 2
        frond.rotation.z = -0.35
        frond.position.set(Math.cos(frond.rotation.y) * 1.5, 6.8, Math.sin(frond.rotation.y) * 1.5)
        palm.add(frond)
      }
      palm.position.set(x, 0, z)
      group.add(palm)
    }
  }

  function addRocks(group, count, minR, maxR, rand) {
    const geo = new THREE.DodecahedronGeometry(1, 0)
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2
      const r = minR + rand() * (maxR - minR)
      const s = 1.2 + rand() * 3.4
      const rock = mesh(geo, rockMat, Math.cos(a) * r, s * 0.45, Math.sin(a) * r, { cast: tier === 'high' })
      rock.scale.set(s, s * (0.55 + rand() * 0.4), s)
      rock.rotation.y = rand() * Math.PI
      group.add(rock)
    }
  }

  function addCacti(group, count, rand, exclude) {
    const mat = new THREE.MeshStandardMaterial({ color: '#5b7a4c', roughness: 0.9 })
    for (let i = 0; i < count; i++) {
      let x = 0, z = 0, guard = 0
      do {
        const a = rand() * Math.PI * 2
        const r = 34 + rand() * 60
        x = Math.cos(a) * r; z = Math.sin(a) * r; guard++
      } while (Math.abs(x) < exclude.x && Math.abs(z) < exclude.z && guard < 40)
      const h = 2.2 + rand() * 2.4
      const cactus = mesh(new THREE.CylinderGeometry(0.35, 0.42, h, 7), mat, x, h / 2, z)
      group.add(cactus)
      const arm = mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.2, 6), mat, x + 0.5, h * 0.62, z)
      arm.rotation.z = -0.9
      group.add(arm)
    }
  }

  function addHills(group, rand) {
    const mat = new THREE.MeshStandardMaterial({ color: '#7c8471', roughness: 1 })
    for (let i = 0; i < 5; i++) {
      const a = rand() * Math.PI * 2
      const r = 160 + rand() * 90
      const hill = mesh(new THREE.SphereGeometry(40 + rand() * 60, 20, 12), mat, Math.cos(a) * r, -18, Math.sin(a) * r)
      hill.scale.y = 0.42 + rand() * 0.25
      group.add(hill)
    }
  }

  function addFence(group) {
    const post = new THREE.BoxGeometry(0.18, 1.5, 0.18)
    const posts = new THREE.InstancedMesh(post, railMat, 40)
    const mtx = new THREE.Matrix4()
    for (let i = 0; i < 40; i++) {
      const t = i / 40
      const per = t < 0.5 ? t * 2 : 1 - (t - 0.5) * 2
      const x = -60 + per * 120
      const z = t < 0.5 ? -60 : 60
      mtx.makeTranslation(x, 0.75, z)
      posts.setMatrixAt(i, mtx)
    }
    group.add(posts)
  }

  function addStreetLights(group, rand) {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#3a3f42', roughness: 0.6, metalness: 0.4 })
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const r = 34 + rand() * 6
      const x = Math.cos(a) * r, z = Math.sin(a) * r
      group.add(mesh(new THREE.CylinderGeometry(0.12, 0.16, 7, 6), poleMat, x, 3.5, z))
      const lampMat = new THREE.MeshStandardMaterial({ color: '#3a3a38', emissive: new THREE.Color('#ffca84'), emissiveIntensity: 0 })
      state.envEmissive.push(lampMat)
      const lamp = mesh(new THREE.SphereGeometry(0.34, 10, 8), lampMat, x, 7.1, z)
      lamp.castShadow = false
      group.add(lamp)
    }
  }

  function addNeighbors(group, count, minR, maxR, rand, { tall }) {
    const windowTex = cached('neighbor', () => {
      const tex = makeTexture(256, 256, (ctx) => {
        ctx.fillStyle = '#8b8f92'; ctx.fillRect(0, 0, 256, 256)
        for (let y = 12; y < 240; y += 34) for (let x = 10; x < 240; x += 30) {
          ctx.fillStyle = rand() > 0.4 ? '#5c707c' : '#39464e'
          ctx.fillRect(x, y, 20, 22)
        }
      })
      tex.repeat.set(3, 5)
      return tex
    })
    const baseMat = new THREE.MeshStandardMaterial({ map: windowTex, roughness: 0.8, metalness: 0.1, color: '#c6c8c6' })
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2
      const r = minR + rand() * (maxR - minR)
      const h = (tall ? 26 : 10) + rand() * (tall ? 48 : 14)
      const w = 12 + rand() * 16
      const d = 12 + rand() * 16
      const b = box(w, h, d, baseMat, Math.cos(a) * r, h / 2, Math.sin(a) * r, { cast: tier === 'high' })
      b.receiveShadow = true
      group.add(b)
    }
  }

  function addSheds(group, rand) {
    const mat = new THREE.MeshStandardMaterial({ color: '#6d7478', roughness: 0.6, metalness: 0.45 })
    for (let i = 0; i < 5; i++) {
      const a = rand() * Math.PI * 2
      const r = 90 + rand() * 90
      const w = 22 + rand() * 18, h = 8 + rand() * 6, d = 16 + rand() * 14
      const shed = box(w, h, d, mat, Math.cos(a) * r, h / 2, Math.sin(a) * r, { cast: tier === 'high' })
      group.add(shed)
      const roof = mesh(new THREE.CylinderGeometry(w / 2, w / 2, d, 3), mat, Math.cos(a) * r, h + 1.4, Math.sin(a) * r)
      roof.rotation.z = Math.PI / 2
      roof.rotation.y = Math.PI / 2
      roof.scale.y = 0.28
      group.add(roof)
    }
  }

  function addContainers(group, rand) {
    const colors = ['#8a4b3c', '#3f6c7a', '#7a7440', '#4f5c4a']
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.7, metalness: 0.3 })
      const a = rand() * Math.PI * 2
      const r = 55 + rand() * 50
      group.add(box(6, 2.6, 2.5, mat, Math.cos(a) * r, 1.3 + (i % 3) * 0, Math.sin(a) * r, { cast: tier === 'high' }))
    }
  }

  // ---------------------------------------------------------------- building blocks

  function styleForFloor(cfg) {
    if (cfg.facade === 'custom' && Array.isArray(cfg.facadeMix) && cfg.facadeMix.length === 3) return 'custom'
    return STYLE_KEYS.includes(cfg.facade) ? cfg.facade : 'minimal'
  }

  function addBlock(parent, cfg, opts) {
    const { w, d, floors, x = 0, z = 0, balcony = true, buildingIndex = 0 } = opts
    const fh = cfg.floorHeight || FLOOR_H
    const block = new THREE.Group()
    block.position.set(x, 0, z)
    parent.add(block)

    // A single shared box per building, with one instance per floor, keeps
    // geometry and draw calls bounded independently of the floor count.
    const geo = new THREE.BoxGeometry(1, 1, 1)
    const styles = new Map()
    for (let f = 0; f < floors; f++) {
      const key = styleForFloor(cfg)
      if (!styles.has(key)) styles.set(key, [])
      styles.get(key).push(f)
    }
    const matrix = new THREE.Matrix4()
    const position = new THREE.Vector3()
    const scale = new THREE.Vector3()
    const rotation = new THREE.Quaternion()
    const setInstance = (target, i, px, py, pz, sx, sy, sz) => {
      matrix.compose(position.set(px, py, pz), rotation, scale.set(sx, sy, sz))
      target.setMatrixAt(i, matrix)
    }
    for (const [key, floorIndices] of styles) {
      const mx = wallMaterials(key === 'custom' ? cfg.facadeMix[0] : key, w)
      const mz = wallMaterials(key === 'custom' ? cfg.facadeMix[1] : key, d)
      const rear = wallMaterials(key === 'custom' ? cfg.facadeMix[2] : key, w)
      // BoxGeometry's x faces span d; its z faces span w.
      const walls = new THREE.InstancedMesh(geo, [mz, mz, roofMat, roofMat, mx, rear], floorIndices.length)
      walls.castShadow = tier === 'high'
      walls.receiveShadow = true
      walls.userData = { building: buildingIndex + 1, floors: floorIndices }
      floorIndices.forEach((f, i) => setInstance(walls, i, 0, f * fh + fh / 2, 0, w, fh - 0.08, d))
      state.pickables.push(walls)
      block.add(walls)
    }
    const slabs = new THREE.InstancedMesh(geo, slabMat, floors)
    slabs.castShadow = tier === 'high'
    slabs.receiveShadow = true
    for (let f = 0; f < floors; f++) setInstance(slabs, f, 0, f * fh + 0.02, 0, w, 0.14, d)
    block.add(slabs)

    if (balcony && floors > 2 && w < 46) {
      const count = floors - 2
      const balconySlabs = new THREE.InstancedMesh(geo, slabMat, count)
      const balconyGlass = new THREE.InstancedMesh(geo, glassMat, count)
      for (let i = 0; i < count; i++) {
        const y = (i + 1) * fh
        setInstance(balconySlabs, i, 0, y + 0.16, d / 2 + 0.45, w * 0.74, 0.1, 0.9)
        setInstance(balconyGlass, i, 0, y + 0.62, d / 2 + 0.9, w * 0.74, 0.86, 0.04)
      }
      block.add(balconySlabs, balconyGlass)
    }
    if (cfg.structure !== 'concrete') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        block.add(box(0.32, floors * fh, 0.32, steelMat, sx * w / 2, floors * fh / 2, sz * d / 2, { cast: tier === 'high' }))
      }
    }
    block.add(box(Math.min(3.4, w * 0.5), 2.5, 0.16, steelMat, 0, 1.3, d / 2 + 0.02))

    const roofY = floors * fh
    block.add(box(w, 0.18, d, roofMat, 0, roofY + 0.08, 0, { cast: tier === 'high' }))
    block.add(box(w * 0.28, 1.6, d * 0.24, roofMat, w * 0.18, roofY + 0.9, -d * 0.2, { cast: tier === 'high' }))
    if (cfg.projectType === 'tower') block.add(box(0.12, 7, 0.12, railMat, -w * 0.28, roofY + 4.4, 0))
    return { block, height: roofY, w, d }
  }

  function buildVilla(cfg) {
    const g = new THREE.Group()
    const w = cfg.length
    const d = cfg.width
    const floors = cfg.floors
    const fh = cfg.floorHeight || FLOOR_H
    const { block } = addBlock(g, cfg, { w, d, floors, balcony: true, buildingIndex: 0 })
    const glass = wallMaterials('glass', w * 0.7)
    const front = mesh(new THREE.BoxGeometry(w * 0.72, fh - 0.3, 0.1), [glass, glass, glass, glass, glass, glass], 0, fh / 2, d / 2 + 0.06)
    block.add(front)
    // deep overhang roof
    const roofY = floors * fh
    block.add(box(w + 3.4, 0.22, d + 3, roofMat, 0, roofY + 0.2, 0, { cast: tier === 'high' }))
    block.add(box(w * 0.7 + 2, 0.16, d * 0.5, roofMat, 0, roofY + 0.1, d * 0.62, { cast: tier === 'high' }))
    // terrace railing
    for (let i = 0; i < 6; i++) {
      block.add(box(0.06, 0.9, 0.06, railMat, -w * 0.3 + i * (w * 0.12), roofY + 0.75, d / 2 + 0.6))
    }
    block.add(box(w * 0.72, 0.05, 0.06, railMat, 0, roofY + 1.2, d / 2 + 0.6))
    block.add(box(w * 0.72, 0.86, 0.03, glassMat, 0, roofY + 0.75, d / 2 + 0.6))

    // pool + deck + loungers in front yard
    const pool = new THREE.Group()
    pool.position.set(-w * 0.18, 0, d / 2 + 9)
    const deck = mesh(new THREE.BoxGeometry(w * 0.62, 0.12, 12), new THREE.MeshStandardMaterial({ color: '#cfc8b8', roughness: 0.9 }), 0, 0.06, 0, { receive: true })
    pool.add(deck)
    const water = mesh(new THREE.PlaneGeometry(w * 0.5, 7.4), waterMat, 0, 0.14, 0, { receive: true })
    water.rotation.x = -Math.PI / 2
    pool.add(water)
    for (let i = 0; i < 2; i++) {
      const bed = new THREE.Group()
      const seat = mesh(new THREE.BoxGeometry(1.9, 0.16, 0.8), new THREE.MeshStandardMaterial({ color: '#f2eee4', roughness: 0.9 }), 0, 0.35, 0)
      const back = mesh(new THREE.BoxGeometry(0.7, 0.12, 0.8), new THREE.MeshStandardMaterial({ color: '#f2eee4', roughness: 0.9 }), -0.7, 0.52, 0)
      back.rotation.z = 0.5
      bed.add(seat, back)
      bed.position.set(w * 0.12 + i * 2.6, 0, 4.2)
      pool.add(bed)
    }
    g.add(pool)
    // driveway
    const drive = mesh(new THREE.PlaneGeometry(4.5, 26), sidewalkMat, w * 0.36, 0.02, d / 2 + 15)
    drive.rotation.x = -Math.PI / 2
    g.add(drive)
    return g
  }

  function floorsFor(cfg) {
    return cfg.floors
  }

  function buildCommercial(cfg) {
    const g = new THREE.Group()
    const { block } = addBlock(g, cfg, { w: cfg.length, d: cfg.width, floors: floorsFor(cfg), balcony: false, buildingIndex: 0 })
    const signMat = new THREE.MeshStandardMaterial({ color: '#3a3a38', emissive: new THREE.Color('#ffca84'), emissiveIntensity: 0 })
    state.projectEmissive.push(signMat)
    const sign = box(cfg.length * 0.8, 0.6, 0.2, signMat, 0, 2.6, cfg.width / 2 + 0.12, { cast: false })
    block.add(sign)
    return g
  }

  function buildFactory(cfg) {
    const g = new THREE.Group()
    const w = cfg.length
    const d = cfg.width
    const floors = cfg.floors
    const fh = cfg.floorHeight || FLOOR_H
    const { block } = addBlock(g, cfg, { w, d, floors, balcony: false, buildingIndex: 0 })
    const roofY = floors * fh
    block.add(box(w * 0.5, 0.9, d * 0.3, new THREE.MeshStandardMaterial({ color: '#8fa9b4', roughness: 0.3, metalness: 0.2 }), 0, roofY + 0.55, 0))
    for (let i = -1; i <= 1; i++) {
      block.add(box(7, 5.2, 0.2, steelMat, i * (w * 0.26), 2.7, d / 2 + 0.04))
    }
    const canopy = box(w * 0.9, 0.16, 4, roofMat, 0, 5.6, d / 2 + 2, { cast: tier === 'high' })
    block.add(canopy)
    const siloMat = new THREE.MeshStandardMaterial({ color: '#b7bcc0', roughness: 0.5, metalness: 0.4 })
    for (let i = 0; i < 2; i++) {
      const silo = mesh(new THREE.CylinderGeometry(2.2, 2.2, 10, 16), siloMat, w * 0.62 + i * 5.4, 5, -d * 0.32, { cast: tier === 'high' })
      g.add(silo)
      g.add(mesh(new THREE.ConeGeometry(2.3, 1.6, 16), siloMat, w * 0.62 + i * 5.4, 10.8, -d * 0.32))
    }
    const truck = new THREE.Group()
    truck.add(box(6.4, 2.4, 2.4, new THREE.MeshStandardMaterial({ color: '#e6e2d8', roughness: 0.6 }), 0, 1.6, 0))
    truck.add(box(2, 1.6, 2.2, new THREE.MeshStandardMaterial({ color: '#2f4f63', roughness: 0.5 }), 3.9, 1.1, 0))
    truck.position.set(-w * 0.3, 0, d / 2 + 9)
    truck.rotation.y = 0.5
    g.add(truck)
    return g
  }

  function buildWarehouse(cfg) {
    const g = new THREE.Group()
    const w = cfg.length
    const d = cfg.width
    const floors = cfg.floors
    const { block } = addBlock(g, cfg, { w, d, floors, balcony: false, buildingIndex: 0 })
    for (let i = -2; i <= 2; i++) {
      block.add(box(4.4, 4.2, 0.2, steelMat, i * (w * 0.17), 2.2, d / 2 + 0.04))
    }
    const containerMat = new THREE.MeshStandardMaterial({ color: '#8a4b3c', roughness: 0.7, metalness: 0.3 })
    for (let i = 0; i < 3; i++) {
      g.add(box(6, 2.6, 2.5, containerMat, w * 0.4, 1.3 + i * 2.65, d / 2 + 6 - i * 0.4, { cast: tier === 'high' }))
    }
    return g
  }

  function buildProject(cfg, layout) {
    if (state.projectGroup) {
      scene.remove(state.projectGroup)
      disposeGroup(state.projectGroup)
    }
    materialCache.forEach(mat => mat.dispose())
    materialCache.clear()
    clonedTexs.forEach(tex => tex.dispose())
    clonedTexs.length = 0
    state.facadeMats = []
    state.projectEmissive = []
    state.pickables = []

    const group = new THREE.Group()
    for (let i = 0; i < cfg.buildings; i++) {
      const row = Math.floor(i / layout.cols)
      const rowSize = Math.min(layout.cols, cfg.buildings - row * layout.cols)
      const x = (i % layout.cols - (rowSize - 1) / 2) * layout.gapX
      const z = (row - (layout.rows - 1) / 2) * layout.gapZ
      // Elaborate site decorations are only used for single buildings, so
      // pools, trucks and other props cannot overlap neighbouring buildings.
      let building
      if (cfg.buildings === 1 && cfg.projectType === 'villa') building = buildVilla(cfg)
      else if (cfg.buildings === 1 && cfg.projectType === 'commercial') building = buildCommercial(cfg)
      else if (cfg.buildings === 1 && cfg.projectType === 'factory') building = buildFactory(cfg)
      else if (cfg.buildings === 1 && cfg.projectType === 'warehouse') building = buildWarehouse(cfg)
      if (building) {
        building.position.set(x, 0, z)
        group.add(building)
      } else {
        addBlock(group, cfg, {
          w: cfg.length, d: cfg.width, floors: cfg.floors, x, z, buildingIndex: i,
          balcony: !['tower', 'commercial', 'factory', 'warehouse', 'civil'].includes(cfg.projectType)
        })
      }
    }
    scene.add(group)
    state.projectGroup = group

    const bounds = new THREE.Box3().setFromObject(group)
    const sizeV = bounds.getSize(new THREE.Vector3())
    bounds.getCenter(state.focus)
    state.size = Math.max(sizeV.x, sizeV.z, sizeV.y, 14)
    state.radius = Math.max(bounds.getBoundingSphere(new THREE.Sphere()).radius, 7)
    state.floorTop = bounds.max.y

    const r = state.radius
    sun.position.copy(state.focus).add(new THREE.Vector3(r * 1.5, r * 2.5, r * 1.2))
    sun.target.position.copy(state.focus)
    sun.target.updateMatrixWorld()
    sun.shadow.camera.left = sun.shadow.camera.bottom = -r * 1.2
    sun.shadow.camera.right = sun.shadow.camera.top = r * 1.2
    sun.shadow.camera.near = 0.1
    sun.shadow.camera.far = r * 6 + 100
    sun.shadow.camera.updateProjectionMatrix()
    updateCameraRange()
  }

  const sharedMats = new Set([slabMat, roofMat, steelMat, glassMat, railMat, trunkMat, leafMat, coniferMat, rockMat, waterMat, asphaltMat, sidewalkMat])

  function disposeGroup(group) {
    const geometries = new Set()
    const materials = new Set()
    const cachedMaterials = new Set(materialCache.values())
    group.traverse(node => {
      if (node.isInstancedMesh) node.dispose()
      if (node.geometry) geometries.add(node.geometry)
      const mats = Array.isArray(node.material) ? node.material : node.material ? [node.material] : []
      mats.forEach(m => { if (!sharedMats.has(m) && !cachedMaterials.has(m)) materials.add(m) })
    })
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
  }

  // ---------------------------------------------------------------- camera

  function fitDistance() {
    const vertical = THREE.MathUtils.degToRad(camera.fov) / 2
    const horizontal = Math.atan(Math.tan(vertical) * Math.max(camera.aspect, 0.01))
    return state.radius / Math.sin(Math.min(vertical, horizontal)) * 1.12
  }

  function updateCameraRange() {
    const distance = fitDistance()
    controls.minDistance = Math.max(1, state.radius * 0.02)
    controls.maxDistance = Math.max(180, distance * 4)
    camera.far = Math.max(4000, distance * 8 + state.radius * 4 + 1500)
    camera.updateProjectionMatrix()
    if (scene.fog) {
      scene.fog.near = Math.max(140, distance * 2)
      scene.fog.far = Math.max(520, distance * 8)
    }
  }

  function fitCamera(immediate = false) {
    updateCameraRange()
    const pos = state.focus.clone().add(new THREE.Vector3(0.62, 0.5, 0.86).normalize().multiplyScalar(fitDistance()))
    if (immediate || reduceMotion) {
      state.camTween = null
      camera.position.copy(pos)
      controls.target.copy(state.focus)
      controls.update()
      return
    }
    animateCamera(pos, state.focus)
  }

  function animateCamera(pos, target) {
    state.camTween = {
      fromPos: camera.position.clone(), toPos: pos.clone(),
      fromTarget: controls.target.clone(), toTarget: target.clone(),
      start: performance.now(), dur: 850
    }
  }

  function setView(name) {
    if (state.disposed) return
    updateCameraRange()
    const directions = {
      corner: [0.62, 0.5, 0.86], front: [0, 0.12, 1], side: [1, 0.12, 0],
      back: [0, 0.12, -1], aerial: [0.45, 1.5, 0.5], close: [0.3, 0.25, 0.62]
    }
    const direction = directions[name] || directions.corner
    const target = state.focus.clone()
    if (name === 'close') target.y *= 0.5
    const distance = fitDistance() * (name === 'close' ? 0.5 : 1)
    const pos = target.clone().add(new THREE.Vector3(...direction).normalize().multiplyScalar(distance))
    if (reduceMotion) {
      state.camTween = null
      camera.position.copy(pos)
      controls.target.copy(target)
      controls.update()
    } else {
      animateCamera(pos, target)
    }
  }

  function resetView() {
    if (!state.disposed) fitCamera(false)
  }

  // ورود نرم به نمای ثابت: دوربین کمی دورتر شروع می‌کند و در یک حرکت
  // کوتاه روی ترکیب‌بندی نهایی می‌نشیند؛ پس از آن نما ساکن می‌ماند.
  function introFit() {
    fitCamera(true)
    if (reduceMotion) return
    const end = camera.position.clone()
    const target = controls.target.clone()
    const out = end.clone().sub(target).multiplyScalar(1.15).add(target)
    camera.position.copy(out)
    camera.position.y += state.radius * 0.05
    controls.update()
    animateCamera(end, target)
  }

  // ---------------------------------------------------------------- night / sound

  function applyNight() {
    const mix = state.nightMix
    sun.intensity = 2.2 - mix * 1.95
    sun.color.lerpColors(new THREE.Color('#fff3d6'), new THREE.Color('#9db6e6'), mix)
    hemi.intensity = 1.0 - mix * 0.7
    hemi.color.lerpColors(new THREE.Color('#eef4f7'), new THREE.Color('#4a6390'), mix)
    hemi.groundColor.lerpColors(new THREE.Color('#5d6b58'), new THREE.Color('#1d2333'), mix)
    rim.intensity = 0.5 - mix * 0.35
    state.facadeMats.forEach(m => { m.emissiveIntensity = mix * 1.5 })
    state.projectEmissive.forEach(m => { m.emissiveIntensity = mix * 2.2 })
    state.envEmissive.forEach(m => { m.emissiveIntensity = mix * 2.4 })
    waterMat.color.lerpColors(new THREE.Color('#2f6d86'), new THREE.Color('#12303f'), mix)
    if (state.nightPoints) state.nightPoints.material.opacity = Math.max(0, (mix - 0.4) / 0.6)
    const E = ENVS[state.cfg?.environment] || ENVS.open
    if (scene.background && state.cfg) {
      const night = mix > 0.5
      scene.background = night ? nightBg : dayBg
      if (scene.fog) scene.fog.color.set(night ? shade(E.night[1], 4) : E.fog)
      if (night !== state.envNight) {
        state.envNight = night
        updateEnvMap(night ? E.night[0] : E.sky[0], night ? E.night[1] : E.sky[1])
      }
    }
  }

  function setNight(on) {
    if (state.disposed) return
    state.nightTarget = on ? 1 : 0
    state.needsRender = true
    if (reduceMotion) {
      state.nightMix = state.nightTarget
      applyNight()
    }
  }

  function playBlip() {
    if (!state.sound) return
    try {
      if (!state.audio) state.audio = new (window.AudioContext || window.webkitAudioContext)()
      const t = state.audio.currentTime
      const osc = state.audio.createOscillator()
      const gain = state.audio.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(420, t)
      osc.frequency.exponentialRampToValueAtTime(620, t + 0.09)
      gain.gain.setValueAtTime(0.06, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
      osc.connect(gain).connect(state.audio.destination)
      osc.start(t)
      osc.stop(t + 0.19)
    } catch {
      state.sound = false
    }
  }

  // ---------------------------------------------------------------- picking / sizing

  const ray = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let down = null
  const onDown = event => { down = { x: event.clientX, y: event.clientY, id: event.pointerId } }
  const onCancel = () => { down = null }
  const onUp = event => {
    if (!down || down.id !== event.pointerId) return
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y)
    down = null
    if (moved > 6) return
    const rect = renderer.domElement.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    scene.updateMatrixWorld(true)
    camera.updateMatrixWorld()
    ray.setFromCamera(pointer, camera)
    const hit = ray.intersectObjects(state.pickables, false)[0]
    if (hit && onPick && hit.instanceId != null) {
      onPick({ floor: hit.object.userData.floors[hit.instanceId] + 1, building: hit.object.userData.building })
    }
  }
  renderer.domElement.addEventListener('pointerdown', onDown)
  renderer.domElement.addEventListener('pointerup', onUp)
  renderer.domElement.addEventListener('pointercancel', onCancel)

  const resize = () => {
    const w = host.clientWidth || 320
    const h = host.clientHeight || 320
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap))
    renderer.setSize(w, h, false)
    state.needsRender = true
    const previousAspect = camera.aspect
    camera.aspect = w / h
    updateCameraRange()
    if (state.cfg && camera.aspect < previousAspect) fitCamera(true)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  let io = null
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(entries => {
      const visible = entries.some(e => e.isIntersecting)
      if (visible && !state.visible) state.needsRender = true
      state.visible = visible
    }, { threshold: 0.02 })
    io.observe(host)
  }

  // ---------------------------------------------------------------- loop

  let last = performance.now()
  let raf = 0
  let perfFrames = 0
  let perfTime = 0
  let perfWarm = 0
  let dprReduced = false

  const tick = now => {
    if (state.disposed) return
    const dt = Math.min(64, now - last)
    last = now

    if (Math.abs(state.nightMix - state.nightTarget) > 0.004) {
      state.nightMix += (state.nightTarget - state.nightMix) * Math.min(1, dt / 260)
      if (Math.abs(state.nightMix - state.nightTarget) <= 0.004) state.nightMix = state.nightTarget
      applyNight()
      state.needsRender = true
    }

    if (state.camTween) {
      const tw = state.camTween
      const p = Math.min(1, (now - tw.start) / tw.dur)
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2
      camera.position.lerpVectors(tw.fromPos, tw.toPos, e)
      controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e)
      if (p >= 1) state.camTween = null
    }

    if (state.buildTween && state.projectGroup) {
      const tw = state.buildTween
      let done = true
      state.projectGroup.children.forEach((child, i) => {
        const p = Math.min(1, Math.max(0, (now - tw.start - i * tw.stagger) / tw.dur))
        if (p < 1) done = false
        child.scale.y = Math.max(0.001, 1 - Math.pow(1 - p, 3))
      })
      if (done) {
        state.projectGroup.children.forEach(child => { child.scale.y = 1 })
        state.buildTween = null
        state.needsRender = true
      }
    }

    const moved = controls.update()
    const animating = state.camTween || state.buildTween ||
      Math.abs(state.nightMix - state.nightTarget) > 0.004
    if (state.visible && (moved || animating || state.needsRender)) {
      renderer.render(scene, camera)
      state.needsRender = false
      if (tier === 'low' && !dprReduced) {
        // Drop to 1x pixel ratio only after sustained slow frames, so the
        // first texture uploads and shader compiles do not trigger it.
        perfWarm++
        if (perfWarm > 30) { perfFrames++; perfTime += dt }
        if (perfFrames >= 90) {
          if (perfTime / perfFrames > 38 && (window.devicePixelRatio || 1) > 1.05) {
            dprReduced = true
            dprCap = 1
            resize()
          }
          perfFrames = 0
          perfTime = 0
          perfWarm = 0
        }
      }
    }
    raf = requestAnimationFrame(tick)
  }

  const onVisibility = () => {
    if (state.disposed) return
    cancelAnimationFrame(raf)
    if (!document.hidden) {
      state.needsRender = true
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }
  document.addEventListener('visibilitychange', onVisibility)
  raf = requestAnimationFrame(tick)

  // stop camera tween when the user grabs the scene
  controls.addEventListener('start', () => { state.camTween = null })

  // ---------------------------------------------------------------- api

  function update(next) {
    if (state.disposed) return null
    state.needsRender = true
    const prev = state.cfg
    const { cfg, status } = previewConfig(next || {}, tier)
    if (Array.isArray(cfg.facadeMix)) cfg.facadeMix = [...cfg.facadeMix]
    state.cfg = cfg
    state.status = status
    const layout = projectLayout(cfg)
    if (layout.width > 60 || layout.depth > 60) {
      status.warnings.push('برای جلوگیری از تداخل با پروژهٔ وسیع، جزئیات محیط اطراف نمایش داده نمی‌شوند.')
    }
    if (cfg.buildings > 1 && ['villa', 'commercial', 'factory', 'warehouse'].includes(cfg.projectType)) {
      status.warnings.push('جزئیات تزئینی اختصاصی فقط در نمای تک‌ساختمانی نمایش داده می‌شوند.')
    }
    notice.textContent = status.warnings.length ? `محدودیت پیش‌نمایش: ${status.warnings.join(' ')}` : ''
    notice.style.display = status.warnings.length ? 'block' : 'none'
    if (!prev || prev.environment !== cfg.environment || prev.buildings !== cfg.buildings || prev.length !== cfg.length || prev.width !== cfg.width) {
      if (state.envGroup) {
        scene.remove(state.envGroup)
        disposeGroup(state.envGroup)
      }
      state.envGroup = buildEnvironment(cfg.environment || 'open', layout)
      scene.add(state.envGroup)
    }
    const geometryChanged = !prev || prev.projectType !== cfg.projectType ||
      prev.buildings !== cfg.buildings || prev.floors !== cfg.floors ||
      prev.length !== cfg.length || prev.width !== cfg.width
    const rebuild = geometryChanged || prev.structure !== cfg.structure || prev.facade !== cfg.facade ||
      JSON.stringify(prev.facadeMix || null) !== JSON.stringify(cfg.facadeMix || null)
    if (rebuild) {
      buildProject(cfg, layout)
      if (geometryChanged) {
        if (prev) fitCamera(false)
        else introFit()
        if (!reduceMotion) state.buildTween = { start: performance.now(), dur: 700, stagger: 110 }
        else state.needsRender = true
      }
      if (prev) playBlip()
    } else {
      updateCameraRange()
    }
    applyNight()
    return getStatus()
  }

  function getStatus() {
    if (!state.status) return null
    const { requested, displayed, limits, warnings } = state.status
    return { requested: { ...requested }, displayed: { ...displayed }, limits: { ...limits }, warnings: [...warnings] }
  }

  function capture() {
    if (state.disposed) return null
    try {
      renderer.render(scene, camera)
      return renderer.domElement.toDataURL('image/png')
    } catch {
      return null
    }
  }

  function dispose() {
    if (state.disposed) return
    state.disposed = true
    cancelAnimationFrame(raf)
    observer.disconnect()
    io?.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
    renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored)
    renderer.domElement.removeEventListener('pointerdown', onDown)
    renderer.domElement.removeEventListener('pointerup', onUp)
    renderer.domElement.removeEventListener('pointercancel', onCancel)
    controls.dispose()
    if (state.projectGroup) {
      scene.remove(state.projectGroup)
      disposeGroup(state.projectGroup)
      state.projectGroup = null
    }
    if (state.envGroup) {
      scene.remove(state.envGroup)
      disposeGroup(state.envGroup)
      state.envGroup = null
    }
    if (state.nightPoints) {
      state.nightPoints.geometry.dispose()
      state.nightPoints.material.dispose()
      scene.remove(state.nightPoints)
      state.nightPoints = null
    }
    texCache.forEach(tex => tex.dispose())
    texCache.clear()
    clonedTexs.forEach(tex => tex.dispose())
    clonedTexs.length = 0
    materialCache.forEach(mat => mat.dispose())
    materialCache.clear()
    sharedMats.forEach(mat => mat.dispose())
    state.projectEmissive = []
    state.envEmissive = []
    state.facadeMats = []
    state.pickables = []
    state.camTween = null
    scene.background = null
    scene.environment = null
    dayBg?.dispose()
    nightBg?.dispose()
    envRT?.dispose()
    pmrem?.dispose()
    dayBg = nightBg = envRT = pmrem = null
    sun.shadow.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement.remove()
    notice.remove()
    if (positionedHost && host.style.position === 'relative') host.style.position = previousPosition
    try { state.audio?.close?.().catch(() => {}) } catch { /* ignore */ }
    state.audio = null
  }

  return {
    update,
    getStatus,
    capture,
    setView,
    resetView,
    setNight(on) { setNight(on) },
    setSound(on) {
      if (state.disposed) return false
      state.sound = Boolean(on)
      if (state.sound && !state.audio) {
        try { state.audio = new (window.AudioContext || window.webkitAudioContext)() } catch { state.sound = false }
      }
      if (state.sound) playBlip()
      return state.sound
    },
    get tier() { return tier },
    dispose
  }
}
