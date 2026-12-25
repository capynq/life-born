import { clamp } from '../base/math'
import type { Ground } from './ground/ground'
import { MIDDLE } from './ground/ground.constants'
import type { View } from './view/groundView'
import { LOST } from '../yonder/yonder.constants'

export interface Cell {
  col: number
  row: number
}

/* Something that stands on a row of the ground. */
export interface Standing {
  row: number
  paint(): void
}

/* The made ground and how it lies on the screen now: every place of the one as a place of the other. */
export class Here {
  ground: Ground | null = null
  readonly view: View = { cx: MIDDLE.col, cy: MIDDLE.row, sx: 0, sy: 0, z: 1 }

  /* The cell of the ground's arrays at a place, or -1 beyond them. */
  at(col: number, row: number): number {
    const g = this.ground
    const c = Math.round(col)
    const r = Math.round(row)
    return g === null || c < 0 || r < 0 || c >= g.w || r >= g.rows ? -1 : r * g.w + c
  }

  /* How high the ground is there, or how deep down in the cleft. */
  deep(col: number, row: number): number {
    const o = this.at(col, row)
    return o < 0 ? 0 : (this.ground?.floor[o] ?? 0)
  }

  /* The same with what grows there. */
  crown(col: number, row: number): number {
    const o = this.at(col, row)
    return o < 0 ? 0 : (this.ground?.top[o] ?? 0)
  }

  /* As far as anyone can stand: over the cleft it is only a little lower than the ground beside it. */
  height(col: number, row: number): number {
    return Math.max(LOST, this.deep(col, row))
  }

  /* Whether there is nothing to stand on. */
  lost(col: number, row: number): boolean {
    return this.deep(col, row) <= LOST
  }

  wet(col: number, row: number): number {
    const o = this.at(col, row)
    return o < 0 ? 0 : (this.ground?.wet[o] ?? 0)
  }

  x(col: number): number {
    return this.view.sx + (col - this.view.cx) * this.view.z
  }

  /* The screen's row of a place at the sea's height. */
  flat(row: number): number {
    return this.view.sy + (row - this.view.cy) * this.view.z
  }

  /* The screen's row of what stands on the ground there. */
  y(row: number, col: number): number {
    return this.flat(row) - this.height(col, row) * this.view.z
  }

  /* The place of the ground under a cell of the screen. */
  under(x: number, y: number): Cell {
    const g = this.ground
    if (g === null) {
      return { ...MIDDLE }
    }
    const { cx, cy, sx, sy } = this.view
    const c = clamp(Math.round(cx + x - sx), 0, g.w - 1)
    const r = clamp(Math.round(cy + y - sy), 0, g.h - 1)
    const cell = g.cell[r * g.w + c]
    return { col: cell % g.w, row: Math.floor(cell / g.w) }
  }

  /* Whether leaves are seen at a cell of the screen. */
  leafy(x: number, y: number): boolean {
    const { col, row } = this.under(x, y)
    return this.crown(col, row) > this.height(col, row)
  }

  /* Whether something nearer covers a cell of the screen for one who stands on `row`. */
  hides(x: number, y: number, row: number): boolean {
    return this.covers(x - this.view.sx + this.view.cx, y - this.view.sy + this.view.cy, row)
  }

  /* Whether one sees what lies on the ground there, before a house and not behind it, wherever the view is. */
  shows({ col, row }: Cell): boolean {
    return !this.covers(col, row - this.height(col, row) - 1, row)
  }

  /* The same in the ground's own picture. */
  private covers(c: number, r: number, row: number): boolean {
    const g = this.ground
    return g !== null && c >= 0 && r >= 0 && c < g.w && r < g.h && Math.floor(g.cell[Math.floor(r) * g.w + Math.floor(c)] / g.w) > row + 3
  }
}
