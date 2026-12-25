import type { Stroke } from '../force/use'
import type { Force } from '../force/force'
import type { Cell } from '../land/here'
import type { Aim, Gear } from './gear'
import type { SHIP_PLACES } from './pieces.constants'

type ShipPlace = (typeof SHIP_PLACES)[number]

/* The blow her piece at a place gives, or null where she wears none that gives this force. */
export function strokeOf(gear: Gear, place: ShipPlace, force: Force): Stroke | null {
  const piece = gear.at(place)
  if (piece === null || !gear.table[piece].forces.includes(force)) {
    return null
  }
  const { reach, strength } = gear.table[piece]
  return { force, reach, strength, by: 'ship' }
}

/* Her piece at a place, turned from where she is on what lies by her: it needs no hand and no press. True when it takes hold. */
export function fromShip(gear: Gear, place: ShipPlace, aim: Aim, from: Cell, dt: number): boolean {
  const got = gear.pickAt(place, aim)
  const stroke = got === null ? null : strokeOf(gear, place, got.use.force)
  /* The living would ask for a wind-up, and there is no hand to give one. */
  if (got === null || stroke === null || got.target.harms === true || !got.target.near(from)) {
    return false
  }
  const { at } = got.target
  const [dx, dy] = [at.col - from.col, at.row - from.row]
  const d = Math.hypot(dx, dy) || 1
  got.target.hit({ ...stroke, at, dir: { x: dx / d, y: dy / d } }, dt)
  return true
}
