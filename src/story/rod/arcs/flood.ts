import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import { moved } from '../moved'
import { FLOOD } from '../rod.constants'

export interface Drop extends Cell {
  /* How far a spark goes over the water to it. */
  d: number
}

/* The water about a place, as far as a spark runs on it. */
export class Flood {
  readonly drops: readonly Drop[]
  private readonly net = new Map<number, Drop>()
  readonly at: Cell
  /* How far it has come. */
  r = 0

  constructor(here: Here, from: Cell, readonly far: number, readonly much: number) {
    const at = { col: from.col, row: from.row }
    this.at = at
    const start = { col: at.col, row: at.row, d: 0 }
    const all: Drop[] = [start]
    this.net.set(this.key(0, 0), start)
    for (let n = 0; n < all.length; n++) {
      const k = all[n]
      const i = Math.round((k.col - at.col) / FLOOD.step)
      const j = Math.round((k.row - at.row) / (FLOOD.step * FORE))
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const to = { col: at.col + (i + x) * FLOOD.step, row: at.row + (j + y) * FLOOD.step * FORE, d: k.d + FLOOD.step * (x !== 0 && y !== 0 ? Math.SQRT2 : 1) }
        const key = this.key(i + x, j + y)
        if (to.d <= far && !this.net.has(key) && here.wet(to.col, to.row) > 0) {
          this.net.set(key, to)
          all.push(to)
        }
      }
    }
    this.drops = all
  }

  private key(i: number, j: number): number {
    return (j + 500) * 1000 + i + 500
  }

  /* How far off by water a place is; null where it is not in it. */
  to({ col, row }: Cell): number | null {
    const { at } = this
    return this.net.get(this.key(Math.round((col - at.col) / FLOOD.step), Math.round((row - at.row) / (FLOOD.step * FORE))))?.d ?? null
  }

  step(dt: number): void {
    this.r += dt * FLOOD.pace
  }

  carry(by: Cell): void {
    moved(this.at, by)
    this.drops.forEach((k) => moved(k, by))
  }

  /* 1 to 0, how much of it is still to be seen. */
  get left(): number {
    return Math.max(0, Math.min(1, 1 - (this.r - this.far) / (FLOOD.pace * FLOOD.fades)))
  }
}
