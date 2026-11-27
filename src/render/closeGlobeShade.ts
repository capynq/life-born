import { TERRAIN, TERRAIN_NIGHT, TERRAIN_RAMP_FLAT } from '../surface/terrain'
import { BAYER4 } from './dither'
import { CLOUD_DAY_RAMP, CLOUD_NIGHT, DEFAULT_TILT, DITHER_BAND, FRESH_GLOW, HEAT_DAY_GLOW, HEAT_NIGHT_GLOW, LAVA_DAY_GLOW, LAVA_GLOW_INDEX, LAVA_NIGHT_GLOW, RIM_DAY, RIM_DAY_PALE, RIM_NIGHT, RIM_NIGHT_PALE, SHADE_STEPS, TWILIGHT_BAND, globeLightInto, type GlobeLight } from './globe'
import { C, PALETTE_RGB, PALETTE_SIZE } from './palette'
import type { SpriteBuffers } from './closeGlobeSprite'
import type { SpriteTable } from './closeGlobeTable'

const RIM_DITHER = 0.75
const SHEAR_BANDS = 256
const COMPANION_SPREAD = 0.4

const LAVA_R = PALETTE_RGB[LAVA_GLOW_INDEX * 3] / 255
const LAVA_G = PALETTE_RGB[LAVA_GLOW_INDEX * 3 + 1] / 255
const LAVA_B = PALETTE_RGB[LAVA_GLOW_INDEX * 3 + 2] / 255

const SHEAR_TABLE = (() => {
  const out = new Float64Array(SHEAR_BANDS)
  for (let k = 0; k < SHEAR_BANDS; k++) {
    const lat = Math.PI / 2 - ((k + 0.5) * Math.PI) / SHEAR_BANDS
    out[k] = Math.cos(2 * lat)
  }
  return out
})()

const NO_CLOUD = new Float32Array(0)
export const NO_CELLS = new Float32Array(0)
export const NO_BYTES = new Uint8Array(0)

export function closeLightInto(out: GlobeLight, light: { x: number; y: number }, axialTilt: number, season: number): GlobeLight {
  return globeLightInto(out, light, DEFAULT_TILT, axialTilt, season)
}

export interface Shading {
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
  paleSky: boolean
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
  ambient: number
  heat: number
  ringOn: boolean
  ringTable: Float32Array
  ringInner: number
  ringOuter: number
  ringScale: number
  ringNy: number
  ringNz: number
  /* When set, the shading also writes each pixel's land cell, owner and light for a layer painted after it (the home world's views, render/worldGlobe.ts). */
  world: WorldTexels | null
}

export interface WorldTexels {
  /* Per pixel, written: the land cell (-1 on the atmosphere rim), its shown owner and the light. */
  cell: Int32Array
  owner: Uint8Array
  lit: Float32Array
  /* Read: the cell each texel of the map shows (null at cell resolution, or a plain scale while it is built) and each cell's shown owner. */
  cells: Uint16Array | null
  owners: Uint8Array
}

export function blankShading(): Shading {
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
    paleSky: false,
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
    ambient: 0,
    heat: 0,
    ringOn: false,
    ringTable: NO_CELLS,
    ringInner: 0,
    ringOuter: 0,
    ringScale: 0,
    ringNy: 0,
    ringNz: 1,
    world: null,
  }
}

const AMBIENT_STEPS = 4
const AMBIENT_SOFT = 0.35
const AMBIENT_REACH = 7
const NO_LADDER = new Uint8Array(0)

function nearestColour(r: number, g: number, b: number): number {
  let best = 0
  let bestD = Infinity
  for (let c = 0; c < PALETTE_SIZE; c++) {
    const dr = PALETTE_RGB[c * 3] - r
    const dg = PALETTE_RGB[c * 3 + 1] - g
    const db = PALETTE_RGB[c * 3 + 2] - b
    const d = dr * dr + dg * dg + db * db
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return best
}

/* Per terrain, four palette colours from its night colour up to its lowest day shade, picked by nearest colour: the steps a faint ambient light climbs. */
let lastLadder: { ramp: ArrayLike<number>; night: ArrayLike<number>; out: Uint8Array } | null = null

function ladderOf(ramp: ArrayLike<number>, night: ArrayLike<number>): Uint8Array {
  if (lastLadder !== null && lastLadder.ramp === ramp && lastLadder.night === night) {
    return lastLadder.out
  }
  const terrains = Math.floor(ramp.length / SHADE_STEPS)
  const out = new Uint8Array(terrains * AMBIENT_STEPS)
  for (let t = 0; t < terrains; t++) {
    const lo = night[t] * 3
    const hi = ramp[t * SHADE_STEPS] * 3
    for (let k = 0; k < AMBIENT_STEPS; k++) {
      const f = k / (AMBIENT_STEPS - 1)
      out[t * AMBIENT_STEPS + k] = nearestColour(PALETTE_RGB[lo] + (PALETTE_RGB[hi] - PALETTE_RGB[lo]) * f, PALETTE_RGB[lo + 1] + (PALETTE_RGB[hi + 1] - PALETTE_RGB[lo + 1]) * f, PALETTE_RGB[lo + 2] + (PALETTE_RGB[hi + 2] - PALETTE_RGB[lo + 2]) * f)
    }
  }
  lastLadder = { ramp, night, out }
  return out
}

export function shadeSprite(table: SpriteTable, s: Shading, buf: SpriteBuffers): void {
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
  const index = buf.index
  const cover = buf.cover
  const emissive = buf.emissive
  const spanLo = buf.spanLo
  const spanHi = buf.spanHi
  const stride = buf.stride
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
  const rimDay = s.paleSky ? RIM_DAY_PALE : RIM_DAY
  const rimNight = s.paleSky ? RIM_NIGHT_PALE : RIM_NIGHT
  const emScale = s.emScale
  const rimW = s.rimW
  const hasLight = s.lightOn
  const lAlways = s.lAlways
  const lAlwaysCol = s.lAlwaysCol
  const lNight = s.lNight
  const lNightCol = s.lNightCol
  const hasComp = s.compAmt > 0
  const ambient = s.ambient
  const ringOn = s.ringOn
  const ringTable = s.ringTable
  const ringInner = s.ringInner
  const ringOuter = s.ringOuter
  const ringScale = s.ringScale
  const ringNy = s.ringNy
  const ringNz = s.ringNz
  const nDotL = ringNy * ly + ringNz * lz
  const world = s.world
  const heatDay = s.heat * HEAT_DAY_GLOW
  const heatNight = s.heat * HEAT_NIGHT_GLOW
  const dimLadder = ambient > 0 ? ladderOf(ramp, night) : NO_LADDER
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
        index[k] = u * lx + v * ly > 0 ? rimDay : rimNight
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
      colour = dot > 0 ? rimDay : rimNight
      if (world !== null) {
        world.cell[k] = -1
        world.owner[k] = 255
      }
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
      if (world !== null) {
        const wc = world.cells !== null ? world.cells[row * W + col] : Math.min(rows - 1, Math.floor(latF * rows)) * cols + Math.min(cols - 1, Math.floor(lf * cols))
        world.cell[k] = wc
        world.owner[k] = world.owners[wc]
        world.lit[k] = lit
      }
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
      } else if (ambient > 0) {
        const t = Math.min(1, Math.max(0, (lit + AMBIENT_SOFT) / (1 + AMBIENT_SOFT)))
        const pos = t * t * (3 - 2 * t) * ambient * AMBIENT_REACH
        let step = Math.floor(pos)
        if (step >= AMBIENT_STEPS - 1) {
          step = AMBIENT_STEPS - 2
        }
        colour = dimLadder[tcode * AMBIENT_STEPS + step + (pos - step > bayer ? 1 : 0)]
      } else if (lit <= 0) {
        strength = (tcode === TERRAIN.lava ? LAVA_NIGHT_GLOW : heatNight) + glowHere * FRESH_GLOW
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
        if (ringOn && nDotL !== 0) {
          const along = -(ringNy * v + ringNz * z) / nDotL
          if (along > 0) {
            const xr = u + along * lx
            const yr = v + along * ly
            const zr = z + along * lz
            const rho = Math.sqrt(xr * xr + yr * yr + zr * zr)
            if (rho > ringInner && rho < ringOuter && ringTable[((rho - ringInner) * ringScale + 0.5) | 0] > bayer) {
              kk = 0
            }
          }
        }
        strength = (tcode === TERRAIN.lava ? LAVA_DAY_GLOW : heatDay) + glowHere * FRESH_GLOW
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
  buf.live = live
}
