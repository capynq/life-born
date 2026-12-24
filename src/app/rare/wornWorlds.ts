import { WORN_FROM } from '../../render/worldWear/wear.constants'
import { wearOf } from '../../render/worldWear/wearBook'
import type { WorldWear } from '../../systems/rareWorlds'
import type { PlanetSpec } from '../../systems/types'
import { RARE_WORN } from '../../ui/wornWorldText.constants'

/* What the rare list calls the worlds their star or their youth has changed, null for any other. The book reads every system there is in turn, so these answer for worlds out of view too. */

type World = Pick<PlanetSpec, 'm0'>

const nameOf = (planet: World, key: keyof WorldWear): string | null => ((wearOf(planet)?.[key] ?? 0) >= WORN_FROM ? RARE_WORN[key] : null)

/* A world with a tail of its own air. */
export function tailedWorldName(planet: World): string | null {
  return coreWorldName(planet) === null ? nameOf(planet, 'air') : null
}

/* A lava world with a tail of dust. */
export function crumblingWorldName(planet: World): string | null {
  return nameOf(planet, 'dust')
}

export function puffWorldName(planet: World): string | null {
  return nameOf(planet, 'puff')
}

export function coreWorldName(planet: World): string | null {
  return nameOf(planet, 'core')
}
