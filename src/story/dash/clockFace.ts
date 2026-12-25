import { smooth, TAU, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { METAL, SILL } from './dash.constants'
import { well } from './well'

const R = SILL.r - 2
const QUARTER: RGB = [246, 224, 176]
const HOUR: RGB = [140, 122, 104]

function hand(p: Screen, x: number, y: number, turns: number, long: number, c: RGB): void {
  const a = turns * TAU
  p.stroke(x, y, Math.round(x + Math.sin(a) * long), Math.round(y - Math.cos(a) * long), c)
}

/* One long hand and one short one. Near a world it hardly moves; the farther out, the faster it goes. `turns` counts the long hand's rounds, `pace` how fast it runs. */
export function clockFace(p: Screen, x: number, y: number, turns: number, pace: number): void {
  p.disc(x, y, R + 2, METAL[0])
  well(p, x, y, R)
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU
    p.ink(Math.round(x + Math.sin(a) * (R - 2)), Math.round(y - Math.cos(a) * (R - 2)), k % 3 === 0 ? QUARTER : HOUR)
  }
  /* When the years run past her the long hand is a fan of light. */
  const run = smooth(3, 16, pace)
  if (run > 0.02) {
    p.glow(x, y, R * 2.4, [170, 200, 255], 0.3 * run, 5)
    const wide = Math.min(0.85, pace * 0.012) * TAU
    for (let j = -8; j <= 8; j++) {
      for (let i = -8; i <= 8; i++) {
        const d = Math.hypot(i, j)
        const a = (((turns * TAU - Math.atan2(i, -j)) % TAU) + TAU) % TAU
        if (d >= 1 && d <= 8 && a < wide) {
          p.add(x + i, y + j, 190, 210, 255, 0.62 * run * (1 - a / wide))
        }
      }
    }
  }
  hand(p, x, y, turns / 12, 5, [206, 160, 110])
  hand(p, x, y, turns, 7.6, [255, 236, 196])
  p.ink(x, y, [255, 214, 140])
}
