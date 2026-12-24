import { hasTrojans } from '../systems/trojans'
import type { PlanetSpec } from '../systems/types'
import type { PlanetCardLines } from './describePlanet'
import { TROJAN_TEXT as T } from './trojanText.constants'

/* Tells `lines` of the swarms on a giant's orbit round a star of `starMass`; what else is rare about it keeps its line of story. */
export function trojanCard(lines: PlanetCardLines, planet: PlanetSpec, starMass: number): void {
  if (hasTrojans(planet, starMass)) {
    lines.mark = lines.mark === undefined ? { story: T.story, note: T.note } : { note: T.note, ...lines.mark }
  }
}
