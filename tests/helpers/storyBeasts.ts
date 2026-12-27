import { Beasts } from '../../src/story/beasts/beasts'
import type { Company } from '../../src/story/beasts/company'
import { Dealings } from '../../src/story/beasts/dealings'
import type { By } from '../../src/story/force/force'
import { KEYS } from '../../src/story/flight/keys.constants'
import type { Cell } from '../../src/story/land/here'
import { Puffs } from '../../src/story/land/craft/puffs'
import type { Ground } from '../../src/story/land/ground/ground'
import type { Will } from '../../src/story/land/will'
import { Tracks } from '../../src/story/land/view/tracks'
import { madeGround, DT } from './storyAfoot'
import { lineOn } from './storyGroundLine'

export const MEADOW: Ground = { ...madeGround(() => ({})), bears: true, airless: false }

/* He on a ground where a herd lives, with the line on his belt and all he can do to them. */
export function amongBeasts(ground: Ground = MEADOW, world = 23, company: Partial<Company> = {}) {
  const at = { col: ground.w / 2, row: ground.rows / 2 }
  const r = lineOn(ground, at, true)
  const beasts = new Beasts(r.here, new Puffs(), new Tracks())
  const minded: { at: Cell; by: By }[] = []
  /* The year it is there. */
  const time = { year: 100 }
  const dealings = new Dealings(beasts, r.works, r.afoot, () => time.year, (hearth, by) => minded.push({ at: hearth, by }))
  r.works.line.living = { folk: () => [], boats: () => [], beasts: () => dealings.ropes.all() }
  r.works.bench.yard.key = { sysId: 1, slot: 0, moon: 0, spot: 5 }
  beasts.arrive(world, 5, r.ship)
  dealings.settles()
  const [herd] = beasts.herds
  const [who] = herd.beasts.filter((k) => !k.young)
  const stand = (to: Cell): void => {
    Object.assign(r.here.view, { cx: to.col, cy: to.row })
    r.pilot.put(to, null)
  }
  const step = (will: Partial<Will> = {}, f = false): void => {
    if (dealings.rides({ x: 0, y: 0, keys: false, click: null, held: false, rise: false, act: false, rest: false, ...will }, r.input)) {
      r.taps.clear()
    } else {
      r.step(will, f)
    }
    beasts.step(DT, { pilot: r.pilot, ship: r.ship, aloft: false, fires: [], bears: r.works.hands.held.item, ...company })
    dealings.step(DT)
  }
  const run = (s: number, will: Partial<Will> = {}, f = false, each: () => boolean | void = () => undefined): void => {
    for (let k = 0; k < s / DT && each() !== true; k++) {
      step(will, f)
    }
  }
  const hand = (): void => {
    r.taps.add(KEYS.hand[0])
    step()
  }
  return { ...r, beasts, dealings, herd, who, minded, time, stand, step, run, hand }
}
