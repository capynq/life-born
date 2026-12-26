import type { NearScreen } from '../../land/near/nearScreen'
import { kept } from '../../land/near/nearScreen'
import { LIGHT, WAVE, WHITE } from '../glove.constants'
import type { Wave } from '../wave'

/* How bright the bent air is, its front and the two bows behind it: how far behind it they run and half how wide they are. */
const AIR = 0.17
const FRONT = { white: 1.5, ends: 2.7 } as const
const BOWS = [{ back: 8, half: 0.4, a: 0.5 }, { back: 16, half: 0.32, a: 0.26 }] as const
/* The thin streaks it draws after it. */
const STREAK = { by: 2.9, half: 0.18, from: 6, to: 12, more: 10, a: 0.2 } as const

/* How much light there is `q` cells behind the front, `side` cells from its middle, and how white it is. */
function litAt(q: number, side: number, edge: number, share: number): { a: number; white: boolean } {
  if (q < FRONT.ends) {
    return q < FRONT.white ? { a: edge, white: true } : { a: edge * (1 - (q - FRONT.white) / (FRONT.ends - FRONT.white)) * 0.7, white: false }
  }
  const bow = BOWS.find((k) => Math.abs(q - k.back) < k.half)
  if (bow !== undefined) {
    return { a: edge * bow.a, white: false }
  }
  const s = Math.abs(side) % STREAK.by
  const ends = STREAK.to + STREAK.more * share
  return { a: q > STREAK.from && q < ends && s < STREAK.half * 2 ? edge * STREAK.a * (1 - (q - STREAK.from) / (ends - STREAK.from)) : 0, white: false }
}

/* The bow of air point by point, half its width `half`: each point shows what lies a little ahead of it. The points are gone through so that what is ahead is not yet bent itself. */
export function nearWave(p: NearScreen, w: Wave, { x, y, half, fades }: { x: number; y: number; half: number; fades: number }): void {
  const { fine, wide, high, px32 } = p
  const { ux, uy, share } = w
  const long = WAVE.thick + WAVE.more + half * WAVE.hangs
  const [mx, my] = [x - (ux * long) / 2, y - (uy * long) / 2]
  const far = { x: (Math.abs(ux) * long) / 2 + Math.abs(uy) * half + 1, y: (Math.abs(uy) * long) / 2 + Math.abs(ux) * half + 1 }
  const i0 = Math.max(0, Math.floor(p.across(mx - far.x)))
  const i1 = Math.min(wide - 1, Math.ceil(p.across(mx + far.x)))
  const j0 = Math.max(0, Math.floor(p.down(my - far.y)))
  const j1 = Math.min(high - 1, Math.ceil(p.down(my + far.y)))
  const [X, Y] = [p.across(x), p.down(y)]
  for (let m = 0; m <= j1 - j0; m++) {
    const j = uy > 0 ? j0 + m : j1 - m
    for (let n = 0; n <= i1 - i0; n++) {
      const i = ux > 0 ? i0 + n : i1 - n
      const [dx, dy] = [(i - X) / fine, (j - Y) / fine]
      const side = dy * ux - dx * uy
      const a = side / half
      if (a <= -1 || a >= 1) {
        continue
      }
      const q = -(dx * ux + dy * uy) - a * a * half * WAVE.hangs
      if (q < 0 || q > WAVE.thick + WAVE.more) {
        continue
      }
      const f = Math.max(0, 1 - q / (WAVE.thick * (1 - a * a) + 1)) * fades
      const from = f === 0 ? -1 : ahead(i + ux * WAVE.bends * f * fine, j + uy * WAVE.bends * f * fine, wide, high)
      const { a: lit, white } = litAt(q, side, (1 - Math.abs(a) ** 3) * fades, share)
      const c = white ? WHITE : LIGHT
      const all = Math.min(1, lit + AIR * f)
      if (all > 0) {
        const o = j * wide + i
        px32[o] = kept(px32[from < 0 ? o : from], Math.round(256 - c[0] * all), Math.round(256 - c[1] * all), Math.round(256 - c[2] * all))
      }
    }
  }
}

/* The point at (i, j), or -1 beyond the rim. */
function ahead(i: number, j: number, wide: number, high: number): number {
  const [x, y] = [Math.round(i), Math.round(j)]
  return x < 0 || y < 0 || x >= wide || y >= high ? -1 : y * wide + x
}
