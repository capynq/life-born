import { bayer, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Here } from '../../land/here'
import { NearScreen } from '../../land/near/nearScreen'
import { CURL, SMOKE } from './folk.constants'
import { finePlume } from './near/finePlume'

export interface Plume {
  /* Its foot on the screen. */
  x: number
  y: number
  high: number
  /* Half its width at the foot and at its end. */
  from: number
  to: number
  seed: number
  /* The row of the ground it stands on: what is before that hides it. */
  row: number
  /* Smoke of its own colour, and how much of it there is. */
  ink?: RGB
  much?: number
}

/* A column of smoke: thin and dense at its foot, wider, slower and thinner the higher it is, bending with the air and never the same twice. */
export function paintPlume(p: Screen, { x, y, high, from, to, seed, row, ink = SMOKE.ink, much = 1 }: Plume, t: number, here: Here): void {
  if (x < -high || x > p.w + 20 || y < 0 || y - high > p.h) {
    return
  }
  const s = seed % 97
  const end = Math.min(high, Math.round(y) + 1)
  if (p instanceof NearScreen && p.fine > 1) {
    p.smoothly(() => finePlume(p, { x, y, high, from, to, seed, row, ink, much }, t, here, { from: Math.max(0, Math.round(y) - p.h + 1), end }))
    return
  }
  for (let j = Math.max(0, Math.round(y) - p.h + 1); j < end; j++) {
    const f = j / high
    const sway = Math.sin(t * CURL.fast - f * 4.6 + s) * f * CURL.wide + Math.sin(t * CURL.slow + f * 8 + s * 2) * f * CURL.more
    const mid = x + SMOKE.lean * high * f ** CURL.bends + sway
    const half = from + (to - from) * f ** CURL.widens
    const v = Math.round(y) - j
    const climbs = j / (CURL.rows[0] + f * CURL.rows[1]) - t * (CURL.climbs[0] - f * CURL.climbs[1])
    const thin = SMOKE.dense * much * (1 - f) ** CURL.thins * Math.min(1, j / 4 + 0.4)
    for (let i = Math.floor(mid - half); i <= mid + half; i++) {
      const d = (i - mid) / half
      const curl = 0.5 + 0.3 * Math.sin(climbs + d * 1.5 + s) + 0.2 * Math.sin(climbs * 0.47 - d * 2.3 + s * 3)
      const a = (1 - d * d) * thin * (CURL.base + curl * CURL.deep)
      const q = Math.floor(a * SMOKE.shades + bayer(i & 15, v & 15)) / SMOKE.shades
      if (q > 0 && !here.hides(i, v, row)) {
        p.ink(i, v, ink, q)
      }
    }
  }
}
