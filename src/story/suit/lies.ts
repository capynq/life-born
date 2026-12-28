import type { Gear } from '../gear/gear'
import type { GroundKey } from '../hands/finds'
import { lieOn } from '../hands/things/lieOn'
import type { Thing } from '../hands/things/load'
import { MIDDLE } from '../land/ground/ground.constants'
import type { Cell } from '../land/here'
import { offBy, ringSearch } from '../village/lay/lie'
import { shapeOf, Suit } from './suit'
import { ALL, BESIDE, GARBS, type Garb } from './suit.constants'

export const garbThing = (garb: Garb, at: Cell, suit: Suit): Thing => ({ kind: garb, id: GARBS[garb].id, shape: garb === 'cloak' ? shapeOf(suit.patches) : 0, col: Math.round(at.col), row: Math.round(at.row), air: null, out: true })

/* The mask he has not taken yet lies where it lay. */
function untouched(key: GroundKey, { suit }: Gear): Thing[] {
  const { offer } = suit
  if (offer === null || suit.owns('mask') || offer.key.sysId !== key.sysId || offer.key.slot !== key.slot || offer.key.moon !== key.moon) {
    return []
  }
  const at = lieOn(offer.key.spot, offer.thing, key.spot)
  if (at === null) {
    return []
  }
  const thing = { ...offer.thing, ...at, air: null }
  suit.offer = { key, thing }
  return [thing]
}

/* Those of his that he left on this ground; and for tests and tools those he has not got yet, beside where he comes down. */
export function suitThings(key: GroundKey, gear: Gear | undefined, isOpen: (at: Cell) => boolean): Thing[] {
  if (gear === undefined) {
    return []
  }
  const { suit } = gear
  const left = suit.on(key).flatMap((k) => {
    const at = lieOn(k.spot, k, key.spot)
    return at === null ? [] : [garbThing(k.garb, at, suit)]
  })
  if (!Suit.soon) {
    return [...left, ...untouched(key, gear)]
  }
  const fresh = ALL.filter((k) => !suit.owns(k)).flatMap((k, n) => {
    const at = ringSearch(offBy(MIDDLE, BESIDE.by, (n - 0.5) * BESIDE.apart), BESIDE.step, BESIDE.seek, isOpen)
    return at === null ? [] : [garbThing(k, at, suit)]
  })
  return [...left, ...fresh]
}
