import { buildGraph } from '../civ/graph'
import { queueFound } from '../civ/hooks'
import { advance } from '../civ/loop'
import type { CivWorld } from '../civ/types'
import { createWorld } from '../civ/world'
import type { Land } from './land'
import { recordScript } from './script'
import { createWorldState } from './state'
import { advanceWorld, pushRow } from './tick'
import type { WorldState } from './types'

/* One civ of the real pure civ model on a one-light graph (design 9), whose key script drives one world. */
export interface WorldRun {
  civ: CivWorld
  world: WorldState
  land: Land
  /* Every row the civ wrote, for charts and tests (the world keeps only its queue). Rows go to whatever `world` holds now, so a test may swap in an imported copy. */
  rows: number[][]
  found: number
}

export const FOUND_YEAR = 1000

export function createRun(seed: number, land: Land, ice: boolean, found = FOUND_YEAR): WorldRun {
  const civ = createWorld(seed, buildGraph({ x: [0], y: [0], rich: [1], sys: [seed % 100000] }), 0)
  const run: WorldRun = { civ, world: createWorldState(land.seed, 0, ice), land, rows: [], found }
  recordScript(civ, 0, (row) => {
    run.rows.push(row)
    pushRow(run.world, row)
  })
  queueFound(civ, { light: 0, slot: 0, run: 0, ice }, found)
  return run
}

/* The civ through every key before `year`, then the world through every tick the civ allows, at most `budget` ticks. */
export function runTo(run: WorldRun, year: number, budget = Infinity): number {
  if (year > run.civ.civYear) {
    advance(run.civ, Math.floor(year))
  }
  return advanceWorld(run.world, run.land, run.civ.civYear, budget)
}
