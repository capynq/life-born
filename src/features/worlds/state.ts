import type { Region } from '../../engine/region'
import { newCache } from '../../systems/world/cache'
import type { LandBuild } from '../../systems/world/globeLand'
import type { Land } from '../../systems/world/land'
import type { WorldState } from '../../systems/world/types'
import { isLandRow, keyOfRow } from './landRow'
import { RECORD_ID_BASE, WORLDS_ID, type LandKey, type WorldRecord, type WorldsState } from './types'

/* Derived per-state memos, never saved: the latest record of each civ, the land builds by key, the earliest year any world owes a tick (Infinity once none does; NaN when it must be recounted), the stamp the frame tables follow and the ended count the last trim left (NaN until one ran). A restored state is a new object, so it gets fresh ones and every world a fresh cache. */
interface Live {
  byCiv: Map<number, WorldRecord>
  builds: Map<string, LandBuild>
  owed: number
  stamp: number
  trimmed: number
}

const lives = new WeakMap<WorldsState, Live>()
const recordStamps = new WeakMap<WorldRecord, number>()

/* Bumped whenever a record's world changed (a tick, a consumed row): the detail table follows it. */
export const recordStampOf = (record: WorldRecord): number => recordStamps.get(record) ?? 0

export function touchRecord(record: WorldRecord): void {
  recordStamps.set(record, recordStampOf(record) + 1)
}

export function freshWorldsState(): WorldsState {
  return { anchored: false, seen: 0, records: [], resettled: 0 }
}

/* A record's own id: its civ id, unless it is a resettled birth world's fresh record. */
export const recordIdOf = (record: WorldRecord): number => record.rid ?? record.civ

/* The id the next resettled record takes. */
export function takeRecordId(state: WorldsState): number {
  const n = state.resettled ?? 0
  state.resettled = n + 1
  return RECORD_ID_BASE + n
}

export function worldsStateOf(region: Region): WorldsState {
  return region.state<WorldsState>(WORLDS_ID, freshWorldsState)
}

function withCache(world: WorldState): void {
  if (Object.getOwnPropertyDescriptor(world, 'cache') === undefined) {
    Object.defineProperty(world, 'cache', { value: newCache(), enumerable: false, writable: false })
  }
}

export function liveOf(state: WorldsState): Live {
  let live = lives.get(state)
  if (live === undefined) {
    live = { byCiv: new Map(), builds: new Map(), owed: Number.NaN, stamp: 0, trimmed: Number.NaN }
    for (const record of state.records) {
      withCache(record.world)
      live.byCiv.set(record.civ, record)
    }
    lives.set(state, live)
  }
  return live
}

export function recordOfCiv(state: WorldsState, civ: number): WorldRecord | undefined {
  return liveOf(state).byCiv.get(civ)
}

export function addRecord(state: WorldsState, record: WorldRecord): void {
  state.records.push(record)
  const live = liveOf(state)
  live.byCiv.set(record.civ, record)
  touchWorlds(state)
}

export function dropRecords(state: WorldsState, keep: (record: WorldRecord) => boolean): void {
  const live = liveOf(state)
  state.records = state.records.filter((record) => {
    if (keep(record)) {
      return true
    }
    if (live.byCiv.get(record.civ) === record) {
      live.byCiv.delete(record.civ)
    }
    return false
  })
  const used = new Set(state.records.map((record) => landKeyText(record.key)))
  for (const text of [...live.builds.keys()]) {
    if (!used.has(text)) {
      live.builds.delete(text)
    }
  }
  live.owed = Number.NaN
  touchWorlds(state)
}

export function touchWorlds(state: WorldsState): void {
  liveOf(state).stamp++
}

export const worldsStampOf = (state: WorldsState): number => liveOf(state).stamp

export function landKeyText(key: LandKey): string {
  return `${key.sysId}:${key.slot}:${key.cls}:${key.wet}:${key.bare}:${key.tempK}:${key.under}`
}

export function buildOf(state: WorldsState, key: LandKey): LandBuild | undefined {
  return liveOf(state).builds.get(landKeyText(key))
}

export function setBuild(state: WorldsState, key: LandKey, build: LandBuild): void {
  liveOf(state).builds.set(landKeyText(key), build)
}

export function landOf(state: WorldsState, record: WorldRecord): Land | null {
  return buildOf(state, record.key)?.land ?? null
}

/* A lower bound on the earliest year any world owes a tick (Infinity when none does, NaN when it must be recounted): a row lowers it, a tick or a dropped record clears it. */
export function owedMemo(state: WorldsState): number {
  return liveOf(state).owed
}

export function setOwedMemo(state: WorldsState, year: number): void {
  liveOf(state).owed = year
}

/* The land of `key` goes once no unfinished world stands on it or has a land row for it waiting. */
export function releaseKey(state: WorldsState, key: LandKey): void {
  const text = landKeyText(key)
  const live = liveOf(state)
  if (live.builds.has(text) && !state.records.some((other) => !finished(other) && (landKeyText(other.key) === text || queuesKey(other, text)))) {
    live.builds.delete(text)
  }
}

function queuesKey(record: WorldRecord, text: string): boolean {
  return record.world.queue.some((row) => isLandRow(row) && landKeyText(keyOfRow(record.key, row)) === text)
}

/* A finished world's land goes once no unfinished world shares its key. */
export function releaseLand(state: WorldsState, record: WorldRecord): void {
  releaseKey(state, record.key)
}

/* What an ended world keeps once it has consumed its ended row (design 7, what survives the end): the owner, culture and city of each region, its countries, cities and ruins, wars, log and the era book (every era, fall, land and end picture; the keyframes go). The per-region population, harm and union columns and the keyframes go. It happens inside the world's own last advance, so every schedule reaches the same frozen state. */
export function freezeWorld(world: WorldState): void {
  if (world.pop.length === 0) {
    return
  }
  const w = world as unknown as Record<string, unknown>
  for (const key of ['pop', 'devast', 'takenAt', 'joinedAt', 'sickAt', 'hungerAt', 'fedAt'] as const) {
    w[key] = new Float64Array(0)
  }
  w.settled = new Uint8Array(0)
  w.member = new Uint8Array(0)
  world.snaps.keys = []
  world.blights = []
}

/* A record whose world has consumed its ended row and holds nothing more to tick. */
export function finished(record: WorldRecord): boolean {
  return record.ended >= 0 && record.world.queue.length === 0 && record.world.gridNext < 0 && record.world.evNext < 0
}
