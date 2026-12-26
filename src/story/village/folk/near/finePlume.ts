import { BAYER, blended, packed, TAU } from '../../../base/math'
import type { Here } from '../../../land/here'
import type { NearScreen } from '../../../land/near/nearScreen'
import { CURL, SMOKE } from '../folk.constants'
import type { Plume } from '../smoke'

const STEPS = 1024
const WAVE = Float32Array.from({ length: STEPS }, (_, k) => Math.sin((k / STEPS) * TAU))
/* In so many steps it covers what is behind it. */
const TONES = SMOKE.shades * 2
const MOST = CURL.base + CURL.deep
const sine = (a: number): number => WAVE[Math.floor((a * STEPS) / TAU) & (STEPS - 1)]

/* The same smoke from near, point by point; `end` of its cells are in the picture, from the `from`th on. */
export function finePlume(p: NearScreen, { x, y, high, from, to, seed, row, ink = SMOKE.ink, much = 1 }: Plume, t: number, here: Here, part: { from: number; end: number }): void {
  const s = seed % 97
  const foot = Math.round(y)
  const { fine, wide, px32 } = p
  const c32 = packed(ink[0], ink[1], ink[2])
  const at = (f: number): { mid: number; half: number } => ({ mid: x + SMOKE.lean * high * f ** CURL.bends + Math.sin(t * CURL.fast - f * 4.6 + s) * f * CURL.wide + Math.sin(t * CURL.slow + f * 8 + s * 2) * f * CURL.more, half: from + (to - from) * f ** CURL.widens })
  let low = at(part.from / high)
  for (let j = part.from; j < part.end; j++) {
    const v = foot - j
    const top = at((j + 1) / high)
    const f = j / high
    const slow = CURL.rows[0] + f * CURL.rows[1]
    const climbs = t * (CURL.climbs[0] - f * CURL.climbs[1])
    const thin = SMOKE.dense * much * (1 - f) ** CURL.thins * Math.min(1, j / 4 + 0.4) * TONES
    for (let q = 0; q < fine; q++) {
      /* From the foot of this cell up to the next one, 0 to 1. */
      const k = 1 - (q + 0.5) / fine
      const n = Math.round(p.down(v)) + q
      if (n < 0 || n >= p.high) {
        continue
      }
      const half = low.half + (top.half - low.half) * k
      const mid = low.mid + (top.mid - low.mid) * k
      const c = (j + k) / slow - climbs
      const left = p.across(0)
      const dither = (n & 3) << 2
      const last = Math.min(wide - 1, Math.floor((mid + half + 0.5) * fine + left - 0.5))
      let cell = NaN
      let hidden = false
      for (let i = Math.max(0, Math.ceil((mid - half + 0.5) * fine + left - 0.5)); i <= last; i++) {
        const X = (i - left + 0.5) / fine
        const d = (X - 0.5 - mid) / half
        const body = (1 - d * d) * thin
        const grain = BAYER[dither | (i & 3)]
        if (body * MOST + grain < 1) {
          continue
        }
        const on = Math.floor(X)
        if (on !== cell) {
          cell = on
          hidden = here.hides(on, v, row)
        }
        if (hidden) {
          continue
        }
        const curl = 0.5 + 0.3 * sine(c + d * 1.5 + s) + 0.2 * sine(c * 0.47 - d * 2.3 + s * 3)
        const tone = Math.floor(body * (CURL.base + curl * CURL.deep) + grain)
        px32[n * wide + i] = blended(px32[n * wide + i], c32, Math.round((256 * Math.min(TONES, tone)) / TONES))
      }
    }
    low = top
  }
}
