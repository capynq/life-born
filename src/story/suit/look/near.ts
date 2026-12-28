import { hex } from '../../base/math'
import type { Pilot } from '../../land/pilot/pilot'
import type { Place, Puppet } from '../../land/near/figure/puppet'
import { stuffOf, type Stuff } from '../../land/near/figure/stuff'
import { SEAM, CLOTHS } from '../suit.constants'
import type { Suit } from '../suit'
import { openLimbs } from './open'
import { clothAt, inkOf } from './cloth'
import { sheet, type Stuffs } from './folds'

const HIDE = stuffOf([hex('#2a1a16'), hex('#4a3024'), hex('#6b4a34'), hex('#8a6242'), hex('#ab8258')])
const DARK = stuffOf([hex('#160e10'), hex('#241618'), hex('#36221e'), hex('#4a3024'), hex('#5c3e2e')])
const EYE = stuffOf([hex('#f0ac24'), hex('#ffc832'), hex('#ffd84e'), hex('#ffe884'), hex('#fff6c8')])
const PUPIL = stuffOf([hex('#120a0c'), hex('#120a0c'), hex('#1c1014'), hex('#1c1014'), hex('#2a181c')])
const STRAP = stuffOf([hex('#4a3024'), hex('#6b4a34'), hex('#8a6242'), hex('#a87c54'), hex('#c49a70')])
const THREAD = stuffOf([SEAM, SEAM, SEAM, SEAM, SEAM])
const CLOTH = CLOTHS.map((_, k) => stuffOf([-0.85, -0.4, 0, 0.18, 0.45].map((light) => inkOf(k, light))))
const STUFFS: Stuffs = { cloth: CLOTH, thread: THREAD }

/* The mask on the glass of his helmet, by how far a place leans to his left, up and ahead: where it ends, its eyes with their slits, its brows, and the strap behind. */
const FACE = { from: 0.16, side: 0.86, up: 0.78, low: -0.02 } as const
const EYES = { side: 0.4, up: 0.12, wide: 0.27, high: 0.16, slant: 0.35, slit: 0.055 } as const

/* A wave of straight lines, -1 to 1, one a unit. */
const hair = (x: number): number => Math.abs(x - Math.floor(x) - 0.5) * 4 - 1

function faceAt(l: number, u: number, cracked: boolean): Stuff | null {
  const out = (l / FACE.side) ** 2 + ((u - FACE.low) / FACE.up) ** 2
  if (out > 0.92 && out > 1 + 0.05 * Math.sin(l * 23) + 0.03 * Math.sin(u * 31)) {
    return null
  }
  const x = Math.abs(l) - EYES.side
  const y = u - EYES.up - x * EYES.slant
  const eye = (x / EYES.wide) ** 2 + (y / EYES.high) ** 2
  if (eye < 1) {
    return l < 0 && cracked ? PUPIL : Math.abs(x + 0.03) < EYES.slit ? PUPIL : EYE
  }
  if (eye < 1.55) {
    return DARK
  }
  /* The fur runs down from the brow to the cheeks. */
  return hair(l * 3 + hair(u * 1.1) * 0.19) > 0.5 || (Math.abs(l) < 0.08 && u > 0.2) ? DARK : HIDE
}

/* The face of it is asked for once a place, on a grid finer than the points of the nearest zoom, whole and with the eye behind a cracked glass. */
const GRAIN = 96
const known = [0, 1].map(() => new Array<Stuff | null | undefined>((GRAIN * 2) ** 2).fill(undefined))

export function maskAt(l: number, u: number, f: number, cracked: number): Stuff | null {
  if (f < FACE.from) {
    return Math.abs(u - 0.02) < 0.075 ? STRAP : null
  }
  const [i, j] = [Math.floor((l + 1) * GRAIN), Math.floor((u + 1) * GRAIN)]
  const all = known[cracked > 0 ? 1 : 0]
  const o = j * GRAIN * 2 + i
  let of = all[o]
  if (of === undefined) {
    of = all[o] = faceAt((i + 0.5) / GRAIN - 1, (j + 0.5) / GRAIN - 1, cracked > 0)
  }
  return of
}

/* Its ears and its snout, by a place of his head: to his left, up and ahead of its middle, in cells. */
export function maskLimbs(k: Puppet, at: (l: number, u: number, f: number) => Place): void {
  for (const side of [1, -1]) {
    k.limb(at(side * 2.5, 3.1, 1.1), at(side * 3.5, 6.2, 0.6), 1.35, 0.4, HIDE)
    k.limb(at(side * 2.6, 3.4, 1.75), at(side * 3.35, 5.4, 1.1), 0.75, 0.25, DARK)
  }
  k.limb(at(0, -1.3, 3.4), at(0, -1.75, 5), 1.55, 1.05, HIDE)
  k.ball(at(0, -1.35, 5.75), 0.62, 0.8, PUPIL)
}

/* The cloth from near: half as wide at his shoulders and so much more below, from so high down so long, so far out behind his pack, how far the wind takes its hem, and how high: from the side it streams out. */
const HANGS = { half: 3.3, more: 1.7, top: 10.5, long: 8.4, back: 4.9, blown: 7, lifts: 3, streams: 3.6 } as const

export function cloakLimbs(k: Puppet, q: Pilot, over: (l: number, u: number, f: number) => Place): void {
  const { suit } = q
  if (suit === null) {
    return
  }
  if (suit.spread) {
    openLimbs(k, suit, STUFFS, over)
    collar(k, suit, over)
    return
  }
  const { drape } = suit
  const { half, more, top, long, back, blown, lifts, streams } = HANGS
  const aside = Math.abs(over(0, 0, 1).x - over(0, 0, 0).x)
  const rises = Math.hypot(drape.x, drape.y) * lifts + Math.abs(drape.x) * aside * streams
  const place = (a: number, b: number): Place => {
    const at = over(a * (half + more * b), top - long * b, -1 - (back - 1) * Math.sqrt(1 - a ** 4 * (1 - b * 0.7)) * Math.min(1, 0.8 + b * 2) - b * 0.6)
    const much = b * b * blown
    const f = drape.flutter(b, a * 2)
    return { x: at.x + drape.x * much + f, u: at.u + rises * b * b, d: at.d + drape.y * much + f * 0.6 }
  }
  sheet(k, suit, STUFFS, place)
  collar(k, suit, over)
}

/* Its collar, and the clasp at his throat. */
function collar(k: Puppet, suit: Suit, over: (l: number, u: number, f: number) => Place): void {
  k.ball(over(0, HANGS.top, 0.1), 3.5, 0.3, CLOTH[clothAt(suit, 0, 0) % CLOTH.length])
  k.ball(over(0, HANGS.top - 0.3, 3.1), 0.62, 0.9, THREAD)
}
