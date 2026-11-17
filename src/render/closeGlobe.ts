import { CELL_NIGHT, CELL_RAMP_FLAT } from '../surface/biomes'
import { cloudCover } from '../surface'
import { TERRAIN, TERRAIN_NIGHT, TERRAIN_RAMP_FLAT } from '../surface/terrain'
import { RING_TABLE_SIZE, ringTable, type RingSpec } from '../surface/rings'
import type { Climate, Surface } from '../surface/types'
import { BAYER4 } from './dither'
import { CLOUD_DAY_RAMP, CLOUD_NIGHT, DEFAULT_TILT, DITHER_BAND, FRESH_GLOW, GIANT_CLASSES, GIANT_SHEAR, LAVA_DAY_GLOW, LAVA_GLOW_INDEX, LAVA_NIGHT_GLOW, RIM_DAY, RIM_NIGHT, RING_BANDS_PER_RADIUS, RING_DARK, RING_RAMP, SHADE_STEPS, TAU, TWILIGHT_BAND, globeLightInto, type GlobeLight } from './globe'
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

const LIGHT_SCRATCH: GlobeLight = { x: 0, y: 0, z: 0 }
const LIGHT_DIR_SCRATCH = { x: 0, y: 0 }
const POINT_SCRATCH = { lonTurns: 0, latFrac: 0 }

export interface CloseGlobeOptions {
  lut?: boolean
}

export interface CloseGlobeStats {
  renders: number
  directRenders: number
  blits: number
  tableBuilds: number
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
  readonly R: number
  readonly half: number
  readonly count: number
  readonly sx: Int32Array
  readonly sy: Int32Array
  readonly u: Float64Array
  readonly v: Float64Array
  readonly z: Float64Array
  readonly disc: Uint8Array
  readonly edge: Float64Array
  readonly lonTurns: Float64Array
  readonly latFrac: Float64Array
}

function buildTable(R: number, half: number): SpriteTable {
  const size = 2 * half
  const invR = 1 / R
  const R2 = R * R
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
  const table: SpriteTable = {
    R,
    half,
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
      }
      e++
    }
  }
  return table
}

function sampleCloud(grid: Float32Array, cols: number, rows: number, lf: number, lat: number): number {
  const fc = lf * cols - 0.5
  const c0 = Math.floor(fc)
  const tc = fc - c0
  const ca = ((c0 % cols) + cols) % cols
  const cb = (ca + 1) % cols
  const fr = lat * rows - 0.5
  const r0 = Math.floor(fr)
  const tr = fr - r0
  const ra = r0 < 0 ? 0 : r0 >= rows ? rows - 1 : r0
  const rb = r0 + 1 < 0 ? 0 : r0 + 1 >= rows ? rows - 1 : r0 + 1
  const top = grid[ra * cols + ca] * (1 - tc) + grid[ra * cols + cb] * tc
  const bottom = grid[rb * cols + ca] * (1 - tc) + grid[rb * cols + cb] * tc
  return top * (1 - tr) + bottom * tr
}

interface FrameKey {
  surface: Surface
  climate: Climate | undefined
  axial: number
  R: number
  half: number
  rot: number
  shear: number
  angle: number
  season: number
  cloud: number
  overlay: number
  level: number
  phaseX: number
  phaseY: number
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
  private key: FrameKey | null = null

  constructor(options: CloseGlobeOptions = {}) {
    this.useLut = options.lut !== false
  }

  draw(fb: Framebuffer, cx: number, cy: number, R: number, slot: PortraitSurface, light: { x: number; y: number }, time: number): boolean {
    const surface = slot.current
    if (surface === null || !(R >= 1)) {
      return false
    }
    const climate = slot.climateMap ?? undefined
    const map = this.mapFor(surface, climate, R)
    const day = slot.day
    const ring = surface.rings ?? null
    const half = Math.ceil(Math.max(R + 1, ring === null ? 0 : ringOuterE(ring, R) * R)) + 2
    const ix = Math.round(cx) - half
    const iy = Math.round(cy) - half

    const rotQ = Math.round((TAU * time) / day * R)
    const shearRate = GIANT_CLASSES.has(surface.cls) ? (TAU / day) * GIANT_SHEAR * time : 0
    const shearQ = Math.round(shearRate * R)
    const angleQ = Math.round((Math.atan2(light.y, light.x) * 180) / Math.PI / LIGHT_QUANTUM_DEG)
    const season = Math.round(slot.orbitSeasonAt(time) * SEASON_STEPS)
    const cloud = climate === undefined ? -1 : Math.floor((time / day) * CLOUD_BUCKETS_PER_DAY)
    const key: FrameKey = {
      surface,
      climate,
      axial: slot.tilt,
      R,
      half,
      rot: rotQ,
      shear: shearQ,
      angle: angleQ,
      season,
      cloud,
      overlay: this.overlayVersion,
      level: map.width,
      phaseX: ix & 3,
      phaseY: iy & 3,
    }
    let rendered = false
    if (!sameKey(this.key, key)) {
      const table = this.tableFor(R, half)
      this.render(table, surface, climate, map, ring, key, day, time)
      this.key = key
      rendered = true
      this.stats.renders++
    }
    this.blit(fb, ix, iy)
    this.stats.blits++
    return rendered
  }

  settle(slot: PortraitSurface, R: number): void {
    const surface = slot.current
    if (surface === null) {
      return
    }
    const detail = this.detailFor(surface, slot.climateMap ?? undefined)
    detail.request(detailWidthFor(R))
    detail.bakeAll()
  }

  private mapFor(surface: Surface, climate: Climate | undefined, R: number): DetailMap {
    const detail = this.detailFor(surface, climate)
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

  private tableFor(R: number, half: number): SpriteTable | null {
    const cached = this.table
    if (cached !== null && cached.R === R && cached.half === half) {
      return cached
    }
    const sameR = R === this.lastR
    this.lastR = R
    if (sameR && this.useLut) {
      this.table = buildTable(R, half)
      this.stats.tableBuilds++
      return this.table
    }
    this.table = null
    return null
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
    table: SpriteTable | null,
    surface: Surface,
    climate: Climate | undefined,
    map: DetailMap,
    ring: RingSpec | null,
    key: FrameKey,
    day: number,
    time: number,
  ): void {
    const R = key.R
    const half = key.half
    this.ensureSprite(2 * half)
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
    s.cloud = climate === undefined ? undefined : cloudCover(surface, climate, time, day)
    s.ramp = climate === undefined ? TERRAIN_RAMP_FLAT : CELL_RAMP_FLAT
    s.night = climate === undefined ? TERRAIN_NIGHT : CELL_NIGHT
    s.splash = surface.splash
    s.glow = surface.glow
    s.hasCells = surface.splash !== undefined || surface.glow !== undefined
    s.atmosphere = surface.atmosphere
    s.emScale = Math.min(1, Math.max(EMISSIVE_MIN, EMISSIVE_REF_R / R))
    s.rimW = Math.max(1, R / 40)

    if (table !== null) {
      this.renderTable(table)
    } else {
      this.renderDirect(R, half)
      this.stats.directRenders++
    }
    if (ring !== null) {
      this.ringPass(ring, R, half, s)
    }
  }

  private renderTable(table: SpriteTable): void {
    const s = this.sh
    const sx = table.sx
    const sy = table.sy
    const U = table.u
    const V = table.v
    const Z = table.z
    const disc = table.disc
    const edge = table.edge
    const lonTurns = table.lonTurns
    const latFrac = table.latFrac
    for (let e = 0; e < table.count; e++) {
      if (disc[e] === 0) {
        this.shadeRim(sx[e], sy[e], U[e], V[e])
      } else {
        this.shadeDisc(s, sx[e], sy[e], U[e], V[e], Z[e], edge[e], lonTurns[e], latFrac[e])
      }
    }
  }

  private renderDirect(R: number, half: number): void {
    const s = this.sh
    const size = 2 * half
    const invR = 1 / R
    const R2 = R * R
    const Rr = (R + 1) * (R + 1)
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
        if (d2 >= R2) {
          this.shadeRim(px, py, u, v)
          continue
        }
        const z = Math.sqrt(1 - d2 * invR * invR)
        surfacePointInto(u, v, z)
        this.shadeDisc(s, px, py, u, v, z, R - Math.sqrt(d2), POINT_SCRATCH.lonTurns, POINT_SCRATCH.latFrac)
      }
    }
  }

  private shadeRim(px: number, py: number, u: number, v: number): void {
    const s = this.sh
    if (s.atmosphere) {
      this.paint(px, py, u * s.lx + v * s.ly > 0 ? RIM_DAY : RIM_NIGHT, 0)
    }
  }

  private shadeDisc(s: Shading, px: number, py: number, u: number, v: number, z: number, edge: number, lonT: number, latF: number): void {
    const dot = u * s.lx + v * s.ly
    const lit = dot + z * s.lz
    const bayer = BAYER4[(((py + s.phY) & 3) << 2) | ((px + s.phX) & 3)]
    if (s.atmosphere && edge < s.rimW && bayer < RIM_DITHER * (1 - edge / s.rimW)) {
      this.paint(px, py, dot > 0 ? RIM_DAY : RIM_NIGHT, 0)
      return
    }
    let lf = lonT + s.rotTurns
    if (s.shearAmp !== 0) {
      lf += s.shearAmp * SHEAR_TABLE[Math.min(SHEAR_BANDS - 1, (latF * SHEAR_BANDS) | 0)]
    }
    lf -= Math.floor(lf)
    let col = Math.floor(lf * s.W)
    if (col >= s.W) {
      col = s.W - 1
    }
    let row = Math.floor(latF * s.H)
    if (row >= s.H) {
      row = s.H - 1
    }
    const tcode = s.code[row * s.W + col]
    let cell = -1
    if (s.hasCells) {
      const cc = Math.min(s.cols - 1, Math.floor(lf * s.cols))
      const cr = Math.min(s.rows - 1, Math.floor(latF * s.rows))
      cell = cr * s.cols + cc
    }
    if (s.cloud !== undefined && sampleCloud(s.cloud, s.cols, s.rows, lf, latF) > bayer) {
      this.paint(px, py, lit <= 0 ? CLOUD_NIGHT : CLOUD_DAY_RAMP[Math.min(3, Math.floor(lit * SHADE_STEPS))], 0)
      return
    }
    const glowHere = s.glow !== undefined && cell >= 0 ? s.glow[cell] : 0
    if (lit <= 0) {
      let strength = tcode === TERRAIN.lava ? LAVA_NIGHT_GLOW : 0
      strength += glowHere * FRESH_GLOW
      const useRamp = lit > -TWILIGHT_BAND && bayer < 1 + lit / TWILIGHT_BAND
      this.paint(px, py, useRamp ? s.ramp[tcode * SHADE_STEPS] : s.night[tcode], strength * s.emScale)
      return
    }
    if (s.splash !== undefined && cell >= 0 && s.splash[cell] > bayer) {
      this.paint(px, py, C.white, 0)
      return
    }
    const sh = lit * SHADE_STEPS
    let k = Math.floor(sh)
    if (k >= SHADE_STEPS) {
      k = SHADE_STEPS - 1
    }
    const f = sh - Math.floor(sh)
    if (k < SHADE_STEPS - 1 && f > 1 - DITHER_BAND && bayer < (f - (1 - DITHER_BAND)) / DITHER_BAND) {
      k++
    }
    let strength = tcode === TERRAIN.lava ? LAVA_DAY_GLOW : 0
    strength += glowHere * FRESH_GLOW
    this.paint(px, py, s.ramp[tcode * SHADE_STEPS + k], strength * s.emScale)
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
        const x0 = Math.max(0, Math.floor(half + lo * R - 0.5) - 1)
        const x1 = Math.min(size - 1, Math.ceil(half + hi * R - 0.5) + 1)
        for (let px = x0; px <= x1; px++) {
          const u = (px + 0.5 - half) / R
          const rho2 = u * u + b2
          if (rho2 < innerE2 || rho2 > outerE2) {
            continue
          }
          const depth = b * sinT
          const screen2 = u * u + v * v
          const inDisc = screen2 < 1
          if (depth >= 0) {
            if (inDisc && depth <= Math.sqrt(1 - screen2)) {
              continue
            }
          } else if (inDisc) {
            continue
          }
          const rho = Math.sqrt(rho2)
          let ti = Math.round((rho - ring.inner) * tableScale)
          ti = ti < 0 ? 0 : ti >= RING_TABLE_SIZE ? RING_TABLE_SIZE - 1 : ti
          if (table[ti] <= BAYER4[(((py + s.phY) & 3) << 2) | ((px + s.phX) & 3)]) {
            continue
          }
          const band = RING_RAMP[Math.floor(rho * RING_BANDS_PER_RADIUS) & 3]
          const colour = !faceLit ? RING_RAMP[0] : ringShadowed(u, v, depth, s.lx, s.ly, s.lz) ? RING_DARK : band
          this.paint(px, py, colour, 0)
        }
      }
    }
  }

  private paint(px: number, py: number, colour: number, strength: number): void {
    const k = py * this.stride + px
    this.index[k] = colour
    this.cover[k] = 1
    const o = k * 3
    this.emissive[o] = LAVA_R * strength
    this.emissive[o + 1] = LAVA_G * strength
    this.emissive[o + 2] = LAVA_B * strength
    if (px < this.spanLo[py]) {
      this.spanLo[py] = px
    }
    if (px > this.spanHi[py]) {
      this.spanHi[py] = px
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
        emissive[e] += sEm[s]
        emissive[e + 1] += sEm[s + 1]
        emissive[e + 2] += sEm[s + 2]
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
    a.axial === b.axial &&
    a.R === b.R &&
    a.half === b.half &&
    a.rot === b.rot &&
    a.shear === b.shear &&
    a.angle === b.angle &&
    a.season === b.season &&
    a.cloud === b.cloud &&
    a.overlay === b.overlay &&
    a.level === b.level &&
    a.phaseX === b.phaseX &&
    a.phaseY === b.phaseY
  )
}

export const closeGlobe = new CloseGlobe()
