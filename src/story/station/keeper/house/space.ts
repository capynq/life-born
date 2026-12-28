import { inBox, inRoom, type Box, type Plan, type Room, type Spot } from '../../plans/plan'
import { NOISE } from '../keeper.constants'

/* The rooms it keeps, taken as one: a box about all of them, and what of that is room or a way from one to the next. */
export class Space implements Box {
  readonly x0: number
  readonly x1: number
  readonly y0: number
  readonly y1: number
  readonly wide: number
  private readonly in: Uint8Array

  /* `through`: the doorways between them, from left to right. */
  constructor(rooms: readonly Room[], readonly through: readonly Box[] = []) {
    this.x0 = Math.min(...rooms.map((r) => r.x0))
    this.x1 = Math.max(...rooms.map((r) => r.x1))
    this.y0 = Math.min(...rooms.map((r) => r.y0))
    this.y1 = Math.max(...rooms.map((r) => r.y1))
    this.wide = this.x1 - this.x0
    this.in = new Uint8Array(this.wide * (this.y1 - this.y0))
    for (let k = 0; k < this.in.length; k++) {
      const [x, y] = [this.x0 + (k % this.wide), this.y0 + Math.floor(k / this.wide)]
      this.in[k] = rooms.some((r) => inRoom(r, x, y)) || through.some((d) => inBox(d, x, y)) ? 1 : 0
    }
  }

  static of({ rooms }: Pick<Plan, 'rooms'>, { rooms: own, through }: { rooms: readonly number[]; through: readonly Box[] }): Space {
    return new Space(own.map((k) => rooms[k]), through)
  }

  /* Whether a cell is in it. */
  readonly has = (x: number, y: number): boolean => x >= this.x0 && x < this.x1 && y >= this.y0 && y < this.y1 && this.in[(y - this.y0) * this.wide + x - this.x0] === 1

  readonly holds = ({ x, y }: Spot): boolean => this.has(Math.floor(x), Math.floor(y))

  /* A straight line from one place to another goes by the doorways, not through a wall between two rooms. */
  open(ax: number, ay: number, bx: number, by: number): boolean {
    for (const d of this.through) {
      if (ax < d.x0 ? bx < d.x0 : ax >= d.x1 && bx >= d.x1) {
        continue
      }
      if (!this.clears(d, d.x0, ax, ay, bx, by) || !this.clears(d, d.x1 - 1, ax, ay, bx, by)) {
        return false
      }
    }
    return true
  }

  private clears({ y0, y1 }: Box, x: number, ax: number, ay: number, bx: number, by: number): boolean {
    if (ax < bx ? x <= ax || x >= bx : x >= ax || x <= bx) {
      return true
    }
    const y = ay + ((by - ay) * (x - ax)) / (bx - ax)
    return y >= y0 - 0.5 && y < y1
  }

  /* So far a noise has to run from one to the other: a wall between them takes some of it. */
  far(ax: number, ay: number, bx: number, by: number): number {
    let d = Math.hypot(ax - bx, ay - by)
    for (const { x0, x1 } of this.through) {
      const mid = (x0 + x1) / 2
      d += ax < mid === bx < mid ? 0 : NOISE.wall
    }
    return d
  }
}
