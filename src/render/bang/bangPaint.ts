import { BAYER4 } from '../dither'
import type { Framebuffer } from '../framebuffer'
import { PALETTE_RGB } from '../palette'
import type { BangField } from './bangField'
import { LEAN_PAIRS, LEANS } from './bangRamps.constants'
import { FOG, FRONT, THREADS } from './bang.constants'
import type { BangTiles } from './bangTiles'
import { THREAD_TILE } from './bangTiles.constants'
import type { BangMoment } from './bangTime'
import { NODE_PX } from './bangView'
import { DEEP } from './plasmaDeep.constants'

/* Heat to palette colour with the game's dither worked in: HEAT_STEPS steps of heat by the 16 places of the pattern. */
const HEAT_STEPS = 512
const NODE_SHIFT = Math.log2(NODE_PX)
const TILE_MASK = THREAD_TILE - 1
const TILE_SHIFT = Math.log2(THREAD_TILE)
const FIXED = 65536
/* The two threads share a fixed whole of parts, so their sum never jumps as the shares shift. */
const PARTS = 64
const SUM = 255 * PARTS
const TORN_SHIFT = 6
const FINE_MIDDLE = Math.round(0.36 * SUM)
const DOTS = Int32Array.from(BAYER4, (v) => Math.round(v * FIXED))
const inks = new Map<readonly number[], Uint8Array>()

function inkOf(ramp: readonly number[]): Uint8Array {
  const had = inks.get(ramp)
  if (had !== undefined) {
    return had
  }
  const made = new Uint8Array(HEAT_STEPS * 16)
  const last = ramp.length - 1
  for (let h = 0; h < HEAT_STEPS; h++) {
    const at = (h / (HEAT_STEPS - 1)) * last
    const i = Math.min(last - 1, Math.floor(at))
    for (let k = 0; k < 16; k++) {
      made[h * 16 + k] = at - i > BAYER4[k] ? ramp[i + 1] : ramp[i]
    }
  }
  inks.set(ramp, made)
  return made
}

/* The same ramp without the dither, for soft light: heat 0 to 1 to three channels of 0 to 1. */
export function softColour(ramp: readonly number[], heat: number, out: Float32Array): void {
  const last = ramp.length - 1
  const at = Math.min(1, Math.max(0, heat)) * last
  const i = Math.min(last - 1, Math.floor(at))
  const f = at - i
  for (let c = 0; c < 3; c++) {
    const a = PALETTE_RGB[ramp[i] * 3 + c]
    out[c] = (a + (PALETTE_RGB[ramp[i + 1] * 3 + c] - a) * f) / 255
  }
}

export function paintPlasma(fb: Framebuffer, field: BangField, m: BangMoment, pair: number, tiles: BangTiles): void {
  const { nx, heat, cover, lean, thread, u, v } = field
  const wispy = m.deep >= DEEP.swap
  const fine = wispy ? tiles.wisps : tiles.fine
  const [mainName, otherName] = LEAN_PAIRS[pair]
  const main = inkOf(LEANS[mainName])
  const other = inkOf(LEANS[otherName])
  const { width, height, pixels } = fb
  const cells = nx - 1
  const share = 1 / NODE_PX
  /* Fixed point: thread texels, cover and heat steps by 65536, the two threads' sum by SUM. */
  const both = field.second < THREADS.aloneUnder ? 0 : field.second
  const middle = wispy ? Math.round(tiles.wispMean * PARTS) : FINE_MIDDLE
  const second = Math.round(both * PARTS)
  const first = PARTS - second
  const { shiftU, shiftV } = field
  const tear = FOG.tear * Math.max(m.thin, FRONT.fringeTear * (1 - m.gone))
  const top = HEAT_STEPS - 1
  const heatBy = top * FIXED
  const warmBy = (m.threads * 3 * heatBy) / SUM
  const torn = Math.round((tear * FIXED * (1 << TORN_SHIFT)) / SUM)
  const rows = rowsOf(nx)
  const { rc, rh, rl, rw, ru, rv } = rows
  for (let y = 0; y < height; y++) {
    const j = (y / NODE_PX) | 0
    const fy = (y - j * NODE_PX + 0.5) * share
    let any = false
    for (let i = 0, o = j * nx, p = o + nx; i < nx; i++, o++, p++) {
      const c = cover[o] + (cover[p] - cover[o]) * fy
      any ||= c > 0
      rc[i] = c * FIXED
      rh[i] = (heat[o] + (heat[p] - heat[o]) * fy) * heatBy
      rl[i] = (lean[o] + (lean[p] - lean[o]) * fy) * FIXED
      rw[i] = (thread[o] + (thread[p] - thread[o]) * fy) * warmBy
      ru[i] = (u[o] + (u[p] - u[o]) * fy) * FIXED
      rv[i] = (v[o] + (v[p] - v[o]) * fy) * FIXED
    }
    if (!any) {
      continue
    }
    const by = (y & 3) << 2
    const line = y * width
    for (let i = 0; i < cells; i++) {
      let c = rc[i]
      const stepC = (rc[i + 1] - c) >> NODE_SHIFT
      if (c <= 0 && stepC <= 0) {
        continue
      }
      let h = rh[i]
      let w = rw[i]
      let tu = ru[i]
      let tv = rv[i]
      const stepH = (rh[i + 1] - h) >> NODE_SHIFT
      const stepW = (rw[i + 1] - w) >> NODE_SHIFT
      const stepU = ((ru[i + 1] - tu) | 0) >> NODE_SHIFT
      const stepV = ((rv[i + 1] - tv) | 0) >> NODE_SHIFT
      c += stepC >> 1
      h += stepH >> 1
      tu = (tu + (stepU >> 1)) | 0
      tv = (tv + (stepV >> 1)) | 0
      const l = rl[i]
      const x0 = i * NODE_PX
      const end = Math.min(width, x0 + NODE_PX)
      for (let x = x0; x < end; x++) {
        const a = fine[(((tv >> 16) & TILE_MASK) << TILE_SHIFT) | ((tu >> 16) & TILE_MASK)]
        const b = second === 0 ? 0 : second * fine[((((tv >> 15) + shiftV) & TILE_MASK) << TILE_SHIFT) | (((tu >> 15) + shiftU) & TILE_MASK)]
        const t = first * a + b - middle
        const k = by | (x & 3)
        if ((c < FIXED ? c + ((torn * t) >> TORN_SHIFT) : c) > DOTS[k]) {
          const at = (h + w * t) >> 16
          const q = at <= 0 ? 0 : at >= top ? top : at
          pixels[line + x] = (l > DOTS[k ^ 5] ? other : main)[(q << 4) | k]
        }
        c += stepC
        h += stepH
        w += stepW
        tu = (tu + stepU) | 0
        tv = (tv + stepV) | 0
      }
    }
  }
}

/* One screen row of the nodes, in fixed point. */
interface Rows {
  rc: Int32Array
  rh: Int32Array
  rl: Int32Array
  rw: Int32Array
  ru: Int32Array
  rv: Int32Array
}

let kept: Rows | null = null

function rowsOf(n: number): Rows {
  if (kept === null || kept.rc.length !== n) {
    kept = { rc: new Int32Array(n), rh: new Int32Array(n), rl: new Int32Array(n), rw: new Int32Array(n), ru: new Int32Array(n), rv: new Int32Array(n) }
  }
  return kept
}
