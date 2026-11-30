// Isometric "steel factory line" scene for the order tracking page.
// Loaded lazily by src/orderJourney.js so three.js stays out of the main bundle.
import * as THREE from 'three'

const STATION_COUNT = 6
const NUM_FA = '۰۱۲۳۴۵۶۷۸۹'
const faNum = value => String(value).replace(/\d/g, d => NUM_FA[+d])

const STATE_COLOR = {
  done: '#4cc38a',
  current: '#f2b544',
  pending: '#7f948a',
  cancelled: '#e0656b'
}

// هر وضعیت سفارش صحنهٔ خودش را دارد: سرعت خط، مسیر پهپاد، نور محوری و رنگ آسمان.
const STATUS_MODES = {
  pending: { tint: '#f2b544', belt: 0.02, cam: 0.10, gear: 0.45, smoke: 0.10, rotor: 26, drone: 'hover', pallet: 0.12 },
  confirmed: { tint: '#4cc38a', belt: 0.06, cam: 0.12, gear: 0.85, smoke: 0.18, rotor: 38, drone: 'patrol', pallet: 0.16 },
  quality_check: { tint: '#5ec2d6', belt: 0.03, cam: 0.09, gear: 0.55, smoke: 0.12, rotor: 32, drone: 'inspect', pallet: 0.10 },
  loading: { tint: '#f08a3c', belt: 0.11, cam: 0.11, gear: 1.05, smoke: 0.26, rotor: 42, drone: 'patrol', pallet: 0.22 },
  shipped: { tint: '#5aa7f0', belt: 0.19, cam: 0.21, gear: 1.35, smoke: 0.32, rotor: 52, drone: 'escort', pallet: 0.34 },
  delivered: { tint: '#2fae62', belt: 0.04, cam: 0.06, gear: 0.40, smoke: 0.10, rotor: 18, drone: 'park', pallet: 0.12 },
  cancelled: { tint: '#e0656b', belt: 0, cam: 0.02, gear: 0, smoke: 0.02, rotor: 6, drone: 'land', pallet: 0.06 }
}

const PALETTES = {
  light: {
    bgTop: '#e9f1e8', bgBottom: '#c6d6c9', fog: '#cfdccf',
    ground: '#243229', groundTop: '#33463c', edge: '#5d7a68',
    belt: '#131f19', slat: '#3d5548', rail: '#4d6357',
    hall: '#dde4dc', hallSide: '#c2cec4', roof: '#75877b',
    metal: '#8e9c93', dark: '#39473f',
    smoke: '#eef4ec', glow: '#9be0bd', lamp: '#ffd79a'
  },
  dark: {
    bgTop: '#0a1712', bgBottom: '#040a07', fog: '#0a1712',
    ground: '#0b1611', groundTop: '#13221a', edge: '#2b4337',
    belt: '#09130e', slat: '#294237', rail: '#35503f',
    hall: '#2a3c32', hallSide: '#213029', roof: '#3c5346',
    metal: '#6f8277', dark: '#1a2821',
    smoke: '#b6d2c0', glow: '#63e2a5', lamp: '#ffcf8a'
  }
}

function gradientTexture (top, bottom) {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, top)
  gradient.addColorStop(1, bottom)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 4, 256)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function smokeTexture () {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
  gradient.addColorStop(0, 'rgba(255,255,255,0.85)')
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.32)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function roundedRectShape (width, height, radius) {
  const shape = new THREE.Shape()
  const x = -width / 2
  const y = -height / 2
  shape.moveTo(x + radius, y)
  shape.lineTo(x + width - radius, y)
  shape.quadraticCurveTo(x + width, y, x + width, y + radius)
  shape.lineTo(x + width, y + height - radius)
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
  shape.lineTo(x + radius, y + height)
  shape.quadraticCurveTo(x, y + height, x, y + height - radius)
  shape.lineTo(x, y + radius)
  shape.quadraticCurveTo(x, y, x + radius, y)
  return shape
}

function gearGeometry (outerRadius, teeth, depth) {
  const root = outerRadius * 0.8
  const step = (Math.PI * 2) / teeth
  const shape = new THREE.Shape()
  let first = true
  for (let i = 0; i < teeth; i++) {
    const base = i * step
    const profile = [
      [root, base + step * 0.06],
      [outerRadius, base + step * 0.2],
      [outerRadius, base + step * 0.36],
      [root, base + step * 0.5]
    ]
    for (const [radius, angle] of profile) {
      const x = Math.cos(angle) * radius
      const y = Math.sin(angle) * radius
      if (first) { shape.moveTo(x, y); first = false } else shape.lineTo(x, y)
    }
  }
  shape.closePath()
  const hole = new THREE.Path()
  hole.absarc(0, 0, outerRadius * 0.24, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 })
}

export function createJourneyStage (host, options = {}) {
  if (!host) throw new Error('Journey stage host is missing')
  const probe = document.createElement('canvas')
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('WebGL unavailable')

  const theme = options.theme === 'dark' ? 'dark' : 'light'
  const P = PALETTES[theme]
  const lowPower = (navigator.deviceMemory && navigator.deviceMemory <= 4) || window.innerWidth < 720
  const reduced = Boolean(options.reduced)
  let disposed = false

  const scene = new THREE.Scene()
  scene.background = gradientTexture(P.bgTop, P.bgBottom)
  scene.fog = new THREE.Fog(new THREE.Color(P.fog), 26, 46)

  const bgCache = new Map([['base', scene.background]])
  const tintedBg = (key, tint) => {
    if (bgCache.has(key)) return bgCache.get(key)
    const top = new THREE.Color(P.bgTop).lerp(new THREE.Color(tint), theme === 'dark' ? 0.22 : 0.12)
    const bottom = new THREE.Color(P.bgBottom).lerp(new THREE.Color(tint), theme === 'dark' ? 0.26 : 0.16)
    const texture = gradientTexture(`#${top.getHexString()}`, `#${bottom.getHexString()}`)
    bgCache.set(key, texture)
    return texture
  }

  const camera = new THREE.OrthographicCamera(-8.9, 8.9, 6.6, -6.6, 0.1, 90)
  camera.position.set(11.6, 10.6, 13.8)
  camera.lookAt(0, 0.9, 0)

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.3 : 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = !lowPower
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  host.appendChild(renderer.domElement)

  const hemi = new THREE.HemisphereLight(new THREE.Color(theme === 'dark' ? '#7fb79a' : '#f4f7ee'), new THREE.Color(theme === 'dark' ? '#11201a' : '#5a6a5f'), theme === 'dark' ? 1.1 : 1.35)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(new THREE.Color(theme === 'dark' ? '#cfe8d9' : '#fff3dc'), theme === 'dark' ? 2.2 : 2.6)
  sun.position.set(9, 15, 10)
  sun.castShadow = !lowPower
  if (!lowPower) {
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.left = -12
    sun.shadow.camera.right = 12
    sun.shadow.camera.top = 12
    sun.shadow.camera.bottom = -12
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 45
    sun.shadow.bias = -0.0005
  }
  scene.add(sun)
  const rim = new THREE.DirectionalLight(new THREE.Color(P.glow), theme === 'dark' ? 0.7 : 0.25)
  rim.position.set(-10, 7, -8)
  scene.add(rim)

  const materials = []
  const geometries = []
  const std = (color, extra = {}) => {
    const material = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.78, metalness: 0.18, ...extra })
    materials.push(material)
    return material
  }
  const box = (w, h, d, material, x, y, z, parent = scene) => {
    const geometry = new THREE.BoxGeometry(w, h, d)
    geometries.push(geometry)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = !lowPower
    mesh.receiveShadow = !lowPower
    parent.add(mesh)
    return mesh
  }

  // ---------------------------------------------------------------- ground plate
  const plateShape = roundedRectShape(17.4, 12.2, 1.7)
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, { depth: 0.5, bevelEnabled: false, curveSegments: 6 })
  geometries.push(plateGeo)
  const plate = new THREE.Mesh(plateGeo, std(P.ground, { roughness: 0.95, metalness: 0.05 }))
  plate.rotation.x = -Math.PI / 2
  plate.position.y = -0.5
  plate.receiveShadow = !lowPower
  scene.add(plate)

  const topShape = roundedRectShape(16.6, 11.4, 1.55)
  const topGeo = new THREE.ExtrudeGeometry(topShape, { depth: 0.06, bevelEnabled: false, curveSegments: 6 })
  geometries.push(topGeo)
  const topPlate = new THREE.Mesh(topGeo, std(P.groundTop, { roughness: 0.92, metalness: 0.06 }))
  topPlate.rotation.x = -Math.PI / 2
  topPlate.position.y = -0.06
  topPlate.receiveShadow = !lowPower
  scene.add(topPlate)

  // ---------------------------------------------------------------- conveyor loop
  const loopPoints = [
    [6.6, -1.8], [6.6, 1.8], [5.2, 3.4], [0, 3.7], [-5.2, 3.4],
    [-6.6, 1.8], [-6.6, -1.8], [-5.2, -3.4], [0, -3.7], [5.2, -3.4]
  ].map(([x, z]) => new THREE.Vector3(x, 0.6, z))
  const loop = new THREE.CatmullRomCurve3(loopPoints, true, 'centripetal', 0.6)

  // edge tubes
  const edgePoints = []
  const samples = 140
  for (let i = 0; i < samples; i++) {
    const t = i / samples
    const point = loop.getPointAt(t)
    const tangent = loop.getTangentAt(t)
    const side = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize().multiplyScalar(0.48)
    edgePoints.push(point.clone().add(side))
    edgePoints.push(point.clone().sub(side))
  }
  const edgeCurveA = new THREE.CatmullRomCurve3(edgePoints.filter((_, i) => i % 2 === 0), true)
  const edgeCurveB = new THREE.CatmullRomCurve3(edgePoints.filter((_, i) => i % 2 === 1), true)
  const edgeMat = std(P.edge, { roughness: 0.5, metalness: 0.6 })
  for (const edgeCurve of [edgeCurveA, edgeCurveB]) {
    const tubeGeo = new THREE.TubeGeometry(edgeCurve, 160, 0.05, 6, true)
    geometries.push(tubeGeo)
    const tube = new THREE.Mesh(tubeGeo, edgeMat)
    tube.castShadow = !lowPower
    scene.add(tube)
  }

  const beltMat = std(P.belt, { roughness: 0.85, metalness: 0.25 })
  const supportMat = std(P.dark, { roughness: 0.7, metalness: 0.35 })
  const supportGeo = new THREE.CylinderGeometry(0.07, 0.09, 0.55, 8)
  geometries.push(supportGeo)
  for (let i = 0; i < 12; i++) {
    const point = loop.getPointAt((i / 12) + 0.02)
    const support = new THREE.Mesh(supportGeo, supportMat)
    support.position.set(point.x, 0.3, point.z)
    support.castShadow = !lowPower
    scene.add(support)
  }

  const slatCount = lowPower ? 64 : 88
  const slatGeo = new THREE.BoxGeometry(0.94, 0.06, 0.34)
  geometries.push(slatGeo)
  const slatMat = std(P.slat, { roughness: 0.82, metalness: 0.2 })
  const slats = []
  for (let i = 0; i < slatCount; i++) {
    const slat = new THREE.Mesh(slatGeo, slatMat)
    slat.castShadow = !lowPower
    scene.add(slat)
    slats.push(slat)
    const beltSlat = new THREE.Mesh(slatGeo, beltMat)
    beltSlat.position.y = -0.08
    beltSlat.receiveShadow = !lowPower
    slat.add(beltSlat)
  }

  const placeSlat = (slat, t) => {
    const point = loop.getPointAt(t)
    const tangent = loop.getTangentAt(t)
    slat.position.set(point.x, 0.6, point.z)
    slat.rotation.y = Math.atan2(tangent.x, tangent.z)
  }
  slats.forEach((slat, i) => placeSlat(slat, i / slatCount))

  // ---------------------------------------------------------------- stations
  const stationPoints = []
  for (let i = 0; i < STATION_COUNT; i++) stationPoints.push(loop.getPointAt(i / STATION_COUNT))

  const platformMat = std(P.groundTop, { roughness: 0.6, metalness: 0.3 })
  const markers = []
  const hitMeshes = []
  for (let i = 0; i < STATION_COUNT; i++) {
    const point = stationPoints[i]
    const outward = new THREE.Vector3(point.x, 0, point.z).normalize()
    const anchor = new THREE.Vector3(point.x + outward.x * 1.32, 0, point.z + outward.z * 1.32)

    const group = new THREE.Group()
    group.position.set(anchor.x, 0, anchor.z)
    group.rotation.y = Math.atan2(outward.x, outward.z)
    scene.add(group)

    const platform = box(1.5, 0.32, 1.5, platformMat, 0, 0.16, 0, group)
    platform.userData.station = i
    hitMeshes.push(platform)

    const ringGeo = new THREE.TorusGeometry(0.46, 0.055, 10, 36)
    geometries.push(ringGeo)
    const ringMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(STATE_COLOR.pending), emissive: new THREE.Color(STATE_COLOR.pending), emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.4 })
    materials.push(ringMat)
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.38
    group.add(ring)

    const beaconGeo = new THREE.OctahedronGeometry(0.17)
    geometries.push(beaconGeo)
    const beaconMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(STATE_COLOR.pending), emissive: new THREE.Color(STATE_COLOR.pending), emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.4 })
    materials.push(beaconMat)
    const beacon = new THREE.Mesh(beaconGeo, beaconMat)
    beacon.position.y = 1.72
    group.add(beacon)

    const mastGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.2, 6)
    geometries.push(mastGeo)
    const mast = new THREE.Mesh(mastGeo, std(P.edge, { metalness: 0.7, roughness: 0.4 }))
    mast.position.y = 1.1
    group.add(mast)

    const pylon = new THREE.PointLight(new THREE.Color(STATE_COLOR.pending), 0, 4, 2)
    pylon.position.set(0, 0.9, 0)
    group.add(pylon)

    markers.push({
      index: i,
      group,
      ring,
      ringMat,
      beacon,
      beaconMat,
      pylon,
      anchor: new THREE.Vector3(anchor.x, 2.02, anchor.z),
      basePosition: new THREE.Vector3(anchor.x, 0, anchor.z)
    })
  }

  const currentLight = new THREE.PointLight(new THREE.Color(STATE_COLOR.current), theme === 'dark' ? 4 : 2.2, 6.5, 2)
  currentLight.position.set(6, 1.4, -1.5)
  scene.add(currentLight)

  // ---------------------------------------------------------------- machine hall
  const hall = new THREE.Group()
  scene.add(hall)
  box(3.7, 0.3, 2.5, std(P.hallSide, { roughness: 0.7, metalness: 0.25 }), 0, 0.15, 0, hall)
  const hallBody = box(3.3, 1.6, 2.1, std(P.hall, { roughness: 0.6, metalness: 0.28 }), 0, 1.1, 0, hall)
  hallBody.userData.station = -1

  const roofShape = new THREE.Shape()
  roofShape.moveTo(-1.35, 0)
  roofShape.lineTo(1.35, 0)
  roofShape.lineTo(0, 0.95)
  roofShape.closePath()
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 3.3, bevelEnabled: false })
  geometries.push(roofGeo)
  const roof = new THREE.Mesh(roofGeo, std(P.roof, { roughness: 0.65, metalness: 0.28, flatShading: true }))
  roof.rotation.y = Math.PI / 2
  roof.position.set(-1.65, 1.9, 0)
  roof.castShadow = !lowPower
  hall.add(roof)

  // front wall details (facing +z)
  const windowMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(P.lamp), emissive: new THREE.Color(P.lamp), emissiveIntensity: theme === 'dark' ? 1.7 : 0.7, roughness: 0.3, metalness: 0.2 })
  materials.push(windowMat)
  for (const x of [-1.15, 0.35]) {
    box(0.62, 0.34, 0.05, windowMat, x, 0.62, 1.06, hall)
  }
  box(0.52, 0.62, 0.05, std(P.dark, { metalness: 0.5, roughness: 0.5 }), 1.15, 0.62, 1.06, hall)

  const gearMatA = std(P.metal, { roughness: 0.4, metalness: 0.75 })
  const gearMatB = std(theme === 'dark' ? '#8fa599' : '#aab6ad', { roughness: 0.35, metalness: 0.8 })
  const gearAGeo = gearGeometry(0.52, 14, 0.14)
  const gearBGeo = gearGeometry(0.34, 10, 0.14)
  geometries.push(gearAGeo, gearBGeo)
  const gearA = new THREE.Mesh(gearAGeo, gearMatA)
  gearA.position.set(-0.62, 1.2, 1.08)
  gearA.castShadow = !lowPower
  hall.add(gearA)
  const gearB = new THREE.Mesh(gearBGeo, gearMatB)
  gearB.position.set(0.36, 1.02, 1.08)
  gearB.castShadow = !lowPower
  hall.add(gearB)
  const axleGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10)
  geometries.push(axleGeo)
  for (const [x, y] of [[-0.62, 1.2], [0.36, 1.02]]) {
    const axle = new THREE.Mesh(axleGeo, gearMatA)
    axle.rotation.x = Math.PI / 2
    axle.position.set(x, y, 1.0)
    hall.add(axle)
  }

  // chimney + smoke (stand-alone stack beside the hall so the plume stays visible)
  const chimney = new THREE.Group()
  chimney.position.set(-2.15, 0, -1.05)
  scene.add(chimney)
  box(0.8, 0.18, 0.8, std(P.dark, { roughness: 0.7, metalness: 0.4 }), 0, 0.09, 0, chimney)
  const chimneyGeo = new THREE.CylinderGeometry(0.22, 0.32, 3.0, 14)
  geometries.push(chimneyGeo)
  const chimneyMesh = new THREE.Mesh(chimneyGeo, std(P.hallSide, { roughness: 0.6, metalness: 0.3 }))
  chimneyMesh.position.y = 1.55
  chimneyMesh.castShadow = !lowPower
  chimney.add(chimneyMesh)
  const bandGeo = new THREE.TorusGeometry(0.28, 0.035, 8, 24)
  geometries.push(bandGeo)
  for (const y of [1.05, 2.05]) {
    const band = new THREE.Mesh(bandGeo, std(P.roof, { roughness: 0.5, metalness: 0.55 }))
    band.rotation.x = Math.PI / 2
    band.position.y = y
    chimney.add(band)
  }
  const capGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.12, 14)
  geometries.push(capGeo)
  const cap = new THREE.Mesh(capGeo, std(P.roof, { roughness: 0.5, metalness: 0.5 }))
  cap.position.y = 3.06
  chimney.add(cap)

  const smokeTex = smokeTexture()
  const smokeCount = lowPower ? 10 : 15
  const smoke = []
  const smokeOrigin = new THREE.Vector3(-2.15, 3.18, -1.05)
  for (let i = 0; i < smokeCount; i++) {
    const material = new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(P.smoke), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })
    materials.push(material)
    const sprite = new THREE.Sprite(material)
    scene.add(sprite)
    smoke.push({ sprite, phase: i / smokeCount, drift: (i % 3) - 1 })
  }
  const placeSmoke = (item, phase) => {
    const p = (phase + item.phase) % 1
    const spread = 0.14 + p * 0.42
    item.sprite.position.set(
      smokeOrigin.x + Math.sin(p * 5.6 + item.drift) * spread + p * 0.8,
      smokeOrigin.y + p * 2.9,
      smokeOrigin.z + Math.cos(p * 4.4 + item.drift) * spread * 0.6
    )
    const scale = 0.34 + p * 1.15
    item.sprite.scale.set(scale, scale, 1)
    item.sprite.material.opacity = (p < 0.1 ? p / 0.1 : 1) * (1 - p) * (1 - p) * 0.5
  }
  smoke.forEach(item => placeSmoke(item, 0.05))

  // side shed with sawtooth roof
  const shed = new THREE.Group()
  shed.position.set(-4.25, 0, -1.25)
  scene.add(shed)
  box(2.2, 1.05, 1.5, std(P.hall, { roughness: 0.65, metalness: 0.25 }), 0, 0.62, 0, shed)
  const shedRoof = box(2.4, 0.1, 1.7, std(P.roof, { roughness: 0.6, metalness: 0.3 }), 0, 1.2, 0, shed)
  shedRoof.rotation.z = 0.06
  for (let i = -1; i <= 1; i++) {
    box(0.5, 0.05, 1.1, windowMat, i * 0.62, 1.28, 0, shed)
  }

  // ---------------------------------------------------------------- props
  const steelMat = std(P.metal, { roughness: 0.42, metalness: 0.8 })
  const coilMat = std(theme === 'dark' ? '#7d9186' : '#9aa7a0', { roughness: 0.38, metalness: 0.85 })
  const woodMat = std(theme === 'dark' ? '#6b4f36' : '#a97c52', { roughness: 0.9, metalness: 0.02 })
  const rodGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.5, 8)
  geometries.push(rodGeo)
  const crateGeo = new THREE.BoxGeometry(0.52, 0.4, 0.52)
  geometries.push(crateGeo)
  const coilGeo = new THREE.TorusGeometry(0.32, 0.12, 10, 24)
  geometries.push(coilGeo)

  const yard = [
    { x: -3.35, z: 1.55, kind: 'rods' },
    { x: 3.45, z: -1.6, kind: 'coils' },
    { x: -3.0, z: -2.35, kind: 'crates' },
    { x: 3.7, z: 1.7, kind: 'rods' },
    { x: 1.35, z: 2.55, kind: 'coils' }
  ]
  for (const spot of yard) {
    const group = new THREE.Group()
    group.position.set(spot.x, 0, spot.z)
    scene.add(group)
    if (spot.kind === 'rods') {
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 4; col++) {
          const rod = new THREE.Mesh(rodGeo, steelMat)
          rod.rotation.z = Math.PI / 2
          rod.rotation.y = (row % 2) * 0.05
          rod.position.set(0, 0.1 + row * 0.16, -0.24 + col * 0.16)
          rod.castShadow = !lowPower
          group.add(rod)
        }
      }
    } else if (spot.kind === 'coils') {
      for (let i = 0; i < 3; i++) {
        const coil = new THREE.Mesh(coilGeo, coilMat)
        coil.rotation.x = Math.PI / 2
        coil.position.set((i - 1) * 0.72, 0.12, 0)
        coil.castShadow = !lowPower
        group.add(coil)
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const crate = new THREE.Mesh(crateGeo, woodMat)
        crate.position.set((i % 2) * 0.58 - 0.29, 0.2 + Math.floor(i / 2) * 0.4, 0)
        crate.castShadow = !lowPower
        group.add(crate)
      }
    }
  }

  // ---------------------------------------------------------------- rail & shuttle
  const railZ = 5.15
  const tieGeo = new THREE.BoxGeometry(0.14, 0.07, 0.62)
  geometries.push(tieGeo)
  const tieMat = std(P.dark, { roughness: 0.9, metalness: 0.1 })
  for (let i = 0; i < 24; i++) {
    const tie = new THREE.Mesh(tieGeo, tieMat)
    tie.position.set(-7.2 + i * 0.62, 0.5, railZ)
    tie.castShadow = !lowPower
    scene.add(tie)
  }
  const railGeo = new THREE.BoxGeometry(16, 0.07, 0.07)
  geometries.push(railGeo)
  const railMat = std(P.rail, { roughness: 0.35, metalness: 0.85 })
  for (const offset of [-0.24, 0.24]) {
    const rail = new THREE.Mesh(railGeo, railMat)
    rail.position.set(0, 0.6, railZ + offset)
    scene.add(rail)
  }

  const shuttle = new THREE.Group()
  shuttle.position.set(-1.8, 0.72, railZ)
  scene.add(shuttle)
  box(1.0, 0.14, 0.56, std(P.dark, { roughness: 0.5, metalness: 0.5 }), 0, 0, 0, shuttle)
  box(0.7, 0.1, 0.4, woodMat, 0, 0.12, 0, shuttle)
  const shuttleCoil = new THREE.Mesh(coilGeo, coilMat)
  shuttleCoil.rotation.x = Math.PI / 2
  shuttleCoil.scale.setScalar(0.85)
  shuttleCoil.position.y = 0.3
  shuttleCoil.castShadow = !lowPower
  shuttle.add(shuttleCoil)

  // yard lamps
  const lampMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(P.lamp), emissive: new THREE.Color(P.lamp), emissiveIntensity: 1.8, roughness: 0.3 })
  materials.push(lampMat)
  const lampPoleGeo = new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6)
  geometries.push(lampPoleGeo)
  const lampPoleMat = std(P.dark, { metalness: 0.6, roughness: 0.5 })
  for (const [x, z] of [[-7.4, 4.4], [7.4, 4.4]]) {
    const pole = new THREE.Mesh(lampPoleGeo, lampPoleMat)
    pole.position.set(x, 0.75, z)
    scene.add(pole)
    const bulbGeo = new THREE.SphereGeometry(0.11, 10, 8)
    geometries.push(bulbGeo)
    const bulb = new THREE.Mesh(bulbGeo, lampMat)
    bulb.position.set(x, 1.56, z)
    scene.add(bulb)
  }

  // ---------------------------------------------------------------- package on the belt
  const pallet = new THREE.Group()
  scene.add(pallet)
  box(0.86, 0.1, 0.66, woodMat, 0, 0.06, 0, pallet)
  const bundleMat = std(theme === 'dark' ? '#93a89b' : '#bcc7c0', { roughness: 0.32, metalness: 0.85 })
  for (let i = 0; i < 3; i++) {
    const bundle = new THREE.Mesh(rodGeo, bundleMat)
    bundle.scale.set(1, 0.62, 0.62)
    bundle.rotation.z = Math.PI / 2
    bundle.position.set(0, 0.2 + i * 0.11, -0.12 + i * 0.12)
    bundle.castShadow = !lowPower
    pallet.add(bundle)
  }
  const strapGeo = new THREE.BoxGeometry(0.88, 0.02, 0.05)
  geometries.push(strapGeo)
  const strapMat = std('#f2b544', { roughness: 0.5, metalness: 0.3 })
  for (const z of [-0.18, 0.18]) {
    const strap = new THREE.Mesh(strapGeo, strapMat)
    strap.position.set(0, 0.5, z)
    pallet.add(strap)
  }

  // ---------------------------------------------------------------- drone
  const drone = new THREE.Group()
  scene.add(drone)
  const droneBodyMat = std(P.dark, { roughness: 0.4, metalness: 0.6 })
  box(0.32, 0.12, 0.32, droneBodyMat, 0, 0, 0, drone)
  const armGeo = new THREE.BoxGeometry(0.46, 0.03, 0.06)
  geometries.push(armGeo)
  const rotors = []
  const rotorGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.015, 16)
  geometries.push(rotorGeo)
  const rotorMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(P.metal), transparent: true, opacity: 0.55, roughness: 0.4, metalness: 0.5 })
  materials.push(rotorMat)
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + (Math.PI / 2) * i
    const arm = new THREE.Mesh(armGeo, droneBodyMat)
    arm.rotation.y = -angle
    arm.position.set(Math.cos(angle) * 0.24, 0.02, Math.sin(angle) * 0.24)
    drone.add(arm)
    const rotor = new THREE.Mesh(rotorGeo, rotorMat)
    rotor.position.set(Math.cos(angle) * 0.4, 0.06, Math.sin(angle) * 0.4)
    drone.add(rotor)
    rotors.push(rotor)
  }
  const droneLampMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#ff5f57'), emissive: new THREE.Color('#ff5f57'), emissiveIntensity: 2, roughness: 0.3 })
  materials.push(droneLampMat)
  const droneLampGeo = new THREE.SphereGeometry(0.045, 8, 6)
  geometries.push(droneLampGeo)
  const droneLamp = new THREE.Mesh(droneLampGeo, droneLampMat)
  droneLamp.position.y = -0.09
  drone.add(droneLamp)
  drone.position.set(1.4, 4.4, 0.6)

  // ---------------------------------------------------------------- labels overlay
  const labelsEl = options.labelsEl
  const labelNodes = []
  if (labelsEl) {
    labelsEl.innerHTML = ''
    for (let i = 0; i < STATION_COUNT; i++) {
      const node = document.createElement('span')
      node.className = 'journey-label is-pending'
      node.innerHTML = `<i>${faNum(i + 1)}</i><b></b>`
      node.addEventListener('pointerdown', event => { event.stopPropagation() })
      node.addEventListener('click', () => options.onSelect?.(i))
      labelsEl.appendChild(node)
      labelNodes.push(node)
    }
  }

  const setLabelTitles = model => {
    labelNodes.forEach((node, i) => {
      const title = model?.stations?.[i]?.title
      if (title && node.querySelector('b').textContent !== title) node.querySelector('b').textContent = title
    })
  }

  // ---------------------------------------------------------------- state & animation
  const state = {
    paused: false,
    time: 0,
    belt: 0,
    smokePhase: 0.05,
    palletT: 0,
    targetT: 0,
    spot: -1,
    spotUntil: 0,
    model: null,
    shuttleT: 0,
    mode: STATUS_MODES.pending,
    modeKey: 'pending',
    landY: 4.3
  }
  const animating = () => !state.paused && !reduced && !document.hidden

  const tmpVector = new THREE.Vector3()
  const droneTarget = new THREE.Vector3()
  const droneTargetFor = mode => {
    switch (mode.drone) {
      case 'inspect': {
        const marker = markers[state.model?.currentIndex ?? 0]
        return droneTarget.set(marker.basePosition.x, 2.55 + Math.sin(state.time * 2) * 0.1, marker.basePosition.z)
      }
      case 'escort': {
        const point = loop.getPointAt(((state.palletT % 1) + 1) % 1)
        return droneTarget.set(point.x, 2.35 + Math.sin(state.time * 3) * 0.08, point.z)
      }
      case 'park':
        return droneTarget.set(-4.6, 2.7 + Math.sin(state.time * 1.1) * 0.07, 4.3)
      case 'land':
        return droneTarget.set(-4.6, state.landY, 4.3)
      case 'patrol': {
        const orbit = state.time * 0.32
        return droneTarget.set(Math.cos(orbit) * 3.2, 3.6 + Math.sin(state.time * 0.9) * 0.14, 0.8 + Math.sin(orbit) * 2.4)
      }
      default: {
        const orbit = state.time * 0.32
        return droneTarget.set(Math.cos(orbit) * 1.6, 4.3 + Math.sin(state.time * 0.9) * 0.16, 0.8 + Math.sin(orbit) * 1.4)
      }
    }
  }
  const movePallet = () => {
    const t = ((state.palletT % 1) + 1) % 1
    const point = loop.getPointAt(t)
    const tangent = loop.getTangentAt(t)
    pallet.position.set(point.x, 0.68, point.z)
    pallet.rotation.y = Math.atan2(tangent.x, tangent.z)
  }
  movePallet()

  const positionLabels = () => {
    if (!labelsEl) return
    const width = host.clientWidth
    const height = host.clientHeight
    if (!width || !height) return
    const placed = []
    for (let i = 0; i < markers.length; i++) {
      const node = labelNodes[i]
      if (!node) continue
      tmpVector.copy(markers[i].anchor).project(camera)
      if (tmpVector.z > 1) { node.style.display = 'none'; continue }
      let x = (tmpVector.x * 0.5 + 0.5) * width
      let y = (-tmpVector.y * 0.5 + 0.5) * height
      if (x < -40 || x > width + 40 || y < -20 || y > height + 40) { node.style.display = 'none'; continue }
      const halfWidth = (node.offsetWidth || 90) / 2 + 6
      for (let pass = 0; pass < 3; pass++) {
        const clash = placed.find(item => Math.abs(item.x - x) < item.half + halfWidth && Math.abs(item.y - y) < 24)
        if (!clash) break
        y = clash.y - 27
      }
      placed.push({ x, y, half: halfWidth })
      node.style.display = ''
      node.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    }
  }

  let raf = 0
  let last = 0
  const renderOnce = () => {
    renderer.render(scene, camera)
    positionLabels()
  }
  const loopFrame = now => {
    raf = 0
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
    last = now
    if (animating()) {
      advance(dt)
      renderOnce()
      schedule()
    } else {
      renderOnce()
    }
  }
  const schedule = () => {
    if (raf || disposed) return
    last = performance.now()
    raf = requestAnimationFrame(loopFrame)
  }
  const wake = () => {
    if (animating()) schedule()
    else renderOnce()
  }

  const advance = dt => {
    const mode = state.mode
    state.time += dt
    camera.position.set(
      11.6 + Math.sin(state.time * mode.cam) * 0.34,
      10.6 + Math.sin(state.time * mode.cam * 0.73) * 0.22,
      13.8 + Math.cos(state.time * mode.cam * 0.88) * 0.36
    )
    camera.lookAt(0, 0.9, 0)

    gearA.rotation.z += dt * 0.65 * mode.gear
    gearB.rotation.z -= dt * 0.99 * mode.gear

    state.belt = (state.belt + dt * mode.belt) % 1
    for (let i = 0; i < slats.length; i++) placeSlat(slats[i], (i / slats.length + state.belt) % 1)

    if (Math.abs(state.targetT - state.palletT) > 0.0004) {
      const direction = Math.sign(state.targetT - state.palletT)
      const step = Math.min(Math.abs(state.targetT - state.palletT), dt * mode.pallet)
      state.palletT += direction * step
      movePallet()
    }

    rotors.forEach((rotor, i) => { rotor.rotation.y += dt * (i % 2 ? -mode.rotor : mode.rotor) })
    if (mode.drone === 'land') state.landY = Math.max(0.5, state.landY - dt * 0.9)
    drone.position.lerp(droneTargetFor(mode), 1 - Math.exp(-dt * 2.4))
    drone.rotation.y = -state.time * 0.25 + Math.PI / 2

    state.smokePhase = (state.smokePhase + dt * mode.smoke) % 1
    smoke.forEach(item => placeSmoke(item, state.smokePhase))

    state.shuttleT += dt * (0.4 + mode.gear * 0.8)
    const shuttleX = Math.sin(state.shuttleT * 0.24) * 6.3
    shuttle.position.x = shuttleX
    shuttleCoil.rotation.z += dt * mode.gear

    const pulse = 1 + Math.sin(state.time * 4.2) * 0.1
    markers.forEach(marker => {
      const isCurrent = marker.index === state.model?.currentIndex && !state.model?.cancelled
      const focused = marker.index === state.spot && state.time * 1000 < state.spotUntil
      marker.ring.scale.setScalar(isCurrent ? pulse : focused ? pulse * 1.18 : 1)
      marker.beacon.position.y = 1.72 + Math.sin(state.time * 2.4 + marker.index) * 0.08
      marker.beacon.rotation.y += dt * 1.6
      if (isCurrent) currentLight.position.set(marker.basePosition.x, 1.5, marker.basePosition.z)
    })
  }

  // ---------------------------------------------------------------- order binding
  const setMarkerState = (marker, stationState) => {
    const color = new THREE.Color(STATE_COLOR[stationState] || STATE_COLOR.pending)
    marker.ringMat.color.copy(color)
    marker.ringMat.emissive.copy(color)
    marker.ringMat.emissiveIntensity = stationState === 'current' ? 1.6 : stationState === 'done' ? 0.9 : 0.35
    marker.beaconMat.color.copy(color)
    marker.beaconMat.emissive.copy(color)
    marker.beaconMat.emissiveIntensity = stationState === 'current' ? 2.4 : stationState === 'done' ? 1.1 : 0.5
    marker.pylon.color.copy(color)
    marker.pylon.intensity = stationState === 'current' ? (theme === 'dark' ? 3 : 1.4) : 0
  }

  const setOrder = (model, config = {}) => {
    state.model = model
    setLabelTitles(model)
    const statusKey = model?.cancelled ? 'cancelled' : (STATUS_MODES[model?.status] ? model.status : 'pending')
    const mode = STATUS_MODES[statusKey]
    state.mode = mode
    state.modeKey = statusKey
    scene.background = bgCache.get(statusKey) || tintedBg(statusKey, mode.tint)
    scene.fog.color.copy(new THREE.Color(P.fog).lerp(new THREE.Color(mode.tint), theme === 'dark' ? 0.2 : 0.12))
    currentLight.color.set(mode.tint)
    host.dataset.mode = statusKey
    for (const marker of markers) {
      const station = model?.stations?.[marker.index]
      setMarkerState(marker, station?.state || 'pending')
      const node = labelNodes[marker.index]
      if (node && station?.state) {
        node.className = `journey-label is-${station.state}${marker.index === model.currentIndex ? ' is-now' : ''}`
      }
    }
    const index = Math.max(0, Math.min(STATION_COUNT - 1, model?.currentIndex ?? 0))
    state.targetT = index / STATION_COUNT
    if (config.instant || reduced || state.paused) {
      state.palletT = state.targetT
      movePallet()
      drone.position.copy(droneTargetFor(mode))
    }
    const active = markers[index]
    if (active) currentLight.position.set(active.basePosition.x, 1.5, active.basePosition.z)
    wake()
  }

  const focusStation = index => {
    if (!Number.isInteger(index) || !markers[index]) return
    state.spot = index
    state.spotUntil = state.time * 1000 + 2600
    labelNodes.forEach((node, i) => node.classList.toggle('is-focus', i === index))
    window.setTimeout(() => labelNodes[index]?.classList.remove('is-focus'), 2400)
    wake()
  }

  const setPaused = value => {
    state.paused = Boolean(value)
    if (state.paused) { renderOnce() } else { schedule() }
  }

  // pointer picking on stations
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const onPointerUp = event => {
    const rect = renderer.domElement.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)
    const hit = raycaster.intersectObjects(hitMeshes, false)[0]
    if (hit) {
      const index = hit.object.userData.station
      focusStation(index)
      options.onSelect?.(index)
    }
  }
  renderer.domElement.addEventListener('pointerup', onPointerUp)

  // ---------------------------------------------------------------- resize & lifecycle
  const resize = () => {
    const width = host.clientWidth
    const height = host.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, true)
    const aspect = width / height
    const needWidth = 18.2
    const needHeight = 13.4
    let halfW = needWidth / 2
    let halfH = needHeight / 2
    if (aspect > needWidth / needHeight) halfW = halfH * aspect
    else halfH = halfW / aspect
    camera.left = -halfW
    camera.right = halfW
    camera.top = halfH
    camera.bottom = -halfH
    camera.updateProjectionMatrix()
    renderOnce()
  }
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
  observer?.observe(host)
  const onVisibility = () => { if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0 } } else { wake() } }
  document.addEventListener('visibilitychange', onVisibility)

  const dispose = () => {
    if (disposed) return
    disposed = true
    if (raf) { cancelAnimationFrame(raf); raf = 0 }
    observer?.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    renderer.domElement.removeEventListener('pointerup', onPointerUp)
    labelsEl?.replaceChildren()
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
    smokeTex.dispose()
    bgCache.forEach(texture => texture.dispose())
    scene.traverse(object => {
      if (object.geometry && !geometries.includes(object.geometry)) object.geometry.dispose()
    })
    renderer.dispose()
    renderer.domElement.remove()
  }

  resize()
  renderOnce()
  wake()

  return { setOrder, setPaused, focus: focusStation, dispose }
}
