import { INCLINATION } from './closeHoleOrbit'
import { HoleTableBuild, type HoleTable } from './closeHoleTable'

/* The disc table exists per shadow size, and building one costs from under 1 ms (4 px and under) to about 16 ms (24 px) and 110 ms (64 px). A hole is drawn at its true radius; only its disc is sampled from the next rung of this ladder up, scaled to fit, so the look grows continuously while the costly part is built once for the whole page. Every rung is built in row slices, a few per frame, ahead of the zoom that needs it. */

export const HOLE_LADDER: readonly number[] = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]

/* The lens look (the lensed disc and the jets) dithers in over this range of shadow radii, in art pixels (a disc rim of 3 to 5 px, under a star's); under it a hole is the small look, its shadow and photon ring. */
export const LENS_BAND: readonly [number, number] = [0.6, 1]

/* Cells advanced per frame by `pump`: about 1.5 ms of table building. */
export const PUMP_CELLS = 5000

export interface LadderStats {
  builds: number
  lastBuildMs: number
  totalBuildMs: number
}

export interface Rung {
  table: HoleTable
  size: number
}

export function rungIndexFor(radiusPx: number): number {
  for (let k = 0; k < HOLE_LADDER.length; k++) {
    if (radiusPx <= HOLE_LADDER[k]) {
      return k
    }
  }
  return HOLE_LADDER.length - 1
}

export class HoleLadder {
  readonly stats: LadderStats = { builds: 0, lastBuildMs: 0, totalBuildMs: 0 }
  deferred = false
  private readonly tables: (HoleTable | null)[] = HOLE_LADDER.map(() => null)
  private wanted = -1
  private run: HoleTableBuild | null = null
  private runIndex = -1
  private runMs = 0

  has(index: number): boolean {
    return this.tables[index] !== null
  }

  /* The table of a rung, built now when missing (an unfinished slice build is completed). */
  ensure(index: number): HoleTable {
    const have = this.tables[index]
    if (have !== null) {
      return have
    }
    const build = this.runIndex === index && this.run !== null ? this.run : new HoleTableBuild(HOLE_LADDER[index], INCLINATION)
    const t0 = performance.now()
    const table = build.take()
    const dt = performance.now() - t0
    this.stats.totalBuildMs += dt
    this.finish(index, table, this.runIndex === index ? this.runMs + dt : dt)
    return table
  }

  /* The table to draw a hole of this rung with. Always its own, built now when missing, unless `deferred` (the live page, which builds ahead by `pump`): then the nearest built one, and its own only when nothing is built yet. */
  best(index: number): Rung {
    if (!this.deferred) {
      return { table: this.ensure(index), size: HOLE_LADDER[index] }
    }
    for (let d = 0; d < HOLE_LADDER.length; d++) {
      for (const k of [index + d, index - d]) {
        const table = k >= 0 && k < HOLE_LADDER.length ? this.tables[k] : null
        if (table !== null) {
          return { table, size: HOLE_LADDER[k] }
        }
      }
    }
    return { table: this.ensure(index), size: HOLE_LADDER[index] }
  }

  /* Rungs up to `index` are wanted; `pump` builds them, smallest first. */
  want(index: number): void {
    this.wanted = Math.max(this.wanted, Math.min(index, HOLE_LADDER.length - 1))
  }

  wantAll(): void {
    this.want(HOLE_LADDER.length - 1)
  }

  get pending(): boolean {
    return this.run !== null || this.nextMissing() >= 0
  }

  /* Builds wanted rungs for about `cells` cells, so one frame pays a bounded cost. Returns whether anything is left. */
  pump(cells = PUMP_CELLS): boolean {
    if (this.run === null) {
      const next = this.nextMissing()
      if (next < 0) {
        return false
      }
      this.run = new HoleTableBuild(HOLE_LADDER[next], INCLINATION)
      this.runIndex = next
      this.runMs = 0
    }
    const t0 = performance.now()
    const done = this.run.step(cells)
    const dt = performance.now() - t0
    this.runMs += dt
    this.stats.totalBuildMs += dt
    if (done) {
      this.finish(this.runIndex, this.run.take(), this.runMs)
    }
    return this.pending
  }

  reset(): void {
    this.tables.fill(null)
    this.wanted = -1
    this.run = null
    this.runIndex = -1
    this.runMs = 0
  }

  private nextMissing(): number {
    for (let k = 0; k <= this.wanted; k++) {
      if (this.tables[k] === null) {
        return k
      }
    }
    return -1
  }

  private finish(index: number, table: HoleTable, ms: number): void {
    this.tables[index] = table
    this.stats.builds++
    this.stats.lastBuildMs = ms
    if (this.runIndex === index) {
      this.run = null
      this.runIndex = -1
      this.runMs = 0
    }
  }
}

export const holeLadder = new HoleLadder()
