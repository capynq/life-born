import type { PlanetSpec, SystemSpec } from '../../systems'
import type { WorldWear } from '../../systems/rareWorlds'
import { drawnPlanetPx } from '../planetSize'
import { CORE_BALL, PUFF_BALL } from './wear.constants'
import { wearOf } from './wearBook'

/* How large the ball of a world that wears `wear` is beside its own globe: swollen by young air, smaller as it is stripped to its core. */
export function ballShare(wear: Readonly<WorldWear> | null | undefined): number {
  if (!wear) {
    return 1
  }
  return wear.puff > 0 ? 1 + PUFF_BALL.grows * wear.puff : 1 - CORE_BALL.shrinks * wear.core
}

/* The radius of what is seen of a world, in art px: its drawn size, or that of the ball it wears. The pointer, its marks, its moons and the craft that reach it go by this one; its globe, its tail and its birth disc are laid out by `drawnPlanetPx`. */
export function shownPlanetPx(system: Pick<SystemSpec, 'planets'>, planet: Pick<PlanetSpec, 'index' | 'radiusEarth' | 'm0'>, zoom: number): number {
  return drawnPlanetPx(system, planet, zoom) * ballShare(wearOf(planet))
}
