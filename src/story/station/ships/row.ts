import { clamp } from '../../base/math'
import { Dice } from './kit/dice'
import type { Make } from './make'
import { PURPOSES, type Purpose, type Shipwrights } from './people'
import { shipOf, type WayName } from './shipwright'

/* A people that builds in a yard. How old it is, is told by its ships. */
export type Builders = Omit<Shipwrights, 'era'>
/* What does not follow from the people, for one who wants to see it. */
export interface Asked { way?: WayName; purpose?: Purpose }

/* After so many ships a people has long been out among the stars. */
const OLD = 8
const SALT = 900

/* What their ships are for, four by four, each people in its own order. One that lives in peace has another ship in place of the one with guns: the one two places off, so that no two in a row are alike. */
function turnsOf({ seed, warlike }: Builders): readonly Purpose[] {
  const dice = new Dice(seed, SALT)
  const four = PURPOSES.map((purpose, k) => ({ purpose, key: dice.at(k) })).sort((a, b) => a.key - b.key).map(({ purpose }) => purpose)
  const guns = four.indexOf('warship')
  return warlike ? four : four.map((purpose, k) => (k === guns ? four[(guns + 2) % 4] : purpose))
}

/* What the ship of this number is for, and how many of that kind they have built before it. */
export function purposeOf(who: Builders, ship: number): { purpose: Purpose; before: number } {
  const turns = turnsOf(who)
  const purpose = turns[ship % 4]
  const same = (some: readonly Purpose[]): number => some.filter((k) => k === purpose).length
  return { purpose, before: Math.floor(ship / 4) * same(turns) + same(turns.slice(0, ship % 4)) }
}

/* Only the last one asked for. */
const MADE = new Map<string, Make>()

/* The ship of this number in a people's yard: always the same one, and the last one asked for is remembered. */
export function inRow(who: Builders, ship: number, asked: Asked = {}): Make {
  const key = JSON.stringify([who, ship, asked])
  const known = MADE.get(key)
  if (known !== undefined) {
    return known
  }
  const { purpose, before } = purposeOf(who, ship)
  const make = shipOf({ ...who, era: clamp(ship / OLD) }, asked.purpose ?? purpose, before, asked.way)
  MADE.clear()
  MADE.set(key, make)
  return make
}
