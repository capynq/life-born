import { WORLD_LOG_COLUMNS, WORLD_REGION_COLUMNS } from '../features/worlds/frame'
import { LOG, NONE, NO_CITY, SNAP, WORLD } from '../systems/world/config'
import { createWorldState } from '../systems/world/state'
import type { Snapshot, WorldState } from '../systems/world/types'
import type { WorldMap } from '../render/worldMap'
import type { WorldDetail } from '../worker/worldTables'

/* The watched world as the Closer view reads it (LB-133 step 5), from what the page holds: the map's countries and cities, the detail's per-region devastation, sickness and hunger, and its log. Two fields the frame does not ship are read from the log only where the log is exact: a famine is running when the newest famine row is its start (while it runs every region's fedAt is -1, so a region starves exactly when its hungerAt is set), and the Fall year is the newest Fall row while the log still holds it. The era a Fall left comes from the look-back pictures when the page has them. Nothing here writes the model. */
export interface CityWorldInput {
  map: WorldMap
  detail: WorldDetail
  snaps: readonly Snapshot[] | null
}

function newestOf(log: Float64Array, kinds: readonly number[]): { kind: number; year: number } | null {
  for (let o = log.length - WORLD_LOG_COLUMNS; o >= 0; o -= WORLD_LOG_COLUMNS) {
    if (kinds.includes(log[o + 1])) {
      return { kind: log[o + 1], year: log[o] }
    }
  }
  return null
}

export function famineRunning(log: Float64Array): boolean {
  return newestOf(log, [LOG.famine, LOG.famineEnded])?.kind === LOG.famine
}

export function fallYearOf(log: Float64Array): number {
  return newestOf(log, [LOG.fall])?.year ?? -1
}

export function cityWorldOf(input: CityWorldInput): WorldState {
  const { map, detail } = input
  const s = createWorldState(map.seed, map.civ)
  s.era = map.era
  s.stage = map.stage
  s.countries = map.countries
  s.cities = map.cities
  s.nextCity = map.cities.reduce((n, c) => Math.max(n, c.id + 1), 0)
  const regions = detail.regions
  const famine = famineRunning(detail.log)
  for (let r = 0; r < WORLD.regions; r++) {
    const o = r * WORLD_REGION_COLUMNS
    if (o + WORLD_REGION_COLUMNS > regions.length) {
      break
    }
    s.owner[r] = regions[o] ?? NONE
    s.devast[r] = regions[o + 3] ?? 0
    s.city[r] = regions[o + 4] ?? NO_CITY
    s.sickAt[r] = regions[o + 6] ?? -1
    s.hungerAt[r] = famine ? (regions[o + 7] ?? -1) : -1
  }
  s.fallAt = fallYearOf(detail.log)
  s.snaps.era = input.snaps === null ? [] : input.snaps.filter((p) => p.kind !== SNAP.key)
  return s
}
