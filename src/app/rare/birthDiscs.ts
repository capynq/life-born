import { discOf, discStands } from '../../render/birthDisc/discBook'
import { loneDiscOf } from '../../render/birthDisc/loneBook'
import type { PlanetSpec } from '../../systems/types'
import { RARE_DISC } from '../../ui/birthDiscText.constants'

/* What the rare list calls a giant with its birth disc, null for any other world. Discs are read off each frame drawn, for every system there is, so this answers for worlds out of view too. */
export function discGiantName(planet: Pick<PlanetSpec, 'm0'>): string | null {
  return discStands(discOf(planet)) ? RARE_DISC.giant : null
}

/* The same for a body with no star: a giant thrown out young, or a brown dwarf alone. */
export function discLoneName(id: number, lostWorld: boolean): string | null {
  return loneDiscOf(id) === null ? null : lostWorld ? RARE_DISC.lost : RARE_DISC.dwarf
}
