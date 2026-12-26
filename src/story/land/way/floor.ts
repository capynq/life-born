import { apart, lengthOf, ringSearch } from '../../village/lay/lie'
import type { Blocked } from '../footing'
import type { Ground } from '../ground/ground'
import { FORE } from '../ground/ground.constants'
import type { Cell, Here } from '../here'
import { EDGE } from '../pilot/pilot.constants'
import { AROUND, ASIDE, OWN_SIDE, SLOW, SQUARE, WORK } from './way.constants'

/* What a walker can do: how deep he wades and how high a step he takes. */
export interface Legs {
  wet: number
  step: number
}

const NOT_SEEN = -2
const NONE = -1
const PARTS = 255
const STEEP = 30000
/* The places of a square, the middle first. */
const INNER = [1, 2, 0].flatMap((j) => [2, 1, 3, 0].map((i) => [i, j] as const))

/* A ground in squares: where one can stand in each, to which neighbours one can walk, and what hangs together. It is worked out from where someone stands, a little at a time, and serves all who walk there. */
export class Floor {
  cols = 0
  rows = 0
  /* The neighbours one can walk to, a bit for each way. */
  links = new Uint8Array(0)
  /* Squares with the same number hang together; 0 is not known yet. */
  part = new Uint8Array(0)
  /* The place in each square where one stands: the nearest to its middle that will do. */
  col = new Int16Array(0)
  row = new Int16Array(0)
  /* How often it began anew: what was found on it before counts no more. */
  turns = 0
  /* How low and how high the ground lies in a square; where one cannot stand all over it, it counts as very high. */
  private low = new Int16Array(0)
  private high = new Int16Array(0)
  private turned = new Uint8Array(0)
  private queue = new Int32Array(0)
  private head = 0
  private tail = 0
  private parts = 0
  /* How many squares it ever looked at. */
  private looked = 0
  private ground: Ground | null = null
  private blocked: Blocked = () => false

  constructor(private readonly here: Here, private readonly legs: Legs) {}

  /* Something on it has moved. */
  forget(): void {
    this.ground = null
  }

  /* Looks at the ground anew when it is another; true then. */
  renew(blocked: Blocked): boolean {
    this.blocked = blocked
    const g = this.here.ground
    if (g === this.ground) {
      return false
    }
    this.ground = g
    this.cols = Math.ceil((g?.w ?? 0) / SQUARE.col)
    this.rows = Math.ceil((g?.h ?? 0) / SQUARE.row)
    const n = this.cols * this.rows
    if (this.col.length !== n) {
      this.links = new Uint8Array(n)
      this.part = new Uint8Array(n)
      this.col = new Int16Array(n)
      this.row = new Int16Array(n)
      this.low = new Int16Array(n)
      this.high = new Int16Array(n)
      this.turned = new Uint8Array(n)
      this.queue = new Int32Array(n)
    }
    this.clear()
    return true
  }

  private clear(): void {
    this.links.fill(0)
    this.part.fill(0)
    this.col.fill(NOT_SEEN)
    this.turned.fill(0)
    this.head = 0
    this.tail = 0
    this.parts = 0
    this.turns++
  }

  /* Whether one can stand there. */
  free(col: number, row: number): boolean {
    const g = this.ground
    return g !== null && col >= EDGE.x && row >= EDGE.top && col <= g.w - EDGE.x && row <= g.h - EDGE.foot && this.here.wet(col, row) <= this.legs.wet && !this.here.lost(col, row) && !this.blocked(col, row)
  }

  /* How long the straight way between two places is, counted in dry cells; without end where one cannot walk it. `wide` wants so much free ground on both sides as well. */
  line(a: Cell, b: Cell, wide = 0): number {
    return this.run(a.col, a.row, b.col - a.col, b.row - a.row, wide)
  }

  private run(fromCol: number, fromRow: number, cols: number, rows: number, wide: number): number {
    const { here, legs } = this
    const far = lengthOf(cols, rows)
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(cols), Math.abs(rows))))
    const dx = cols / n
    const dy = rows / n
    const ox = far === 0 ? 0 : (-rows / FORE / far) * wide
    const oy = far === 0 ? 0 : (cols / far) * wide * FORE
    let high = here.height(fromCol, fromRow)
    let sum = 0
    for (let k = 1; k <= n; k++) {
      const col = fromCol + dx * k
      const row = fromRow + dy * k
      const was = high
      high = here.height(col, row)
      if (Math.abs(high - was) > legs.step || !this.free(col, row) || (wide > 0 && !(this.beside(col + ox, row + oy, high) && this.beside(col - ox, row - oy, high)))) {
        return Infinity
      }
      sum += SLOW[here.wet(col, row)]
    }
    return (sum / n) * far
  }

  private beside(col: number, row: number, high: number): boolean {
    return this.free(col, row) && Math.abs(this.here.height(col, row) - high) <= this.legs.step
  }

  spot(o: number): Cell {
    return { col: this.col[o], row: this.row[o] }
  }

  slow(o: number): number {
    return SLOW[this.here.wet(this.col[o], this.row[o])]
  }

  private stands(o: number): boolean {
    if (this.col[o] === NOT_SEEN) {
      this.look(o)
    }
    return this.col[o] !== NONE
  }

  private look(o: number): void {
    const g = this.ground
    this.col[o] = NONE
    if (g === null) {
      return
    }
    const col = (o % this.cols) * SQUARE.col
    const row = Math.floor(o / this.cols) * SQUARE.row
    this.measure(g, o, col, row)
    for (const [i, j] of INNER) {
      if (this.free(col + i, row + j)) {
        this.col[o] = col + i
        this.row[o] = row + j
        return
      }
    }
  }

  private measure(g: Ground, o: number, col: number, row: number): void {
    const right = col + SQUARE.col - 1
    const down = row + SQUARE.row - 1
    let low = STEEP
    let high = -STEEP
    let deep = 0
    for (let r = row; r <= down; r++) {
      for (let k = r * g.w + col; k <= r * g.w + right; k++) {
        low = Math.min(low, g.floor[k])
        high = Math.max(high, g.floor[k])
        deep = Math.max(deep, g.wet[k])
      }
    }
    this.low[o] = low
    this.high[o] = deep <= this.legs.wet && this.free(col, row) && this.free(right, row) && this.free(col, down) && this.free(right, down) ? high : STEEP
  }

  /* Whether one can walk from a square to its neighbour that way: at once where all is even, else by the line between. */
  private joins(o: number, to: number, k: number): boolean {
    const { low, high, cols, col, row } = this
    const least = Math.min(low[o], low[to]) + this.legs.step
    const even = high[o] <= least && high[to] <= least
    if (even && k % 2 === 0) {
      return true
    }
    const a = o + AROUND[k][0]
    const b = o + AROUND[k][1] * cols
    return (even && this.stands(a) && this.stands(b) && high[a] <= least && high[b] <= least) || this.run(col[o], row[o], col[to] - col[o], row[to] - row[o], 0) < Infinity
  }

  private next(o: number, k: number): number {
    const c = (o % this.cols) + AROUND[k][0]
    const r = Math.floor(o / this.cols) + AROUND[k][1]
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? NONE : r * this.cols + c
  }

  /* The square one can step into from a place, of the wanted part if there is one such, or -1. */
  near(at: Cell, part = 0): number {
    const own = Math.floor(Math.round(at.row) / SQUARE.row) * this.cols + Math.floor(Math.round(at.col) / SQUARE.col)
    let any = NONE
    for (let k = -1; k < AROUND.length; k++) {
      const o = k < 0 ? own : this.next(own, k)
      if (o >= 0 && o < this.col.length && this.stands(o) && this.line(at, this.spot(o)) < Infinity) {
        if (part === 0 || this.part[o] === part) {
          return o
        }
        any = any === NONE ? o : any
      }
    }
    return any
  }

  /* Finds out what hangs together with a square, at most `n` squares now, and fewer in its first frames, as code that never ran is slow; true once it is known. */
  spread(o: number, n: number): boolean {
    let left = Math.min(n, WORK.first + this.looked)
    while (left > 0) {
      if (this.head === this.tail) {
        if (this.part[o] !== 0) {
          return true
        }
        this.begin(o)
      }
      this.step(this.queue[this.head++])
      this.looked++
      left--
    }
    return this.head === this.tail && this.part[o] !== 0
  }

  private begin(o: number): void {
    if (this.parts === PARTS) {
      this.clear()
      this.stands(o)
    }
    this.head = 0
    this.tail = 1
    this.queue[0] = o
    this.part[o] = ++this.parts
  }

  private step(o: number): void {
    for (let k = 0; k < AROUND.length; k++) {
      const to = this.next(o, k)
      if (to < 0 || this.turned[to] === 1 || !this.stands(to) || !this.joins(o, to, k)) {
        continue
      }
      this.links[o] |= 1 << k
      this.links[to] |= 1 << ((k + 4) % 8)
      if (this.part[to] === 0) {
        this.part[to] = this.part[o]
        this.queue[this.tail++] = to
      }
    }
    this.turned[o] = 1
  }

  /* The square of a part that is nearest to a place, rather on the side of one who comes; -1 where none is `within` so many cells of it. */
  nearest(part: number, to: Cell, from: Cell, within = Infinity): number {
    let best = NONE
    let least = Infinity
    /* What lies farther off in whole cells is passed over first: a ground has some eighty thousand squares. */
    let reach = Math.min(within, this.cols * SQUARE.col + this.rows * SQUARE.row)
    const { col, row } = this
    const toCol = Math.round(to.col)
    const toRow = Math.round(to.row)
    const first = Math.max(0, Math.floor((toRow - reach) / SQUARE.row)) * this.cols
    const last = Math.min(this.rows, Math.ceil((toRow + reach) / SQUARE.row) + 1) * this.cols
    for (let o = first; o < last; o++) {
      if (this.part[o] !== part || Math.abs(toCol - col[o]) > reach || Math.abs(toRow - row[o]) > reach) {
        continue
      }
      const d = lengthOf(to.col - col[o], to.row - row[o])
      const all = d < least && d <= within ? d + lengthOf(from.col - col[o], from.row - row[o]) * OWN_SIDE : Infinity
      if (all < least) {
        least = all
        best = o
        reach = Math.ceil(all) + 1
      }
    }
    return best
  }

  /* From a place on toward another as far as one can walk straight. */
  toward(from: Cell, to: Cell): Cell {
    const n = Math.ceil(apart(from, to))
    let at = from
    for (let k = 1; k <= n; k++) {
      const c = { col: from.col + ((to.col - from.col) * k) / n, row: from.row + ((to.row - from.row) * k) / n }
      if (this.line(at, c) === Infinity) {
        break
      }
      at = c
    }
    return at
  }

  /* The place meant by one in a rock or a wall: the ground close beside it, or the first on the side of one who comes. */
  meant(to: Cell, from: Cell): Cell {
    if (this.free(to.col, to.row)) {
      return to
    }
    const beside = ringSearch(to, ASIDE.step, ASIDE.near, (c) => this.free(c.col, c.row))
    if (beside !== null) {
      return beside
    }
    const n = Math.ceil(apart(to, from))
    for (let k = 1; k < n; k++) {
      const c = { col: to.col + ((from.col - to.col) * k) / n, row: to.row + ((from.row - to.row) * k) / n }
      if (this.free(c.col, c.row)) {
        return c
      }
    }
    return from
  }
}
