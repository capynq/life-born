import { hash32 } from '../sim/rng'
import type { Region } from './region'

export const YEAR_STEP_NUM = 2_500_000
export const YEAR_STEP_DEN = 27

/* The civ loop's side of the clock. A year is an integer key placed on the step count since the epoch began: step n leaves the state S_n at year yearOfStep(n), and a tick at year y reads only the S_n with yearOfStep(n) <= y < yearOfStep(n + 1). A loop writes no body column; it hands physics records that the next step reads. */
export interface CivLoop {
  /* The next year to tick. Every year before it has run. */
  year(): number
  /* The year of the state that `steps` physics steps leave, or null until the epoch has begun. */
  yearAt(steps: number): number | null
  /* Run every tick before `year`, never past the state the region holds, and do nothing when the region is halted. Idempotent. */
  runTo(year: number): void
  /* Called by Region.startEpoch inside the step that begins the epoch; the first state a tick may read is the one that step leaves. */
  anchor(steps: number): void
  /* True for the command types the worker keys by year instead of by step. */
  keyed?(type: string): boolean
  /* The hold (LB-9, SimHost only): runs like runTo but stops after the first year that opens an ask, so the host can slow down there. Pacing only: any mix of runHeld and runTo gives the same keys in the same order. */
  runHeld?(year: number): void
  /* True while an ask is open. */
  asking?(): boolean
}

export interface CivYearState {
  civYear: number
}

/* floor(n * 2.5e6 / 27), exact in integers for n >= 0. */
export function yearOfStep(n: number): number {
  const scaled = n * YEAR_STEP_NUM
  if (n < 0) {
    return Math.floor(scaled / YEAR_STEP_DEN)
  }
  return (scaled - (scaled % YEAR_STEP_DEN)) / YEAR_STEP_DEN
}

/* The n with yearOfStep(n) <= year < yearOfStep(n + 1), for year >= 0. */
export function stepOfYear(year: number): number {
  const scaled = YEAR_STEP_DEN * (year + 1) - 1
  let n = (scaled - (scaled % YEAR_STEP_NUM)) / YEAR_STEP_NUM
  while (yearOfStep(n) > year) {
    n--
  }
  while (yearOfStep(n + 1) <= year) {
    n++
  }
  return n
}

/* The first year a loop ticks: the state the epoch's first step leaves. */
export const FIRST_YEAR = yearOfStep(1)

/* The last year (exclusive) a loop may tick now: the years that read the state the region holds, S_steps. A halted region or an unanchored loop holds its place. */
export function civCeiling(region: Region, civ: CivLoop): number {
  if (region.halted()) {
    return civ.year()
  }
  return civ.yearAt(region.steps + 1) ?? civ.year()
}

/* The shared driver of a civ loop: per year, the year-keyed commands due, then the tick. Commands that handlers enqueue wait for the next year. */
export function runYears(region: Region, state: CivYearState, to: number, tick: (year: number) => void): void {
  while (state.civYear < to) {
    const year = state.civYear
    region.applyCommandsAt(year)
    tick(year)
    state.civYear = year + 1
  }
}

/* A draw that depends only on its arguments, never on how ticks were grouped or skipped. Years reach 4e11, so the low and high words go in separately. */
export function civDraw(seed: number, civId: number, year: number, salt: number): number {
  const low = year % 4294967296
  const high = Math.floor(year / 4294967296)
  return hash32(hash32(hash32(seed, civId), low), hash32(high, salt))
}

export function civDrawUnit(seed: number, civId: number, year: number, salt: number): number {
  return civDraw(seed, civId, year, salt) / 4294967296
}
