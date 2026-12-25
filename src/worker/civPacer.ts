import type { CivLoop } from '../engine/civClock'
import { bangEpoch } from '../features/bang'
import type { Region } from '../engine/region'
import { worldsAfterRun } from '../features/worlds'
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

  /* The one way the host moves the loop (design 1.4): with a player present a held run (runHeld) that stops after the year an ask opens, else a plain run; then the watched world is made current (world-sim design 2.3). `hold` (LB-129, the impact watch) is a year the run may not pass: a run that stops there is short of `limit` like any held one. True when the loop reached `limit`; false means it stopped short and the host must not step. */
  advanceTo(limit: number, player: boolean, hold = Infinity): boolean {
    const live = this.anchored()
    if (live === null || this.region.halted()) {
      return true
    }
    const { civ } = live
    const to = Math.min(limit, hold)
    if (player && civ.runHeld !== undefined) {
      civ.runHeld(to)
    } else {
      civ.runTo(to)
    }
    worldsAfterRun(this.region)
    return civ.year() >= Math.min(limit, civ.yearAt(this.region.steps + 1) ?? limit)
  }

  /* Before a physics step: the loop runs to the step's year. False when a held run stopped short of it. */
  beforeStep(player: boolean, hold = Infinity): boolean {
    const live = this.anchored()
    if (live === null || this.region.halted()) {
      return true
    }
    return this.advanceTo(live.civ.yearAt(this.region.steps + 1) as number, player, hold)
  }

  /* The years the accumulator covers past the last step, never past the next step's year. False when a held run stopped short. */
  catchUp(accumulator: number, player = false, hold = Infinity): boolean {
    const live = this.anchored()
    if (live === null || this.region.halted()) {
      return true
    }
    const limit = live.civ.yearAt(this.region.steps + 1) as number
    return this.advanceTo(Math.min(live.base + Math.floor(accumulator * YEARS_PER_GAME_SECOND), limit), player, hold)
  }

  /* True while an ask is open. */
  get asking(): boolean {
    return this.anchored()?.civ.asking?.() === true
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

  yearNow(): number {
    return this.worldYear(this.region.epochTime(), bangEpoch(this.region) === 'singularity')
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
