import { blended, hash, packed, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { Here } from '../land/here'
import { NearScreen } from '../land/near/nearScreen'
import { ringOf } from '../land/near/rings'
import { apart } from '../village/lay/lie'
import { DROPS } from './fire.constants'
import type { Rain } from './rain'

const DUSK = packed(...(DROPS.dusk as [number, number, number]))
/* The shower is as strong as this over the village, and gone so far from it. */
const FAR = { from: 330, to: 560 } as const

/* Half how thick a drop is from near, in cells. */
const THIN = 0.22

/* The land is a little darker, thin drops come down aslant, and small rings are where they strike. */
export function paintRain(p: Screen, here: Here, { share, home }: Rain, t: number): void {
  const much = home === null ? 0 : share * smooth(FAR.to, FAR.from, apart(home.hearth, { col: here.view.cx, row: here.view.cy }))
  if (much < 0.02) {
    return
  }
  const { w, h, px32 } = p
  const dims = Math.round(256 * DROPS.dims * much)
  for (let o = 0; o < px32.length; o++) {
    px32[o] = blended(px32[o], DUSK, dims)
  }
  const dx = here.x(0)
  const dy = here.flat(0)
  /* From near fewer of them are before the eye, and each is larger. */
  const few = much / (p instanceof NearScreen ? p.close : 1)
  const wide = w + h * DROPS.slant
  for (let k = 0; k < DROPS.most * few; k++) {
    const fall = t * DROPS.pace * (0.85 + 0.3 * hash(k, 411)) + hash(k, 412) * h
    const turn = Math.floor(fall / h)
    const y = fall - turn * h
    drop(p, (((hash(k + turn * 7, 413) * wide + dx) % wide) + wide) % wide - y * DROPS.slant, y)
  }
  for (let k = 0; k < DROPS.splash * few; k++) {
    const beat = t * 3.1 + hash(k, 414)
    const turn = Math.floor(beat)
    const x = (((hash(k + turn * 11, 415) * w + dx) % w) + w) % w
    const y = (((hash(k + turn * 13, 416) * h + dy) % h) + h) % h
    if (beat - turn < 0.35) {
      splash(p, x, y, beat - turn)
    }
  }
}

const [R, G, B] = DROPS.ink

/* A thin line aslant that fades upward. */
function drop(p: Screen, x: number, y: number): void {
  for (let q = 0; q < DROPS.long; q++) {
    if (p.fine === 1) {
      p.add(x + q * DROPS.slant, y - q, R, G, B, DROPS.a * (1 - q / DROPS.long))
      continue
    }
    const v = Math.floor(y) - q
    const at = (Y: number): number => x + (y - Y) * DROPS.slant
    p.shed(at(v) - 1, v, at(v) + 1, v, DROPS.ink, (X, Y) => (Math.abs(X - at(Y)) < THIN && Y < y ? DROPS.a * Math.max(0, 1 - (y - Y) / DROPS.long) : 0))
  }
}

/* Where one strikes: `f` of a second later. */
function splash(p: Screen, X: number, Y: number, f: number): void {
  if (p.fine > 1) {
    const r = 0.6 + f * 6
    ringOf(p, { x: X, y: Y, rx: r, ry: r * 0.5 }, DROPS.ink, DROPS.a * (1 - f / 0.35))
    return
  }
  const x = Math.round(X)
  const y = Math.round(Y)
  const wing = f < 0.15 ? 1 : 2
  p.add(x - wing, y, R, G, B, DROPS.a)
  p.add(x + wing, y, R, G, B, DROPS.a)
  p.add(x, y - 1, R, G, B, DROPS.a * (f < 0.15 ? 1.4 : 0))
}
