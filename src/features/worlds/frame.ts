import type { Region } from '../../engine/region'
import { STAGE } from '../../systems/civ/config'
import { SNAP } from '../../systems/world/config'
import { looksOf } from '../../systems/world/looks'
import { snapshotsOf } from '../../systems/world/snapshot'
import { nextTickYear } from '../../systems/world/tick'
import type { City, Country, War, WorldState } from '../../systems/world/types'
import { civStateOf } from '../civs/state'
import { landOf, recordIdOf, recordStampOf, worldsStampOf, worldsStateOf } from './state'
import { WORLDS_ID, type WorldRecord } from './types'
import { takeLookBack, watchedRecord, worldWatchOf } from './watch'

/* The frame's world tables (design 6.1). A table goes out only when what it shows changed; otherwise it is empty and its sequence number repeats, so the page keeps the last one it took: a frame with nothing new costs seven empty arrays. Years are world-years since the bang, -1 for none.
worldRows, one per world record: civ, sysId, host body id, slot, the world's stage, era, the year it has ticked to (a war tick included), living countries, living cities, ruins, wars being fought (none outside the home stages), the capital city id of its strongest country (-1), the largest city's size, total population, the land key's class (WORLD_CLASS_CODES), wet + 2 bare + 4 under + 8 land built + 16 cut down (an ended world past its ruins keeps only its log and pictures: it ships no countries, cities or ruins), the key's temperature, the ended row's year, the next year it owes a tick (-1 none), the id of the record before it on the same world (-1 none: the page walks the chain by it), the year of the world's last Fall (-1 none), the era it left (-1 for none, or when the Fall's picture has left the era book: fallEraOf) and the record's own id (`rec`: the civ id, except for the fresh record of a birth world its people lost and resettled, whose `civ` is unchanged and whose id is 1,000,000 and up; `prev` and a look-back name ids). An ended world's ruins column counts every ruin it still holds; the page shows those that ruinShown (systems/world/ruins.ts) keeps for the civ year.
The watched world's detail: worldRegions (192 rows: owner, culture, pop, devastation, city id, takenAt, sickAt, hungerAt), worldCountries (Country fields in order), worldCities (City fields in order), worldWars (War fields in order: `push` and `pushAt` the region last taken and its year, `fought` the front region the war is fought over now, tried first by its next pass (-1 none yet), `attacker` the country id of the side that opened it, a or b, the other side defending) and worldLog (year, kind, a, b, region). worldSnapshots is UTF-8 JSON { civ, snaps, looks } for a worldLookBack request (which names a record id, `civ` here), once: `looks` is the record's country table (systems/world/looks.ts: id, colour, name roots, form and open per country, kept on a cut-down record), so a past map has the true colours and names of any record, the head or an earlier people's. */
export const WORLD_ROW_NAMES = ['civ', 'sysId', 'host', 'slot', 'stage', 'era', 'year', 'countries', 'cities', 'ruins', 'wars', 'capital', 'largest', 'pop', 'cls', 'bits', 'tempK', 'ended', 'nextTick', 'prev', 'fallAt', 'fallEra', 'rec'] as const
export const WORLD_REGION_NAMES = ['owner', 'culture', 'pop', 'devast', 'city', 'takenAt', 'sickAt', 'hungerAt', 'fedAt'] as const
export const WORLD_COUNTRY_NAMES = ['id', 'parent', 'founded', 'ended', 'cause', 'root', 'aggr', 'open', 'capital', 'colour', 'strength', 'regions', 'form', 'partner'] as const satisfies readonly (keyof Country)[]
export const WORLD_CITY_NAMES = ['id', 'region', 'founded', 'diedAt', 'country', 'purpose', 'origin', 'size', 'peak', 'eraFounded', 'eraNow', 'cause', 'low', 'builtOver'] as const satisfies readonly (keyof City)[]
export const WORLD_WAR_NAMES = ['a', 'b', 'kind', 'start', 'end', 'gainedA', 'gainedB', 'fellA', 'fellB', 'push', 'pushAt', 'fought', 'attacker'] as const satisfies readonly (keyof War)[]
export const WORLD_LOG_NAMES = ['year', 'kind', 'a', 'b', 'region'] as const
export const WORLD_ROW_COLUMNS = WORLD_ROW_NAMES.length
/* The bit of a world row's `bits` for a people under the ice. */
export const WORLD_ROW_UNDER = 4
export const WORLD_REGION_COLUMNS = WORLD_REGION_NAMES.length
export const WORLD_COUNTRY_COLUMNS = WORLD_COUNTRY_NAMES.length
export const WORLD_CITY_COLUMNS = WORLD_CITY_NAMES.length
export const WORLD_WAR_COLUMNS = WORLD_WAR_NAMES.length
export const WORLD_LOG_COLUMNS = WORLD_LOG_NAMES.length
export const WORLD_CLASS_CODES = ['lava', 'desert', 'ocean', 'temperate', 'frozen', 'super-earth', 'gas-giant', 'ice-giant', 'barren', 'greenhouse', 'sub-neptune', 'hot-jupiter', 'icy-ocean'] as const
/* At most one detail a DETAIL_FRAMES frames for the same world (about 10 a second). Rows need no stale rule: a world that owes ticks gets one in the same step's pass, which moves the stamp. */
const DETAIL_FRAMES = 6

export interface WorldTables {
  worldStamp: number
  worldRows: Float64Array
  worldDetailCiv: number
  worldDetailStamp: number
  worldRegions: Float64Array
  worldCountries: Float64Array
  worldCities: Float64Array
  worldWars: Float64Array
  worldLog: Float64Array
  worldSnapCiv: number
  worldSnapshots: Uint8Array
}

interface Sent {
  rowsSeq: number
  rowsStamp: number
  rowsSteps: number
  detailSeq: number
  detailOf: WorldRecord | null
  detailStamp: number
  detailFrame: number
  frame: number
}

const sent = new WeakMap<Region, Sent>()

function sentOf(region: Region): Sent {
  let s = sent.get(region)
  if (s === undefined) {
    s = { rowsSeq: 0, rowsStamp: -1, rowsSteps: 0, detailSeq: 0, detailOf: null, detailStamp: -1, detailFrame: -DETAIL_FRAMES, frame: 0 }
    sent.set(region, s)
  }
  return s
}

const F = (): Float64Array => new Float64Array(0)

function summary(world: WorldState): { countries: number; cities: number; ruins: number; capital: number; largest: number; pop: number } {
  let countries = 0
  let strongest = -1
  let capital = -1
  for (const c of world.countries) {
    if (c.ended < 0) {
      countries++
      if (c.strength > strongest) {
        strongest = c.strength
        capital = c.capital
      }
    }
  }
  let cities = 0
  let largest = 0
  for (const city of world.cities) {
    if (city.diedAt < 0) {
      cities++
      largest = Math.max(largest, city.size)
    }
  }
  let pop = 0
  for (let r = 0; r < world.pop.length; r++) {
    pop += world.pop[r]
  }
  return { countries, cities, ruins: world.cities.length - cities, capital, largest, pop }
}

/* The era the world's last Fall left, from the Fall's own picture (the era book keeps the newest eraSnaps pictures, so an old Fall's may be gone: -1 then). */
export function fallEraOf(world: WorldState): number {
  if (world.fallAt < 0) {
    return -1
  }
  for (let i = world.snaps.era.length - 1; i >= 0; i--) {
    const snap = world.snaps.era[i]
    if (snap.kind === SNAP.fall && snap.year === world.fallAt) {
      return snap.era
    }
  }
  return -1
}

/* The model moves wars only in the home stages: one still on at the leap stays in the record, fought by nobody. */
function warsNow(w: WorldState): War[] {
  return w.stage >= STAGE.settled && w.stage <= STAGE.spacefaring ? w.wars : []
}

function rowsOf(region: Region, records: readonly WorldRecord[]): Float64Array {
  const state = worldsStateOf(region)
  const out = new Float64Array(records.length * WORLD_ROW_COLUMNS)
  const civs = civStateOf(region)
  const civWorld = civs.world
  records.forEach((r, k) => {
    const w = r.world
    const s = summary(w)
    const civ = civWorld?.civs[r.civ]
    const host = civ === undefined ? -1 : (civs.host[civ.home] ?? -1)
    const o = k * WORLD_ROW_COLUMNS
    out.set([r.civ, r.key.sysId, host, r.key.slot, w.stage, w.era, Math.max(w.year, w.warAt), s.countries, s.cities, s.ruins, warsNow(w).length, s.capital, s.largest, s.pop], o)
    out[o + 14] = WORLD_CLASS_CODES.indexOf(r.key.cls as (typeof WORLD_CLASS_CODES)[number])
    out[o + 15] = r.key.wet + 2 * r.key.bare + WORLD_ROW_UNDER * r.key.under + (landOf(state, r) !== null ? 8 : 0) + (r.compact === true ? 16 : 0)
    out[o + 16] = r.key.tempK
    out[o + 17] = r.ended
    out[o + 18] = nextTickYear(w)
    out[o + 19] = r.prev ?? -1
    out[o + 20] = w.fallAt
    out[o + 21] = fallEraOf(w)
    out[o + 22] = recordIdOf(r)
  })
  return out
}

function table<T>(list: readonly T[], names: readonly (keyof T)[]): Float64Array {
  const width = names.length
  const out = new Float64Array(list.length * width)
  list.forEach((item, k) => {
    names.forEach((name, i) => (out[k * width + i] = (item[name] as number | undefined) ?? -1))
  })
  return out
}

function logOf(log: readonly number[][]): Float64Array {
  const out = new Float64Array(log.length * WORLD_LOG_COLUMNS)
  log.forEach((row, k) => out.set(row.slice(0, WORLD_LOG_COLUMNS), k * WORLD_LOG_COLUMNS))
  return out
}

function regionsOf(w: WorldState): Float64Array {
  const n = w.owner.length
  const out = new Float64Array(n * WORLD_REGION_COLUMNS)
  for (let r = 0; r < n; r++) {
    out.set([w.owner[r], w.culture[r], w.pop[r] ?? 0, w.devast[r] ?? 0, w.city[r], w.takenAt[r] ?? -1, w.sickAt[r] ?? -1, w.hungerAt[r] ?? -1, w.fedAt[r] ?? -1], r * WORLD_REGION_COLUMNS)
  }
  return out
}

function snapshotsBytes(region: Region, civ: number): Uint8Array {
  const record = worldsStateOf(region).records.find((r) => recordIdOf(r) === civ)
  const snaps = record === undefined ? [] : snapshotsOf(record.world)
  const looks = record === undefined ? [] : looksOf(record.world)
  return new TextEncoder().encode(JSON.stringify({ civ, snaps, looks }))
}

export function emptyWorldTables(): WorldTables {
  return { worldStamp: 0, worldRows: F(), worldDetailCiv: -1, worldDetailStamp: 0, worldRegions: F(), worldCountries: F(), worldCities: F(), worldWars: F(), worldLog: F(), worldSnapCiv: -1, worldSnapshots: new Uint8Array(0) }
}

/* The world tables for one frame: fresh arrays every call (the frame transfers its buffers). Rows when any world changed (so an unchanged frame carries empty tables and costs a stamp read); the watched world's detail when it changed, at most every DETAIL_FRAMES frames, and at once when the target changed; snapshots once per request. */
export function worldFrame(region: Region): WorldTables {
  const out = emptyWorldTables()
  if (!region.installed.includes(WORLDS_ID)) {
    return out
  }
  const s = sentOf(region)
  s.frame++
  const state = worldsStateOf(region)
  const stamp = worldsStampOf(state)
  if (stamp !== s.rowsStamp || region.steps < s.rowsSteps) {
    s.rowsSeq++
    s.rowsStamp = stamp
    s.rowsSteps = region.steps
    out.worldRows = rowsOf(region, state.records)
  }
  out.worldStamp = s.rowsSeq
  const record = watchedRecord(state, worldWatchOf(region)) ?? null
  const changedTarget = record !== s.detailOf
  const recordStamp = record === null ? -1 : recordStampOf(record)
  if (changedTarget || (recordStamp !== s.detailStamp && s.frame - s.detailFrame >= DETAIL_FRAMES)) {
    s.detailSeq++
    s.detailOf = record
    s.detailStamp = recordStamp
    s.detailFrame = s.frame
    if (record !== null) {
      const w = record.world
      out.worldRegions = regionsOf(w)
      out.worldCountries = table(w.countries, WORLD_COUNTRY_NAMES)
      out.worldCities = table(w.cities, WORLD_CITY_NAMES)
      out.worldWars = table(warsNow(w), WORLD_WAR_NAMES)
      out.worldLog = logOf(w.log)
    }
  }
  out.worldDetailCiv = s.detailOf === null ? -1 : s.detailOf.civ
  out.worldDetailStamp = s.detailSeq
  const ask = takeLookBack(region)
  if (ask >= 0) {
    out.worldSnapCiv = ask
    out.worldSnapshots = snapshotsBytes(region, ask)
  }
  return out
}
