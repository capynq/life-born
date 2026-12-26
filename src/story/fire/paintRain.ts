import { blended, hash, packed, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { Here } from '../land/here'
import { apart } from '../village/lay/lie'
import { DROPS } from './fire.constants'
import type { Rain } from './rain'

const DUSK = packed(...(DROPS.dusk as [number, number, number]))
/* The shower is as strong as this over the village, and gone so far from it. */
const FAR = { from: 330, to: 560 } as const

/* The land is a little darker, thin drops come down aslant, and small rings are where they strike. */
export function paintRain(p: Screen, here: Here, { share, home }: Rain, t: number): void {
  const much = home === null ? 0 : share * smooth(FAR.to, FAR.from, apart(home.hearth, { col: here.view.cx, row: here.view.cy }))
  if (much < 0.02) {
    return
  }
  const { w, h, px32 } = p
  const dims = Math.round(256 * DROPS.dims * much)
  for (let o = 0; o < w * h; o++) {
    px32[o] = blended(px32[o], DUSK, dims)
  }
  const dx = here.x(0)
  const dy = here.flat(0)
  const [r, g, b] = DROPS.ink
  const wide = w + h * DROPS.slant
  for (let k = 0; k < DROPS.most * much; k++) {
    const fall = t * DROPS.pace * (0.85 + 0.3 * hash(k, 411)) + hash(k, 412) * h
    const turn = Math.floor(fall / h)
    const y = fall - turn * h
    const x = (((hash(k + turn * 7, 413) * wide + dx) % wide) + wide) % wide - y * DROPS.slant
    for (let q = 0; q < DROPS.long; q++) {
      p.add(x + q * DROPS.slant, y - q, r, g, b, DROPS.a * (1 - q / DROPS.long))
    }
  }
  for (let k = 0; k < DROPS.splash * much; k++) {
    const beat = t * 3.1 + hash(k, 414)
    const turn = Math.floor(beat)
    const f = beat - turn
    const x = Math.round((((hash(k + turn * 11, 415) * w + dx) % w) + w) % w)
    const y = Math.round((((hash(k + turn * 13, 416) * h + dy) % h) + h) % h)
    if (f < 0.35) {
      const wing = f < 0.15 ? 1 : 2
      p.add(x - wing, y, r, g, b, DROPS.a)
      p.add(x + wing, y, r, g, b, DROPS.a)
      p.add(x, y - 1, r, g, b, DROPS.a * (f < 0.15 ? 1.4 : 0))
    }
  }
}
