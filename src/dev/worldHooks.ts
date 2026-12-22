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

/* Dev only (LB-124 W3): the world tables through `window.__lifeborn`. `worlds()` reads the rows of every world record, `worldDetail()` the watched world's regions, countries, cities, wars and log, `watchWorld(sysId, slot)` (or `watchWorld(null)`) pins the watched world through the page's one sender (W4), `worldLookBack(rec)` asks for a world record's snapshots by its id (the `rec` of its row: the civ id, but for a people back on the world it lost) and `worldSnapshots()` reads the last answer. */
export interface WorldHooks {
  worlds(): WorldReadout
  worldDetail(): WorldDetailReadout | null
  watchWorld(sysId: number | null, slot?: number): void
  worldLookBack(rec: number): void
  worldSnapshots(): WorldSnapshots | null
  /* Selects a planet of a host and frames its system (a probe's way to a home world). */
  selectWorld(hostId: number, slot: number): boolean
  /* The home world views (LB-124 W4): what they hold, and the view to show. */
  worldViews(): unknown
  setWorldView(view: 'countries' | 'cities' | 'natural'): void
}

export interface WorldViewsPort {
  readout(): unknown
  setView(view: 'countries' | 'cities' | 'natural'): void
}

export interface WorldSource {
  worlds: WorldTablesStore
  watchWorld(world: { sysId: number; slot: number } | null): void
  worldLookBack(rec: number): void
}

export type SelectWorld = (hostId: number, slot: number) => boolean

function rowsOf<const N extends readonly string[]>(table: Float64Array, names: N): Rows<N> {
  const out: Rows<N> = []
  for (let o = 0; o + names.length <= table.length; o += names.length) {
    out.push(Object.fromEntries(names.map((name, k) => [name, table[o + k]])) as Record<N[number], number>)
  }
  return out
}

export function worldHooksOf(source: WorldSource, selectWorld: SelectWorld = () => false, views?: WorldViewsPort): WorldHooks {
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
    worldLookBack: (rec) => source.worldLookBack(rec),
    worldSnapshots: () => source.worlds.snapshots,
    selectWorld,
    worldViews: () => views?.readout() ?? null,
    setWorldView: (view) => views?.setView(view),
  }
}

export function installWorldHooks(source: WorldSource, selectWorld?: SelectWorld, views?: WorldViewsPort): void {
  const debugWindow = window as Window & { __lifeborn?: object }
  debugWindow.__lifeborn = Object.assign(debugWindow.__lifeborn ?? {}, worldHooksOf(source, selectWorld, views))
}
