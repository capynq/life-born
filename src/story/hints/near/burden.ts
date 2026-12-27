import { blaze, douse, haste, isGone } from '../../danger/cues'
import { OVER } from '../../grow/grow.constants'
import { isPiece } from '../../grow/grown'
import { ARM } from '../../hands/hands.constants'
import type { Goal } from '../../hands/hullSpots'
import { isBall, type Item } from '../../hands/things/load'
import type { Cell } from '../../land/here'
import type { LandScene } from '../../land/landScene'
import { apart } from '../../village/lay/lie'
import type { Cue } from '../cue'
import { GROUND_CUE } from '../hints.constants'
import type { Placing } from '../placing'
import { takerOf } from './about'

/* Over his head, and what would come of it. One who waits is gone to by the key itself. */
function give(land: LandScene, at: Placing, item: Item): Cue | null {
  const { afoot: { pilot }, ship } = land
  const who = takerOf(land, item)
  if (isGone(land) || who === null || who.role === null || apart(pilot, who.at) >= apart(pilot, ship)) {
    return null
  }
  const cue: Cue = { ...at.byThing('give', who.at, GROUND_CUE.folk), makes: who.role, far: false, way: 'bring' }
  return apart(pilot, who.at) < who.near ? cue : at.led(cue, who.at, who.near)
}

const onHer = (at: Placing, goal: Goal, aside = 0): Cue => ({ ...at.onHull(goal === 'hatch' ? 'stow' : 'set', goal, aside), far: false, way: 'bear' })

/* Where it belongs on her, or the way there; where none leads, what the key does where he stands. */
function toHer({ works: { hands: { fits, spots } } }: LandScene, at: Placing, { kind }: Item): Cue | null {
  const to = fits !== null && fits !== 'hatch' ? fits : (spots.open(kind).at(0) ?? 'hatch')
  const on = onHer(at, to, isPiece(kind) ? OVER.aside : 0)
  return fits === to ? (to === 'hatch' ? on : { ...on, stays: true }) : (at.led(on, spots.stand(to), GROUND_CUE.stand) ?? (fits === null ? null : onHer(at, fits)))
}

/* A house burns: water goes to it, and with anything else he frees his arms first, as the key does it there. */
function toFire(land: LandScene, at: Placing, { kind }: Item): Cue | null {
  const { fits } = land.works.hands
  const fire = blaze(land)
  if (fire === null) {
    return null
  }
  return isBall(kind) ? at.toFire(douse(land, fire, kind), fire) : fits === null ? at.overHim('lay') : onHer(at, fits)
}

/* She has next to no air and he stands by water with his arms full of something else: he frees them first, as the key does it there. */
const isInTheWay = ({ afoot: { pilot }, works: { hands: { fits } }, villages: { folk } }: LandScene, { kind }: Item, water: Cell | null): boolean => water !== null && !isBall(kind) && fits === null && folk.waiting() === null && apart(pilot, water) <= ARM.pool

/* What can be done with what he bears; `water`: the nearest, while she needs it badly. */
export function burden(land: LandScene, at: Placing, item: Item, water: Cell | null = null): (Cue | null)[] {
  const { kind: load } = item
  const fire = toFire(land, at, item)
  if (fire !== null) {
    return [{ ...fire, load, need: 'now' }]
  }
  if (isInTheWay(land, item, water)) {
    return [{ ...at.overHim('lay'), load, need: 'soon' }]
  }
  const { afoot: { springs }, works: { hands: { fits } } } = land
  const lay = springs.vain ? at.overHim('lay') : null
  return [lay, isPiece(load) || fits !== null ? null : give(land, at, item), toHer(land, at, item)].map((k) => k && { ...k, load, need: haste(land) })
}
