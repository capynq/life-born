import { RATE_EPSILON } from '../engine/systems'
import { BIN_S } from './bombardment'

/* The rate of the bombard system (features/planetSystems/bombard.ts, rateHz 1): the scheduler runs it on the step whose accumulator reaches 1 / rateHz, and a test pins that the two agree. */
export const BOMBARD_RATE_HZ = 1
const MAX_FOLD_STEPS = 2_000_000

/* The clock between two physics steps, as the scheduler and the region hold it: steps done, region.time, the epoch time and the bombard system's accumulator (Scheduler.accumulatorOf). */
export interface FoldClock {
  steps: number
  time: number
  epoch: number
  acc: number
}

/* Where a bin is folded: `step` is the step count the fold leaves behind (the state S_step is the first that holds its effects; its world year is civ.yearAt(step)), `epoch` the epoch time of that state, the one the planets' phase is read at. */
export interface FoldPoint {
  step: number
  epoch: number
}

/* The steps before the next bombard pass: 0 when the step about to run (it enters with `clock.steps`) fires it. */
export function stepsToFire(clock: FoldClock, dt: number): number {
  let acc = clock.acc
  for (let n = 0; n < 4 / dt; n++) {
    acc += dt
    if (acc + RATE_EPSILON >= 1 / BOMBARD_RATE_HZ) {
      return n
    }
  }
  return Infinity
}

/* Steady state: the first bombard pass whose toBin = floor(time / BIN_S) is above `bin` folds it, so the fold is the pass the scheduler fires at the first step that enters with region.time >= (bin + 1) * BIN_S. The loop repeats the region's own float additions (acc += dt, time += dt, epoch += dt), so no drift of region.time is guessed. It differs from the real fold when the pass is over BIN_BUDGET (a backlog of bins across hosts), when the hand's catch-up folds the host's closed bins early at its command's step, when the record's cursor is already past the bin, or when the state was restored with another accumulator. Returns false when no fold comes within MAX_FOLD_STEPS. */
export function foldPointInto(out: FoldPoint, clock: FoldClock, dt: number, bin: number): boolean {
  let { steps, time, epoch, acc } = clock
  for (let n = 0; n < MAX_FOLD_STEPS; n++) {
    acc += dt
    let folds = false
    if (acc + RATE_EPSILON >= 1 / BOMBARD_RATE_HZ) {
      acc = 0
      folds = Math.floor(time / BIN_S) > bin
    }
    time += dt
    epoch += dt
    steps++
    if (folds) {
      out.step = steps
      out.epoch = epoch
      return true
    }
  }
  return false
}
