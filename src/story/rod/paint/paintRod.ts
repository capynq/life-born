import type { Screen } from '../../base/screen'
import { hash, type RGB } from '../../base/math'
import { seenAt, type Bench } from '../../hands/bench'
import type { Rod } from '../rod'
import { STAFF } from '../rod.constants'
import { CAIRN } from '../storm/storm.constants'
import { crawls } from './paintArcs'
import { SHAPE } from './paint.constants'
import { paintStaff } from './staff'

const UP = -Math.PI / 2
/* Where he holds it by his side, by the way he looks, and how it leans. */
const SIDE = { front: { x: 7, turn: 0.06 }, back: { x: -7, turn: -0.06 }, side: { x: 4, turn: 0.12 } } as const
/* On his back: from which hip to which shoulder. */
const BACK = { front: { x: -5, y: 9, turn: 0.5, from: 17 }, back: { x: -6, y: 8, turn: 0.45, from: 0 }, side: { x: -7, y: 6, turn: -0.08, from: 0 } } as const
/* On the ground beside him, where the blow threw it. */
const LAID = { x: -9, y: 4, turn: 0.1 } as const
/* Raised: how far behind his hand its butt is, and how high that hand. */
const GRIP = { back: 7, up: 8.5, out: 5 } as const

/* His arm while he aims it, in cells from between his boots; null while it stands by his side. */
export const raisedOf = ({ gather, recoil, dir, inHand }: Pick<Rod, 'gather' | 'recoil' | 'dir' | 'inHand'>): { x: number; up: number } | null => (gather === null && (recoil <= 0.02 || !inHand) ? null : { x: dir.x * GRIP.out, up: GRIP.up - dir.y * GRIP.out * 0.6 })

export function paintRod(p: Screen, rod: Rod, { here, pilot }: Bench, t: number): void {
  if (!rod.worn || (pilot.climb > 0 && !pilot.aloft)) {
    return
  }
  const x = here.x(pilot.col)
  const y = here.flat(seenAt(here, pilot)) - pilot.climb
  const flip = pilot.face === 'side' && pilot.left ? -1 : 1
  const { full, share } = rod
  const lit = Math.max(share, rod.recoil)
  if (pilot.down > 0) {
    paintStaff(p, { x: x + LAID.x, y: y + LAID.y, turn: LAID.turn, full, lit: 0 })
    return
  }
  if (!rod.inHand || pilot.laden || pilot.sits) {
    const at = BACK[pilot.face]
    paintStaff(p, { x: x + at.x * flip, y: y - at.y, turn: UP + at.turn * flip, full, lit: 0, from: at.from })
    return
  }
  const hand = raisedOf(rod)
  if (hand === null) {
    const at = SIDE[pilot.face]
    paintStaff(p, { x: x + at.x * flip, y: y - 1, turn: UP + at.turn * flip, full, lit: 0 })
    return
  }
  const turn = Math.atan2(rod.dir.y * 0.6 - 0.12, rod.dir.x)
  const kick = rod.recoil * 3
  const tip = paintStaff(p, { x: x + hand.x - Math.cos(turn) * (GRIP.back + kick), y: y - hand.up - Math.sin(turn) * (GRIP.back + kick), turn, full: full * (1 - 0.5 * share), lit })
  if (share > 0.1) {
    crawls(p, tip.x, tip.y, 3 + 3 * share, share, t)
  }
}

const STONES = [{ x: -7, y: 1, r: 4.4 }, { x: 7, y: 0.5, r: 4 }, { x: 0, y: 2.5, r: 5 }, { x: -3.5, y: -2.5, r: 3.8 }, { x: 4, y: -2.6, r: 3.5 }] as const

/* It stands upright in a heap of stones, and small sparks run over it. */
export function paintLyingRod(p: Screen, X: number, Y: number, t: number, shine: number): void {
  p.spread(X - 14, Y - 1, X + 14, Y + 7, 0.35, (x, y) => (((x - X) / 13) ** 2 + ((y - Y - 3) / 4) ** 2 < 1 ? STAFF.dark : null))
  paintStaff(p, { x: X, y: Y - 1, turn: UP + 0.1, full: 0.75 + 0.25 * Math.sin(t * 2), lit: 0.25 + 0.2 * shine })
  p.spread(X - 14, Y - 8, X + 14, Y + 8, 1, (x, y) => heap(x - X, y - Y))
  if (hash(Math.floor(t * 3), 995) < 0.55) {
    crawls(p, X + 1, Y - SHAPE.coils[1], 7, 0.7, t)
  }
}

function heap(x: number, y: number): RGB | null {
  let ink: RGB | null = null
  for (const k of [STONES[3], STONES[4], STONES[0], STONES[1], STONES[2]]) {
    const [i, j] = [(x - k.x) / k.r, (y - k.y) / (k.r * 0.78)]
    const d = Math.hypot(i, j)
    if (d < 1) {
      const lit = -i * 0.4 - j
      ink = lit > 0.45 ? CAIRN.pale : lit > -0.25 ? CAIRN.mid : CAIRN.deep
    } else if (d < 1.18 && ink === null) {
      ink = STAFF.dark
    }
  }
  return ink
}
