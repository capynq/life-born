import { hash32 } from '../../sim/rng'
import { STAGE } from '../../systems/civ/config'
import { PATTERN } from '../../systems/civ/patterns'
import { ruinShown } from '../../systems/world/ruins'
import type { OddKey } from './oddHulls'
import { DERELICT_ONE_IN, DERELICT_SALT, DERELICT_YEARS, FLEET_SHIPS, SIGHT } from './sights.constants'

/* Which rare sight a world has (LB-143, step 10), one at most: the flagship of a famous people, else the fleet of a golden age, else a cold hull of a people long gone. */

export interface SightPlan {
  kind: number
  slot: number
  civ: number
  hue: number
  /* A famous people's own hull, for its flagship and for the cold hull it left. */
  odd: OddKey | null
  ships: number
}

export interface SightSite extends SightPlan {
  /* The seconds of the stations' clock at which it came and went; -Infinity and Infinity for one that was there from the first and stays. */
  came: number
  left: number
}

/* A living people as the rule reads it; `slot` is its seat. */
export interface SeatFacts {
  id: number
  slot: number
  stage: number
  pattern: number
  patternStart: number
  hue: number
  odd: OddKey | null
}

export interface LostFacts {
  id: number
  slot: number
  ended: number
  /* Whether it reached the stars, and the people it joined (-1 for none). */
  stars: boolean
  joined: number
  /* Whether it ascended, and whether any people that came of it outlived it. */
  ascended: boolean
  heirs: boolean
  hue: number
  odd: OddKey | null
}

const inSpace = (stage: number): boolean => stage >= STAGE.spacefaring && stage < STAGE.ended

const golden = (pattern: number): boolean => pattern === PATTERN.golden || pattern === PATTERN.homeGolden

/* What flies over the seat of a people at peace. */
export function livingSight(p: SeatFacts): SightPlan | null {
  if (p.slot < 0 || !inSpace(p.stage)) {
    return null
  }
  const own = { slot: p.slot, civ: p.id, hue: p.hue, odd: p.odd }
  if (p.odd !== null) {
    return { ...own, kind: SIGHT.odd, ships: 1 }
  }
  const [least, most] = FLEET_SHIPS
  return golden(p.pattern) ? { ...own, kind: SIGHT.fleet, ships: least + (hash32(p.id, Math.floor(p.patternStart / 1000)) % (most - least + 1)) } : null
}

/* What a star people that died out left over its home once its ruins are gone. A cold hull means nobody was left: none for a people that joined another, ascended or lives on in others. */
export function lostSight(seed: number, p: LostFacts, year: number): SightPlan | null {
  const there = p.slot >= 0 && p.stars && p.joined < 0 && !p.ascended && !p.heirs && !ruinShown(p.ended, year) && year - p.ended < DERELICT_YEARS && hash32(hash32(seed, DERELICT_SALT), p.id) % DERELICT_ONE_IN === 0
  return there ? { kind: SIGHT.derelict, slot: p.slot, civ: p.id, hue: p.hue, odd: p.odd, ships: 1 } : null
}
