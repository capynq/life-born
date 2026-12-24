import { WORN_FROM } from '../render/worldWear/wear.constants'
import { wearOf } from '../render/worldWear/wearBook'
import { wornSize } from '../systems/rareWorlds'
import type { PlanetSpec } from '../systems/types'
import { formatSignificant } from './describeFormat'
import type { PlanetCardLines } from './describePlanet'
import { coreNote, puffNote, WORN_TEXT as T, YOUNG_STAR_S } from './wornWorldText.constants'

/* The share from which a giant is told of as a core. */
const BARE = 0.5

/* A world as its card gives its size: swollen, or stripped to what is left of it. */
export function wornPlanet(planet: PlanetSpec): PlanetSpec {
  const wear = wearOf(planet)
  return wear === null || (wear.puff === 0 && wear.core === 0) ? planet : { ...planet, ...wornSize(planet, wear) }
}

/* Tells `lines` what its star or its youth has made of a world; `starAge` in game seconds. */
export function wornWorldCard(lines: PlanetCardLines, planet: PlanetSpec, starAge: number): void {
  const wear = wearOf(planet)
  if (wear === null || lines.mark !== undefined) {
    return
  }
  const { air, dust, puff, core } = wear
  if (core >= WORN_FROM) {
    const bare = core >= BARE
    lines.cls = bare ? T.core.name : T.air.giant
    lines.mark = { story: bare ? T.core.story : T.core.going, note: coreNote(formatSignificant(planet.massEarth)) }
  } else if (dust >= WORN_FROM) {
    lines.cls = T.dust.name
    lines.mark = { story: T.dust.story }
  } else if (puff >= WORN_FROM && puff >= air) {
    lines.cls = T.puff.name
    lines.mark = { story: T.puff.story, note: puffNote(formatSignificant(planet.radiusEarth)) }
  } else if (air >= WORN_FROM) {
    lines.cls = planet.composition === 'hotJupiter' ? T.air.giant : T.air.subNeptune
    lines.mark = { story: T.air.story, note: starAge < YOUNG_STAR_S ? T.air.young : T.air.near }
  }
}
