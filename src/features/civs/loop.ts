import { civCeiling, FIRST_YEAR, yearOfStep, type CivLoop } from '../../engine/civClock'
import type { Region } from '../../engine/region'
import { createWorld } from '../../systems/civ'
import { runKeys } from '../../systems/civ/keys'
import { dispatch } from '../../systems/civ/loop'
import type { CivWorld } from '../../systems/civ/types'
import { backfillCivs } from './backfill'
import { emptyGraph } from './graph'
import { civStateOf, civWorldOf, setWorld } from './state'
import type { CivState } from './types'

const loops = new WeakMap<Region, CivLoop>()

export const civLoopOf = (region: Region): CivLoop | undefined => loops.get(region)

/* True when this region's civ loop is the civs feature's (a test may install another one over it). */
export const ownsLoop = (region: Region): boolean => region.civ !== null && region.civ === loops.get(region)

/* The state, anchored: an older save (or one made before civs) found unanchored once the universe has begun gets its origin and its back-fill on the first read. */
export function anchoredState(region: Region): CivState {
  const state = civStateOf(region)
  if (state.origin < 0 && ownsLoop(region)) {
    backfillCivs(region, state)
  }
  return state
}

function runner(w: CivWorld): (row: Float64Array) => void {
  return (row) => dispatch(w, row)
}

function askKeys(w: CivWorld): Set<string> {
  return new Set(w.asks.map((ask) => `${ask.civ}:${ask.tp}`))
}

/* The civs' CivLoop (design 3.3): it jumps from key to key (runKeys) with Region as the command port, so a year's commands run before its keys. */
export function createCivLoop(region: Region): CivLoop {
  const world = (): CivWorld | null => {
    anchoredState(region)
    return civWorldOf(region)
  }
  const loop: CivLoop = {
    year: () => world()?.civYear ?? 0,
    yearAt(steps: number): number | null {
      const { origin } = anchoredState(region)
      return origin < 0 || steps - origin < 1 ? null : yearOfStep(steps - origin)
    },
    anchor(steps: number): void {
      const state = civStateOf(region)
      if (state.origin >= 0) {
        return
      }
      state.origin = steps
      const w = createWorld(region.seed, emptyGraph(), 1)
      w.civYear = FIRST_YEAR
      setWorld(region, state, w)
    },
    runTo(year: number): void {
      const w = world()
      if (w === null) {
        return
      }
      const to = Math.min(year, civCeiling(region, loop))
      if (to > w.civYear) {
        runKeys(w, to, region, runner(w))
      }
    },
    runHeld(year: number): void {
      const w = world()
      if (w === null) {
        return
      }
      const to = Math.min(year, civCeiling(region, loop))
      if (w.watch.size === 0) {
        if (to > w.civYear) {
          runKeys(w, to, region, runner(w))
        }
        return
      }
      const run = runner(w)
      while (w.civYear < to) {
        const next = Math.min(w.heap.peekYear(), region.nextCommandYear(), to)
        if (next >= to) {
          runKeys(w, to, region, run)
          return
        }
        const before = askKeys(w)
        runKeys(w, next + 1, region, run)
        if (w.asks.some((ask) => !before.has(`${ask.civ}:${ask.tp}`))) {
          return
        }
      }
    },
    asking: () => (civWorldOf(region)?.asks.length ?? 0) > 0,
    keyed: (type: string) => type === 'civWatch' || type === 'civChoice',
  }
  loops.set(region, loop)
  return loop
}
