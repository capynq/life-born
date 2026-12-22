import { TERRAIN } from '../../surface/terrain'
import { BAYER4 } from '../dither'
import type { Shading } from '../closeGlobeShade'
import { clearGlow, type SpriteBuffers } from '../closeGlobeSprite'
import type { SpriteTable } from '../closeGlobeTable'
import { PALETTE_RGB } from '../palette'
import { RING_SHADE } from '../ring.constants'
import { DECK_TONES, DRIFT_ROWS, GLOW_LEAST_AT } from './deck.constants'
import type { GroundView } from './groundView'
import type { AirMix } from './air'
import type { Air } from './air.constants'
import { DECK_ROW, NIGHT_AT as NIGHT_COLUMN, RAMP_ROW, RAMP_STEPS } from './materials.constants'
import type { ReliefLook } from './reliefLook'
import { CRACK_DAY_GLOW, CRACK_NIGHT_GLOW, DUSK_FROM, DUSK_TO, HAZE_Z, NIGHT_AT, NIGHT_WIDTH, RIM_DENSITY, RIM_PER_R } from './reliefShade.constants'
import { DITHER, LEAN_REACH, LIGHT_BUCKETS, POWER, RELIEF_OF } from './reliefTables'

const DECK_RELIEF = RELIEF_OF[DECK_ROW]
const DUSK_SPAN = DUSK_TO - DUSK_FROM

/* How much of a deck's own glow shows by the light that falls on it: least by day, and rising through the dusk as evenly as the light falls. */
export function deckGlow(lit: number): number {
  return lit >= GLOW_LEAST_AT ? CRACK_DAY_GLOW : lit <= DUSK_FROM ? CRACK_NIGHT_GLOW : CRACK_NIGHT_GLOW + ((CRACK_DAY_GLOW - CRACK_NIGHT_GLOW) * (lit - DUSK_FROM)) / (GLOW_LEAST_AT - DUSK_FROM)
}

/* Whether a picture is only a deck in the light of one star: no second ground, no scars, marks or lights over it. */
export function plainDeck(s: Shading, look: ReliefLook): boolean {
  const [side] = look.sides
  return side.drift !== null && look.pick === null && look.air !== null && look.air.airs[0]?.tiny === null && s.ambient === 0 && s.compAmt === 0 && !s.lightOn && s.world === null && s.splash === undefined && s.glow === undefined && !s.code.includes(TERRAIN.scar)
}

/* The same picture shadeRelief draws of a plain deck, pixel for pixel, with every question left out whose answer is known: a large giant turning is the dearest globe there is. */
export function shadeDeck(table: SpriteTable, s: Shading, look: ReliefLook, view: GroundView, buf: SpriteBuffers): void {
  const { count, sx, sy, u: U, v: V, z: Z, disc, edge, lonTurns, latFrac, invCos } = table
  const { index, cover, emissive, spanLo, spanHi, stride } = buf
  const { lx, ly, lz, phX, phY, rotTurns: rot, emScale } = s
  const [{ ramps, strength, gain, drift }] = look.sides
  const winds = drift as Float32Array
  const { day: rimDay, night: rimNight, haze } = (look.air as AirMix).airs[0] as Air
  const { a: carryA, b: carryB, shareA } = s.drift
  const { width: W, texels } = view.shown[0]
  const old = view.before === null ? null : view.before[0]
  const { share } = view
  const glowInk = look.glowInk * 3
  const emR = (PALETTE_RGB[glowInk] / 255) * emScale
  const emG = (PALETTE_RGB[glowInk + 1] / 255) * emScale
  const emB = (PALETTE_RGB[glowInk + 2] / 255) * emScale
  const phG = phX + s.ride
  const ct = s.viewCt
  const st = s.viewSt
  const lnorth = ly * ct - lz * st
  const ltoward = ly * st + lz * ct
  const rimW = Math.max(1, s.R / RIM_PER_R)
  const lean = strength * DECK_RELIEF
  const { ringOn, ringTable, ringInner, ringOuter, ringScale, ringNy, ringNz } = s
  const nDotL = ringNy * ly + ringNz * lz
  const ringed = ringOn && nDotL !== 0
  clearGlow(buf)
  let live = false
  let prevRow = -1
  let line = 0
  let rowAt = 0
  for (let e = 0; e < count; e++) {
    const px = sx[e]
    const py = sy[e]
    if (py !== prevRow) {
      spanLo[py] = px
      prevRow = py
      line = ((py + phY) & 3) << 2
      rowAt = py * stride
    }
    spanHi[py] = px
    const u = U[e]
    const v = V[e]
    const k = rowAt + px
    cover[k] = 1
    const dot = u * lx + v * ly
    if (disc[e] === 0) {
      index[k] = dot > 0 ? rimDay : rimNight
      continue
    }
    const bayer = BAYER4[line | ((px + phX) & 3)]
    if (edge[e] < rimW && bayer < RIM_DENSITY * (1 - edge[e] / rimW)) {
      index[k] = dot > 0 ? rimDay : rimNight
      continue
    }
    const z = Z[e]
    const lit = dot + z * lz
    const ground = line | ((px + phG) & 3)
    const latF = latFrac[e]
    let lf = lonTurns[e] + rot
    lf -= Math.floor(lf)
    lf += winds[(latF * DRIFT_ROWS) | 0] * (BAYER4[ground] < shareA ? carryA : carryB)
    lf = lf < 0 ? lf + 1 : lf >= 1 ? lf - 1 : lf
    const wide = old !== null && bayer >= share ? old.width : W
    const high = wide >> 1
    const row = (latF * high) | 0
    const at = (row < high ? row : high - 1) * wide + (((lf * wide) | 0) & (wide - 1))
    const g = old !== null && bayer >= share ? old.texels[at] : texels[at]
    const tone = g & 255
    const ink = (DECK_ROW + (tone < DECK_TONES ? tone : DECK_TONES - 1)) * RAMP_ROW
    if (g >>> 24 !== 0) {
      const o = k * 3
      const em = ((g >>> 24) / 255) * deckGlow(lit)
      emissive[o] = emR * em
      emissive[o + 1] = emG * em
      emissive[o + 2] = emB * em
      live = true
    }
    if (lit <= DUSK_FROM) {
      index[k] = ramps[ink + NIGHT_COLUMN]
      continue
    }
    const ic = invCos[e]
    const le = (u * ltoward - lx * (v * st + z * ct)) * ic
    const ln = (lnorth - (v * ct - z * st) * lit) * ic
    let sl = lit - (((g << 16) >> 24) * le + ((g << 8) >> 24) * ln) * lean
    if (ringed && lit > 0) {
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
      bright *= (lit - DUSK_FROM) / DUSK_SPAN
    }
    if (z < HAZE_Z && lit > 0) {
      bright += (HAZE_Z - z) * haze * lit
    }
    const step = (bright + DITHER[ground]) | 0
    if (step === 0 && lit < NIGHT_AT && bayer > (lit + NIGHT_WIDTH - NIGHT_AT) / NIGHT_WIDTH) {
      index[k] = ramps[ink + NIGHT_COLUMN]
    } else {
      index[k] = ramps[ink + (step < RAMP_STEPS ? step : RAMP_STEPS - 1)]
    }
  }
  buf.live = live
}
