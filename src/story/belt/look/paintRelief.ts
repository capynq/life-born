import { BAYER, clamp, packed, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { ORE, STAR } from '../belt.constants'
import type { Patch } from './slab'
import { INKS, REST, VIOLET } from './look.constants'

/* Every ink a rock can have in the light of its star, looked up: stone and ore, how light it is, how much of the star and how much of the gas falls on it. */
export function inksOf(hue: RGB, star: RGB): Uint32Array {
  const out = new Uint32Array(2 * INKS.stones * INKS.lit * INKS.back)
  for (let ore = 0; ore < 2; ore++) {
    for (let stone = 0; stone < INKS.stones; stone++) {
      const own = stone / 10
      for (let lit = 0; lit < INKS.lit; lit++) {
        for (let back = 0; back < INKS.back; back++) {
          const a = lit / (INKS.lit - 1)
          const c = (k: 0 | 1 | 2): number => {
            const ink = ore === 1 ? (ORE.mid[k] + (ORE.light[k] - ORE.mid[k]) * a) * (0.6 + 0.6 * own) : hue[k] * own
            return Math.min(255, (ink / 255) * (star[k] * a * 1.12 + (REST[k] + (VIOLET[k] * back) / (INKS.back - 1)) * (ore === 1 ? 0.8 : 1)) + (ore === 1 ? 4 : 1.5))
          }
          out[((ore * INKS.stones + stone) * INKS.lit + lit) * INKS.back + back] = packed(c(0), c(1), c(2))
        }
      }
    }
  }
  return out
}

/* How a rock stands in the picture: its middle, how it is turned, how many cells of the picture go to one of its ground, and the bearing of its star. */
export interface Standing {
  x: number
  y: number
  turn: number
  size: number
  star: number
}

/* A rock in the light it has at this moment, turned and large as it may be. */
export function paintRelief(s: Screen, m: Patch, at: Standing, inks: Uint32Array): void {
  const { cells, w: W, h: H } = m
  const per = m.scale / at.size
  const reach = W / 2 / per
  const X = Math.floor(at.x)
  const Y = Math.floor(at.y)
  const c = Math.cos(at.turn) * per
  const n = Math.sin(at.turn) * per
  const flat = 1 / Math.hypot(1, STAR.z)
  const sx = (Math.cos(at.star - at.turn) * flat * (INKS.lit - 1)) / 118
  const sy = (Math.sin(at.star - at.turn) * flat * (INKS.lit - 1)) / 118
  const sz = (STAR.z * flat * (INKS.lit - 1)) / 118
  const from = Math.max(0, X - Math.ceil(reach))
  const to = Math.min(s.w - 1, X + Math.ceil(reach))
  const { px32 } = s
  for (let y = Math.max(0, Y - Math.ceil(reach)); y <= Math.min(s.h - 1, Y + Math.ceil(reach)); y++) {
    const dy = y - Y
    const row = (dy & 3) * 4
    let u = (from - X) * c + dy * n + W / 2
    let v = -(from - X) * n + dy * c + H / 2
    let o = y * s.w + from
    for (let x = from; x <= to; x++, u += c, v -= n, o++) {
      if (u < 0 || v < 0 || u >= W || v >= H) {
        continue
      }
      const k = ((v | 0) * W + (u | 0)) * 4
      const stone = cells[k + 3]
      if (stone === 0) {
        continue
      }
      const grain = BAYER[row + ((x - X) & 3)]
      const flank = cells[k] * sx + cells[k + 1] * sy
      const lit = flank + cells[k + 2] * sz + grain * 0.95
      const back = 0.75 - flank * 0.2 + grain * 0.9
      const own = stone > 0 ? (stone / 10) | 0 : (INKS.stones - (stone / 10)) | 0
      px32[o] = inks[(own * INKS.lit + (lit <= 0 ? 0 : lit >= INKS.lit ? INKS.lit - 1 : lit | 0)) * INKS.back + (back <= 0 ? 0 : back >= INKS.back ? INKS.back - 1 : back | 0)]
    }
  }
}

/* How strongly a seam throws the star's light back: for a moment only, as the turning rock brings it round. */
export const gleam = (star: number, own: number): number => clamp(Math.cos(star - own)) ** 70
