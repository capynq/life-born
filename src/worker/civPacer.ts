import type { CivLoop } from '../engine/civClock'
import type { Region } from '../engine/region'
import { YEARS_PER_GAME_SECOND } from '../systems/star'

/* The worker's side of the world clock. Physics steps stay whole, so between two steps the clock moves only by civ ticks: the host hands over the accumulator (game-s since the last step) and the loop runs the years it covers. */
export class CivPacer {
  constructor(private readonly region: Region) {}

  private anchored(): { civ: CivLoop; base: number } | null {
    const { civ } = this.region
    if (civ === null) {
      return null
    }
    const base = civ.yearAt(this.region.steps)
    return base === null ? null : { civ, base }
  }

  get active(): boolean {
    return this.anchored() !== null
  }

  get year(): number | null {
    return this.anchored()?.civ.year() ?? null
  }

  /* Game-s of the world clock that have run past the last step. */
  partialGameSeconds(): number {
    const live = this.anchored()
    return live === null ? 0 : Math.max(0, live.civ.year() - live.base) / YEARS_PER_GAME_SECOND
  }

  catchUp(accumulator: number): void {
    const live = this.anchored()
    if (live === null || this.region.halted()) {
      return
    }
    const limit = live.civ.yearAt(this.region.steps + 1) as number
    live.civ.runTo(Math.min(live.base + Math.floor(accumulator * YEARS_PER_GAME_SECOND), limit))
  }

  /* The accumulator that puts the civ loop back where a save left it: half a year on top, so floor(accumulator * years per game-s) gives the saved offset again. */
  restoredAccumulator(): number {
    const live = this.anchored()
    if (live === null) {
      return 0
    }
    const offset = Math.max(0, live.civ.year() - live.base)
    return offset === 0 ? 0 : (offset + 0.5) / YEARS_PER_GAME_SECOND
  }

  /* Years since the bang: the loop's own year once it runs, else the epoch clock, and 0 before the bang. */
  worldYear(epochTime: number, inSingularity: boolean): number {
    const year = this.year
    if (year !== null) {
      return year
    }
    return inSingularity ? 0 : Math.floor(epochTime * YEARS_PER_GAME_SECOND)
  }
}
