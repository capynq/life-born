import { WORLD_CITY_NAMES, WORLD_CLASS_CODES, WORLD_COUNTRY_NAMES, WORLD_LOG_NAMES, WORLD_REGION_NAMES, WORLD_ROW_NAMES, WORLD_WAR_NAMES } from '../features/worlds/frame'
import type { WorldTablesStore, WorldSnapshots } from '../worker/worldTables'

type Rows<N extends readonly string[]> = Record<N[number], number>[]

export interface WorldReadout {
  stamp: number
  worlds: (Record<(typeof WORLD_ROW_NAMES)[number], number> & { landClass: string })[]
}

export interface WorldDetailReadout {
  civ: number
  regions: Rows<typeof WORLD_REGION_NAMES>
  countries: Rows<typeof WORLD_COUNTRY_NAMES>
  cities: Rows<typeof WORLD_CITY_NAMES>
  wars: Rows<typeof WORLD_WAR_NAMES>
  log: Rows<typeof WORLD_LOG_NAMES>
}

/* Dev only (LB-124 W3): the world tables through `window.__lifeborn`. `worlds()` reads the rows of every world record, `worldDetail()` the watched world's regions, countries, cities, wars and log, `watchWorld(sysId, slot)` (or `watchWorld(null)`) sets the watched world, `worldLookBack(civ)` asks for a world's snapshots and `worldSnapshots()` reads the last answer. */
export interface WorldHooks {
  worlds(): WorldReadout
  worldDetail(): WorldDetailReadout | null
  watchWorld(sysId: number | null, slot?: number): void
  worldLookBack(civ: number): void
  worldSnapshots(): WorldSnapshots | null
}

export interface WorldSource {
  worlds: WorldTablesStore
  watchWorld(world: { sysId: number; slot: number } | null): void
  worldLookBack(civ: number): void
}

function rowsOf<const N extends readonly string[]>(table: Float64Array, names: N): Rows<N> {
  const out: Rows<N> = []
  for (let o = 0; o + names.length <= table.length; o += names.length) {
    out.push(Object.fromEntries(names.map((name, k) => [name, table[o + k]])) as Record<N[number], number>)
  }
  return out
}

export function worldHooksOf(source: WorldSource): WorldHooks {
  return {
    worlds: () => ({
      stamp: source.worlds.rowsStamp,
      worlds: rowsOf(source.worlds.rows, WORLD_ROW_NAMES).map((row) => ({ ...row, landClass: WORLD_CLASS_CODES[row.cls] ?? '' })),
    }),
    worldDetail: () => {
      const d = source.worlds.detail
      return d === null
        ? null
        : { civ: d.civ, regions: rowsOf(d.regions, WORLD_REGION_NAMES), countries: rowsOf(d.countries, WORLD_COUNTRY_NAMES), cities: rowsOf(d.cities, WORLD_CITY_NAMES), wars: rowsOf(d.wars, WORLD_WAR_NAMES), log: rowsOf(d.log, WORLD_LOG_NAMES) }
    },
    watchWorld: (sysId, slot = 0) => source.watchWorld(sysId === null ? null : { sysId, slot }),
    worldLookBack: (civ) => source.worldLookBack(civ),
    worldSnapshots: () => source.worlds.snapshots,
  }
}

export function installWorldHooks(source: WorldSource): void {
  const debugWindow = window as Window & { __lifeborn?: object }
  debugWindow.__lifeborn = Object.assign(debugWindow.__lifeborn ?? {}, worldHooksOf(source))
}
