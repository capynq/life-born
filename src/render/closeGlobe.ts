import { CELL_NIGHT, CELL_RAMP_FLAT } from '../surface/biomes'
import { cloudCover } from '../surface'
import { TERRAIN, TERRAIN_NIGHT, TERRAIN_RAMP_FLAT } from '../surface/terrain'
import { RING_TABLE_SIZE, ringTable, type RingSpec } from '../surface/rings'
import type { Climate, Surface } from '../surface/types'
import { buildLightCells, orbitAngle, orbitSample, orbitVisibility, ORBIT_BACK, ORBIT_FRONT, type BodyOverlay, type LightCells, type OrbitSample, type OrbitSprite, type PaintLayer, type SurfaceLayer } from '../surface/overlay'
import { BAYER4 } from './dither'
import { CLOUD_DAY_RAMP, CLOUD_NIGHT, DEFAULT_TILT, DITHER_BAND, FRESH_GLOW, GIANT_CLASSES, GIANT_SHEAR, LAVA_DAY_GLOW, LAVA_GLOW_INDEX, LAVA_NIGHT_GLOW, RIM_DAY, RIM_NIGHT, RING_BANDS_PER_RADIUS, RING_RAMP, SHADE_STEPS, TAU, TWILIGHT_BAND, globeLightInto, type GlobeLight } from './globe'
import { detailWidthFor, GlobeDetail, type DetailMap } from './globeDetail'
import type { Framebuffer } from './framebuffer'
import { C, PALETTE_RGB } from './palette'
import type { PortraitSurface } from './surfaceSlot'

const CLOUD_BUCKETS_PER_DAY = 48
const RIM_DITHER = 0.75
const SHEAR_BANDS = 256
const EMISSIVE_REF_R = 21
const EMISSIVE_MIN = 0.25
const LIGHT_QUANTUM_DEG = 1
const SEASON_STEPS = 360
const ORBIT_ARC_MAX = 512
const ORBIT_GLOW = 0.6
const CROSS_OFFSETS = [1, 0, -1, 0, 0, 1, 0, -1]
const COMPANION_CAP = 0.05
const COMPANION_QUANT = 1000
const COMPANION_SPREAD = 0.4
const RING_UNLIT_FACE = C.mist
export const RING_SHADOW = C.steel

const LAVA_R = PALETTE_RGB[LAVA_GLOW_INDEX * 3] / 255
const LAVA_G = PALETTE_RGB[LAVA_GLOW_INDEX * 3 + 1] / 255
const LAVA_B = PALETTE_RGB[LAVA_GLOW_INDEX * 3 + 2] / 255
const VIEW_CT = Math.cos(DEFAULT_TILT)
const VIEW_ST = Math.sin(DEFAULT_TILT)

const SHEAR_TABLE = (() => {
  const out = new Float64Array(SHEAR_BANDS)
  for (let k = 0; k < SHEAR_BANDS; k++) {
    const lat = Math.PI / 2 - ((k + 0.5) * Math.PI) / SHEAR_BANDS
    out[k] = Math.cos(2 * lat)
  }
  return out
})()

const NO_CLOUD = new Float32Array(0)
const NO_CELLS = new Float32Array(0)
const NO_BYTES = new Uint8Array(0)
const NO_PAINT: readonly PaintLayer[] = []
const NO_ORBITS: readonly OrbitSprite[] = []
const ORBIT_SCRATCH: OrbitSample = { u: 0, v: 0, depth: 0 }

const LIGHT_SCRATCH: GlobeLight = { x: 0, y: 0, z: 0 }
const LIGHT_DIR_SCRATCH = { x: 0, y: 0 }
const COMP_LIGHT_SCRATCH: GlobeLight = { x: 0, y: 0, z: 0 }
const COMP_DIR_SCRATCH = { x: 0, y: 0 }
const POINT_SCRATCH = { lonTurns: 0, latFrac: 0 }

export interface CloseGlobeOptions {
  lut?: boolean
}

export interface CompanionLight {
  x: number
  y: number
  strength: number
}

export interface CloseDrawOptions {
  overlay?: BodyOverlay
  viewLon?: number
  clouds?: boolean
  companion?: CompanionLight | null
}

export interface CloseGlobeStats {
  renders: number
  directRenders: number
  blits: number
  tableBuilds: number
}

function wrapTurns(a: number): number {
  return a - TAU * Math.floor(a / TAU)
}

export function closeLightInto(out: GlobeLight, light: { x: number; y: number }, axialTilt: number, season: number): GlobeLight {
  return globeLightInto(out, light, DEFAULT_TILT, axialTilt, season)
}

export function ringShadowed(u: number, v: number, depth: number, lx: number, ly: number, lz: number): boolean {
  const dot = u * lx + v * ly + depth * lz
  const pp = u * u + v * v + depth * depth
  return dot < 0 && pp - dot * dot < 1
}

function surfacePointInto(u: number, v: number, z: number): void {
  const qy = v * VIEW_CT - z * VIEW_ST
  const qz = v * VIEW_ST + z * VIEW_CT
  const lat = Math.asin(qy > 1 ? 1 : qy < -1 ? -1 : qy)
  POINT_SCRATCH.lonTurns = (Math.atan2(qz, u) + Math.PI) / TAU
  POINT_SCRATCH.latFrac = (Math.PI / 2 - lat) / Math.PI
}

interface SpriteTable {
  R: number
  half: number
  count: number
  sx: Int32Array
  sy: Int32Array
  u: Float64Array
  v: Float64Array
  z: Float64Array
  disc: Uint8Array
  edge: Float64Array
  lonTurns: Float64Array
  latFrac: Float64Array
}

function tableCount(R: number, half: number): number {
  const size = 2 * half
  const Rr = (R + 1) * (R + 1)
  let count = 0
  for (let py = 0; py < size; py++) {
    const dy = py + 0.5 - half
    for (let px = 0; px < size; px++) {
      const dx = px + 0.5 - half
      if (dx * dx + dy * dy < Rr) {
        count++
      }
    }
  }
  return count
}

function makeTable(count: number): SpriteTable {
  return {
    R: 0,
    half: 0,
    count,
    sx: new Int32Array(count),
    sy: new Int32Array(count),
    u: new Float64Array(count),
    v: new Float64Array(count),
    z: new Float64Array(count),
    disc: new Uint8Array(count),
    edge: new Float64Array(count),
    lonTurns: new Float64Array(count),
    latFrac: new Float64Array(count),
  }
}

function fillTable(table: SpriteTable, R: number, half: number): void {
  const size = 2 * half
  const invR = 1 / R
  const R2 = R * R
  const Rr = (R + 1) * (R + 1)
  table.R = R
  table.half = half
  let e = 0
  for (let py = 0; py < size; py++) {
    const dy = py + 0.5 - half
    for (let px = 0; px < size; px++) {
      const dx = px + 0.5 - half
      const d2 = dx * dx + dy * dy
      if (d2 >= Rr) {
        continue
      }
      const u = dx * invR
      const v = -dy * invR
      table.sx[e] = px
      table.sy[e] = py
      table.u[e] = u
      table.v[e] = v
      if (d2 < R2) {
        const z = Math.sqrt(1 - d2 * invR * invR)
        surfacePointInto(u, v, z)
        table.disc[e] = 1
        table.z[e] = z
        table.edge[e] = R - Math.sqrt(d2)
        table.lonTurns[e] = POINT_SCRATCH.lonTurns
        table.latFrac[e] = POINT_SCRATCH.latFrac
      } else {
        table.disc[e] = 0
      }
      e++
    }
  }
  table.count = e
}

function buildTable(R: number, half: number): SpriteTable {
  const table = makeTable(tableCount(R, half))
  fillTable(table, R, half)
  return table
}

interface FrameKey {
  surface: Surface
  climate: Climate | undefined
  layers: readonly SurfaceLayer[] | undefined
  body: number
  axial: number
  R: number
  half: number
  rot: number
  shear: number
  angle: number
  season: number
  cloud: number
  clouds: boolean
  overlay: number
  level: number
  phaseX: number
  phaseY: number
  compAngle: number
  compAmt: number
}

interface Shading {
  R: number
  lx: number
  ly: number
  lz: number
  phX: number
  phY: number
  rotTurns: number
  shearAmp: number
  W: number
  H: number
  code: Uint8Array
  cols: number
  rows: number
  cloud: Float32Array | undefined
  ramp: Uint8Array
  night: Uint8Array
  splash: Float32Array | undefined
  glow: Float32Array | undefined
  hasCells: boolean
  atmosphere: boolean
  emScale: number
  rimW: number
  lightOn: boolean
  lAlways: Float32Array
  lAlwaysCol: Uint8Array
  lNight: Float32Array
  lNightCol: Uint8Array
  cx: number
  cy: number
  cz: number
  compAmt: number
}

function blankShading(): Shading {
  return {
    R: 1,
    lx: 0,
    ly: 0,
    lz: 1,
    phX: 0,
    phY: 0,
    rotTurns: 0,
    shearAmp: 0,
    W: 1,
    H: 1,
    code: new Uint8Array(1),
    cols: 1,
    rows: 1,
    cloud: undefined,
    ramp: TERRAIN_RAMP_FLAT,
    night: TERRAIN_NIGHT,
    splash: undefined,
    glow: undefined,
    hasCells: false,
    atmosphere: false,
    emScale: 1,
    rimW: 1,
    lightOn: false,
    lAlways: NO_CELLS,
    lAlwaysCol: NO_BYTES,
    lNight: NO_CELLS,
    lNightCol: NO_BYTES,
    cx: 0,
    cy: 0,
    cz: 0,
    compAmt: 0,
  }
}

export class CloseGlobe {
  readonly stats: CloseGlobeStats = { renders: 0, directRenders: 0, blits: 0, tableBuilds: 0 }
  overlayVersion = 0
  private readonly useLut: boolean
  private detail: GlobeDetail | null = null
  private detailSource: Surface | null = null
  private detailClimate: Climate | undefined = undefined
  private table: SpriteTable | null = null
  private scratch: SpriteTable | null = null
  private direct = false
  private lastR = Number.NaN
  private readonly sh: Shading = blankShading()
  private capacity = 0
  private stride = 0
  private size = 0
  private index = new Uint8Array(0)
  private cover = new Uint8Array(0)
  private emissive = new Float32Array(0)
  private spanLo = new Int32Array(0)
  private spanHi = new Int32Array(0)
  private emissiveLive = false
  private key: FrameKey | null = null
  private bodyVersion = 0
  private builtFor: readonly SurfaceLayer[] | undefined = undefined
  private builtCount = -1
  private lightCells: LightCells | null = null
  private paintSet: readonly PaintLayer[] = NO_PAINT
  private orbits: readonly OrbitSprite[] = NO_ORBITS

  constructor(options: CloseGlobeOptions = {}) {
    this.useLut = options.lut !== false
  }

  draw(fb: Framebuffer, cx: number, cy: number, R: number, slot: PortraitSurface, light: { x: number; y: number }, time: number, options: CloseDrawOptions = {}): boolean {
    const surface = slot.current
    if (surface === null || !(R >= 1)) {
      return false
    }
    const climate = slot.climateMap ?? undefined
    this.prepareOverlay(options.overlay, surface)
    const map = this.mapFor(surface, climate, R)
    const day = slot.day
    const ring = surface.rings ?? null
    const half = Math.ceil(Math.max(R + 1, ring === null ? 0 : ringOuterE(ring, R) * R)) + 2
    const ix = Math.round(cx) - half
    const iy = Math.round(cy) - half

    const view = wrapTurns(options.viewLon ?? 0)
    const rotQ = Math.round(((TAU * time) / day + view) * R)
    const shearRate = GIANT_CLASSES.has(surface.cls) ? (TAU / day) * GIANT_SHEAR * time : 0
    const shearQ = Math.round(shearRate * R)
    const angleQ = Math.round((Math.atan2(light.y, light.x) * 180) / Math.PI / LIGHT_QUANTUM_DEG)
    const season = Math.round(slot.orbitSeasonAt(time) * SEASON_STEPS)
    const clouds = options.clouds ?? true
    const companion = options.companion ?? null
    const compAmt = companion === null ? 0 : Math.round(Math.min(COMPANION_CAP, Math.max(0, companion.strength)) * COMPANION_QUANT)
    const compAngle = compAmt === 0 || companion === null ? 0 : Math.round((Math.atan2(companion.y, companion.x) * 180) / Math.PI / LIGHT_QUANTUM_DEG)
    const cloud = climate === undefined || !clouds ? -1 : Math.floor((time / day) * CLOUD_BUCKETS_PER_DAY)
    const key: FrameKey = {
      surface,
      climate,
      layers: this.builtFor,
      body: this.bodyVersion,
      axial: slot.tilt,
      R,
      half,
      rot: rotQ,
      shear: shearQ,
      angle: angleQ,
      season,
      cloud,
      clouds,
      overlay: this.overlayVersion,
      level: map.width,
      phaseX: ix & 3,
      phaseY: iy & 3,
      compAngle,
      compAmt,
    }
    let rendered = false
    if (!sameKey(this.key, key)) {
      const table = this.geometryFor(R, half)
      this.render(table, surface, climate, map, ring, key, day, time)
      this.key = key
      rendered = true
      this.stats.renders++
    }
    const hasOrbits = this.orbits.length > 0
    const ox = Math.round(cx)
    const oy = Math.round(cy)
    const glow = Math.min(1, Math.max(EMISSIVE_MIN, EMISSIVE_REF_R / R))
    if (hasOrbits) {
      this.orbitPass(fb, ox, oy, R, time, ORBIT_BACK, glow)
    }
    this.blit(fb, ix, iy)
    this.stats.blits++
    if (hasOrbits) {
      this.orbitPass(fb, ox, oy, R, time, ORBIT_FRONT, glow)
    }
    return rendered
  }

  settle(slot: PortraitSurface, R: number, options: CloseDrawOptions = {}): void {
    const surface = slot.current
    if (surface === null) {
      return
    }
    this.prepareOverlay(options.overlay, surface)
    const detail = this.detailFor(surface, slot.climateMap ?? undefined)
    detail.setPaint(this.paintSet, this.bodyVersion)
    detail.request(detailWidthFor(R))
    detail.bakeAll()
  }

  private prepareOverlay(overlay: BodyOverlay | undefined, surface: Surface): void {
    const layers = overlay?.layers
    this.bodyVersion = overlay?.version ?? 0
    const count = surface.cols * surface.rows
    if (layers === this.builtFor && count === this.builtCount) {
      return
    }
    this.builtFor = layers
    this.builtCount = count
    if (layers === undefined) {
      this.lightCells = null
      this.paintSet = NO_PAINT
      this.orbits = NO_ORBITS
      return
    }
    this.lightCells = buildLightCells(layers, count)
    this.paintSet = layers.filter((layer): layer is PaintLayer => layer.kind === 'paint')
    this.orbits = layers.flatMap((layer) => (layer.kind === 'orbit' ? layer.sprites : []))
  }

  private mapFor(surface: Surface, climate: Climate | undefined, R: number): DetailMap {
    const detail = this.detailFor(surface, climate)
    detail.setPaint(this.paintSet, this.bodyVersion)
    const want = detailWidthFor(R)
    if (want > 0) {
      detail.request(want)
    }
    if (detail.pending) {
      detail.step()
    }
    return detail.best
  }

  private detailFor(surface: Surface, climate: Climate | undefined): GlobeDetail {
    if (this.detail === null || this.detailSource !== surface || this.detailClimate !== climate) {
      const warm = this.detailSource === surface && this.detail !== null ? this.detail : undefined
      this.detail = new GlobeDetail(surface, climate, warm)
      this.detailSource = surface
      this.detailClimate = climate
    }
    return this.detail
  }

  private geometryFor(R: number, half: number): SpriteTable {
    const cached = this.table
    if (cached !== null && cached.R === R && cached.half === half) {
      this.direct = false
      return cached
    }
    const sameR = R === this.lastR
    this.lastR = R
    if (sameR && this.useLut) {
      this.table = buildTable(R, half)
      this.stats.tableBuilds++
      this.direct = false
      return this.table
    }
    this.table = null
    this.direct = true
    return this.scratchFor(R, half)
  }

  private scratchFor(R: number, half: number): SpriteTable {
    const count = tableCount(R, half)
    let scratch = this.scratch
    if (scratch === null || scratch.sx.length < count) {
      scratch = makeTable(count)
      this.scratch = scratch
    }
    fillTable(scratch, R, half)
    return scratch
  }

  private ensureSprite(size: number): void {
    if (size > this.capacity) {
      this.capacity = size
      this.stride = size
      this.index = new Uint8Array(size * size)
      this.cover = new Uint8Array(size * size)
      this.emissive = new Float32Array(size * size * 3)
      this.spanLo = new Int32Array(size)
      this.spanHi = new Int32Array(size)
    }
    this.size = size
    for (let y = 0; y < size; y++) {
      this.cover.fill(0, y * this.stride, y * this.stride + size)
    }
    this.spanLo.fill(size, 0, size)
    this.spanHi.fill(-1, 0, size)
  }

  private render(
    table: SpriteTable,
    surface: Surface,
    climate: Climate | undefined,
    map: DetailMap,
    ring: RingSpec | null,
    key: FrameKey,
    day: number,
    time: number,
  ): void {
    const R = key.R
    this.ensureSprite(2 * key.half)
    const s = this.sh
    const angle = (key.angle * LIGHT_QUANTUM_DEG * Math.PI) / 180
    LIGHT_DIR_SCRATCH.x = Math.cos(angle)
    LIGHT_DIR_SCRATCH.y = Math.sin(angle)
    const light = closeLightInto(LIGHT_SCRATCH, LIGHT_DIR_SCRATCH, key.axial, key.season / SEASON_STEPS)
    s.R = R
    s.lx = light.x
    s.ly = light.y
    s.lz = light.z
    s.phX = key.phaseX
    s.phY = key.phaseY
    s.rotTurns = key.rot / R / TAU
    s.shearAmp = key.shear === 0 ? 0 : key.shear / R / TAU
    s.W = map.width
    s.H = map.height
    s.code = map.code
    s.cols = surface.cols
    s.rows = surface.rows
    s.cloud = climate === undefined || !key.clouds ? undefined : cloudCover(surface, climate, time, day)
    s.ramp = climate === undefined ? TERRAIN_RAMP_FLAT : CELL_RAMP_FLAT
    s.night = climate === undefined ? TERRAIN_NIGHT : CELL_NIGHT
    s.splash = surface.splash
    s.glow = surface.glow
    s.hasCells = surface.splash !== undefined || surface.glow !== undefined
    s.atmosphere = surface.atmosphere
    s.emScale = Math.min(1, Math.max(EMISSIVE_MIN, EMISSIVE_REF_R / R))
    s.rimW = Math.max(1, R / 40)
    s.lightOn = this.lightCells !== null
    s.lAlways = this.lightCells?.always ?? NO_CELLS
    s.lAlwaysCol = this.lightCells?.alwaysColour ?? NO_BYTES
    s.lNight = this.lightCells?.night ?? NO_CELLS
    s.lNightCol = this.lightCells?.nightColour ?? NO_BYTES
    if (key.compAmt > 0) {
      const ca = (key.compAngle * LIGHT_QUANTUM_DEG * Math.PI) / 180
      COMP_DIR_SCRATCH.x = Math.cos(ca)
      COMP_DIR_SCRATCH.y = Math.sin(ca)
      const comp = closeLightInto(COMP_LIGHT_SCRATCH, COMP_DIR_SCRATCH, key.axial, key.season / SEASON_STEPS)
      s.cx = comp.x
      s.cy = comp.y
      s.cz = comp.z
      s.compAmt = key.compAmt / COMPANION_QUANT
    } else {
      s.compAmt = 0
    }

    this.shade(table, s)
    if (this.direct) {
      this.stats.directRenders++
    }
    if (ring !== null) {
      this.ringPass(ring, R, key.half, s)
    }
  }

  private shade(table: SpriteTable, s: Shading): void {
    const count = table.count
    const sx = table.sx
    const sy = table.sy
    const U = table.u
    const V = table.v
    const Z = table.z
    const disc = table.disc
    const edge = table.edge
    const lonA = table.lonTurns
    const latA = table.latFrac
    const index = this.index
    const cover = this.cover
    const emissive = this.emissive
    const spanLo = this.spanLo
    const spanHi = this.spanHi
    const stride = this.stride
    const lx = s.lx
    const ly = s.ly
    const lz = s.lz
    const phX = s.phX
    const phY = s.phY
    const rot = s.rotTurns
    const shearAmp = s.shearAmp
    const hasShear = shearAmp !== 0
    const W = s.W
    const H = s.H
    const code = s.code
    const cols = s.cols
    const rows = s.rows
    const hasCloud = s.cloud !== undefined
    const cloudGrid = s.cloud ?? NO_CLOUD
    const ramp = s.ramp
    const night = s.night
    const hasCells = s.hasCells
    const hasSplash = s.splash !== undefined
    const splash = s.splash ?? NO_CELLS
    const hasGlow = s.glow !== undefined
    const glow = s.glow ?? NO_CELLS
    const atmosphere = s.atmosphere
    const emScale = s.emScale
    const rimW = s.rimW
    const hasLight = s.lightOn
    const lAlways = s.lAlways
    const lAlwaysCol = s.lAlwaysCol
    const lNight = s.lNight
    const lNightCol = s.lNightCol
    const hasComp = s.compAmt > 0
    const cdx = s.cx
    const cdy = s.cy
    const cdz = s.cz
    const compSpread = s.compAmt / COMPANION_SPREAD
    let prevRow = -1
    let live = false
    for (let e = 0; e < count; e++) {
      const px = sx[e]
      const py = sy[e]
      if (py !== prevRow) {
        spanLo[py] = px
        prevRow = py
      }
      spanHi[py] = px
      const u = U[e]
      const v = V[e]
      const k = py * stride + px
      if (disc[e] === 0) {
        if (atmosphere) {
          index[k] = u * lx + v * ly > 0 ? RIM_DAY : RIM_NIGHT
          cover[k] = 1
          const o = k * 3
          emissive[o] = 0
          emissive[o + 1] = 0
          emissive[o + 2] = 0
        }
        continue
      }
      const z = Z[e]
      const ed = edge[e]
      const dot = u * lx + v * ly
      const lit = dot + z * lz
      const bayer = BAYER4[(((py + phY) & 3) << 2) | ((px + phX) & 3)]
      let colour = 0
      let strength = 0
      let lightCol = -1
      let lightAmt = 0
      if (atmosphere && ed < rimW && bayer < RIM_DITHER * (1 - ed / rimW)) {
        colour = dot > 0 ? RIM_DAY : RIM_NIGHT
      } else {
        let lf = lonA[e] + rot
        const latF = latA[e]
        if (hasShear) {
          lf += shearAmp * SHEAR_TABLE[Math.min(SHEAR_BANDS - 1, (latF * SHEAR_BANDS) | 0)]
        }
        lf -= Math.floor(lf)
        let col = Math.floor(lf * W)
        if (col >= W) {
          col = W - 1
        }
        let row = Math.floor(latF * H)
        if (row >= H) {
          row = H - 1
        }
        const tcode = code[row * W + col]
        let cell = -1
        if (hasCells || hasLight) {
          const cc = Math.min(cols - 1, Math.floor(lf * cols))
          const cr = Math.min(rows - 1, Math.floor(latF * rows))
          cell = cr * cols + cc
        }
        const glowHere = hasGlow && cell >= 0 ? glow[cell] : 0
        let cloudHit = false
        if (hasCloud) {
          const fc = lf * cols - 0.5
          const c0 = Math.floor(fc)
          const tc = fc - c0
          const ca = ((c0 % cols) + cols) % cols
          const cb = ca + 1 === cols ? 0 : ca + 1
          const fr = latF * rows - 0.5
          const r0 = Math.floor(fr)
          const tr = fr - r0
          const ra = r0 < 0 ? 0 : r0 >= rows ? rows - 1 : r0
          const rb1 = r0 + 1
          const rb = rb1 < 0 ? 0 : rb1 >= rows ? rows - 1 : rb1
          const ia = ra * cols
          const ib = rb * cols
          const top = cloudGrid[ia + ca] * (1 - tc) + cloudGrid[ia + cb] * tc
          const bottom = cloudGrid[ib + ca] * (1 - tc) + cloudGrid[ib + cb] * tc
          cloudHit = top * (1 - tr) + bottom * tr > bayer
        }
        if (cloudHit) {
          colour = lit <= 0 ? CLOUD_NIGHT : CLOUD_DAY_RAMP[Math.min(3, Math.floor(lit * SHADE_STEPS))]
        } else if (lit <= 0) {
          strength = (tcode === TERRAIN.lava ? LAVA_NIGHT_GLOW : 0) + glowHere * FRESH_GLOW
          const useRamp = lit > -TWILIGHT_BAND && bayer < 1 + lit / TWILIGHT_BAND
          let faint = 0
          if (hasComp) {
            const facing = u * cdx + v * cdy + z * cdz
            if (facing > 0) {
              faint = facing * facing * compSpread
            }
          }
          colour = useRamp || bayer < faint ? ramp[tcode * SHADE_STEPS] : night[tcode]
        } else if (hasSplash && cell >= 0 && splash[cell] > bayer) {
          colour = C.white
        } else {
          const sh = lit * SHADE_STEPS
          let kk = Math.floor(sh)
          if (kk >= SHADE_STEPS) {
            kk = SHADE_STEPS - 1
          }
          const f = sh - Math.floor(sh)
          if (kk < SHADE_STEPS - 1 && f > 1 - DITHER_BAND && bayer < (f - (1 - DITHER_BAND)) / DITHER_BAND) {
            kk++
          }
          strength = (tcode === TERRAIN.lava ? LAVA_DAY_GLOW : 0) + glowHere * FRESH_GLOW
          colour = ramp[tcode * SHADE_STEPS + kk]
        }
        if (hasLight && !cloudHit && cell >= 0) {
          let lvl = lAlways[cell]
          let lcol = lAlwaysCol[cell]
          if (lit <= 0 && lNight[cell] > lvl) {
            lvl = lNight[cell]
            lcol = lNightCol[cell]
          }
          if (lvl > bayer) {
            lightCol = lcol
            lightAmt = lvl
            colour = lcol
          }
        }
      }
      index[k] = colour
      cover[k] = 1
      const o = k * 3
      const em = strength * emScale
      if (lightCol < 0) {
        emissive[o] = LAVA_R * em
        emissive[o + 1] = LAVA_G * em
        emissive[o + 2] = LAVA_B * em
        if (em !== 0) {
          live = true
        }
      } else {
        const le = lightAmt * emScale
        const lp = lightCol * 3
        emissive[o] = LAVA_R * em + (PALETTE_RGB[lp] / 255) * le
        emissive[o + 1] = LAVA_G * em + (PALETTE_RGB[lp + 1] / 255) * le
        emissive[o + 2] = LAVA_B * em + (PALETTE_RGB[lp + 2] / 255) * le
        live = true
      }
    }
    this.emissiveLive = live
  }

  private ringPass(ring: RingSpec, R: number, half: number, s: Shading): void {
    const span = ring.outer - ring.inner
    const extra = Math.max(0, (2 / R - span) / 2)
    const innerE = ring.inner - extra
    const outerE = ring.outer + extra
    const innerE2 = innerE * innerE
    const outerE2 = outerE * outerE
    const cosT = Math.cos(ring.tilt)
    const sinT = Math.sin(ring.tilt)
    const faceLit = -s.ly * sinT + s.lz * cosT > 0
    const table = ringTable(ring)
    const tableScale = (RING_TABLE_SIZE - 1) / span
    const size = 2 * half
    const reach = outerE * R
    const yLo = Math.max(0, Math.floor(half - reach * cosT) - 1)
    const yHi = Math.min(size - 1, Math.ceil(half + reach * cosT) + 1)
    const lx = s.lx
    const ly = s.ly
    const lz = s.lz
    const phX = s.phX
    const phY = s.phY
    const index = this.index
    const cover = this.cover
    const emissive = this.emissive
    const spanLo = this.spanLo
    const spanHi = this.spanHi
    const stride = this.stride
    for (let py = yLo; py <= yHi; py++) {
      const v = -(py + 0.5 - half) / R
      const b = v / cosT
      const b2 = b * b
      if (b2 > outerE2) {
        continue
      }
      const uOut = Math.sqrt(outerE2 - b2)
      const uInSq = innerE2 - b2
      const uIn = uInSq > 0 ? Math.sqrt(uInSq) : 0
      const depth = b * sinT
      const screenBase = v * v
      const bayerRow = ((py + phY) & 3) << 2
      const discU = b < 0 && 1 - screenBase > 0 ? Math.sqrt(1 - screenBase) : 0
      let rowLo = spanLo[py]
      let rowHi = spanHi[py]
      for (let seg = 0; seg < 2; seg++) {
        let lo: number
        let hi: number
        if (uIn > 0) {
          lo = seg === 0 ? -uOut : uIn
          hi = seg === 0 ? -uIn : uOut
        } else {
          if (seg === 1) {
            break
          }
          lo = -uOut
          hi = uOut
        }
        for (let part = 0; part < 2; part++) {
          let pLo = lo
          let pHi = hi
          if (discU > 0) {
            if (part === 0) {
              pHi = Math.min(hi, -discU)
            } else {
              pLo = Math.max(lo, discU)
            }
          } else if (part === 1) {
            break
          }
          if (pHi < pLo) {
            continue
          }
          const x0 = Math.max(0, Math.floor(half + pLo * R - 0.5) - 1)
          const x1 = Math.min(size - 1, Math.ceil(half + pHi * R - 0.5) + 1)
          for (let px = x0; px <= x1; px++) {
            const u = (px + 0.5 - half) / R
            const rho2 = u * u + b2
            if (rho2 < innerE2 || rho2 > outerE2) {
              continue
            }
            const screen2 = u * u + screenBase
            if (depth >= 0) {
              if (screen2 < 1 && depth <= Math.sqrt(1 - screen2)) {
                continue
              }
            } else if (screen2 < 1) {
              continue
            }
            const rho = Math.sqrt(rho2)
            let ti = ((rho - ring.inner) * tableScale + 0.5) | 0
            ti = ti < 0 ? 0 : ti >= RING_TABLE_SIZE ? RING_TABLE_SIZE - 1 : ti
            if (table[ti] <= BAYER4[bayerRow | ((px + phX) & 3)]) {
              continue
            }
            let colour: number = RING_UNLIT_FACE
            if (faceLit) {
              const dot = u * lx + v * ly + depth * lz
              const pp = u * u + screenBase + depth * depth
              const shadowed = dot < 0 && pp - dot * dot < 1
              colour = shadowed ? RING_SHADOW : RING_RAMP[((rho * RING_BANDS_PER_RADIUS) | 0) & 3]
            }
            const k = py * stride + px
            index[k] = colour
            cover[k] = 1
            const o = k * 3
            emissive[o] = 0
            emissive[o + 1] = 0
            emissive[o + 2] = 0
            if (px < rowLo) {
              rowLo = px
            }
            if (px > rowHi) {
              rowHi = px
            }
          }
        }
      }
      spanLo[py] = rowLo
      spanHi[py] = rowHi
    }
  }

  private orbitPass(fb: Framebuffer, cx: number, cy: number, R: number, time: number, pass: number, glow: number): void {
    for (const sprite of this.orbits) {
      const angle = orbitAngle(sprite, time)
      if (sprite.glyph === 'arc') {
        const span = sprite.arc ?? 0
        const steps = Math.min(ORBIT_ARC_MAX, Math.ceil(Math.abs(span) * sprite.a * R))
        for (let i = 0; i <= steps; i++) {
          this.orbitGlyph(fb, cx, cy, R, sprite, angle - span * (i / Math.max(1, steps)), pass, glow, false)
        }
      } else {
        this.orbitGlyph(fb, cx, cy, R, sprite, angle, pass, glow, sprite.glyph === 'cross')
      }
    }
  }

  private orbitGlyph(fb: Framebuffer, cx: number, cy: number, R: number, sprite: OrbitSprite, angle: number, pass: number, glow: number, cross: boolean): void {
    const sample = orbitSample(sprite, angle, ORBIT_SCRATCH)
    if (orbitVisibility(sample) !== pass) {
      return
    }
    const x = Math.floor(cx + sample.u * R)
    const y = Math.floor(cy - sample.v * R)
    fb.set(x, y, sprite.color)
    fb.emit(x, y, sprite.color, glow * ORBIT_GLOW)
    if (cross) {
      for (let k = 0; k < CROSS_OFFSETS.length; k += 2) {
        const gx = x + CROSS_OFFSETS[k]
        const gy = y + CROSS_OFFSETS[k + 1]
        fb.set(gx, gy, sprite.color)
        fb.emit(gx, gy, sprite.color, glow * ORBIT_GLOW)
      }
    }
  }

  private blit(fb: Framebuffer, ix: number, iy: number): void {
    const stride = this.stride
    const W = fb.width
    const pixels = fb.pixels
    const emissive = fb.emissive
    const index = this.index
    const cover = this.cover
    const sEm = this.emissive
    const live = this.emissiveLive
    for (let y = 0; y < this.size; y++) {
      const lo = this.spanLo[y]
      const hi = this.spanHi[y]
      if (hi < lo) {
        continue
      }
      const fy = iy + y
      if (fy < 0 || fy >= fb.height) {
        continue
      }
      const x0 = Math.max(lo, -ix)
      const x1 = Math.min(hi, W - 1 - ix)
      for (let x = x0; x <= x1; x++) {
        const k = y * stride + x
        if (cover[k] === 0) {
          continue
        }
        const o = fy * W + ix + x
        pixels[o] = index[k]
        const e = o * 3
        const s = k * 3
        if (live) {
          emissive[e] += sEm[s]
          emissive[e + 1] += sEm[s + 1]
          emissive[e + 2] += sEm[s + 2]
        }
      }
    }
  }
}

function ringOuterE(ring: RingSpec, R: number): number {
  const span = ring.outer - ring.inner
  const extra = Math.max(0, (2 / R - span) / 2)
  return ring.outer + extra
}

function sameKey(a: FrameKey | null, b: FrameKey): boolean {
  return (
    a !== null &&
    a.surface === b.surface &&
    a.climate === b.climate &&
    a.layers === b.layers &&
    a.body === b.body &&
    a.axial === b.axial &&
    a.R === b.R &&
    a.half === b.half &&
    a.rot === b.rot &&
    a.shear === b.shear &&
    a.angle === b.angle &&
    a.season === b.season &&
    a.cloud === b.cloud &&
    a.clouds === b.clouds &&
    a.overlay === b.overlay &&
    a.level === b.level &&
    a.phaseX === b.phaseX &&
    a.phaseY === b.phaseY &&
    a.compAngle === b.compAngle &&
    a.compAmt === b.compAmt
  )
}

export const closeGlobe = new CloseGlobe()
