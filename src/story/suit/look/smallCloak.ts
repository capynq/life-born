import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Pilot } from '../../land/pilot/pilot'
import { OUTLINE } from '../../land/pilot/pilot.constants'
import type { Suit } from '../suit'
import { SEAM } from '../suit.constants'
import { paintSmallOpen } from './open'
import { clothAt, GRID, inkOf, isHole } from './cloth'

/* The cloth as it hangs from his shoulders: so many rows long, half as wide at the top and how much wider at the hem, and how far the wind takes its hem. */
const HANGS = { rows: 9, half: 3.6, more: 1.3, blown: 7, lifts: 1.75 } as const
/* From the side it begins behind him, is as deep as his pack and streams out: its hem rises more, and keeps its thickness however it slants. */
const SIDE = { half: 1.9, more: 0.6, back: -3.4, lifts: 4.2, slants: 0.55 } as const
/* His collar is so many rows under the top of him; bent down, from behind, his back is uppermost and the cloth lies over it. */
const COLLAR = 7
const BACK = 1

interface Stood {
  /* The first column and row of him, and how many rows of him are over the water. */
  x: number
  y: number
  rows: number
  lost: (x: number, y: number) => boolean
}

type Inked = (i: number, j: number) => RGB | undefined

/* The ink of the cloth at a cell counted from the middle of his shoulders, right and down. */
function clothInk(q: Pilot, suit: Suit): Inked {
  const { drape } = suit
  const side = q.face === 'side'
  const way = q.left ? -1 : 1
  const wide = side ? SIDE : HANGS
  const along = side ? drape.x : drape.x * 0.9
  const long = Math.max(4, HANGS.rows - Math.abs(drape.x) * wide.lifts - Math.abs(drape.y) * 1.5)
  return (i, j) => {
    const b = j / long
    if (b < 0 || b > 1) {
      return undefined
    }
    const mid = (side ? SIDE.back * way : 0) + along * HANGS.blown * b * b + drape.flutter(b, 0) * 1.4
    const slant = side ? 1 + (SIDE.slants * Math.abs(along) * HANGS.blown * 2 * b) / long : 1
    const a = (i - mid) / ((wide.half + wide.more * b) * slant)
    if (Math.abs(a) > 1 || isHole(suit, a, b)) {
      return undefined
    }
    const [m, n] = [Math.floor(((a + 1) / 2) * GRID.across * (side ? 0.5 : 1)), Math.floor(b * GRID.down)]
    const fold = Math.sin(a * 5 + drape.phase * 0.5 + b * 1.5) * 0.35 - a * 0.3 - b * 0.15
    return inkOf(clothAt(suit, m, n), fold)
  }
}

/* The cloak of the small drawing: behind him where he looks at one, over his back else. */
export function paintSmallCloak(p: Screen, q: Pilot, { x, y, rows, lost }: Stood): void {
  const { suit } = q
  if (suit === null || !suit.wears('cloak')) {
    return
  }
  if (suit.spread) {
    paintSmallOpen(p, q, x, y, lost)
    return
  }
  const ink = clothInk(q, suit)
  const collar = q.face === 'back' && (q.spent || q.down > 0) ? BACK : COLLAR
  const [X, Y] = [x + 5, y + collar]
  const reach = Math.ceil(HANGS.half + HANGS.more + HANGS.blown) + 1
  for (let j = 0; j <= Math.min(HANGS.rows + 1, rows - collar - 1); j++) {
    for (let i = -reach; i <= reach; i++) {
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

/* Its collar goes round his neck in front, with a clasp. */
export function paintCollar(p: Screen, q: Pilot, { x, y, lost }: Stood): void {
  const { suit } = q
  if (suit === null || !suit.wears('cloak') || q.face === 'back') {
    return
  }
  const [from, to, clasp] = q.face === 'front' ? [2, 8, 5] : q.left ? [3, 8, 4] : [2, 7, 6]
  for (let i = from; i <= to; i++) {
    const at = [x + i, y + COLLAR] as const
    if (!lost(...at)) {
      p.ink(...at, i === clasp ? SEAM : inkOf(clothAt(suit, 0, 0), i < clasp ? 0.1 : -0.25))
    }
  }
}
