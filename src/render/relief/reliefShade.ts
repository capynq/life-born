import { BAYER4 } from '../dither'
import { CLOUD_DAY_RAMP, CLOUD_NIGHT, FRESH_GLOW, HEAT_DAY_GLOW, HEAT_NIGHT_GLOW, SHADE_STEPS } from '../globeLight'
import type { SpriteBuffers } from '../closeGlobeSprite'
import type { Shading } from '../closeGlobeShade'
import type { SpriteTable } from '../closeGlobeTable'
import { C, PALETTE_RGB } from '../palette'
import { RING_SHADE } from '../ring.constants'
import { DRIFT_ROWS } from './deck.constants'
import { deckGlow, plainDeck, shadeDeck } from './deckShade'
import type { GroundView } from './groundView'
import { FAINT_AT, MAT, NIGHT_AT as NIGHT_COLUMN, RAMP_ROW, RAMP_STEPS } from './materials.constants'
import { TABLE_SHIFT } from './matTable'
import { ambientSteps, AMBIENT_LADDER } from './reliefAmbient'
import type { ReliefLook } from './reliefLook'
import {
  CRACK_DAY_GLOW,
  CRACK_NIGHT_GLOW,
  DUSK_FROM,
  DUSK_TO,
  FULL_RIM_R,
  GLINT_FROM,
  GLINT_SCALE,
  HAZE_Z,
  HOT_BRIGHT,
  HOT_CHAR,
  HOT_MELT,
  NIGHT_AT,
  NIGHT_WIDTH,
  RIM_DENSITY,
  RIM_PER_R,
  TINY_RIM_R,
} from './reliefShade.constants'
import { DITHER, LEAN_REACH, LIGHT_BUCKETS, POWER, RELIEF_OF, WATER_OF } from './reliefTables'

const COMPANION_SPREAD = 0.4
const AMBIENT_SOFT = 0.35
const AMBIENT_REACH = 7

/* A field held per cell (clouds, a splash, fresh heat), read smoothly between the cells' centres. */
function smooth(grid: Float32Array, cols: number, rows: number, lf: number, latF: number): number {
  const fc = lf * cols - 0.5
  const c0 = Math.floor(fc)
  const tc = fc - c0
  const ca = c0 < 0 ? c0 + cols : c0
  const cb = ca + 1 === cols ? 0 : ca + 1
  const fr = latF * rows - 0.5
  const r0 = Math.floor(fr)
  const tr = fr - r0
  const ia = (r0 < 0 ? 0 : r0) * cols
  const ib = (r0 + 1 >= rows ? rows - 1 : r0 + 1) * cols
  const top = grid[ia + ca] * (1 - tc) + grid[ia + cb] * tc
  return top * (1 - tr) + (grid[ib + ca] * (1 - tc) + grid[ib + cb] * tc) * tr
}

/* A world lit from its star (LB-134), solid or under a cloud deck: each pixel finds its texel, carried along by the winds of a deck, the slope there leans it toward or away from the light, and its material's six steps give the colour, dithered between neighbours. Air whitens the limb and rims it; the night side takes each material's own dark. */
export function shadeRelief(table: SpriteTable, s: Shading, look: ReliefLook, view: GroundView, buf: SpriteBuffers): void {
  if (plainDeck(s, look)) {
    shadeDeck(table, s, look, view, buf)
  } else {
    shadeAny(table, s, look, view, buf)
  }
}

/* The same for every world and state, asking each pixel what it needs. */
export function shadeAny(table: SpriteTable, s: Shading, look: ReliefLook, view: GroundView, buf: SpriteBuffers): void {
  const { count, sx, sy, u: U, v: V, z: Z, disc, edge, lonTurns, latFrac, invCos } = table
  const { index, cover, emissive, spanLo, spanHi, stride } = buf
  const { lx, ly, lz, phX, phY, rotTurns: rot, W, H, code, cols, rows, emScale, ambient, world } = s
  const { sides, pick, air } = look
  const glowInk = look.glowInk * 3
  const emR = PALETTE_RGB[glowInk] / 255
  const emG = PALETTE_RGB[glowInk + 1] / 255
  const emB = PALETTE_RGB[glowInk + 2] / 255
  const { a: carryA, b: carryB, shareA } = s.drift
  const phG = phX + s.ride
  const ct = s.viewCt
  const st = s.viewSt
  const lnorth = ly * ct - lz * st
  const ltoward = ly * st + lz * ct
  const hl = Math.hypot(lx, ly, lz + 1)
  const hx = lx / hl
  const hy = ly / hl
  const hz = (lz + 1) / hl
  const rimW = air === null ? 0 : Math.max(1, s.R / RIM_PER_R)
  const rimDay = air === null ? 0 : ambient > 0 ? air.dim : air.day
  const rimNight = air === null ? 0 : air.night
  const haze = air === null ? 0 : air.haze
  const tiny = air === null ? null : air.tiny
  const rimShare = tiny === null ? 1 : Math.min(1, Math.max(0, (s.R - TINY_RIM_R) / (FULL_RIM_R - TINY_RIM_R)))
  const tinyDay = tiny === null ? 0 : tiny.day
  const tinyNight = tiny === null ? 0 : tiny.night
  const rimDense = RIM_DENSITY * rimShare
  const cloud = air === null ? undefined : s.cloud
  const splash = s.splash
  const glow = s.glow
  const hasLight = s.lightOn
  const hasComp = s.compAmt > 0
  const compSpread = s.compAmt / COMPANION_SPREAD
  const { cx: cdx, cy: cdy, cz: cdz, ringOn, ringTable, ringInner, ringOuter, ringScale, ringNy, ringNz } = s
  const nDotL = ringNy * ly + ringNz * lz
  const heatDay = s.heat * look.heatGlow * HEAT_DAY_GLOW
  const heatNight = s.heat * look.heatGlow * HEAT_NIGHT_GLOW
  const { shown, before, share } = view
  emissive.fill(0, 0, stride * buf.size * 3)
  let table0 = sides[0].table
  let ramps = sides[0].ramps
  let strength = sides[0].strength
  let gain = sides[0].gain
  let drift = sides[0].drift
  let { width: gw, texels } = shown[0]
  let old = before === null ? null : before[0]
  let same = gw === W
  let ladder = ambient > 0 ? ambientSteps(ramps) : ramps
  let side = 0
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
      if (air !== null) {
        const day = u * lx + v * ly > 0
        const calm = BAYER4[(((py + phY) & 3) << 2) | ((px + phX) & 3)] >= rimShare
        index[k] = day ? (calm ? tinyDay : rimDay) : calm ? tinyNight : rimNight
        cover[k] = 1
      }
      continue
    }
    cover[k] = 1
    const z = Z[e]
    const dot = u * lx + v * ly
    const lit = dot + z * lz
    const by = (((py + phY) & 3) << 2) | ((px + phX) & 3)
    const bayer = BAYER4[by]
    if (edge[e] < rimW && bayer < rimDense * (1 - edge[e] / rimW)) {
      index[k] = dot > 0 ? rimDay : rimNight
      if (world !== null) {
        world.cell[k] = -1
        world.owner[k] = 255
      }
      continue
    }
    let lf = lonTurns[e] + rot
    lf -= Math.floor(lf)
    const latF = latFrac[e]
    let cell = -1
    if (pick !== null || hasLight) {
      cell = Math.min(rows - 1, (latF * rows) | 0) * cols + Math.min(cols - 1, (lf * cols) | 0)
    }
    if (pick !== null && pick[cell] !== side) {
      side = pick[cell]
      const now = sides[side]
      table0 = now.table
      ramps = now.ramps
      strength = now.strength
      gain = now.gain
      drift = now.drift
      gw = shown[side].width
      texels = shown[side].texels
      same = gw === W
      old = before === null ? null : before[side]
      ladder = ambient > 0 ? ambientSteps(ramps) : ramps
    }
    if (drift !== null) {
      lf += drift[(latF * DRIFT_ROWS) | 0] * (BAYER4[(((py + phY) & 3) << 2) | ((px + phG) & 3)] < shareA ? carryA : carryB)
      lf -= Math.floor(lf)
    }
    let col = (lf * W) | 0
    if (col >= W) {
      col = W - 1
    }
    let row = (latF * H) | 0
    if (row >= H) {
      row = H - 1
    }
    const at = row * W + col
    if (world !== null) {
      const wc = world.cells !== null ? world.cells[at] : Math.min(rows - 1, (latF * rows) | 0) * cols + Math.min(cols - 1, (lf * cols) | 0)
      world.cell[k] = wc
      world.owner[k] = world.owners[wc]
      world.lit[k] = lit
    }
    let g: number
    if (old !== null && bayer >= share) {
      const w = old.width
      g = old.texels[Math.min((w >> 1) - 1, (latF * (w >> 1)) | 0) * w + ((lf * w) | 0)] | 0
    } else {
      g = same ? texels[at] : texels[Math.min((gw >> 1) - 1, (latF * (gw >> 1)) | 0) * gw + ((lf * gw) | 0)]
    }
    let mat = table0[(code[at] << TABLE_SHIFT) | (g & 255)]
    let heatHere = 0
    if (glow !== undefined) {
      heatHere = smooth(glow, cols, rows, lf, latF)
      if (heatHere > HOT_CHAR) {
        const h = heatHere + (bayer - 0.5) * 0.2
        mat = h > HOT_BRIGHT ? MAT.bright : h > HOT_MELT ? MAT.melt : MAT.char
      }
    }
    let colour: number
    let em = 0
    const cloudHere = cloud !== undefined && smooth(cloud, cols, rows, lf, latF) > bayer
    if (cloudHere) {
      colour = lit <= 0 ? CLOUD_NIGHT : CLOUD_DAY_RAMP[Math.min(3, (lit * SHADE_STEPS) | 0)]
    } else if (lit <= DUSK_FROM && ambient === 0) {
      /* Deep night: no light reaches the slopes, so only the glow and a companion star are left to see by. */
      em = ((g >>> 24) / 255) * CRACK_NIGHT_GLOW + heatNight + heatHere * FRESH_GLOW
      let faint = 0
      if (hasComp) {
        const facing = u * cdx + v * cdy + z * cdz
        faint = facing > 0 ? facing * facing * compSpread : 0
      }
      colour = ramps[mat * RAMP_ROW + (bayer < faint ? FAINT_AT : NIGHT_COLUMN)]
    } else {
      const qy = v * ct - z * st
      const qz = v * st + z * ct
      const ic = invCos[e]
      const le = (u * ltoward - lx * qz) * ic
      const ln = (lnorth - qy * lit) * ic
      let sl = lit - (((g << 16) >> 24) * le + ((g << 8) >> 24) * ln) * strength * RELIEF_OF[mat]
      em = (g >>> 24) / 255
      if (ambient > 0) {
        const t = Math.min(1, Math.max(0, (sl + AMBIENT_SOFT) / (1 + AMBIENT_SOFT)))
        const pos = t * t * (3 - 2 * t) * ambient * AMBIENT_REACH
        const step = Math.min(AMBIENT_LADDER - 2, pos | 0)
        colour = ladder[mat * AMBIENT_LADDER + step + (pos - step > bayer ? 1 : 0)]
        em = em * CRACK_NIGHT_GLOW + heatNight
      } else {
        if (ringOn && nDotL !== 0 && lit > 0) {
          const along = -(ringNy * v + ringNz * z) / nDotL
          if (along > 0) {
            const xr = u + along * lx
            const yr = v + along * ly
            const zr = z + along * lz
            const rho = Math.sqrt(xr * xr + yr * yr + zr * zr)
            if (rho > ringInner && rho < ringOuter) {
              sl -= RING_SHADE * ringTable[((rho - ringInner) * ringScale + 0.5) | 0] * lit
            }
          }
        }
        let bright = POWER[((sl + LEAN_REACH) * LIGHT_BUCKETS) | 0] * gain
        if (lit < DUSK_TO) {
          bright *= (lit - DUSK_FROM) / (DUSK_TO - DUSK_FROM)
        }
        if (WATER_OF[mat] === 1) {
          const gl = u * hx + v * hy + z * hz
          if (gl > GLINT_FROM) {
            bright += (gl - GLINT_FROM) * GLINT_SCALE
          }
        }
        if (z < HAZE_Z && haze > 0 && lit > 0) {
          bright += (HAZE_Z - z) * haze * lit
        }
        const q = Math.min(RAMP_STEPS - 1, (bright + DITHER[(((py + phY) & 3) << 2) | ((px + phG) & 3)]) | 0)
        let faint = 0
        if (lit <= 0) {
          em = em * (drift === null ? CRACK_NIGHT_GLOW : deckGlow(lit)) + heatNight
          if (hasComp) {
            const facing = u * cdx + v * cdy + z * cdz
            faint = facing > 0 ? facing * facing * compSpread : 0
          }
        } else {
          em = em * (drift === null ? CRACK_DAY_GLOW : deckGlow(lit)) + heatDay
        }
        const dark = lit < NIGHT_AT && q === 0 && bayer > (lit + NIGHT_WIDTH - NIGHT_AT) / NIGHT_WIDTH
        colour = ramps[mat * RAMP_ROW + (dark ? (bayer < faint ? FAINT_AT : NIGHT_COLUMN) : q)]
        if (splash !== undefined && lit > 0 && smooth(splash, cols, rows, lf, latF) > bayer) {
          colour = C.white
          em = 0
        }
      }
      em += heatHere * FRESH_GLOW
    }
    if (em > 0) {
      const o = k * 3
      em *= emScale
      emissive[o] = emR * em
      emissive[o + 1] = emG * em
      emissive[o + 2] = emB * em
      live = true
    }
    if (hasLight && !cloudHere) {
      let level = s.lAlways[cell]
      let hue = s.lAlwaysCol[cell]
      if (lit <= 0 && s.lNight[cell] > level) {
        level = s.lNight[cell]
        hue = s.lNightCol[cell]
      }
      if (level > bayer) {
        colour = hue
        const o = k * 3
        const add = level * emScale
        emissive[o] += (PALETTE_RGB[hue * 3] / 255) * add
        emissive[o + 1] += (PALETTE_RGB[hue * 3 + 1] / 255) * add
        emissive[o + 2] += (PALETTE_RGB[hue * 3 + 2] / 255) * add
        live = true
      }
    }
    index[k] = colour
  }
  buf.live = live
}
