import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Place, Puppet } from '../../land/near/figure/puppet'
import type { Pilot } from '../../land/pilot/pilot'
import { OUTLINE } from '../../land/pilot/pilot.constants'
import type { Suit } from '../suit'
import { SEAM } from '../suit.constants'
import { clothAt, GRID, inkOf, isHole } from './cloth'
import { billowOf, spreadAt, spreadCloth } from './baked'
import type { Stuffs } from './folds'

/* The cloak spread over him in the air, for the small drawing: half as wide, its top over his first row, how far its ends hang and how thick it is; where his hands are. */
const SMALL = { half: 10, top: -10, sags: 5, thick: 3.6, hands: { x: 4, y: -3 } } as const
/* From near: over his hips, its cords and where his hands hold them, and how far the wind takes all of it. */
const NEAR = { up: 29, cord: 0.24, holds: 4.2, reach: 19.6, blown: 2.2 } as const

/* How far out it is just now: it fills with a jerk and breathes with the wind. */
const swell = ({ drape }: Suit): number => drape.open * (1 + 0.05 * Math.sin(drape.phase))

export function paintSmallOpen(p: Screen, q: Pick<Pilot, 'suit'>, x: number, y: number, lost: (x: number, y: number) => boolean): void {
  const { suit } = q
  if (suit === null) {
    return
  }
  const { half, top, sags, thick, hands } = SMALL
  const wide = half * swell(suit)
  const [X, Y] = [x + 5, y]
  const lean = suit.drape.x * 1.5
  const ink = (i: number, j: number): RGB | undefined => {
    const a = i / wide
    if (Math.abs(a) > 1) {
      return undefined
    }
    const edge = top + sags * a * a + lean * a
    /* Its lower edge goes from cord to cord in bows. */
    const b = (j - edge) / (thick * (1 - 0.45 * a * a) + Math.abs(Math.sin(a * Math.PI * 1.5)) * 0.9)
    if (b < 0 || b > 1 || isHole(suit, a, b * 0.9)) {
      return undefined
    }
    const m = Math.floor(((a + 1) / 2) * GRID.across)
    return inkOf(clothAt(suit, m, b < 0.5 ? 0 : 2), 0.4 - b * 1.1 - a * 0.18)
  }
  for (const side of [-1, 1]) {
    const to = { x: side * (wide - 1), y: top + sags + 1 + lean * side }
    for (let k = 0; k <= 6; k++) {
      const at = [Math.round(X + side * hands.x + ((to.x - side * hands.x) * k) / 6), Math.round(Y + hands.y + ((to.y - hands.y) * k) / 6)] as const
      if (!lost(...at)) {
        p.ink(...at, SEAM, 0.7)
      }
    }
  }
  for (let j = top - 2; j <= top + sags + thick + 2; j++) {
    for (let i = -half - 2; i <= half + 2; i++) {
      if (lost(X + i, Y + j)) {
        continue
      }
      const c = ink(i, j)
      if (c !== undefined) {
        p.ink(X + i, Y + j, c)
      } else if ((ink(i - 1, j) ?? ink(i + 1, j) ?? ink(i, j - 1) ?? ink(i, j + 1)) !== undefined) {
        p.ink(X + i, Y + j, OUTLINE, 0.62)
      }
    }
  }
}

/* A canopy of the same cloth over his head, its ends corded to his hands. However he turns, it stands across the picture, as on the small drawing: edge on it would be a heap on his head. */
export function openLimbs(k: Puppet, suit: Suit, stuffs: Stuffs, over: (l: number, u: number, f: number) => Place): void {
  const { up, cord, holds, reach, blown } = NEAR
  const billow = billowOf(suit)
  const mid = over(0, up, 0)
  const at = { x: mid.x + suit.drape.x * blown, u: mid.u, d: mid.d + suit.drape.y * blown }
  const ahead = over(1, 0, 0).x >= over(-1, 0, 0).x ? 1 : -1
  k.stamp(spreadCloth(k, suit, billow, stuffs), at)
  for (const side of [1, -1]) {
    const to = spreadAt(billow, side * 0.94, 0.5)
    k.limb(over(side * ahead * holds, reach, 0.6), { x: at.x + to.x, u: at.u + to.u, d: at.d + to.d }, cord, cord, stuffs.thread)
  }
}
