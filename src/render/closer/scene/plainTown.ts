import { hash32 } from '../../../sim/rng'
import type { Light } from '../bake/ask'
import { sameFrame, type CloserFrame } from '../frame'
import { FORE } from '../land/field'
import { CELL, SHORE } from '../land/landform.constants'
import { MID_X, MID_Y } from '../land/landform'
import { lotsFor } from '../layers'
import { layAlbedo } from '../light/albedo'
import { deepSun, sinkAlbedo } from '../light/deepSea'
import { sunAt } from '../light/sun'
import { M, MAT_NAMES, SHINES } from '../mats.constants'
import { greenOf } from '../ruin/decay'
import { FAMILY, PATCH_COLS, PATCH_ROWS, type CloserCity, type CloserSite } from '../types'
import { sameLight } from './sameLight'

const MOST_LOTS = 700
/* The turn from one house to the next round the middle, and how far apart they lie, in ground units. */
const TURN = 2.39996
const APART = 4.4
const ROOFS = [M.tileA, M.tileB, M.thatch, M.slate, M.flatA] as const
/* From this much lamp light on the windows show. */
const DUSK = 0.4

/* The kind of ground on a cell of the patch, plain. */
function groundOf(site: CloserSite, k: number, deep: boolean): number {
  return deep ? M.sand : site.cold[k] > 0.8 ? M.snow : site.sand[k] > 0.5 ? M.sand : site.rough[k] > 0.5 ? M.rockA : M.grassA
}

/* A town as a plain map, painted on the page itself when the baker cannot make its picture: the land and the water round it, a speck for every lot lived in or left, the light of the hour. It holds nothing that is not so: no streets, no trades, no walls. */
export class PlainTown {
  private px = new Uint32Array(0)
  private readonly inks = new Uint32Array(MAT_NAMES.length)
  private readonly albedo = new Uint8Array(MAT_NAMES.length * 3)
  private made: { frame: CloserFrame; light: Light; lots: number; peak: number; green: number } | null = null

  paint(city: CloserCity, frame: CloserFrame, light: Light, out: Uint32Array): void {
    const lots = Math.min(MOST_LOTS, lotsFor(city.size))
    const peak = Math.max(lots, Math.min(MOST_LOTS, lotsFor(city.peak)))
    const green = greenOf(city.ruinAge, Math.max(city.eraNow, city.fallEra))
    const { made } = this
    if (made === null || !sameFrame(made.frame, frame) || !sameLight(made.light, light) || made.lots !== lots || made.peak !== peak || made.green !== green) {
      this.made = { frame, light: { ...light }, lots, peak, green }
      if (this.px.length !== frame.w * frame.h) {
        this.px = new Uint32Array(frame.w * frame.h)
      }
      const lamps = this.mix(city, light)
      this.layGround(city, frame)
      this.layTown(city, frame, lots, peak, green, lamps > DUSK)
    }
    out.set(this.px)
  }

  /* The colour of every material under the light, flat; gives how far the lamps are lit. */
  private mix(city: CloserCity, light: Light): number {
    const deep = city.family === FAMILY.deepglow
    const sun = deep ? deepSun(light.up) : sunAt(light.side, light.up, light.tint)
    const { albedo, inks } = this
    if (deep) {
      sinkAlbedo(light.ink, albedo)
    } else {
      layAlbedo(city.site, light.ink, light.season, light.turns, albedo, light.rock)
    }
    for (let m = 0; m < inks.length; m++) {
      let ink = 0xff000000
      for (let c = 0; c < 3; c++) {
        const lit = SHINES.has(m) ? 1 : sun.sky[c] + sun.beam[c] * sun.z
        ink |= Math.min(255, Math.round(albedo[m * 3 + c] * lit)) << (c * 8)
      }
      inks[m] = ink >>> 0
    }
    return sun.lamps
  }

  private wet(site: CloserSite, x: number, y: number): number {
    const u = Math.max(0, Math.min(PATCH_COLS - 1.001, (x - MID_X) / CELL + PATCH_COLS / 2 - 0.5))
    const v = Math.max(0, Math.min(PATCH_ROWS - 1.001, (y - MID_Y) / CELL + PATCH_ROWS / 2 - 0.5))
    const [i, j] = [Math.floor(u), Math.floor(v)]
    const k = j * PATCH_COLS + i
    const [s, t] = [u - i, v - j]
    return (site.water[k] * (1 - s) + site.water[k + 1] * s) * (1 - t) + (site.water[k + PATCH_COLS] * (1 - s) + site.water[k + PATCH_COLS + 1] * s) * t
  }

  private layGround(city: CloserCity, { w, h, ox, oy }: CloserFrame): void {
    const { px, inks } = this
    const { site } = city
    const deep = city.family === FAMILY.deepglow
    for (let p = 0, o = 0; p < h; p++) {
      const y = (p - oy) / FORE
      for (let q = 0; q < w; q++, o++) {
        const x = q - ox
        const wet = deep ? 0 : this.wet(site, x, y)
        if (wet > SHORE) {
          px[o] = inks[wet > 0.8 ? M.sea : M.shallow]
          continue
        }
        /* The border between two kinds of ground is a scatter of both, not a line. */
        const stray = hash32(p >> 1, q >> 1)
        const i = Math.floor((x - MID_X) / CELL + PATCH_COLS / 2 + ((stray & 255) / 255 - 0.5) * 0.6)
        const j = Math.floor((y - MID_Y) / CELL + PATCH_ROWS / 2 + (((stray >> 8) & 255) / 255 - 0.5) * 0.6)
        px[o] = inks[wet > SHORE - 0.06 ? M.wetSand : groundOf(site, Math.max(0, Math.min(PATCH_ROWS - 1, j)) * PATCH_COLS + Math.max(0, Math.min(PATCH_COLS - 1, i)), deep)]
      }
    }
  }

  private layTown(city: CloserCity, frame: CloserFrame, lots: number, peak: number, green: number, dark: boolean): void {
    const { site, seed } = city
    const afloat = city.family === FAMILY.tidewright || city.family === FAMILY.deepglow
    for (let k = 0, n = 0; n < peak && k < peak * 4; k++) {
      const r = APART * Math.sqrt(k)
      const x = MID_X + Math.cos(k * TURN) * r
      const y = MID_Y + Math.sin(k * TURN) * r
      if (!afloat && this.wet(site, x, y) > SHORE - 0.06) {
        continue
      }
      const h = hash32(seed, k)
      const lived = city.cause === 0 && n < lots
      const roof = lived ? ROOFS[h % ROOFS.length] : (h & 255) / 255 < green ? M.leafB : M.rubble
      this.speck(frame, Math.round(x), Math.round(y * FORE), roof, lived ? (dark && (h & 256) !== 0 ? M.lit : M.stoneA) : -1)
      n++
    }
  }

  /* A roof of three by two with its front under it, or a heap. */
  private speck({ w, h, ox, oy }: CloserFrame, x: number, y: number, roof: number, front: number): void {
    const { px, inks } = this
    for (let j = front < 0 ? 0 : -2; j <= 0; j++) {
      for (let i = -1; i <= 1; i++) {
        const [q, p] = [x + i + ox, y + j + oy]
        if (q >= 0 && q < w && p >= 0 && p < h) {
          px[p * w + q] = inks[j === 0 && front >= 0 ? front : roof]
        }
      }
    }
  }
}
