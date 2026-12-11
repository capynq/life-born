import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { landSlice, startLand } from '../../systems/world/globeLand'
import type { Land } from '../../systems/world/land'
import { advanceWorld, nextTickYear, type LandSource } from '../../systems/world/tick'
import { ownsLoop } from '../civs/loop'
import { civWorldOf } from '../civs/state'
import { keyOfRow, isLandRow } from './landRow'
import { checkAll, inputsOfKey } from './script'
import { detectLand } from './landWatch'
import { buildOf, dropRecords, finished, freezeWorld, landKeyText, landOf, owedMemo, releaseKey, releaseLand, setBuild, setOwedMemo, touchRecord, touchWorlds, worldsStateOf } from './state'
import { countPass, countSlice, countTicks } from './stats'
import { ENDED_WORLDS_KEPT, LAND_SLICES_PER_STEP, WORLDS_ID, WORLDS_PASS_ID, WORLDS_PASS_ORDER, type LandKey, type WorldRecord, type WorldsState } from './types'
import { watchedRecord, worldsBudget, worldsForced, worldWatchOf } from './watch'

/* The land of a key: built at once (`now`), or one slice; null while it is still being built. Records on the same land key share one build. */
function landOfKey(region: Region, state: WorldsState, key: LandKey, now: boolean): Land | null {
  let build = buildOf(state, key)
  if (build === undefined) {
    build = startLand(inputsOfKey(region.seed, key), key.under === 1)
    setBuild(state, key, build)
  }
  if (build.land !== null) {
    return build.land
  }
  if (now) {
    while (build.land === null) {
      landSlice(build)
      countSlice(region, build.land !== null)
    }
    return build.land
  }
  const land = landSlice(build)
  countSlice(region, land !== null)
  return land
}

function landFor(region: Region, state: WorldsState, record: WorldRecord, now: boolean): Land | null {
  return landOfKey(region, state, record.key, now)
}

/* The land a queued land row will swap to, when its build is done (or when `now` builds it whole); the swap itself moves the record's key and lets go of the old land once no unfinished world stands on it. */
function sourceFor(region: Region, state: WorldsState, record: WorldRecord, now: boolean): LandSource {
  return {
    landFor(row) {
      const key = keyOfRow(record.key, row)
      const land = now ? landOfKey(region, state, key, true) : (buildOf(state, key)?.land ?? null)
      return land === null ? null : { land, key: landKeyText(key), loud: key.cls !== record.key.cls || key.wet !== record.key.wet || key.bare !== record.key.bare }
    },
    applied(row) {
      const old = record.key
      record.key = keyOfRow(old, row)
      releaseKey(state, old)
      touchWorlds(state)
    },
  }
}

/* The key whose land a record needs built next: its own while it has none, else the key of the land row at the head of its queue. */
function wantedKey(state: WorldsState, record: WorldRecord): LandKey | null {
  if (landOf(state, record) === null) {
    return record.key
  }
  const head = record.world.queue[0]
  if (head === undefined || !isLandRow(head)) {
    return null
  }
  const key = keyOfRow(record.key, head)
  return buildOf(state, key)?.land == null ? key : null
}

function advance(region: Region, state: WorldsState, record: WorldRecord, land: Land, limit: number, budget: number, now: boolean): number {
  const before = record.world.queue.length
  const ran = advanceWorld(record.world, land, limit, budget, sourceFor(region, state, record, now))
  if (ran > 0 || record.world.queue.length !== before) {
    setOwedMemo(state, Number.NaN)
    touchWorlds(state)
    touchRecord(record)
  }
  if (finished(record)) {
    freezeWorld(record.world)
    releaseLand(state, record)
  }
  return ran
}

/* A world made current to `limit` outside any budget: the watched one, the forced arm's, a digest's or a save's. */
function current(region: Region, state: WorldsState, record: WorldRecord, limit: number): number {
  const next = nextTickYear(record.world)
  if (next < 0 || next >= limit) {
    return 0
  }
  return advance(region, state, record, landFor(region, state, record, true) as Land, limit, Infinity, true)
}

/* Every world current to the civ year (design 2.3, the digest and save schedule): the saved state is canonical. Returns the ticks run. */
export function catchUpWorlds(region: Region): number {
  const w = civWorldOf(region)
  if (w === null || !region.installed.includes(WORLDS_ID)) {
    return 0
  }
  const state = worldsStateOf(region)
  let ran = 0
  for (const record of state.records) {
    ran += current(region, state, record, w.civYear)
  }
  countTicks(region, 'catchUp', ran)
  return ran
}

/* The watched world (and in the forced arm every world) current to the civ year: after every host run of the civ loop and in every pass. */
export function worldsAfterRun(region: Region): number {
  const w = civWorldOf(region)
  if (w === null || !region.installed.includes(WORLDS_ID)) {
    return 0
  }
  const state = worldsStateOf(region)
  let ran = 0
  if (worldsForced(region)) {
    for (const record of state.records) {
      ran += current(region, state, record, w.civYear)
    }
  } else {
    const record = watchedRecord(state, worldWatchOf(region))
    ran = record === undefined ? 0 : current(region, state, record, w.civYear)
  }
  countTicks(region, 'watched', ran)
  return ran
}

/* The background schedule: land slices go to the world owing the oldest tick that has no land yet, then up to WORLD_TICKS_PER_STEP ticks one at a time to whichever world owes the oldest tick, ties to the older record. Nothing owed costs one comparison. */
function background(region: Region, state: WorldsState, limit: number): { ran: number; owing: number } {
  const memo = owedMemo(state)
  if (memo >= limit) {
    return { ran: 0, owing: 0 }
  }
  const owing: WorldRecord[] = []
  let earliest = Infinity
  for (const record of state.records) {
    const next = nextTickYear(record.world)
    if (next >= 0) {
      earliest = Math.min(earliest, next)
      if (next < limit) {
        owing.push(record)
      }
    }
  }
  setOwedMemo(state, earliest)
  let slices = LAND_SLICES_PER_STEP
  while (slices > 0) {
    let first: WorldRecord | undefined
    let firstKey: LandKey | null = null
    for (const record of owing) {
      const key = wantedKey(state, record)
      if (key !== null && (first === undefined || nextTickYear(record.world) < nextTickYear(first.world))) {
        first = record
        firstKey = key
      }
    }
    if (first === undefined || firstKey === null) {
      break
    }
    landOfKey(region, state, firstKey, false)
    slices--
  }
  let ran = 0
  const out = new Set<WorldRecord>()
  const budget = worldsBudget(region)
  while (ran < budget) {
    let best: WorldRecord | undefined
    let bestYear = Infinity
    for (const record of owing) {
      if (out.has(record) || landOf(state, record) === null) {
        continue
      }
      const next = nextTickYear(record.world)
      if (next >= 0 && next < limit && next < bestYear) {
        best = record
        bestYear = next
      }
    }
    if (best === undefined) {
      break
    }
    const step = advance(region, state, best, landOf(state, best) as Land, limit, 1, false)
    if (step === 0) {
      out.add(best)
    }
    ran += step
  }
  countTicks(region, 'background', ran)
  return { ran, owing: owing.length }
}

/* Ended worlds past ENDED_WORLDS_KEPT go, the oldest ending first (by the ended row's year, then civ id: both from the script, so every schedule drops the same ones). */
function trimEnded(state: WorldsState): number {
  let ended = 0
  for (const record of state.records) {
    ended += record.ended >= 0 ? 1 : 0
  }
  if (ended <= ENDED_WORLDS_KEPT) {
    return state.records.length - ended
  }
  const order = state.records.filter((r) => r.ended >= 0).sort((a, b) => a.ended - b.ended || a.civ - b.civ)
  const gone = new Set(order.slice(0, ended - ENDED_WORLDS_KEPT))
  dropRecords(state, (record) => !gone.has(record))
  return state.records.length - ENDED_WORLDS_KEPT
}

/* The worlds pass, right after the civ pass (design 2.3): rows for what the step's civ tier changed, at the step's year; ended worlds trimmed; the watched world current; then the background budget. Inert where the civs feature does not own the loop. */
export const worldsPass: System = {
  id: WORLDS_PASS_ID,
  phase: 'post',
  order: WORLDS_PASS_ORDER,
  update(region: Region): void {
    if (!ownsLoop(region)) {
      return
    }
    const w = civWorldOf(region)
    if (w === null) {
      return
    }
    const state = worldsStateOf(region)
    const limit = w.civYear
    checkAll(region, state, w, limit)
    detectLand(region, state, w, limit)
    const live = trimEnded(state)
    const watched = worldsAfterRun(region)
    const { ran, owing } = background(region, state, limit)
    countPass(region, watched + ran, live, state.records.length, owing)
  },
}
