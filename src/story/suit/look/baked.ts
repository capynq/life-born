import { TAU } from '../../base/math'
import { Puppet, type Place } from '../../land/near/figure/puppet'
import { flutterOf } from '../cloak/drape'
import { shapeOf, type Suit } from '../suit'
import { sheet, type Stuffs } from './folds'

/* The steps the spread cloak is drawn in: how far open, how strong the wind, where in its flutter, how the light falls and how torn; so many drawings are kept. */
const STEPS = { open: 6, wind: 3, phase: 10, sun: 5, torn: 8 } as const
const KEPT = 24
/* The sheet of one, in cells about the middle of its upper edge. */
const ROOM = { wide: 12, high: 3, low: 10 } as const
/* Half as wide and as deep, how far its ends hang and how round it stands between its cords. */
const SPREAD = { half: 10, deep: 4.2, sags: 5.5, puffs: 0.14 } as const

/* How far open, how strong the wind, 0 to 1, and where in its flutter. */
export interface Billow {
  open: number
  wind: number
  phase: number
}

const kept = new Map<string, Puppet>()

/* The step of its billow that is drawn now. */
export function billowOf({ drape: { open, x, y, phase } }: Suit): Billow {
  const turn = Math.floor(((phase / TAU) % 1) * STEPS.phase)
  return { open: Math.ceil(open * STEPS.open - 0.2) / STEPS.open, wind: Math.round(Math.min(1, Math.hypot(x, y)) * STEPS.wind) / STEPS.wind, phase: (turn / STEPS.phase) * TAU }
}

/* A place of it, `a` -1 to 1 across and `b` 0 to 1 from behind to before, from the middle of its upper edge; it breathes a little with the wind. */
export function spreadAt({ open, wind, phase }: Billow, a: number, b: number): Place {
  const { half, deep, sags } = SPREAD
  return { x: a * half * open * (1 + 0.05 * Math.sin(phase)), u: -sags * a * a - 2.4 * Math.abs(b - 0.45) + flutterOf(phase, wind, Math.abs(a), b) * 0.6, d: (b - 0.5) * deep * 2 }
}

/* The cloth for a figure of so many points a cell in its light: drawn once a step, and the one not asked for longest is drawn over. */
export function spreadCloth({ fine, sun }: Puppet, suit: Suit, billow: Billow, stuffs: Stuffs): Puppet {
  const [x, u, d] = [sun.x, sun.u, sun.d].map((k) => Math.round(k * STEPS.sun))
  const torn = Math.ceil(suit.torn * STEPS.torn) / STEPS.torn
  const key = [fine, x, u, d, torn, shapeOf(suit.patches), billow.open, billow.wind, billow.phase].join()
  const was = kept.get(key)
  if (was !== undefined) {
    kept.delete(key)
    kept.set(key, was)
    return was
  }
  const old = kept.size < KEPT ? undefined : kept.keys().next().value
  const one = (old === undefined ? undefined : kept.get(old)) ?? new Puppet()
  if (old !== undefined) {
    kept.delete(old)
  }
  one.begin(fine, ROOM.wide, ROOM.high, ROOM.low, { x, u, d })
  sheet(one, { patches: suit.patches, torn }, stuffs, (a, b) => spreadAt(billow, a, b), SPREAD.puffs)
  kept.set(key, one)
  return one
}
