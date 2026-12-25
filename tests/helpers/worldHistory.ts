import { WORLD_CITY_NAMES, WORLD_COUNTRY_NAMES, WORLD_REGION_COLUMNS, WORLD_WAR_NAMES } from '../../src/features/worlds/frame'
import { buildWorldMap, type WorldMap } from '../../src/render/worldMap'
import { STAGE } from '../../src/systems/civ/config'
import { advance } from '../../src/systems/civ/loop'
import { buildWorld, classById } from '../../src/systems/world/classes'
import { WORLD } from '../../src/systems/world/config'
import type { Land } from '../../src/systems/world/land'
import { createRun } from '../../src/systems/world/run'
import { advanceWorld } from '../../src/systems/world/tick'
import type { WorldState } from '../../src/systems/world/types'

export function table<T>(list: readonly T[], names: readonly (keyof T)[]): Float64Array {
  const out = new Float64Array(list.length * names.length)
  list.forEach((item, k) => names.forEach((name, i) => (out[k * names.length + i] = (item[name] as number | undefined) ?? -1)))
  return out
}

/* A world's map as the page builds it from the rows the frame ships. */
export function mapOfWorld(w: WorldState, land: Land): WorldMap {
  const regions = new Float64Array(WORLD.regions * WORLD_REGION_COLUMNS)
  for (let r = 0; r < WORLD.regions; r++) {
    regions.set([w.owner[r], w.culture[r], w.pop[r] ?? 0, w.devast[r] ?? 0, w.city[r], w.takenAt[r] ?? -1, w.sickAt[r] ?? -1, w.hungerAt[r] ?? -1], r * WORLD_REGION_COLUMNS)
  }
  return buildWorldMap({ civ: w.civ, seed: w.seed, era: w.era, stage: w.stage, regions, countries: table(w.countries, WORLD_COUNTRY_NAMES), cities: table(w.cities, WORLD_CITY_NAMES), wars: table(w.wars, WORLD_WAR_NAMES) }, land)
}

/* The maps of one world of the real model, `step` years apart, from its settling to its end or `most` of them. */
export function worldHistory(seed: number, step: number, most: number): WorldMap[] {
  const built = buildWorld(classById('temperate'), 1000 + seed)
  const run = createRun(seed, built.land, built.kind.under)
  const maps: WorldMap[] = []
  let year = run.found
  for (let guard = 0; guard < 60000 && maps.length < most && run.world.stage <= STAGE.spacefaring; guard++) {
    const rising = run.world.stage === STAGE.rising
    year += rising ? 2000 : step
    advance(run.civ, Math.floor(year))
    advanceWorld(run.world, run.land, Math.min(run.civ.civYear, year + 1), 1e6)
    if (!rising) {
      maps.push(mapOfWorld(run.world, built.land))
    }
  }
  return maps
}
