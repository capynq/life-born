import type { Region } from '../../engine/region'
import { ENDED_WORLDS_KEPT, WORLD_TICKS_PER_STEP, type WorldRecord, type WorldsState, type WorldWatch } from './types'

/* Pacing data from the host (design 2.3, 6.1): the page's watchWorld target and its worldLookBack request; and, for tests and timing arms only, the forced mode, the background budget and a row tap. None of it is state, a command or a draw: watching only runs a world's ticks early, and the ticks are the same whenever they run. */
interface Pacing {
  watch: WorldWatch | null
  lookBack: number
  forced: boolean
  budget: number
  kept: number
  tap: ((record: WorldRecord, row: number[]) => void) | null
}

const pacing = new WeakMap<Region, Pacing>()

function pacingOf(region: Region): Pacing {
  let p = pacing.get(region)
  if (p === undefined) {
    p = { watch: null, lookBack: -1, forced: false, budget: WORLD_TICKS_PER_STEP, kept: ENDED_WORLDS_KEPT, tap: null }
    pacing.set(region, p)
  }
  return p
}

export function setWorldWatch(region: Region, watch: WorldWatch | null): void {
  pacingOf(region).watch = watch === null ? null : { sysId: watch.sysId, slot: watch.slot }
}

export const worldWatchOf = (region: Region): WorldWatch | null => pacingOf(region).watch

export function requestLookBack(region: Region, civ: number): void {
  pacingOf(region).lookBack = civ
}

/* The civ whose snapshots the next frame carries (once), or -1. */
export function takeLookBack(region: Region): number {
  const p = pacingOf(region)
  const civ = p.lookBack
  p.lookBack = -1
  return civ
}

/* The timing arm's worst case (speedLock's forced arm, tests): every world kept current at every pass and every run, its land built at once. A seam for scripts and tests; nothing in the game calls it. */
export function setWorldsForced(region: Region, on: boolean): void {
  pacingOf(region).forced = on
}

export const worldsForced = (region: Region): boolean => pacingOf(region).forced

/* The background ticks a step (a schedule-independence seam: 1, the default or Infinity). */
export function setWorldsBudget(region: Region, ticks: number): void {
  pacingOf(region).budget = ticks
}

export const worldsBudget = (region: Region): number => pacingOf(region).budget

/* The ended worlds kept (a test seam: a small cap makes the trim reachable in a short run; set it before the run starts, the same in every arm). */
export function setEndedKept(region: Region, kept: number): void {
  pacingOf(region).kept = kept
}

export const endedKeptOf = (region: Region): number => pacingOf(region).kept

/* A test seam: called with each row as it joins a world's queue. */
export function tapWorldRows(region: Region, tap: ((record: WorldRecord, row: number[]) => void) | null): void {
  pacingOf(region).tap = tap
}

export const rowTapOf = (region: Region): ((record: WorldRecord, row: number[]) => void) | null => pacingOf(region).tap

/* The record a watch target names: the live world on that system and slot, else the latest that ended there. */
export function watchedRecord(state: WorldsState, watch: WorldWatch | null): WorldRecord | undefined {
  if (watch === null) {
    return undefined
  }
  let found: WorldRecord | undefined
  for (const record of state.records) {
    if (record.key.sysId === watch.sysId && record.key.slot === watch.slot && (found === undefined || found.ended >= 0)) {
      found = record
    }
  }
  return found
}
