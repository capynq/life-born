import { MAT_AT } from '../../../render/closer/light/lut'
import { WATERS } from '../../../render/closer/mats.constants'
import type { Cell } from '../../land/here'
import type { Brush } from './brush'
import { depthAt, withinOf } from './shore'
import type { Wets } from './soak'

/* A hollow with water in it, whose surface rises and sinks a step at a time. */
export class Hollow {
  private readonly was: { floor: Int16Array; top: Int16Array; wet: Uint8Array }
  private readonly low: number
  /* How far within the shore each cell is. */
  private readonly off: Uint8Array
  /* What the picture showed where water may stand. */
  private readonly under = new Map<number, { cell: number; tone: number }>()
  level: number

  constructor(private readonly brush: Brush, readonly cells: Int32Array, readonly full: number) {
    const { g } = brush
    const { floor, top, wet } = g
    this.was = { floor: Int16Array.from(cells, (o) => floor[o]), top: Int16Array.from(cells, (o) => top[o]), wet: Uint8Array.from(cells, (o) => wet[o]) }
    this.low = this.was.floor.reduce((a, b) => Math.min(a, b), full)
    this.off = withinOf(cells, g.w)
    this.level = this.low
  }

  /* How deep it is where it is deepest. */
  get deep(): number {
    return this.full - this.low
  }

  get lowest(): Cell {
    const { w } = this.brush.g
    const o = this.cells[this.was.floor.indexOf(this.low)]
    return { col: o % w, row: Math.floor(o / w) }
  }

  /* The surface stands so high now. */
  to(level: number, soak: Wets | null): void {
    const { brush: { g }, was, cells } = this
    if (level < this.level) {
      this.uncover()
    }
    this.level = level
    for (let k = 0; k < cells.length; k++) {
      const o = cells[k]
      if (was.floor[k] < level) {
        this.keep(o - level * g.w)
        this.brush.pool(o, level, depthAt(this.off[k], level - was.floor[k]))
      }
    }
    for (let k = 0; soak !== null && k < cells.length; k++) {
      for (const d of was.floor[k] < level ? [1, -1, g.w, -g.w] : []) {
        if (g.wet[cells[k] + d] === 0) {
          soak.seed(cells[k] + d, -0.5)
        }
      }
    }
  }

  private keep(p: number): void {
    const { g } = this.brush
    if (p >= 0 && p < g.cell.length && !this.under.has(p) && !WATERS.has(g.tones[p] >> MAT_AT)) {
      this.under.set(p, { cell: g.cell[p], tone: g.tones[p] })
    }
  }

  /* The ground as it was under it; what running water has cut since stays cut. */
  uncover(): void {
    const { brush: { g }, was, cells, under, level } = this
    cells.forEach((o, k) => {
      g.floor[o] = Math.min(was.floor[k], g.floor[o])
      g.top[o] = Math.min(was.top[k], g.top[o])
      g.wet[o] = was.floor[k] < level ? was.wet[k] : g.wet[o]
    })
    for (const [p, { cell, tone }] of under) {
      g.cell[p] = cell
      g.tones[p] = tone
    }
  }
}
