import { DUST_GONE } from '../../render/birthDisc/disc.constants'
import { discOf } from '../../render/birthDisc/discBook'
import { loneDiscOf } from '../../render/birthDisc/loneBook'
import { DISC_WIDE_AU } from '../../systems/birthDisc.constants'
import type { PlanetSpec } from '../../systems/types'
import { RARE_DISC } from '../../ui/birthDiscText.constants'

/* What the finder lists of the birth discs, for its count, its tiles and its way alike: those that plainly show and will for a while, so that none has faded when a flight to it ends. Discs are read off each frame drawn, for every system there is, so this answers for worlds out of view too. */
const listed = <D extends { part: number }>(disc: D | null): D | null => (disc !== null && disc.part < DUST_GONE[0] ? disc : null)

export type GiantDisc = 'great' | 'plain'

/* The listed disc of a giant round its star, null for any other world. */
export function listedGiantDisc(planet: Pick<PlanetSpec, 'm0'>): GiantDisc | null {
  const disc = listed(discOf(planet))
  return disc === null ? null : 2 * disc.reach > DISC_WIDE_AU[0] ? 'great' : 'plain'
}

/* Whether a body with no star has a listed disc. */
export function listedLoneDisc(id: number): boolean {
  return listed(loneDiscOf(id)) !== null
}

/* What the cards call a body with no star that has any of its disc left: a giant thrown out young, or a brown dwarf alone. */
export function discLoneName(id: number, lostWorld: boolean): string | null {
  return loneDiscOf(id) === null ? null : lostWorld ? RARE_DISC.lost : RARE_DISC.dwarf
}
