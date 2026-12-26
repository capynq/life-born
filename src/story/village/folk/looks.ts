import type { Draws } from '../../../render/closer/draws'
import type { RGB } from '../../base/math'
import { dyeOf } from '../dyes'
import type { People } from '../village'
import { COUNT, EDGE, FOOT, HAIR, LEG, PLAIN, SKINS, STRAW } from './folk.constants'

/* What one of a people looks like, an ink for each letter of the sprites. */
export interface Looks {
  child: boolean
  long: boolean
  hat: boolean
  inks: Readonly<Record<string, RGB>>
  /* The colour of their people and its shade: the coat of everyone with a craft. */
  dye: { c: RGB; d: RGB }
}

const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * (k + (1 - k) * 0.25)]
const lift = (c: RGB, k: number): RGB => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)]

/* Most wear the colour of their people, no two quite the same; the rest what grows on their land. */
export function looksOf(people: People, draws: Draws, grown = false): Looks {
  const child = draws.next() < COUNT.child && !grown
  const dyed = draws.next() < 0.62
  const plain = PLAIN[Math.floor(draws.next() * PLAIN.length)]
  const coat = lift(dyed ? dyeOf(people) : plain, 0.84 + draws.next() * 0.34)
  const skin = lift(SKINS[(people.seed + (draws.next() < 0.3 ? 1 : 0)) & 3], 0.94 + draws.next() * 0.12)
  const hair = draws.next() < 0.22 ? shade(dyeOf(people), 0.8) : HAIR[Math.floor(draws.next() ** 1.3 * HAIR.length)]
  const belt = dyed ? plain : dyeOf(people)
  const own = lift(dyeOf(people), 1.08)
  return {
    dye: { c: own, d: shade(own, 0.7) },
    child, long: !child && draws.next() < 0.45, hat: !child && draws.next() < 0.3,
    inks: { h: hair, H: shade(hair, 0.72), s: skin, S: shade(skin, 0.78), c: coat, d: shade(coat, 0.7), b: belt, l: LEG, L: shade(LEG, 0.75), f: FOOT, y: STRAW, Y: shade(STRAW, 0.78), k: EDGE },
  }
}
