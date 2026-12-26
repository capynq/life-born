import type { Cell } from '../../land/here'
import type { Lake, Pool } from '../keep/course'
import { TARN } from '../river.constants'
import type { Brush } from './brush'
import { Hollow } from './hollow'
import { beyondOf, lakeAt } from './shore'
import type { Wets } from './soak'

/* A lake up in the hills, and how it runs out once nothing holds it back. */
export class Tarn {
  private lake: Hollow
  private level: number
  private shown: number
  private to: number
  /* How much water runs out of it in all. */
  private readonly holds: number
  /* 0 where it lay when it was full: as it sinks it never goes beyond that, though its mouth is cut. */
  readonly beyond: Uint8Array
  /* Its deepest place. */
  private readonly low: Cell
  /* Where the water that is left lies nearest to its mouth: the stream comes from there. */
  readonly spring: Cell

  /* `stands`: how high it stands by now, where its ground was made anew. */
  constructor(private readonly brush: Brush, private readonly soak: Wets, private readonly is: Lake, stands = is.level) {
    const { g } = brush
    this.lake = new Hollow(brush, lakeAt(g, is), is.level)
    this.low = this.lake.lowest
    this.beyond = beyondOf(g.floor.length, this.lake.cells)
    this.holds = this.lake.cells.length * TARN.gives
    this.to = is.level - 1
    /* Never below its bed: the smallest lake keeps all of its few cells. */
    const bed = g.floor[this.low.row * g.w + this.low.col]
    while (this.to - 1 > bed && this.at(this.to - 1).length > this.lake.cells.length * TARN.keeps) {
      this.to--
    }
    this.spring = this.nearest(this.at(this.to))
    this.level = stands
    this.shown = this.stepOf(stands)
    if (this.shown < is.level) {
      this.lake = new Hollow(brush, this.at(this.shown), Math.ceil(this.shown))
    }
    this.lake.to(Math.ceil(this.shown), null)
  }

  private nearest(cells: Int32Array): Cell {
    const { brush: { g }, is: { mouth } } = this
    let out: Cell = mouth
    let least = Infinity
    for (const o of cells) {
      const at = { col: o % g.w, row: Math.floor(o / g.w) }
      const d = Math.hypot(at.col - mouth.col, at.row - mouth.row)
      if (d < least) {
        least = d
        out = at
      }
    }
    return out
  }

  /* Whether a cell lies in it as it was when it was full, or right beside it. */
  isBy(o: number): boolean {
    const { beyond, brush: { g: { w } } } = this
    return [0, 1, -1, w, -w].some((d) => beyond[o + d] === 0)
  }

  /* How high the ground counts for a bed that leads out of it: under its water the bed is not cut below its surface. */
  bed(o: number, floor: number): number {
    return this.beyond[o] === 0 ? Math.max(floor, Math.ceil(this.shown)) : floor
  }

  private stepOf(level: number): number {
    return Math.ceil(level * TARN.steps) / TARN.steps
  }

  get cells(): Int32Array {
    return this.lake.cells
  }

  get stands(): number {
    return this.level
  }

  /* It has run out as far as it does. */
  get done(): boolean {
    return this.level <= this.to
  }

  /* As it is written down. */
  get kept(): Pool {
    return { ...this.low, level: this.shown, full: this.is.level, mouth: this.is.mouth }
  }

  private at(level: number): Int32Array {
    const { w, rows, floor } = this.brush.g
    return lakeAt({ w, rows, floor, wet: this.beyond }, { ...this.low, level, mouth: this.is.mouth })
  }

  /* Water that has filled a hollow about it, as high as it stands or higher, holds it up. */
  private isHeld(pools: readonly Hollow[]): boolean {
    const { shown, lake, brush: { g: { w } } } = this
    const high = pools.filter(({ level }) => level >= shown)
    if (high.length === 0) {
      return false
    }
    const mine = new Set(lake.cells)
    return high.some(({ cells }) => cells.some((o) => mine.has(o) || mine.has(o + 1) || mine.has(o - 1) || mine.has(o + w) || mine.has(o - w)))
  }

  /* How much water runs out in a step; `pools`: what that water has filled; `cuts`: the beds out of it are cut down to its new level, before its shore is found. */
  drains(dt: number, pools: readonly Hollow[], cuts: (high: number) => void): number {
    if (this.done) {
      return 0
    }
    const { is, to } = this
    this.level = Math.max(to, this.level - (dt * (is.level - to)) / TARN.seconds)
    const level = this.stepOf(this.level)
    if (level < this.shown && this.isHeld(pools)) {
      this.to = this.level = this.shown
      return 0
    }
    if (level < this.shown) {
      this.shown = level
      this.settle(cuts)
    }
    return (dt / TARN.seconds) * this.holds
  }

  /* Its surface comes down to where it stands by now and its shore comes in, over the ground as the water that left it has cut it. */
  settle(cuts: (high: number) => void): void {
    const high = Math.ceil(this.shown)
    this.lake.uncover()
    this.soak.forget(this.lake.cells)
    cuts(high)
    this.lake = new Hollow(this.brush, this.at(this.shown), high)
    this.lake.to(high, this.soak)
  }
}
